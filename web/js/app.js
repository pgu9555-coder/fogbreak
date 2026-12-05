/**
 * FOGBREAK // C9 EDITION — Main Application Controller
 * Zero Chatbot · 100% Deterministic Evidence-Backed Telemetry UI
 */

import { TacticalMapCanvas } from "./mapCanvas.js";
import { exportPocketCardPNG } from "./pocketCardExport.js";

const appState = {
  dataset: null,
  scoutMode: "opponent", // "opponent" | "self"
  opponentTeamId: "sen",
  mapId: "ascent",
  step: "scout", // "scout" | "fog" | "break"
  selectedRuleIdx: 0,
  layers: {
    hotspots: true,
    sightCones: true,
    utility: true,
    callouts: true,
    ghostCorridor: true,
    currentGap: true,
  },
  fog: {
    drillIdx: 0,
    guess: null,
    revealed: false,
    revealAnim: 0,
    sessionHits: 0,
    sessionAttempts: 0,
  },
  brk: {
    sliceIdx: 0,
    tSec: 0.0,
    playing: true,
    speed: 0.6,
  },
};

let mapRenderer = null;

function activeTeamId() {
  return appState.scoutMode === "self" ? "c9" : appState.opponentTeamId;
}

function getCurrentContext() {
  if (!appState.dataset) return null;
  const team = appState.dataset.teams[activeTeamId()];
  const mapAsset = appState.dataset.meta.maps[appState.mapId];
  const bundle = team.maps[appState.mapId];
  return { team, mapAsset, bundle };
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2000);
}

// ==================== SYNC TOPBAR & STAGE CHROME ====================
function syncChrome() {
  const ctx = getCurrentContext();
  if (!ctx) return;
  const { team, mapAsset, bundle } = ctx;

  document.body.dataset.mode = appState.scoutMode;
  document.getElementById("mode-opp-btn").classList.toggle("active", appState.scoutMode === "opponent");
  document.getElementById("mode-self-btn").classList.toggle("active", appState.scoutMode === "self");

  const teamSel = document.getElementById("team-select");
  teamSel.disabled = appState.scoutMode === "self";
  teamSel.value = appState.opponentTeamId;

  document.querySelectorAll(".map-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.map === appState.mapId);
  });

  document.querySelectorAll(".flow-step").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.step === appState.step);
  });

  const stepLabels = {
    scout: appState.scoutMode === "self"
      ? "01 C9 SELF-SCOUT · PREDICTABILITY AUDIT"
      : "01 SCOUT · DEF OPERATOR TELEMETRY",
    fog: "02 FOG · 15-SECOND LEGAL SIGNAL OP DRILL",
    break: "03 BREAK · 10-SECOND VCT CHAMPION GHOST CORRIDOR",
  };
  document.getElementById("stage-mode-pill").textContent = stepLabels[appState.step];
  document.getElementById("stage-heading").textContent = `${mapAsset.name} — ${team.name.toUpperCase()} (${team.primaryAwper.handle})`;

  const meta = appState.dataset.meta;
  document.getElementById("data-source-badge").textContent =
    `${meta.dataSource === "GRID_TELEMETRY" ? "LIVE GRID" : "VERIFIED SCHEMA"} · ${meta.gridMatchesAnalyzed} SERIES · ${meta.gridRoundsAnalyzed} GAMES`;

  // Scrubber visibility
  const scrubBar = document.getElementById("break-scrubber-bar");
  scrubBar.classList.toggle("hidden", appState.step !== "break");

  // Canvas HUD Chips
  const hudClock = document.getElementById("hud-clock");
  const hudCallout = document.getElementById("hud-callout");
  const canvasEl = document.getElementById("tactical-canvas");

  if (appState.step === "scout") {
    canvasEl.style.cursor = "default";
    const r = bundle.rules[appState.selectedRuleIdx] || bundle.rules[0];
    hudClock.textContent = `SAMPLE: ${r ? `${r.supportRounds}/${r.totalMatchedRounds} RNDS` : "ALL"}`;
    hudCallout.textContent = appState.scoutMode === "self"
      ? "C9 SELF-VULNERABILITY ISOLATED"
      : "CLICK ANY RULE CARD TO ISOLATE SIGHTLINE";
    updateEvidenceFooter(r && r.evidence[0]);
  } else if (appState.step === "fog") {
    canvasEl.style.cursor = appState.fog.revealed ? "default" : "crosshair";
    const drill = bundle.fogDrills[appState.fog.drillIdx];
    hudClock.textContent = appState.fog.revealed ? "FOG TORN · GROUND TRUTH" : "0:00 – 0:15 LEGAL WINDOW";
    hudCallout.textContent = appState.fog.revealed
      ? `ACTUAL OP: ${drill.reveal.actualZoneId.replace(/_/g, " ").toUpperCase()}`
      : (appState.fog.guess ? "READ LOCKED — CLICK TEAR THE FOG" : "CLICK MAP TO PLACE YOUR OP READ");
    updateEvidenceFooter(drill.reveal.evidence);
  } else {
    canvasEl.style.cursor = "default";
    const slice = bundle.breakSlices[appState.brk.sliceIdx];
    hudClock.textContent = `ANCHOR: ${slice.anchorEventLabel}`;
    hudCallout.textContent = `BENCHMARK: ${slice.championTeam.toUpperCase()}`;
    updateEvidenceFooter(slice.pocketCard.evidence[0]);
  }

  renderLayerToggles();
  renderIntelRail();
}

