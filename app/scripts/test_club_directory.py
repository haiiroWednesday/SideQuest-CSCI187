import unittest
import json
from pathlib import Path
from audit_club_directory import audit, CATEGORIES, compare


class DirectoryTest(unittest.TestCase):
    def setUp(self):
        self.page = ''.join(
            f'<h3 class="default-accordion accordion-item h5 text-sans-light">{name}</h3>'
            '<div role="tabpanel"><p>Blockchain@SCU<br />Queer &amp; Qualified</p></div>'
            for name in CATEGORIES)
        self.sources = [{"id": "scu-queer-qualified-calendar"}]

    def test_exact_alias_and_repeated_names(self):
        result = audit(self.page, self.sources)
        self.assertEqual(result["distinctNames"], 2)
        self.assertEqual(result["needsSourceCheck"]["Engineering"], ["Blockchain@SCU"])
        self.assertEqual(result["linked"]["Queer & Qualified"], self.sources[0])

    def test_layout_change_and_contact_data(self):
        for token in ["Engineering", "tabpanel", "Blockchain@SCU"]:
            with self.assertRaises(ValueError):
                audit(self.page.replace(token, "student@example.org"), self.sources)


class RosterAudit(unittest.TestCase):
    def test_exact_name_category_change(self):
        r = compare([['Academic',' Example Club ',True]], [['Business','example club']])
        self.assertEqual(r['exactNameMatches'], 1)
        self.assertEqual(r['exactScheduledNames'], 1)
        self.assertEqual(len(r['categoryChanges']), 1)
        self.assertEqual(r['published'], 0)

    def test_acronym_and_accent_are_review_only(self):
        r = compare([['Cultural','Ballet Folklorico',True]], [['Cultural','Ballet Folklórico (BF)']])
        self.assertEqual(r['exactNameMatches'], 0)
        self.assertEqual(r['aliasProposals'][0]['state'], 'needs-identity-review')
        self.assertTrue(r['reviewOnly'])

    def test_multiple_current_matches_are_not_merged(self):
        r = compare([['Historical','Example Club',True]], [['A','Example Club (A)'],['B','Example Club (B)']])
        self.assertEqual(r['aliasProposals'], [])
        self.assertEqual(r['ambiguousNames'][0]['reason'], 'alias-collision')

    def test_multiple_old_aliases_are_not_merged(self):
        r = compare([['A','Example & Club',False],['A','Example and Club (EC)',True]], [['B','Example and Club']])
        self.assertEqual(r['aliasProposals'], [])
        self.assertEqual(len(r['ambiguousNames']), 2)

    def test_multiple_historical_exact_names_need_review(self):
        r = compare([['A','Example Club',True],['B','Example Club',False]], [['C','Example Club']])
        self.assertEqual(r['exactNameMatches'], 0)
        self.assertEqual(len(r['ambiguousNames']), 2)

    def test_replay_projected_public_rosters(self):
        base = Path(__file__).parent / 'campus-intake/fixtures/rosters'
        r = compare(json.loads((base/'historical-roster.json').read_text()),
                    json.loads((base/'current-roster.json').read_text()))
        self.assertEqual((r['historicalRows'], r['currentRows'], r['historicalSchedules']), (157,162,43))
        self.assertEqual((r['exactNameMatches'], r['exactScheduledNames']), (53,17))
        self.assertEqual((len(r['categoryChanges']), len(r['aliasProposals']), len(r['unresolvedNames'])), (13,20,84))
        self.assertEqual(r['published'], 0)

    def test_no_match_is_not_inactive(self):
        r = compare([['A','Old Club',True]], [['B','New Club']])
        self.assertEqual(len(r['unresolvedNames']), 1)
        self.assertNotIn('inactive', str(r).lower())

    def test_reject_extra_fields_and_nonboolean(self):
        for old in [[['A','Club',True,'contact']], [['A','Club','yes']], [['A','person@example.com',True]]]:
            with self.subTest(old=old), self.assertRaises(ValueError):
                compare(old, [['B','Other Club']])

    def test_reject_duplicate_rows(self):
        with self.assertRaises(ValueError):
            compare([['A','Club',True]], [['B','Other Club'],['b','other club']])

if __name__ == '__main__':
    unittest.main()
