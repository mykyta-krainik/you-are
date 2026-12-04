import { describe, expect, it } from 'vitest';
import {
  ARTICLE_CHAR_LIMIT,
  containsEvidence,
  relevantFacts,
  selectArticleText,
} from './article-text';

const article = [
  'Ada Example is an executive.',
  '',
  '== Early life ==',
  'She grew up by the sea.',
  '',
  '== Personal life ==',
  'She likes sailing.',
  '',
  '== Career ==',
  'In 2004 she took over the shipyard.',
  '',
  '=== Expansion ===',
  'In 2011 she opened a second yard.',
  '',
  '== References ==',
  'Some citation.',
  '',
  '== External links ==',
  'Official site.',
].join('\n');

describe('selectArticleText', () => {
  it('keeps the lead first, moves career sections next and drops reference lists', () => {
    const text = selectArticleText(article, 'en');
    const order = ['executive', '== Career ==', 'Expansion', '== Early life ==', '== Personal life =='].map((part) =>
      text.indexOf(part),
    );
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).not.toContain('Some citation');
    expect(text).not.toContain('Official site');
  });

  it('recognises Ukrainian and Portuguese section names', () => {
    const uk = selectArticleText('Вступ.\n\n== Освіта ==\nШкола.\n\n== Кар\'єра ==\nКомпанія.\n\n== Примітки ==\nДжерело.', 'uk');
    expect(uk.indexOf('Компанія')).toBeLessThan(uk.indexOf('Школа'));
    expect(uk).not.toContain('Джерело');

    const pt = selectArticleText('Intro.\n\n== Infância ==\nEscola.\n\n== Carreira ==\nEmpresa.\n\n== Ligações externas ==\nSite.', 'pt');
    expect(pt.indexOf('Empresa')).toBeLessThan(pt.indexOf('Escola'));
    expect(pt).not.toContain('Site.');
  });

  it('cuts long articles to the per-language limit at a paragraph boundary', () => {
    const paragraph = `${'word '.repeat(199)}end.`;
    const long = Array.from({ length: 60 }, () => paragraph).join('\n\n');
    expect(long.length).toBeGreaterThan(ARTICLE_CHAR_LIMIT.en);

    const en = selectArticleText(long, 'en');
    const uk = selectArticleText(long, 'uk');
    expect(en.length).toBeLessThanOrEqual(ARTICLE_CHAR_LIMIT.en);
    expect(uk.length).toBeLessThanOrEqual(ARTICLE_CHAR_LIMIT.uk);
    expect(ARTICLE_CHAR_LIMIT.uk).toBeLessThan(ARTICLE_CHAR_LIMIT.en);
    expect(uk.length).toBeLessThan(en.length);
    expect(en.endsWith('end.')).toBe(true);
  });
});

describe('containsEvidence', () => {
  const extract = 'In 2004 she took over\nthe  shipyard and   renamed it.';

  it('matches across differences in whitespace', () => {
    expect(containsEvidence(extract, '  took over the shipyard and renamed ')).toBe(true);
  });

  it('rejects passages that are not in the article', () => {
    expect(containsEvidence(extract, 'took over the airline and renamed')).toBe(false);
  });

  it('rejects evidence too short to prove anything', () => {
    expect(containsEvidence(extract, 'the shipyard')).toBe(false);
  });

  it('treats composed and decomposed accents as equal', () => {
    expect(containsEvidence('Ele fundou a fábrica em 1999.', 'Ele fundou a fábrica em 1999')).toBe(true);
  });
});

describe('relevantFacts', () => {
  const paragraphs = ['Lead paragraph.', 'Far away.', 'Before the event.', 'In 2011 she opened a yard.', 'After it.'];
  const extract = paragraphs.join('\n\n');

  it('returns the lead and the paragraphs around the evidence', () => {
    const facts = relevantFacts(extract, 'In 2011 she opened a yard.', 70);
    expect(facts.startsWith('Lead paragraph.')).toBe(true);
    expect(facts).toContain('In 2011 she opened a yard.');
    expect(facts).toContain('Before the event.');
    expect(facts.length).toBeLessThanOrEqual(70);
  });

  it('drops paragraphs that do not fit the budget', () => {
    const facts = relevantFacts(extract, 'In 2011 she opened a yard.', 50);
    expect(facts).toContain('In 2011 she opened a yard.');
    expect(facts.length).toBeLessThanOrEqual(50);
    expect(facts).not.toContain('Far away.');
  });

  it('falls back to the start of the article when the evidence is missing', () => {
    expect(relevantFacts(extract, 'not in the article at all', 30)).toBe('Lead paragraph.\n\nFar away.');
  });

  it('treats each line of a plain-text extract as a paragraph and skips headings', () => {
    const lines = ['Lead.', '', '== Career ==', 'Line one.', 'In 2011 she opened a yard.', 'Line three.', 'Line four.'];
    const facts = relevantFacts(lines.join('\n'), 'she opened a yard', 60);
    expect(facts).toBe('Lead.\n\nLine one.\n\nIn 2011 she opened a yard.\n\nLine three.');
  });
});
