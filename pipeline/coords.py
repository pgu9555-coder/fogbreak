"""Official VALORANT world-to-minimap coordinate projection and zone mapping."""

import json
import math
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


class MapProjector:
    """Projects GRID world (x, y) coordinates onto normalized [u, v] in [0, 1]."""

    def __init__(self, maps_meta_path: Path) -> None:
        with open(maps_meta_path, "r", encoding="utf-8") as f:
            self._meta: Dict[str, Any] = json.load(f)

    @property
    def map_ids(self) -> List[str]:
        return list(self._meta.keys())

    def get_map_meta(self, map_id: str) -> Dict[str, Any]:
        key = map_id.lower()
        if key not in self._meta:
            raise KeyError(f"Unsupported map_id: {map_id}")
        return self._meta[key]

    def world_to_uv(self, map_id: str, world_x: float, world_y: float) -> Tuple[float, float]:
        """Apply official valorant-api.com axis-swapped affine transform."""
        m = self.get_map_meta(map_id)
        u = world_y * m["xMultiplier"] + m["xScalarToAdd"]
        v = world_x * m["yMultiplier"] + m["yScalarToAdd"]
        return (round(u, 4), round(v, 4))

    def aim_vector_to_yaw_rad(self, aim_x: float, aim_y: float) -> float:
        """Convert world aim vector (dx, dy) into minimap yaw angle (radians)."""
        # Because u tracks +y and v tracks -x in valorant-api.com transforms:
        du = aim_y
        dv = -aim_x
        return round(math.atan2(dv, du), 4)

    def nearest_zone(self, map_id: str, u: float, v: float) -> Tuple[str, str, float]:
        """Return (zone_id, label, distance) for normalized minimap coords [u, v]."""
        m = self.get_map_meta(map_id)
        best_id = "unknown"
        best_label = "Unknown"
        best_dist = float("inf")
        for c in m.get("callouts", []):
            dist = math.hypot(u - c["u"], v - c["v"])
            if dist < best_dist:
                best_dist = dist
                sr = c["superRegion"]
                reg = c["region"]
                best_id = f"{sr}_{reg}".lower().replace(" ", "_")
                best_label = f"{sr} {reg}" if sr not in ("Attacker Side", "Defender Side") else f"{sr.split()[0]} {reg}"
        return (best_id, best_label, round(best_dist, 4))

    def build_zone_catalog(self, map_id: str) -> List[Dict[str, Any]]:
        """Build frontend zone list directly from official valorant-api callouts."""
        m = self.get_map_meta(map_id)
        zones: List[Dict[str, Any]] = []
        seen = set()
        for c in m.get("callouts", []):
            sr = c["superRegion"]
            reg = c["region"]
            zid = f"{sr}_{reg}".lower().replace(" ", "_")
            if zid in seen:
                continue
            seen.add(zid)
            label = f"{sr} {reg}" if sr not in ("Attacker Side", "Defender Side") else f"{sr.split()[0]} {reg}"
            zones.append({
                "id": zid,
                "label": label,
                "center": [round(c["u"], 4), round(c["v"], 4)],
                "radius": 0.065 if reg in ("Main", "Long", "Site", "Bottom", "Short") else 0.055,
            })
        return zones

    @staticmethod
    def uv_distance_meters(u1: float, v1: float, u2: float, v2: float) -> float:
        """Approximate in-game meters between two normalized minimap points (~95m map span)."""
        return round(math.hypot(u1 - u2, v1 - v2) * 95.0, 1)
