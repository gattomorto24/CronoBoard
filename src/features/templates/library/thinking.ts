import { t } from '@/lib/i18n';
import type { ColorValue } from '@/types/model';
import type { Composer } from '../composer';

export function mindMap(c: Composer): void {
  const root = c.box(-130, -48, 260, 96, t('Starting a small business'), { fill: 'ink', stroke: null, color: 'canvas', size: 19, weight: 600, radius: 24 });
  const branches: [side: 1 | -1, y: number, title: string, color: ColorValue, leaves: string[]][] = [
    [1, -150, t('Product'), 'blue', [t('What problem does it solve?'), t('First version in a month'), t('What we leave out')]],
    [1, 150, t('Customers'), 'green', [t('Who needs this today?'), t('Ten conversations'), t('Where they already look')]],
    [-1, -150, t('Money'), 'orange', [t('Costs before the first sale'), t('Price and margin'), t('Runway: six months')]],
    [-1, 150, t('Story'), 'pink', [t('One sentence'), t('Name and look'), t('Launch post')]],
  ];
  for (const [side, y, title, color, leaves] of branches) {
    const right = side === 1;
    const branch = c.box(right ? 250 : -418, y - 30, 168, 60, title, { fill: `${color}-soft`, stroke: color, size: 17, weight: 600, radius: 18 });
    c.link(root, branch, { from: right ? 'right' : 'left', to: right ? 'left' : 'right', stroke: color, width: 3, end: 'none' });
    leaves.forEach((leaf, i) => {
      const node = c.box(right ? 500 : -740, y - 80 + i * 58, 240, 44, leaf, { fill: 'surface', stroke: 'line', size: 14, weight: 450, radius: 13 });
      c.link(branch, node, { from: right ? 'right' : 'left', to: right ? 'left' : 'right', stroke: color, width: 1.75, end: 'none' });
    });
  }
}

export function brainstorming(c: Composer): void {
  c.text(0, 0, 900, t('How might we make waiting feel shorter?'), { size: 32, weight: 650, lineHeight: 1.25 });
  c.text(0, 52, 900, t('Ten minutes, one idea per note. Quantity first, judgement later.'), { size: 16, color: 'ink-2' });

  const cluster = (x: number, title: string, color: ColorValue, notes: [dx: number, dy: number, text: string, fill: string, rotation: number][]) => {
    const area = c.box(x, 116, 372, 372, '', { fill: null, stroke: 'line', strokeStyle: 'dashed', strokeWidth: 1.5, radius: 22 });
    c.text(x + 22, 134, 320, title, { size: 16, weight: 600, color });
    for (const [dx, dy, text, fill, rotation] of notes) c.note(x + dx, 116 + dy, 156, text, { color: fill, h: 128, rotation, size: 14 });
    return area;
  };
  const quick = cluster(0, t('Quick wins'), 'green', [
    [22, 60, t('Show how many people are ahead'), '#FFF1A8', -1.5],
    [194, 66, t('Say it before they ask: “about 5 minutes”'), '#DDF4E3', 1],
    [22, 206, t('Chairs near the window'), '#DDF4E3', 1],
    [194, 214, t('A text message when it is your turn'), '#FFF1A8', -1],
  ]);
  cluster(396, t('Bigger bets'), 'blue', [
    [22, 60, t('Book a slot from home'), '#DCEBFF', 1],
    [194, 60, t('Start the paperwork while waiting'), '#DCEBFF', -1.5],
    [108, 210, t('A second desk at peak hours'), '#FFF1A8', 1.5],
  ]);
  const wild = cluster(792, t('Wild cards'), 'pink', [
    [22, 60, t('Free coffee after ten minutes'), '#FADDE5', -1],
    [194, 66, t('A puzzle everyone solves together'), '#E8E1FA', 1.5],
    [22, 212, t('No queue at all: we come to you'), '#E8E1FA', 1],
  ]);
  const vote = (x: number, y: number, n: number) => {
    for (let i = 0; i < n; i++) c.box(x + i * 15, y, 12, 12, '', { shape: 'circle', fill: 'red', stroke: null });
  };
  vote(38, 284, 4);
  vote(434, 284, 3);
  vote(830, 430, 2);

  const shortlist = c.list(396, 552, 372, t('Shortlist'), [t('Show how many people are ahead'), t('Book a slot from home'), t('No queue at all: we come to you')], { color: 'green' });
  c.link(quick, shortlist, { from: 'bottom', to: 'left', stroke: 'gray' });
  c.link(wild, shortlist, { from: 'bottom', to: 'right', stroke: 'gray' });
  c.note(0, 676, 270, t('Three red dots per person. Vote on the idea, not on who wrote it.'), { title: t('How to vote'), color: '#ECECF0', h: 126, size: 14 });
}

