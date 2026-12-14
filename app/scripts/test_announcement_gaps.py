from datetime import datetime
from email.message import EmailMessage
from pathlib import Path
import tempfile
import unittest

from announcement_gaps import PACIFIC, audit, catalog_slots, inspect_message

NOW = datetime(2026, 12, 13, 18, tzinfo=PACIFIC)
SLOT = {"date": "2027-01-04", "start": "19:00"}
NOTICE = "Join us *Monday, January 4 at 7 PM!*"


def sample(text=NOTICE, subject="Campus activities", sent="Wed, 9 Dec 2026 09:18:40 -0800"):
    mail = EmailMessage()
    mail["Date"] = sent
    mail["Subject"] = subject
    mail["From"] = "student@example.org"
    mail.set_content(text, cte="quoted-printable")
    return mail


class AnnouncementAudit(unittest.TestCase):
    def check(self, msg, rows=(SLOT,)):
        return inspect_message(msg.as_bytes(), catalog_slots(list(rows)), NOW)

    def test_rollover_and_redaction(self):
        msg = sample(NOTICE + " https://example.org/form?recipient=student")
        msg.add_alternative("<strong>Tuesday, January 5 at 8 PM</strong>", subtype="html")
        msg.add_attachment("Sunday, January 3 at 2 PM", filename="notes.txt")
        self.assertEqual(self.check(msg, [dict(SLOT, start="16:00")]),
                         dict(SLOT, state="missing-start", sameStartCount=0))

    def test_collisions_are_not_matches(self):
        self.assertEqual(self.check(sample(), [SLOT, SLOT]), dict(SLOT, state="same-start-review", sameStartCount=2))

    def test_ambiguous_or_absent_clock(self):
        for text in ["January 4", "January 4 at 19 PM", NOTICE + " and January 5 at 8 PM", "January 4 at 7 PM or 8 PM"]:
            self.assertEqual(self.check(sample(text)), {"state": "check-time"})

    def test_sensitive_or_changed(self):
        for text in ["Private", "Do not forward", "Cancelled", "Register by", "RSVP by", "Postponed", "EST"]:
            self.assertEqual(self.check(sample(text + " " + NOTICE)), {"state": "manual-review"})
        self.assertEqual(self.check(sample(subject="Correction")), {"state": "manual-review"})

    def test_wrapped_and_forwarded_text(self):
        for prefix in ["Do not\nforward", "RSVP\nby", "Doors open", "Registration closes", "Ends"]:
            self.assertEqual(self.check(sample(prefix + " " + NOTICE)), {"state": "manual-review"})
        self.assertEqual(self.check(sample(subject="Fwd: Campus news")), {"state": "manual-review"})

    def test_competing_signals_hold_the_entire_notice(self):
        for text in ["January 3 or " + NOTICE, NOTICE + " or noon", NOTICE + " or 21:30",
                     NOTICE + " PDT", NOTICE + " +0900", NOTICE + " -0500", "Tue, January 4 at 7 PM", NOTICE + " Eastern"]:
            self.assertNotIn("start", self.check(sample(text)))
        self.assertNotIn("start", self.check(sample(subject="January 5 at 7 PM")))

    def test_repeated_signoff_does_not_mask_alternatives(self):
        for suffix in ["See you January 4!", "See you on January 4."]:
            self.assertEqual(self.check(sample(NOTICE + " " + suffix))["start"], "19:00")
        for suffix in ["See you January 5!", "See you January 4 at 8 PM", "See you January 4, 2028!"]:
            self.assertNotIn("start", self.check(sample(NOTICE + " " + suffix)))

    def test_space_separated_clock(self):
        self.assertEqual(self.check(sample("Monday January 4, 2027 7:30pm"))["start"], "19:30")

    def test_calendar_checks(self):
        for text in ["Tuesday, January 4 at 7 PM", "January 4, 2026 at 7 PM", "June 3 at 7 PM"]:
            self.assertEqual(self.check(sample(text)), {"state": "check-date"})
        self.assertEqual(self.check(sample("December 10 at 7 PM")), {"state": "past"})
        self.assertEqual(self.check(sample("January 4 at 12:30 AM"))["start"], "00:30")
        self.assertEqual(self.check(sample("January 4 at 12 PM"))["start"], "12:00")

    def test_no_html_fallback(self):
        msg = sample()
        msg.set_content(NOTICE, subtype="html")
        self.assertEqual(self.check(msg), {"state": "unsupported"})

    def test_named_parent_is_never_a_body(self):
        msg = sample()
        msg.set_content("See attached", subtype="html")
        msg.make_mixed()
        nested = EmailMessage()
        nested.make_mixed()
        nested["Content-Disposition"] = 'inline; filename="secret.mime"'
        nested.attach(sample())
        msg.attach(nested)
        self.assertEqual(self.check(msg), {"state": "unsupported"})

    def test_batch_isolation(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "private-name.eml"
            path.write_bytes(sample().as_bytes())
            self.assertEqual(list(audit([path.parent / "missing", path], catalog_slots([SLOT]), NOW)),
                             [{"input": 1, "state": "unreadable"},
                              dict(SLOT, input=2, state="same-start-review", sameStartCount=1)])

    def test_digest_keeps_independent_explicit_starts(self):
        body = ("Monday, Jan. 4 | 7 p.m.\nTuesday | Jan 5 | 7–9 PM\n"
                "Wednesday | January 6 | 8:30 AM\nMonday, Jan. 4 | 7 p.m.")
        msg = sample(body)
        self.assertEqual(self.check(msg), {"state": "check-time"})
        result = inspect_message(msg.as_bytes(), catalog_slots([SLOT]), NOW, digest=True)
        self.assertEqual(result["state"], "partial-digest-review")
        self.assertEqual(result["cards"], [dict(SLOT, state="same-start-review", sameStartCount=1),
                         dict(state="missing-start", date="2027-01-06", start="08:30", sameStartCount=0)])

    def test_digest_supports_explicit_range_and_split_date(self):
        body = ("January 22, 2027\nFriday, 7:30 p.m.\n"
                "Wednesday, January 20th, 11:45am-12:50pm\n"
                "Friday, January 8 | 7–9 p.m.\n"
                "January 23, 2027\nFriday, 8 PM")
        result = inspect_message(sample(body).as_bytes(), catalog_slots([SLOT]), NOW, True)
        self.assertEqual(result["cards"], [
            dict(state="missing-start", date="2027-01-22", start="19:30", sameStartCount=0),
            dict(state="missing-start", date="2027-01-20", start="11:45", sameStartCount=0),
            dict(state="check-date")])

    def test_digest_does_not_join_distant_or_implicit_dates(self):
        for body in ["January 22, 2027\nOther event\nFriday, 7:30 p.m.",
                     "January 22\nFriday, 7:30 p.m.",
                     "January 22, 2027\nFriday, 7:30",
                     "January 22, 2027\nFriday, 7–9 PM"]:
            result = inspect_message(sample(body).as_bytes(), catalog_slots([SLOT]), NOW, True)
            self.assertEqual(result, {"state": "check-time"})

    def test_digest_still_holds_a_cancellation(self):
        msg = sample("Monday, Jan. 4 | 7 PM", subject="Canceled")
        self.assertEqual(inspect_message(msg.as_bytes(), catalog_slots([SLOT]), NOW, True),
                         {"state": "manual-review"})

    def test_invalid_catalog(self):
        for rows in [[], {}, [dict(SLOT, start="99:00")]]:
            with self.assertRaises(ValueError):
                catalog_slots(rows)


if __name__ == "__main__":
    unittest.main()
