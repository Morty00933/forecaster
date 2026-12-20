import hashlib
import json
import unittest
from datetime import date
from pathlib import Path

import numpy as np

from bakery.cases import Studio
from bakery.lab import calculate, report
from bakery.market import CUT, top
from bakery.workspace import observations
from vendor.forecast_math import weekly


class Lab(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = Studio()
        cls.today = date(2026, 12, 9)

    def test_sources(self):
        root = Path(__file__).resolve().parents[1] / "vendor"
        manifest = json.loads((root / "manifest.json").read_text())
        self.assertEqual(
            set(manifest), {"forecast-ml", "forecast-math", "forecast-evaluation"}
        )
        for entry in manifest.values():
            self.assertRegex(entry["commit"], "^[0-9a-f]{40}$")
            for file, digest in entry["files"].items():
                self.assertEqual(
                    hashlib.sha256((root / file).read_bytes()).hexdigest(), digest
                )

    def test_selection(self):
        for ids in ("", "-1", "1,01", "762", "1,", "x"):
            with self.assertRaises(ValueError):
                report(self.s, self.today, "orders", "past", ids)

    def test_lab_panels(self):
        for target in ("orders", "sales", "needs"):
            past = report(self.s, self.today, target, "past", "2,7", detail=True)
            self.assertIsNone(past["assignment"])
            self.assertEqual(len(past["diagnostics"]["ms"]), len(past["models"]))
            for entry, matrix in zip(
                past["models"], past["panel"]["values"], strict=True
            ):
                np.testing.assert_allclose(np.sum(matrix, axis=0), entry["values"])
            future = report(self.s, self.today, target, "future", "2,7", detail=True)
            self.assertIsNone(future["panel"]["actual"])
            if target == "needs":
                self.assertIsNone(future["assignment"])
                continue
            expected = np.argmin(
                np.abs(np.array(past["panel"]["values"]) - past["panel"]["actual"]).sum(
                    2
                ),
                axis=0,
            )
            np.testing.assert_array_equal(expected, future["assignment"])
            self.assertEqual(len(past["diagnostics"]["CatBoost"]), 15)
            self.assertEqual(len(past["diagnostics"]["Ridge"]), 15)
            self.assertEqual(len(past["diagnostics"]["LightGBM"]), 15)

    def test_accuracy(self):
        ix = top(self.s.past)
        result = report(self.s, self.today, "orders", "past", ",".join(map(str, ix)))
        self.assertEqual(result["count"], 100)
        self.assertEqual(len(result["models"]), 39)
        np.testing.assert_equal(result["actual"], weekly(self.s.actual[ix]).sum(0))
        for model in result["models"]:
            self.assertEqual(model["metrics"]["rows"], 5200)
            self.assertEqual(model["metrics"]["coverage"], 1)
            self.assertEqual(len(model["quarters"]), 4)
        other = report(self.s, self.today, "sales", "past", "0")
        np.testing.assert_equal(
            other["actual"], weekly(observations(self.s.actual, CUT)["sales"])[0]
        )
        self.assertEqual(len(other["models"]), 39)

    def test_future_and_needs(self):
        for target in ("needs", "orders", "sales"):
            result = report(self.s, self.today, target, "future", "0,4")
            self.assertEqual(result["dates"][0], "2026-12-07")
            self.assertIsNone(result["actual"])
            self.assertEqual(len(result["models"]), 33 if target == "needs" else 39)
            for row in result["models"]:
                self.assertEqual(len(row["values"]), 52)
                self.assertNotIn("metrics", row)
            json.dumps(result, allow_nan=False)
        r = report(self.s, self.today, "needs", "past", "0,4")
        self.assertEqual(r["cycle"], [1, 5])
        self.assertIsNone(r["reference"])

    def test_isolation(self):
        s = Studio()
        before = {k: calculate(s, CUT, k)[0] for k in ("needs", "orders", "sales")}
        s.actual[:] = 0
        calculate.cache_clear()
        for target, original in before.items():
            after = calculate(s, CUT, target)[0]
            for a, b in zip(original, after, strict=True):
                np.testing.assert_equal(a[2], b[2])
        empty = report(s, self.today, "orders", "past", "0,1", detail=True)
        for model in empty["models"]:
            m = model["metrics"]
            self.assertEqual((m["fa"], m["wape"], m["bias"]), (None, None, None))
            self.assertAlmostEqual(m["mae"] * m["rows"], m["excess"])
