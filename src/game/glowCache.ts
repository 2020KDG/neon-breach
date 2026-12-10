import { GlowQuality } from './types';

export type GlowSpriteCanvas = HTMLCanvasElement | OffscreenCanvas;

export const QUALITY_MULTIPLIER: Record<GlowQuality, number> = {
  high: 1.0,
  medium: 0.65,
  low: 0.35,
};

export const MAX_CACHE_ENTRIES = 256;

type SpriteKind = 'glow' | 'starburst' | 'ring' | 'spark';

function getRadiusBucket(radius: number): 32 | 64 | 128 {
  if (radius <= 24) return 32;
  if (radius <= 56) return 64;
  return 128;
}

function createSpriteCanvas(size: number): GlowSpriteCanvas | null {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(size, size);
  }
  return null;
}

function getSpriteCtx(
  canvas: GlowSpriteCanvas
): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null {
  return canvas.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
}

export class GlowCache {
  private quality: GlowQuality;
  private readonly cache = new Map<string, GlowSpriteCanvas>();

  constructor(initialQuality: GlowQuality = 'high') {
    this.quality = initialQuality;
  }

  setQuality(quality: GlowQuality): void {
    this.quality = quality;
  }

  getQuality(): GlowQuality {
    return this.quality;
  }

  private getOrCreateSprite(
    kind: SpriteKind,
    color: string,
    radius: number,
    painter: (
      ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
      size: number,
      color: string
    ) => void
  ): GlowSpriteCanvas {
    const bucket = getRadiusBucket(radius);
    const key = `${kind}:${this.quality}:${color}:${bucket}`;

    const existing = this.cache.get(key);
    if (existing) {
      // Refresh LRU order
      this.cache.delete(key);
      this.cache.set(key, existing);
      return existing;
    }

    const mult = QUALITY_MULTIPLIER[this.quality];
    const size = Math.max(12, Math.round(bucket * mult));
    const canvas = createSpriteCanvas(size);

    if (!canvas) {
      throw new Error('GlowCache requires a browser Canvas or OffscreenCanvas environment');
    }

    const ctx = getSpriteCtx(canvas);
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      painter(ctx, size, color);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }

