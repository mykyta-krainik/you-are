import { z } from 'zod';

/** Wikidata's item for "human": what a page about a person is an instance of. */
const HUMAN = 'Q5';
const TIMEOUT_MS = 5_000;
const ITEM_ID = /^Q\d+$/;

export interface WikidataClient {
  /**
   * Whether a Wikidata item is a human. Null when Wikidata could not say (a failed or throttled request, an unknown
   * item, no "instance of" at all), so a missing answer is never read as "not a person".
   */
  isHuman(itemId: string): Promise<boolean | null>;
}

export type WikidataClientOptions = {
  userAgent: string;
  fetch: typeof fetch;
  /** Dev and test only: `${base}/wikidata/w/api.php` instead of `https://www.wikidata.org/w/api.php`. */
  baseUrlOverride: string | null;
};

// Only the "instance of" (P31) claims come back, a few hundred bytes. All claims of eight items is 2 MB.
const ClaimsSchema = z.object({
  claims: z.object({
    P31: z
      .array(
        z.object({
          rank: z.string().optional(),
          mainsnak: z.object({ datavalue: z.object({ value: z.object({ id: z.string() }) }).optional() }),
        }),
      )
      .optional(),
  }),
});

export function createWikidataClient(options: WikidataClientOptions): WikidataClient {
  const endpoint =
    options.baseUrlOverride === null ? 'https://www.wikidata.org/w/api.php' : `${options.baseUrlOverride}/wikidata/w/api.php`;

  return {
    async isHuman(itemId) {
      if (!ITEM_ID.test(itemId)) return null;
      try {
        const url = `${endpoint}?${new URLSearchParams({ action: 'wbgetclaims', format: 'json', entity: itemId, property: 'P31' })}`;
        const response = await options.fetch(url, {
          headers: { 'User-Agent': options.userAgent, 'Api-User-Agent': options.userAgent },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) return null;
        const parsed = ClaimsSchema.safeParse(await response.json());
        const instanceOf = parsed.success ? (parsed.data.claims.P31 ?? []).filter((claim) => claim.rank !== 'deprecated') : [];
        if (instanceOf.length === 0) return null;
        return instanceOf.some((claim) => claim.mainsnak.datavalue?.value.id === HUMAN);
      } catch {
        return null;
      }
    },
  };
}