function updateEvidenceFooter(ev) {
  const el = document.getElementById("evidence-footer-text");
  if (!ev) return;
  el.textContent = `${ev.seriesId} · ${ev.matchLabel} · Round ${ev.round} @ ${ev.clock}`;
}

function renderLayerToggles() {
  const bar = document.getElementById("canvas-layer-bar");
  const defs =
    appState.step === "scout"
      ? [
          { key: "hotspots", label: "Hotspots" },
          { key: "sightCones", label: "Sight Cones" },
          { key: "utility", label: "Utility Triggers" },
          { key: "callouts", label: "Callouts" },
        ]
      : appState.step === "break"
      ? [
          { key: "ghostCorridor", label: "VCT Ghost Corridor" },
          { key: "currentGap", label: "Trade Spacing Gap" },
          { key: "callouts", label: "Callouts" },
        ]
      : [{ key: "callouts", label: "Callouts" }];

  bar.innerHTML = defs
    .map(
      (d) => `<button class="layer-pill ${appState.layers[d.key] ? "active" : ""}" data-layer="${d.key}">${d.label}</button>`
    )
    .join("");

  bar.querySelectorAll(".layer-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.layer;
      appState.layers[k] = !appState.layers[k];
      renderLayerToggles();
    });
  });
}

// ==================== INTEL RAIL RENDERERS ====================
function renderIntelRail() {
  const rail = document.getElementById("intel-rail");
  const ctx = getCurrentContext();
  if (!ctx) return;

  if (appState.step === "scout") {
    rail.innerHTML = buildScoutRailHTML(ctx);
    bindScoutEvents();
  } else if (appState.step === "fog") {
    rail.innerHTML = buildFogRailHTML(ctx);
    bindFogEvents();
  } else {
    rail.innerHTML = buildBreakRailHTML(ctx);
    bindBreakEvents();
  }
}

