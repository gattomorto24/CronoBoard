import { hexToRgb } from '@/design-system/color';
import { cssFont } from './fonts';
import type { GridPrim, Prim, RectPrim, Shadow } from './prims';

export type Drawable = ImageBitmap | HTMLImageElement | HTMLCanvasElement;
type Ctx = CanvasRenderingContext2D;

const rgba = (hex: string, alpha: number) => `rgba(${hexToRgb(hex).join(',')},${alpha})`;

const paths = new Map<string, Path2D>();
function pathOf(d: string): Path2D {
  let p = paths.get(d);
  if (!p) {
    p = new Path2D(d);
    if (paths.size > 4000) paths.clear();
    paths.set(d, p);
  }
  return p;
}

/** Canvas shadows ignore the current transform, so blur and offset are converted to device pixels here. */
function withShadow(ctx: Ctx, shadow: Shadow, draw: () => void): void {
  const m = ctx.getTransform();
  const scale = Math.hypot(m.a, m.b);
  ctx.save();
  ctx.shadowColor = rgba(shadow.color, shadow.alpha);
  ctx.shadowBlur = shadow.blur * scale;
  ctx.shadowOffsetX = m.c * shadow.y;
  ctx.shadowOffsetY = m.d * shadow.y;
  draw();
  ctx.restore();
}

function roundRect(ctx: Ctx, p: { x: number; y: number; w: number; h: number }, r: number): void {
  ctx.beginPath();
  if (r > 0) ctx.roundRect(p.x, p.y, p.w, p.h, Math.min(r, p.w / 2, p.h / 2));
  else ctx.rect(p.x, p.y, p.w, p.h);
}

function drawRect(ctx: Ctx, p: RectPrim): void {
  if (p.w <= 0 || p.h <= 0) return;
  ctx.globalAlpha *= p.alpha ?? 1;
  for (const s of p.shadows ?? []) {
    withShadow(ctx, s, () => {
      ctx.fillStyle = p.fill ?? '#FFFFFF';
      roundRect(ctx, { x: p.x - s.spread, y: p.y - s.spread, w: p.w + s.spread * 2, h: p.h + s.spread * 2 }, (p.r ?? 0) + s.spread);
      ctx.fill();
    });
  }
  roundRect(ctx, p, p.r ?? 0);
  if (p.fill) {
    ctx.fillStyle = p.fill;
    ctx.fill();
  }
  if (p.stroke) {
    ctx.strokeStyle = p.stroke;
    ctx.lineWidth = p.sw ?? 1;
    ctx.stroke();
  }
}

function drawGrid(ctx: Ctx, g: GridPrim): void {
  const { x, y, w, h } = g.area;
  const x0 = Math.ceil(x / g.size) * g.size;
  const y0 = Math.ceil(y / g.size) * g.size;
  ctx.fillStyle = g.color;
  if (g.type === 'dots') {
    ctx.beginPath();
    for (let gy = y0; gy <= y + h; gy += g.size) {
      for (let gx = x0; gx <= x + w; gx += g.size) {
        ctx.moveTo(gx + 1.2, gy);
        ctx.arc(gx, gy, 1.2, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    return;
  }
  ctx.globalAlpha *= 0.6;
  for (let gy = y0; gy <= y + h; gy += g.size) ctx.fillRect(x, gy, w, 1);
  if (g.type === 'grid') for (let gx = x0; gx <= x + w; gx += g.size) ctx.fillRect(gx, y, 1, h);
}

/** Two or more symbols in a row may trigger coding ligatures, which the editor turns off. */
const LIGATURES = /([!-/:-@[-`{-~]{2,})/;

export function drawPrims(ctx: Ctx, prims: Prim[], images: ReadonlyMap<string, Drawable>): void {
  for (const p of prims) {
    ctx.save();
    switch (p.k) {
      case 'rect':
        drawRect(ctx, p);
        break;
      case 'path': {
        const path = pathOf(p.d);
        ctx.globalAlpha *= p.alpha ?? 1;
        ctx.lineJoin = 'round';
        ctx.lineCap = p.cap ?? 'butt';
        ctx.lineWidth = p.sw ?? 1;
        if (p.dash?.length) ctx.setLineDash(p.dash);
        const paint = () => {
          if (p.fill) {
            ctx.fillStyle = p.fill;
            ctx.fill(path);
          }
          if (p.stroke) {
            ctx.strokeStyle = p.stroke;
            ctx.stroke(path);
          }
        };
        for (const s of p.shadows ?? []) withShadow(ctx, s, paint);
        paint();
        break;
      }
      case 'text': {
        ctx.globalAlpha *= p.alpha ?? 1;
        ctx.fillStyle = p.fill;
        ctx.font = cssFont(p.font);
        ctx.textBaseline = 'alphabetic';
        if (p.font.family === 'mono' && LIGATURES.test(p.text)) {
          let x = p.x;
          for (const part of p.text.split(LIGATURES)) {
            for (const chunk of LIGATURES.test(part) ? part : [part]) {
              ctx.fillText(chunk, x, p.y);
              x += ctx.measureText(chunk).width;
            }
          }
        } else ctx.fillText(p.text, p.x, p.y);
        break;
      }
      case 'image': {
        const source = images.get(p.source);
        if (source) {
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(source, p.x, p.y, p.w, p.h);
        }
        break;
      }
      case 'grid':
        drawGrid(ctx, p);
        break;
      case 'group': {
        if (p.move) ctx.translate(...p.move);
        if (p.rotate) {
          const [deg, cx, cy] = p.rotate;
          ctx.translate(cx, cy);
          ctx.rotate((deg * Math.PI) / 180);
          ctx.translate(-cx, -cy);
        }
        if (p.scale) ctx.scale(...p.scale);
        if (p.clip) {
          roundRect(ctx, p.clip, p.clip.r);
          ctx.clip();
        }
        const alpha = p.alpha ?? 1;
        if (alpha >= 0.999) drawPrims(ctx, p.children, images);
        else {
          // Fade the element as a whole, so overlapping parts do not show through each other.
          const layer = document.createElement('canvas');
          layer.width = ctx.canvas.width;
          layer.height = ctx.canvas.height;
          const inner = layer.getContext('2d')!;
          inner.setTransform(ctx.getTransform());
          drawPrims(inner, p.children, images);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha *= alpha;
          ctx.drawImage(layer, 0, 0);
          layer.width = 0;
        }
        break;
      }
    }
    ctx.restore();
  }
}
