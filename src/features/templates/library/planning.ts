import { t } from '@/lib/i18n';
import type { ColorValue } from '@/types/model';
import type { Composer } from '../composer';

export function weeklyPlanner(c: Composer): void {
  c.text(0, 0, 620, t('This week'), { size: 34, weight: 650, lineHeight: 1.2 });
  c.text(0, 48, 620, t('Three things that matter, then everything else.'), { size: 16, color: 'ink-2' });

  const days: [string, ColorValue, string[]][] = [
    [t('Monday'), 'blue', [t('x Plan the week'), t('Gym, 18:00'), t('Reply to Marta')]],
    [t('Tuesday'), 'teal', [t('Project draft'), t('Groceries')]],
    [t('Wednesday'), 'green', [t('Team review, 10:00'), t('Read 20 pages'), t('Call home')]],
    [t('Thursday'), 'orange', [t('Finish the draft'), t('Dentist, 16:30')]],
    [t('Friday'), 'pink', [t('Send the draft'), t('Tidy the desk'), t('Dinner with friends')]],
  ];
  days.forEach(([name, color, tasks], i) => {
    const x = i * 236;
    c.box(x, 112, 216, 44, name, { fill: `${color}-soft`, stroke: null, weight: 600, align: 'left', radius: 12 });
    c.list(x, 168, 216, t('To do'), tasks, { color });
  });

  c.note(0, 420, 334, t('1. Finish the project draft\n2. Three workouts\n3. One evening with no screens'), { title: t('Top three'), color: '#FFF1A8', h: 176, size: 16 });
  c.table(
    354,
    420,
    [166, 48, 48, 48, 48, 48, 48, 48],
    [
      [t('Habits'), t('M'), t('T'), t('W'), t('T '), t('F'), t('S'), t('S ')],
      [t('Water'), '{green-soft}✓', '{green-soft}✓', '', '', '', '', ''],
      [t('Exercise'), '{green-soft}✓', '', '', '', '', '', ''],
      [t('Read'), '', '{green-soft}✓', '', '', '', '', ''],
      [t('Sleep by 23:30'), '{green-soft}✓', '{green-soft}✓', '', '', '', '', ''],
    ],
    { center: true },
  );
  c.note(876, 420, 284, t('Long walk\nPhone the grandparents\nPrepare Monday’s bag'), { title: t('Weekend'), color: '#DCEBFF', h: 190 });
}

export function projectRoadmap(c: Composer): void {
  c.text(0, 0, 700, t('Project roadmap'), { size: 34, weight: 650, lineHeight: 1.2 });
  c.text(0, 48, 700, t('From first sketch to public launch'), { size: 16, color: 'ink-2' });

  const months = [t('January'), t('February'), t('March'), t('April'), t('May'), t('June')];
  const left = 150;
  const col = 176;
  months.forEach((m, i) => c.box(left + i * col, 108, col - 8, 38, m, { fill: 'surface-2', stroke: null, size: 13, weight: 600, radius: 10 }));

  const lanes: [string, ColorValue, [from: number, span: number, text: string][]][] = [
    [t('Research'), 'violet', [[0, 1.4, t('Interviews')], [1.55, 1, t('Synthesis')]]],
    [t('Design'), 'pink', [[0.8, 1.6, t('Wireframes')], [2.5, 1.4, t('Visual design')], [4.4, 0.9, t('Polish')]]],
    [t('Development'), 'blue', [[1.8, 1.9, t('Core features')], [3.8, 1.5, t('Integrations')]]],
    [t('Launch'), 'green', [[3.4, 1, t('Private beta')], [4.9, 1.1, t('Public launch')]]],
  ];
  lanes.forEach(([name, color, bars], row) => {
    const y = 166 + row * 92;
    c.box(0, y, left + months.length * col - 8, 80, '', { fill: 'surface', stroke: 'line', strokeWidth: 1, radius: 14 });
    c.text(18, y + 28, 124, name, { size: 15, weight: 600 });
    for (const [from, span, label] of bars) {
      c.box(left + from * col, y + 17, span * col - 8, 46, label, { fill: `${color}-soft`, stroke: color, size: 14, weight: 550, radius: 11 });
    }
  });

  const bottom = 166 + lanes.length * 92;
  const marks: [number, string][] = [
    [1.45, t('Problem agreed')],
    [3.35, t('Beta ready')],
    [5.6, t('Launch day')],
  ];
  marks.forEach(([at, label]) => {
    const x = left + at * col;
    c.box(x - 11, bottom + 14, 22, 22, '', { shape: 'diamond', fill: 'orange', stroke: null, radius: 3 });
    c.text(x - 80, bottom + 44, 160, label, { size: 13, weight: 500, align: 'center' });
  });
  c.note(0, bottom + 96, 330, t('Scope moves before dates do. If something slips, we cut, we do not push.'), { title: t('Ground rule'), color: '#FFF1A8', h: 128 });
  c.list(354, bottom + 96, 380, t('Risks to watch'), [t('Only one person knows the payment flow'), t('App store review can take a week'), t('x Budget approved until June')], { color: 'orange' });
  c.note(758, bottom + 96, 440, t('Every second Friday. Show what works, name what does not, change the plan if needed.'), { title: t('Check-in'), color: '#DDF4E3', h: 128 });
}

