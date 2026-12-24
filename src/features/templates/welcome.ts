import { createElement } from '@/features/elements/defaults';
import { t } from '@/lib/i18n';
import { IS_APPLE } from '@/lib/platform';
import { putAsset } from '@/storage/assets';
import type { BoardElement } from '@/types/model';
import { Composer } from './composer';
import { settleHeights } from './library';

/** A small landscape painted on the spot, so the first board has a real image without shipping one. */
async function paintLandscape(): Promise<Blob> {
  const w = 960;
  const h = 600;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.75);
  sky.addColorStop(0, '#F3C9A5');
  sky.addColorStop(1, '#FBE9D3');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#F7F0DC';
  ctx.beginPath();
  ctx.arc(w * 0.68, h * 0.36, 62, 0, Math.PI * 2);
  ctx.fill();
  const ridge = (base: number, height: number, color: string, seed: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) {
      const n = Math.sin(x * 0.0052 + seed) * 0.55 + Math.sin(x * 0.0127 + seed * 2.3) * 0.3 + Math.sin(x * 0.031 + seed * 4.1) * 0.09;
      ctx.lineTo(x, base - n * height);
    }
    ctx.lineTo(w, h);
    ctx.fill();
  };
  ridge(h * 0.6, 90, '#C98F78', 1.2);
  ridge(h * 0.7, 74, '#8D6E72', 3.4);
  ridge(h * 0.8, 60, '#565A6B', 5.1);
  ridge(h * 0.92, 46, '#2F3A48', 0.4);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no-image'))), 'image/png'));
}

/** Content of the first board: a tour in which every element is a real, editable one. */
export async function welcomeBoard(): Promise<BoardElement[]> {
  const c = new Composer();
  const mod = IS_APPLE ? '⌘' : 'Ctrl';

  c.text(0, 0, 640, t('Make space for your ideas.'), { size: 46, weight: 650, lineHeight: 1.12 });
  c.text(0, 72, 560, t('This is a real board: move things, rewrite them, delete them. Nothing here is precious, and everything can be undone.'), { size: 18, color: 'ink-2', lineHeight: 1.5 });

  const start = c.note(0, 184, 236, t('Double-click any note to write in it. Drag it wherever it makes sense.'), { title: t('Start here'), color: '#FFF1A8', h: 156, rotation: -1.5 });
  const connect = c.box(320, 196, 208, 84, t('Ideas can lead to other ideas'), { fill: 'blue-soft', stroke: 'blue', size: 15, weight: 550 });
  const next = c.note(320, 336, 208, t('Arrows stay attached. Move a note and watch the line follow.'), { color: '#DCEBFF', h: 124, size: 14 });
  c.link(start, connect, { from: 'right', to: 'left' });
  c.link(connect, next, { from: 'bottom', to: 'top' });
  c.ink([[22, 400], [44, 382], [66, 406], [92, 380], [118, 408], [148, 382], [176, 402], [206, 386]], { color: 'accent', size: 5 });
  c.text(0, 426, 270, t('Draw with pen, pencil or highlighter'), { size: 14, color: 'ink-2' });

  c.list(
    620,
    184,
    320,
    t('Try it yourself'),
    [
      t('x Open your first board'),
      t('Press N, then click to add a note'),
      t('Hold Space and drag to move around'),
      t('Pinch, or hold {mod} and scroll, to zoom', { mod }),
      t('Press {mod} + K to find any command', { mod }),
    ],
    { color: 'green' },
  );

  const asset = await putAsset(await paintLandscape(), 'landscape.png');
  c.elements.push(
    createElement('image', '', {
      x: 980,
      y: 0,
      w: 400,
      h: 250,
      z: c.elements.length + 1,
      assetId: asset.id,
      naturalW: 960,
      naturalH: 600,
      alt: t('Layered hills at sunrise'),
      radius: 16,
    }),
  );
  c.text(980, 262, 400, t('Drop in photos, PDFs and any other file. Double-click a picture to crop it.'), { size: 14, color: 'ink-2' });

  c.table(
    980,
    330,
    [196, 204],
    [
      [t('Key'), t('What it does')],
      ['V · H', t('Select, or move the canvas')],
      ['N · T · C', t('Note, text, connector')],
      ['R · O · P', t('Rectangle, circle, pen')],
      [`${mod} + Z`, t('Undo, as far back as you like')],
    ],
  );

  c.box(
    0,
    508,
    528,
    206,
    t('### Text that keeps its shape\nMix **weight**, _emphasis_ and ==highlights== with lists:\n- select words to see the format bar\n- type `#`, `-` or `[]` and a space for headings and lists\n> Good notes are half of good thinking.'),
    { align: 'left', vertical: 'top', weight: 400, size: 15, lineHeight: 1.5, stroke: 'line', strokeWidth: 1, radius: 18 },
  );
  c.code(
    568,
    508,
    372,
    'idea.ts',
    'typescript',
    `type Idea = { text: string; ready?: boolean };

function keep(idea: Idea) {
  // ${t('Saved here, on your device')}
  return { ...idea, ready: true };
}`,
  );
  c.box(980, 544, 400, 170, t('### Yours, and only yours\nNo account, no cloud, no tracking. Boards live in this browser. Export a backup now and then to keep a copy somewhere else.'), {
    fill: 'green-soft',
    stroke: null,
    align: 'left',
    vertical: 'middle',
    weight: 400,
    size: 15,
    lineHeight: 1.5,
    radius: 18,
  });
  return settleHeights(c.elements);
}