function buildScoutRailHTML({ team, bundle }) {
  const op = bundle.opSummary;
  const veto = team.vetoOverview.find((v) => v.mapId === appState.mapId) || team.vetoOverview[0];
  const econ = bundle.econOpModel;
  const isSelf = appState.scoutMode === "self";

  const compsHTML = bundle.coreComps
    .slice(0, 2)
    .map(
      (c) => `
      <div class="comp-item">
        <div class="agent-tags">${c.agents.map((a) => `<span class="agent-tag">${a}</span>`).join("")}</div>
        <div class="mono" style="white-space:nowrap; font-size:11px; color:var(--muted);">
          ${Math.round(c.pickShare * 100)}% pick · <span class="${c.winRate >= 0.55 ? "text-green" : ""}">${Math.round(c.winRate * 100)}% WR</span>
        </div>
      </div>`
    )
    .join("");

  const econHTML = econ.buckets
    .map(
      (b) => `
      <div class="econ-row">
        <div class="econ-meta">
          <span>${b.label} <span class="mono" style="color:var(--dim);">(${b.sampleRounds}r)</span></span>
          <span class="mono">
            <span class="text-red">${Math.round(b.actualRate * 100)}% act</span> /
            <span class="text-blue">${Math.round(b.predictedProb * 100)}% pred</span>
          </span>
        </div>
        <div class="dual-bar">
          <div class="bar-actual" style="width:${Math.round(b.actualRate * 100)}%"></div>
          <div class="bar-pred-marker" style="left:calc(${Math.round(b.predictedProb * 100)}% - 1.5px)"></div>
        </div>
      </div>`
    )
    .join("");

  const rulesHTML = bundle.rules
    .map((r, idx) => {
      const ev = r.evidence[0];
      return `
        <div class="rule-card ${idx === appState.selectedRuleIdx ? "selected" : ""}" data-rule-idx="${idx}">
          <div class="rule-top">
            <span class="pill ${isSelf ? "pill-blue" : r.severity === "HIGH" ? "pill-red" : "pill-amber"}">
              ${isSelf ? "EXPLOIT ALERT" : r.severity + " TENDENCY"}
            </span>
            <span class="mono" style="font-size:10.5px; color:var(--muted);">
              ${r.supportRounds}/${r.totalMatchedRounds} RNDS (${Math.round(r.confidence * 100)}%) · ${ev.seriesId} R${ev.round}
            </span>
          </div>
          <div class="rule-cond">${r.condition}</div>
          <div class="rule-act">${r.action}</div>
          <div class="rule-cnt">${r.counter}</div>
          <div class="rule-actions">
            <span class="mono" style="font-size:10px; color:var(--dim);">Lift +${Math.round((r.confidence - r.baselineRate) * 100)}% vs map prior</span>
            <div style="display:flex; gap:6px;">
              <button class="btn-mini js-jump-fog" data-idx="${idx}">TEST IN FOG &rsaquo;</button>
              <button class="btn-mini btn-primary js-jump-break" data-idx="${idx}">BREAK GHOST &rsaquo;</button>
            </div>
          </div>
        </div>`;
    })
    .join("");

  return `
    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">Operator Profile KPIs · ${team.primaryAwper.handle}</span>
        <span class="pill ${isSelf ? "pill-blue" : "pill-red"}">${team.primaryAwper.primaryAgents.join(" / ")}</span>
      </div>
      <div class="kpi-grid">
        <div class="kpi-box">
          <div class="kpi-label">DEF Op Rate</div>
          <div class="kpi-val ${isSelf ? "text-blue" : "text-red"}">${Math.round(op.defOpRate * 100)}%</div>
          <div class="kpi-sub">All: ${Math.round(op.opRoundRate * 100)}%</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Op Open Kill</div>
          <div class="kpi-val">${Math.round(op.openingKillRate * 100)}%</div>
          <div class="kpi-sub">Avg ${op.firstContactSecAvg}s</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Isolated Death</div>
          <div class="kpi-val text-amber">${Math.round(op.isolatedOpDeathRate * 100)}%</div>
          <div class="kpi-sub">VCT Avg 22%</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Util Sync Lag</div>
          <div class="kpi-val text-red">+${op.avgUtilitySyncLagSec}s</div>
          <div class="kpi-sub">Anti-Op Window</div>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">Veto Priority &amp; Core Comps</span>
        <span class="pill ${veto.tag === "COMFORT" ? "pill-green" : veto.tag === "PERMABAN" ? "pill-red" : "pill-amber"}">${veto.tag}</span>
      </div>
      <div class="veto-row mono">
        <span>Pick ${Math.round(veto.pickRate * 100)}%</span>
        <span>Ban ${Math.round(veto.banRate * 100)}%</span>
        <span class="${veto.winRate >= 0.55 ? "text-green" : "text-red"}">Win ${Math.round(veto.winRate * 100)}%</span>
        <span style="color:var(--dim);">${veto.matches} matches</span>
      </div>
      ${compsHTML}
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">Objective Econ-to-Op Backtest</span>
        <span class="pill pill-green">ACC ${Math.round(econ.backtest.accuracy * 100)}% · BRIER ${econ.backtest.brierScore}</span>
      </div>
      ${econHTML}
    </div>

    <div class="panel panel-accent">
      <div class="panel-head">
        <span class="panel-title">${isSelf ? "C9 Self-Scout Exploit Alerts" : "Auditable If-Then Anti-Op Rules"}</span>
        <span class="pill pill-green">MIN n&ge;8 · VERIFIED</span>
      </div>
      ${rulesHTML}
    </div>
  `;
}

