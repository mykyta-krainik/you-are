import { z } from 'zod';
import {
  LLM_PROVIDERS,
  type LlmProviderName,
  type ProviderTarget,
  type RemoteProviderName,
} from './integrations/llm/provider';

export type LlmTarget = ProviderTarget & { dailyCap: number };

export type Env = {
  port: number;
  databaseUrl: string;
  /** Origin of the web app; state-changing requests must come from it. */
  appOrigin: string;
  /** Secure cookies whenever the web app is served over https. */
  cookieSecure: boolean;
  wikiUserAgent: string;
  /** Dev and test only; rejected when NODE_ENV is production. */
  wikiBaseUrlOverride: string | null;
  /** Request header that carries the client IP behind a proxy; null means the socket address. */
  clientIpHeader: string | null;
  logLevel: LogLevel;
  llm: { primary: LlmTarget; fallback: LlmTarget | null };
};

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

const ProviderSchema = z.enum(LLM_PROVIDERS);
const CapSchema = z.coerce.number().int().positive();

const RawEnvSchema = z.object({
  NODE_ENV: z.string().optional(),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  DATABASE_URL: z.url(),
  APP_ORIGIN: z.url(),
  WIKI_USER_AGENT: z.string().min(1),
  WIKI_BASE_URL_OVERRIDE: z.url().optional(),
  CLIENT_IP_HEADER: z
    .string()
    .regex(/^[a-z0-9-]+$/i)
    .transform((name) => name.toLowerCase())
    .optional(),
  LLM_PROVIDER: ProviderSchema,
  LLM_MODEL: z.string().optional(),
  LLM_DAILY_CAP: CapSchema,
  LLM_FALLBACK_PROVIDER: ProviderSchema.optional(),
  LLM_FALLBACK_MODEL: z.string().optional(),
  LLM_FALLBACK_DAILY_CAP: CapSchema.optional(),
  MOCK_LLM_DELAY_MS: z.coerce.number().int().min(0).default(15),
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
} as const satisfies Record<RemoteProviderName, keyof z.infer<typeof RawEnvSchema>>;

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
    provider: LlmProviderName,
    model: string | undefined,
    dailyCap: number,
    modelVar: string,
  ): LlmTarget | null => {
    if (provider === 'mock') return { provider, delayMs: raw.MOCK_LLM_DELAY_MS, dailyCap };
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
  if (fallback && fallback.provider === primary?.provider) {
    problems.push('LLM_FALLBACK_PROVIDER must differ from LLM_PROVIDER');
  }
  if (raw.WIKI_BASE_URL_OVERRIDE && raw.NODE_ENV === 'production') {
    problems.push('WIKI_BASE_URL_OVERRIDE is for local runs only and is not allowed in production');
  }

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
    wikiBaseUrlOverride: raw.WIKI_BASE_URL_OVERRIDE?.replace(/\/+$/, '') ?? null,
    clientIpHeader: raw.CLIENT_IP_HEADER ?? null,
    logLevel: raw.LOG_LEVEL,
    llm: { primary, fallback },
  };
}
