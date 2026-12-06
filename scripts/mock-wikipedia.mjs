#!/usr/bin/env node
// Local stand-in for the Wikipedia API with fictional people, for dev runs and E2E tests.
//
//   node scripts/mock-wikipedia.mjs            # listens on PORT, default 4200
//   WIKI_BASE_URL_OVERRIDE=http://localhost:4200 pnpm --filter @you-are/api dev
//
// Serves /{en|uk|pt}/w/api.php with the query shapes the api's Wikipedia client sends:
//   generator=search&gsrsearch=<q>&prop=pageimages|pageprops|description   search within one edition, with the
//                                                    one-line description, lead-image thumbnail and disambiguation flag
//   prop=extracts|langlinks&pageids=<id>|titles=<t>  plain-text extract and the English link
// and /wikidata/w/api.php?action=wbgetclaims&entity=<Q>&property=P31, the "instance of" claims that say whether a page is a human.
// and /thumb/<pageid>.svg, the placeholder portraits that stand in for the thumbnails.
//
// Fixtures (wikiLang/pageId):
//   en/1001 Marta Kovalenko  business leader, long article
//   uk/2001 Марта Коваленко  short article (< 3000 chars) linked to en "Marta Kovalenko": English fallback
//   pt/3001 Rui Almeida      business leader, Portuguese only
//   en/1002 Elena Voss       a poet: the mock LLM answers isBusinessLeader=false; the only fixture with no image
//   en/1003 Ivan Kovalenko   a second business leader, so "Kovalenko" has two candidates and no exact title
//   en/1004 Kovalenko        a disambiguation page: found by the search, flagged, never listed by the api
//   en/1005 Broom            the cleaning tool: an exact title that is not a person
//   en/1006 Sam Broom        a person whose surname is that title
//   en/1007 Noor Haddad      a person whose article has no Wikidata item, so nothing says whether it is a human
// A query with no hit in the chosen edition returns no results, e.g. "Elena Voss" in uk.

import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MARTA_EN = [
  'Marta Kovalenko (born 14 March 1971) is a Ukrainian-born business executive and the founder of Kestrel Freight, a logistics company that runs rail and road cargo routes between the Black Sea ports and Central Europe. She served as chief executive officer of Kestrel Freight from its founding until 2019 and has since chaired its supervisory board.',
  'Kovalenko is known for building one of the first privately owned cross-border rail freight operators in Eastern Europe and for keeping the company independent during a wave of consolidation in the sector.',
  '',
  '== Early life ==',
  "Kovalenko was born in Odesa, where her father worked as a dispatcher at the city's port and her mother taught mathematics at a secondary school. She studied transport economics at the Odesa National Maritime University and graduated with honours.",
  'After graduation she worked as a planner for a state shipping agency, where she coordinated container transfers between ships and rail wagons. Colleagues later recalled that she kept detailed notebooks on every delayed shipment and the reason for the delay.',
  '',
  '== Career ==',
  '',
  '=== Founding of Kestrel Freight ===',
  "In 1998 Kovalenko left the state agency and founded Kestrel Freight with two former colleagues and a loan secured against her family's apartment.",
  'The company started with four leased trucks and a single contract to move grain from farms in the Odesa region to the port.',
  'Kovalenko negotiated the first contracts with grain cooperatives herself and drove one of the trucks during the first harvest season.',
  'Within three years the company had grown to forty trucks and opened depots in Mykolaiv and Kherson.',
  '',
  '=== Rail expansion ===',
  "In 2004 Kovalenko bet the company's reserves on buying two hundred used grain wagons from a bankrupt operator instead of expanding the truck fleet.",
  'The decision was widely criticised by investors, who considered rail freight a declining business dominated by state carriers.',
  "Rail volumes grew quickly after a new customs agreement shortened border crossings, and by 2007 rail accounted for more than half of the company's revenue.",
  '',
  '=== Takeover offer ===',
  'In 2011 Kovalenko rejected a takeover offer from a large German logistics group and instead raised capital from a regional development bank to keep the company independent.',
  'The offer would have made her personally wealthy, but she argued publicly that a local owner would protect jobs at the depots.',
  'The development bank loan required Kestrel Freight to publish audited accounts, which made it one of the most transparent private carriers in the region.',
  '',
  '=== Restructuring ===',
  "In 2016 Kovalenko closed the company's loss-making passenger charter unit and moved its staff into a new digital freight booking service.",
  'The restructuring cut costs but led to a two-week strike by drivers who feared that the booking platform would replace dispatchers.',
  "She negotiated an agreement that guaranteed dispatcher jobs for five years, and the booking service became the company's fastest-growing division.",
  'In 2019 she stepped down as chief executive officer and was succeeded by the former chief operating officer.',
  '',
  '=== Leadership style ===',
  'Business journalists have described Kovalenko as a cautious operator who preferred owning assets to leasing them and who kept unusually large cash reserves.',
  'Kestrel Freight employed about 3,200 people when she stepped down.',
  'She insisted that every new manager spend a month working in a depot before taking an office role, a practice the company kept after her departure.',
  'Critics argued that her preference for slow, debt-free growth cost the company market share to faster competitors in the 2010s.',
  '',
  '== Public roles ==',
  'Kovalenko sat on the advisory council of the Odesa port authority and campaigned for a shared electronic customs system for rail cargo at the western border.',
  '',
  '== Personal life ==',
  'Kovalenko lives in Odesa. She is married and has two children. She is a keen sailor and has competed in regional regattas on the Black Sea.',
  'She has funded scholarships for transport economics students at her former university.',
  '',
  '== References ==',
  'Fictional article used for local testing of the You Are stories app.',
].join('\n');

