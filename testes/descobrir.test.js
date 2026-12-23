// @ts-check
"use strict";

// Testes da busca por nomes brasileiros e da janela "Descobrir", com as fontes simuladas e obras fictícias.
// Execute na pasta do projeto: node --test

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createContext, runInContext } = require("node:vm");

const [codigoApp, codigoCapas, codigoContagens, pagina, estilo] = ["app.js", "capas.js", "contagens.js", "index.html", "estilo.css"]
  .map((nome) => readFileSync(join(__dirname, "..", nome), "utf8").replaceAll("\r\n", "\n"));
// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const constantes = ["publicacoes", "situacoesLeitura", "unidadesProgresso", "ordemAlfabetica", "obrasPorLista", "anoPassado", "maximoDeBases", "listasDeDescobrir"].map((nome) => {
  const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
  assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
  return trecho[0];
});
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];

/** @typedef {Record<string, any>} Dados */
/** @typedef {(endereco: URL, opcoes: Dados) => any} Responder dados da resposta, ou um erro lançado */

const respirar = async () => { for (let i = 0; i < 5; i += 1) await new Promise((resolver) => setImmediate(resolver)); };
/** Compara sem o protótipo, que muda entre o teste e o ambiente isolado. @param {unknown} obtido @param {unknown} esperado @param {string} [nome] */
const igual = (obtido, esperado, nome) => assert.deepEqual(JSON.parse(JSON.stringify(obtido ?? null)), esperado, nome);

/** Obra como a Kitsu a entrega. @param {number} id @param {string} titulo @param {Dados} [attributes] @returns {Dados} */
const naKitsu = (id, titulo, attributes = {}) => ({ id: String(id), attributes: {
  canonicalTitle: titulo, titles: {}, abbreviatedTitles: [], subtype: "manga", startDate: "1999-05-01", status: "finished", averageRating: "80.12",
  volumeCount: 3, chapterCount: 30, updatedAt: "2026-01-02T03:04:05.000Z",
  posterImage: { medium: `https://media.kitsu.app/manga/${id}/capa.jpeg` }, ...attributes,
} });
/** Título como a MangaBaka o entrega. @param {string} title @param {string} [language] @param {Dados} [dados] */
const nome = (title, language = "en", dados = {}) => ({ title, language, traits: ["official"], is_primary: true, note: null, ...dados });
/** Obra como a MangaBaka a entrega. @param {number | null} codigo na Kitsu @param {Dados[]} [titles] @param {Dados} [dados] */
const naMangaBaka = (codigo, titles = [], dados = {}) => ({ id: 900 + Number(codigo), type: "manga", titles, rating: 91.4567, source: { kitsu: { id: codigo } }, ...dados });
const fora = (/** @type {number} */ status = 503) => { throw Object.assign(new Error("fora do ar"), { status }); };

/**
 * App com as fontes nas mãos do teste.
 * @param {{mangaBaka?: Responder, busca?: Responder, codigos?: Responder, lista?: Responder}} [fontes] a Kitsu responde por título, por código e por lista
 * @param {Dados} [ambiente]
 */
function carregarApp({ mangaBaka = () => fora(), busca = () => fora(), codigos = () => fora(), lista = () => fora() } = {}, ambiente = {}) {
  /** @type {{fonte: string, caminho: string, parametros: Dados, opcoes: Dados}[]} */
  const pedidos = [];
  /** @type {number[]} */
  const prazos = [];
  /** @type {Map<number, () => void>} */
  const vencer = new Map();
  const fetch = async (/** @type {URL} */ endereco, /** @type {Dados} */ opcoes) => {
    const parametros = Object.fromEntries(endereco.searchParams);
    // As sugestões repetem `series`, uma por obra.
    if (endereco.pathname.endsWith("/mix")) parametros.series = endereco.searchParams.getAll("series").join(",");
    const fonte = { "api.mangabaka.org": "MangaBaka", "kitsu.app": "Kitsu" }[endereco.host] ?? endereco.host;
    pedidos.push({ fonte, caminho: endereco.pathname, parametros, opcoes });
    const responder = fonte === "MangaBaka" ? mangaBaka : "filter[id]" in parametros ? codigos : "filter[text]" in parametros ? busca : lista;
    try {
      const dados = await responder(endereco, opcoes);
      return { ok: true, json: async () => structuredClone(Array.isArray(dados) ? { data: dados } : dados) };
    } catch (/** @type {any} */ falha) {
      if (!falha.status) throw falha;
      return { ok: false, status: falha.status, json: async () => ({}) };
    }
  };
  const sinais = { any: AbortSignal.any.bind(AbortSignal), timeout: (/** @type {number} */ ms) => {
    const controle = new AbortController();
    prazos.push(ms);
    vencer.set(ms, () => controle.abort());
    return controle.signal;
  } };
  const contexto = createContext({ URL, URLSearchParams, AbortController, AbortSignal: sinais, structuredClone, crypto, Date, fetch, performance: { now: () => 0 }, ultimoToque: -1000 });
  for (const codigo of [codigoCapas, codigoContagens, [...constantes, ...funcoes].join("\n")]) runInContext(codigo, contexto);
  /** @type {Dados} */
  const app = Object.assign(contexto, ambiente);
  return { app, pedidos, prazos, vencer, sinal: new AbortController().signal };
}

/** Responde por código com as obras dadas. @param {Dados[]} obras @returns {Responder} */
const porCodigo = (obras) => (endereco) => endereco.searchParams.get("filter[id]")?.split(",").toReversed()
  .flatMap((codigo) => obras.find(({ id }) => id === codigo) ?? []);

// ---------- Busca por nomes brasileiros

test("CA-45: a obra achada pelo nome brasileiro vem com os dados e o título da Kitsu", async () => {
  const { app, pedidos, prazos, sinal } = carregarApp({
    mangaBaka: () => [naMangaBaka(7, [nome("Trial"), nome("Os Ensaios do Céu", "pt-br", { traits: [] }), nome("Ensaios do Céu: Luxo", "pt")]), naMangaBaka(8, [nome("Ensaios do Céu: Depois", "pt")])],
    codigos: porCodigo([naKitsu(7, "Sora no Shiken"), naKitsu(8, "Sora no Shiken: Ato")]),
    busca: () => [naKitsu(50, "Nada a Ver")],
  });
  const { obras, semNomesBrasileiros } = await app.buscarObras("ensaios do ceu", sinal);
  igual(obras.map((/** @type {Dados} */ obra) => [obra.id, obra.title, obra.nomeProcurado]), [["7", "Sora no Shiken", "Os Ensaios do Céu"], ["8", "Sora no Shiken: Ato", "Ensaios do Céu: Depois"]]);
  assert.equal(semNomesBrasileiros, false);
  assert.deepEqual([obras[0].volumes, obras[0].chapters, obras[0].status, obras[0].capa], [3, 30, "Complete", "https://media.kitsu.app/manga/7/capa.jpeg"]);
  const [daMangaBaka] = pedidos.filter(({ fonte }) => fonte === "MangaBaka");
  // Sem o filtro de tipo, manhwa e romance continuam sendo achados no cadastro, como antes.
  assert.deepEqual(daMangaBaka.parametros, { not_content_rating: "pornographic", q: "ensaios do ceu", limit: "8" });
  assert.deepEqual(prazos.toSorted((a, b) => a - b), [6000, 12000, 12000, 12000], "Os nomes brasileiros têm um prazo só, para não segurar a busca que já funcionava.");
});

test("CA-45: a busca junta as duas fontes sem repetir, com o título exato na frente", async (t) => {
  /** @param {Dados[]} daMangaBaka @param {Dados[]} daKitsu @param {string} termo @returns {Promise<string[]>} */
  const buscar = async (daMangaBaka, daKitsu, termo) => {
    const obras = Array.from({ length: 9 }, (_, i) => naKitsu(i + 1, `Obra ${i + 1}`));
    const { app, sinal } = carregarApp({ mangaBaka: () => daMangaBaka, codigos: porCodigo(obras), busca: () => daKitsu });
    return Array.from((await app.buscarObras(termo, sinal)).obras, (/** @type {Dados} */ { title }) => title);
  };
  await t.test("a mesma obra nas duas aparece uma vez, no lugar da MangaBaka", async () => {
    assert.deepEqual(await buscar([naMangaBaka(2), naMangaBaka(1)], [naKitsu(1, "Obra 1"), naKitsu(3, "Obra 3")], "obra"), ["Obra 2", "Obra 1", "Obra 3"]);
  });
  await t.test("a MangaBaka com dois registros da mesma obra", async () => {
    assert.deepEqual(await buscar([naMangaBaka(2), naMangaBaka(2), naMangaBaka(1)], [], "obra"), ["Obra 2", "Obra 1"]);
  });
  await t.test("título exato, também quando só a MangaBaka o conhece", async () => {
    assert.deepEqual(await buscar([naMangaBaka(1), naMangaBaka(2, [nome("Ensaio", "pt")])], [], "ENSAIO"), ["Obra 2", "Obra 1"]);
    assert.deepEqual(await buscar([naMangaBaka(1)], [naKitsu(5, "Obra")], "obra"), ["Obra", "Obra 1"]);
  });
  await t.test("achada a obra, as distantes da Kitsu não entram", async () => {
    assert.deepEqual(await buscar([naMangaBaka(1, [nome("Lobo Só", "pt")])], [naKitsu(50, "Lobo do Mar"), naKitsu(51, "Só um Lobo")], "lobo só"), ["Obra 1", "Só um Lobo"]);
  });
  await t.test("se a MangaBaka só trouxe obras distantes, as da Kitsu ficam inteiras", async () => {
    assert.deepEqual(await buscar([naMangaBaka(1)], [naKitsu(50, "Alquimista")], "alquimsta"), ["Obra 1", "Alquimista"]);
  });
  await t.test("obra sem código na Kitsu, ou que ela não devolve, fica de fora", async () => {
    assert.deepEqual(await buscar([naMangaBaka(null), naMangaBaka(777), naMangaBaka(1)], [], "obra"), ["Obra 1"]);
  });
});

