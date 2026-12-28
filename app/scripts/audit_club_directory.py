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
    "Japanese Student Association": "scu-jsa-calendar",
    "Abide": "scu-abide-schedule",
    "National Society of Black Engineers (NSBE)": "scu-nsbe-calendar",
    "Society of Hispanic Professional Engineers (SHPE)": "scu-shpe-calendar",
    "Society of Physics Students": "scu-sps-calendar",
    "Queer & Qualified": "scu-queer-qualified-calendar",
    "Chinese Student Association": "scu-csa-calendar",
    "Society of Women Engineers (SWE)": "scu-swe-calendar",
}

# Match the current directory spelling. Two groups share "ASA", and the
# Chinese Students & Scholars Association is a different club from CSA.
MCC_PROFILES = {
    "African Student Association": "asa",
    "Asian Pacific-Islander Student Union": "apsu",
    "Barkada of SCU": "barkada",
    "Chinese Student Association": "csa",
    "Hermanas Unidas de SCU": "hermanas",
    "Igwebuike": "igwe",
    "Intandesh": "intandesh",
    "Japanese Student Association": "jsa",
    "Ka Mana`o O Hawai`i": "hawaii",
    "Korean Student Association": "ksa",
    "Latiné Student Union": "lsu",
    "Middle Eastern & North African Club": "mena-middle-eastern-north-african",
    "QPOC Association (QPOCA)": "qpoca",
    "Together for Ladies of Color": "togetherladiesincolor",
    "Undocumented Students & Allies Association (USAA)": "usaa-undocumented-student-allies-association",
    "Vietnamese Student Association": "vsa",
}


def exact(name):
    return ' '.join(name.casefold().split())


def alias(name):
    name = re.sub(r'\s*\([^()]*\)\s*$', '', name)
    name = unicodedata.normalize('NFKD', name.casefold())
    name = ''.join(c for c in name if not unicodedata.combining(c))
    return ' '.join(re.sub(r'[^a-z0-9]+', ' ', name.replace('&', ' and ')).split())


def checked(rows, historical=False):
    if not isinstance(rows, list) or not rows or len(rows) > 1000:
        raise ValueError('Expected a bounded nonempty roster')
    out = []
    keys = set()
    for row in rows:
        if not isinstance(row, list) or len(row) != (3 if historical else 2):
            raise ValueError('Use projected roster fields only')
        category, name = row[:2]
        if not isinstance(category, str) or not isinstance(name, str) or not name.strip() or not category.strip() or any(len(s) > 200 or re.search(r'https?://|[<>\x00-\x1f]|@[^\s]+\.', s) for s in [category, name]):
            raise ValueError('Unexpected roster text')
        if historical and type(row[2]) is not bool:
            raise ValueError('Schedule flag must be boolean')
        key = (exact(category), exact(name))
        if key in keys:
            raise ValueError('Duplicate roster row; review source projection')
        keys.add(key)
        out.append(row)
    return out


def compare(old, current):
    old, current = checked(old, True), checked(current)
    by_exact = {}
    by_alias = {}
    for category, name in current:
        by_exact.setdefault(exact(name), []).append((category, name))
        by_alias.setdefault(alias(name), []).append((category, name))
    old_alias_counts = {}
    old_exact_counts = {}
    for _, name, _ in old:
        old_alias_counts[alias(name)] = old_alias_counts.get(alias(name), 0) + 1
        old_exact_counts[exact(name)] = old_exact_counts.get(exact(name), 0) + 1
    matches, changed, proposals, ambiguous, unresolved = [], [], [], [], []
    for category, name, scheduled in old:
        item = dict(historicalName=name, historicalCategory=category, historicalSchedule=scheduled)
        hits = by_exact.get(exact(name), [])
        if len(hits) == 1 and old_exact_counts[exact(name)] == 1:
            new_category, new_name = hits[0]
            match = dict(item, currentName=new_name, currentCategory=new_category)
            matches.append(match)
            if exact(category) != exact(new_category):
                changed.append(match)
        elif hits:
            ambiguous.append(dict(item, candidates=hits, reason='multiple-exact-names'))
        else:
            possible = by_alias.get(alias(name), [])
            if alias(name) and len(possible) == 1 and old_alias_counts[alias(name)] == 1:
                new_category, new_name = possible[0]
                proposals.append(dict(item, candidateName=new_name, candidateCategory=new_category, state='needs-identity-review'))
            elif possible:
                ambiguous.append(dict(item, candidates=possible, reason='alias-collision'))
            else:
                unresolved.append(item)
    return dict(reviewOnly=True, published=0, historicalRows=len(old), currentRows=len(current),
                historicalSchedules=sum(row[2] for row in old), exactNameMatches=len(matches),
                exactScheduledNames=sum(row['historicalSchedule'] for row in matches),
                categoryChanges=changed, aliasProposals=proposals, ambiguousNames=ambiguous,
                unresolvedNames=unresolved)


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
    for name in sorted(names.intersection(MCC_PROFILES)):
        mcc = registry["scu-mcc-profiles"]
        # Keep a separately linked club calendar, even when its time conflicts.
        linked[name] = dict(linked.get(name, mcc), mccProfile=mcc["page"] + MCC_PROFILES[name])
    result = dict(directory=DIRECTORY, distinctNames=len(names), linked=linked,
                missingAliases=sorted((set(LINKS) | set(MCC_PROFILES)) - names),
                needsSourceCheck={k: [n for n in v if n not in linked] for k, v in groups.items()})
    if historical is not None:
        result["reconciliation"] = compare(historical, [[k, name] for k, names in groups.items() for name in names])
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
