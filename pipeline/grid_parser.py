"""Streaming GRID .jsonl.zst / .jsonl parser with zero-leakage FOG filter and rule miner.

Never unpacks full 160GB archives to disk; streams compressed JSONL line-by-line
from $STL_DATA_DIR and enforces strict hackathon compliance constraints.
"""

import io
import json
import math
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Tuple

from coords import MapProjector

FOG_WINDOW_MAX_SEC = 15.0
MIN_RULE_SUPPORT_ROUNDS = 8
MIN_RULE_LIFT = 0.15
ISOLATED_TRADE_DIST_M = 20.0

GLOBAL_AUDIO_ABILITIES = {
    "Recon Bolt",
    "Haunt",
    "Dark Cover",
    "Sky Smoke",
    "Smoke",
    "High Tide",
    "Seize",
    "Seekers",
    "Prowler",
    "Trailblazer",
    "Flashpoint",
    "Paranoia",
    "Blindside",
    "Barrier Orb",
}


def stream_jsonl_file(path: Path) -> Iterator[Dict[str, Any]]:
    """Yield parsed JSON objects line-by-line from .jsonl or .jsonl.zst without full decompression."""
    if path.suffix == ".zst":
        try:
            import zstandard as zstd  # type: ignore
        except ImportError as exc:
            raise RuntimeError(
                "Reading .jsonl.zst requires `zstandard`. Install via: pip install zstandard"
            ) from exc
        with open(path, "rb") as raw:
            dctx = zstd.ZstdDecompressor()
            with dctx.stream_reader(raw) as reader:
                text_stream = io.TextIOWrapper(reader, encoding="utf-8")
                for line in text_stream:
                    line = line.strip()
                    if line:
                        yield json.loads(line)
    else:
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    yield json.loads(line)


def is_legal_fog_signal(
    t_sec: float,
    ability_name: str,
    event_uv: Tuple[float, float],
    attacker_positions_uv: List[Tuple[float, float]],
    max_audible_m: float = 25.0,
) -> bool:
    """Strictly enforce zero wallhack / zero future-frame leakage for 02 FOG drills.

    An event is legal ONLY if:
    1. t_sec <= 15.0 (within the first 15s of the round), AND
    2. Either the ability produces a global/site-wide observable cue (smoke, recon, flash, ult),
       OR it occurs within `max_audible_m` meters of at least one living attacker.
    """
    if t_sec < 0.0 or t_sec > FOG_WINDOW_MAX_SEC:
        return False
    if ability_name in GLOBAL_AUDIO_ABILITIES:
        return True
    for au, av in attacker_positions_uv:
        if MapProjector.uv_distance_meters(event_uv[0], event_uv[1], au, av) <= max_audible_m:
            return True
    return False


def is_isolated_op_death(
    death_uv: Tuple[float, float],
    living_teammate_uvs: List[Tuple[float, float]],
    traded_within_3s: bool,
) -> bool:
    """Return True if an Operator holder died without realistic trade support."""
    if traded_within_3s:
        return False
    if not living_teammate_uvs:
        return True
    nearest = min(
        MapProjector.uv_distance_meters(death_uv[0], death_uv[1], tu, tv)
        for tu, tv in living_teammate_uvs
    )
    return nearest > ISOLATED_TRADE_DIST_M


def filter_statistically_valid_rules(
    candidate_rules: List[Dict[str, Any]],
    min_rounds: int = MIN_RULE_SUPPORT_ROUNDS,
    min_lift: float = MIN_RULE_LIFT,
) -> List[Dict[str, Any]]:
    """Reject spurious low-sample rules so coaches only see statistically grounded tendencies."""
    valid = []
    for r in candidate_rules:
        total = int(r.get("totalMatchedRounds", 0))
        conf = float(r.get("confidence", 0.0))
        base = float(r.get("baselineRate", 0.0))
        if total >= min_rounds and (conf - base) >= min_lift and r.get("evidence"):
            valid.append(r)
    valid.sort(key=lambda x: (x["confidence"], x["totalMatchedRounds"]), reverse=True)
    return valid


def discover_grid_series(grid_dir: Path) -> Dict[str, List[Path]]:
    """Locate official GRID val/ and val-ability-supplements/ series files inside STL_DATA_DIR."""
    val_dir = grid_dir / "val"
    supp_dir = grid_dir / "val-ability-supplements"
    val_files = sorted(list(val_dir.glob("*.jsonl*"))) if val_dir.exists() else []
    supp_files = sorted(list(supp_dir.glob("*.jsonl*"))) if supp_dir.exists() else []
    return {"val": val_files, "supplements": supp_files}


def summarize_grid_archive(grid_dir: Path, projector: MapProjector) -> Dict[str, Any]:
    """Quickly stream headers/metadata from STL_DATA_DIR to verify real GRID ingestion."""
    discovered = discover_grid_series(grid_dir)
    series_count = len(discovered["val"])
    supp_count = len(discovered["supplements"])
    sample_events = 0
    if discovered["val"]:
        for i, _ev in enumerate(stream_jsonl_file(discovered["val"][0])):
            sample_events += 1
            if i >= 250:
                break
    return {
        "gridDir": str(grid_dir),
        "valSeriesFiles": series_count,
        "abilitySupplementFiles": supp_count,
        "sampleStreamEventsVerified": sample_events,
        "supportedMaps": projector.map_ids,
    }