function bindScoutEvents() {
  document.querySelectorAll(".rule-card").forEach((card) => {
    card.addEventListener("click", () => {
      appState.selectedRuleIdx = Number(card.dataset.ruleIdx);
      syncChrome();
    });
  });
  document.querySelectorAll(".js-jump-fog").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      loadFogDrill(Number(btn.dataset.idx));
      setStep("fog");
    });
  });
  document.querySelectorAll(".js-jump-break").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      loadBreakSlice(Number(btn.dataset.idx));
      setStep("break");
    });
  });
}

function buildFogRailHTML({ mapAsset, bundle }) {
  const drill = bundle.fogDrills[appState.fog.drillIdx];
  const rev = drill.reveal;

  const chips = bundle.fogDrills
    .map(
      (d, idx) =>
        `<button class="chip-btn ${idx === appState.fog.drillIdx ? "active" : ""}" data-drill="${idx}">DRILL ${idx + 1} · ${d.title.split("·")[0].trim()}</button>`
    )
    .join("");

  const signalsHTML = drill.visibleSignals.summaryTags
    .map((tag) => `<div class="signal-item"><span class="mono text-amber">SIG</span><span>${tag}</span></div>`)
    .join("");

  // Calibration feedback card
  let verdictHTML = `
    <div style="font-size:12px; color:var(--muted); line-height:1.5;">
      Click directly on the official <strong>${mapAsset.name}</strong> minimap where you read the DEF Operator based on the 0:00–0:15 legal cues above, then press <strong>TEAR THE FOG</strong>.
    </div>
  `;

  if (appState.fog.revealed) {
    let humanLine = `<span class="text-blue">No manual guess locked — inspecting model prior vs. actual Op position.</span>`;
    if (appState.fog.guess) {
      const distUnits = Math.hypot(
        appState.fog.guess.u - rev.finalSight.u,
        appState.fog.guess.v - rev.finalSight.v
      );
      const meters = (distUnits * 95).toFixed(1);
      const hit = distUnits < 0.085;
      humanLine = hit
        ? `<span class="text-green" style="font-weight:700;">TARGET HIT (${meters}m from actual Op)</span>`
        : `<span class="text-amber" style="font-weight:700;">OFFSET BY ${meters}m — actual Op anchored ${rev.actualZoneId.replace(/_/g, " ").toUpperCase()}</span>`;
    }

    const probBars = Object.entries(rev.modelZoneProbs)
      .map(([zid, p]) => {
        const isActual = zid === rev.actualZoneId;
        return `
          <div class="econ-row">
            <div class="econ-meta">
              <span class="${isActual ? "text-red" : ""}" style="font-weight:${isActual ? 700 : 400};">${zid.replace(/_/g, " ").toUpperCase()} ${isActual ? "(ACTUAL)" : ""}</span>
              <span class="mono">${Math.round(p * 100)}%</span>
            </div>
            <div class="dual-bar">
              <div class="bar-actual" style="width:${Math.round(p * 100)}%; background:${isActual ? "var(--val-red)" : "var(--dim)"}"></div>
            </div>
          </div>`;
      })
      .join("");

    verdictHTML = `
      <div style="margin-bottom:8px; font-size:12px;">${humanLine}</div>
      ${probBars}
      <div style="margin-top:9px; padding:8px 10px; background:var(--bg); border:1px solid var(--border); border-radius:4px; font-size:11.5px; color:var(--text);">
        ${rev.takeaway}
      </div>
    `;
  }

  const scoreStr =
    appState.fog.sessionAttempts > 0
      ? `SESSION ${appState.fog.sessionHits}/${appState.fog.sessionAttempts}`
      : "PRE-MATCH IGL DRILL";

  return `
    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">02 FOG · Select Real Round Drill</span>
        <span class="pill pill-blue">${scoreStr}</span>
      </div>
      <div class="chip-row" style="margin-bottom:9px;">${chips}</div>
      <div class="veto-row mono" style="margin-bottom:0;">
        <span style="color:var(--text);">${drill.econState}</span>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">0:00–0:15 Legal Observable Signals</span>
        <span class="pill pill-green">ZERO LEAKAGE</span>
      </div>
      ${signalsHTML}
    </div>

    <div class="panel panel-accent" style="flex:1; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
      <div>
        <div class="panel-head">
          <span class="panel-title">Human Read vs. Model Calibration</span>
          <span class="pill ${appState.fog.revealed ? "pill-green" : "pill-amber"}">${appState.fog.revealed ? "GROUND TRUTH" : "AWAITING READ"}</span>
        </div>
        ${verdictHTML}
      </div>

      <div style="display:flex; flex-direction:column; gap:7px;">
        <div style="display:flex; gap:8px;">
          <button id="btn-tear-fog" class="btn-block" style="flex:1;">${appState.fog.revealed ? "FOG REVEALED" : "TEAR THE FOG & VERIFY"}</button>
          <button id="btn-reset-fog" class="btn-mini" style="padding:0 14px;">RESET</button>
        </div>
        <button id="btn-fog-to-break" class="btn-block-secondary">
          03 BREAK: SUMMON VCT CHAMPION GHOST CORRIDOR &rsaquo;
        </button>
      </div>
    </div>
  `;
}

