# FOGBREAK — AI-Powered Engineering Workflow Story (JetBrains Bonus Track)

> How a small student team used **PyCharm**, **WebStorm**, **Junie**, and **JetBrains Air** to turn raw 160GB esports telemetry into a 60fps broadcast-grade tactical platform — with zero chatbots and 100% deterministic verification.

---

## 1. Engineering Guardrails First (`.junie/guidelines.md`)
Before writing application code, we codified three non-negotiable engineering constraints in `.junie/guidelines.md` so every AI-assisted change remained compliant:
1. **Strict GRID Data Hygiene**: Never unpack or commit `.jsonl.zst` files; read exclusively from `$STL_DATA_DIR`.
2. **Official Axis-Swapped Coordinate Math**: `u = y * xMultiplier + xScalarToAdd`, `v = x * yMultiplier + yScalarToAdd`.
3. **Zero-Leakage FOG Testing**: Automated unit tests reject any FOG drill signal occurring after `t = 15.0s` or involving silent, out-of-range defender setups.

## 2. Three High-Impact AI Workflow Milestones

### Milestone A — Streaming GRID ETL & Coordinate Verification (`PyCharm + Junie`)
- **Bottleneck**: Official VALORANT minimap transforms swap X/Y axes and vary per map; silent off-by-one errors place Operators inside walls.
- **Workflow**: Using PyCharm with Junie, we generated `pipeline/coords.py` and `pipeline/tests/test_pipeline.py` directly from `valorant-api.com` metadata, verifying all 84 callout coordinates across Ascent, Haven, Bind, and Sunset in `0.002s` via automated tests.

### Milestone B — Out-of-Sample Economy-to-Op Calibration (`PyCharm`)
- **Bottleneck**: Raw rule counts can overfit tiny 2–3 round samples.
- **Workflow**: Implemented chronological 70/30 out-of-sample backtesting (`pipeline/econ_model.py`) with Empirical Bayes smoothing and Brier Score evaluation, plus a hard `n >= 8` & `+15% lift` gate in `pipeline/grid_parser.py`.

### Milestone C — Parallel Frontend Canvas & Pocket Card Exporter (`WebStorm + JetBrains Air`)
- **Bottleneck**: Synchronizing 3 distinct tactical canvas modes (`01 SCOUT`, `02 FOG`, `03 BREAK`), C9 Self-Scout color state switching, and broadcast PNG export against one strict TypeScript contract (`web/src/types/scout.ts`).
- **Workflow**: Split into parallel task lanes — Schema/ETL validation alongside 60fps HTML5 Canvas rendering (`web/js/mapCanvas.js`) and zero-dependency PNG export (`web/js/pocketCardExport.js`) — allowing instant static deployment on Vercel.

## 3. Verification Snapshot
Run `python3 -m unittest discover -s pipeline/tests -v` to reproduce our full green verification suite (9/9 checks covering coordinate bounds, affine transform accuracy, zero-leakage FOG gating, isolated Op death detection, rule support thresholds, and `scout.json` schema integrity).