export function kanban(c: Composer): void {
  c.text(0, 0, 600, t('Sprint board'), { size: 34, weight: 650, lineHeight: 1.2 });
  c.text(0, 48, 600, t('Move cards to the right. Finish before you start.'), { size: 16, color: 'ink-2' });
  const columns: [string, ColorValue, [title: string, meta: string, tag: string, tagColor: ColorValue][]][] = [
    [
      t('To do'),
      'gray',
      [
        [t('Empty states'), t('Every list needs one'), t('Design'), 'pink'],
        [t('Import from CSV'), t('Start with contacts'), t('Feature'), 'blue'],
        [t('Rate limits'), t('Agree on numbers first'), t('Backend'), 'violet'],
      ],
    ],
    [
      t('In progress'),
      'blue',
      [
        [t('Search'), t('Ranking still feels off'), t('Feature'), 'blue'],
        [t('Onboarding copy'), t('Three steps, no more'), t('Content'), 'teal'],
      ],
    ],
    [t('In review'), 'orange', [[t('Dark mode'), t('Check contrast on charts'), t('Design'), 'pink']]],
    [
      t('Done'),
      'green',
      [
        [t('Sign-in'), t('Shipped on Tuesday'), t('Feature'), 'blue'],
        [t('Error tracking'), t('Alerts go to the team'), t('Backend'), 'violet'],
      ],
    ],
  ];
  columns.forEach(([name, color, cards], i) => {
    const x = i * 292;
    c.box(x, 104, 272, 472, '', { fill: 'gray-soft', stroke: null, radius: 18 });
    c.box(x + 18, 127, 10, 10, '', { shape: 'circle', fill: color, stroke: null });
    c.text(x + 38, 120, 180, name, { size: 15, weight: 600, lineHeight: 1.6 });
    c.text(x + 208, 120, 46, String(cards.length), { size: 14, color: 'ink-2', align: 'right', lineHeight: 1.7 });
    cards.forEach(([title, meta, tag, tagColor], j) => {
      const y = 162 + j * 134;
      const card = c.box(x + 12, y, 248, 122, '', { fill: 'surface', stroke: 'line', strokeWidth: 1, radius: 13 });
      const label = c.box(x + 26, y + 14, 78, 24, tag, { fill: `${tagColor}-soft`, stroke: null, size: 11, weight: 600, radius: 7 });
      const text = c.text(x + 26, y + 48, 220, `**${title}**\n${meta}`, { size: 14, lineHeight: 1.5 });
      c.group(card, label, text);
    });
  });
  c.note(1186, 104, 230, t('Two cards each, at most. A third one means something is stuck: ask for help.'), { title: t('Limit'), color: '#FFF1A8', h: 150 });
}

export function timeline(c: Composer): void {
  c.text(0, 0, 900, t('The road to space'), { size: 36, weight: 650, font: 'serif', lineHeight: 1.2 });
  c.text(0, 50, 900, t('Twelve years that moved the horizon'), { size: 17, color: 'ink-2' });
  const y = 296;
  c.link({ x: 0, y }, { x: 1290, y }, { kind: 'straight', stroke: 'line', width: 4, end: 'none' });
  const events: [string, string, string, ColorValue][] = [
    ['1957', t('Sputnik 1'), t('The first artificial satellite sends a radio beep from orbit.'), 'orange'],
    ['1961', t('Gagarin in orbit'), t('One lap around the Earth in 108 minutes.'), 'red'],
    ['1963', t('Valentina Tereshkova'), t('First woman in space, alone for almost three days.'), 'pink'],
    ['1965', t('First spacewalk'), t('Alexei Leonov floats outside for twelve minutes.'), 'violet'],
    ['1968', t('Apollo 8'), t('Three people see the far side of the Moon, and the Earth rising.'), 'blue'],
    ['1969', t('The Moon landing'), t('Armstrong and Aldrin walk on the surface on 20 July.'), 'teal'],
  ];
  events.forEach(([year, title, text, color], i) => {
    const x = 20 + i * 212;
    const above = i % 2 === 0;
    const dot = c.box(x + 86, y - 11, 22, 22, '', { shape: 'circle', fill: color, stroke: 'canvas', strokeWidth: 4 });
    const card = c.box(x - 20, above ? y - 176 : y + 58, 234, 118, `### ${title}\n${text}`, {
      fill: 'surface',
      stroke: 'line',
      strokeWidth: 1,
      align: 'left',
      vertical: 'top',
      weight: 400,
      size: 14,
      lineHeight: 1.5,
    });
    c.text(x + 47, above ? y + 18 : y - 48, 100, year, { size: 17, weight: 650, align: 'center' });
    c.link(dot, card, { from: above ? 'top' : 'bottom', to: above ? 'bottom' : 'top', kind: 'straight', stroke: color, width: 1.5, end: 'none' });
  });
  c.note(0, 524, 380, t('What pushed each step: science, rivalry, or both? Add one line of evidence per event.'), { title: t('Question to answer'), color: '#FFF1A8', h: 120 });
}
