// @ts-check
"use strict";

// Testes da busca de capas, com respostas simuladas e sem acesso à internet.
// Execute na pasta do projeto: node --test

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createContext, runInContext } = require("node:vm");

/** @typedef {{key?: string, title?: unknown, cover_i?: number, publisher?: string[], isbn?: string[], language?: string[]}} Edicao */
/** @typedef {{ok: boolean, json?: () => Promise<unknown>}} Resposta */
/** @typedef {(url: URL) => Promise<Resposta>} Busca */

const pasta = join(__dirname, "..");
const codigoCapas = readFileSync(join(pasta, "capas.js"), "utf8");
const codigoApp = readFileSync(join(pasta, "app.js"), "utf8");

/**
 * O app.js depende da página; por isso só as funções necessárias são carregadas.
 * @param {string} nome @returns {string}
 */
function funcaoDoApp(nome) {
  const trecho = new RegExp(`^(?:async )?function ${nome}\\([\\s\\S]*?^}`, "m").exec(codigoApp);
  assert.ok(trecho, `A função ${nome} não foi encontrada em app.js.`);
  return trecho[0];
}

const funcoesDoApp = [
  "buscarObrasKitsu", "consultarKitsu", "consultarFonte", "exatasPrimeiro", "tituloCorrespondente", "obraDoKitsu", "notaDaFonte", "normalizarBusca",
].map(funcaoDoApp).join("\n");

/**
 * Cada chamada cria um ambiente novo, sem cache de consultas anteriores.
 * @param {Busca} [fetch] @param {typeof setTimeout} [temporizador] por padrão, elimina a espera entre consultas
 * @returns {Record<string, any>}
 */
function carregar(fetch = semRede, temporizador) {
  const contexto = createContext({
    URL, URLSearchParams, AbortSignal, Date, fetch,
    setTimeout: temporizador ?? ((/** @type {() => void} */ acao) => setTimeout(acao, 0)),
  });
  runInContext(`${codigoCapas}\n${funcoesDoApp}`, contexto);
  return contexto;
}

/** @returns {Promise<never>} */
async function semRede() {
  throw new Error("Este teste não deveria consultar a rede.");
}

/** @param {string} title @param {Edicao & {id?: number}} [dados] @returns {Edicao} */
function edicao(title, { id = 1, ...dados } = {}) {
  return {
    key: `/books/OL${id}M`, title, cover_i: 5, publisher: ["Editora"], isbn: ["9781234567890"], language: ["eng"], ...dados,
  };
}

/** @param {...Edicao} edicoes @returns {Resposta} */
function resposta(...edicoes) {
  return { ok: true, json: async () => ({ docs: edicoes.map((item) => ({ editions: { docs: [item] } })) }) };
}

/**
 * @param {...(Resposta | Error)} respostas entregues na ordem das consultas
 * @returns {{app: Record<string, any>, consultas: (string | null)[]}}
 */
function cenario(...respostas) {
  /** @type {(string | null)[]} */
  const consultas = [];
  const app = carregar(async (url) => {
    consultas.push(url.searchParams.get("q"));
    const proxima = respostas.shift();
    if (!proxima) throw new Error("Consulta inesperada.");
    if (proxima instanceof Error) throw proxima;
    return proxima;
  });
  return { app, consultas };
}

/** @returns {AbortSignal} */
const sinal = () => new AbortController().signal;

test("reconhece o volume sem confundir obras cujo nome termina em número", async (t) => {
  const app = carregar();
  /** @type {[string, string, string][]} busca, título da edição e resultado esperado */
  const casos = [
    ["Land of the Lustrous", "Land of the Lustrous 1", "1 deduzido"],
    ["Land of the Lustrous", "LAND OF THE LUSTROUS 01", "1 deduzido"],
    ["Land of the Lustrous", "Land of the Lustrous, Vol. 1", "1"],
    ["Land of the Lustrous", "Land of the Lustrous, Vol. 3", "3"],
    ["Land of the Lustrous", "Land of the Lustrous 6", "recusada"],
    ["Land of the Lustrous", "Land of the Lustrous 10", "recusada"],
    ["Land of the Lustrous", "Land of the Lustrous 1001", "recusada"],
    ["Land of the Lustrous", "Land of the Lustrous 1-3", "recusada"],
    ["Land of the Lustrous", "Land of the Lustrous 1 Box Set", "recusada"],
    ["Eyeshield 21", "Eyeshield 21", "sem volume"],
    ["Eyeshield 21", "Eyeshield 21 1", "1 deduzido"],
    ["Eyeshield 21", "Eyeshield 21, Vol. 1", "1"],
    ["Eyeshield", "Eyeshield 21", "recusada"],
    ["Area", "Area 88", "recusada"],
    ["20th Century Boys", "20th Century Boys 1", "1 deduzido"],
    ["Ranma", "Ranma 1/2", "recusada"],
    ["Ranma 1/2", "Ranma 1/2", "sem volume"],
    ["Ranma 1/2", "Ranma 1/2, Vol. 1", "1"],
    ["The Climber", "The Edge Climbers 1", "recusada"],
    ["The Climber", "The Climbers 1", "recusada"],
    ["The Climber", "Free Climber 1", "recusada"],
    ["K", "K 1", "1 deduzido"],
    ["Mob", "Mob Psycho 100, Vol. 1", "recusada"],
    ["Naruto", "Naruto (3-in-1 Edition), Vol. 1", "recusada"],
  ];
  for (const [busca, titulo, esperado] of casos) {
    await t.test(`"${titulo}" ao buscar "${busca}": ${esperado}`, () => {
      const capa = app.candidataDaEdicao(busca, edicao(titulo));
      const obtido = !capa ? "recusada" : !capa.volume ? "sem volume" : `${capa.volume}${capa.volumeInferido ? " deduzido" : ""}`;
      assert.equal(obtido, esperado);
    });
  }
  await t.test("edição sem imagem é recusada", () => {
    assert.equal(app.candidataDaEdicao("A", edicao("A 1", { cover_i: undefined })), undefined);
  });
});

