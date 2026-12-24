export interface FuzzyMatch {
  score: number;
  /** Indices of matched characters, for highlighting. */
  positions: number[];
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const isBoundary = (text: string, i: number) => i === 0 || /[\s\-_/.:,(]/.test(text[i - 1]!);

/**
 * Subsequence match that favours whole substrings, word starts and short targets.
 * Returns null when some characters of the query are missing.
 */
export function fuzzyMatch(query: string, target: string): FuzzyMatch | null {
  const q = fold(query.trim());
  const text = fold(target);
  if (!q) return { score: 0, positions: [] };

  const direct = text.indexOf(q);
  if (direct >= 0) {
    // Prefer the occurrence at a word start, if there is one.
    let at = direct;
    for (let i = direct; i >= 0; i = text.indexOf(q, i + 1)) {
      if (isBoundary(text, i)) {
        at = i;
        break;
      }
    }
    const score = 100 + (isBoundary(text, at) ? 40 : 0) + (at === 0 ? 20 : 0) - Math.min(30, text.length - q.length) * 0.5;
    return { score, positions: Array.from({ length: q.length }, (_, i) => at + i) };
  }

  const positions: number[] = [];
  let score = 0;
  let from = 0;
  for (const ch of q) {
    if (ch === ' ') continue;
    let i = text.indexOf(ch, from);
    if (i < 0) return null;
    // Jump to a word start when the same letter opens a later word.
    for (let j = i; j >= 0; j = text.indexOf(ch, j + 1)) {
      if (isBoundary(text, j)) {
        if (j - i < 18) i = j;
        break;
      }
    }
    const previous = positions.at(-1);
    if (isBoundary(text, i)) score += 10;
    else if (previous === i - 1) score += 6;
    else score -= Math.min(6, i - (previous ?? 0));
    positions.push(i);
    from = i + 1;
  }
  return score > 0 ? { score: score - text.length * 0.1, positions } : null;
}

export function fuzzyFilter<T>(items: T[], query: string, text: (item: T) => string): (T & { positions: number[] })[] {
  return items
    .flatMap((item) => {
      const match = fuzzyMatch(query, text(item));
      return match ? [{ item, match }] : [];
    })
    .sort((a, b) => b.match.score - a.match.score)
    .map(({ item, match }) => ({ ...item, positions: match.positions }));
}

/** Short excerpt around the first occurrence of `query`. */
export function excerpt(text: string, query: string, radius = 36): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const at = fold(clean).indexOf(fold(query.trim()));
  if (at < 0 || clean.length <= radius * 2) return clean.slice(0, radius * 2);
  const start = Math.max(0, at - radius);
  return `${start ? '…' : ''}${clean.slice(start, at + query.length + radius)}${at + query.length + radius < clean.length ? '…' : ''}`;
}
