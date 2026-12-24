import { newBoard, reportError } from '@/features/boards/boardActions';
import { t } from '@/lib/i18n';
import type { Board, Template } from '@/types/model';
import { settleHeights } from './library';

/** Creates a board from a template and opens it. The template itself is never modified. */
export async function startFromTemplate(template: Template): Promise<Board | null> {
  try {
    const blank = template.elements.length === 0;
    return await newBoard({
      ...(blank ? {} : { name: template.name, elements: await settleHeights(template.elements) }),
      canvas: template.canvas,
      color: template.color,
    });
  } catch (error) {
    reportError(error, t('The board could not be created.'));
    return null;
  }
}
