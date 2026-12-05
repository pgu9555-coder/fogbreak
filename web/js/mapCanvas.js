/**
 * FOGBREAK 60fps 2D Tactical Minimap Renderer
 * Supports official valorant-api.com 1024px minimaps across SCOUT / FOG / BREAK modes.
 */

const COLORS = {
  c9Blue: "#00AEEF",
  valRed: "#FF4655",
  utilAmber: "#F59E0B",
  verifyGreen: "#10B981",
  white: "#F8FAFC",
  slate: "#94A3B8",
};

export class TacticalMapCanvas {
  constructor(canvas, onMapClick) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onMapClick = onMapClick;
    this.imageCache = new Map();
    this.pulse = 0;

    this.canvas.addEventListener("pointerdown", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const u = (e.clientX - rect.left) / rect.width;
      const v = (e.clientY - rect.top) / rect.height;
      if (this.onMapClick) this.onMapClick(u, v);
    });
  }

  getMapImage(url) {
    if (!this.imageCache.has(url)) {
      const img = new Image();
      img.src = url;
      this.imageCache.set(url, img);
    }
    return this.imageCache.get(url);
  }

  interpTimedPath(points, tSec) {
    if (!points || points.length === 0) return { u: 0.5, v: 0.5 };
    if (tSec <= points[0].tSec) return points[0];
    if (tSec >= points[points.length - 1].tSec) return points[points.length - 1];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (tSec >= a.tSec && tSec <= b.tSec) {
        const span = b.tSec - a.tSec || 1;
        const f = (tSec - a.tSec) / span;
        return {
          u: a.u + (b.u - a.u) * f,
          v: a.v + (b.v - a.v) * f,
          status: f < 0.5 ? a.status : b.status,
        };
      }
    }
    return points[points.length - 1];
  }

  drawBase(mapAsset, showCallouts) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Subtle broadcast grid
    ctx.strokeStyle = "rgba(0, 174, 239, 0.055)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= w; i += 38) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }

    // Official Riot Minimap PNG
    const img = this.getMapImage(mapAsset.minimapUrl);
    if (img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.drawImage(img, 0, 0, w, h);
      ctx.restore();
    }

    // Clean callout labels (only major regions to avoid clutter)
    if (showCallouts) {
      ctx.save();
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const majorKeys = ["Site", "Main", "Long", "Short", "Tree", "Market", "Garage", "Bath", "Bottom", "Top", "Spawn"];
      mapAsset.zones.forEach((z) => {
        if (!majorKeys.some((k) => z.label.includes(k))) return;
        ctx.fillStyle = "rgba(226, 232, 240, 0.48)";
        ctx.fillText(z.label.toUpperCase(), z.center[0] * w, z.center[1] * h);
      });
      ctx.restore();
    }
  }

  drawSightCone(u, v, yawRad, spreadRad, lenPx, color, alpha = 0.36, label = "OP") {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const x = u * w;
    const y = v * h;

    ctx.save();
    const grad = ctx.createRadialGradient(x, y, 4, x, y, lenPx);
    const rgb = color === COLORS.c9Blue ? "0, 174, 239" : "255, 70, 85";
    grad.addColorStop(0, `rgba(${rgb}, ${Math.min(0.85, alpha * 1.65)})`);
    grad.addColorStop(1, `rgba(${rgb}, 0.02)`);

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, lenPx, yawRad - spreadRad / 2, yawRad + spreadRad / 2);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp central sniper sightline
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(yawRad) * lenPx, y + Math.sin(yawRad) * lenPx);
    ctx.strokeStyle = color;
    ctx.globalAlpha = Math.min(1, alpha * 2.4);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Op Core Node
    ctx.beginPath();
    ctx.arc(x, y, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#080C12";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    if (label) {
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(label, x, y - 14);
    }
    ctx.restore();
  }

  drawPillLabel(text, x, y, textColor = "#ffffff", bg = "rgba(8, 12, 18, 0.84)") {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    const w = ctx.measureText(text).width + 10;
    const h = 16;
    ctx.fillStyle = bg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, 3);
    else ctx.rect(x - w / 2, y - h / 2, w, h);
    ctx.fill();
    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  drawUtilityVector(util, color = COLORS.utilAmber, showPulse = true, labelOffsetY = 0) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const fx = util.from[0] * w;
    const fy = util.from[1] * h;
    const tx = util.to[0] * w;
    const ty = util.to[1] * h;

    // Slight curved bezier arc for broadcast clarity
    const mx = (fx + tx) / 2 - (ty - fy) * 0.14;
    const my = (fy + ty) / 2 + (tx - fx) * 0.14;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(mx, my, tx, ty);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -this.pulse * 14;
    ctx.stroke();
    ctx.setLineDash([]);

    // Cast origin dot
    ctx.beginPath();
    ctx.arc(fx, fy, 4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // Target zone ring + expanding pulse
    const baseRad = util.kind === "SMOKE" ? 26 : util.kind === "RECON" ? 30 : 20;
    ctx.beginPath();
    ctx.arc(tx, ty, baseRad, 0, Math.PI * 2);
    ctx.fillStyle = color === COLORS.c9Blue ? "rgba(0, 174, 239, 0.22)" : "rgba(245, 158, 11, 0.18)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (showPulse) {
      const wave = (this.pulse * 0.45) % 1;
      ctx.beginPath();
      ctx.arc(tx, ty, baseRad * 0.6 + wave * 24, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 1 - wave;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    this.drawPillLabel(
      `${util.ability} (${util.tSec >= 0 ? "+" : ""}${util.tSec}s)`,
      tx,
      ty - baseRad - 12 + labelOffsetY,
      color === COLORS.c9Blue ? "#bae6fd" : "#fde68a"
    );
    ctx.restore();
  }

  render(appState) {
    this.pulse += 0.03;
    const { mapAsset, bundle, step, scoutMode, layers, selectedRuleIdx, fog, brk } = appState;
    if (!mapAsset || !bundle) return;

    this.drawBase(mapAsset, layers.callouts);
    const threatCol = scoutMode === "self" ? COLORS.c9Blue : COLORS.valRed;

    if (step === "scout") {
      this.renderScout(bundle, threatCol, layers, selectedRuleIdx);
    } else if (step === "fog") {
      this.renderFog(mapAsset, bundle, threatCol, fog);
    } else if (step === "break") {
      this.renderBreak(bundle, threatCol, brk, layers);
    }
  }

  renderScout(bundle, threatCol, layers, selectedRuleIdx) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const activeRule = bundle.rules[selectedRuleIdx] || bundle.rules[0];
    const activeZone = activeRule ? activeRule.highlightZoneId : null;

    // 1. Hotspots + Sight Cones
    bundle.opSummary.hotspots.forEach((hs) => {
      const isActive = hs.zoneId === activeZone;
      const x = hs.u * w;
      const y = hs.v * h;

      if (layers.hotspots) {
        const rad = (isActive ? 42 : 30) + (isActive ? 3 * Math.sin(this.pulse * 3) : 0);
        const rgb = threatCol === COLORS.c9Blue ? "0, 174, 239" : "255, 70, 85";
        const g = ctx.createRadialGradient(x, y, 4, x, y, rad);
        g.addColorStop(0, `rgba(${rgb}, ${isActive ? 0.52 : 0.25})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      if (layers.sightCones) {
        this.drawSightCone(
          hs.u,
          hs.v,
          hs.sightYawRad,
          hs.sightSpreadRad,
          isActive ? 118 : 74,
          threatCol,
          isActive ? 0.40 : 0.16,
          `${Math.round(hs.frequency * 100)}% OP`
        );
      }

      // Isolated Op death X markers
      if (isActive && hs.isolatedDeaths > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.utilAmber;
        ctx.lineWidth = 2.2;
        for (let k = 0; k < Math.min(3, hs.isolatedDeaths); k++) {
          const ox = x + (k - 1) * 12;
          const oy = y + 18 + (k % 2) * 8;
          ctx.beginPath();
          ctx.moveTo(ox - 4, oy - 4); ctx.lineTo(ox + 4, oy + 4);
          ctx.moveTo(ox + 4, oy - 4); ctx.lineTo(ox - 4, oy + 4);
          ctx.stroke();
        }
        ctx.restore();
      }
    });

    // 2. Selected Rule Trigger Utilities
    if (layers.utility && activeRule && activeRule.triggerUtilities) {
      activeRule.triggerUtilities.forEach((u) => this.drawUtilityVector(u, COLORS.utilAmber, true));
    }
  }

  renderFog(mapAsset, bundle, threatCol, fog) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const drill = bundle.fogDrills[fog.drillIdx];
    if (!drill) return;

    if (fog.revealed && fog.revealAnim < 1) {
      fog.revealAnim = Math.min(1, fog.revealAnim + 0.055);
    }

    // 1. Breathing War Fog across entire map (softens near Attacker spawn, tears away radially on reveal!)
    const fogAlpha = (1 - fog.revealAnim) * (0.72 + 0.05 * Math.sin(this.pulse * 2.2));
    if (fogAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(6, 10, 19, ${fogAlpha})`;
      ctx.fillRect(0, 0, w, h);

      // Subtle scanline texture across fog
      ctx.strokeStyle = `rgba(0, 174, 239, ${fogAlpha * 0.09})`;
      ctx.lineWidth = 1;
      for (let y = 0; y < h; y += 12) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }

      ctx.font = '700 13px "Rajdhani", sans-serif';
      ctx.fillStyle = `rgba(148, 163, 184, ${fogAlpha * 0.95})`;
      ctx.textAlign = "center";
      ctx.fillText("FOG OF WAR ACTIVE // 0:00–0:15 LEGAL SIGNALS ONLY", w * 0.5, h * 0.055);
      ctx.restore();
    }

    // 2. Always-visible 0-15s Legal Observable Utility Signals
    drill.visibleSignals.utilities.forEach((u) => this.drawUtilityVector(u, COLORS.utilAmber, true));

    // 3. On reveal: tear shockwave + model probability zones + Op path + real sight cone
    if (fog.revealAnim > 0.08) {
      const rev = drill.reveal;

      // Model prior rings for top zones
      Object.entries(rev.modelZoneProbs).forEach(([zid, prob]) => {
        const z = mapAsset.zones.find((item) => item.id === zid);
        if (!z) return;
        const zx = z.center[0] * w;
        const zy = z.center[1] * h;
        const isActual = zid === rev.actualZoneId;
        ctx.save();
        ctx.globalAlpha = fog.revealAnim;
        ctx.beginPath();
        ctx.arc(zx, zy, isActual ? 38 : 26, 0, Math.PI * 2);
        ctx.strokeStyle = isActual ? threatCol : "rgba(148,163,184,0.45)";
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = isActual ? 2.2 : 1.3;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillStyle = isActual ? "#fecaca" : "#94a3b8";
        ctx.textAlign = "center";
        ctx.fillText(`MODEL ${Math.round(prob * 100)}%`, zx, zy + (isActual ? 49 : 36));
        ctx.restore();
      });

      // Actual 0-15s Op movement path
      ctx.save();
      ctx.globalAlpha = fog.revealAnim;
      ctx.beginPath();
      rev.opPath.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.u * w, pt.v * h);
        else ctx.lineTo(pt.u * w, pt.v * h);
      });
      ctx.strokeStyle = threatCol;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Actual Op final sight cone
      this.drawSightCone(
        rev.finalSight.u,
        rev.finalSight.v,
        rev.finalSight.yawRad,
        rev.finalSight.spreadRad,
        125 * fog.revealAnim,
        threatCol,
        0.44,
        "ACTUAL OP"
      );
      ctx.restore();
    }

    // 4. User Guess Reticle
    if (fog.guess) {
      const gx = fog.guess.u * w;
      const gy = fog.guess.v * h;
      ctx.save();
      ctx.beginPath();
      ctx.arc(gx, gy, 15, 0, Math.PI * 2);
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(gx - 20, gy); ctx.lineTo(gx + 20, gy);
      ctx.moveTo(gx, gy - 20); ctx.lineTo(gx, gy + 20);
      ctx.strokeStyle = "rgba(250, 204, 21, 0.7)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(gx, gy, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#FACC15";
      ctx.fill();

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = "#FEF08A";
      ctx.textAlign = "center";
      ctx.fillText("YOUR READ", gx, gy - 22);
      ctx.restore();
    }
  }

  renderBreak(bundle, threatCol, brk, layers) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const slice = bundle.breakSlices[brk.sliceIdx];
    if (!slice) return;

    const tSec = brk.tSec; // -5.0 .. +5.0

    // 1. VCT Champion Ghost Corridor (Translucent Cloud9 Electric Blue #00AEEF)
    if (layers.ghostCorridor) {
      const entryPts = slice.ghostCorridor.playerPaths[0].points;
      ctx.save();
      // Soft wide corridor glow
      ctx.beginPath();
      entryPts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.u * w, pt.v * h);
        else ctx.lineTo(pt.u * w, pt.v * h);
      });
      ctx.strokeStyle = "rgba(0, 174, 239, 0.24)";
      ctx.lineWidth = 26;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();

      // Crisp inner dashed centerline
      ctx.strokeStyle = COLORS.c9Blue;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -this.pulse * 12;
      ctx.stroke();
      ctx.setLineDash([]);

      // Champion Utility Casts triggered when tSec >= u.tSec (stagger labels vertically to prevent overlap)
      slice.ghostCorridor.utilities.forEach((u, ui) => {
        if (tSec >= u.tSec - 0.5) {
          this.drawUtilityVector(u, COLORS.c9Blue, tSec >= u.tSec, ui * -19);
        }
      });

      // Champion Synchronized Ghost Pair (tight trade spacing)
      const ghostPositions = slice.ghostCorridor.playerPaths.map((p) => this.interpTimedPath(p.points, tSec));
      if (ghostPositions.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(ghostPositions[0].u * w, ghostPositions[0].v * h);
        ctx.lineTo(ghostPositions[1].u * w, ghostPositions[1].v * h);
        ctx.strokeStyle = COLORS.verifyGreen;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ghostPositions.forEach((gp, idx) => {
        ctx.beginPath();
        ctx.arc(gp.u * w, gp.v * h, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.c9Blue;
        ctx.fill();
        ctx.strokeStyle = "#E0F2FE";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        if (idx === 0) {
          this.drawPillLabel(`VCT GHOST (${slice.deltaMetrics.tradeDistChampionM}m)`, gp.u * w, gp.v * h - 18, "#7DD3FC");
        }
      });
      ctx.restore();
    }

    // 2. Displaced Defender Operator Reaction Path
    const opNow = this.interpTimedPath(slice.opReactionPath, tSec);
    const displaced = opNow.status === "DISPLACED" || tSec > 0.6;
    const hotspot = bundle.opSummary.hotspots.find((hs) => hs.zoneId === slice.targetZoneId) || bundle.opSummary.hotspots[0];
    this.drawSightCone(
      opNow.u,
      opNow.v,
      hotspot ? hotspot.sightYawRad : 0,
      hotspot ? hotspot.sightSpreadRad : 0.44,
      displaced ? 52 : 115,
      threatCol,
      displaced ? 0.16 : 0.40,
      displaced ? "OP DISPLACED" : "OP HOLDING"
    );

    // 3. Current Match Team Paths + Spacing Gap Alert
    if (layers.currentGap && slice.currentTeamPaths) {
      const curPos = slice.currentTeamPaths.map((p) => this.interpTimedPath(p.points, tSec));
      if (curPos.length >= 2) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(curPos[0].u * w, curPos[0].v * h);
        ctx.lineTo(curPos[1].u * w, curPos[1].v * h);
        ctx.strokeStyle = COLORS.utilAmber;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        const mx = (curPos[0].u + curPos[1].u) * 0.5 * w;
        const my = (curPos[0].v + curPos[1].v) * 0.5 * h;
        const liveDistM = Math.round(Math.hypot(curPos[0].u - curPos[1].u, curPos[0].v - curPos[1].v) * 95);
        const isUnsafe = liveDistM > 18;
        this.drawPillLabel(
          isUnsafe ? `GAP ${liveDistM}m (UNTRADED)` : `SPACING ${liveDistM}m (TRADEABLE)`,
          mx,
          my + 24,
          isUnsafe ? "#FDE047" : "#6EE7B7"
        );
        ctx.restore();
      }

      curPos.forEach((cp, idx) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cp.u * w, cp.v * h, 7, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? "#F8FAFC" : "#94A3B8";
        ctx.fill();
        ctx.strokeStyle = "#080C12";
        ctx.lineWidth = 2;
        ctx.stroke();
        this.drawPillLabel(idx === 0 ? "ENTRY" : "SUPPORT", cp.u * w, cp.v * h + (idx === 0 ? 18 : 38), "#E2E8F0");
        ctx.restore();
      });
    }
  }
}
