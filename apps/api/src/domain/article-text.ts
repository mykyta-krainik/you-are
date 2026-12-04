import type { Lang } from '@you-are/shared';

/** Below this, a non-English article is replaced by its English counterpart (SPEC section 9). */
export const SHORT_ARTICLE_CHARS = 3000;

/** Characters of article text sent to the model, by article language. Cyrillic costs more tokens. */
export const ARTICLE_CHAR_LIMIT: Record<Lang, number> = { en: 30000, pt: 30000, uk: 20000 };

const MIN_EVIDENCE_CHARS = 15;

const CAREER_HEADING =
  /career|business|compan|founding|venture|professional|leadership|executive|кар.?єр|бізнес|діяльн|підприєм|компані|carreira|negócio|empresa|trajetória|atividade/iu;

const REFERENCE_HEADINGS = new Set(
  [
    'references',
    'notes',
    'external links',
    'see also',
    'further reading',
    'bibliography',
    'sources',
    'примітки',
    'посилання',
    'джерела',
    'література',
    'див. також',
    'referências',
    'ligações externas',
    'ver também',
    'bibliografia',
    'notas',
  ].map((heading) => heading.normalize('NFC')),
);

type Section = { heading: string | null; text: string };

const TOP_LEVEL_HEADING = /^==\s*([^=].*?)\s*==\s*$/;

function splitSections(extract: string): Section[] {
  const sections: Section[] = [{ heading: null, text: '' }];
  for (const line of extract.split('\n')) {
    const match = TOP_LEVEL_HEADING.exec(line);
    if (match?.[1]) {
      sections.push({ heading: match[1], text: `${line}\n` });
    } else {
      const current = sections[sections.length - 1]!;
      current.text += `${line}\n`;
    }
  }
  return sections.filter((section) => section.text.trim() !== '');
}

const headingKey = (heading: string) => heading.normalize('NFC').toLowerCase().trim();

const isCareer = (heading: string) => CAREER_HEADING.test(headingKey(heading));

/** Cuts `text` to at most `limit` chars, at the last paragraph or line break when there is one. */
function cutAtParagraph(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const head = text.slice(0, limit);
  for (const separator of ['\n\n', '\n']) {
    const at = head.lastIndexOf(separator);
    if (at > limit / 2) return head.slice(0, at);
  }
  return head;
}

/** Article text for the model: lead, then career sections, then the rest, without reference lists. */
export function selectArticleText(extract: string, wikiLang: Lang): string {
  const sections = splitSections(extract).filter(
    (section) => section.heading === null || !REFERENCE_HEADINGS.has(headingKey(section.heading)),
  );
  const rank = (section: Section) => (section.heading === null ? 0 : isCareer(section.heading) ? 1 : 2);
  const ordered = sections
    .map((section, index) => ({ section, index }))
    .sort((a, b) => rank(a.section) - rank(b.section) || a.index - b.index)
    .map(({ section }) => section.text.trim());
  return cutAtParagraph(ordered.join('\n\n'), ARTICLE_CHAR_LIMIT[wikiLang]).trim();
}

function normalizeWhitespace(text: string): string {
  return text.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

/** True when the evidence passage appears in the article, ignoring differences in whitespace. */
export function containsEvidence(extract: string, evidence: string): boolean {
  const needle = normalizeWhitespace(evidence);
  return needle.length >= MIN_EVIDENCE_CHARS && normalizeWhitespace(extract).includes(needle);
}

const ANY_HEADING = /^=+.*=+$/;

/** Plain-text extracts put one paragraph per line; headings are dropped. */
function paragraphsOf(extract: string): string[] {
  return extract
    .split('\n')
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== '' && !ANY_HEADING.test(paragraph));
}

/**
 * Facts for one story turn: the lead paragraph and the paragraphs around the evidence,
 * at most `maxChars`. Without a match, the start of the article.
 */
export function relevantFacts(extract: string, evidence: string, maxChars = 4000): string {
  const paragraphs = paragraphsOf(extract);
  const needle = normalizeWhitespace(evidence);
  const hit = needle ? paragraphs.findIndex((p) => normalizeWhitespace(p).includes(needle)) : -1;
  if (hit === -1) return cutAtParagraph(paragraphs.join('\n\n'), maxChars);

  let used = paragraphs[hit]!.length;
  const take = (index: number) => {
    const cost = paragraphs[index]!.length + 2;
    if (used + cost > maxChars) return false;
    used += cost;
    return true;
  };
  const lead = hit > 0 && take(0) ? [paragraphs[0]!] : [];
  const floor = lead.length;
  let start = hit;
  let end = hit;
  let back = true;
  let forward = true;
  while (back || forward) {
    back = back && start - 1 >= floor && take(start - 1);
    if (back) start -= 1;
    forward = forward && end + 1 < paragraphs.length && take(end + 1);
    if (forward) end += 1;
  }
  return cutAtParagraph([...lead, ...paragraphs.slice(start, end + 1)].join('\n\n'), maxChars);
}