test("preenchimento automático usa só volume 1 explícito e sem ambiguidade", async (t) => {
  const app = carregar();
  /** @param {string} titulo @param {Edicao & {id?: number}} [dados] */
  const capa = (titulo, dados) => app.candidataDaEdicao("A", edicao(titulo, dados));
  await t.test("ignora volume deduzido", () => {
    assert.equal(app.primeiroVolumeSemAmbiguidade([capa("A 1")]), undefined);
  });
  await t.test("volume deduzido não atrapalha o explícito", () => {
    const escolhida = app.primeiroVolumeSemAmbiguidade([capa("A 1", { id: 2, isbn: ["9780000000001"] }), capa("A, Vol. 1")]);
    assert.equal(escolhida?.titulo, "A, Vol. 1");
  });
  await t.test("recusa dois ISBN diferentes", () => {
    const edicoes = [capa("A, Vol. 1"), capa("A, Vol. 1", { id: 3, isbn: ["9780000000002"] })];
    assert.equal(app.primeiroVolumeSemAmbiguidade(edicoes), undefined);
  });
});

test("consultas ao Open Library", async (t) => {
  await t.test("com Vol. 1 na primeira, não faz a segunda", async () => {
    const { app, consultas } = cenario(resposta(edicao("A, Vol. 1")));
    assert.equal((await app.buscarEdicoesDeCapa("A", sinal())).length, 1);
    assert.deepEqual(consultas, ["A vol 1"]);
  });
  await t.test("sem Vol. 1, consulta \"A 1\" e guarda o resultado", async () => {
    const { app, consultas } = cenario(resposta(), resposta(edicao("A 1")));
    assert.equal((await app.buscarEdicoesDeCapa("A", sinal()))[0].volume, 1);
    await app.buscarEdicoesDeCapa("a", sinal());
    assert.deepEqual(consultas, ["A vol 1", "A 1"]);
  });
  await t.test("junta as consultas sem duplicar e põe o volume 1 no topo", async () => {
    const { app } = cenario(resposta(edicao("A, Vol. 2")), resposta(edicao("A, Vol. 2"), edicao("A 1", { id: 2 })));
    const capas = await app.buscarEdicoesDeCapa("A", sinal());
    assert.equal(capas.length, 2);
    assert.equal(capas[0].volume, 1);
  });
  await t.test("a segunda só contribui com volume 1", async () => {
    const { app } = cenario(resposta(), resposta(edicao("A", { id: 4 }), edicao("A, Vol. 2", { id: 5 }), edicao("A 1", { id: 6 })));
    const capas = await app.buscarEdicoesDeCapa("A", sinal());
    assert.equal(capas.length, 1);
    assert.equal(capas[0].volumeInferido, true);
  });
  await t.test("homônimo \"A 1\" sai quando há Vol. 1 explícito", async () => {
    const { app } = cenario(resposta(), resposta(edicao("A 1", { id: 7, publisher: ["Outra"] }), edicao("A Volume 1", { id: 8 })));
    const capas = await app.buscarEdicoesDeCapa("A", sinal());
    assert.equal(capas.length, 1);
    assert.equal(capas[0].titulo, "A Volume 1");
  });
  await t.test("volume deduzido na primeira ainda procura o explícito", async () => {
    const { app, consultas } = cenario(resposta(edicao("A 1", { id: 9 })), resposta(edicao("A, Vol. 1", { id: 10 })));
    const capas = await app.buscarEdicoesDeCapa("A", sinal());
    assert.equal(consultas.length, 2);
    assert.equal(capas.length, 1);
    assert.equal(capas[0].titulo, "A, Vol. 1");
  });
  await t.test("termo que já traz o volume faz uma consulta só", async () => {
    const { app, consultas } = cenario(resposta());
    await app.buscarEdicoesDeCapa("A vol 3", sinal());
    assert.deepEqual(consultas, ["A vol 3"]);
  });
  await t.test("respeita o intervalo entre consultas", async () => {
    /** @type {number[]} */
    const horarios = [];
    const app = carregar(async () => {
      horarios.push(Date.now());
      return resposta();
    }, setTimeout);
    await app.buscarEdicoesDeCapa("A", sinal());
    assert.equal(horarios.length, 2);
    assert.ok(horarios[1] - horarios[0] >= 1080, `Intervalo de ${horarios[1] - horarios[0]} ms.`);
  });
});

