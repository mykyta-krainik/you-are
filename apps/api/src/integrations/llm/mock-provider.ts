import { META_SEPARATOR, type Lang, type ScoreDeltas } from '@you-are/shared';
import { requestsScoreDeltas, type TurnContext } from '../../domain/turn-context';
import { ProviderError, type LlmProvider, type TurningPointDraft } from './provider';

/** Put one of these in a decision to steer the mock provider. Matching ignores case. */
export const MOCK_MARKERS = {
  /** Proposes deltas {cash: -45, morale: -10, reputation: 5}; the server clamps cash to -20. Two in a row lose. */
  lose: '[mock:lose]',
  /** Streams part of the story, then fails. */
  fail: '[mock:fail]',
  /** Like `fail`, but only the first time this exact decision text is seen in the process, so a retry succeeds. */
  failOnce: '[mock:fail-once]',
  /** Fails before any text, which lets a configured fallback provider take over. */
  failEarly: '[mock:fail-early]',
  /** Streams invalid metadata; the repair call then returns valid metadata. */
  badMeta: '[mock:bad-meta]',
  /** Streams no separator and no metadata; the repair call then returns valid metadata. */
  noMeta: '[mock:no-meta]',
  /** Streams invalid metadata and the repair call returns invalid metadata too, so the turn fails. */
  unrepairable: '[mock:unrepairable]',
  /** Waits 200 ms between chunks. */
  slow: '[mock:slow]',
  /** Streams a few chunks, then never finishes; only the first time this exact decision text is seen, so a retry completes. */
  hang: '[mock:hang]',
} as const;

type MockMarker = keyof typeof MOCK_MARKERS;

const SLOW_DELAY_MS = 200;
const HANG_AFTER_CHUNKS = 3;
const LOSE_DELTAS: ScoreDeltas = { cash: -45, morale: -10, reputation: 5 };
/** Mild and mixed, so a realistic story survives 10 rounds from 50 on defaults. */
const DEFAULT_DELTAS: ScoreDeltas[] = [
  { cash: 3, morale: -2, reputation: 2 },
  { cash: -4, morale: 3, reputation: 1 },
  { cash: 5, morale: 1, reputation: -3 },
  { cash: -2, morale: -1, reputation: 4 },
  { cash: 2, morale: 2, reputation: -1 },
];

const BUSINESS_PATTERNS = [
  /\b(company|companies|CEO|chief executive|founder|founded|business|businesswoman|businessman|entrepreneur|firm|startup|corporation)\b/i,
  /(компан|підприєм|засн|бізнес)/i,
  /(empresa|fundou|fundador|negócio|executivo)/i,
];
const YEAR = /\b(1[89]|20)\d{2}\b/;
const MARKER_PATTERN = /\[mock:[a-z-]+\]/gi;

// Process-wide on purpose: a retry from a fresh server instance must see the earlier failure.
const failedOnce = new Set<string>();
const hungOnce = new Set<string>();

/** True the first time `decision` carries `marker` in this process, false on every later call. */
function firstTime(seen: Set<string>, decision: string | null, marker: MockMarker): boolean {
  if (decision === null || !hasMarker(decision, marker) || seen.has(decision)) return false;
  seen.add(decision);
  return true;
}