test("CA-43 e CA-45: sem a MangaBaka, a busca é a de antes", async (t) => {
  const daKitsu = [naKitsu(1, "Outra"), naKitsu(2, "Ensaio")];
  /** @type {[string, Parameters<typeof carregarApp>[0], boolean][]} */
  const casos = [
    ["fora do ar", {}, true],
    ["limite de uso", { mangaBaka: () => fora(429) }, true],
    ["sem rede", { mangaBaka: () => { throw new TypeError("Failed to fetch"); } }, true],
    ["resposta sem as obras", { mangaBaka: () => ({ status: 200 }) }, true],
    ["a consulta por código falhou", { mangaBaka: () => [naMangaBaka(1)] }, true],
    ["respondeu que não achou nada", { mangaBaka: () => [] }, false],
    ["só obras sem código na Kitsu", { mangaBaka: () => [naMangaBaka(null)] }, false],
  ];
  for (const [caso, fontes, semNomes] of casos) {
    await t.test(caso, async () => {
      const { app, sinal } = carregarApp({ busca: () => daKitsu, ...fontes });
      const resposta = await app.buscarObras("Ensaio", sinal);
      igual([resposta.obras.map((/** @type {Dados} */ { title }) => title), resposta.semNomesBrasileiros], [["Ensaio", "Outra"], semNomes]);
    });
  }
  await t.test("sem a Kitsu, de onde vêm os dados, a busca falha como antes", async () => {
    const { app, sinal } = carregarApp({ mangaBaka: () => [naMangaBaka(1)], codigos: porCodigo(daKitsu) });
    await assert.rejects(app.buscarObras("Ensaio", sinal), /Fonte indisponível/);
  });
});

test("CA-45: os nomes brasileiros demoram no máximo o prazo deles, e fechar a janela interrompe tudo", async (t) => {
  /** @type {Responder} responde só quando a consulta é interrompida */
  const parada = (_endereco, { signal }) => new Promise((_resolver, recusar) => { signal.addEventListener("abort", () => recusar(new Error("interrompida"))); });
  const daKitsu = [naKitsu(2, "Ensaio")];
  for (const [caso, fontes] of /** @type {[string, Parameters<typeof carregarApp>[0]][]} */ ([
    ["na MangaBaka", { mangaBaka: parada }], ["nos dados da Kitsu", { mangaBaka: () => [naMangaBaka(1)], codigos: parada }],
  ])) {
    await t.test(`parou ${caso}: o prazo vence, e fica a busca da Kitsu`, async () => {
      const { app, vencer, sinal } = carregarApp({ busca: () => daKitsu, ...fontes });
      const busca = app.buscarObras("Ensaio", sinal);
      await respirar();
      const vence = vencer.get(6000);
      assert.ok(vence, "Sem o prazo, a busca esperaria para sempre.");
      vence();
      const { obras, semNomesBrasileiros } = await busca;
      igual([obras.map((/** @type {Dados} */ { title }) => title), semNomesBrasileiros], [["Ensaio"], true]);
    });
    await t.test(`parou ${caso}: a pessoa fecha a janela`, async () => {
      const controle = new AbortController();
      const { app, pedidos } = carregarApp({ busca: () => daKitsu, ...fontes });
      const busca = app.buscarObras("Ensaio", controle.signal);
      await respirar();
      controle.abort();
      assert.ok(pedidos.every(({ opcoes }) => opcoes.signal.aborted));
      await busca;
    });
  }
});

test("o nome em português só aparece quando ajuda a reconhecer a obra", () => {
  const { app } = carregarApp();
  const procurar = (/** @type {string[]} */ emPortugues, termo = "Ensaio", title = "Shiken") => app.nomeProcurado({ title, emPortugues }, termo);
  assert.equal(procurar(["O Grande Ensaio Geral", "Ensaio Geral"]), "Ensaio Geral", "O mais próximo do que foi digitado.");
  assert.equal(procurar(["Prova"]), "");
  assert.equal(procurar(["ENSAIO!"], "ensaio", "Ensaio"), "", "Igual ao título, não se repete.");
  assert.equal(procurar(["Prova"], "!!"), "", "Só pontuação não procura nada.");
  assert.equal(procurar([]), "");
});

test("um registro estranho da MangaBaka não derruba a busca", () => {
  const { app } = carregarApp();
  for (const registro of [null, undefined, 3, {}, { source: null }, naMangaBaka(null), naMangaBaka(0), naMangaBaka(-1), naMangaBaka(1.5), { source: { kitsu: { id: "abc" } } }, { source: { kitsu: { id: "1,2" } } }]) {
    assert.equal(app.lerRegistroDaMangaBaka(registro, 0), null, JSON.stringify(registro));
  }
  igual(app.lerRegistroDaMangaBaka({ source: { kitsu: { id: "12" } }, titles: "x", rating: "nada" }, 4), { codigo: "12", indice: 4, nomes: [], emPortugues: [], noBrasil: "", nota: null });
  const titles = [null, { title: 3 }, nome("  "), nome("Século Meninos", "pt-br", { traits: [] }), nome("Sem marcas", "pt-br", { traits: null }), nome("Portugal", "pt"), nome("Edição de Luxo", "pt-br", { is_primary: false }), nome("Oficial", "pt-br"), nome("Ptolomeu", "ptx")];
  const lido = app.lerRegistroDaMangaBaka(naMangaBaka(1, /** @type {Dados[]} */ (titles)), 0);
  assert.equal(lido.noBrasil, "Oficial", "Só vale o nome marcado como oficial do Brasil, e o principal na frente.");
  igual(lido.emPortugues, ["Século Meninos", "Sem marcas", "Portugal", "Edição de Luxo", "Oficial"]);
  igual(lido.nomes, ["Século Meninos", "Sem marcas", "Portugal", "Edição de Luxo", "Oficial", "Ptolomeu"]);
});

test("uma resposta sem a lista de obras é tratada como falha da fonte", async () => {
  for (const dados of [{}, { data: null }, { data: { id: 1 } }]) {
    const { app, sinal } = carregarApp({ busca: () => dados });
    await assert.rejects(app.buscarObrasKitsu("Ensaio", sinal), /Resposta inválida/);
  }
});

test("a média da fonte só vale entre 0 e 100", () => {
  const { app } = carregarApp();
  igual([91.49, "84.92", 100, 0, "", null, undefined, -3, 101, "nada", NaN].map((valor) => app.notaDaFonte(valor)), [91.49, 84.92, 100, null, null, null, null, null, null, null, null]);
});

// ---------- Listas

test("CA-42: as listas pedem só mangás, na ordem da MangaBaka, e completam com a Kitsu", async () => {
  const { app, pedidos, sinal } = carregarApp({
    mangaBaka: () => ({ data: [naMangaBaka(3, [nome("Três", "pt-br")]), naMangaBaka(null), naMangaBaka(1), naMangaBaka(3)], pagination: { next: "https://api.mangabaka.org/x" } }),
    codigos: porCodigo([naKitsu(1, "Um"), naKitsu(3, "San")]),
  });
  const { obras, fonte, temMais } = await app.listarObras("avaliados", 2, "MangaBaka", sinal);
  igual(obras.map((/** @type {Dados} */ obra) => [obra.posicao, obra.title, obra.noBrasil, obra.nota]), [[21, "San", "Três", 91.4567], [23, "Um", "", 91.4567]]);
  assert.deepEqual([fonte, temMais], ["MangaBaka", true]);
  assert.deepEqual(pedidos.map(({ parametros }) => parametros), [
    { not_content_rating: "pornographic", type: "manga", sort_by: "score_desc", limit: "20", page: "2" },
    { "filter[id]": "3,1", "page[limit]": "2" },
  ]);
  for (const { opcoes } of pedidos) assert.deepEqual([opcoes.credentials, opcoes.referrerPolicy, opcoes.body, opcoes.headers], ["omit", "no-referrer", undefined, undefined]);
  await app.listarObras("populares", 1, "", sinal);
  assert.equal(pedidos.at(-2)?.parametros.sort_by, "popularity_asc");
});

test("CA-43: sem a MangaBaka, a primeira página vem da Kitsu, também só com mangás", async (t) => {
  /** @type {[string, Responder][]} */
  const casos = [
    ["fora do ar", () => fora()], ["limite de uso", () => fora(429)], ["sem as obras", () => ({})],
    ["vazia", () => []], ["mudou de formato", () => [{ id: 1 }, { id: 2 }]],
  ];
  for (const [caso, mangaBaka] of casos) {
    await t.test(caso, async () => {
      const { app, pedidos, sinal } = carregarApp({ mangaBaka, lista: () => ({ data: [naKitsu(1, "Um"), { id: "2" }, naKitsu(3, "Três")], links: { next: "https://kitsu.app/x" } }) });
      const { obras, fonte, temMais } = await app.listarObras("avaliados", 1, "", sinal);
      igual([obras.map((/** @type {Dados} */ obra) => [obra.posicao, obra.title, obra.nota]), fonte, temMais], [[[1, "Um", 80.12], [3, "Três", 80.12]], "Kitsu", true]);
      assert.deepEqual(pedidos.at(-1)?.parametros, { "filter[subtype]": "manga", sort: "ratingRank", "filter[user_count]": "5000..", "page[limit]": "20", "page[offset]": "0" });
    });
  }
});