const MARTA_UK = [
  'Марта Коваленко (нар. 14 березня 1971, Одеса) — українська підприємиця, засновниця логістичної компанії «Кестрел Фрейт», яка здійснює залізничні та автомобільні вантажні перевезення між чорноморськими портами та Центральною Європою.',
  '',
  '== Біографія ==',
  'Народилася в Одесі в родині портового диспетчера та вчительки математики. Закінчила Одеський національний морський університет за спеціальністю «економіка транспорту».',
  '',
  "== Кар'єра ==",
  'У 1998 році заснувала компанію «Кестрел Фрейт» разом із двома колишніми колегами.',
  'У 2004 році компанія придбала двісті вживаних зерновозів.',
  'У 2011 році Коваленко відхилила пропозицію про поглинання від німецької логістичної групи.',
  'До 2019 року обіймала посаду генеральної директорки компанії.',
  '',
  '== Примітки ==',
  'Вигадана стаття для локального тестування.',
].join('\n');

const RUI_PT = [
  'Rui Almeida (Guimarães, 2 de junho de 1958) é um empresário português, fundador e antigo presidente executivo da Almeida Têxteis, uma empresa do setor têxtil sediada no Vale do Ave. É conhecido por ter transformado uma pequena tecelagem familiar num dos maiores produtores europeus de tecidos técnicos.',
  '',
  '== Biografia ==',
  'Rui Almeida nasceu em Guimarães, filho de um tecelão e de uma costureira. Estudou engenharia têxtil na Universidade do Minho e trabalhou durante vários anos como técnico numa fábrica de fiação em Vila Nova de Famalicão.',
  'Durante esse período, frequentou cursos noturnos de gestão e começou a reparar teares antigos ao fim de semana, o que lhe deu a ideia de abrir a sua própria fábrica.',
  '',
  '== Carreira ==',
  '',
  '=== Fundação da empresa ===',
  'Em 1987 Almeida fundou a Almeida Têxteis com seis teares usados comprados a uma fábrica que tinha fechado.',
  'Nos primeiros anos, a empresa produzia tecidos de algodão para confeções da região e dependia de apenas três grandes clientes.',
  'Almeida trabalhava no turno da noite ao lado dos operários e tratava pessoalmente das entregas aos clientes.',
  '',
  '=== Exportação ===',
  'Em 1995 Almeida decidiu abandonar o mercado nacional de confeção e concentrar a produção na exportação para a Alemanha e para os países nórdicos.',
  'A decisão obrigou a empresa a investir em certificações de qualidade e a contratar uma equipa comercial com domínio de línguas estrangeiras.',
  'Em poucos anos, as exportações passaram a representar mais de oitenta por cento das vendas.',
  '',
  '=== Concorrência asiática ===',
  'Em 2003, perante a concorrência dos produtores asiáticos, Almeida transferiu metade da capacidade da fábrica para tecidos técnicos destinados a fardamento de bombeiros e equipamento hospitalar.',
  'Vários diretores saíram da empresa por discordarem da mudança, que exigiu um investimento elevado em laboratórios e ensaios.',
  'Os novos produtos tinham margens mais altas, mas os clientes demoravam meses a aprovar cada tecido.',
  '',
  '=== Crise financeira ===',
  'Em 2009, durante a crise financeira, Almeida recusou despedir trabalhadores e reduziu em trinta por cento os salários da administração para manter a fábrica em funcionamento.',
  'A empresa registou prejuízos durante dois anos, mas recuperou as encomendas quando a procura europeia por tecidos técnicos voltou a crescer.',
  '',
  '=== Saída da gestão ===',
  'Em 2014 Almeida vendeu uma participação maioritária a um fundo de investimento e deixou a presidência executiva, mantendo-se como presidente não executivo até 2018.',
  'Na altura da venda, a Almeida Têxteis empregava cerca de novecentas pessoas em duas fábricas.',
  'O fundo de investimento manteve a sede em Guimarães e o nome da empresa, conforme exigido por Almeida durante as negociações.',
  '',
  '=== Estilo de gestão ===',
  'Antigos colaboradores descrevem Almeida como um gestor exigente, que visitava a fábrica todas as manhãs e conhecia os operários pelo nome.',
  'Preferia financiar o crescimento com lucros retidos em vez de crédito bancário, o que tornou a expansão mais lenta do que a de outras empresas do setor.',
  'Também criou um programa de formação interna para jovens técnicos, em parceria com escolas profissionais da região.',
  '',
  '== Atividade associativa ==',
  'Almeida presidiu à associação têxtil do Vale do Ave e defendeu a criação de um centro tecnológico partilhado entre as fábricas da região.',
  '',
  '== Vida pessoal ==',
  'Almeida é casado e tem três filhos. Dedica-se à recuperação de moinhos de água no Vale do Ave e apoia uma escola profissional de têxteis em Guimarães.',
  '',
  '== Referências ==',
  'Artigo fictício usado para testes locais.',
].join('\n');

