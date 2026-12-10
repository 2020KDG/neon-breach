import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BossEntity,
  BreachEngine,
  EnemyNode,
  getArenaTransform,
} from './engine';
import { glowCache } from './glowCache';
import { BossId, Settings, VfxIntensity } from './types';

const VFX_SCALE: Record<VfxIntensity, number> = {
  full: 1.0,
  balanced: 0.72,
  minimal: 0.32,
};

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  sides: number,
  rotation: number
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawStarPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerRadius: number,
  innerRadius: number,
  points: number,
  rotation: number
): void {
  ctx.beginPath();
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const a = rotation + (i / total) * Math.PI * 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawEllipseStroke(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rotation: number
): void {
  const safeRx = Math.max(0.5, rx);
  const safeRy = Math.max(0.5, ry);
  if (typeof ctx.ellipse === 'function') {
    ctx.beginPath();
    ctx.ellipse(x, y, safeRx, safeRy, rotation, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  const steps = 20;
  const cosR = Math.cos(rotation);
  const sinR = Math.sin(rotation);
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const lx = Math.cos(t) * safeRx;
    const ly = Math.sin(t) * safeRy;
    const px = x + lx * cosR - ly * sinR;
    const py = y + lx * sinR + ly * cosR;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawBossSilhouette(
  ctx: CanvasRenderingContext2D,
  id: BossId,
  x: number,
  y: number,
  radius: number,
  rotation: number
): void {
  if (id === 'sentinel') {
    drawPolygonPath(ctx, x, y, radius, 8, rotation);
  } else if (id === 'nexus') {
    drawStarPath(ctx, x, y, radius * 1.08, radius * 0.58, 6, rotation);
  } else if (id === 'warden') {
    drawStarPath(ctx, x, y, radius * 1.12, radius * 0.48, 8, rotation);
  } else {
    drawPolygonPath(ctx, x, y, radius, 4, rotation);
  }
}

export class BreachRenderer {
  constructor() {}

  /**
   * Renders the full arena frame onto ctx at logical size (ARENA_WIDTH x ARENA_HEIGHT),
   * scaled cleanly to canvas backing DPR with strict Z-order and offscreen glow sprites.
   */
  render(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    settings: Settings,
    viewportWidth: number,
    viewportHeight: number,
    timeSec: number
  ): void {
    if (glowCache.getQuality() !== settings.glowQuality) {
      glowCache.setQuality(settings.glowQuality);
    }

    const dpr = viewportWidth > 0 ? ctx.canvas.width / viewportWidth : 1;
    const t = getArenaTransform(viewportWidth, viewportHeight);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // Paint full-viewport letterbox backdrop
    ctx.fillStyle = '#04060d';
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);

    // Screen shake jitter (gated by shakeEnabled and scaled by shakeIntensity)
    const effectiveShake = settings.shakeEnabled ? settings.shakeIntensity : 0;
    const shakeMag = engine.shakeAmount * effectiveShake;
    const shakeX = shakeMag > 0.05 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const shakeY = shakeMag > 0.05 ? (Math.random() * 2 - 1) * shakeMag : 0;

    // VFX intensity & Boss Clarity attenuation (0.25-0.38 during boss clarity / minimal mode)
    let vfxAlpha =
      VFX_SCALE[settings.vfxIntensity] *
      (engine.boss.active && settings.bossClarityMode ? 0.38 : 1.0);
    if (settings.vfxIntensity === 'minimal' || (engine.boss.active && settings.bossClarityMode)) {
      vfxAlpha = Math.max(0.25, Math.min(0.4, vfxAlpha));
    }

    ctx.save();
    ctx.translate(t.offsetX + shakeX, t.offsetY + shakeY);
    ctx.scale(t.scale, t.scale);

    // Clip to arena bounds
    ctx.beginPath();
    ctx.rect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    ctx.clip();

    const stats = engine.getComputedStats();

    // 1. Arena background & grid
    this.renderBackground(ctx, engine, timeSec);

    // 2. Shards
    this.renderShards(ctx, engine, settings, timeSec);

    // 3. Singularity Rifts (attenuated by vfxAlpha)
    this.renderRifts(ctx, engine, timeSec, vfxAlpha);

    // 4. Cursor trail, Quantum Mirrors, & main Cursor aura
    this.renderCursorTrail(ctx, engine, vfxAlpha);
    this.renderMirrors(ctx, engine, stats.auraRadius * 0.85, timeSec, vfxAlpha);
    this.renderCursorField(
      ctx,
      engine,
      stats.auraRadius,
      stats.magnetRadius,
      stats.empUnlocked,
      timeSec,
      vfxAlpha
    );

    // 5. Orbital sweep laser (attenuated by vfxAlpha)
    if (engine.orbitalBeamCount > 0) {
      this.renderOrbitalLaser(ctx, engine, timeSec, vfxAlpha);
    }

    // 6. Drain sentry tethers & Enemy nodes
    this.renderDrainTethers(ctx, engine, timeSec);
    this.renderNodes(ctx, engine, settings, timeSec);

    // 7. Player weapons, projectiles, beams, barrages, shockwaves & particles (attenuated by vfxAlpha)
    this.renderDrones(ctx, engine, vfxAlpha);
    this.renderRicochets(ctx, engine, vfxAlpha);
    this.renderRailgunCharges(ctx, engine, vfxAlpha);
    this.renderBeams(ctx, engine, vfxAlpha);
    this.renderBarrages(ctx, engine, timeSec, vfxAlpha);
    this.renderShockwaves(ctx, engine, vfxAlpha);
    this.renderParticles(ctx, engine, settings, vfxAlpha);

    // 8. BOSS TOP-PRIORITY VISIBILITY LAYER (always 1.0 alpha, NEVER dimmed by vfxAlpha)
    if (engine.boss.active) {
      this.renderBoss(ctx, engine.boss, timeSec);
      this.renderBossPylons(ctx, engine, timeSec);
    }
    this.renderBossHazards(ctx, engine, timeSec);

    // 9. Chromatic aberration ghost passes (gated by shakeEnabled)
    if (settings.shakeEnabled && engine.chromaticAmount > 0.02) {
      this.renderChromaticPass(ctx, engine, stats.auraRadius, settings.shakeIntensity);
    }

    // 10. Floating damage numbers
    if (settings.showDamageNumbers) {
      this.renderFloatingTexts(ctx, engine);
    }

    // 11. Arena border frame
    this.renderArenaBorder(ctx, engine, timeSec);

    ctx.restore();
  }

  private renderBackground(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    timeSec: number
  ): void {
    ctx.fillStyle = '#070b17';
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Subtle radial ambient center wash
    const centerGrad = ctx.createRadialGradient(
      ARENA_WIDTH * 0.5,
      ARENA_HEIGHT * 0.5,
      30,
      ARENA_WIDTH * 0.5,
      ARENA_HEIGHT * 0.5,
      ARENA_WIDTH * 0.65
    );
    if (engine.overdriveTimer > 0) {
      centerGrad.addColorStop(0, 'rgba(255, 42, 109, 0.14)');
      centerGrad.addColorStop(0.55, 'rgba(0, 240, 255, 0.06)');
      centerGrad.addColorStop(1, 'rgba(4, 6, 13, 0)');
    } else {
      centerGrad.addColorStop(0, 'rgba(0, 240, 255, 0.06)');
      centerGrad.addColorStop(0.6, 'rgba(179, 71, 255, 0.03)');
      centerGrad.addColorStop(1, 'rgba(4, 6, 13, 0)');
    }
    ctx.fillStyle = centerGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Cyber grid
    const gridSize = 60;
    const pulse = 0.06 + Math.sin(timeSec * 1.4) * 0.015;
    ctx.strokeStyle =
      engine.overdriveTimer > 0
        ? `rgba(255, 42, 109, ${pulse + 0.05})`
        : `rgba(0, 240, 255, ${pulse})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = gridSize; x < ARENA_WIDTH; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ARENA_HEIGHT);
    }
    for (let y = gridSize; y < ARENA_HEIGHT; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_WIDTH, y);
    }
    ctx.stroke();

    // Overdrive / Hyper Fever / Hazard edge vignette tint
    if (engine.cursorInHazard) {
      const vig = ctx.createRadialGradient(
        ARENA_WIDTH * 0.5,
        ARENA_HEIGHT * 0.5,
        ARENA_HEIGHT * 0.34,
        ARENA_WIDTH * 0.5,
        ARENA_HEIGHT * 0.5,
        ARENA_WIDTH * 0.65
      );
      vig.addColorStop(0, 'rgba(255, 20, 60, 0)');
      vig.addColorStop(1, 'rgba(255, 20, 60, 0.32)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    } else if (engine.overdriveTimer > 0 || engine.feverTier > 0) {
      const hue = (timeSec * 85) % 360;
      const intensity = Math.min(
        0.26,
        0.1 + engine.feverTier * 0.04 + Math.sin(timeSec * 4) * 0.03
      );
      const vig = ctx.createRadialGradient(
        ARENA_WIDTH * 0.5,
        ARENA_HEIGHT * 0.5,
        ARENA_HEIGHT * 0.35,
        ARENA_WIDTH * 0.5,
        ARENA_HEIGHT * 0.5,
        ARENA_WIDTH * 0.65
      );
      if (engine.feverTier > 0) {
        vig.addColorStop(0, `hsla(${hue}, 100%, 60%, 0)`);
        vig.addColorStop(1, `hsla(${hue}, 100%, 60%, ${intensity})`);
      } else {
        vig.addColorStop(0, 'rgba(255, 42, 109, 0)');
        vig.addColorStop(1, `rgba(255, 42, 109, ${intensity})`);
      }
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    }
  }

  private renderBossHazards(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    timeSec: number
  ): void {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    for (let i = 0; i < engine.hazards.length; i++) {
      const h = engine.hazards[i];
      if (!h.active) continue;

      const isTelegraph = h.telegraphTimer > 0;
      ctx.save();
      ctx.globalAlpha = 1;

      if (h.kind === 'beam') {
        const ex = h.x + Math.cos(h.angle) * h.length;
        const ey = h.y + Math.sin(h.angle) * h.length;

        if (isTelegraph) {
          const prog = 1 - h.telegraphTimer / Math.max(0.01, h.maxTelegraph);
          ctx.strokeStyle = `rgba(255, 42, 109, ${0.32 + prog * 0.5})`;
          ctx.lineWidth = Math.max(2, h.radius * 0.25 + prog * h.radius * 0.7);
          ctx.setLineDash([14, 10]);
          ctx.lineDashOffset = -timeSec * 90;
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(255, 30, 80, 0.45)';
          ctx.lineWidth = h.radius * 2.1;
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 90, 130, 0.88)';
          ctx.lineWidth = h.radius * 0.9;
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      } else {
        if (isTelegraph) {
          const prog = 1 - h.telegraphTimer / Math.max(0.01, h.maxTelegraph);
          ctx.fillStyle = `rgba(255, 42, 109, ${0.08 + prog * 0.16})`;
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius * prog, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 42, 109, 0.85)';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const fade = Math.min(1, h.activeTimer * 2.5);
          ctx.globalCompositeOperation = 'lighter';
          glowCache.drawGlow(ctx, '#ff2a6d', h.x, h.y, h.radius * 1.15, 0.35 * fade);
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = `rgba(255, 25, 75, ${0.26 * fade})`;
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(255, 70, 120, ${0.95 * fade})`;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  private renderRifts(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    timeSec: number,
    vfxAlpha: number
  ): void {
    for (let i = 0; i < engine.rifts.length; i++) {
      const r = engine.rifts[i];
      if (!r.active) continue;
      const pct = Math.max(0.15, r.life / Math.max(0.01, r.maxLife));

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glowCache.drawGlow(ctx, '#b347ff', r.x, r.y, r.radius * 0.95, 0.36 * vfxAlpha);

      // 3 tilted elliptical rotating accretion disk layers
      for (let layer = 0; layer < 3; layer++) {
        const tilt = timeSec * (1.1 + layer * 0.48) + layer * 1.05;
        const rx = r.radius * (0.52 + layer * 0.16);
        const ry = rx * (0.34 + layer * 0.08);
        ctx.strokeStyle =
          layer === 0 ? '#00f0ff' : layer === 1 ? '#b347ff' : '#ff77ff';
        ctx.globalAlpha = (0.58 - layer * 0.1) * vfxAlpha;
        ctx.lineWidth = 2.4 - layer * 0.4;
        drawEllipseStroke(ctx, r.x, r.y, rx, ry, tilt);
      }

      // 6 logarithmic spiral inflow streams curving into event horizon
      const coreR = 16 + (1 - pct) * 8;
      ctx.strokeStyle = 'rgba(216, 150, 255, 0.85)';
      ctx.globalAlpha = 0.68 * vfxAlpha;
      ctx.lineWidth = 1.6;
      for (let arm = 0; arm < 6; arm++) {
        const baseA = timeSec * 3.8 + (arm * Math.PI) / 3;
        ctx.beginPath();
        for (let s = 0; s <= 6; s++) {
          const t = s / 6;
          const sr = r.radius * 0.94 * (1 - t) + coreR * t;
          const sa = baseA + t * 2.25;
          const px = r.x + Math.cos(sa) * sr;
          const py = r.y + Math.sin(sa) * sr;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Event horizon pitch-black core + hot photon rim
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.max(0.65, vfxAlpha);
      ctx.fillStyle = '#04020a';
      ctx.beginPath();
      ctx.arc(r.x, r.y, coreR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ff77ff';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, coreR - 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderCursorTrail(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    vfxAlpha: number
  ): void {
    const trail = engine.cursorTrail;
    if (trail.length < 2) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < trail.length; i++) {
      const pt = trail[i];
      const alpha = Math.max(0, pt.life / 0.32);
      glowCache.drawGlow(ctx, pt.color, pt.x, pt.y, 12 + alpha * 14, alpha * 0.35 * vfxAlpha);
    }
    ctx.restore();
  }

  private renderMirrors(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    radius: number,
    timeSec: number,
    vfxAlpha: number
  ): void {
    if (engine.mirrors.length === 0) return;
    for (let i = 0; i < engine.mirrors.length; i++) {
      const m = engine.mirrors[i];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glowCache.drawGlow(ctx, '#ff77ff', m.x, m.y, radius * 0.95, 0.22 * vfxAlpha);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.max(0.55, vfxAlpha);
      ctx.strokeStyle = 'rgba(255, 119, 255, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -timeSec * 36;
      ctx.beginPath();
      ctx.arc(m.x, m.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      drawPolygonPath(ctx, m.x, m.y, 8, 4, timeSec * 2 + i);
      ctx.fillStyle = '#ff77ff';
      ctx.fill();
      ctx.restore();
    }
  }

  private renderCursorField(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    auraRadius: number,
    magnetRadius: number,
    empUnlocked: boolean,
    timeSec: number,
    vfxAlpha: number
  ): void {
    const cx = engine.cursorX;
    const cy = engine.cursorY;
    const overdrive = engine.overdriveTimer > 0;
    const auraColor = overdrive ? '#ff2a6d' : '#00f0ff';

    // 1. Magnet pickup radius dashed ring (0.12 alpha)
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, magnetRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 2. Additive base glow (attenuated by vfxAlpha)
    ctx.globalCompositeOperation = 'lighter';
    glowCache.drawGlow(
      ctx,
      auraColor,
      cx,
      cy,
      auraRadius * 1.15,
      (overdrive ? 0.36 : 0.24) * vfxAlpha
    );
    glowCache.drawGlow(ctx, '#ffffff', cx, cy, 18, 0.55 * vfxAlpha);

    // 3. Crisp readable aura perimeter ring
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.strokeStyle = overdrive ? 'rgba(255, 42, 109, 0.78)' : 'rgba(0, 240, 255, 0.6)';
    ctx.lineWidth = overdrive ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, auraRadius, 0, Math.PI * 2);
    ctx.stroke();

    // 4. Outer rotating tactical crosshair (4 corner arcs + 4 perpendicular tick notches)
    const rot = timeSec * (overdrive ? 2.4 : 1.15);
    const outerR = auraRadius * 0.88;
    ctx.strokeStyle = overdrive ? 'rgba(255, 184, 0, 0.78)' : 'rgba(0, 240, 255, 0.6)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, a - 0.22, a + 0.22);
      ctx.stroke();

      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(cx + cosA * (outerR - 6), cy + sinA * (outerR - 6));
      ctx.lineTo(cx + cosA * (outerR + 6), cy + sinA * (outerR + 6));
      ctx.stroke();
    }

    // 5. Inner counter-rotating energy blade ring (6 chevron/blade segments at 0.68 * auraRadius)
    const bladeRot = -timeSec * (overdrive ? 3.2 : 1.7);
    const bladeR = auraRadius * 0.68;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0.38, vfxAlpha) * 0.82;
    ctx.strokeStyle = overdrive ? '#ffb800' : auraColor;
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 6; i++) {
      const a = bladeRot + (i * Math.PI) / 3;
      const rx = Math.cos(a);
      const ry = Math.sin(a);
      const tx = -ry;
      const ty = rx;
      const tipX = cx + rx * bladeR + tx * 8;
      const tipY = cy + ry * bladeR + ty * 8;
      ctx.beginPath();
      ctx.moveTo(cx + rx * (bladeR - 5) - tx * 5, cy + ry * (bladeR - 5) - ty * 5);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(cx + rx * (bladeR + 5) - tx * 5, cy + ry * (bladeR + 5) - ty * 5);
      ctx.stroke();
    }
    ctx.restore();

    // 6. Active welding sparks & 2-segment electric micro-arcs on up to 6 active targets within auraRadius + 40
    const reachLimit = auraRadius + 40;
    const reachLimitSq = reachLimit * reachLimit;
    let arcTargets = 0;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < engine.pylons.length && arcTargets < 6; i++) {
      const p = engine.pylons[i];
      if (!p.active || p.hitFlash <= 0.45) continue;
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dSq = dx * dx + dy * dy;
      if (dSq > reachLimitSq || dSq < 9) continue;

      const dist = Math.sqrt(dSq);
      const ux = dx / dist;
      const uy = dy / dist;
      const nx = -uy;
      const ny = ux;
      const startR = Math.min(auraRadius * 0.75, dist * 0.35);
      const sx = cx + ux * startR;
      const sy = cy + uy * startR;
      const jitter = Math.sin(timeSec * 48 + i * 2.3) * 10;
      const mx = (sx + p.x) * 0.5 + nx * jitter;
      const my = (sy + p.y) * 0.5 + ny * jitter;

      ctx.globalAlpha = 0.82 * vfxAlpha;
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(mx, my);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      ctx.globalAlpha = 0.9 * vfxAlpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();

      glowCache.drawSpark(ctx, auraColor, p.x, p.y, 13, Math.atan2(uy, ux), 0.85 * vfxAlpha);
      arcTargets++;
    }

    for (let i = 0; i < engine.nodes.length && arcTargets < 6; i++) {
      const n = engine.nodes[i];
      if (!n.active || (n.hitFlash <= 0.45 && n.auraHitTimer <= 0)) continue;
      const dx = n.x - cx;
      const dy = n.y - cy;
      const dSq = dx * dx + dy * dy;
      if (dSq > reachLimitSq || dSq < 9) continue;

      const dist = Math.sqrt(dSq);
      const ux = dx / dist;
      const uy = dy / dist;
      const nx = -uy;
      const ny = ux;
      const startR = Math.min(auraRadius * 0.75, dist * 0.35);
      const sx = cx + ux * startR;
      const sy = cy + uy * startR;
      const jitter = Math.sin(timeSec * 48 + n.id * 1.7) * 9;
      const mx = (sx + n.x) * 0.5 + nx * jitter;
      const my = (sy + n.y) * 0.5 + ny * jitter;

      ctx.globalAlpha = 0.78 * vfxAlpha;
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(mx, my);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();

      ctx.globalAlpha = 0.88 * vfxAlpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      glowCache.drawSpark(ctx, auraColor, n.x, n.y, 12, Math.atan2(uy, ux), 0.82 * vfxAlpha);
      arcTargets++;
    }

    ctx.restore();

    // 7. EMP charge ring around cursor
    if (empUnlocked && engine.empCharge > 0) {
      const pct = Math.min(1, engine.empCharge / 100);
      const ready = engine.empCharge >= 100;
      const ringR = auraRadius + 7;
      const startA = -Math.PI * 0.5;
      const endA = startA + Math.PI * 2 * pct;

      ctx.strokeStyle = ready ? '#00ff9d' : 'rgba(0, 255, 157, 0.72)';
      ctx.lineWidth = ready ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, startA, endA);
      ctx.stroke();

      if (ready) {
        ctx.globalCompositeOperation = 'lighter';
        glowCache.drawGlow(ctx, '#00ff9d', cx, cy, auraRadius * 0.65, 0.25 * vfxAlpha);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // 8. Crisp cursor center dot
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderOrbitalLaser(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    timeSec: number,
    vfxAlpha: number
  ): void {
    const cx = ARENA_WIDTH * 0.5;
    const cy = ARENA_HEIGHT * 0.5;
    const beamLen = 780;
    const pulse = 1 + Math.sin(timeSec * 14) * 0.12;
    const delta = engine.orbitalAngle - engine.orbitalPrevAngle;
    const sweepSign = delta >= 0 ? 1 : -1;
    const wedgeSpan = 0.35;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glowCache.drawGlow(ctx, '#ffb800', cx, cy, 38 * pulse, 0.6 * vfxAlpha);

    for (let b = 0; b < engine.orbitalBeamCount; b++) {
      const angle = engine.orbitalAngle + b * Math.PI;
      const ex = cx + Math.cos(angle) * beamLen;
      const ey = cy + Math.sin(angle) * beamLen;

      // Trailing swept heat afterimage arc (0.35 rad wedge behind orbitalAngle)
      for (let slice = 0; slice < 4; slice++) {
        const frac0 = slice / 4;
        const frac1 = (slice + 1) / 4;
        const a0 = angle - sweepSign * wedgeSpan * (1 - frac0);
        const a1 = angle - sweepSign * wedgeSpan * (1 - frac1);
        const startA = sweepSign > 0 ? a0 : a1;
        const endA = sweepSign > 0 ? a1 : a0;
        ctx.fillStyle = slice >= 2 ? '#ffb800' : '#ff6a00';
        ctx.globalAlpha = (0.045 + frac1 * 0.13) * vfxAlpha;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, beamLen, startA, endA);
        ctx.closePath();
        ctx.fill();
      }

      // Outer amber glow beam
      ctx.globalAlpha = 0.28 * vfxAlpha;
      ctx.strokeStyle = '#ffb800';
      ctx.lineWidth = 18 * pulse;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Mid crimson/amber beam
      ctx.globalAlpha = 0.62 * vfxAlpha;
      ctx.strokeStyle = '#ff781e';
      ctx.lineWidth = 7 * pulse;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Sharp white hot core
      ctx.globalAlpha = 0.95 * vfxAlpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderDrainTethers(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    timeSec: number
  ): void {
    const tx = engine.cursorActive ? engine.cursorX : ARENA_WIDTH * 0.5;
    const ty = engine.cursorActive ? engine.cursorY : ARENA_HEIGHT * 0.5;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -timeSec * 65;
    ctx.strokeStyle = 'rgba(255, 42, 109, 0.48)';
    ctx.lineWidth = 1.6;

    for (let i = 0; i < engine.nodes.length; i++) {
      const node = engine.nodes[i];
      if (!node.active || node.type !== 'DRAIN_SENTRY') continue;
      ctx.beginPath();
      ctx.moveTo(node.x, node.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderShards(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    settings: Settings,
    timeSec: number
  ): void {
    const drawGlow = settings.glowQuality !== 'low';
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < engine.shards.length; i++) {
      const s = engine.shards[i];
      if (!s.active) continue;

      const fade = s.life < 2 ? Math.max(0.2, s.life * 0.5) : 1;
      if (drawGlow) {
        glowCache.drawGlow(ctx, s.color, s.x, s.y, s.radius * 2.5, 0.32 * fade);
      }

      const r = s.radius;
      const pulse = s.currency === 'quantum' ? 1 + Math.sin(timeSec * 8 + s.x) * 0.14 : 1;
      ctx.fillStyle = s.color;
      ctx.globalAlpha = 0.9 * fade;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - r * pulse);
      ctx.lineTo(s.x + r * 0.78 * pulse, s.y);
      ctx.lineTo(s.x, s.y + r * pulse);
      ctx.lineTo(s.x - r * 0.78 * pulse, s.y);
      ctx.closePath();
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private renderNodes(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    settings: Settings,
    timeSec: number
  ): void {
    const drawGlow = settings.glowQuality !== 'low';

    // Glow pass
    if (drawGlow) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < engine.nodes.length; i++) {
        const node = engine.nodes[i];
        if (!node.active) continue;
        const r = node.radius * node.spawnScale;
        const alpha = node.hitFlash > 0.1 ? 0.55 : node.isElite ? 0.42 : 0.28;
        glowCache.drawGlow(
          ctx,
          node.hitFlash > 0.35 ? '#ffffff' : node.isElite ? '#ffd700' : node.color,
          node.x,
          node.y,
          r * (node.isElite ? 2.2 : 1.9),
          alpha
        );
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // Geometry + HP bar pass
    for (let i = 0; i < engine.nodes.length; i++) {
      const node = engine.nodes[i];
      if (!node.active) continue;
      this.renderSingleNode(ctx, node, timeSec);
    }
  }

  private renderSingleNode(ctx: CanvasRenderingContext2D, node: EnemyNode, timeSec: number): void {
    const r = Math.max(2, node.radius * node.spawnScale);
    const x = node.x;
    const y = node.y;
    const flash = node.hitFlash;

    ctx.save();
    ctx.lineWidth = node.isElite ? 3.2 : node.type === 'FIREWALL_BLOCK' ? 3 : 2;

    // Distinct Elite outer rotating crown ring
    if (node.isElite) {
      ctx.save();
      ctx.strokeStyle = '#ffd700';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(x, y, r + 7, timeSec * 1.6, timeSec * 1.6 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    switch (node.type) {
      case 'DATA_NODE': {
        drawPolygonPath(ctx, x, y, r, 6, node.rotation);
        ctx.fillStyle = flash > 0.4 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(0, 240, 255, 0.22)';
        ctx.fill();
        ctx.strokeStyle = flash > 0.4 ? '#ffffff' : node.color;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'SWARM_CLUSTER': {
        const angle = Math.atan2(node.vy, node.vx);
        drawPolygonPath(ctx, x, y, r * 1.05, 3, angle);
        ctx.fillStyle = flash > 0.4 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(0, 255, 157, 0.28)';
        ctx.fill();
        ctx.strokeStyle = flash > 0.4 ? '#ffffff' : node.color;
        ctx.stroke();
        break;
      }

      case 'FIREWALL_BLOCK': {
        drawPolygonPath(ctx, x, y, r * 1.05, 4, node.rotation * 0.4 + Math.PI * 0.25);
        ctx.fillStyle = flash > 0.4 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 184, 0, 0.2)';
        ctx.fill();
        ctx.strokeStyle = flash > 0.4 ? '#ffffff' : '#ffb800';
        ctx.stroke();

        // Fortified inner armor plate
        drawPolygonPath(ctx, x, y, r * 0.56, 4, node.rotation * 0.4 + Math.PI * 0.25);
        ctx.strokeStyle = 'rgba(255, 232, 160, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      }

      case 'DRAIN_SENTRY': {
        drawPolygonPath(ctx, x, y, r * 1.08, 4, node.rotation);
        ctx.fillStyle = flash > 0.4 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 42, 109, 0.26)';
        ctx.fill();
        ctx.strokeStyle = flash > 0.4 ? '#ffffff' : '#ff2a6d';
        ctx.stroke();

        // Inner danger core
        ctx.fillStyle = '#ff2a6d';
        ctx.beginPath();
        ctx.arc(x, y, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'DATA_VAULT': {
        drawPolygonPath(ctx, x, y, r, 8, node.rotation * 0.5);
        ctx.fillStyle = flash > 0.4 ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 215, 0, 0.26)';
        ctx.fill();
        ctx.strokeStyle = flash > 0.4 ? '#ffffff' : '#ffd700';
        ctx.stroke();

        drawPolygonPath(ctx, x, y, r * 0.58, 4, -node.rotation);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        break;
      }

      case 'QUANTUM_PRISM': {
        drawStarPath(ctx, x, y, r * 1.12, r * 0.56, 6, node.rotation);
        ctx.fillStyle = flash > 0.4 ? 'rgba(255, 255, 255, 0.9)' : 'rgba(179, 71, 255, 0.32)';
        ctx.fill();
        ctx.strokeStyle = flash > 0.4 ? '#ffffff' : '#b347ff';
        ctx.stroke();

        drawPolygonPath(ctx, x, y, r * 0.45, 3, -node.rotation * 1.4);
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        break;
      }
    }

    // Mini HP bar when damaged
    if (node.hp < node.maxHp && node.hp > 0) {
      const bw = Math.max(22, r * 1.7);
      const bh = 3;
      const bx = x - bw * 0.5;
      const by = y + r + 6;
      const pct = Math.max(0, Math.min(1, node.hp / node.maxHp));

      ctx.fillStyle = 'rgba(10, 15, 28, 0.85)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = node.color;
      ctx.fillRect(bx, by, bw * pct, bh);
    }

    ctx.restore();
  }

  private renderBossPylons(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    timeSec: number
  ): void {
    const boss = engine.boss;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    for (let i = 0; i < engine.pylons.length; i++) {
      const p = engine.pylons[i];
      if (!p.active) continue;

      // Energy tether from Shield Pylon to Boss Barrier
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.62)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = -timeSec * 75;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(boss.x, boss.y);
      ctx.stroke();
      glowCache.drawGlow(
        ctx,
        p.hitFlash > 0.3 ? '#ffffff' : '#00f0ff',
        p.x,
        p.y,
        p.radius * 2.1,
        0.5
      );
      ctx.restore();

      // Pylon hexagonal shield generator body
      ctx.save();
      ctx.globalAlpha = 1;
      drawPolygonPath(ctx, p.x, p.y, p.radius, 6, timeSec * 1.8 + i);
      ctx.fillStyle = p.hitFlash > 0.35 ? 'rgba(255,255,255,0.9)' : 'rgba(0, 240, 255, 0.28)';
      ctx.fill();
      ctx.strokeStyle = p.hitFlash > 0.35 ? '#ffffff' : '#00f0ff';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Mini HP bar under pylon
      const bw = 38;
      const bh = 4;
      const pct = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
      ctx.fillStyle = 'rgba(8, 12, 24, 0.88)';
      ctx.fillRect(p.x - bw * 0.5, p.y + p.radius + 5, bw, bh);
      ctx.fillStyle = '#00f0ff';
      ctx.fillRect(p.x - bw * 0.5, p.y + p.radius + 5, bw * pct, bh);
      ctx.restore();
    }
  }

  private renderBoss(
    ctx: CanvasRenderingContext2D,
    boss: BossEntity,
    timeSec: number
  ): void {
    const x = boss.x;
    const y = boss.y;
    const r = boss.radius;
    const isStaggered = boss.staggerTimer > 0;
    const hasBarrier = boss.shieldsRemaining > 0;

    ctx.globalAlpha = 1;
    // Phase / Stagger aura glow
    ctx.globalCompositeOperation = 'lighter';
    const auraScale = 1.85 + boss.currentPhase * 0.16 + Math.sin(timeSec * 4.5) * 0.08;
    glowCache.drawGlow(
      ctx,
      boss.hitFlash > 0.3 ? '#ffffff' : isStaggered ? '#00ff9d' : boss.color,
      x,
      y,
      r * auraScale,
      isStaggered ? 0.55 : boss.currentPhase > 1 ? 0.48 : 0.34
    );
    ctx.globalCompositeOperation = 'source-over';

    // Hex barrier shield visual while pylons are intact
    if (hasBarrier) {
      ctx.save();
      ctx.globalAlpha = 1;
      drawPolygonPath(ctx, x, y, r + 20, 6, -timeSec * 0.45);
      ctx.fillStyle = 'rgba(0, 240, 255, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.85)';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.restore();
    } else if (isStaggered) {
      // Cracked emerald vulnerability ring during BREACH STAGGER
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#00ff9d';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(x, y, r + 22, timeSec * 2.5, timeSec * 2.5 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Outer phase ring
    if (boss.currentPhase > 1) {
      ctx.save();
      ctx.strokeStyle = boss.color;
      ctx.globalAlpha = 0.38 + Math.sin(timeSec * 6) * 0.12;
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(x, y, r + 26, timeSec * 0.8, timeSec * 0.8 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Multi-segment shield arcs
    const totalSegs = Math.max(1, boss.shieldSegments);
    const segArc = (Math.PI * 2) / totalSegs;
    const gap = 0.16;
    const shieldRadius = r + 14;
    const shieldRot = -timeSec * 0.55;

    for (let s = 0; s < totalSegs; s++) {
      const startA = shieldRot + s * segArc + gap * 0.5;
      const endA = shieldRot + (s + 1) * segArc - gap * 0.5;
      const intact = s < boss.shieldsRemaining;

      ctx.save();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x, y, shieldRadius, startA, endA);
      if (intact) {
        ctx.strokeStyle = boss.shieldInvulnTimer > 0 ? '#ffffff' : '#00f0ff';
        ctx.lineWidth = 4.2;
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 5]);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Main boss body silhouette
    ctx.save();
    ctx.globalAlpha = 1;
    drawBossSilhouette(ctx, boss.id, x, y, r, boss.rotation);
    ctx.fillStyle = boss.hitFlash > 0.35 ? 'rgba(255, 255, 255, 0.88)' : 'rgba(12, 18, 34, 0.88)';
    ctx.fill();
    ctx.strokeStyle = boss.hitFlash > 0.35 ? '#ffffff' : boss.color;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Inner counter-rotating core
    drawPolygonPath(ctx, x, y, r * 0.52, boss.id === 'mainframe' ? 8 : 4, -boss.rotation * 1.4);
    ctx.fillStyle = boss.color;
    ctx.globalAlpha = 0.42;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Invulnerability phase-shift shield flash
    if (boss.shieldInvulnTimer > 0) {
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = Math.min(1, boss.shieldInvulnTimer * 3);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, r + 20, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderDrones(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    vfxAlpha: number
  ): void {
    if (engine.drones.length === 0) return;

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < engine.drones.length; i++) {
      const d = engine.drones[i];
      glowCache.drawGlow(ctx, '#ffb800', d.x, d.y, 16, 0.35 * vfxAlpha);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = Math.max(0.55, vfxAlpha);

    for (let i = 0; i < engine.drones.length; i++) {
      const d = engine.drones[i];
      drawPolygonPath(ctx, d.x, d.y, 9, 3, d.angle);
      ctx.fillStyle = 'rgba(255, 184, 0, 0.35)';
      ctx.fill();
      ctx.strokeStyle = '#ffb800';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private renderRicochets(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    vfxAlpha: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let i = 0; i < engine.ricochets.length; i++) {
      const r = engine.ricochets[i];
      if (!r.active) continue;

      // Smooth tapered ribbon trail from trailX/trailY -> (r.x, r.y)
      if (r.trailCount >= 1) {
        for (let k = 0; k < r.trailCount; k++) {
          const x0 = r.trailX[k];
          const y0 = r.trailY[k];
          const x1 = k + 1 < r.trailCount ? r.trailX[k + 1] : r.x;
          const y1 = k + 1 < r.trailCount ? r.trailY[k + 1] : r.y;
          const frac = (k + 1) / (r.trailCount + 1);
          ctx.globalAlpha = (0.16 + frac * 0.72) * vfxAlpha;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = 1.2 + frac * 4.2;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        }
      }

      const angle = Math.atan2(r.vy, r.vx);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const nx = -sinA;
      const ny = cosA;

      glowCache.drawGlow(ctx, r.color, r.x, r.y, 14, 0.45 * vfxAlpha);

      // Faceted prism crystal diamond rotated along velocity
      ctx.globalAlpha = Math.max(0.5, vfxAlpha);
      ctx.fillStyle = r.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r.x + cosA * 10, r.y + sinA * 10);
      ctx.lineTo(r.x + nx * 4.8, r.y + ny * 4.8);
      ctx.lineTo(r.x - cosA * 7.5, r.y - sinA * 7.5);
      ctx.lineTo(r.x - nx * 4.8, r.y - ny * 4.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner white facet
      ctx.globalAlpha = 0.92 * vfxAlpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(r.x + cosA * 5.5, r.y + sinA * 5.5);
      ctx.lineTo(r.x + nx * 2.2, r.y + ny * 2.2);
      ctx.lineTo(r.x - cosA * 3.8, r.y - sinA * 3.8);
      ctx.lineTo(r.x - nx * 2.2, r.y - ny * 2.2);
      ctx.closePath();
      ctx.fill();

      // Starburst flare on recent bounce / active shard
      if (r.life > 1.45) {
        glowCache.drawStarburst(ctx, r.color, r.x, r.y, 20, 0.9 * vfxAlpha);
      } else {
        glowCache.drawStarburst(ctx, r.color, r.x, r.y, 11, 0.45 * vfxAlpha);
      }
    }

    ctx.restore();
  }

  private renderRailgunCharges(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    vfxAlpha: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < engine.railgunCharges.length; i++) {
      const c = engine.railgunCharges[i];
      if (!c.active) continue;

      const prog = 1 - Math.max(0, c.timer / Math.max(0.01, c.maxTimer));
      const dx = c.x2 - c.x1;
      const dy = c.y2 - c.y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const offset = 22 * (1 - prog);

      // Converging dual sightlines narrowing from +/-22px onto target line
      ctx.strokeStyle = c.color;
      ctx.globalAlpha = (0.35 + prog * 0.55) * vfxAlpha;
      ctx.lineWidth = 1.4 + prog * 1.4;
      ctx.beginPath();
      ctx.moveTo(c.x1 + nx * offset, c.y1 + ny * offset);
      ctx.lineTo(c.x2 + nx * offset, c.y2 + ny * offset);
      ctx.moveTo(c.x1 - nx * offset, c.y1 - ny * offset);
      ctx.lineTo(c.x2 - nx * offset, c.y2 - ny * offset);
      ctx.stroke();

      // Faint center lock line
      ctx.globalAlpha = (0.2 + prog * 0.35) * vfxAlpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.lineTo(c.x2, c.y2);
      ctx.stroke();

      // Muzzle converge ring + starburst
      ctx.globalAlpha = (0.45 + prog * 0.5) * vfxAlpha;
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x1, c.y1, 26 * (1 - prog * 0.62), 0, Math.PI * 2);
      ctx.stroke();

      glowCache.drawStarburst(
        ctx,
        c.color,
        c.x1,
        c.y1,
        16 + prog * 22,
        (0.45 + prog * 0.5) * vfxAlpha
      );
    }

    ctx.restore();
  }

  private renderBarrages(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    timeSec: number,
    vfxAlpha: number
  ): void {
    for (let i = 0; i < engine.barrages.length; i++) {
      const b = engine.barrages[i];
      if (!b.active) continue;
      ctx.save();

      if (b.telegraphTimer > 0) {
        const prog = 1 - b.telegraphTimer / Math.max(0.01, b.maxTelegraph);
        const outerR = b.radius * (1.25 - prog * 0.35);

        ctx.strokeStyle = b.color;
        ctx.globalAlpha = (0.42 + prog * 0.5) * Math.max(0.55, vfxAlpha);
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(b.x, b.y, outerR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // 4 inward-moving bracket lines
        const innerDist = b.radius * (0.95 - prog * 0.55);
        const tickLen = 12;
        ctx.beginPath();
        for (let q = 0; q < 4; q++) {
          const a = (q * Math.PI) / 2 + Math.PI * 0.25;
          const cosA = Math.cos(a);
          const sinA = Math.sin(a);
          ctx.moveTo(b.x + cosA * (innerDist + tickLen), b.y + sinA * (innerDist + tickLen));
          ctx.lineTo(b.x + cosA * innerDist, b.y + sinA * innerDist);
        }
        ctx.stroke();

        // Center targeting diamond
        drawPolygonPath(ctx, b.x, b.y, 7 + (1 - prog) * 6, 4, timeSec * 4.5);
        ctx.stroke();
      } else {
        const alpha = Math.max(0, b.beamLife / Math.max(0.01, b.maxBeamLife));
        ctx.globalCompositeOperation = 'lighter';

        // 3-layer concentric vertical plasma column from y=0 to b.y
        const halfW = b.radius * 0.42 * alpha;
        ctx.fillStyle = b.color;
        ctx.globalAlpha = alpha * 0.42 * vfxAlpha;
        ctx.fillRect(b.x - halfW * 2.1, 0, halfW * 4.2, b.y);

        ctx.fillStyle = '#00f0ff';
        ctx.globalAlpha = alpha * 0.72 * vfxAlpha;
        ctx.fillRect(b.x - halfW * 1.05, 0, halfW * 2.1, b.y);

        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = alpha * 0.94 * vfxAlpha;
        ctx.fillRect(b.x - halfW * 0.42, 0, halfW * 0.84, b.y);

        // Molten ground crater (glow + ring + elliptical crater)
        glowCache.drawGlow(ctx, b.color, b.x, b.y, b.radius * 1.35, alpha * 0.65 * vfxAlpha);
        glowCache.drawRing(
          ctx,
          b.color,
          b.x,
          b.y,
          b.radius * (0.65 + (1 - alpha) * 0.45),
          alpha * 0.72 * vfxAlpha
        );

        ctx.globalAlpha = alpha * 0.85 * vfxAlpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        drawEllipseStroke(
          ctx,
          b.x,
          b.y,
          b.radius * (0.62 + (1 - alpha) * 0.35),
          b.radius * 0.34,
          0
        );

        // 8 rising vertical spark streaks
        for (let s = 0; s < 8; s++) {
          const ox = ((s - 3.5) / 3.5) * b.radius * 0.65;
          const rise = (1 - alpha) * 145 + (s % 3) * 28;
          const sy = Math.max(8, b.y - rise);
          glowCache.drawSpark(
            ctx,
            s % 2 === 0 ? '#ffffff' : b.color,
            b.x + ox,
            sy,
            13,
            -Math.PI * 0.5,
            alpha * 0.82 * vfxAlpha
          );
        }
      }

      ctx.restore();
    }
  }

  private renderBeams(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    vfxAlpha: number
  ): void {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < engine.beams.length; i++) {
      const b = engine.beams[i];
      if (!b.active) continue;
      const alpha = Math.max(0, b.life / Math.max(0.01, b.maxLife));

      if (b.kind === 'railgun') {
        const dx = b.x2 - b.x1;
        const dy = b.y2 - b.y1;
        const rawLen = Math.max(1, Math.hypot(dx, dy));
        const len = Math.min(1500, rawLen);
        const ux = dx / rawLen;
        const uy = dy / rawLen;
        const nx = -uy;
        const ny = ux;
        const beamAngle = Math.atan2(dy, dx);

        // Outer bloom & mid shaft
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);

        ctx.globalAlpha = alpha * 0.42 * vfxAlpha;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width * 2.1;
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.82 * vfxAlpha;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width * 0.95;
        ctx.stroke();

        // Dual phase-offset sinusoidal helix waves along beam length (step 24px, amp b.width * 0.7)
        const amp = b.width * 0.7 * alpha;
        const phase = (1 - alpha) * 18;
        for (let h = 0; h < 2; h++) {
          const phaseOffset = h === 0 ? 0 : Math.PI;
          ctx.beginPath();
          for (let d = 0; d <= len; d += 24) {
            const wave = Math.sin(d * 0.045 + phase + phaseOffset) * amp;
            const px = b.x1 + ux * d + nx * wave;
            const py = b.y1 + uy * d + ny * wave;
            if (d === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.globalAlpha = alpha * 0.85 * vfxAlpha;
          ctx.strokeStyle = h === 0 ? b.color : '#ffffff';
          ctx.lineWidth = Math.max(1.4, b.width * (h === 0 ? 0.22 : 0.16));
          ctx.stroke();
        }

        // Incandescent white-hot core
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.globalAlpha = alpha * vfxAlpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(3, b.width * 0.36);
        ctx.stroke();

        // 6 perpendicular shockwave rings + ember sparks along beam path
        for (let r = 0; r < 6; r++) {
          const d = 120 + r * 180;
          if (d > len) break;
          const rx = b.x1 + ux * d;
          const ry = b.y1 + uy * d;
          ctx.globalAlpha = alpha * 0.78 * vfxAlpha;
          ctx.strokeStyle = r % 2 === 0 ? '#ffffff' : b.color;
          ctx.lineWidth = 1.8;
          drawEllipseStroke(
            ctx,
            rx,
            ry,
            b.width * 0.36,
            b.width * (1.05 + (1 - alpha) * 0.85),
            beamAngle
          );
          glowCache.drawSpark(
            ctx,
            b.color,
            rx,
            ry,
            13 + b.width * 0.35,
            beamAngle,
            alpha * 0.75 * vfxAlpha
          );
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        if (b.kind === 'chain' && b.jaggedPoints) {
          for (let k = 0; k < b.jaggedPoints.length; k++) {
            ctx.lineTo(b.jaggedPoints[k].x, b.jaggedPoints[k].y);
          }
        }
        ctx.lineTo(b.x2, b.y2);

        // Colored glow stroke
        ctx.globalAlpha = alpha * 0.72 * vfxAlpha;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width * 2.4;
        ctx.stroke();

        // White inner core
        ctx.globalAlpha = alpha * 0.95 * vfxAlpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, b.width * 0.7);
        ctx.stroke();

        // Chain lightning branching sub-forks off intermediate vertices
        if (b.kind === 'chain' && b.jaggedPoints && b.jaggedPoints.length >= 4) {
          const dx = b.x2 - b.x1;
          const dy = b.y2 - b.y1;
          const len = Math.max(1, Math.hypot(dx, dy));
          const ux = dx / len;
          const uy = dy / len;
          const nx = -uy;
          const ny = ux;

          for (let f = 0; f < 3; f++) {
            if (f === 2 && len < 80) break;
            const vIdx = f === 0 ? 1 : f === 1 ? 3 : 2;
            const pt = b.jaggedPoints[vIdx];
            const side = f % 2 === 0 ? 1 : -1;
            const forkLen = 18 + (f % 2) * 10;
            const mx = pt.x + (ux * 0.65 + nx * side * 0.75) * (forkLen * 0.55);
            const my = pt.y + (uy * 0.65 + ny * side * 0.75) * (forkLen * 0.55);
            const fx = mx + (ux * 0.45 + nx * side * 0.9) * (forkLen * 0.55);
            const fy = my + (uy * 0.45 + ny * side * 0.9) * (forkLen * 0.55);

            ctx.beginPath();
            ctx.moveTo(pt.x, pt.y);
            ctx.lineTo(mx, my);
            ctx.lineTo(fx, fy);

            ctx.globalAlpha = alpha * 0.62 * vfxAlpha;
            ctx.strokeStyle = b.color;
            ctx.lineWidth = Math.max(1.4, b.width * 1.1);
            ctx.stroke();

            ctx.globalAlpha = alpha * 0.85 * vfxAlpha;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private renderShockwaves(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    vfxAlpha: number
  ): void {
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < engine.shockwaves.length; i++) {
      const sw = engine.shockwaves[i];
      if (!sw.active) continue;
      const alpha = Math.max(0, sw.life / Math.max(0.01, sw.maxLife));

      if (sw.kind === 'emp' || sw.kind === 'supernova') {
        const isSuper = sw.kind === 'supernova';
        const rot = (1 - alpha) * (isSuper ? 2.4 : 1.6);
        const hue = Math.round((sw.radius * 1.2 + (isSuper ? 180 : 0)) % 360);

        // Rotating Hexagonal Ripple (outer + counter-rotated inner)
        ctx.globalAlpha = alpha * 0.72 * vfxAlpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3.5 + alpha * 4;
        drawPolygonPath(ctx, sw.x, sw.y, sw.radius, 6, rot);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.8 * vfxAlpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.62 * vfxAlpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 2.2;
        drawPolygonPath(ctx, sw.x, sw.y, sw.radius * 0.74, 6, -rot * 1.35);
        ctx.stroke();

        // Hue-shifted Prisma Ring
        glowCache.drawRing(ctx, sw.color, sw.x, sw.y, sw.radius, alpha * 0.65 * vfxAlpha);
        ctx.globalAlpha = alpha * 0.78 * vfxAlpha;
        ctx.strokeStyle = `hsl(${hue}, 100%, 64%)`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius * 0.88, 0, Math.PI * 2);
        ctx.stroke();

        // 12 radial impact lines
        ctx.globalAlpha = alpha * 0.75 * vfxAlpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8 * alpha + 0.6;
        ctx.beginPath();
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + rot * 0.25;
          const cosA = Math.cos(a);
          const sinA = Math.sin(a);
          ctx.moveTo(sw.x + cosA * sw.radius * 0.58, sw.y + sinA * sw.radius * 0.58);
          ctx.lineTo(sw.x + cosA * sw.radius * 1.06, sw.y + sinA * sw.radius * 1.06);
        }
        ctx.stroke();
      } else if (sw.kind === 'implosion') {
        // Double expanding ring + 10 radial god-ray spikes
        glowCache.drawRing(ctx, sw.color, sw.x, sw.y, sw.radius, alpha * 0.85 * vfxAlpha);
        glowCache.drawRing(ctx, '#ffffff', sw.x, sw.y, sw.radius * 0.72, alpha * 0.7 * vfxAlpha);

        const rot = (1 - alpha) * 0.45;
        ctx.globalAlpha = alpha * 0.85 * vfxAlpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 2.8 * alpha + 0.8;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + rot;
          const cosA = Math.cos(a);
          const sinA = Math.sin(a);
          ctx.moveTo(sw.x + cosA * sw.radius * 0.2, sw.y + sinA * sw.radius * 0.2);
          ctx.lineTo(sw.x + cosA * sw.radius * 1.18, sw.y + sinA * sw.radius * 1.18);
        }
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.9 * vfxAlpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        glowCache.drawRing(ctx, sw.color, sw.x, sw.y, sw.radius, alpha * 0.55 * vfxAlpha);

        ctx.globalAlpha = alpha * 0.65 * vfxAlpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 4 + alpha * 5;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.85 * vfxAlpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private renderParticles(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    settings: Settings,
    vfxAlpha: number
  ): void {
    const allowSpriteGlow = settings.glowQuality === 'high';
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < engine.particles.length; i++) {
      const p = engine.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / Math.max(0.01, p.maxLife));

      if (p.kind === 'line') {
        if (allowSpriteGlow && p.size >= 2.8) {
          glowCache.drawSpark(
            ctx,
            p.color,
            p.x,
            p.y,
            p.size * 3.2,
            Math.atan2(p.vy, p.vx),
            alpha * 0.55 * vfxAlpha
          );
        }
        ctx.globalAlpha = alpha * 0.85 * vfxAlpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, p.size * 0.7);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
        ctx.stroke();
      } else {
        if (allowSpriteGlow && p.size >= 3.0) {
          glowCache.drawGlow(ctx, p.color, p.x, p.y, p.size * 2.8, alpha * 0.35 * vfxAlpha);
        }
        ctx.globalAlpha = alpha * 0.9 * vfxAlpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private renderChromaticPass(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    auraRadius: number,
    shakeIntensity: number
  ): void {
    const scale = Math.max(0.15, Math.min(1, shakeIntensity));
    const shift = engine.chromaticAmount * 7.5 * scale;
    const alpha = Math.min(0.45, engine.chromaticAmount * 0.38 * scale);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;

    for (let c = 0; c < 2; c++) {
      const sign = c === 0 ? -1 : 1;
      const dx = sign * shift;
      const dy = sign * shift * 0.3;
      ctx.strokeStyle = c === 0 ? '#00f0ff' : '#ff2a6d';

      // Cursor ring ghost
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(engine.cursorX + dx, engine.cursorY + dy, auraRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Active shockwave ghosts
      for (let i = 0; i < engine.shockwaves.length; i++) {
        const sw = engine.shockwaves[i];
        if (!sw.active) continue;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sw.x + dx, sw.y + dy, sw.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Boss silhouette ghost
      if (engine.boss.active) {
        drawBossSilhouette(
          ctx,
          engine.boss.id,
          engine.boss.x + dx,
          engine.boss.y + dy,
          engine.boss.radius,
          engine.boss.rotation
        );
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    // Subtle edge scanline aberration bars
    ctx.fillStyle = `rgba(0, 240, 255, ${alpha * 0.35})`;
    ctx.fillRect(0, 0, shift * 0.6, ARENA_HEIGHT);
    ctx.fillStyle = `rgba(255, 42, 109, ${alpha * 0.35})`;
    ctx.fillRect(ARENA_WIDTH - shift * 0.6, 0, shift * 0.6, ARENA_HEIGHT);

    ctx.restore();
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D, engine: BreachEngine): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < engine.floatingTexts.length; i++) {
      const ft = engine.floatingTexts[i];
      if (!ft.active) continue;
      const alpha = Math.max(0, Math.min(1, (ft.life / Math.max(0.01, ft.maxLife)) * 1.35));
      const fontSize = Math.round(13 * ft.scale);
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${fontSize}px "Oxanium", "JetBrains Mono", sans-serif`;
      ctx.fillStyle = 'rgba(4, 6, 13, 0.78)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    ctx.restore();
  }

  private renderArenaBorder(
    ctx: CanvasRenderingContext2D,
    engine: BreachEngine,
    timeSec: number
  ): void {
    const hue = (timeSec * 90) % 360;
    const isPrism = engine.feverTier > 0 || engine.getComputedStats().prismVfxLevel >= 4;
    const borderColor = engine.cursorInHazard
      ? 'rgba(255, 30, 80, 0.9)'
      : isPrism
        ? `hsla(${hue}, 100%, 62%, 0.75)`
        : engine.overdriveTimer > 0
          ? 'rgba(255, 42, 109, 0.7)'
          : 'rgba(0, 240, 255, 0.38)';
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = isPrism ? 3 : 2;
    ctx.strokeRect(1, 1, ARENA_WIDTH - 2, ARENA_HEIGHT - 2);

    // Corner brackets
    const bLen = 22;
    ctx.strokeStyle = isPrism
      ? `hsl(${hue}, 100%, 65%)`
      : engine.overdriveTimer > 0
        ? '#ff2a6d'
        : '#00f0ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(2, bLen);
    ctx.lineTo(2, 2);
    ctx.lineTo(bLen, 2);
    // Top-right
    ctx.moveTo(ARENA_WIDTH - bLen, 2);
    ctx.lineTo(ARENA_WIDTH - 2, 2);
    ctx.lineTo(ARENA_WIDTH - 2, bLen);
    // Bottom-left
    ctx.moveTo(2, ARENA_HEIGHT - bLen);
    ctx.lineTo(2, ARENA_HEIGHT - 2);
    ctx.lineTo(bLen, ARENA_HEIGHT - 2);
    // Bottom-right
    ctx.moveTo(ARENA_WIDTH - bLen, ARENA_HEIGHT - 2);
    ctx.lineTo(ARENA_WIDTH - 2, ARENA_HEIGHT - 2);
    ctx.lineTo(ARENA_WIDTH - 2, ARENA_HEIGHT - bLen);
    ctx.stroke();
  }
}
