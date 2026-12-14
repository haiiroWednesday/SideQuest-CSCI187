"""Offline comparison of selected campus announcements with a Discover export."""
import argparse
from collections import Counter
from datetime import date, datetime, timedelta
from email import policy
from email.parser import BytesParser
import json
from pathlib import Path
import re
from zoneinfo import ZoneInfo

PACIFIC = ZoneInfo("America/Los_Angeles")
MAX_MESSAGE = 4_000_000
MONTHS = "January February March April May June July August September October November December".split()
DAYS = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split()
STAMP = re.compile(
    r"\b(?:(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),? )?"
    r"(" + "|".join(MONTHS) + r") (\d{1,2})(?:st|nd|rd|th)?(?:,? (20\d\d))?"
    r"(?:,? at |, | @ )(1[0-2]|0?[1-9])(?::([0-5]\d))? ([ap])\.?m\.?\b", re.I)
HOLD = re.compile(
    r"\b(?:cancell?ed|rescheduled|postponed|correction|deadline|apply by|register by|rsvp by|"
    r"private|invite.only|members.only|confidential|do not forward|original message|forwarded message|time change|moved to|"
    r"doors open|ends|registration (?:closes|opens)|fw(?:d)?(?=:)|"
    r"[ECM][SD]?T|UTC|GMT|[ECM]ET|JST|IST|HST|BST|Eastern|Central|Mountain)\b", re.I)
OTHER_TIME = re.compile(
    r"\b(?:noon|midnight|\d{1,2}:\d\d|\d{1,2}\s*[ap]\.?m|"
    r"(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?,? (?=[A-Za-z]+ \d)|"
    r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2}|"
    r"\d{1,2}/\d{1,2})\b", re.I)


def catalog_slots(rows):
    if not isinstance(rows, list) or not rows:
        raise ValueError("Missing catalog")
    slots = Counter()
    for row in rows:
        day, clock = row["date"], row["start"]
        stamp = datetime.strptime(f"{day} {clock}", "%Y-%m-%d %H:%M")
        if stamp.strftime("%Y-%m-%d %H:%M") != f"{day} {clock}":
            raise ValueError("Invalid slot")
        slots[day, clock] += 1
    return slots


def body_parts(part):
    if part.get_filename() is not None or part.is_attachment():
        return
    if part.get_content_type() == "text/plain":
        yield part
    elif part.get_content_type() in ("multipart/mixed", "multipart/alternative", "multipart/related"):
        for child in part.iter_parts():
            yield from body_parts(child)


def inspect_message(raw, slots, now):
    if len(raw) > MAX_MESSAGE:
        return {"state": "oversize"}
    message = BytesParser(policy=policy.default).parsebytes(raw)
    # Never use attachments, forwarded copies or HTML as the body.
    parts = list(body_parts(message))
    if len(parts) != 1:
        return {"state": "unsupported"}
    if len(message.get_all("Date", [])) != 1:
        return {"state": "check-date"}
    sent = message["Date"].datetime
    if not sent or sent.tzinfo is None or sent > now:
        return {"state": "check-date"}
    day = sent.astimezone(PACIFIC).date()
    body = parts[0].get_content()
    clean = " ".join(body.replace("*", "").split())
    subject = " ".join(str(message.get("Subject", "")).replace("*", "").split())
    if HOLD.search(subject + " " + clean) or re.search(r"(?m)^\s*>", body):
        return {"state": "manual-review"}
    matches = list(STAMP.finditer(clean))
    if len(matches) != 1 or OTHER_TIME.search(subject + " " + STAMP.sub(" ", clean)):
        return {"state": "check-time"}
    if re.search(r"\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?,? $", clean[:matches[0].start()], re.I):
        return {"state": "check-date"}
    weekday, month, number, year, hour, minute, period = matches[0].groups()
    month = MONTHS.index(month.title()) + 1
    # Accept a missing year only near the send date, including a December rollover.
    try:
        target = date(int(year) if year else day.year + (month < day.month), month, int(number))
    except ValueError:
        return {"state": "check-date"}
    if not day <= target <= day + timedelta(days=90) or (weekday and weekday.title() != DAYS[target.weekday()]):
        return {"state": "check-date"}
    hour = int(hour) % 12 + (12 if period.lower() == "p" else 0)
    local = datetime(target.year, month, target.day, hour, int(minute or 0), tzinfo=PACIFIC)
    if local.utcoffset() != local.replace(fold=1).utcoffset():
        return {"state": "check-time"}
    if re.search(r"[+-]\d{2}:?\d{2}\b", subject + " " + clean):
        return {"state": "check-time"}
    if any(zone.upper() != local.tzname() for zone in re.findall(r"\bP[DS]T\b", subject + " " + clean, re.I)):
        return {"state": "check-time"}
    if local <= now:
        return {"state": "past"}
    key = target.isoformat(), local.strftime("%H:%M")
    count = slots[key]
    return {"state": "same-start-review" if count else "missing-start",
            "date": key[0], "start": key[1], "sameStartCount": count}


def audit(paths, slots, now):
    for index, path in enumerate(paths, 1):
        try:
            if not path.is_file() or path.is_symlink():
                raise ValueError("Expected regular file")
            with path.open("rb") as stream:
                result = inspect_message(stream.read(MAX_MESSAGE + 1), slots, now)
        except Exception:
            # Decoder and filesystem errors can include private text or file paths.
            result = {"state": "unreadable"}
        yield {"input": index, **result}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", required=True, type=Path)
    parser.add_argument("messages", nargs="+", type=Path)
    args = parser.parse_args()
    try:
        catalog = catalog_slots(json.loads(args.catalog.read_text(encoding="utf-8")))
    except Exception:
        parser.error("Expected a nonempty Discover JSON array with valid dates and start times")
    print(json.dumps(list(audit(args.messages, catalog, datetime.now(PACIFIC))), indent=2))