test("CA-43: uma lista não troca de fonte no meio", async (t) => {
  await t.test("a da MangaBaka que falha na segunda página avisa, em vez de misturar", async () => {
    const { app, pedidos, sinal } = carregarApp({ lista: () => [naKitsu(1, "Um")] });
    await assert.rejects(app.listarObras("populares", 2, "MangaBaka", sinal), /Fonte indisponível/);
    assert.deepEqual(pedidos.map(({ fonte }) => fonte), ["MangaBaka"]);
  });
  await t.test("a da Kitsu continua na Kitsu, na posição certa", async () => {
    const { app, pedidos, sinal } = carregarApp({ mangaBaka: () => [naMangaBaka(1)], lista: () => ({ data: [naKitsu(9, "Nove")], links: {} }) });
    const { obras, temMais } = await app.listarObras("populares", 3, "Kitsu", sinal);
    igual([obras[0].posicao, temMais, pedidos.map(({ fonte }) => fonte), pedidos[0].parametros["page[offset]"], pedidos[0].parametros.sort], [41, false, ["Kitsu"], "40", "popularityRank"]);
  });
  await t.test("a janela fechada no meio não consulta a reserva", async () => {
    const controle = new AbortController();
    const { app, pedidos } = carregarApp({ mangaBaka: () => { controle.abort(); throw new Error("interrompida"); }, lista: () => [naKitsu(1, "Um")] });
    await assert.rejects(app.listarObras("populares", 1, "", controle.signal), /interrompida/);
    assert.equal(pedidos.length, 1);
  });
  await t.test("a última página da MangaBaka pode não trazer obra nenhuma", async () => {
    const { app, sinal } = carregarApp({ mangaBaka: () => ({ data: [], pagination: { next: null } }) });
    igual(await app.listarObras("populares", 9, "MangaBaka", sinal), { obras: [], fonte: "MangaBaka", temMais: false });
  });
});

// ---------- Janela

/** Elemento fictício, com o mínimo da página que a janela usa. */
class Elemento {
  /** @param {string} [tag] */
  constructor(tag = "") {
    this.tag = tag;
    /** @type {any[]} */
    this.children = [];
    /** @type {any} */
    this.dataset = {};
    /** @type {Record<string, string>} */
    this.atributos = {};
    /** @type {Record<string, Function[]>} */
    this.ouvintes = {};
    /** @type {any} */
    this.pai = null;
    this.hidden = false;
    this.open = false;
    this.texto = "";
    this.scrollTop = 50;
    this.ariaLabel = "";
  }

  get textContent() { return this.texto + this.children.map((filho) => filho.textContent).join(""); }
  set textContent(texto) { for (const filho of this.children) filho.pai = null; this.children = []; this.texto = texto; }
  get lastElementChild() { return this.children.at(-1); }
  get isConnected() { return !!this.pai; }
  /** @param {any[]} filhos */
  append(...filhos) { for (const filho of filhos) { filho.pai = this; this.children.push(filho); } }
  /** @param {any[]} filhos */
  replaceChildren(...filhos) { this.textContent = ""; this.append(...filhos); }
  /** @param {any} outro */
  replaceWith(outro) { outro.pai = this.pai; this.pai.children[this.pai.children.indexOf(this)] = outro; this.pai = null; }
  /** @param {string} atributo @param {string} valor */
  setAttribute(atributo, valor) { this.atributos[atributo] = valor; }
  /** @param {string} tipo @param {Function} acao */
  addEventListener(tipo, acao) { (this.ouvintes[tipo] ??= []).push(acao); }
  /** @param {string} tipo @param {number} [timeStamp] */
  acionar(tipo, timeStamp = 1e6) { for (const acao of this.ouvintes[tipo] ?? []) acao({ currentTarget: this, timeStamp, preventDefault() {} }); }
  showModal() { this.open = true; }
  close() { this.open = false; this.acionar("close"); }
  focus() { Elemento.emFoco = this; }
}
/** @type {any} */
Elemento.emFoco = null;

/** @param {number} pagina @param {number} [quantidade] @returns {Dados} página fictícia das listas */
const paginaFicticia = (pagina, quantidade = 2) => ({
  obras: Array.from({ length: quantidade }, (_, i) => {
    const numero = (pagina - 1) * quantidade + i + 1;
    return { id: String(numero), title: `Obra ${numero}`, outrosTitulos: [`Work ${numero}`, "!!!"], inicio: "1999-05-01", status: "Complete", nota: 91.4567, posicao: numero, noBrasil: "" };
  }),
  fonte: "MangaBaka", temMais: true,
});

/**
 * @param {(nome: string, pagina: number, fonte: string, sinal: AbortSignal) => any} listarObras @param {(string | Dados)[]} [colecao] títulos ou obras salvas
 * @param {Dados} [fontes] `codigoNaMangaBaka` e `listarSugestoes`, de que "Para você" depende
 */
function abrirJanela(listarObras, colecao = [], fontes = {}) {
  /** @type {Map<string, any>} */
  const elementos = new Map();
  const naPagina = (/** @type {string} */ seletor) => elementos.get(seletor) ?? elementos.set(seletor, new Elemento()).get(seletor);
  const abas = [...pagina.matchAll(/data-aba="(\w+)"/g)].map(([, aba]) => Object.assign(new Elemento("button"), { dataset: { aba } }));
  naPagina("#abas-descobrir").append(...abas);
  naPagina("#mais-obras").hidden = true;
  /** @type {[string, number, string][]} */
  const pedidos = [];
  /** @type {AbortSignal[]} */
  const sinais = [];
  /** @type {Dados[]} */
  const escolhidas = [];
  let agora = 1000;
  Elemento.emFoco = null;
  const { app } = carregarApp({}, {
    document: { querySelector: naPagina, createElement: (/** @type {string} */ tag) => new Elemento(tag), get activeElement() { return Elemento.emFoco; } },
    botaoDescobrir: naPagina("#abrir-descobrir"), dialogoAdicionar: naPagina("#dialog-adicionar"), podeSalvar: true, importando: false, colecaoEmPrevia: null,
    colecaoSalva: { mangas: colecao.map((obra, i) => (typeof obra === "string" ? { id: `id-${i}`, titulo: obra } : { id: `id-${i}`, ...obra })) },
    Date: class extends Date { static now() { return agora; } }, ...fontes,
    abrirCadastro: (/** @type {Dados} */ obra) => { escolhidas.push(obra); naPagina("#dialog-adicionar").open = true; },
    listarObras: async (/** @type {string} */ lista, /** @type {number} */ numero, /** @type {string} */ fonte, /** @type {AbortSignal} */ sinal) => {
      pedidos.push([lista, numero, fonte]);
      sinais.push(sinal);
      return listarObras(lista, numero, fonte, sinal);
    },
  });
  app.configurarDescobrir();
  const cartoes = () => naPagina("#obras-descobrir").children;
  return {
    app, abas, naPagina, pedidos, sinais, escolhidas, cartoes, dialogo: naPagina("#dialog-descobrir"), mais: naPagina("#mais-obras"),
    async abrir() { naPagina("#abrir-descobrir").acionar("click"); await respirar(); },
    async trocar(/** @type {string} */ nome) { abas.find(({ dataset }) => dataset.aba === nome)?.acionar("click"); await respirar(); },
    async buscar() { naPagina("#form-sugestoes").acionar("submit"); await respirar(); },
    /** @returns {string[]} */
    bases: () => naPagina("#obras-escolhidas").children.map((/** @type {any} */ item) => item.textContent),
    /** @param {string} titulo */
    tirar(titulo) { naPagina("#obras-escolhidas").children.find((/** @type {any} */ item) => item.textContent === titulo).lastElementChild.acionar("click"); },
    /** @param {string} titulo */
    acrescentar(titulo) {
      const lista = naPagina("#acrescentar-obra");
      lista.value = lista.children.find((/** @type {any} */ opcao) => opcao.textContent === titulo)?.value;
      naPagina("#confirmar-acrescentar").acionar("click");
    },
    async pedirMais() { naPagina("#mais-obras").acionar("click"); await respirar(); },
    fechar: () => naPagina("#dialog-descobrir").close(),
    passar: (/** @type {number} */ ms) => { agora += ms; },
    /** @returns {string[]} */
    titulos: () => cartoes().map((/** @type {any} */ item) => item.children[1].textContent),
    acoes: () => cartoes().map((/** @type {any} */ item) => item.lastElementChild.textContent),
    estado: () => naPagina("#estado-descobrir").textContent,
    explicacao: () => naPagina("#explicacao-descobrir").textContent,
    /** Salva a obra pela janela de cadastro. @param {string} titulo */
    salvar(titulo) { app.colecaoSalva = { mangas: [...app.colecaoSalva.mangas, { titulo }] }; naPagina("#dialog-adicionar").close(); },
  };
}

test("CA-42: nada é consultado antes de abrir, e cada lista só na primeira vez em que aparece", async () => {
  const janela = abrirJanela((_lista, numero) => paginaFicticia(numero));
  await respirar();
  assert.deepEqual(janela.pedidos, []);
  await janela.abrir();
  assert.deepEqual(janela.pedidos, [["populares", 1, ""]]);
  assert.equal(janela.dialogo.open, true);
  assert.deepEqual([janela.titulos(), janela.estado(), janela.mais.hidden, janela.mais.textContent], [["1. Obra 1", "2. Obra 2"], "2 obras", false, "Ver mais"]);
  assert.match(janela.explicacao(), /segundo a MangaBaka/);
  await janela.trocar("lancamentos");
  assert.equal(janela.pedidos.length, 1, "Os links não consultam nada.");
  assert.deepEqual([janela.naPagina("#lancamentos-brasil").hidden, janela.naPagina("#obras-descobrir").hidden, janela.naPagina("#credito-descobrir").hidden, janela.mais.hidden, janela.estado()], [false, true, true, true, ""]);
  await janela.trocar("avaliados");
  assert.deepEqual(janela.pedidos.at(-1), ["avaliados", 1, ""]);
  assert.match(janela.cartoes()[0].textContent, /91,5 de 100 · 1999Quero ler$/);
  assert.deepEqual(janela.abas.map((/** @type {any} */ aba) => aba.atributos["aria-pressed"]), ["false", "true", "false", "false", "false"]);
  janela.dialogo.scrollTop = 900;
  await janela.trocar("populares");
  assert.equal(janela.dialogo.scrollTop, 0);
  assert.match(janela.cartoes()[0].textContent, /Obra 11999 · ConcluídaQuero ler$/, "A posição de popularidade não é uma nota.");
  janela.fechar();
  await janela.abrir();
  assert.equal(janela.pedidos.length, 2, "O que já veio não é pedido de novo.");
});

