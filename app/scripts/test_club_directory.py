import unittest
from audit_club_directory import audit, CATEGORIES, reconcile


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


    def test_historical_identity(self):
        groups = {CATEGORIES[1]: ["Study Club", "Arts & Crafts (AC)", "Arts and Crafts (A)",
                                  "Café Club", "K-Pop"]}
        def row(name):
            return dict(name=name, category=CATEGORIES[0], scheduled=True)
        result = reconcile(groups, [row(n) for n in ["study  CLUB", "Arts and Crafts", "Cafe Club", "KPOP"]])
        self.assertEqual([r["state"] for r in result], ["exact", "review", "review", "unresolved"])
        self.assertTrue(result[0]["categoryChanged"])
        self.assertEqual(len(result[1]["candidates"]), 2)
        self.assertIsNone(result[2]["categoryChanged"])
        self.assertTrue(all(r["scheduled"] for r in result))

    def test_reject_unprojected_or_duplicate_history(self):
        row = dict(name="Club", category=CATEGORIES[0], scheduled=False)
        for rows in [[], [row, row], [dict(row, email="private")], [dict(row, scheduled=1)],
                     [dict(row, name="a@example.org")], [dict(row, name="  ")], [dict(row, category="Unknown")]]:
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                reconcile({}, rows)


if __name__ == "__main__":
    unittest.main()