const ELENA_EN = [
  'Elena Voss (born 9 October 1964) is a German-language poet and translator. Her collections explore memory, rivers and the landscapes of the Danube delta.',
  '',
  '== Early life ==',
  'Voss was born in Passau and grew up in a family of church musicians. She studied German literature and Romance languages in Munich and spent a year in Bucharest as an exchange student.',
  '',
  '== Work ==',
  'Her first collection, Salt Lines, appeared in 1989 and received a regional prize for debut poetry.',
  'In 1997 she moved to Vienna, where she taught poetry workshops and translated Romanian and Ukrainian poets into German.',
  'Her long poem The Delta Year, published in 2008, follows a single year in a fishing village and is often read in schools.',
  '',
  '== Awards ==',
  'Voss has received several literary awards, including a national translation prize in 2015.',
  '',
  '== References ==',
  'Fictional article used for local testing of the You Are stories app.',
].join('\n');

const IVAN_EN = [
  'Ivan Kovalenko (born 3 May 1949) is a Ukrainian shipping entrepreneur who ran the Danube Lines ferry company for thirty years.',
  '',
  '== Career ==',
  'In 1991 Kovalenko bought two ferries from a state shipping agency and started Danube Lines.',
  'In 2005 he sold a minority stake to a regional bank to pay for new vessels.',
  '',
  '== References ==',
  'Fictional article used for local testing of the You Are stories app.',
].join('\n');