test("Ver mais acrescenta sem repetir obra, e o teclado segue pelas novas", async () => {
  const janela = abrirJanela((_lista, numero) => ({
    ...paginaFicticia(numero), temMais: numero < 3, obras: [...paginaFicticia(numero).obras, ...(numero === 2 ? paginaFicticia(1).obras : [])],
  }));
  await janela.abrir();
  janela.mais.focus();
  janela.mais.acionar("click");
  janela.mais.acionar("click");
  assert.equal(janela.estado(), "Buscando obras…");
  await respirar();
  assert.deepEqual(janela.pedidos.slice(1), [["populares", 2, "MangaBaka"]], "Dois cliques seguidos pedem uma página só.");
  assert.equal(janela.titulos().length, 4);
  assert.equal(Elemento.emFoco, janela.cartoes()[2].lastElementChild);
  Elemento.emFoco = null;
  await janela.pedirMais();
  assert.deepEqual([janela.titulos().length, janela.mais.hidden, Elemento.emFoco], [6, true, null]);
});

test("CA-43: a falha é dita na tela, mantém o que já veio e dá para tentar de novo", async () => {
  let cair = true;
  const janela = abrirJanela((_lista, numero) => { if (cair) throw new Error("sem rede"); return paginaFicticia(numero); });
  await janela.abrir();
  assert.deepEqual([janela.titulos(), janela.mais.hidden, janela.mais.textContent], [[], false, "Tentar de novo"]);
  assert.match(janela.estado(), /^Não foi possível buscar as obras\. Confira a internet/);
  cair = false;
  await janela.pedirMais();
  assert.deepEqual([janela.titulos().length, janela.mais.textContent], [2, "Ver mais"]);
  cair = true;
  await janela.pedirMais();
  assert.deepEqual([janela.titulos().length, janela.mais.textContent], [2, "Tentar de novo"]);
  cair = false;
  await janela.pedirMais();
  assert.deepEqual([janela.titulos().length, janela.pedidos.at(-1)], [4, ["populares", 2, "MangaBaka"]]);
});

test("CA-43: a reserva é identificada, e a MangaBaka volta a ser consultada na próxima abertura", async () => {
  let fonte = "Kitsu";
  const janela = abrirJanela((_lista, numero) => ({ ...paginaFicticia(numero), fonte }));
  await janela.abrir();
  assert.match(janela.explicacao(), /^A MangaBaka não respondeu\. Esta é a lista da Kitsu/);
  await janela.trocar("avaliados");
  assert.match(janela.explicacao(), /^A MangaBaka não respondeu\..*5 mil leitores/);
  janela.fechar();
  fonte = "MangaBaka";
  await janela.abrir();
  assert.deepEqual(janela.pedidos.at(-1), ["avaliados", 1, ""]);
  assert.match(janela.explicacao(), /calculada pela MangaBaka/);
});

test("uma lista de mais de um dia é buscada de novo", async () => {
  const janela = abrirJanela((_lista, numero) => paginaFicticia(numero));
  await janela.abrir();
  janela.fechar();
  janela.passar(24 * 60 * 60 * 1000);
  await janela.abrir();
  assert.equal(janela.pedidos.length, 1);
  janela.fechar();
  janela.passar(1);
  await janela.abrir();
  assert.equal(janela.pedidos.length, 2);
  assert.equal(janela.titulos().length, 2);
});

test("resposta que chega tarde não aparece na lista errada nem depois de fechar", async (t) => {
  await t.test("trocou de aba durante a busca", async () => {
    /** @type {Record<string, Function>} */
    const responder = {};
    const janela = abrirJanela((lista) => new Promise((resolver) => { responder[lista] = resolver; }));
    await janela.abrir();
    await janela.trocar("avaliados");
    responder.populares(paginaFicticia(1));
    await respirar();
    assert.deepEqual([janela.titulos(), janela.estado()], [[], "Buscando obras…"]);
    responder.avaliados(paginaFicticia(5));
    await respirar();
    assert.deepEqual(janela.titulos(), ["9. Obra 9", "10. Obra 10"]);
    assert.match(janela.cartoes()[0].textContent, /de 100/);
    await janela.trocar("populares");
    assert.deepEqual([janela.titulos(), janela.pedidos.length], [["1. Obra 1", "2. Obra 2"], 2]);
    assert.doesNotMatch(janela.cartoes()[0].textContent, /de 100/, "O cartão segue a lista dele, não a aba da vez.");
  });
  await t.test("fechou e abriu durante a busca", async () => {
    /** @type {Function[]} */
    const respostas = [];
    const janela = abrirJanela(() => new Promise((resolver) => { respostas.push(resolver); }));
    await janela.abrir();
    janela.fechar();
    assert.equal(janela.sinais[0].aborted, true, "A consulta é interrompida.");
    await janela.abrir();
    assert.equal(janela.pedidos.length, 2);
    respostas[0](paginaFicticia(1));
    await respirar();
    assert.deepEqual([janela.titulos(), janela.estado()], [[], "Buscando obras…"]);
    respostas[1](paginaFicticia(2));
    await respirar();
    assert.deepEqual(janela.titulos(), ["3. Obra 3", "4. Obra 4"]);
  });
  await t.test("fechou enquanto pedia mais: ao voltar, a página seguinte ainda pode ser pedida", async () => {
    let segurar = false;
    const janela = abrirJanela((_lista, numero) => (segurar ? new Promise(() => {}) : paginaFicticia(numero)));
    await janela.abrir();
    segurar = true;
    await janela.pedirMais();
    janela.fechar();
    segurar = false;
    await janela.abrir();
    assert.deepEqual([janela.titulos().length, janela.estado()], [2, "2 obras"]);
    await janela.pedirMais();
    assert.equal(janela.titulos().length, 4);
  });
  await t.test("fechou e abriu tão depressa que o aviso de fechamento chegou depois", async () => {
    /** @type {Function[]} */
    const respostas = [];
    const janela = abrirJanela(() => new Promise((resolver) => { respostas.push(resolver); }));
    await janela.abrir();
    janela.dialogo.open = false; // o navegador só avisa o fechamento no próximo quadro
    await janela.abrir();
    janela.dialogo.acionar("close");
    assert.deepEqual(janela.sinais.map(({ aborted }) => aborted), [true, false], "Só a consulta antiga é interrompida.");
    respostas[1](paginaFicticia(1));
    await respirar();
    assert.deepEqual([janela.titulos().length, janela.estado()], [2, "2 obras"]);
  });
  await t.test("a consulta interrompida ao fechar não vira erro ao voltar", async () => {
    let segurar = false;
    const janela = abrirJanela((_lista, numero, _fonte, sinal) => (segurar
      ? new Promise((_resolver, recusar) => { sinal.addEventListener("abort", () => recusar(new Error("interrompida"))); }) : paginaFicticia(numero)));
    await janela.abrir();
    segurar = true;
    await janela.pedirMais();
    janela.fechar();
    await janela.abrir();
    assert.deepEqual([janela.estado(), janela.mais.textContent], ["2 obras", "Ver mais"]);
  });
});

test("CA-44: obra da coleção aparece marcada, por qualquer um dos seus nomes", async () => {
  const janela = abrirJanela((_lista, numero) => paginaFicticia(numero, 4), ["obra 1!", "WORK 3", "Obra", "!!"]);
  await janela.abrir();
  assert.deepEqual(janela.acoes(), ["Na sua coleção", "Quero ler", "Na sua coleção", "Quero ler"]);
  const [marca, botao] = janela.cartoes().map((/** @type {any} */ item) => item.lastElementChild);
  assert.deepEqual([botao.ariaLabel, marca.tabIndex], ["Quero ler Obra 2", -1]);
  janela.fechar();
  janela.app.colecaoSalva = { mangas: [{ titulo: "Obra 2" }] };
  await janela.abrir();
  assert.deepEqual(janela.acoes(), ["Quero ler", "Na sua coleção", "Quero ler", "Quero ler"], "Removida da coleção, volta a poder ser escolhida.");
  janela.fechar();
  janela.app.colecaoSalva = { mangas: [{ titulo: "???" }] };
  await janela.abrir();
  assert.deepEqual(janela.acoes(), Array(4).fill("Quero ler"), "Um título só de sinais não é igual a outro.");
  janela.fechar();
  janela.app.colecaoSalva = null;
  await janela.abrir();
  assert.deepEqual(janela.acoes(), Array(4).fill("Quero ler"));
});

test("DEF-23: obra salva com os dois nomes juntos também aparece marcada", async () => {
  const obras = [["My Hero Academia", "Boku no Hero Academia"], ["Cardcaptor Sakura"], ["Boku no Hero Academia: Smash!!"]]
    .map(([title, ...outrosTitulos], i) => ({ ...paginaFicticia(1).obras[0], id: String(i), title, outrosTitulos }));
  const janela = abrirJanela(() => ({ obras, fonte: "Kitsu", temMais: false }), ["🆕 My Hero Academia (Boku no Hero Academia)", "Sakura Cardcaptor"]);
  await janela.abrir();
  assert.deepEqual(janela.acoes(), ["Na sua coleção", "Na sua coleção", "Quero ler"]);
});

