import { FONT_STACKS } from '@/design-system/tokens';
import type { Rect } from '@/types/model';
import type { Prim, Shadow } from './prims';

const n = (v: number) => String(Math.round(v * 1000) / 1000);
/** XML 1.0 has no way to represent control characters, not even escaped. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g;
const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!).replace(CONTROL, '');

class Svg {
  private defs = new Map<string, string>();

  constructor(private images: ReadonlyMap<string, string>) {}

  private def(key: string, build: (id: string) => string): string {
    let id = [...this.defs.keys()].indexOf(key);
    if (id < 0) {
      id = this.defs.size;
      this.defs.set(key, build(`d${id}`));
    }
    return `d${id}`;
  }

  private shadow(s: Shadow, element: (extra: string) => string): string {
    const id = this.def(`blur${s.blur}`, (x) => `<filter id="${x}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${n(s.blur / 2)}"/></filter>`);
    return element(`transform="translate(0 ${n(s.y)})" opacity="${n(s.alpha)}" filter="url(#${id})"`);
  }

  render(prims: Prim[]): string {
    return prims.map((p) => this.one(p)).join('');
  }

  private one(p: Prim): string {
    switch (p.k) {
      case 'rect': {
        if (p.w <= 0 || p.h <= 0) return '';
        const box = (d: number) =>
          `x="${n(p.x - d)}" y="${n(p.y - d)}" width="${n(p.w + d * 2)}" height="${n(p.h + d * 2)}"${p.r ? ` rx="${n(Math.max(0, Math.min(p.r + d, p.w / 2, p.h / 2)))}"` : ''}`;
        const shadows = (p.shadows ?? []).map((s) => this.shadow(s, (extra) => `<rect ${box(s.spread)} fill="${s.color}" ${extra}/>`)).join('');
        const paint = `fill="${p.fill ?? 'none'}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${n(p.sw ?? 1)}"` : ''}${p.alpha !== undefined ? ` opacity="${n(p.alpha)}"` : ''}`;
        return p.fill || p.stroke ? `${shadows}<rect ${box(0)} ${paint}/>` : shadows;
      }
      case 'path': {
        const line = p.stroke
          ? ` stroke-width="${n(p.sw ?? 1)}" stroke-linejoin="round" stroke-linecap="${p.cap ?? 'butt'}"${p.dash?.length ? ` stroke-dasharray="${p.dash.map(n).join(' ')}"` : ''}`
          : '';
        const shadows = (p.shadows ?? [])
          .map((s) => this.shadow(s, (extra) => `<path d="${p.d}" fill="${p.fill ? s.color : 'none'}"${p.stroke ? ` stroke="${s.color}"${line}` : ''} ${extra}/>`))
          .join('');
        return `${shadows}<path d="${p.d}" fill="${p.fill ?? 'none'}"${p.stroke ? ` stroke="${p.stroke}"${line}` : ''}${p.alpha !== undefined && p.alpha < 1 ? ` opacity="${n(p.alpha)}"` : ''}/>`;
      }
      case 'text':
        return `<text x="${n(p.x)}" y="${n(p.y)}" font-family="${escape(FONT_STACKS[p.font.family])}" font-size="${n(p.font.size)}" font-weight="${p.font.weight}"${p.font.italic ? ' font-style="italic"' : ''} fill="${p.fill}"${p.alpha !== undefined && p.alpha < 1 ? ` opacity="${n(p.alpha)}"` : ''}${p.text.length > 1 ? ` textLength="${n(p.w)}" lengthAdjust="spacingAndGlyphs"` : ''} xml:space="preserve">${escape(p.text)}</text>`;
      case 'image': {
        const href = this.images.get(p.source);
        return href ? `<image href="${escape(href)}" x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" preserveAspectRatio="none"/>` : '';
      }
      case 'grid': {
        const id = this.def(`grid${p.type}${p.size}`, (x) => {
          const s = n(p.size);
          const mark =
            p.type === 'dots'
              ? [0, p.size].flatMap((cy) => [0, p.size].map((cx) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="1.2" fill="${p.color}"/>`)).join('')
              : `<path d="M0 .5H${s}${p.type === 'grid' ? `M.5 0V${s}` : ''}" stroke="${p.color}" stroke-opacity=".6"/>`;
          return `<pattern id="${x}" width="${s}" height="${s}" patternUnits="userSpaceOnUse">${mark}</pattern>`;
        });
        const a = p.area;
        return `<rect x="${n(a.x)}" y="${n(a.y)}" width="${n(a.w)}" height="${n(a.h)}" fill="url(#${id})"/>`;
      }
      case 'group': {
        const transform = [
          p.move ? `translate(${n(p.move[0])} ${n(p.move[1])})` : '',
          p.rotate ? `rotate(${p.rotate.map(n).join(' ')})` : '',
          p.scale ? `scale(${p.scale.map(n).join(' ')})` : '',
        ].filter(Boolean);
        const c = p.clip;
        const clip = c
          ? this.def(`clip${JSON.stringify(c)}`, (id) => `<clipPath id="${id}"><rect x="${n(c.x)}" y="${n(c.y)}" width="${n(Math.max(0, c.w))}" height="${n(Math.max(0, c.h))}"${c.r ? ` rx="${n(Math.min(c.r, c.w / 2, c.h / 2))}"` : ''}/></clipPath>`)
          : null;
        const inner = this.render(p.children);
        if (!inner) return '';
        const attrs = `${transform.length ? ` transform="${transform.join('')}"` : ''}${clip ? ` clip-path="url(#${clip})"` : ''}${p.alpha !== undefined && p.alpha < 1 ? ` opacity="${n(p.alpha)}"` : ''}`;
        return attrs ? `<g${attrs}>${inner}</g>` : inner;
      }
    }
  }

  definitions(): string {
    return [...this.defs.values()].join('');
  }
}

export interface SvgOptions {
  area: Rect;
  scale: number;
  background: string | null;
  fontCss: string;
  title: string;
  images: ReadonlyMap<string, string>;
}

export function toSvg(prims: Prim[], o: SvgOptions): string {
  const svg = new Svg(o.images);
  const body = svg.render(prims);
  const { x, y, w, h } = o.area;
  const background = o.background ? `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${o.background}"/>` : '';
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n(w * o.scale)}" height="${n(h * o.scale)}" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}">` +
    `<title>${escape(o.title)}</title><style>${o.fontCss}text{font-variant-ligatures:none;white-space:pre}</style>` +
    `<defs>${svg.definitions()}</defs>${background}${body}</svg>`
  );
}
