"""Compare the public CSI roster with explicitly linked organizer sources."""
import html
import json
from pathlib import Path
import re
import sys
import argparse
import unicodedata

DIRECTORY = "https://www.scu.edu/csi/organizations/directory/"
CATEGORIES = ("Academic & Professional", "Business", "Cultural", "Engineering",
              "Faith-Based", "Performance Arts", "Recreational", "Service",
              "Social Justice", "Special Interest")
LINKS = {
    "Association for Computing Machinery (ACM)": "scu-acm-calendar",
    "Association for Computing Machinery - Women's Chapter (ACM-W)": "scu-acmw-archive",
    "Society of Physics Students": "scu-sps-calendar",
    "Queer & Qualified": "scu-queer-qualified-calendar",
    "Chinese Student Association": "scu-csa-calendar",
    "Society of Women Engineers (SWE)": "scu-swe-calendar",
}


def normalized(name):
    return " ".join(name.casefold().split())


def alias_key(name):
    name = re.sub(r"\s*\([^()]*\)\s*$", "", normalized(name))
    name = unicodedata.normalize("NFKD", name.replace("&", " and "))
    return " ".join("".join(c if c.isalnum() else " " for c in name
                           if not unicodedata.combining(c)).split())


def reconcile(groups, historical):
    """Compare a projected list of names only. Candidate aliases never change LINKS."""
    if not isinstance(historical, list) or not 0 < len(historical) <= 1000:
        raise ValueError("Invalid historical roster")
    current = {}
    for category, names in groups.items():
        for name in names:
            current.setdefault(name, set()).add(category)
    seen = set()
    result = []
    for row in historical:
        if (not isinstance(row, dict) or set(row) != {"name", "category", "scheduled"}
                or row["category"] not in CATEGORIES or type(row["scheduled"]) is not bool
                or not isinstance(row["name"], str) or not 1 <= len(row["name"]) <= 160
                or re.search(r"[<>\\\r\n]|https?://|@\S+\.", row["name"])):
            raise ValueError("Expected projected historical fields only")
        name = normalized(row["name"])
        if not alias_key(name) or name in seen:
            raise ValueError("Invalid or repeated historical name")
        seen.add(name)
        exact = sorted(n for n in current if normalized(n) == name)
        candidates = exact or sorted(n for n in current if alias_key(n) == alias_key(name))
        state = "exact" if len(exact) == 1 else "review" if candidates else "unresolved"
        result.append(dict(name=row["name"], state=state, candidates=candidates,
                           scheduled=row["scheduled"], categoryChanged=(
                               row["category"] not in current[exact[0]] if state == "exact" else None)))
    return result


def audit(page, sources, historical=None):
    registry = {s["id"]: s for s in sources}
    groups = {}
    for panel in page.split('class="default-accordion accordion-item h5 text-sans-light">')[1:]:
        category = html.unescape(panel.split("<", 1)[0].strip())
        body = re.search(r'role="tabpanel"[^>]*>\s*<p>(.*?)</p>\s*</div>', panel, re.S)
        if category in groups or not body:
            raise ValueError("Unexpected CSI panel layout")
        names = [html.unescape(name).strip() for name in re.split(r"<br\s*/?>", body[1])]
        if any(not name or "<" in name or re.search(r"@[^\s]+\.", name) for name in names):
            raise ValueError("Check CSI roster markup")
        groups[category] = names
    if set(groups) != set(CATEGORIES):
        raise ValueError("Review changed CSI categories")
    names = {name for group in groups.values() for name in group}
    linked = {name: registry[LINKS[name]] for name in sorted(names.intersection(LINKS))}
    result = dict(directory=DIRECTORY, distinctNames=len(names), linked=linked,
                missingAliases=sorted(set(LINKS) - names),
                needsSourceCheck={k: [n for n in v if n not in linked] for k, v in groups.items()})
    if historical is not None:
        result["reconciliation"] = reconcile(groups, historical)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--historical", type=Path)
    path = parser.parse_args().historical
    historical = None
    if path:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 250000:
            parser.error("Invalid historical input")
        historical = json.loads(path.read_text(encoding="utf-8"))
    manifest = Path(__file__).resolve().parents[1] / "data/campus-event-sources.json"
    print(json.dumps(audit(sys.stdin.read(), json.loads(manifest.read_text())["sources"], historical),
                     ensure_ascii=False, indent=2))