test("DEF-24: se a MangaBaka cai no meio da lista, a tela não culpa a internet", async () => {
  let cair = false;
  const janela = abrirJanela((_lista, numero) => { if (cair) throw new Error("fora do ar"); return paginaFicticia(numero); });
  await janela.abrir();
  cair = true;
  await janela.pedirMais();
  assert.equal(janela.estado(), "Uma das fontes não respondeu. Confira a internet e tente de novo; se continuar, feche e abra Descobrir para refazer a lista.");
  assert.deepEqual([janela.titulos().length, janela.mais.textContent], [2, "Tentar de novo"], "O que já veio fica.");
  janela.fechar();
  cair = false;
  await janela.abrir();
  assert.deepEqual([janela.pedidos.at(-1), janela.estado(), janela.titulos().length], [["populares", 1, ""], "2 obras", 2], "Fechar e abrir refaz a lista, com a reserva à mão.");
});

test("tentar de novo pelo teclado não perde o foco, e ele segue para a primeira obra", async () => {
  let cair = true;
  /** @type {boolean[]} */
  const escondido = [];
  const janela = abrirJanela((_lista, numero) => { escondido.push(janela.mais.hidden); if (cair) throw new Error("sem rede"); return paginaFicticia(numero); });
  await janela.abrir();
  janela.mais.focus();
  cair = false;
  await janela.pedirMais();
  assert.deepEqual(escondido, [true, false], "Escondido na primeira busca; à vista enquanto tem o foco.");
  assert.equal(Elemento.emFoco, janela.cartoes()[0].lastElementChild);
});

test("CA-44: Quero ler só abre o cadastro; a marca vem depois de salvar", async () => {
  const janela = abrirJanela((_lista, numero) => paginaFicticia(numero));
  await janela.abrir();
  const botao = janela.cartoes()[1].lastElementChild;
  botao.focus();
  botao.acionar("click");
  assert.deepEqual(janela.escolhidas.map(({ title }) => title), ["Obra 2"]);
  assert.deepEqual(janela.acoes(), ["Quero ler", "Quero ler"]);
  janela.naPagina("#dialog-adicionar").close();
  assert.deepEqual([janela.acoes(), janela.estado(), Elemento.emFoco], [["Quero ler", "Quero ler"], "2 obras", botao], "Cancelar não muda nada.");
  janela.salvar("Obra 2");
  assert.deepEqual([janela.acoes(), janela.estado()], [["Quero ler", "Na sua coleção"], "Obra 2 foi adicionado à coleção."]);
  assert.equal(Elemento.emFoco, janela.cartoes()[1].lastElementChild, "O foco não se perde com o botão que saiu.");
  janela.fechar();
  Elemento.emFoco = null;
  janela.salvar("Obra 1");
  assert.equal(Elemento.emFoco, null, "Com a janela fechada, o cadastro não mexe nela.");
});

test("CA-44: obra que está nas duas listas fica marcada nas duas, e o foco segue na que está à vista", async () => {
  const janela = abrirJanela((_lista, numero) => paginaFicticia(numero));
  await janela.abrir();
  await janela.trocar("avaliados");
  janela.cartoes()[0].lastElementChild.acionar("click");
  janela.salvar("Obra 1");
  assert.equal(Elemento.emFoco, janela.cartoes()[0].lastElementChild);
  assert.deepEqual(janela.acoes(), ["Na sua coleção", "Quero ler"]);
  await janela.trocar("populares");
  assert.deepEqual(janela.acoes(), ["Na sua coleção", "Quero ler"]);
});

test("o nome oficial do Brasil aparece só quando é diferente do título", async () => {
  const [um, dois] = paginaFicticia(1).obras;
  const janela = abrirJanela(() => ({ obras: [{ ...um, noBrasil: "Obra Primeira" }, { ...dois, noBrasil: "OBRA 2!", inicio: null, status: "" }], fonte: "MangaBaka", temMais: false }));
  await janela.abrir();
  assert.match(janela.cartoes()[0].textContent, /No Brasil: Obra Primeira/);
  assert.equal(janela.cartoes()[1].textContent, "Sem capa2. Obra 2Quero ler");
  assert.equal(janela.mais.hidden, true);
});

// ---------- Novidades

test("CA-48: Novidades pede os mangás mais populares do ano passado para cá, também na reserva", async () => {
  const desde = new Date().getFullYear() - 1;
  const daMangaBaka = carregarApp({ mangaBaka: () => [naMangaBaka(1)], codigos: porCodigo([naKitsu(1, "Um")]) });
  igual((await daMangaBaka.app.listarObras("novidades", 1, "", daMangaBaka.sinal)).obras.map((/** @type {Dados} */ { title, posicao }) => [title, posicao]), [["Um", 1]]);
  assert.deepEqual([daMangaBaka.pedidos[0].caminho, daMangaBaka.pedidos[0].parametros], ["/v1/series/search", {
    not_content_rating: "pornographic", type: "manga", sort_by: "popularity_asc", published_start_date_lower: `${desde}-01-01`, limit: "20", page: "1",
  }], "Só o endereço que a MangaBaka declara estável.");
  const daKitsu = carregarApp({ lista: () => [naKitsu(1, "Um")] });
  assert.equal((await daKitsu.app.listarObras("novidades", 1, "", daKitsu.sinal)).fonte, "Kitsu");
  assert.deepEqual(daKitsu.pedidos.at(-1)?.parametros, { "filter[subtype]": "manga", sort: "popularityRank", "filter[year]": `${desde}..`, "page[limit]": "20", "page[offset]": "0" });
  let fonte = "MangaBaka";
  const janela = abrirJanela((_lista, numero) => ({ ...paginaFicticia(numero), fonte }));
  await janela.abrir();
  await janela.trocar("novidades");
  assert.deepEqual(janela.pedidos.at(-1), ["novidades", 1, ""]);
  assert.match(janela.explicacao(), new RegExp(`de ${desde} para cá.*segundo a MangaBaka`));
  assert.doesNotMatch(janela.cartoes()[0].textContent, /de 100/);
  janela.fechar();
  fonte = "Kitsu";
  janela.passar(2 * 24 * 60 * 60 * 1000);
  await janela.abrir();
  assert.match(janela.explicacao(), new RegExp(`^A MangaBaka não respondeu\\. Esta é a lista da Kitsu.*de ${desde} para cá`));
});

// ---------- Para você

/** @param {string} titulo @param {Dados} [dados] @returns {Dados} obra da coleção */
const salva = (titulo, dados = {}) => ({ titulo, situacao: "Próximos", ...dados });
/** @param {string[]} titulos @returns {Dados[]} sugestões já com os dados da Kitsu */
const sugeridas = (...titulos) => titulos.map((title) => ({ id: title, title, outrosTitulos: [`${title} em inglês`], inicio: "2001-01-01", status: "Complete", nota: 80, noBrasil: "" }));

/**
 * Janela já em "Para você", com as fontes anotadas.
 * @param {Dados[]} colecao @param {(pagina: number, codigos: number[]) => any} [responder] @param {(titulo: string) => any} [codigo]
 */
async function abrirSugestoes(colecao, responder = () => ({ obras: sugeridas("Nova"), temMais: false }), codigo = (titulo) => titulo.length) {
  /** @type {any[]} */
  const enviados = [];
  const janela = abrirJanela((_lista, numero) => paginaFicticia(numero), colecao, {
    // Como no navegador, um pedido já interrompido não chega a sair.
    codigoNaMangaBaka: async (/** @type {string} */ titulo, /** @type {AbortSignal} */ sinal) => { sinal.throwIfAborted(); enviados.push(titulo); return codigo(titulo); },
    listarSugestoes: async (/** @type {number[]} */ codigos, /** @type {number} */ numero, /** @type {AbortSignal} */ sinal) => { sinal.throwIfAborted(); enviados.push([[...codigos], numero]); return responder(numero, codigos); },
  });
  await janela.abrir();
  await janela.trocar("sugestoes");
  return { ...janela, enviados, resultado: () => janela.naPagina("#resultado-sugestoes").textContent, formulario: janela.naPagina("#form-sugestoes") };
}

test("CA-49: nada da coleção sai antes do toque, e só saem os títulos e os códigos das obras mostradas", async () => {
  const janela = await abrirSugestoes([salva("Um", { nota: 9, anotacoes: "segredo" }), salva("Dois", { nota: 8 }), salva("Fora")]);
  assert.deepEqual([janela.enviados, janela.pedidos.length, janela.formulario.hidden], [[], 1, false]);
  assert.deepEqual([janela.bases(), janela.titulos(), janela.estado(), janela.mais.hidden, janela.resultado()], [["Um", "Dois"], [], "", true, ""]);
  assert.match(janela.explicacao(), /Ao tocar em Buscar sugestões, só os títulos e os códigos delas vão para a MangaBaka\. Notas, anotações e progresso não saem do app\./);
  await janela.trocar("populares");
  assert.equal(janela.formulario.hidden, true);
  await janela.trocar("sugestoes");
  janela.fechar();
  await janela.abrir();
  assert.deepEqual(janela.enviados, [], "Trocar de aba ou reabrir também não envia.");
  await janela.buscar();
  assert.deepEqual(janela.enviados, ["Um", "Dois", [[2, 4], 1]]);
  assert.deepEqual([janela.titulos(), janela.estado(), janela.resultado()], [["Nova"], "1 obra", "Parecidos com Um e Dois."], "Sem posição no título.");
});

