import { describe, expect, it } from 'vitest';
import { normalizeName, rankByExactTitle } from './leader-match';

const page = (pageId: number, title: string) => ({ pageId, title });

describe('normalizeName', () => {
  it('ignores case, accents, punctuation and spacing', () => {
    expect(normalizeName("  Zoë   O'Neil ")).toBe('zoe o neil');
    expect(normalizeName('JOÃO  Silva')).toBe('joao silva');
    expect(normalizeName('Марта Коваленко')).toBe('марта коваленко');
  });
});

describe('rankByExactTitle', () => {
  it('picks the one page whose title is the query', () => {
    const result = rankByExactTitle('tim cook', [page(1, 'Tim Cook (historian)'), page(2, 'Tim Cook'), page(3, 'Steve Jobs')]);
    expect(result.exactPageId).toBe(2);
    expect(result.candidates.map((c) => c.pageId)).toEqual([2, 1, 3]);
  });

  it('matches across accents and case', () => {
    expect(rankByExactTitle('joao silva', [page(1, 'João Silva')]).exactPageId).toBe(1);
    expect(rankByExactTitle('МАРТА КОВАЛЕНКО', [page(7, 'Марта Коваленко')]).exactPageId).toBe(7);
  });

  it('leaves the choice to the user when no title is exact', () => {
    const result = rankByExactTitle('cook', [page(1, 'Tim Cook'), page(2, 'James Cook')]);
    expect(result.exactPageId).toBeNull();
    expect(result.candidates.map((c) => c.pageId)).toEqual([1, 2]);
  });

  it('leaves the choice to the user when several titles are exact', () => {
    const result = rankByExactTitle('Zoe Kay', [page(1, 'Zoë Kay'), page(2, 'Zoe Kay'), page(3, 'Zoe Kaye')]);
    expect(result.exactPageId).toBeNull();
    expect(result.candidates.map((c) => c.pageId)).toEqual([1, 2, 3]);
  });

  it('does not count a title that only contains the query, or a single lone hit that is not exact', () => {
    expect(rankByExactTitle('Marta', [page(1, 'Marta Kovalenko')]).exactPageId).toBeNull();
  });

  it('never matches an empty query', () => {
    expect(rankByExactTitle('  ', [page(1, '')]).exactPageId).toBeNull();
  });
});