test("falhas no Open Library", async (t) => {
  await t.test("falha na primeira consulta é informada", async () => {
    const { app, consultas } = cenario(new Error("rede"));
    await assert.rejects(app.buscarEdicoesDeCapa("A", sinal()));
    assert.equal(consultas.length, 1);
  });
  await t.test("primeira vazia e falha na segunda é informada", async () => {
    const { app } = cenario(resposta(), new Error("rede"));
    await assert.rejects(app.buscarEdicoesDeCapa("A", sinal()));
  });
  await t.test("falha parcial mantém o que achou e não guarda o resultado", async () => {
    const { app, consultas } = cenario(resposta(edicao("A, Vol. 2")), new Error("rede"), resposta(edicao("A, Vol. 1")));
    assert.equal((await app.buscarEdicoesDeCapa("A", sinal()))[0].volume, 2);
    assert.equal((await app.buscarEdicoesDeCapa("A", sinal()))[0].volume, 1);
    assert.equal(consultas.length, 3);
  });
  await t.test("volume deduzido continua disponível se a segunda falhar", async () => {
    const { app } = cenario(resposta(edicao("A 1")), new Error("rede"));
    assert.equal((await app.buscarEdicoesDeCapa("A", sinal()))[0].volumeInferido, true);
  });
  await t.test("erro HTTP é informado", async () => {
    const { app } = cenario({ ok: false });
    await assert.rejects(app.buscarEdicoesDeCapa("A", sinal()));
  });
  await t.test("resposta malformada não interrompe a busca", async () => {
    const malformada = { ok: true, json: async () => ({ docs: [null, {}, { editions: { docs: [null, { title: 5 }] } }] }) };
    const { app } = cenario(malformada, resposta());
    assert.equal((await app.buscarEdicoesDeCapa("A", sinal())).length, 0);
  });
  await t.test("cancelamento entre as consultas interrompe a busca", async () => {
    const controle = new AbortController();
    const app = carregar(async () => {
      controle.abort();
      return resposta(edicao("A, Vol. 2"));
    });
    await assert.rejects(app.buscarEdicoesDeCapa("A", controle.signal));
  });
});

test("títulos alternativos do Kitsu", async (t) => {
  /** @param {string} canonicalTitle @param {Record<string, unknown>} [dados] */
  const registro = (canonicalTitle, dados) => ({ attributes: { canonicalTitle, subtype: "manga", ...dados } });
  const app = carregar();
  await t.test("encontra pelo título em inglês", () => {
    const obra = app.obraDoKitsu(registro("Kokou no Hito", { titles: { en: "The Climber", en_jp: null } }));
    assert.equal(app.tituloCorrespondente(obra, "the climber"), "The Climber");
  });
  await t.test("título abreviado apenas parecido não coincide", () => {
    const obra = app.obraDoKitsu(registro("Climber Retsuden", { abbreviatedTitles: ["The Climber's Saga"] }));
    assert.equal(app.tituloCorrespondente(obra, "The Climber"), undefined);
  });
  /** @type {[string, Record<string, unknown>][]} */
  const incompletos = [
    ["ausentes", {}],
    ["nulos", { titles: null, abbreviatedTitles: null }],
    ["de outro tipo", { titles: { en: 3, x: "" }, abbreviatedTitles: { a: 1 } }],
  ];
  for (const [nome, dados] of incompletos) {
    await t.test(`títulos alternativos ${nome} não causam erro`, () => {
      const obra = app.obraDoKitsu(registro("Kokou no Hito", dados));
      assert.equal(obra.outrosTitulos.length, 0);
      assert.equal(app.tituloCorrespondente(obra, "Outra"), undefined);
    });
  }
  await t.test("a obra que coincide vem antes das parecidas", async () => {
    const dados = [
      registro("Kitsune Spirit", { titles: { en: "The Mountain Climber" } }),
      registro("Kokou no Hito", { titles: { en: "The Climber" } }),
    ];
    const kitsu = carregar(async () => ({ ok: true, json: async () => ({ data: dados }) }));
    const obras = await kitsu.buscarObrasKitsu("The Climber", sinal());
    assert.equal(obras[0].title, "Kokou no Hito");
  });
});