const KOVALENKO_DISAMBIGUATION_EN = [
  'Kovalenko is a Ukrainian surname. It may refer to:',
  '',
  'Ivan Kovalenko, a shipping entrepreneur',
  'Marta Kovalenko, a logistics executive',
].join('\n');

/**
 * Every page per edition. `langlinks` lists links to other editions; `description` is the Wikidata one-liner;
 * `image: false` means no lead image; `disambiguation: true` marks a disambiguation page; `qid` is its Wikidata item
 * (absent: no item) and `human: false` makes that item something other than a person.
 */
export const pages = {
  en: [
    {
      pageid: 1001,
      title: 'Marta Kovalenko',
      description: 'Ukrainian-born business executive (born 1971)',
      extract: MARTA_EN,
      qid: 'Q9001001',
      langlinks: [{ lang: 'uk', title: 'Марта Коваленко' }],
    },
    {
      pageid: 1002,
      title: 'Elena Voss',
      description: 'Austrian poet and translator',
      image: false,
      qid: 'Q9001002',
      extract: ELENA_EN,
      langlinks: [],
    },
    {
      pageid: 1003,
      title: 'Ivan Kovalenko',
      description: 'Ukrainian shipping entrepreneur (born 1949)',
      qid: 'Q9001003',
      extract: IVAN_EN,
      langlinks: [],
    },
    {
      pageid: 1004,
      title: 'Kovalenko',
      description: 'Topics referred to by the same term',
      image: false,
      disambiguation: true,
      qid: 'Q9001004',
      extract: KOVALENKO_DISAMBIGUATION_EN,
      langlinks: [],
    },
    {
      pageid: 1005,
      title: 'Broom',
      description: 'Cleaning tool for floor',
      image: false,
      qid: 'Q9001005',
      human: false,
      extract: 'A broom is a cleaning tool consisting of stiff fibres attached to, and roughly parallel to, a cylindrical handle.',
      langlinks: [],
    },
    {
      pageid: 1006,
      title: 'Sam Broom',
      description: 'Canadian entrepreneur (born 1962)',
      qid: 'Q9001006',
      extract: 'Sam Broom (born 1962) is a Canadian entrepreneur who founded the Lakeshore Ferries company.',
      langlinks: [],
    },
    {
      pageid: 1007,
      title: 'Noor Haddad',
      description: 'Jordanian entrepreneur (born 1975)',
      image: false,
      extract: 'Noor Haddad (born 1975) is a Jordanian entrepreneur who founded the Petra Dates trading company.',
      langlinks: [],
    },
  ],
  uk: [
    {
      pageid: 2001,
      title: 'Марта Коваленко',
      description: 'українська підприємиця',
      extract: MARTA_UK,
      qid: 'Q9001001',
      langlinks: [{ lang: 'en', title: 'Marta Kovalenko' }],
    },
  ],
  pt: [
    { pageid: 3001, title: 'Rui Almeida', description: 'empresário português', qid: 'Q9003001', extract: RUI_PT, langlinks: [] },
  ],
};

/** A placeholder portrait, 120x150 like a real thumbnail: initials on a tinted ground. */
export function thumbnailSvg(page) {
  const initials = page.title
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="150" viewBox="0 0 120 150"><rect width="120" height="150" fill="#2A3E46"/><text x="60" y="88" text-anchor="middle" font-family="sans-serif" font-size="44" fill="#C9A24B">${escapeHtml(initials)}</text></svg>`;
}

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function search(edition, params, origin) {
  const terms = (params.get('gsrsearch') ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const limit = Number(params.get('gsrlimit') ?? 10);
  const hits = terms.length
    ? edition.filter((page) => {
        const haystack = `${page.title}\n${page.extract}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
    : [];
  // Like the real API, a search with no hit has no `query` at all.
  if (hits.length === 0) return { batchcomplete: true };
  return {
    batchcomplete: true,
    query: {
      pages: hits.slice(0, limit).map((page, index) => ({
        pageid: page.pageid,
        ns: 0,
        title: page.title,
        index: index + 1,
        ...(page.description ? { description: page.description } : {}),
        ...(page.image === false ? {} : { thumbnail: { source: `${origin}/thumb/${page.pageid}.svg`, width: 120, height: 150 } }),
        ...(page.disambiguation || page.qid
          ? { pageprops: { ...(page.disambiguation ? { disambiguation: '' } : {}), ...(page.qid ? { wikibase_item: page.qid } : {}) } }
          : {}),
      })),
    },
  };
}

