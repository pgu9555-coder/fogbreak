"""Automated test suite for coordinate alignment, zero-leakage FOG rules, and scout.json integrity."""

import json
import sys
import unittest
from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = PIPELINE_DIR.parent
sys.path.insert(0, str(PIPELINE_DIR))

from coords import MapProjector  # noqa: E402
from econ_model import classify_econ_bucket, fit_and_evaluate_econ_model  # noqa: E402
from grid_parser import (  # noqa: E402
    FOG_WINDOW_MAX_SEC,
    MIN_RULE_LIFT,
    MIN_RULE_SUPPORT_ROUNDS,
    filter_statistically_valid_rules,
    is_isolated_op_death,
    is_legal_fog_signal,
)
from build_scout_json import MAPS_META_PATH, generate_dataset  # noqa: E402


class TestCoordinateProjection(unittest.TestCase):
    def setUp(self) -> None:
        self.projector = MapProjector(MAPS_META_PATH)

    def test_all_four_maps_present(self) -> None:
        self.assertEqual(set(self.projector.map_ids), {"ascent", "haven", "bind", "sunset"})

    def test_official_callout_bounds(self) -> None:
        for mid in self.projector.map_ids:
            zones = self.projector.build_zone_catalog(mid)
            self.assertGreaterEqual(len(zones), 15)
            for z in zones:
                u, v = z["center"]
                self.assertGreaterEqual(u, 0.0, f"{mid}:{z['id']} u out of bounds")
                self.assertLessEqual(u, 1.0, f"{mid}:{z['id']} u out of bounds")
                self.assertGreaterEqual(v, 0.0, f"{mid}:{z['id']} v out of bounds")
                self.assertLessEqual(v, 1.0, f"{mid}:{z['id']} v out of bounds")

    def test_ascent_affine_projection(self) -> None:
        # Origin (0,0) must map exactly to (xScalarToAdd, yScalarToAdd)
        u, v = self.projector.world_to_uv("ascent", 0.0, 0.0)
        self.assertAlmostEqual(u, 0.8139, places=3)
        self.assertAlmostEqual(v, 0.5732, places=3)


class TestZeroLeakageAndRules(unittest.TestCase):
    def test_fog_rejects_future_events(self) -> None:
        self.assertFalse(is_legal_fog_signal(15.1, "Recon Bolt", (0.5, 0.5), [(0.5, 0.5)]))
        self.assertTrue(is_legal_fog_signal(14.9, "Recon Bolt", (0.5, 0.5), [(0.9, 0.9)]))

    def test_fog_rejects_silent_far_tripwire(self) -> None:
        # Silent Cypher tripwire placed 40m away from attackers must NOT leak into FOG drill
        self.assertFalse(is_legal_fog_signal(5.0, "Trapwire", (0.15, 0.80), [(0.75, 0.25)]))
        # Same tripwire within 15m of an attacker IS audible/observable
        self.assertTrue(is_legal_fog_signal(5.0, "Trapwire", (0.50, 0.50), [(0.55, 0.50)]))

    def test_isolated_op_death_metric(self) -> None:
        self.assertTrue(is_isolated_op_death((0.40, 0.16), [(0.70, 0.50)], traded_within_3s=False))
        self.assertFalse(is_isolated_op_death((0.40, 0.16), [(0.45, 0.18)], traded_within_3s=False))
        self.assertFalse(is_isolated_op_death((0.40, 0.16), [(0.80, 0.80)], traded_within_3s=True))

    def test_rule_min_sample_threshold(self) -> None:
        candidates = [
            {"id": "weak", "confidence": 0.90, "baselineRate": 0.30, "totalMatchedRounds": 3, "evidence": [{"seriesId": "1"}]},
            {"id": "low_lift", "confidence": 0.50, "baselineRate": 0.45, "totalMatchedRounds": 15, "evidence": [{"seriesId": "1"}]},
            {"id": "strong", "confidence": 0.78, "baselineRate": 0.40, "totalMatchedRounds": 14, "evidence": [{"seriesId": "1"}]},
        ]
        valid = filter_statistically_valid_rules(candidates)
        self.assertEqual([r["id"] for r in valid], ["strong"])


class TestEconBacktestAndSchema(unittest.TestCase):
    def test_econ_classification(self) -> None:
        self.assertEqual(classify_econ_bucket(5500, 4200, 5, False), "FULL_BUY_SAVED")
        self.assertEqual(classify_econ_bucket(4900, 4000, 5, False), "FULL_BUY_FRESH")
        self.assertEqual(classify_econ_bucket(3200, 3200, 2, False), "POST_PISTOL")
        self.assertEqual(classify_econ_bucket(2100, 2000, 8, False), "LOW_ECON")

    def test_generated_scout_json_integrity(self) -> None:
        projector = MapProjector(MAPS_META_PATH)
        ds = generate_dataset(projector)
        self.assertIn("c9", ds["teams"])
        self.assertEqual(ds["teams"]["c9"]["mode"], "self")
        self.assertIn("sen", ds["teams"])
        self.assertIn("g2", ds["teams"])

        for tid, team in ds["teams"].items():
            for mid, bundle in team["maps"].items():
                # 1. Backtest calibration sanity
                bt = bundle["econOpModel"]["backtest"]
                self.assertGreaterEqual(bt["accuracy"], 0.55)
                self.assertLessEqual(bt["brierScore"], 0.25)
                # 2. All rules respect minimum sample threshold & carry real citations
                self.assertGreaterEqual(len(bundle["rules"]), 2)
                for r in bundle["rules"]:
                    self.assertGreaterEqual(r["totalMatchedRounds"], MIN_RULE_SUPPORT_ROUNDS)
                    self.assertGreaterEqual(r["confidence"] - r["baselineRate"], MIN_RULE_LIFT - 1e-6)
                    self.assertTrue(len(r["evidence"]) >= 1)
                # 3. All FOG drills strictly respect t <= 15s
                self.assertEqual(len(bundle["fogDrills"]), 3)
                for fd in bundle["fogDrills"]:
                    for u in fd["visibleSignals"]["utilities"]:
                        self.assertLessEqual(u["tSec"], FOG_WINDOW_MAX_SEC)
                        self.assertTrue(0 <= u["from"][0] <= 1 and 0 <= u["from"][1] <= 1)
                        self.assertTrue(0 <= u["to"][0] <= 1 and 0 <= u["to"][1] <= 1)
                # 4. All BREAK slices have exact [-5, 5] window and 3-line pocket card
                self.assertEqual(len(bundle["breakSlices"]), 3)
                for bs in bundle["breakSlices"]:
                    self.assertEqual(bs["windowSec"], [-5, 5])
                    pc = bs["pocketCard"]
                    self.assertTrue(pc["trigger"] and pc["counterExec"] and pc["fallback"])


if __name__ == "__main__":
    unittest.main()