    this.cache.set(key, canvas);
    return canvas;
  }

  /**
   * Returns a cached radial glow sprite for the given hex/CSS color and target radius bucket.
   * Quality controls sprite resolution multiplier ('high': 1.0, 'medium': 0.65, 'low': 0.35)
   * and cache reuse.
   */
  getGlowSprite(color: string, radius = 32): GlowSpriteCanvas {
    return this.getOrCreateSprite('glow', color, radius, (ctx, size, col) => {
      const half = size * 0.5;
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.65)');
      grad.addColorStop(0.48, 'rgba(255, 255, 255, 0.24)');
      grad.addColorStop(0.76, 'rgba(255, 255, 255, 0.06)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = col;
      ctx.fillRect(0, 0, size, size);

      ctx.globalCompositeOperation = 'lighter';
      const coreGrad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.38);
      coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = coreGrad;
      ctx.fillRect(0, 0, size, size);
    });
  }

  /**
   * Returns a cached 4-point anisotropic diamond-cross starburst sprite with white core.
   */
  getStarburstSprite(color: string, radius = 32): GlowSpriteCanvas {
    return this.getOrCreateSprite('starburst', color, radius, (ctx, size, col) => {
      const half = size * 0.5;
      const armLen = half * 0.96;
      const armWidth = Math.max(1.5, half * 0.14);

      // Soft ambient halo
      const halo = ctx.createRadialGradient(half, half, 0, half, half, half * 0.72);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      halo.addColorStop(0.32, 'rgba(255, 255, 255, 0.35)');
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, size, size);

      // 4-point anisotropic diamond cross
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.beginPath();
      ctx.moveTo(half, half - armLen);
      ctx.lineTo(half + armWidth, half - armWidth);
      ctx.lineTo(half + armLen, half);
      ctx.lineTo(half + armWidth, half + armWidth);
      ctx.lineTo(half, half + armLen);
      ctx.lineTo(half - armWidth, half + armWidth);
      ctx.lineTo(half - armLen, half);
      ctx.lineTo(half - armWidth, half - armWidth);
      ctx.closePath();
      ctx.fill();

      // Tint entire sprite with target color
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = col;
      ctx.fillRect(0, 0, size, size);

      // Additive incandescent white core + inner cross
      ctx.globalCompositeOperation = 'lighter';
      const coreGrad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.34);
      coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      coreGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.32)');
      coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = coreGrad;
      ctx.fillRect(0, 0, size, size);

      const innerArm = armLen * 0.55;
      const innerW = Math.max(1, armWidth * 0.45);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(half, half - innerArm);
      ctx.lineTo(half + innerW, half - innerW);
      ctx.lineTo(half + innerArm, half);
      ctx.lineTo(half + innerW, half + innerW);
      ctx.lineTo(half, half + innerArm);
      ctx.lineTo(half - innerW, half + innerW);
      ctx.lineTo(half - innerArm, half);
      ctx.lineTo(half - innerW, half - innerW);
      ctx.closePath();
      ctx.fill();
    });
  }

  /**
   * Returns a cached soft luminous ring halo sprite for shockwaves, accretion rings, and craters.
   */
  getRingSprite(color: string, radius = 64): GlowSpriteCanvas {
    return this.getOrCreateSprite('ring', color, radius, (ctx, size, col) => {
      const half = size * 0.5;
      const ringGrad = ctx.createRadialGradient(half, half, 0, half, half, half);
      ringGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      ringGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
      ringGrad.addColorStop(0.64, 'rgba(255, 255, 255, 0.28)');
      ringGrad.addColorStop(0.76, 'rgba(255, 255, 255, 1)');
      ringGrad.addColorStop(0.84, 'rgba(255, 255, 255, 0.72)');
      ringGrad.addColorStop(0.94, 'rgba(255, 255, 255, 0.14)');
      ringGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.fillStyle = ringGrad;
      ctx.fillRect(0, 0, size, size);

      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = col;
      ctx.fillRect(0, 0, size, size);

      ctx.globalCompositeOperation = 'lighter';
      const hotGrad = ctx.createRadialGradient(half, half, 0, half, half, half);
      hotGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      hotGrad.addColorStop(0.71, 'rgba(255, 255, 255, 0)');
      hotGrad.addColorStop(0.77, 'rgba(255, 255, 255, 0.55)');
      hotGrad.addColorStop(0.83, 'rgba(255, 255, 255, 0)');
      hotGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = hotGrad;
      ctx.fillRect(0, 0, size, size);
    });
  }

  /**
   * Returns a cached elongated directional streak sprite aligned horizontally along +X.
   */
  getSparkSprite(color: string, radius = 32): GlowSpriteCanvas {
    return this.getOrCreateSprite('spark', color, radius, (ctx, size, col) => {
      const half = size * 0.5;
      const streakLen = half * 0.94;
      const streakHalfH = Math.max(1.4, half * 0.22);

      // Soft tapered streak diamond
      ctx.save();
      ctx.translate(half, half);
      ctx.scale(1, 0.28);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, half * 0.95);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.7)');
      grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.2)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(-half, -half * 4, size, size * 4);
      ctx.restore();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.moveTo(half - streakLen, half);
      ctx.lineTo(half, half - streakHalfH);
      ctx.lineTo(half + streakLen, half);
      ctx.lineTo(half, half + streakHalfH);
      ctx.closePath();
      ctx.fill();

      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = col;
      ctx.fillRect(0, 0, size, size);

      ctx.globalCompositeOperation = 'lighter';
      const innerLen = streakLen * 0.65;
      const innerH = Math.max(1, streakHalfH * 0.45);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.moveTo(half - innerLen, half);
      ctx.lineTo(half, half - innerH);
      ctx.lineTo(half + innerLen, half);
      ctx.lineTo(half, half + innerH);
      ctx.closePath();
      ctx.fill();
    });
  }

  /**
   * Draws a centered additive glow sprite at (x, y) scaled to visualRadius.
   * Callers typically use globalCompositeOperation = 'lighter'.
   */
  drawGlow(
    ctx: CanvasRenderingContext2D,
    color: string,
    x: number,
    y: number,
    visualRadius: number,
    alpha = 1
  ): void {
    if (visualRadius <= 0 || alpha <= 0) return;

    const sprite = this.getGlowSprite(color, visualRadius);
    const prevAlpha = ctx.globalAlpha;
    if (alpha < 1) {
      ctx.globalAlpha = prevAlpha * Math.max(0, alpha);
    }

    const diameter = visualRadius * 2;
    ctx.drawImage(sprite, x - visualRadius, y - visualRadius, diameter, diameter);

    if (alpha < 1) {
      ctx.globalAlpha = prevAlpha;
    }
  }

  /**
   * Draws a centered 4-point starburst sprite at (x, y) scaled to visualRadius.
   */
  drawStarburst(
    ctx: CanvasRenderingContext2D,
    color: string,
    x: number,
    y: number,
    visualRadius: number,
    alpha = 1
  ): void {
    if (visualRadius <= 0 || alpha <= 0) return;

    const sprite = this.getStarburstSprite(color, visualRadius);
    const prevAlpha = ctx.globalAlpha;
    if (alpha < 1) {
      ctx.globalAlpha = prevAlpha * Math.max(0, alpha);
    }

    const diameter = visualRadius * 2;
    ctx.drawImage(sprite, x - visualRadius, y - visualRadius, diameter, diameter);

    if (alpha < 1) {
      ctx.globalAlpha = prevAlpha;
    }
  }

  /**
   * Draws a centered luminous ring sprite at (x, y) scaled to visualRadius.
   */
  drawRing(
    ctx: CanvasRenderingContext2D,
    color: string,
    x: number,
    y: number,
    visualRadius: number,
    alpha = 1
  ): void {
    if (visualRadius <= 0 || alpha <= 0) return;

    const sprite = this.getRingSprite(color, visualRadius);
    const prevAlpha = ctx.globalAlpha;
    if (alpha < 1) {
      ctx.globalAlpha = prevAlpha * Math.max(0, alpha);
    }

    const diameter = visualRadius * 2;
    ctx.drawImage(sprite, x - visualRadius, y - visualRadius, diameter, diameter);

    if (alpha < 1) {
      ctx.globalAlpha = prevAlpha;
    }
  }

  /**
   * Draws a directional elongated spark streak sprite at (x, y) rotated along angleRad.
   */
  drawSpark(
    ctx: CanvasRenderingContext2D,
    color: string,
    x: number,
    y: number,
    visualRadius: number,
    angleRad: number,
    alpha = 1
  ): void {
    if (visualRadius <= 0 || alpha <= 0) return;

    const sprite = this.getSparkSprite(color, visualRadius);
    const prevAlpha = ctx.globalAlpha;
    if (alpha < 1) {
      ctx.globalAlpha = prevAlpha * Math.max(0, alpha);
    }

    const diameter = visualRadius * 2;
    if (typeof ctx.rotate === 'function') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angleRad);
      ctx.drawImage(sprite, -visualRadius, -visualRadius, diameter, diameter);
      ctx.restore();
    } else {
      ctx.drawImage(sprite, x - visualRadius, y - visualRadius, diameter, diameter);
    }

    if (alpha < 1) {
      ctx.globalAlpha = prevAlpha;
    }
  }

  clear(): void {
    this.cache.clear();
  }
}

export const glowCache = new GlowCache();
