# FOGBREAK — Junie & JetBrains Air Engineering Guidelines

This repository participates in the **Cloud9 × JetBrains: Sky's The Limit Hackathon 2026** (Category 1: VALORANT / Game Changers Tactical Scouting, Utility Placement & Operator Profiler).

## Hard Compliance Rules
1. **Never commit raw GRID files** (`.jsonl`, `.jsonl.zst`, `.zst`). All GRID data lives outside this repository and is read exclusively via `$STL_DATA_DIR`.
2. **No Chatbot UI**: Every claim shown in the UI must be backed by deterministic statistics, sample counts (`n >= 8`), and traceable GRID `seriesId + round` citations.
3. **Zero Data Leakage in FOG Drills**: Any feature fed into the `02 FOG` Operator locator MUST strictly occur at `tSec <= 15.0` and belong to attacker-observable signals (public economy, global audio/ability events, or events within 25m of attackers).

## Coordinate System Convention (`valorant-api.com`)
Always convert VALORANT world `(x, y)` to normalized minimap `[u, v] in [0, 1]` using the official axis-swapped projection:
- `u = y * xMultiplier + xScalarToAdd`
- `v = x * yMultiplier + yScalarToAdd`
Validate all coordinates with `python3 -m unittest discover -s pipeline/tests` before committing.

## Architecture Contract
- `pipeline/` (Python, developed in PyCharm): Offline streaming ETL -> outputs compact static `web/public/data/scout.json`.
- `web/` (Static ES Modules + HTML5 2D Canvas, developed in WebStorm): Zero backend, 60fps tactical canvas, deploys directly to Vercel/Cloudflare Pages.
- Schema source of truth: `web/src/types/scout.ts`.

## Design System Tokens
- Background: `#080C12` | Card: `#0F1622`
- Cloud9 Self-Scout / Champion Ghost: `#00AEEF`
- Opponent Operator Threat: `#FF4655`
- Utility Vectors: `#F59E0B`
- Verified Evidence / Counter Success: `#10B981`
- Numeric Readouts: `JetBrains Mono` with `tabular-nums`.
