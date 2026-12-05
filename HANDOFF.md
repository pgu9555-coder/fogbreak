# FOGBREAK // C9 EDITION — Project Handoff & Context Brief

> **For the AI assistant or teammate picking up this repo on Windows / another machine:**
> Read this file + `README.md` + `.junie/guidelines.md` first. Everything below captures our complete product decisions, verified hackathon rules, teammate data findings, current build status, and exact next steps.

---

## 1. Hackathon Target & Verified Hard Rules
- **Event**: Cloud9 × JetBrains: *Sky's The Limit Hackathon 2026* (Devpost: `cloud9.devpost.com`)
- **Track**: **Category 1 — VALORANT / Game Changers** (*Tactical Scouting, Utility Placement & Operator Profiler*) + **Bonus Track** (*Best AI-Powered Workflow Story*, `+$1,000`)
- **Deadline**: **January 12, 2027, 14:00 EST** (target internal freeze: Jan 10, 2027)
- **Prizes**: 1st Place `$6,000` + 1 all-expenses-paid GDC San Francisco trip (1 traveler per winning team); 2nd Place `$2,000`; Bonus AI Workflow `$1,000`; plus 1-year JetBrains All Products Pack & `$100` Cloud9 gift card.
- **5 Equal-Weight Judging Criteria**: Technical Implementation, Design, Impact, Creativity, Presentation.
- **Hard Compliance Rules**:
  1. **All-English** UI, docs, README, and demo video.
  2. **NO CHATBOT**: Official rules explicitly ask for evidence-backed conclusions, NOT a chatbot.
  3. **JetBrains Tooling**: Must use at least one JetBrains tool via the **official hackathon promo code** (2-month free All Products Pack + AI Ultimate; student license is NOT eligible for the hackathon promo/evidence). Retain `.idea/` run configurations / `.junie/guidelines.md` as real proof.
  4. **GRID Data Hygiene**: NEVER commit `.zst` / `.jsonl` raw GRID files to GitHub (enforced by `.gitignore`). Keep `stl-hackathon-2026-grid-starter` outside this repo and read via `$STL_DATA_DIR`. Confirm on Cloud9 Discord whether hosting aggregated public stats on Vercel is permitted (gate with passcode if needed until confirmed).
  5. **Deliverables**: Public GitHub repo + MIT `LICENSE` + live judge-accessible web URL (Vercel) + `<3 min` public YouTube video + methodology write-up.

---

## 2. Teammate's Verified Real GRID Dataset Findings
Our teammate downloaded and inspected `cloud9esports/stl-hackathon-2026-grid-starter`:
- **Volume**: `857` series / `2,078` games (`2025-01` to `2026-09`) — `106` VCT Americas, `24` Masters Toronto, remainder Game Changers (global); `28` Cloud9 series; **no CN region**.
- **Available fields**: Player 3D coordinates, money, inventory (detects Operator / Outlaw), ability cast events + supplement pack (`val-ability-supplements/`: 3D cast position, aim direction, movement speed), weapon kills, map vetoes.
- **Missing fields**: No true projectile bounce landing coordinates, no map collision mesh, no standalone buy events (infer buys from inventory delta).

---

