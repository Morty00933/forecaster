import unittest
from datetime import date

import numpy as np

from bakery.cases import Studio
from bakery.lab import report


class Waterfall(unittest.TestCase):
    def test_totals(self):
        s = Studio()
        for target in ["sales", "needs", "orders"]:
            r = report(s, date(2026, 12, 9), target, "past", "0,3,4", detail=True)
            name = (
                "События · дни недели"
                if target == "orders"
                else "Дни недели · план акций"
            )
            row = next(x for x in r["models"] if x["name"] == name)
            np.testing.assert_allclose(r["steps"]["event"], row["values"])
            trend = r["models"][16 if target == "orders" else 14]
            self.assertEqual(trend["name"], "Прошлый год · тренд")
            previous = np.asarray(r["previous"])
            self.assertEqual(previous.shape, (3, 52))
            weekly = previous.sum(axis=0)
            self.assertTrue(np.all(trend["values"] >= 0.7 * weekly - 1e-8))
            self.assertTrue(np.all(trend["values"] <= 1.3 * weekly + 1e-8))