const hasMarker = (decision: string | null, marker: MockMarker) =>
  decision !== null && decision.toLowerCase().includes(MOCK_MARKERS[marker]);

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function echo(decision: string): string {
  const clean = decision.replace(MARKER_PATTERN, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return '...';
  return clean.length > 120 ? `${clean.slice(0, 119)}…` : clean;
}

type Templates = {
  opening: (c: TurnContext) => string;
  consequence: (c: TurnContext, decision: string, effect: string) => string;
  /** Ends the opening scenario. */
  firstQuestion: string;
  /** Ends every later round except the final one. */
  dilemma: string;
  closing: string;
  effect: { up: string; down: string; mixed: string };
  summary: (c: TurnContext) => string;
  turningPoint: (leader: string, year: number) => { title: string; description: string };
};

const TEMPLATES: Record<Lang, Templates> = {
  en: {
    opening: ({ leaderName, turningPoint: tp }) =>
      `${tp.year}. You are ${leaderName}, and the moment later known as "${tp.title}" has arrived. ${tp.description} The office is quiet this early, but your phone has not stopped since dawn. Your finance chief wants numbers by noon, your team wants a direction, and the press already smells a story. Every option on the table costs something: money you may not get back, trust you spent years building, or time the competition will not give you. You walk to the window, look at the city below and weigh what you know against what you fear. The board meets this afternoon, and what you say there will set the course for years.`,
    consequence: ({ round }, decision, effect) =>
      `Round ${round}. You decided: "${decision}". The news spreads through the company within the hour. Some of your managers welcome the clarity, while others quietly start to doubt the plan. The first numbers arrive at the end of the week: ${effect}. Investors ask pointed questions on a tense call, and a rival moves faster than you expected. Your team is tired but still listening, and the coming weeks will show whether the bet pays off.`,
    firstQuestion: 'What do you decide to do first?',
    dilemma:
      'A new problem lands on your desk: a key partner demands better terms, and refusing could stall everything you started. What is your next move?',
    closing:
      'The months that follow settle into a new rhythm. Whatever it cost, this chapter closes here, shaped by the choices you made under pressure. The simulation ends with this round.',
    effect: {
      up: 'cash and confidence edge up',
      down: 'the costs are higher than anyone planned',
      mixed: 'the picture is still mixed',
    },
    summary: ({ leaderName, turningPoint: tp, round, decision }) =>
      `Playing as ${leaderName} at "${tp.title}" (${tp.year}). Round ${round}. Latest decision: ${decision === null ? 'none yet' : echo(decision)}.`,
    turningPoint: (leader, year) => ({
      title: `The turning point of ${year}`,
      description: `In ${year}, ${leader} faces a choice that will shape the years ahead. What would you do in their place?`,
    }),
  },
  uk: {
    opening: ({ leaderName, turningPoint: tp }) =>
      `${tp.year} рік. Ви — ${leaderName}, і настав момент, який згодом назвуть «${tp.title}». ${tp.description} Ранок в офісі тихий, але телефон не замовкає від світанку. Фінансовий директор чекає цифр до обіду, команда чекає чіткого напрямку, а журналісти вже відчувають сенсацію. Кожен варіант має свою ціну: гроші, які можуть не повернутися, довіра, яку ви будували роками, або час, якого конкуренти вам не дадуть. Ви підходите до вікна, дивитеся на місто внизу і зважуєте те, що знаєте, проти того, чого боїтеся. Рада директорів збирається сьогодні вдень, і ваші слова там визначать курс на роки вперед.`,
    consequence: ({ round }, decision, effect) =>
      `Раунд ${round}. Ваше рішення: «${decision}». Новина облітає компанію за годину. Частина менеджерів вітає ясність, а інші тихо починають сумніватися в плані. Перші цифри надходять наприкінці тижня: ${effect}. Інвестори ставлять гострі запитання під час напруженого дзвінка, а конкурент рухається швидше, ніж ви очікували. Команда втомлена, але все ще слухає вас, і найближчі тижні покажуть, чи виправдається ставка.`,
    firstQuestion: 'Що ви вирішите зробити насамперед?',
    dilemma:
      'На ваш стіл лягає нова проблема: ключовий партнер вимагає кращих умов, і відмова може зупинити все, що ви почали. Яким буде ваш наступний крок?',
    closing:
      'Наступні місяці входять у новий ритм. Хай якою була ціна, цей розділ історії завершується тут, і його сформували рішення, ухвалені під тиском. Симуляція закінчується на цьому раунді.',
    effect: {
      up: 'гроші й упевненість команди трохи зростають',
      down: 'витрати виявляються вищими, ніж планували',
      mixed: 'картина поки що неоднозначна',
    },
    summary: ({ leaderName, turningPoint: tp, round, decision }) =>
      `Гра за ${leaderName}: «${tp.title}» (${tp.year}). Раунд ${round}. Останнє рішення: ${decision === null ? 'ще немає' : echo(decision)}.`,
    turningPoint: (leader, year) => ({
      title: `Поворотний момент ${year} року`,
      description: `У ${year} році ${leader} постає перед вибором, який визначить наступні роки. Як би ви вчинили на цьому місці?`,
    }),
  },
  pt: {
    opening: ({ leaderName, turningPoint: tp }) =>
      `${tp.year}. Você é ${leaderName}, e chegou o momento que ficará conhecido como «${tp.title}». ${tp.description} O escritório está silencioso a esta hora, mas o telefone não para de tocar desde o amanhecer. O diretor financeiro quer números até o meio-dia, a equipe quer uma direção e a imprensa já sente o cheiro de uma notícia. Cada opção tem um custo: dinheiro que talvez não volte, a confiança que você levou anos para construir ou o tempo que a concorrência não vai lhe dar. Você vai até a janela, olha a cidade lá embaixo e pesa o que sabe contra o que teme. O conselho se reúne esta tarde, e o que você disser ali definirá o rumo por anos.`,
    consequence: ({ round }, decision, effect) =>
      `Rodada ${round}. Você decidiu: «${decision}». A notícia se espalha pela empresa em menos de uma hora. Alguns gerentes recebem bem a clareza, enquanto outros começam a duvidar do plano em silêncio. Os primeiros números chegam no fim da semana: ${effect}. Os investidores fazem perguntas duras numa chamada tensa, e um concorrente age mais rápido do que você esperava. A equipe está cansada, mas ainda ouve você, e as próximas semanas mostrarão se a aposta vale a pena.`,
    firstQuestion: 'O que você decide fazer primeiro?',
    dilemma:
      'Um novo problema chega à sua mesa: um parceiro importante exige condições melhores, e recusar pode travar tudo o que você começou. Qual é o seu próximo passo?',
    closing:
      'Os meses seguintes entram num novo ritmo. Seja qual for o custo, este capítulo termina aqui, moldado pelas escolhas que você fez sob pressão. A simulação termina nesta rodada.',
    effect: {
      up: 'o caixa e a confiança da equipe sobem um pouco',
      down: 'os custos são maiores do que o planejado',
      mixed: 'o quadro ainda é incerto',
    },
    summary: ({ leaderName, turningPoint: tp, round, decision }) =>
      `Jogando como ${leaderName} em «${tp.title}» (${tp.year}). Rodada ${round}. Última decisão: ${decision === null ? 'nenhuma ainda' : echo(decision)}.`,
    turningPoint: (leader, year) => ({
      title: `O momento decisivo de ${year}`,
      description: `Em ${year}, ${leader} enfrenta uma escolha que vai definir os próximos anos. O que você faria no lugar dessa pessoa?`,
    }),
  },
};

function proposedDeltas(context: TurnContext): ScoreDeltas | null {
  if (!requestsScoreDeltas(context)) return null;
  if (hasMarker(context.decision, 'lose')) return LOSE_DELTAS;
  return DEFAULT_DELTAS[context.round % DEFAULT_DELTAS.length] ?? null;
}

function narrative(context: TurnContext, deltas: ScoreDeltas | null): string {
  const t = TEMPLATES[context.lang];
  const total = deltas ? deltas.cash + deltas.morale + deltas.reputation : 0;
  const effect = total > 0 ? t.effect.up : total < 0 ? t.effect.down : t.effect.mixed;
  if (context.decision === null) return `${t.opening(context)} ${t.firstQuestion}`;
  const body = t.consequence(context, echo(context.decision), effect);
  return `${body} ${context.isFinalRound ? t.closing : t.dilemma}`;
}

function validMeta(context: TurnContext): string {
  const deltas = proposedDeltas(context);
  const summary = TEMPLATES[context.lang].summary(context);
  return JSON.stringify(deltas ? { summary, scoreDeltas: deltas } : { summary });
}

const INVALID_META = '{"summary": 42, "scoreDeltas": "a lot"}';

function rawOutput(context: TurnContext): string {
  const text = narrative(context, proposedDeltas(context));
  if (hasMarker(context.decision, 'noMeta')) return text;
  const broken = hasMarker(context.decision, 'badMeta') || hasMarker(context.decision, 'unrepairable');
  return `${text}\n${META_SEPARATOR}\n${broken ? INVALID_META : validMeta(context)}`;
}

/** Deterministic uneven chunks of 1-12 code points, so the separator often lands across two chunks. */
export function mockChunks(text: string, seed: number): string[] {
  const chars = Array.from(text);
  const chunks: string[] = [];
  let state = (seed * 2654435761 + 1) >>> 0;
  for (let i = 0; i < chars.length; ) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    const size = 1 + ((state >>> 16) % 12);
    chunks.push(chars.slice(i, i + size).join(''));
    i += size;
  }
  return chunks;
}