test("CA-49: o pedido de sugestões leva só os códigos, sem cookies nem o endereço da página", async () => {
  const { app, pedidos, sinal } = carregarApp({
    mangaBaka: () => ({ data: [{ score: 1, series: naMangaBaka(3, [nome("Três", "pt-br")]) }, { series: null }, null, { series: naMangaBaka(null) }, { series: naMangaBaka(1) }], pagination: { next: "x" } }),
    codigos: porCodigo([naKitsu(1, "Um"), naKitsu(3, "San")]),
  });
  const { obras, temMais } = await app.listarSugestoes([1692, 1566], 2, sinal);
  igual(obras.map((/** @type {Dados} */ { title, noBrasil, posicao = null }) => [title, noBrasil, posicao]), [["San", "Três", null], ["Um", "", null]]);
  assert.equal(temMais, true);
  assert.deepEqual([pedidos[0].caminho, pedidos[0].parametros], ["/v2/series/mix", { not_content_rating: "pornographic", type: "manga", limit: "20", page: "2", series: "1692,1566" }]);
  for (const { opcoes } of pedidos) assert.deepEqual([opcoes.credentials, opcoes.referrerPolicy, opcoes.body, opcoes.headers], ["omit", "no-referrer", undefined, undefined]);
});

test("CA-49: a obra só é reconhecida por um nome igual, e o mangá vem antes de homônimos", async (t) => {
  /** @param {string} titulo @param {any[]} registros */
  const procurar = async (titulo, registros) => {
    const { app, pedidos, sinal } = carregarApp({ mangaBaka: () => registros });
    return { codigo: await app.codigoNaMangaBaka(titulo, sinal), pedidos };
  };
  const obra = (/** @type {any} */ id, /** @type {string} */ type, /** @type {Dados[]} */ ...titles) => ({ id, type, titles, source: {} });
  await t.test("nome igual em qualquer idioma, sem pontuação nem acento", async () => {
    const { codigo, pedidos } = await procurar("Ensaios do Céu!", [obra(5, "manga", nome("Ensaios do Céu: Depois")), obra(6, "manga", nome("Trial"), nome("ENSAIOS DO CEU", "pt-br"))]);
    assert.equal(codigo, 6, "Não precisa de código na Kitsu.");
    assert.deepEqual([pedidos.length, pedidos[0].caminho, pedidos[0].parametros], [1, "/v1/series/search", { not_content_rating: "pornographic", q: "Ensaios do Céu!", limit: "5" }]);
  });
  await t.test("homônimos", async () => {
    const [romance, manhwa, manga] = [obra(1, "novel", nome("Ensaio")), obra(2, "manhwa", nome("Ensaio")), obra(3, "manga", nome("Ensaio"))];
    assert.deepEqual([(await procurar("Ensaio", [romance, manhwa, manga])).codigo, (await procurar("Ensaio", [romance, manhwa])).codigo, (await procurar("Ensaio", [romance])).codigo], [3, 2, 1]);
  });
  await t.test("parecida, sem resposta ou com registro estranho não vale", async () => {
    for (const registros of [[], [obra(1, "manga", nome("Ensaio 2"))], [null, 3, {}, obra("7", "manga", nome("Ensaio")), obra(0, "manga", nome("Ensaio")), { id: 9, titles: "Ensaio" }]]) {
      assert.equal((await procurar("Ensaio", registros)).codigo, null);
    }
  });
  await t.test("título com dois nomes ou etiqueta é procurado como na busca de capas; só sinais não é procurado", async () => {
    assert.equal((await procurar("My Hero Academia (Boku no Hero Academia) 🆕", [])).pedidos[0].parametros.q, "My Hero Academia");
    assert.deepEqual([(await procurar("?!", [])).codigo, (await procurar("?!", [])).pedidos.length], [null, 0]);
  });
});

test("CA-50: a proposta traz as maiores notas e depois as leituras mais recentes, no máximo cinco", () => {
  const { app } = carregarApp();
  const propor = (/** @type {Dados[]} */ mangas) => Array.from(app.obrasParaSugerir(mangas), (/** @type {Dados} */ { titulo }) => titulo);
  const lida = (/** @type {string} */ titulo, /** @type {string} */ conclusao, dados = {}) => salva(titulo, { situacao: "Já li", conclusao, ...dados });
  assert.deepEqual(propor([]), []);
  assert.deepEqual(propor([salva("Quero ler"), salva("Prioridade", { situacao: "Prioridade" }), lida("Não gostei", "2026-01-01", { nota: 3 }), lida("Zero", "2026-01-01", { nota: 0 })]), []);
  assert.deepEqual(propor([lida("Antiga", "2020-01-01"), lida("Sem data", ""), lida("Nova", "15/03/2026"), salva("Lendo", { situacao: "Lendo", inicioPessoal: "2026-05-01" }), lida("Sete", "", { nota: 7 }), lida("Seis e meio", "2026-06-01", { nota: 6.5 }), lida("Dez", "", { nota: 10 })]),
    ["Dez", "Sete", "Lendo", "Nova", "Antiga"]);
  assert.deepEqual(propor([lida("Um", "2024-01-01", { nota: 9 }), lida("Dois", "2025-01-01", { nota: 9 }), lida("Três", "", { nota: 9.5 })]), ["Três", "Dois", "Um"], "No empate, a mais recente.");
  assert.deepEqual(propor([lida("Começo", "2019-01-01", { inicio: "2018-01-01" }), lida("Fim", "2020-01-01", { inicio: "2010-01-01" })]), ["Fim", "Começo"], "Vale a data mais nova da obra.");
  const colecao = Array.from({ length: 8 }, (_, i) => salva(`Nota ${i}`, { nota: 8 }));
  const antes = JSON.stringify(colecao);
  assert.equal(propor(colecao).length, 5);
  assert.equal(JSON.stringify(colecao), antes);
});

test("CA-50: a pessoa troca as obras, e a escolha dela vale até a página fechar", async () => {
  const colecao = [...["A1", "A2", "A3", "A4", "A5"].map((titulo) => salva(titulo, { nota: 9 })), salva("Zebra"), salva("Água")];
  const janela = await abrirSugestoes(colecao);
  const campo = janela.naPagina("#campo-acrescentar");
  assert.deepEqual([janela.bases(), campo.hidden], [["A1", "A2", "A3", "A4", "A5"], true], "Com cinco, só dá para tirar.");
  janela.tirar("A2");
  assert.deepEqual([janela.bases(), campo.hidden, Elemento.emFoco], [["A1", "A3", "A4", "A5"], false, janela.naPagina("#acrescentar-obra")]);
  assert.deepEqual(janela.naPagina("#acrescentar-obra").children.map((/** @type {any} */ { textContent }) => textContent), ["A2", "Água", "Zebra"]);
  janela.acrescentar("Água");
  assert.deepEqual([janela.bases(), campo.hidden, Elemento.emFoco], [["A1", "A3", "A4", "A5", "Água"], true, janela.naPagina("#buscar-sugestoes")]);
  assert.equal(janela.naPagina("#obras-escolhidas").children[4].lastElementChild.ariaLabel, "Tirar Água da escolha");
  assert.deepEqual(janela.enviados, []);
  janela.fechar();
  await janela.abrir();
  assert.deepEqual(janela.bases(), ["A1", "A3", "A4", "A5", "Água"]);
  janela.fechar();
  janela.app.colecaoSalva = { mangas: janela.app.colecaoSalva.mangas.filter((/** @type {Dados} */ { titulo }) => titulo !== "A3").map((/** @type {Dados} */ obra) => (obra.titulo === "A4" ? { ...obra, titulo: "A4 novo" } : obra)) };
  await janela.abrir();
  assert.deepEqual(janela.bases(), ["A1", "A4 novo", "A5", "Água"], "A removida sai, e o título corrigido é o que vale.");
  for (const titulo of janela.bases()) janela.tirar(titulo);
  assert.equal(janela.naPagina("#buscar-sugestoes").disabled, true);
  await janela.buscar();
  assert.deepEqual(janela.enviados, [], "Sem nenhuma obra, nada é enviado.");
});

test("CA-50: coleção vazia, sem candidatas ou menor que cinco", async () => {
  const vazia = await abrirSugestoes([]);
  assert.deepEqual([vazia.formulario.hidden, vazia.explicacao()], [true, "As sugestões partem das obras da sua coleção, que ainda está vazia."]);
  const semCandidatas = await abrirSugestoes([salva("Só esta")]);
  assert.deepEqual([semCandidatas.bases(), semCandidatas.naPagina("#buscar-sugestoes").disabled], [[], true]);
  semCandidatas.acrescentar("Só esta");
  assert.deepEqual([semCandidatas.bases(), semCandidatas.naPagina("#campo-acrescentar").hidden, semCandidatas.naPagina("#buscar-sugestoes").disabled], [["Só esta"], true, false], "Sem outra obra para acrescentar, o campo some.");
});

test("CA-51: o que já está na coleção fica de fora, e a página seguinte completa a lista", async () => {
  const daColecao = [salva("Base", { nota: 9 }), salva("Tenho em inglês")];
  const janela = await abrirSugestoes(daColecao, (numero) => ({
    obras: numero < 3 ? [...sugeridas("Tenho"), ...sugeridas(...Array.from({ length: 4 }, (_, i) => `P${numero}-${i}`))] : sugeridas("Última", "P1-0"),
    temMais: numero < 3,
  }));
  await janela.buscar();
  assert.deepEqual(janela.enviados, ["Base", [[4], 1], [[4], 2], [[4], 3]], "Continua até ter obras novas para mostrar ou acabar.");
  assert.equal(janela.titulos().includes("Tenho"), false);
  assert.deepEqual([janela.titulos().at(-1), janela.mais.hidden], ["P1-0", true]);
});

test("CA-51: Ver mais segue da página certa, sem perguntar os códigos de novo", async () => {
  const janela = await abrirSugestoes([salva("Base", { nota: 9 })], (numero) => ({ obras: sugeridas(...Array.from({ length: 6 }, (_, i) => `P${numero}-${i}`)), temMais: true }));
  await janela.buscar();
  assert.deepEqual([janela.enviados.splice(0), janela.titulos().length, janela.mais.hidden], [["Base", [[4], 1], [[4], 2]], 12, false]);
  await janela.pedirMais();
  assert.deepEqual([janela.enviados.splice(0), janela.titulos().length], [[[[4], 3], [[4], 4]], 24]);
  janela.fechar();
  await janela.abrir();
  assert.deepEqual([janela.enviados, janela.titulos().length], [[], 24], "Reabrir mostra o que já veio, sem enviar.");
  await janela.buscar();
  assert.deepEqual([janela.enviados, janela.titulos().length], [[[[4], 1], [[4], 2]], 12], "Buscar de novo recomeça a lista.");
});

