# FOGBREAK // C9 EDITION

**Evidence-Backed Operator Intelligence, Fog-of-War Drills & VCT Counter-Playbooks**

Built for **Cloud9 × JetBrains: Sky's The Limit Hackathon 2026** (*Category 1: VALORANT / Game Changers — Tactical Scouting, Utility Placement & Operator Profiler* + *Bonus Category: Best AI-Powered Workflow Story*).

---

## What FOGBREAK Does (Zero Chatbot · 100% Deterministic Telemetry)

Pro coaches do not have time to read 2,000-word AI essays or trust black-box predictions. **FOGBREAK** turns raw GRID VCT Americas, Masters, and Game Changers match telemetry into a 3-step pre-match tactical loop:

1. **`01 SCOUT` — Operator Profile, Self-Scout & Auditable Rules**
   - Switch between **Opponent Scout** (`SEN`, `G2`) and **`C9 SELF-SCOUT`** (audit Cloud9's own predictable setups in Electric Blue).
   - Inspect **Objective Econ-to-Op Backtest** metrics (`Accuracy` + `Brier Score` across 5 scoreboard-observable economy buckets).
   - Review statistically gated **If-Then Rules** (`n >= 8`, lift `>= +15%`), each anchored to traceable GRID `seriesId + round` citations. Click any rule to isolate the sightline and trigger utilities on the official minimap.
2. **`02 FOG` — 15-Second Legal-Signal Fog-of-War Drill**
   - Defender positions are masked under War Fog; only attacker-observable `0:00–0:15` signals (public economy, global utility audio/visuals, or `<25m` proximity cues) appear.
   - Click the official minimap to lock your Operator read, then press **`TEAR THE FOG`** to compare Human Read vs. Model Zone Priors vs. actual GRID Op movement path.
3. **`03 BREAK` — 10-Second Event-Anchored Champion Ghost Corridor & Pocket Card**
   - Aligns current-team execution against a matched **VCT Champion Ghost Corridor** on a fixed `[-5.0s, +5.0s]` window anchored at `t = 0.0s` (first anti-Op utility cast).
   - Quantifies utility sync lag, trade spacing gaps, and minimum counter-utility credit tax.
   - **1-Click `EXPORT CARD PNG`** & **`COPY 3-LINE BRIEF`** produce a match-room-ready **Coach's Pocket Counter Card**.

---

## Architecture

```text
GRID .jsonl.zst ($STL_DATA_DIR, outside repo)
   │
   ▼  Python Streaming ETL (pipeline/ — PyCharm + Junie)
   ├── coords.py         Official valorant-api.com affine projection & callout zones
   ├── econ_model.py     Chronological 70/30 Econ-to-Op model + Brier calibration
   ├── grid_parser.py    Zero-leakage FOG filter (t <= 15s) & rule miner (n >= 8)
   └── tests/            Automated coordinate, leakage, and schema tests
   │
   ▼  Compact Static JSON (web/public/data/scout.json)
   │
   ▼  Zero-Backend 60fps Tactical Web App (web/ — WebStorm + Vercel)
```

---

## Quick Start

### 1. Run Pipeline & Automated Verification Tests
```bash
# Run coordinate alignment, zero-leakage FOG, and schema integrity tests
python3 -m unittest discover -s pipeline/tests -v

# Build preview dataset (official valorant-api.com 4-map coordinates)
python3 pipeline/build_scout_json.py --preview

# Or ingest your local GRID starter repo (never commit raw .zst / .jsonl files!)
export STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter
python3 pipeline/build_scout_json.py --grid-dir "$STL_DATA_DIR"
```

### 2. Launch Static Web App Locally
```bash
python3 -m http.server 4173 --directory web
# Open http://localhost:4173
```

### 3. Deploy to Vercel / Cloudflare Pages
Deploy the `web/` folder directly (`vercel web`) — zero backend or database required.

---

## Data Compliance
- Raw GRID `.jsonl.zst` files are strictly excluded via `.gitignore` and never committed to this repository.
- Official minimaps (`ascent.png`, `haven.png`, `bind.png`, `sunset.png`) and projection metadata are sourced from `valorant-api.com`.
- Licensed under [MIT License](LICENSE).