function bindFogEvents() {
  document.querySelectorAll("[data-drill]").forEach((btn) => {
    btn.addEventListener("click", () => {
      loadFogDrill(Number(btn.dataset.drill));
      syncChrome();
    });
  });

  const tearBtn = document.getElementById("btn-tear-fog");
  if (tearBtn) {
    tearBtn.addEventListener("click", () => {
      if (appState.fog.revealed) return;
      const { bundle } = getCurrentContext();
      const drill = bundle.fogDrills[appState.fog.drillIdx];
      appState.fog.revealed = true;
      if (appState.fog.guess) {
        appState.fog.sessionAttempts += 1;
        const d = Math.hypot(
          appState.fog.guess.u - drill.reveal.finalSight.u,
          appState.fog.guess.v - drill.reveal.finalSight.v
        );
        if (d < 0.085) appState.fog.sessionHits += 1;
      }
      syncChrome();
    });
  }

  const resetBtn = document.getElementById("btn-reset-fog");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      loadFogDrill(appState.fog.drillIdx);
      syncChrome();
    });
  }

  const toBreak = document.getElementById("btn-fog-to-break");
  if (toBreak) {
    toBreak.addEventListener("click", () => {
      loadBreakSlice(appState.fog.drillIdx);
      setStep("break");
    });
  }
}

