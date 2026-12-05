/**
 * Broadcast-grade 1200x675 PNG Exporter for the 3-Line Coach's Pocket Counter Card.
 * Zero external dependencies — renders cleanly via HTML5 Offscreen Canvas.
 */

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let cy = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + " " + words[i] : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = words[i];
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  return cy + lineHeight;
}

export function exportPocketCardPNG({ team, mapAsset, slice }) {
  const W = 1200;
  const H = 675;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#080C12");
  bg.addColorStop(1, "#0E1A2B");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Accent top stripe
  const accent = team.mode === "self" ? "#00AEEF" : "#FF4655";
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 8);

  // Subtle grid lines
  ctx.strokeStyle = "rgba(0, 174, 239, 0.06)";
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 60) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }

  // Brand Header
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = "#00AEEF";
  ctx.fillText("FOGBREAK // C9 EDITION — COACH'S POCKET COUNTER CARD", 54, 62);

  ctx.font = '700 44px "Rajdhani", sans-serif';
  ctx.fillStyle = "#F8FAFC";
  ctx.fillText(`${mapAsset.name} · ${team.name.toUpperCase()} (${team.primaryAwper.handle})`, 54, 118);

  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillStyle = "#94A3B8";
  ctx.fillText(
    `TARGET: ${slice.title.toUpperCase()}  |  CHAMPION BENCHMARK: ${slice.championTeam}`,
    54,
    154
  );

  // 3 KPI Pills
  const pills = [
    { label: "SYNC LAG DELTA", val: `${slice.deltaMetrics.syncLagCurrentSec}s -> ${slice.deltaMetrics.syncLagChampionSec}s`, col: "#10B981" },
    { label: "TRADE SPACING", val: `${slice.deltaMetrics.tradeDistCurrentM}m -> ${slice.deltaMetrics.tradeDistChampionM}m`, col: "#00AEEF" },
    { label: "ANTI-OP UTILITY COST", val: `${slice.deltaMetrics.counterCostCredits} CREDITS`, col: "#F59E0B" },
  ];
  pills.forEach((p, idx) => {
    const px = 54 + idx * 368;
    const py = 184;
    ctx.fillStyle = "#0F1622";
    ctx.fillRect(px, py, 344, 76);
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px, py, 344, 76);

    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillStyle = "#94A3B8";
    ctx.fillText(p.label, px + 18, py + 28);

    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillStyle = p.col;
    ctx.fillText(p.val, px + 18, py + 58);
  });

  // 3-Line Tactical Protocol Box
  const rows = [
    { tag: "01 TRIGGER", col: "#FF4655", text: slice.pocketCard.trigger },
    { tag: "02 COUNTER", col: "#00AEEF", text: slice.pocketCard.counterExec },
    { tag: "03 FALLBACK", col: "#10B981", text: slice.pocketCard.fallback },
  ];

  let y = 294;
  rows.forEach((r) => {
    ctx.fillStyle = "rgba(15, 22, 34, 0.92)";
    ctx.fillRect(54, y, 1092, 92);
    ctx.fillStyle = r.col;
    ctx.fillRect(54, y, 6, 92);
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.strokeRect(54, y, 1092, 92);

    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.fillStyle = r.col;
    ctx.fillText(r.tag, 78, y + 32);

    ctx.font = '600 21px "Inter", sans-serif';
    ctx.fillStyle = "#F1F5F9";
    wrapText(ctx, r.text, 220, y + 38, 900, 28);
    y += 108;
  });

  // Footer Evidence Citation
  const evStr = slice.pocketCard.evidence
    .map((e) => `${e.seriesId} (${e.matchLabel} R${e.round} @ ${e.clock})`)
    .join("  |  ");
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillStyle = "#64748B";
  ctx.fillText(`VERIFIED GRID EVIDENCE: ${evStr}`, 54, 646);

  const link = document.createElement("a");
  link.download = `FOGBREAK_${team.shortName}_${mapAsset.id.toUpperCase()}_PocketCard.png`;
  link.href = c.toDataURL("image/png");
  link.click();
}
