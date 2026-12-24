import { t } from '@/lib/i18n';
import type { Composer } from '../composer';

export function studyNotes(c: Composer): void {
  c.text(0, 0, 620, t('Photosynthesis'), { size: 36, weight: 650, lineHeight: 1.2 });
  c.text(0, 52, 620, t('Biology · Chapter 4 · Plant cells'), { size: 16, color: 'ink-2' });

  c.text(0, 108, 220, t('Cues'), { size: 13, weight: 600, color: 'ink-2' });
  c.note(0, 136, 220, t('Where does it happen?'), { color: '#DCEBFF', h: 92, weight: 500 });
  c.note(0, 242, 220, t('What goes in, what comes out?'), { color: '#DCEBFF', h: 92, weight: 500 });
  c.note(0, 348, 220, t('Why are leaves green?'), { color: '#DCEBFF', h: 92, weight: 500 });

  c.text(248, 108, 300, t('Notes'), { size: 13, weight: 600, color: 'ink-2' });
  c.box(
    248,
    136,
    560,
    304,
    t(
      '## Two stages\nPlants turn light into chemical energy inside the ==chloroplasts==.\n- **Light reactions** take place in the thylakoids: water is split, oxygen is released, ATP and NADPH are made.\n- **Calvin cycle** takes place in the stroma: CO₂ becomes sugar using that energy.\n> Light first, sugar later.\nChlorophyll absorbs red and blue light and reflects green.',
    ),
    { align: 'left', vertical: 'top', weight: 400, size: 16, lineHeight: 1.5, stroke: 'line', strokeWidth: 1, radius: 18 },
  );

  const water = c.box(848, 136, 132, 56, t('Water'), { fill: 'blue-soft', stroke: 'blue' });
  const co2 = c.box(848, 212, 132, 56, 'CO₂', { fill: 'gray-soft', stroke: 'gray' });
  const light = c.box(848, 288, 132, 56, t('Sunlight'), { fill: 'yellow-soft', stroke: 'yellow' });
  const leaf = c.box(1040, 188, 144, 104, t('Chloroplast'), { shape: 'ellipse', fill: 'green-soft', stroke: 'green', weight: 600, size: 14 });
  const sugar = c.box(1244, 164, 132, 56, t('Glucose'), { fill: 'orange-soft', stroke: 'orange' });
  const oxygen = c.box(1244, 262, 132, 56, t('Oxygen'), { fill: 'teal-soft', stroke: 'teal' });
  for (const input of [water, co2, light]) c.link(input, leaf, { from: 'right', to: 'left' });
  for (const output of [sugar, oxygen]) c.link(leaf, output, { from: 'right', to: 'left' });
  c.box(848, 364, 528, 76, '6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂', { fill: 'green-soft', stroke: null, size: 22, weight: 600, radius: 18 });

  c.box(0, 464, 808, 96, t('**Summary.** Light energy splits water and charges ATP and NADPH; the Calvin cycle spends that charge to build glucose from CO₂. Oxygen is what is left over.'), {
    fill: 'yellow-soft',
    stroke: null,
    align: 'left',
    weight: 400,
    size: 16,
    lineHeight: 1.5,
    radius: 18,
  });
  c.list(848, 464, 528, t('Before the test'), [t('x Redraw the diagram from memory'), t('Explain the Calvin cycle out loud'), t('Exercises 4.2 and 4.5')], { color: 'green' });
}

export function examPreparation(c: Composer): void {
  c.text(0, 0, 640, t('Maths exam'), { size: 36, weight: 650, lineHeight: 1.2 });
  c.text(0, 52, 640, t('Written test · 2 hours · Room 14'), { size: 16, color: 'ink-2' });
  c.table(
    0,
    104,
    [216, 128, 148, 148],
    [
      [t('Topic'), t('Weight'), t('Confidence'), t('Last review')],
      [t('Functions and graphs'), '25%', `{green-soft}${t('Solid')}`, t('Yesterday')],
      [t('Trigonometry'), '20%', `{yellow-soft}${t('Shaky')}`, t('3 days ago')],
      [t('Logarithms'), '20%', `{red-soft}${t('Weak')}`, t('Last week')],
      [t('Limits'), '20%', `{yellow-soft}${t('Shaky')}`, t('2 days ago')],
      [t('Probability'), '15%', `{green-soft}${t('Solid')}`, t('Yesterday')],
    ],
  );
  c.text(0, 364, 640, t('Plan: weakest topic first'), { size: 18, weight: 600 });
  const steps: [string, string, string][] = [
    [t('Day 5'), t('Logarithms: rules and 15 exercises'), 'red'],
    [t('Day 4'), t('Trigonometry: unit circle, equations'), 'orange'],
    [t('Day 3'), t('Limits: the four classic forms'), 'yellow'],
    [t('Day 2'), t('Full mock test, timed'), 'blue'],
    [t('Day 1'), t('Only the mistakes, then rest'), 'green'],
  ];
  const boxes = steps.map(([day, text, color], i) =>
    c.box(i * 212, 404, 180, 132, `**${day}**\n${text}`, { fill: `${color}-soft`, stroke: null, size: 14, weight: 400, align: 'left', vertical: 'top', lineHeight: 1.5, radius: 16 }),
  );
  boxes.slice(1).forEach((box, i) => c.link(boxes[i]!, box, { from: 'right', to: 'left', kind: 'straight', width: 1.75 }));

  c.note(680, 104, 348, t('log(a·b) = log a + log b\nlog(aⁿ) = n · log a\nsin²x + cos²x = 1'), { title: t('Formulas I keep forgetting'), color: '#E8E1FA', h: 228, size: 18, lineHeight: 1.7 });
  c.list(0, 572, 392, t('In the bag'), [t('x Calculator with new batteries'), t('Two pens, one ruler'), t('ID card'), t('Water')], { color: 'blue' });
  c.note(412, 572, 300, t('Read everything once. Start with what you know. Leave ten minutes to check the signs.'), { title: t('In the room'), color: '#DDF4E3', h: 176 });
  c.note(732, 572, 296, t('I drop the minus sign when I move a term. Write one step per line.'), { title: t('My usual mistake'), color: '#FFF1A8', h: 176 });
}