function mockTurningPoints(leaderName: string, articleText: string, lang: Lang): TurningPointDraft[] {
  const sentences = articleText
    .split('\n')
    .filter((line) => !line.trim().startsWith('=='))
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 20 && YEAR.test(sentence));
  return sentences.slice(0, 3).map((evidence) => {
    const year = Number(YEAR.exec(evidence)?.[0]);
    return { year, ...TEMPLATES[lang].turningPoint(leaderName, year), evidence };
  });
}

/** Deterministic, offline provider for local runs and tests. Steer it with `MOCK_MARKERS` in decisions. */
export function createMockProvider({ delayMs }: { delayMs: number }): LlmProvider {
  return {
    name: 'mock',

    async generateTurningPoints({ leaderName, articleText, lang }) {
      if (!BUSINESS_PATTERNS.some((pattern) => pattern.test(articleText))) {
        return { isBusinessLeader: false, turningPoints: [] };
      }
      return { isBusinessLeader: true, turningPoints: mockTurningPoints(leaderName, articleText, lang) };
    },

    async *streamTurn(context) {
      const { decision } = context;
      if (hasMarker(decision, 'failEarly')) throw new ProviderError('request_failed', 'mock', 'simulated failure before any text');
      const fails = firstTime(failedOnce, decision, 'failOnce') || hasMarker(decision, 'fail');
      const hangs = firstTime(hungOnce, decision, 'hang');
      const pause = hasMarker(decision, 'slow') ? SLOW_DELAY_MS : delayMs;

      const chunks = mockChunks(rawOutput(context), context.round + (decision?.length ?? 0));
      const failAt = Math.floor(chunks.length / 3);
      for (const [index, chunk] of chunks.entries()) {
        if (fails && index === failAt) throw new ProviderError('request_failed', 'mock', 'simulated failure mid-stream');
        if (hangs && index === HANG_AFTER_CHUNKS) await new Promise<never>(() => {});
        if (pause > 0) await sleep(pause);
        yield chunk;
      }
    },

    async repairMeta({ context }) {
      return hasMarker(context.decision, 'unrepairable') ? 'Sorry, I cannot produce that.' : validMeta(context);
    },
  };
}