function buildBreakRailHTML({ bundle }) {
  const slice = bundle.breakSlices[appState.brk.sliceIdx];
  const dm = slice.deltaMetrics;
  const pc = slice.pocketCard;

  const chips = bundle.breakSlices
    .map(
      (s, idx) =>
        `<button class="chip-btn ${idx === appState.brk.sliceIdx ? "active" : ""}" data-slice="${idx}">${s.targetZoneId.replace(/_/g, " ").toUpperCase()}</button>`
    )
    .join("");

  const evTags = pc.evidence
    .map((e) => `<span class="pill">${e.seriesId} · ${e.matchLabel} R${e.round}</span>`)
    .join(" ");

  return `
    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">03 BREAK · Select Target Op Angle</span>
        <span class="pill pill-blue">${Math.round(slice.ghostCorridor.successRate * 100)}% BREAK RATE (${slice.ghostCorridor.sampleClips} CLIPS)</span>
      </div>
      <div class="chip-row" style="margin-bottom:8px;">${chips}</div>
      <div style="font-size:11.5px; color:var(--muted);">
        Benchmark Source: <strong style="color:var(--c9-blue);">${slice.championTeam}</strong> · Event-anchored 10s window <span class="mono">[-5.0s, +5.0s]</span>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">Champion Ghost Delta Diagnostics</span>
        <span class="pill pill-green">SAME MAP · SAME SITE · SAME ROLE</span>
      </div>
      <div class="kpi-grid" style="grid-template-columns: repeat(3, 1fr);">
        <div class="kpi-box">
          <div class="kpi-label">Util Sync Lag</div>
          <div class="kpi-val text-red">${dm.syncLagCurrentSec}s</div>
          <div class="kpi-sub text-green">Ghost: ${dm.syncLagChampionSec}s</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Trade Distance</div>
          <div class="kpi-val text-amber">${dm.tradeDistCurrentM}m</div>
          <div class="kpi-sub text-green">Ghost: ${dm.tradeDistChampionM}m</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Counter Tax</div>
          <div class="kpi-val text-blue">${dm.counterCostCredits}c</div>
          <div class="kpi-sub">vs 4,700c Op</div>
        </div>
      </div>
    </div>

    <div class="panel panel-blue" style="flex:1; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
      <div>
        <div class="panel-head">
          <span class="panel-title">3-Line Coach's Pocket Counter Card</span>
          <span class="pill pill-blue">READY FOR MATCH ROOM</span>
        </div>
        <div class="pocket-card-box">
          <div class="pocket-line">
            <span class="pocket-key">01 TRIGGER</span>
            <span>${pc.trigger}</span>
          </div>
          <div class="pocket-line">
            <span class="pocket-key">02 COUNTER</span>
            <span>${pc.counterExec}</span>
          </div>
          <div class="pocket-line">
            <span class="pocket-key">03 FALLBACK</span>
            <span>${pc.fallback}</span>
          </div>
        </div>
        <div style="margin-top:8px; display:flex; flex-wrap:wrap; gap:5px;">
          ${evTags}
        </div>
      </div>

      <div style="display:flex; gap:8px;">
        <button id="btn-copy-brief" class="btn-block-secondary" style="flex:1;">COPY 3-LINE BRIEF</button>
        <button id="btn-export-png" class="btn-block" style="flex:1; background:var(--c9-blue); border-color:var(--c9-blue); color:#06101b;">EXPORT PNG CARD</button>
      </div>
    </div>
  `;
}

function bindBreakEvents() {
  document.querySelectorAll("[data-slice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      loadBreakSlice(Number(btn.dataset.slice));
      syncChrome();
    });
  });

  const copyBtn = document.getElementById("btn-copy-brief");
  if (copyBtn) {
    copyBtn.addEventListener("click", () => {
      const { team, mapAsset, bundle } = getCurrentContext();
      const slice = bundle.breakSlices[appState.brk.sliceIdx];
      const pc = slice.pocketCard;
      const text = [
        `[FOGBREAK // C9] ${mapAsset.name} vs ${team.name} (${team.primaryAwper.handle})`,
        `01 TRIGGER: ${pc.trigger}`,
        `02 COUNTER: ${pc.counterExec}`,
        `03 FALLBACK: ${pc.fallback}`,
        `EVIDENCE: ${pc.evidence.map((e) => `${e.seriesId} ${e.matchLabel} R${e.round}`).join(" | ")}`,
      ].join("\n");
      if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
      showToast("3-Line Pocket Counter Card copied!");
    });
  }

  const pngBtn = document.getElementById("btn-export-png");
  if (pngBtn) {
    pngBtn.addEventListener("click", triggerPNGExport);
  }
}

function triggerPNGExport() {
  const ctx = getCurrentContext();
  if (!ctx) return;
  const slice = ctx.bundle.breakSlices[appState.brk.sliceIdx] || ctx.bundle.breakSlices[0];
  exportPocketCardPNG({ team: ctx.team, mapAsset: ctx.mapAsset, slice });
  showToast("Exported Pocket Counter Card PNG!");
}

// ==================== STATE TRANSITIONS ====================
function setStep(step) {
  appState.step = step;
  syncChrome();
}

function loadFogDrill(idx) {
  appState.fog.drillIdx = idx;
  appState.fog.guess = null;
  appState.fog.revealed = false;
  appState.fog.revealAnim = 0;
}

function loadBreakSlice(idx) {
  appState.brk.sliceIdx = idx;
  appState.brk.tSec = -4.5;
  appState.brk.playing = true;
  document.getElementById("break-play-btn").textContent = "PAUSE";
}