export function swot(c: Composer): void {
  c.text(60, 0, 820, t('SWOT analysis'), { size: 34, weight: 650, lineHeight: 1.2 });
  c.text(60, 48, 820, t('Neighbourhood bakery, two years in'), { size: 16, color: 'ink-2' });
  c.text(60, 98, 400, t('Helpful'), { size: 13, weight: 600, color: 'ink-2', align: 'center' });
  c.text(480, 98, 400, t('Harmful'), { size: 13, weight: 600, color: 'ink-2', align: 'center' });
  c.box(0, 128, 44, 208, '', { fill: 'surface-2', stroke: null, radius: 12 });
  c.box(0, 356, 44, 208, '', { fill: 'surface-2', stroke: null, radius: 12 });
  const side = (y: number, text: string) => {
    const el = c.text(-82, y + 94, 208, text, { size: 13, weight: 600, color: 'ink-2', align: 'center' });
    el.rotation = 270;
  };
  side(128, t('Internal'));
  side(356, t('External'));
  const quadrant = (x: number, y: number, color: ColorValue, title: string, items: string) =>
    c.box(x, y, 400, 208, `## ${title}\n${items}`, { fill: `${color}-soft`, stroke: null, align: 'left', vertical: 'top', weight: 400, size: 17, lineHeight: 1.5, radius: 20 });
  quadrant(60, 128, 'green', t('Strengths'), t('- Regulars who come every day\n- Recipes nobody else has\n- Open at six, before the bars'));
  quadrant(480, 128, 'red', t('Weaknesses'), t('- One oven, no backup\n- No online orders\n- Two people do everything'));
  quadrant(60, 356, 'blue', t('Opportunities'), t('- Offices opening across the road\n- Farmers’ market on Sundays\n- Catering for schools'));
  quadrant(480, 356, 'orange', t('Threats'), t('- Flour prices up 18%\n- Supermarket with a bakery corner\n- Road works until autumn'));
  c.list(920, 128, 320, t('What we do next'), [t('Try office deliveries for one month'), t('Get a quote for a second oven'), t('Simple order form for weekends')], { color: 'green' });
  c.note(920, 356, 320, t('Use a strength to catch an opportunity. Fix a weakness before a threat finds it.'), { title: t('How to read it'), color: '#FFF1A8', h: 140 });
}

export function moodboard(c: Composer): void {
  // An abstract coastline, made only of shapes: move them, recolour them, replace them with photos.
  c.box(0, 0, 520, 360, '', { shape: 'rounded', fill: '#EFD9C3', stroke: null, radius: 22 });
  c.box(318, 52, 118, 118, '', { shape: 'circle', fill: '#D9734E', stroke: null });
  c.box(0, 214, 520, 110, '', { shape: 'rectangle', fill: '#7E9C97', stroke: null, radius: 0 });
  c.box(0, 276, 520, 84, '', { fill: '#3F5C5E', stroke: null, radius: 22 });
  c.ink([[30, 236], [90, 230], [150, 240], [210, 232], [262, 238]], { color: '#EFD9C3', size: 4 });
  c.ink([[210, 258], [280, 252], [350, 262], [430, 254], [490, 260]], { color: '#EFD9C3', size: 3 });

  const palette: [string, string][] = [
    ['#3F5C5E', t('Deep sea')],
    ['#7E9C97', t('Sage')],
    ['#EFD9C3', t('Sand')],
    ['#D9734E', t('Clay')],
    ['#2B2A28', t('Ink')],
  ];
  palette.forEach(([hex, name], i) => {
    c.box(540 + i * 92, 0, 84, 168, `**${name}**\n${hex}`, { fill: hex, stroke: null, size: 11, weight: 450, align: 'left', vertical: 'bottom', radius: 16 });
  });
  c.box(540, 186, 452, 174, '', { fill: '#F6EFE6', stroke: null, radius: 22 });
  c.text(570, 204, 400, t('Slow mornings,\nsalt air'), { size: 38, font: 'serif', weight: 400, color: '#2B2A28', lineHeight: 1.15 });
  c.text(570, 314, 400, 'Source Serif · Regular', { size: 13, color: '#7A6F63' });

  c.box(1012, 0, 220, 220, '', { fill: '#D9734E', stroke: null, radius: 22 });
  c.box(1052, 40, 140, 140, '', { shape: 'circle', fill: null, stroke: '#F6EFE6', strokeWidth: 3 });
  c.box(1087, 75, 70, 70, '', { shape: 'circle', fill: '#F6EFE6', stroke: null });
  c.box(1012, 240, 220, 120, t('Linen, clay, brushed steel'), { fill: '#2B2A28', stroke: null, color: '#F6EFE6', size: 16, weight: 450, radius: 22 });

  c.note(0, 384, 250, t('Warm but not sweet. Quiet, never empty.'), { title: t('Feeling'), color: '#FFE3CF', h: 140 });
  c.note(270, 384, 250, t('Gloss, neon, stock smiles, anything that shouts.'), { title: t('Avoid'), color: '#ECECF0', h: 140 });
  c.text(556, 390, 420, t('Drop your own photos anywhere on the board, then sample the colours that keep coming back.'), { size: 16, color: 'ink-2', lineHeight: 1.5 });
  c.ink([[1030, 470], [1070, 420], [1105, 468], [1140, 416], [1175, 466], [1212, 424]], { color: '#7E9C97', size: 9 });
}
