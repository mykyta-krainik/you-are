import { z } from 'zod';

export const LLM_PROVIDERS = ['openrouter', 'gemini', 'anthropic', 'openai', 'mock'] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

type RemoteProvider = Exclude<LlmProvider, 'mock'>;

export type LlmTarget =
  | { provider: 'mock'; dailyCap: number }
  | { provider: RemoteProvider; model: string; apiKey: string; dailyCap: number };

export type Env = {
  port: number;
  databaseUrl: string;
  /** Origin of the web app; state-changing requests must come from it. */
  appOrigin: string;
  /** Secure cookies whenever the web app is served over https. */
  cookieSecure: boolean;
  wikiUserAgent: string;
  llm: { primary: LlmTarget; fallback: LlmTarget | null };
};

const ProviderSchema = z.enum(LLM_PROVIDERS);
const CapSchema = z.coerce.number().int().positive();

const RawEnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url(),
  APP_ORIGIN: z.url(),
  WIKI_USER_AGENT: z.string().min(1),
  LLM_PROVIDER: ProviderSchema,
  LLM_MODEL: z.string().optional(),
  LLM_DAILY_CAP: CapSchema,
  LLM_FALLBACK_PROVIDER: ProviderSchema.optional(),
  LLM_FALLBACK_MODEL: z.string().optional(),
  LLM_FALLBACK_DAILY_CAP: CapSchema.optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
});

const API_KEY_VAR = {
  openrouter: 'OPENROUTER_API_KEY',
  gemini: 'GOOGLE_GENERATIVE_AI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
} as const satisfies Record<RemoteProvider, keyof z.infer<typeof RawEnvSchema>>;

/** Parses process.env once at startup. Throws with every problem listed; never echoes values. */
export function loadEnv(source: Record<string, string | undefined>): Env {
  const nonEmpty = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const parsed = RawEnvSchema.safeParse(nonEmpty);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  const raw = parsed.data;
  const problems: string[] = [];

  const toTarget = (
    provider: LlmProvider,
    model: string | undefined,
    dailyCap: number,
    modelVar: string,
  ): LlmTarget | null => {
    if (provider === 'mock') return { provider, dailyCap };
    const keyVar = API_KEY_VAR[provider];
    const apiKey = raw[keyVar];
    if (!model) problems.push(`${modelVar} is required when the provider is ${provider}`);
    if (!apiKey) problems.push(`${keyVar} is required when the provider is ${provider}`);
    return model && apiKey ? { provider, model, apiKey, dailyCap } : null;
  };

  const primary = toTarget(raw.LLM_PROVIDER, raw.LLM_MODEL, raw.LLM_DAILY_CAP, 'LLM_MODEL');
  const fallback = raw.LLM_FALLBACK_PROVIDER
    ? toTarget(
        raw.LLM_FALLBACK_PROVIDER,
        raw.LLM_FALLBACK_MODEL,
        raw.LLM_FALLBACK_DAILY_CAP ?? raw.LLM_DAILY_CAP,
        'LLM_FALLBACK_MODEL',
      )
    : null;

  if (!primary || problems.length > 0) {
    throw new Error(`Invalid environment:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }

  const appOrigin = new URL(raw.APP_ORIGIN).origin;
  return {
    port: raw.PORT,
    databaseUrl: raw.DATABASE_URL,
    appOrigin,
    cookieSecure: appOrigin.startsWith('https:'),
    wikiUserAgent: raw.WIKI_USER_AGENT,
    llm: { primary, fallback },
  };
}