## 3. Final Product Design (`FOGBREAK // C9 EDITION`)
A **zero-backend, zero-chatbot, VCT broadcast-grade 2D static web app** (`pipeline/ -> web/public/data/scout.json -> web/`) combining FOGBREAK's 3-step loop with our teammate's Self-Scout & Economy-to-Op model:
1. **`01 SCOUT`**: Opponent vs. **`C9 SELF-SCOUT`** instant toggle (switches site theme from Crimson `#FF4655` to Cloud9 Electric Blue `#00AEEF` and turns rules into `EXPLOIT ALERTS`), Operator KPIs (DEF Op %, Opening Kill %, Isolated Op Death %, Avg Utility Sync Lag), Veto Priority & Core Comps, **Objective Econ-to-Op Backtest** (Accuracy + Brier Score), and statistically gated **If-Then Rules** (`n >= 8`, lift `>= +15%`, traceable `seriesId + round`).
2. **`02 FOG`**: 15-second legal-signal Fog-of-War drill (`t <= 15.0s`, zero future/wallhack leakage). User clicks directly on the official `1024px` minimap to place their Op read, then presses **`TEAR THE FOG & VERIFY`** to compare Human Read vs. Model Prior vs. real Op path & sight cone.
3. **`03 BREAK`**: 10-second event-anchored slice (`[-5.0s, +5.0s]`, anchored at `t = 0.0s: first anti-Op utility cast`) comparing current-team execution against a translucent `#00AEEF` **VCT Champion Ghost Corridor** (same map + same site + same role, live frame-by-frame trade spacing in meters), plus **1-Click `EXPORT CARD PNG`** (`1200x675` Coach's Pocket Counter Card) and **`COPY 3-LINE BRIEF`**.

---

## 4. What Is Already Built & Verified
- **Official 4-Map Assets**: `web/public/maps/{ascent,haven,bind,sunset}.png` (1024px official Riot minimaps) + `maps_meta.json` (`valorant-api.com` exact multipliers & 84 callouts).
- **Python Pipeline (`pipeline/`)**:
  - `coords.py`: Official axis-swapped projection `u = y * xMultiplier + xScalarToAdd`, `v = x * yMultiplier + yScalarToAdd`.
  - `econ_model.py`: Chronological 70/30 out-of-sample Economy-to-Op model with Empirical Bayes smoothing & Brier Score.
  - `grid_parser.py`: Streaming `.jsonl.zst` reader, zero-leakage `is_legal_fog_signal()`, `is_isolated_op_death()`, and `filter_statistically_valid_rules()`.
  - `build_scout_json.py`: Currently outputs coordinate-verified `BENCHMARK_PREVIEW` `web/public/data/scout.json` (3 teams: `SEN`, `G2`, `C9 Self-Scout` x 4 maps).
  - `tests/test_pipeline.py`: **9/9 automated tests passing** (`python -m unittest discover -s pipeline/tests -v`).
- **Static Web App (`web/`)**: Full ES6+ zero-bundler frontend (`index.html`, `styles.css`, `js/app.js`, `js/mapCanvas.js`, `js/pocketCardExport.js`, `vercel.json`, `src/types/scout.ts`). Tested live at `1440x900` across all 3 steps + C9 Self-Scout mode.

---

## 5. Exact Remaining Gaps to Win 1st Place (Council Audit Verdict: 46.4 / 50 Potential)
Our Council code audit scored the current UI/Creativity above last year's winners (`Spector` & `C9 StratOS`), and identified **3 must-finish items before Jan 12**:
1. **[P0 — CRITICAL] Wire Real GRID `.jsonl.zst` Event Aggregation**:
   - Currently `build_scout_json.py` only inspects sample headers when `--grid-dir` is passed and still outputs `BENCHMARK_PREVIEW` data.
   - Replace the preview generator with real streaming extraction over `$STL_DATA_DIR/val/` + `val-ability-supplements/` + `meta/` so every stat, Brier score, rule `seriesId/round`, FOG drill, and 10s BREAK ghost path comes from 100% real GRID telemetry.
   - Verify exact `aim` vector field convention in real `val-ability-supplements` files and plot a coordinate sanity check across all 4 maps.
2. **[P0 — Scope Completeness] Add 1–2 Real Game Changers Teams**:
   - Category 1 explicitly covers **VALORANT / Game Changers**. Add real GC teams from the GRID archive (grouped under `VCT` / `GC` in the team selector).
   - Optional quick polish: add official agent/ability icons from `valorant-api.com` to replace text tags, and calibrate per-map meter scale from `1 / abs(xMultiplier) / 100`.
3. **[P1 — Presentation & `$1,000` JetBrains Bonus] Deploy, Record Demo & Capture Real IDE Proof**:
   - Deploy `web/` to Vercel (instant static URL).
   - Develop the real GRID parser and frontend polish inside **PyCharm / WebStorm + Junie / JetBrains Air** (using the hackathon promo license), commit `.idea/runConfigurations/`, record a **30–45s real IDE + Junie screen capture**, and expand `docs/AI_WORKFLOW_STORY.md` with real bug-fix diffs & commit hashes.
   - Record `<3 min` English YouTube video: `0:00–0:20` 11-12 timeout hook -> `0:20–1:55` live SCOUT + C9 Self-Scout + FOG reveal + BREAK 10s Ghost + PNG Card export -> `1:55–2:35` PyCharm/WebStorm + Junie workflow proof -> `2:35–2:55` Vercel live link & close.

---

## 6. Quick Commands (Windows & macOS)
```bash
# Run automated unit tests (zero extra dependencies needed)
python -m unittest discover -s pipeline/tests -v

# Regenerate preview scout.json
python pipeline/build_scout_json.py --preview

# Launch local web app (open http://localhost:4173)
python -m http.server 4173 --directory web
```
