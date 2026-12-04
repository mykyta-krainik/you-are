import { and, eq } from 'drizzle-orm';
import type { Lang, TurningPoint } from '@you-are/shared';
import type { Db } from './db';
import { turningPoints, wikiCache } from './schema';

export type CachedArticle = {
  wikiLang: Lang;
  pageId: number;
  title: string;
  url: string;
  extract: string;
  englishTitle: string | null;
  fetchedAt: Date;
};

export type CachedTurningPoints = {
  source: { wikiLang: Lang; pageId: number };
  items: TurningPoint[];
};

type PageKey = { wikiLang: Lang; pageId: number };

export interface WikiRepository {
  findArticle(key: PageKey): Promise<CachedArticle | null>;
  saveArticle(article: CachedArticle): Promise<void>;
  findTurningPoints(key: PageKey & { lang: Lang }): Promise<CachedTurningPoints | null>;
  /** Keeps the first row written for a key and returns the stored one, so ids stay stable. */
  saveTurningPoints(key: PageKey & { lang: Lang }, value: CachedTurningPoints): Promise<CachedTurningPoints>;
}

export function createWikiRepository(db: Db): WikiRepository {
  const findTurningPoints = async ({ wikiLang, pageId, lang }: PageKey & { lang: Lang }) => {
    const [row] = await db
      .select()
      .from(turningPoints)
      .where(
        and(eq(turningPoints.wikiLang, wikiLang), eq(turningPoints.pageId, pageId), eq(turningPoints.lang, lang)),
      );
    return row
      ? { source: { wikiLang: row.sourceWikiLang, pageId: row.sourcePageId }, items: row.items }
      : null;
  };

  return {
    async findArticle({ wikiLang, pageId }) {
      const [row] = await db
        .select()
        .from(wikiCache)
        .where(and(eq(wikiCache.wikiLang, wikiLang), eq(wikiCache.pageId, pageId)));
      return row ?? null;
    },
    async saveArticle(article) {
      const { title, url, extract, englishTitle, fetchedAt } = article;
      await db
        .insert(wikiCache)
        .values(article)
        .onConflictDoUpdate({
          target: [wikiCache.wikiLang, wikiCache.pageId],
          set: { title, url, extract, englishTitle, fetchedAt },
        });
    },
    findTurningPoints,
    async saveTurningPoints(key, value) {
      await db
        .insert(turningPoints)
        .values({
          ...key,
          sourceWikiLang: value.source.wikiLang,
          sourcePageId: value.source.pageId,
          items: value.items,
        })
        .onConflictDoNothing();
      return (await findTurningPoints(key)) ?? value;
    },
  };
}