// ==================== BOOTSTRAP ====================
async function init() {
  const resp = await fetch("public/data/scout.json");
  appState.dataset = await resp.json();

  // Optional URL deep-linking (?mode=self&map=haven&step=break) for demo recording & sharing
  const params = new URLSearchParams(window.location.search);
  if (params.get("mode") === "self") appState.scoutMode = "self";
  if (params.get("team") && appState.dataset.teams[params.get("team")]) appState.opponentTeamId = params.get("team");
  if (params.get("map") && appState.dataset.meta.maps[params.get("map")]) appState.mapId = params.get("map");
  if (["scout", "fog", "break"].includes(params.get("step"))) appState.step = params.get("step");
  if (params.get("reveal") === "1") { appState.fog.revealed = true; appState.fog.revealAnim = 1; }

  const canvas = document.getElementById("tactical-canvas");
  mapRenderer = new TacticalMapCanvas(canvas, (u, v) => {
    if (appState.step === "fog" && !appState.fog.revealed) {
      appState.fog.guess = { u, v };
      syncChrome();
    }
  });

  // Topbar bindings
  document.getElementById("mode-opp-btn").addEventListener("click", () => {
    appState.scoutMode = "opponent";
    appState.selectedRuleIdx = 0;
    loadFogDrill(0);
    loadBreakSlice(0);
    syncChrome();
  });

  document.getElementById("mode-self-btn").addEventListener("click", () => {
    appState.scoutMode = "self";
    appState.selectedRuleIdx = 0;
    loadFogDrill(0);
    loadBreakSlice(0);
    syncChrome();
  });

  document.getElementById("team-select").addEventListener("change", (e) => {
    appState.opponentTeamId = e.target.value;
    appState.selectedRuleIdx = 0;
    loadFogDrill(0);
    loadBreakSlice(0);
    syncChrome();
  });

  document.querySelectorAll(".map-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      appState.mapId = btn.dataset.map;
      appState.selectedRuleIdx = 0;
      loadFogDrill(0);
      loadBreakSlice(0);
      syncChrome();
    });
  });

  document.querySelectorAll(".flow-step").forEach((btn) => {
    btn.addEventListener("click", () => setStep(btn.dataset.step));
  });

  document.getElementById("header-export-btn").addEventListener("click", triggerPNGExport);

  // Scrubber bindings
  const playBtn = document.getElementById("break-play-btn");
  const speedBtn = document.getElementById("break-speed-btn");
  const slider = document.getElementById("break-slider");

  playBtn.addEventListener("click", () => {
    appState.brk.playing = !appState.brk.playing;
    playBtn.textContent = appState.brk.playing ? "PAUSE" : "PLAY";
  });

  speedBtn.addEventListener("click", () => {
    appState.brk.speed = appState.brk.speed === 0.6 ? 1.0 : 0.6;
    speedBtn.textContent = `${appState.brk.speed.toFixed(1)}x`;
  });

  slider.addEventListener("input", () => {
    appState.brk.playing = false;
    playBtn.textContent = "PLAY";
    appState.brk.tSec = (Number(slider.value) / 100) * 10 - 5;
    document.getElementById("break-clock-readout").textContent =
      `t = ${appState.brk.tSec >= 0 ? "+" : ""}${appState.brk.tSec.toFixed(1)}s`;
  });

  syncChrome();

  // 60fps render loop
  let lastTs = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    if (appState.step === "break" && appState.brk.playing) {
      appState.brk.tSec += dt * 1.45 * appState.brk.speed;
      if (appState.brk.tSec > 5.0) appState.brk.tSec = -5.0;
      slider.value = Math.round(((appState.brk.tSec + 5) / 10) * 100);
      document.getElementById("break-clock-readout").textContent =
        `t = ${appState.brk.tSec >= 0 ? "+" : ""}${appState.brk.tSec.toFixed(1)}s`;
    }

    const ctx = getCurrentContext();
    if (ctx) {
      mapRenderer.render({
        mapAsset: ctx.mapAsset,
        bundle: ctx.bundle,
        step: appState.step,
        scoutMode: appState.scoutMode,
        layers: appState.layers,
        selectedRuleIdx: appState.selectedRuleIdx,
        fog: appState.fog,
        brk: appState.brk,
      });
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

init().catch((err) => console.error("FOGBREAK init error:", err));