test("CA-51: Quero ler funciona como nas outras listas", async () => {
  const janela = await abrirSugestoes([salva("Base", { nota: 9 })], () => ({ obras: sugeridas("Nova", "Outra"), temMais: false }));
  await janela.buscar();
  assert.deepEqual(janela.acoes(), ["Quero ler", "Quero ler"]);
  janela.cartoes()[1].lastElementChild.acionar("click");
  assert.deepEqual(janela.escolhidas.map(({ title }) => title), ["Outra"]);
  janela.salvar("Outra");
  assert.deepEqual([janela.acoes(), janela.estado(), Elemento.emFoco], [["Quero ler", "Na sua coleção"], "Outra foi adicionado à coleção.", janela.cartoes()[1].lastElementChild]);
});

test("CA-52: obra que a MangaBaka não conhece é dita na tela, e as outras seguem", async () => {
  const colecao = ["Conhecida", "Rara", "Outra"].map((titulo) => salva(titulo, { nota: 9 }));
  const janela = await abrirSugestoes(colecao, undefined, (titulo) => (titulo === "Rara" ? null : 7));
  await janela.buscar();
  assert.deepEqual(janela.enviados, ["Conhecida", "Rara", "Outra", [[7], 1]], "Dois títulos da mesma obra contam uma vez.");
  assert.equal(janela.resultado(), "Parecidos com Conhecida e Outra. A MangaBaka não reconheceu Rara.");
  janela.tirar("Conhecida");
  janela.tirar("Outra");
  await janela.buscar();
  assert.equal(janela.enviados.length, 4, "Já se sabe que ela não conhece a obra.");
  assert.deepEqual([janela.titulos(), janela.resultado(), janela.mais.hidden], [[], "A MangaBaka não reconheceu Rara.", true]);
  assert.match(janela.estado(), /^Sem uma obra reconhecida, não há sugestões\./);
  const repetida = await abrirSugestoes([salva("Base", { nota: 9 }), salva("Nova")]);
  await repetida.buscar();
  assert.match(repetida.estado(), /^Tudo o que veio já está na sua coleção\./);
});

test("CA-52: se as sugestões falham, a aba avisa e dá para tentar de novo, sem mexer nas outras", async (t) => {
  await t.test("falha das sugestões", async () => {
    let cair = true;
    const janela = await abrirSugestoes([salva("Base", { nota: 9 })], () => { if (cair) throw new Error("mudou"); return { obras: sugeridas("Nova"), temMais: false }; });
    await janela.buscar();
    assert.match(janela.estado(), /^Não foi possível buscar as sugestões\. Confira a internet.*está em teste\.$/);
    assert.deepEqual([janela.titulos(), janela.resultado(), janela.mais.textContent, janela.mais.hidden], [[], "", "Tentar de novo", false]);
    await janela.trocar("populares");
    assert.deepEqual([janela.titulos().length, janela.estado()], [2, "2 obras"]);
    await janela.trocar("sugestoes");
    cair = false;
    await janela.pedirMais();
    assert.deepEqual([janela.enviados, janela.titulos()], [["Base", [[4], 1], [[4], 1]], ["Nova"]]);
  });
  await t.test("falha ao procurar um título: os que já vieram não são pedidos de novo", async () => {
    let cair = true;
    const janela = await abrirSugestoes([salva("Uma", { nota: 9 }), salva("Duas", { nota: 8 })], undefined, () => { if (cair && janela.enviados.length === 2) throw new Error("limite"); return janela.enviados.length; });
    await janela.buscar();
    assert.match(janela.estado(), /^Não foi possível buscar as sugestões/);
    cair = false;
    await janela.pedirMais();
    assert.deepEqual(janela.enviados, ["Uma", "Duas", "Duas", [[1, 3], 1]]);
  });
  await t.test("falha e reabertura: volta à escolha, sem enviar nada", async () => {
    const janela = await abrirSugestoes([salva("Base", { nota: 9 })], () => { throw new Error("fora do ar"); });
    await janela.buscar();
    janela.fechar();
    janela.enviados.length = 0;
    await janela.abrir();
    assert.deepEqual([janela.enviados, janela.estado(), janela.mais.hidden, janela.formulario.hidden], [[], "", true, false]);
  });
  await t.test("resposta em outro formato é falha, e não uma lista vazia", async () => {
    for (const dados of [{ data: null }, [{ obra: naMangaBaka(1) }], [naMangaBaka(1)]]) {
      const { app, sinal } = carregarApp({ mangaBaka: () => dados, codigos: porCodigo([naKitsu(1, "Um")]) });
      await assert.rejects(app.listarSugestoes([1], 1, sinal), /Resposta inválida/);
    }
    const { app, sinal } = carregarApp({ mangaBaka: () => [] });
    igual(await app.listarSugestoes([1], 1, sinal), { obras: [], temMais: false });
  });
});

test("CA-52: um segundo toque durante a busca não envia de novo, e fechar interrompe", async () => {
  /** @type {Function[]} */
  const respostas = [];
  const janela = await abrirSugestoes([salva("Base", { nota: 9 })], () => new Promise((resolver) => { respostas.push(resolver); }));
  await janela.buscar();
  await janela.buscar();
  assert.deepEqual([janela.enviados.length, janela.estado()], [2, "Buscando obras…"]);
  janela.fechar();
  assert.equal(janela.sinais.at(-1)?.aborted, true);
  await janela.abrir();
  respostas[0]({ obras: sugeridas("Atrasada"), temMais: false });
  await respirar();
  assert.deepEqual([janela.titulos(), janela.estado()], [[], ""], "A resposta atrasada não aparece.");
  await janela.buscar();
  assert.equal(respostas.length, 2, "Dá para buscar de novo.");
});

test("DEF-25: só sai o que está na tela, também depois de uma falha ou com a busca em curso", async (t) => {
  const colecao = () => [salva("Uma", { nota: 9 }), salva("Tirada", { nota: 8 }), salva("Posta")];
  for (const [caso, trocar, esperadas] of /** @type {[string, (janela: Dados) => void, string[]][]} */ ([
    ["tirar", (janela) => janela.tirar("Tirada"), ["Uma"]],
    ["acrescentar", (janela) => janela.acrescentar("Posta"), ["Uma", "Tirada", "Posta"]],
    ["tirar todas", (janela) => { janela.tirar("Tirada"); janela.tirar("Uma"); }, []],
  ])) {
    await t.test(`falha e ${caso}: "Tentar de novo" some, e a busca é a da escolha nova`, async () => {
      let cair = true;
      const janela = await abrirSugestoes(colecao(), undefined, () => { if (cair) throw new Error("sem rede"); return janela.enviados.length; });
      await janela.buscar();
      assert.deepEqual([janela.mais.hidden, janela.mais.textContent], [false, "Tentar de novo"]);
      trocar(janela);
      assert.deepEqual([janela.bases(), janela.mais.hidden, janela.estado(), janela.resultado()], [esperadas, true, "", ""]);
      cair = false;
      janela.enviados.length = 0;
      await janela.buscar();
      assert.deepEqual(janela.enviados.filter((enviado) => typeof enviado === "string"), esperadas);
    });
  }
  await t.test("obra tirada durante a busca: o título dela não sai, e dá para buscar na hora", async () => {
    /** @type {Function[]} */
    const respostas = [];
    const janela = await abrirSugestoes(colecao(), undefined, () => new Promise((resolver) => { respostas.push(resolver); }));
    await janela.buscar();
    assert.deepEqual([janela.enviados, janela.estado()], [["Uma"], "Buscando obras…"]);
    janela.tirar("Tirada");
    assert.deepEqual([janela.estado(), janela.mais.hidden], ["", true]);
    respostas[0](1);
    await respirar();
    assert.deepEqual([janela.enviados, janela.titulos(), janela.estado(), janela.mais.hidden], [["Uma"], [], "", true], "A busca antiga para, sem falha na tela.");
    await janela.buscar();
    assert.deepEqual([janela.enviados, janela.titulos(), janela.resultado()], [["Uma", [[1], 1]], ["Nova"], "Parecidos com Uma."]);
  });
  await t.test("a troca não interrompe as outras listas", async () => {
    /** @type {Function[]} */
    const respostas = [];
    const janela = abrirJanela((_lista, numero) => new Promise((resolver) => { respostas.push(() => resolver(paginaFicticia(numero))); }), colecao(), { codigoNaMangaBaka: () => new Promise(() => {}) });
    await janela.abrir();
    await janela.trocar("sugestoes");
    await janela.buscar();
    janela.tirar("Tirada");
    assert.equal(janela.sinais[0].aborted, false);
    respostas[0]();
    await respirar();
    await janela.trocar("populares");
    assert.deepEqual([janela.titulos().length, janela.estado(), janela.pedidos.length], [2, "2 obras", 1]);
  });
  await t.test("com sugestões na tela, elas ficam, e Ver mais segue com a base escrita ali", async () => {
    let cair = false;
    const janela = await abrirSugestoes(colecao(), (numero) => { if (cair) throw new Error("caiu"); return { obras: sugeridas(...Array.from({ length: 10 }, (_, i) => `P${numero}-${i}`)), temMais: true }; });
    await janela.buscar();
    janela.tirar("Tirada");
    assert.deepEqual([janela.titulos().length, janela.resultado(), janela.mais.hidden], [10, "Parecidos com Uma e Tirada.", false]);
    cair = true;
    await janela.pedirMais();
    janela.enviados.length = 0;
    cair = false;
    janela.acrescentar("Posta");
    await janela.pedirMais();
    assert.deepEqual([janela.enviados, janela.titulos().length], [[[[3, 6], 2]], 20], "Só os códigos, sem nenhum título.");
  });
  await t.test("a coleção mudou por trás: sai o que a tela mostrava, e nunca a proposta nova", async () => {
    let cair = true;
    const janela = await abrirSugestoes(colecao(), undefined, () => { if (cair) throw new Error("sem rede"); return janela.enviados.length; });
    // Uma conferência em segundo plano relê a coleção, com notas dadas em outra aba.
    janela.app.colecaoSalva = { mangas: janela.app.colecaoSalva.mangas.map((/** @type {Dados} */ obra) => ({ ...obra, nota: obra.titulo === "Posta" ? 10 : obra.titulo === "Uma" ? 9 : 2 })) };
    assert.deepEqual(janela.bases(), ["Uma", "Tirada"]);
    await janela.buscar();
    assert.deepEqual(janela.enviados, ["Uma"]);
    await janela.trocar("populares");
    await janela.trocar("sugestoes");
    assert.deepEqual([janela.bases(), janela.mais.hidden, janela.estado()], [["Posta", "Uma"], true, ""], "A tela mudou, e a tentativa antiga não vale mais.");
    cair = false;
    janela.enviados.length = 0;
    await janela.buscar();
    assert.deepEqual(janela.enviados.slice(0, 2), ["Posta", "Uma"]);
  });
  await t.test("acrescentar parte das obras mostradas, sem passar de cinco", async () => {
    const janela = await abrirSugestoes([...["A1", "A2", "A3", "A4"].map((titulo) => salva(titulo, { nota: 9 })), salva("B"), salva("C")]);
    janela.app.colecaoSalva = { mangas: janela.app.colecaoSalva.mangas.map((/** @type {Dados} */ obra) => (obra.titulo === "C" ? { ...obra, nota: 10 } : obra)) };
    janela.acrescentar("B");
    assert.deepEqual(janela.bases(), ["A1", "A2", "A3", "A4", "B"]);
  });
});

