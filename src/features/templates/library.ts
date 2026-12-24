import { naturalHeight } from '@/features/import-export/scene/elements';
import { prepareText } from '@/features/import-export/scene/scene';
import { t } from '@/lib/i18n';
import { DEFAULT_CANVAS } from '@/storage/schema/validate';
import type { BoardColor, BoardElement, GridType, Template, TemplateCategory } from '@/types/model';
import { Composer } from './composer';
import { kanban, projectRoadmap, timeline, weeklyPlanner } from './library/planning';
import { softwareArchitecture } from './library/software';
import { examPreparation, studyNotes } from './library/study';
import { brainstorming, mindMap, moodboard, swot } from './library/thinking';

interface Entry {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  color: BoardColor;
  grid?: GridType;
  build: (c: Composer) => void;
}

/** Names and descriptions are i18n keys. */
const ENTRIES: Entry[] = [
  { id: 'blank', name: 'Blank Canvas', description: 'Nothing but space.', category: 'Personal', color: 'gray', build: () => undefined },
  { id: 'mind-map', name: 'Mind Map', description: 'One idea in the middle, everything it touches around it.', category: 'Brainstorming', color: 'orange', build: mindMap },
  { id: 'study-notes', name: 'Study Notes', description: 'Cues, notes, a diagram and a summary on one page.', category: 'Education', color: 'green', build: studyNotes },
  { id: 'weekly-planner', name: 'Weekly Planner', description: 'Five days, three priorities and the habits you want to keep.', category: 'Productivity', color: 'blue', build: weeklyPlanner },
  { id: 'project-roadmap', name: 'Project Roadmap', description: 'Six months of work in lanes, with milestones and risks.', category: 'Business', color: 'teal', build: projectRoadmap },
  { id: 'kanban', name: 'Kanban Board', description: 'Cards that move from to do to done.', category: 'Software Development', color: 'blue', build: kanban },
  { id: 'brainstorming', name: 'Brainstorming', description: 'A good question, three clusters and a vote.', category: 'Brainstorming', color: 'yellow', build: brainstorming },
  { id: 'swot', name: 'SWOT Analysis', description: 'Strengths, weaknesses, opportunities, threats, and what to do about them.', category: 'Business', color: 'green', build: swot },
  { id: 'timeline', name: 'Timeline', description: 'Events in order, with room to explain each one.', category: 'Education', color: 'orange', build: timeline },
  { id: 'software-architecture', name: 'Software Architecture', description: 'Clients, services and data, plus the decisions behind them.', category: 'Software Development', color: 'gray', build: softwareArchitecture },
  { id: 'moodboard', name: 'Moodboard', description: 'Colour, type and texture for a visual direction.', category: 'Personal', color: 'pink', grid: 'blank', build: moodboard },
  { id: 'exam-preparation', name: 'Exam Preparation', description: 'Topics by confidence and a five-day plan.', category: 'Education', color: 'red', build: examPreparation },
];

let library: Template[] | null = null;
let builtFor = '';

/** Built once per language. Boards are plain element lists, the same data a user would create by hand. */
export function builtInTemplates(): Template[] {
  const language = document.documentElement.lang;
  if (library && builtFor === language) return library;
  builtFor = language;
  library = ENTRIES.map(({ id, name, description, category, color, grid, build }) => {
    const composer = new Composer();
    build(composer);
    return {
      id: `builtin-${id}`,
      name: t(name),
      description: t(description),
      category,
      color,
      canvas: { ...DEFAULT_CANVAS, ...(grid ? { grid } : {}) },
      elements: composer.elements,
      builtIn: true,
      createdAt: 0,
    };
  });
  return library;
}

const TEXTUAL = new Set<BoardElement['type']>(['sticky', 'text', 'checklist', 'table', 'code']);

/** Real heights for elements that hug their text. Needs the fonts, hence async. */
export async function settleHeights(elements: BoardElement[]): Promise<BoardElement[]> {
  await prepareText(elements);
  return elements.map((el) => (TEXTUAL.has(el.type) ? { ...el, h: Math.ceil(naturalHeight(el)) } : el));
}