function extracts(edition, params) {
  const props = (params.get('prop') ?? '').split('|');
  const lllang = params.get('lllang');
  const byId = params.get('pageids');
  const byTitle = params.get('titles');
  const found = byId
    ? edition.find((page) => String(page.pageid) === byId)
    : edition.find((page) => page.title.toLowerCase() === (byTitle ?? '').toLowerCase());
  if (!found) {
    return { batchcomplete: true, query: { pages: [byId ? { pageid: Number(byId), missing: true } : { ns: 0, title: byTitle ?? '', missing: true }] } };
  }
  const page = { pageid: found.pageid, ns: 0, title: found.title };
  if (props.includes('extracts')) page.extract = found.extract;
  if (props.includes('langlinks')) {
    const links = found.langlinks.filter((link) => !lllang || link.lang === lllang);
    if (links.length) page.langlinks = links;
  }
  return { batchcomplete: true, query: { pages: [page] } };
}

/** What Wikidata says an item is an instance of: Q5 for a human, Q23691 for a broom's kind of thing. */
function claims(params) {
  const page = Object.values(pages).flat().find((candidate) => candidate.qid === params.get('entity'));
  if (!page) return error(200, 'no-such-entity', 'Could not find an entity with the ID');
  const instanceOf = page.human === false ? 'Q23691' : 'Q5';
  const claim = { mainsnak: { snaktype: 'value', property: 'P31', datavalue: { value: { 'entity-type': 'item', id: instanceOf }, type: 'wikibase-entityid' } }, type: 'statement', rank: 'normal' };
  return { status: 200, body: { claims: { P31: [claim] } } };
}

const error = (status, code, info) => ({ status, body: { error: { code, info } } });

/** Pure request handler: a URL (absolute, or a path with query) to `{status, body}`. */
export function handleWikipediaRequest(url) {
  const parsed = new URL(String(url), 'http://localhost:4200');
  if (parsed.pathname === '/wikidata/w/api.php') {
    return parsed.searchParams.get('action') === 'wbgetclaims'
      ? claims(parsed.searchParams)
      : error(400, 'badvalue', 'Only action=wbgetclaims is mocked');
  }
  const match = /^\/(en|uk|pt)\/w\/api\.php$/.exec(parsed.pathname);
  if (!match) return error(404, 'notfound', `No mock edition at ${parsed.pathname}`);
  const edition = pages[match[1]];
  const params = parsed.searchParams;
  if (params.get('action') !== 'query') return error(400, 'badvalue', 'Only action=query is mocked');
  if (params.get('generator') === 'search') return { status: 200, body: search(edition, params, parsed.origin) };
  if (params.has('pageids') || params.has('titles')) return { status: 200, body: extracts(edition, params) };
  return error(400, 'badvalue', 'Mock supports generator=search or prop=extracts with pageids or titles');
}

function serve(port) {
  const server = createServer((request, response) => {
    const thumbnail = /^\/thumb\/(\d+)\.svg$/.exec(request.url ?? '');
    if (thumbnail) {
      const page = Object.values(pages).flat().find((candidate) => String(candidate.pageid) === thumbnail[1]);
      response.writeHead(page ? 200 : 404, { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=3600' });
      response.end(page ? thumbnailSvg(page) : '');
      return;
    }
    const { status, body } = handleWikipediaRequest(`http://localhost:${port}${request.url ?? '/'}`);
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(body));
  });
  server.listen(port, () => console.log(`mock wikipedia on http://localhost:${port} (en, uk, pt)`));
  return server;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  serve(Number(process.env.PORT ?? 4200));
}
