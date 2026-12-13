import unittest
from audit_club_directory import audit, CATEGORIES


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


if __name__ == "__main__":
    unittest.main()
