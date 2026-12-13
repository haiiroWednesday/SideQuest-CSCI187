"""Compare the public CSI roster with explicitly linked organizer sources."""
import html
import json
from pathlib import Path
import re
import sys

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


def audit(page, sources):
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
    return dict(directory=DIRECTORY, distinctNames=len(names), linked=linked,
                missingAliases=sorted(set(LINKS) - names),
                needsSourceCheck={k: [n for n in v if n not in linked] for k, v in groups.items()})


if __name__ == "__main__":
    manifest = Path(__file__).resolve().parents[1] / "data/campus-event-sources.json"
    print(json.dumps(audit(sys.stdin.read(), json.loads(manifest.read_text())["sources"]),
                     ensure_ascii=False, indent=2))
