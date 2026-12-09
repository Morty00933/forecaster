import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi.testclient import TestClient

from review.api import create_app


class PlanTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "test.sqlite"
        self.client = TestClient(create_app(self.path))
        self.url = "/api/plans/P1001"
        self.change = {"units": 0, "version": 0, "reason": "Магазин закрыт"}

    def test_conflict_and_restart(self):
        self.assertEqual(len(self.client.get("/api/products").json()), 762)
        original = self.client.get(self.url).json()
        self.assertEqual(original["week"], "2024-12-30")
        self.assertGreater(original["base"], 0)

        def submit(_):
            return self.client.put(self.url, json=self.change).status_code

        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(sorted(pool.map(submit, [1, 2])), [200, 409])
        restored = TestClient(create_app(self.path)).get(self.url).json()
        self.assertEqual(restored["units"], 0)
        self.assertEqual(restored["base"], original["base"])
        self.assertEqual(len(restored["history"]), 1)
        self.assertEqual(restored["history"][0]["reason"], self.change["reason"])
        self.assertEqual(self.client.get("/api/plans/P1002").json()["version"], 0)

    def test_history_during_edits(self):
        for i in range(23):
            change = dict(self.change, version=i, units=i)
            self.assertEqual(self.client.put(self.url, json=change).status_code, 200)
        page = self.client.get(self.url).json()["history"]
        self.assertEqual(len(page), 20)
        change = dict(self.change, version=23, units=23)
        self.assertEqual(self.client.put(self.url, json=change).status_code, 200)
        url = self.url + "/history?before="
        older = self.client.get(url + str(page[-1]["version"])).json()
        self.assertEqual([x["version"] for x in page + older], list(range(23, 0, -1)))
        self.assertEqual(self.client.get(url + "1").json(), [])
        for bad in ("0", str(2**63)):
            self.assertEqual(self.client.get(url + bad).status_code, 422)
        self.assertEqual(
            self.client.get(url.replace("P1001", "unknown") + "4").status_code, 404
        )

    def test_invalid(self):
        for bad in [
            {"units": -1},
            {"units": True},
            {"units": 0.25},
            {"reason": "  "},
            {"version": -1},
        ]:
            self.assertEqual(
                self.client.put(self.url, json=self.change | bad).status_code, 422
            )
        self.assertEqual(
            self.client.put("/api/plans/invalid", json=self.change).status_code, 404
        )
        self.assertEqual(self.client.get(self.url).json()["history"], [])