// ---------- Cadastro a partir da janela

test("CA-44: a janela de cadastro abre limpa e, vindo de Descobrir, já com a obra", () => {
  /** @type {any[]} */
  const passos = [];
  const { app } = carregarApp({}, {
    podeSalvar: true, importando: false, colecaoEmPrevia: null, erroAdicionar: { textContent: "erro antigo" },
    formularioAdicionar: { reset: () => passos.push("limpar") }, dialogoAdicionar: { showModal: () => passos.push("abrir") },
    cadastroAssistido: { reiniciar: () => passos.push("reiniciar"), escolher: (/** @type {Dados} */ { title }) => passos.push(title) },
  });
  app.abrirCadastro();
  assert.deepEqual([passos.splice(0), app.erroAdicionar.textContent], [["limpar", "reiniciar", "abrir"], ""]);
  app.abrirCadastro({ title: "Ensaio" });
  assert.deepEqual(passos.splice(0), ["limpar", "reiniciar", "abrir", "Ensaio"]);
  app.colecaoEmPrevia = {};
  app.abrirCadastro({ title: "Ensaio" });
  assert.deepEqual(passos, []);
  assert.match(codigoApp, /^botaoAdicionarManga\.addEventListener\("click", \(\) => abrirCadastro\(\)\);$/m, "O clique não pode virar a obra escolhida.");
});

test("CA-44: um clique duplo em Quero ler não salva, não cancela nem escolhe a capa", () => {
  let agora = 1000;
  const { app } = carregarApp({}, {
    podeSalvar: true, importando: false, colecaoEmPrevia: null, erroAdicionar: {}, performance: { now: () => agora },
    formularioAdicionar: { reset() {} }, dialogoAdicionar: { showModal() {} }, cadastroAssistido: { reiniciar() {}, escolher() {} },
  });
  const clicar = (/** @type {number} */ timeStamp) => {
    let barrado = 0;
    app.ignorarCliqueAoAbrir({ timeStamp, preventDefault: () => { barrado += 1; }, stopPropagation: () => { barrado += 1; } });
    return barrado;
  };
  app.abrirCadastro({ title: "Ensaio" });
  assert.deepEqual([clicar(1001), clicar(1499), app.ultimoToque, clicar(1500), clicar(9000), app.ultimoToque], [2, 2, -1000, 0, 0, 9000]);
  agora = 9100;
  app.abrirCadastro();
  assert.equal(clicar(9200), 2, "Conta de novo a cada abertura.");
  // Na fase de captura (`true`), o clique é barrado antes de chegar ao botão.
  assert.match(codigoApp, /^dialogoAdicionar\.addEventListener\("click", ignorarCliqueAoAbrir, true\);$/m);
});

test("o segundo clique de quem acabou de salvar, ou de pedir mais, não abre outra obra", async () => {
  const janela = abrirJanela((_lista, numero) => paginaFicticia(numero));
  let agora = 0;
  janela.app.performance = { now: () => agora };
  await janela.abrir();
  const outra = janela.cartoes()[1].lastElementChild;
  outra.acionar("click", 300);
  assert.equal(janela.escolhidas.length, 0, "O botão acabou de surgir.");
  agora = 5000;
  janela.cartoes()[0].lastElementChild.acionar("click", 5000);
  assert.equal(janela.escolhidas.length, 1);
  // O clique em "Salvar mangá" vale já, antes de o navegador avisar que a janela fechou.
  janela.app.cadastroAbertoEm = 5000;
  janela.app.ignorarCliqueAoAbrir({ timeStamp: 9000 });
  outra.acionar("click", 9200);
  assert.equal(janela.escolhidas.length, 1);
  janela.salvar("Obra 1");
  outra.acionar("click", 9800);
  assert.equal(janela.escolhidas.length, 2);
});

test("na prévia de uma planilha, Descobrir some junto com Adicionar mangá", () => {
  const { app } = carregarApp({}, { podeSalvar: true, importando: false, colecaoEmPrevia: null, botaoAdicionarManga: {}, botaoDescobrir: {} });
  app.atualizarBotaoAdicionar();
  assert.deepEqual([app.botaoAdicionarManga.hidden, app.botaoDescobrir.hidden], [false, false]);
  app.colecaoEmPrevia = {};
  app.atualizarBotaoAdicionar();
  assert.deepEqual([app.botaoAdicionarManga.hidden, app.botaoDescobrir.hidden], [true, true]);
});

// ---------- Página

test("CA-46: os links de lançamentos e os créditos estão na página e abrem em outra aba, sem levar o endereço do app", () => {
  const lancamentos = /<ul id="lancamentos-brasil"[\s\S]*?<\/ul>/.exec(pagina)?.[0] ?? "";
  assert.deepEqual([...lancamentos.matchAll(/href="([^"]+)"/g)].map(([, endereco]) => endereco), [
    "https://blogbbm.com/checklists/", "https://editorajbc.com.br/checklist/atual/", "https://panini.com.br/novidades/pre-vendas", "https://www.newpop.com.br/checklist/",
  ]);
  const rodape = /<footer class="rodape">[\s\S]*?<\/footer>/.exec(pagina)?.[0] ?? "";
  const credito = /<p id="credito-descobrir"[\s\S]*?<\/p>/.exec(pagina)?.[0] ?? "";
  for (const trecho of [rodape, credito]) {
    for (const endereco of ["https://mangabaka.org/", "https://creativecommons.org/licenses/by-nc-sa/4.0/deed.pt-br", "https://kitsu.app/"]) assert.ok(trecho.includes(`href="${endereco}"`), endereco);
  }
  for (const [link] of `${lancamentos}${rodape}${credito}`.matchAll(/<a [^>]*>/g)) assert.match(link, /target="_blank" rel="noopener noreferrer"/);
});

test("o cadastro diz para onde o título vai", () => {
  assert.match(pagina, /só o título é consultado: na MangaBaka e no Kitsu, para achar a obra, e no Open Library/);
  assert.match(pagina, /Da sua coleção, só saem os títulos e os códigos das obras escolhidas em “Para você”, quando você busca sugestões\./);
});

test("CA-49: a escolha das obras vem antes do botão que envia, e o botão é o do formulário", () => {
  const formulario = /<form id="form-sugestoes"[^>]* hidden>[\s\S]*?<\/form>/.exec(pagina)?.[0] ?? "";
  const ordem = ["obras-escolhidas", "acrescentar-obra", "confirmar-acrescentar", "buscar-sugestoes", "resultado-sugestoes"].map((id) => formulario.indexOf(`id="${id}"`));
  assert.ok(ordem.every((lugar, i) => lugar > 0 && (!i || lugar > ordem[i - 1])), String(ordem));
  assert.match(formulario, /<button id="confirmar-acrescentar" type="button">/);
  assert.match(formulario, /<button id="buscar-sugestoes" type="submit">Buscar sugestões<\/button>/);
  assert.match(formulario, /<label for="acrescentar-obra">/);
});

test("a janela Descobrir ocupa a tela toda no celular, com Fechar sempre à vista", () => {
  const regra = (/** @type {string} */ seletor, texto = estilo) => new RegExp(`^ *${seletor.replace(/[.#()]/g, "\\$&")} \\{([^}]*)\\}`, "m").exec(texto)?.[1] ?? "";
  const celular = /@media \(max-width: 55rem\) \{([\s\S]*?)^\}/m.exec(estilo)?.[1] ?? "";
  assert.match(regra("#dialog-descobrir", celular), /inset: 0; margin: 0; width: 100%; max-width: none; height: 100dvh;/);
  assert.match(regra(".topo-descobrir"), /position: sticky; top: 0;.*background: var\(--folha\)/);
  assert.match(regra("body:has(#dialog-descobrir[open])".replace(/[[\]]/g, "\\$&")), /overflow: hidden/);
  assert.match(pagina, /<button id="abrir-descobrir" type="button" hidden>/);
});
