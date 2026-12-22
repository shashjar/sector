import unittest

from review_projections import issue


class ReviewProjections(unittest.TestCase):
    runway = {"RWY_LEN": "3220", "RWY_WIDTH": "60"}
    candidate = {"lengthFt": 3220, "widthFt": 60, "designator": "09/27", "headings": [75, 255]}

    def test_consistent_headings(self):
        self.assertIsNone(issue(self.candidate, self.runway))
        north = {**self.candidate, "designator": "18L/36R", "headings": [181, 1]}
        self.assertIsNone(issue(north, self.runway))

    def test_requires_matching_dimensions(self):
        self.assertIsNotNone(issue(self.candidate, None))
        self.assertIsNotNone(issue({**self.candidate, "widthFt": 70}, self.runway))
        self.assertIsNotNone(issue({**self.candidate, "lengthFt": None}, self.runway))

    def test_rejects_missing_and_conflicting_bearings(self):
        for designator, headings in [
            ("NW/SE", [315, 135]), ("06/24", [None, 309]), ("06/24", [129, 309]),
            ("09/27", [75, 250]), ("09/26", [75, 255]), ("09L/27L", [75, 255]),
        ]:
            with self.subTest(designator=designator, headings=headings):
                candidate = {**self.candidate, "designator": designator, "headings": headings}
                self.assertIsNotNone(issue(candidate, self.runway))


if __name__ == "__main__":
    unittest.main()
