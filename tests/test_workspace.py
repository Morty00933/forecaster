import unittest
from datetime import date

import numpy as np

from bakery.cases import Studio
from bakery.market import top
from bakery.workspace import build_workspace, forecast


class WorkspaceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.shop = Studio()
        cls.rows = build_workspace(cls.shop, date(2026, 12, 9))

    def test_calendar_and_totals(self):
        past = self.rows["past"]
        future = self.rows["future"]
        self.assertEqual(past["dates"][-1], "2025-12-28")
        self.assertEqual(future["dates"][0], "2026-11-30")
        self.assertEqual(future["dates"][34], "2027-01-03")
        self.assertEqual(future["dates"][9], self.rows["today"])
        for section in (past, future):
            days = 371 if section is future else 364
            self.assertEqual(len(set(section["dates"])), days)
            self.assertEqual(len(set(section["leaders"])), 100)
            for key, data in section["data"].items():
                values = np.asarray(data)
                size = (
                    9
                    if section is future and key in ("actual", "sales", "ship", "short")
                    else days
                )
                self.assertEqual(values.shape, (762, size))
                self.assertTrue((values >= 0).all())
        daily = np.asarray(past["data"]["season"])
        np.testing.assert_array_equal(
            daily.reshape(762, 52, 7).sum(2), self.shop.windows[52][1]
        )

    def test_no_future_observations(self):
        other = Studio()
        other.actual[:] = 0
        test = build_workspace(other)["past"]
        self.assertEqual(test["leaders"], top(other.past).tolist())
        for name in (
            "promo",
            "season",
            "previous",
            "median",
            "regular",
            "average",
            "smooth",
            "blend",
        ):
            self.assertEqual(test["data"][name], self.rows["past"]["data"][name])

    def test_rollover(self):
        later = build_workspace(self.shop, date(2026, 12, 14))["future"]
        earlier = self.rows["future"]
        for key in (
            "actual",
            "sales",
            "ship",
            "season",
            "promo",
            "blend",
            "smooth",
            "average",
        ):
            for row, prev in zip(later["data"][key], earlier["data"][key], strict=True):
                self.assertEqual(row[:2], prev[7:9])
        self.assertEqual(len(later["data"]["actual"][0]), 7)

    def test_zero_and_short_series(self):
        calendar = np.zeros((1, 364))
        for data in forecast(np.zeros((1, 728)), calendar).values():
            self.assertFalse(data.any())
        with self.assertRaises(ValueError):
            forecast(np.zeros((1, 727)), calendar)
