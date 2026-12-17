import unittest
from datetime import date

import numpy as np

from bakery.cases import Studio
from bakery.experiments import experiment
from bakery.lab import calculate
from bakery.market import CUT


class Experiments(unittest.TestCase):
    def test_bad_selection(self):
        for target, index in (("needs", 0), ("orders", -1), ("sales", 762)):
            with self.assertRaises(ValueError):
                experiment(Studio(), date(2026, 12, 16), target, "past", index)

    def test_folds_and_local_contributions(self):
        studio = Studio()
        data = experiment(studio, date(2026, 12, 16), "orders", "past", 2)
        panels = calculate(studio, CUT, "orders")[0]
        self.assertEqual(np.shape(data["folds"]), (4, 40, 13))
        self.assertEqual(np.shape(data["training"]), (4, 26))
        for q in range(1, 4):
            np.testing.assert_allclose(
                data["training"][q][-13:], data["actual"][(q - 1) * 13 : q * 13]
            )
        for i, name in ((33, "CatBoost"), (35, "LightGBM")):
            raw = np.asarray(data["shap"][name]).sum(1)
            np.testing.assert_allclose(np.maximum(raw, 0), panels[i][2][2], atol=1e-6)
            np.testing.assert_allclose(data["folds"][0][i], panels[i][2][2, :13])
        np.testing.assert_allclose(data["actual"], studio.actual[2].reshape(52, 7).sum(1))
        second = np.asarray(data["folds"][1])
        studio.actual[:, 91:] += 900
        calculate.cache_clear()
        later = calculate(studio, CUT + 91, "orders")
        np.testing.assert_allclose(second[:-1], [m[2][2, :13] for m in later[0]])
