import json
import unittest

import numpy as np

from bakery.__main__ import TASKS
from bakery.cases import Studio, distribute, monitor, stock, switches, weather
from bakery.market import regression, score, top


class Scenarios(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.shop = Studio()

    def test_examples(self):
        for task in TASKS:
            with self.subTest(task=task):
                self.assertTrue(json.dumps(self.shop.example(task), allow_nan=False))

    def test_catalog(self):
        for field, n in (("code", 762), ("label", 762), ("kind", 32), ("family", 4)):
            self.assertEqual(len({p[field] for p in self.shop.items}), n)

    def test_scope(self):
        self.assertEqual(self.shop.report(14, scope="top")["count"], 100)
        self.assertEqual(self.shop.report(52)["count"] * 52, 39624)

    def test_rank(self):
        q = np.ones((110, 728))
        q[105, 0] = 9999
        q[102, -1] = 2
        self.assertEqual(top(q)[0], 102)
        self.assertNotIn(105, top(q))

    def test_group_sum(self):
        for n in (14, 52):
            for scope in ("all", "top"):
                whole = self.shop.report(n, scope=scope)
                parts = [
                    self.shop.report(n, group=g, scope=scope)
                    for g in {r["family"] for r in self.shop.items}
                ]
                for k in ("actual", "plan"):
                    self.assertEqual(
                        whole[k], np.sum([r[k] for r in parts], axis=0).tolist()
                    )

    def test_bad_filter(self):
        with self.assertRaises(ValueError):
            self.shop.report(14, kind="Кекс", code="P1001")

    def test_no_cancellation(self):
        self.assertEqual(score(np.array([2, 4]), np.array([4, 2]))["fa"], 33.3)

    def test_empty_base(self):
        self.assertIsNone(score(np.zeros(4), np.ones(4))["fa"])
        np.testing.assert_allclose(regression(np.zeros((1, 60)), np.zeros((1, 74))), 0)

    def test_missing(self):
        with self.assertRaises(ValueError):
            score(np.array([0]), np.array([np.nan]))

    def test_mass(self):
        _, data = self.shop.example("dispatch")
        self.assertEqual(
            sum(r[-1] for r in data),
            sum(self.shop.report(14, code="P1001")["plan"][:7]),
        )
        self.assertEqual(distribute(5, [1, 1, 1]), [2, 2, 1])

    def test_inventory(self):
        self.assertEqual(
            list(stock([4, 8], 2, {1: 10})), [[1, 0, 4, 0, 2], [2, 10, 8, 2, 0]]
        )

    def test_factors(self):
        self.assertEqual(
            switches([("type", {"Сезон": False}), ("product", {"Сезон": True})])[1],
            ["Сезон", "Да", "product"],
        )

    def test_weather(self):
        self.assertEqual(list(weather([None, 0])), [[1, "Нет данных", "—"], [2, 0, 18]])

    def test_unknown_frame(self):
        self.assertEqual(list(monitor("!!?+++")), ["—"] + ["Проверить"] * 4 + ["—"])
