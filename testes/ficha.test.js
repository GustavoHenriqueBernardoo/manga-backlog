// @ts-check
"use strict";

// Testes da ficha da obra: autor, revista, resumo e tradução, com a Wikipédia e o tradutor simulados e obras fictícias.
// Execute na pasta do projeto: node --test

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createContext, runInContext } = require("node:vm");

/** @typedef {Record<string, any>} Dados */

const [codigoApp, codigoCapas, codigoContagens, pagina] = ["app.js", "capas.js", "contagens.js", "index.html"]
  .map((nome) => readFileSync(join(__dirname, "..", nome), "utf8").replaceAll("\r\n", "\n"));
// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const constantes = ["publicacoes", "situacoesLeitura", "unidadesProgresso", "formatoBackup", "resumoLongo", "idiomasDaTraducao"].map((nome) => {
  const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
  assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
  return trecho[0];
});
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];

/** @param {Dados} [dados] @returns {Dados} ambiente novo, com os arquivos do app */
function carregarApp(dados) {
  const contexto = createContext({
    URL, URLSearchParams, AbortController, AbortSignal, Date, Intl, performance, setTimeout, clearTimeout, traducoes: new Map(), resumoAberto: null, tradutorDisponivel: false, catalogoEditavel: true,
    fetch: async () => { throw new Error("Este teste não deveria consultar a rede."); }, ...dados,
  });
  for (const codigo of [codigoCapas, codigoContagens, [...constantes, ...funcoes].join("\n")]) runInContext(codigo, contexto);
  return contexto;
}

const app = carregarApp();
/** @template T @param {T} valor @returns {T} cópia como a coleção a guardaria, sem o que não tem valor */
const gravar = (valor) => JSON.parse(JSON.stringify(valor));
/** @param {unknown} obtido @param {unknown} esperado @param {string} [nome] */
const igual = (obtido, esperado, nome) => assert.deepEqual(gravar(obtido ?? null), esperado, nome);

const consultadaEm = "2026-12-01T00:00:00.000Z";
const semFontes = { pagina: null, completa: null, japoneses: null, americanos: null, livros: null, ultimoCapitulo: null, kitsuVolumes: null, kitsuCapitulos: null };
/** @param {string} id @param {string | null} [nomeDaPagina] @param {Dados} [dados] @returns {Dados} obra completa e já conferida */
function conferida(id, nomeDaPagina = `Ensaio ${id}`, dados = {}) {
  const manga = { id, titulo: `Ensaio ${id}`, situacao: "Próximos", publicacao: "Complete", volumes: "5", capitulos: "50", tempo: "5 h" };
  const contagens = { ...semFontes, pagina: nomeDaPagina, completa: true, japoneses: 5, americanos: 5, ultimoCapitulo: 50, kitsuVolumes: 5, kitsuCapitulos: 50 };
  return gravar({ ...manga, conferencia: app.conferirObra(manga, contagens, consultadaEm), ...dados });
}
/** @param {Dados} [dados] @returns {Dados} ficha como a coleção a guarda */
const fichaPronta = (dados) => ({
  consultadaEm, pagina: "Ensaio a", autores: ["Autora Um"], arte: [], revistas: ["Revista Um"],
  resumo: { texto: "Um resumo fictício. ".repeat(6).trim(), idioma: "pt", pagina: "Ensaio a" }, ...dados,
});
/** @param {Dados} campos @returns {string} */
const infobox = (campos) => `{{Infobox animanga/Print\n${Object.entries(campos).map(([nome, valor]) => `| ${nome} = ${valor}\n`).join("")}}}`;
const frase = "Uma história fictícia, longa o bastante para servir de resumo nesta prova do aplicativo.";
const sinal = () => new AbortController().signal;

test("CA-54: lê autores e revistas nos formatos da Wikipédia", async (t) => {
  /** @type {[string, string, string[]][]} */
  const casos = [
    ["link", "[[Autora Um]]", ["Autora Um"]],
    ["link com outro texto", "[[Aurora (magazine)|Aurora]]", ["Aurora"]],
    ["texto simples", "Autora Um", ["Autora Um"]],
    ["lista com datas", "{{ubl|[[Revista Um]]|{{noitalic|(March 15, 2007 – July 31, 2008)}}|[[Revista Dois]]|{{noitalic|(2008–2013)}}}}", ["Revista Um", "Revista Dois"]],
    ["página que só existe em japonês, com a função", "{{UBL|[[Autora Um]]|{{Ill|Autor Dois|ja|作者}} (storyboards)}}", ["Autora Um", "Autor Dois"]],
    ["volumes de cada um e nota", "{{UBL|[[Autora Um]] ({{nowrap|{{abbr|vol.|volumes}} 1–41}})|Estúdio ({{nowrap|vol. 42–}}){{efn|name=nota|Texto [[da nota]].}}}}", ["Autora Um", "Estúdio"]],
    ["nota colada ao nome", "[[Autora Um]]{{efn|Credited as [[storyboard]]er}}", ["Autora Um"]],
    ["lista com asteriscos", "{{Plainlist|\n* [[Autora Um]]\n* Autor Dois\n}}", ["Autora Um", "Autor Dois"]],
    ["lista com parâmetros", "{{unbulleted list|class=nowrap|1=Autora Um|item_style=color:red}}", ["Autora Um"]],
    ["quebra de linha", "[[Revista Um]] (2001–2003)<br />''Revista Dois''<br>Revista Três", ["Revista Um", "Revista Dois", "Revista Três"]],
    ["mais e exclamação fazem parte do nome", "[[Revista Um+]]<br>Good! Revista", ["Revista Um+", "Good! Revista"]],
    ["nome repetido", "Autora Um<br>[[Autora Um]]", ["Autora Um"]],
    ["modelo desconhecido não vira nome", "{{Citation needed|date=May 2020}}", []],
    ["marcação pela metade é descartada, e o resto fica", "[[Autora Um]]<br>{{ubl|Autor Dois", ["Autora Um"]],
    ["vazio", "", []], ["só sinais", "–", []],
  ];
  for (const [nome, valor, esperado] of casos) await t.test(nome, () => igual(app.lerNomes(valor), esperado));
  await t.test("campo ausente", () => igual(app.lerNomes(undefined), []));
  await t.test("no máximo 6 nomes, de até 80 letras", () => {
    assert.equal(app.lerNomes(Array.from({ length: 20 }, (_, i) => `Autor ${i}`).join("<br>")).length, 6);
    igual(app.lerNomes(`${"a".repeat(81)}<br>Autor`), ["Autor"]);
  });
});

test("CA-56: o resumo sai limpo e termina no fim de uma frase", async (t) => {
  await t.test("sem o nome em japonês nem avisos, e com os outros parênteses", () => {
    assert.equal(app.limparResumo(`Ensaio (試験（しけん）, Shiken, lit. "Prova" (sic))  é uma obra (2001).[carece de fontes]?\n\n\n ${frase} [1]`), `Ensaio é uma obra (2001).\n${frase}`);
    assert.equal(app.limparResumo(`Ensaio (japonês: 試験), ${frase}`), `Ensaio, ${frase}`);
  });
  await t.test("curto demais ou ausente não é resumo", () => {
    assert.deepEqual([app.limparResumo("Ensaio é um mangá."), app.limparResumo(""), app.limparResumo(undefined), app.limparResumo({})], ["", "", "", ""]);
  });
  await t.test("longo", () => {
    const longo = app.limparResumo(`${frase} `.repeat(60));
    assert.ok(longo.length <= 1502 && longo.length > 1300, String(longo.length));
    assert.ok(longo.endsWith("aplicativo. …"));
    const semPonto = app.limparResumo("palavra ".repeat(400));
    assert.ok(semPonto.length <= 1502 && semPonto.endsWith("palavra …"));
    for (const texto of [`a${"𠮷".repeat(3000)}`, `${frase}\ud83d`, `${frase} (${"試".repeat(5911)}😀`]) assert.ok(app.limparResumo(texto).isWellFormed(), "Um caractere cortado ao meio estragaria o texto.");
  });
});

test("uma página estragada não trava a leitura da ficha", () => {
  const n = 200000;
  const hostis = ["(", "{{", "[[", "(試", "((", "[", "<", "{{ubl|", "<br", " ", "\n", "'''", "[[a|", "()", "(試)", "{{ubl|{{ubl|", "a ", "–"];
  for (const trecho of hostis) {
    const inicio = performance.now();
    const texto = trecho.repeat(n / trecho.length);
    for (const nome of app.lerNomes(texto)) assert.ok(nome.length <= 80);
    app.limparResumo(texto);
    app.limparResumo(`${texto.slice(0, 5000)})`);
    assert.ok(performance.now() - inicio < 1000, `Demorou demais com ${JSON.stringify(trecho)}.`);
  }
});

/**
 * Wikipédia simulada nas duas línguas; `→` leva a outra página, e `→…#` leva só a uma seção dela.
 * @param {{en?: Record<string, Dados | string>, pt?: Record<string, string>, falhas?: any[], porParte?: number}} [paginas]
 */
function simularWikipedia({ en = {}, pt = {}, falhas = [], porParte = Infinity } = {}) {
  /** @type {{url: URL, opcoes: Dados}[]} */
  const pedidos = [];
  let agora = Date.parse("2026-12-23T12:00:00.000Z");
  let agendadas = 0;
  class Relogio extends Date {
    /** @param {...any} argumentos */
    constructor(...argumentos) { super(...(argumentos.length ? /** @type {[any]} */ (argumentos) : /** @type {[any]} */ ([agora]))); }
    static now() { return agora; }
  }
  const fetch = async (/** @type {URL} */ url, /** @type {Dados} */ opcoes) => {
    assert.ok(pedidos.length < 100, "A busca não termina.");
    opcoes.signal.throwIfAborted();
    pedidos.push({ url, opcoes });
    const falha = falhas.shift();
    if (falha instanceof Error) throw falha;
    if (falha) return { ok: false, status: falha.status, headers: { get: () => falha.espera ?? null } };
    if (url.hostname === "kitsu.app") return { ok: true, json: async () => ({ data: [] }) };
    const emIngles = url.hostname === "en.wikipedia.org";
    assert.ok(emIngles || url.hostname === "pt.wikipedia.org", url.hostname);
    /** @type {Dados} */
    const fonte = emIngles ? en : pt;
    const pedidas = (url.searchParams.get("titles") ?? "").split("|");
    const inicio = Number(url.searchParams.get("excontinue") ?? 0);
    /** @type {Dados[]} */
    const redirects = [];
    const pages = pedidas.map((nome, indice) => {
      let title = nome;
      if (String(fonte[nome]).startsWith("→")) {
        const [para, secao] = fonte[nome].slice(1).split("#");
        redirects.push({ from: nome, to: para, ...(secao !== undefined && { tofragment: secao }) });
        title = para;
      }
      const conteudo = fonte[title];
      if (conteudo === undefined) return { title, missing: true };
      // Como na Wikipédia, a introdução pode vir em partes; o texto e o link para a outra língua vêm só na primeira.
      const introducao = indice >= inicio && indice < inicio + porParte ? { extract: emIngles ? conteudo.introducao : conteudo } : {};
      const daFicha = emIngles && !inicio ? {
        revisions: [{ slots: { main: { content: conteudo.texto } } }], ...(conteudo.pt && { langlinks: [{ lang: "pt", title: conteudo.pt }] }),
      } : {};
      return { title, ...introducao, ...daFicha };
    });
    return { ok: true, json: async () => ({
      query: { redirects, pages }, ...(inicio + porParte < pedidas.length && { continue: { excontinue: String(inicio + porParte), continue: "||" } }),
    }) };
  };
  return {
    pedidos,
    ambiente: {
      fetch, Date: Relogio, clearTimeout: () => {},
      setTimeout: (/** @type {() => void} */ acao, /** @type {number} */ ms) => {
        agora += ms;
        agendadas += 1;
        return setImmediate(() => { agendadas -= 1; acao(); });
      },
    },
    /** @param {string} idioma @returns {string[]} páginas pedidas de cada vez */
    enviados: (idioma) => pedidos.filter(({ url }) => url.hostname === `${idioma}.wikipedia.org`).map(({ url }) => url.searchParams.get("titles") ?? ""),
    terminar: async () => {
      do await new Promise((pronto) => { setImmediate(pronto); });
      while (agendadas);
    },
  };
}

test("CA-54 e CA-56: a ficha vem da página da conferência, e o resumo em português tem preferência", async (t) => {
  /** @param {Dados[]} obras @param {Parameters<typeof simularWikipedia>[0]} paginas */
  const buscar = async (obras, paginas) => {
    const wiki = simularWikipedia(paginas);
    const fichas = await carregarApp(wiki.ambiente).consultarFichas(obras, sinal());
    return { ...wiki, fichas: gravar([...fichas.values()]), ids: [...fichas.keys()] };
  };
  const emIngles = `${frase} This one is in English.`;

  await t.test("autor, arte, revista e resumo em português", async () => {
    const { fichas, enviados, pedidos } = await buscar([conferida("a", "Trial (manga)")], {
      en: { "Trial (manga)": { texto: infobox({ author: "[[Autora Um]]", illustrator: "Autor Dois", magazine: "[[Revista Um]]", volumes: 5 }), introducao: emIngles, pt: "Ensaio (mangá)" } },
      pt: { "Ensaio (mangá)": frase },
    });
    assert.deepEqual(fichas, [{
      pagina: "Trial (manga)", autores: ["Autora Um"], arte: ["Autor Dois"], revistas: ["Revista Um"], resumo: { texto: frase, idioma: "pt", pagina: "Ensaio (mangá)" },
    }]);
    assert.deepEqual([enviados("en"), enviados("pt")], [["Trial (manga)"], ["Ensaio (mangá)"]]);
    for (const { url, opcoes } of pedidos) {
      assert.deepEqual([url.protocol, opcoes.credentials, opcoes.referrerPolicy, opcoes.headers, opcoes.body], ["https:", "omit", "no-referrer", undefined, undefined]);
      assert.ok(!/id|nota|anota|progresso/.test([...url.searchParams.keys()].join()), "Só nomes de páginas saem do app.");
    }
  });
  await t.test("sem página, sem texto ou só com uma seção em português, fica o inglês", async () => {
    const texto = infobox({ author: "Autora Um" });
    const { fichas, enviados } = await buscar(["a", "b", "c", "d", "e"].map((id) => conferida(id)), {
      en: {
        "Ensaio a": { texto, introducao: emIngles }, "Ensaio b": { texto, introducao: emIngles, pt: "Curta" }, "Ensaio c": { texto, introducao: emIngles, pt: "Trecho" },
        "Ensaio d": { texto, introducao: emIngles, pt: "Lista#Trecho" }, "Ensaio e": { texto, introducao: "Curto.", pt: "Sumiu" },
      },
      pt: { Curta: "Curta.", Trecho: "→Lista#Trecho", Lista: `Lista de outras obras. ${frase}` },
    });
    assert.deepEqual(fichas.map(({ resumo }) => resumo && [resumo.idioma, resumo.pagina]), [["en", "Ensaio a"], ["en", "Ensaio b"], ["en", "Ensaio c"], ["en", "Ensaio d"], null]);
    assert.deepEqual(enviados("pt"), ["Curta|Trecho|Sumiu"], "Um nome com # é só um trecho e nem é pedido.");
  });
  await t.test("o crédito em inglês é da página lida, mesmo com outro título na coleção", async () => {
    const { fichas } = await buscar([conferida("a", "Trial (manga)")], { en: { "Trial (manga)": { texto: infobox({}), introducao: emIngles } } });
    assert.deepEqual(fichas[0].resumo, { texto: emIngles, idioma: "en", pagina: "Trial (manga)" });
  });
  await t.test("arte igual aos autores não se repete", async () => {
    const { fichas } = await buscar([conferida("a")], { en: { "Ensaio a": { texto: infobox({ author: "{{ubl|Autora Um|Autor Dois}}", illustrator: "[[Autor Dois]]" }) } } });
    assert.deepEqual([fichas[0].autores, fichas[0].arte, fichas[0].resumo], [["Autora Um", "Autor Dois"], [], null]);
  });
  await t.test("numa página com várias obras, vale a do título; em dúvida, nenhuma", async () => {
    const varias = infobox({ type: "Light novel", author: "Romancista" }) + infobox({ title: "Ensaio", author: "Autora Um", volumes: 5 }) + infobox({ title: "Ensaio: Depois", author: "Autora Três", volumes: 7 });
    const { fichas } = await buscar([conferida("a", "Ensaio (franchise)"), conferida("b", "Ensaio", { titulo: "Ensaio depois" }), conferida("c", "Outra página")], {
      en: { "Ensaio (franchise)": { texto: varias }, Ensaio: { texto: varias }, "Outra página": { texto: varias } },
    });
    assert.deepEqual(fichas.map(({ autores }) => autores), [["Autora Um"], ["Autora Três"], []]);
  });
  await t.test("página que sumiu recebe ficha vazia, para não ser pedida de novo", async () => {
    const { fichas, enviados, ids } = await buscar([conferida("a"), conferida("b", "Estragada [x]")], {});
    assert.deepEqual(ids, ["a", "b"]);
    assert.deepEqual(fichas.map(({ autores, arte, revistas, resumo }) => [...autores, ...arte, ...revistas, resumo]), [[null], [null]]);
    assert.deepEqual(enviados("pt"), [], "Sem página em português, nada é pedido lá.");
  });
  await t.test("até 20 obras por pedido, com a resposta em partes", async () => {
    const obras = Array.from({ length: 25 }, (_, i) => conferida(String(i)));
    const nomes = obras.map(({ titulo }) => titulo);
    const { fichas, enviados } = await buscar(obras, {
      porParte: 12, en: Object.fromEntries(nomes.map((nome) => [nome, { texto: infobox({ author: nome }), introducao: emIngles, pt: nome }])), pt: Object.fromEntries(nomes.map((nome) => [nome, `${nome}: ${frase}`])),
    });
    assert.deepEqual(fichas.map(({ autores, resumo }) => [autores[0], resumo.texto]), nomes.map((nome) => [nome, `${nome}: ${frase}`]));
    assert.deepEqual([enviados("en"), enviados("pt")].map((lista) => lista.map((titulos) => titulos.split("|").length)), [[20, 20, 5], [20, 20, 5]]);
  });
});

test("toda ficha montada é aceita pela coleção, até de páginas estragadas", () => {
  const pedacos = ["{{", "}}", "[[", "]]", "|", "=", "ubl", "efn", "Autora", "Um", " ", "\n", "<br>", "<", ">", "(", ")", "試験", "&nbsp;", "'''", "*", "\ud83d", "a".repeat(90), "1", ".", "author"];
  let semente = 7;
  const sortear = () => { semente = (semente * 48271) % 2147483647; return semente; };
  for (let vez = 0; vez < 20000; vez += 1) {
    const texto = Array.from({ length: sortear() % 30 }, () => pedacos[sortear() % pedacos.length]).join("");
    const resumo = app.limparResumo(texto.repeat(5));
    const ficha = {
      consultadaEm, pagina: "Ensaio", autores: app.lerNomes(texto), arte: app.lerNomes(`{{ubl|${texto}}}`), revistas: app.lerNomes(texto.slice(3)),
      resumo: resumo ? { texto: resumo, idioma: "en", pagina: "Ensaio" } : null,
    };
    assert.ok(app.fichaValida(gravar(ficha)), JSON.stringify(texto));
  }
});

test("CA-58: a coleção aceita obras com e sem ficha e recusa a que estiver estragada", async (t) => {
  const manga = conferida("a", undefined, { ficha: fichaPronta() });
  const colecao = { versao: 2, arquivo: "", mangas: [manga, conferida("b")] };
  igual(app.lerBackup(JSON.stringify({ formato: "manga-backlog:backup", versao: 1, colecao })), gravar(colecao));
  /** @type {[string, (ficha: Dados) => unknown][]} */
  const estragos = [
    ["nula", () => null], ["texto", () => "sim"], ["data ilegível", (f) => ({ ...f, consultadaEm: "ontem" })], ["sem página", (f) => ({ ...f, pagina: "" })],
    ["autores fora de lista", (f) => ({ ...f, autores: "Autora" })], ["nome que não é texto", (f) => ({ ...f, revistas: [1] })], ["sem arte", (f) => ({ ...f, arte: undefined })],
    ["nome longo demais", (f) => ({ ...f, arte: ["a".repeat(81)] })], ["nomes demais", (f) => ({ ...f, autores: Array(7).fill("a") })],
    ["resumo ausente", (f) => ({ ...f, resumo: undefined })], ["resumo em texto", (f) => ({ ...f, resumo: "Era uma vez" })], ["resumo vazio", (f) => ({ ...f, resumo: { ...f.resumo, texto: "" } })],
    ["resumo enorme", (f) => ({ ...f, resumo: { ...f.resumo, texto: "a".repeat(5001) } })], ["outra língua", (f) => ({ ...f, resumo: { ...f.resumo, idioma: "fr" } })],
    ["marca de tradução estragada", (f) => ({ ...f, resumo: { ...f.resumo, traduzido: "sim" } })],
  ];
  for (const [nome, estragar] of estragos) {
    await t.test(nome, () => assert.throws(() => app.validarColecao(gravar({ ...colecao, mangas: [{ ...manga, ficha: estragar(manga.ficha) }] })),
      /Obra 1 \(«Ensaio a»\): autor, revista ou resumo inválidos\./));
  }
});

test("a ficha é pedida uma vez por página", () => {
  const casos = [
    [conferida("a"), true], [conferida("a", undefined, { ficha: fichaPronta() }), false], [conferida("a", "Outra", { ficha: fichaPronta() }), true],
    [conferida("a", null), false], [conferida("a", null, { ficha: fichaPronta() }), false], [{ id: "a", titulo: "Ensaio a" }, false],
  ];
  assert.deepEqual(casos.map(([manga]) => app.precisaDeFicha(manga)), casos.map(([, esperado]) => esperado));
});

/**
 * Conferidor numa página mínima, com o armazenamento em memória e a Wikipédia simulada.
 * @param {Dados[]} mangas @param {Parameters<typeof simularWikipedia>[0]} [paginas] @param {boolean} [autorizada]
 */
function simularConferidor(mangas, paginas, autorizada = true) {
  const wiki = simularWikipedia(paginas);
  /** @type {Map<string, Dados>} */
  const elementos = new Map();
  const elemento = () => {
    /** @type {Record<string, Function>} */
    const acoes = {};
    /** @type {Dados} */
    const criado = {
      hidden: true, open: false, textContent: "", dataset: {}, children: [], setAttribute() {}, append() {}, replaceChildren() {}, contains: () => false, focus() {}, showModal() {},
      addEventListener: (/** @type {string} */ tipo, /** @type {Function} */ acao) => { acoes[tipo] = acao; }, acionar: (/** @type {string} */ tipo) => acoes[tipo]({ preventDefault() {} }),
    };
    return criado;
  };
  const naPagina = (/** @type {string} */ seletor) => elementos.get(seletor) ?? elementos.set(seletor, elemento()).get(seletor) ?? {};
  const guardado = new Map([["colecao", JSON.stringify({ versao: 2, arquivo: "", mangas })]]);
  if (autorizada) guardado.set("conferencia", JSON.stringify({ autorizadaEm: consultadaEm }));
  /** @type {Dados[]} */
  const refeitos = [];
  /** @type {string[]} */
  const avisos = [];
  const andamento = naPagina("#progresso-contagens");
  Object.defineProperty(andamento, "textContent", { get: () => avisos.at(-1) ?? "", set: (texto) => { avisos.push(texto); } });
  const contexto = carregarApp({
    ...wiki.ambiente, document: { querySelector: naPagina, createElement: elemento, activeElement: null }, addEventListener() {}, navigator: {},
    localStorage: { getItem: (/** @type {string} */ chave) => guardado.get(chave) ?? null, setItem: (/** @type {string} */ chave, /** @type {string} */ valor) => guardado.set(chave, valor), removeItem: (/** @type {string} */ chave) => guardado.delete(chave) },
    chaveColecao: "colecao", chaveConferencia: "conferencia", colecaoSalva: null, colecaoEmPrevia: null, importando: false, podeSalvar: true,
    catalogo: gravar(mangas), obraAberta: null, titulos: { children: [] }, leiturasAtuais: { children: [] }, abrirManutencao: elemento(), menuManutencao: { querySelectorAll: () => [] },
  });
  Object.assign(contexto, { mostrarSugestoes() {}, refazerDadosDaObra: (/** @type {Dados} */ manga) => refeitos.push(manga) });
  return {
    ...wiki, contexto, refeitos, avisos, naPagina, conferidor: contexto.configurarConferencia(),
    salvas: () => JSON.parse(guardado.get("colecao") ?? "").mangas,
    /** @param {Dados[]} novas */
    trocarColecao: (novas) => { guardado.set("colecao", JSON.stringify({ versao: 2, arquivo: "", mangas: novas })); contexto.catalogo = gravar(novas); },
  };
}

test("CA-55: a ficha segue a autorização da conferência e não repete pedidos", async (t) => {
  const paginas = () => ({
    en: Object.fromEntries(["a", "b", "c"].map((id) => [`Ensaio ${id}`, { texto: infobox({ author: `Autora ${id}`, magazine: "Revista", volumes: 5 }), introducao: frase, pt: `Prova ${id}` }])),
    pt: { "Prova a": frase, "Prova b": frase, "Prova c": frase },
  });
  await t.test("sem autorização, nada sai do app; depois do clique, sim", async () => {
    const { conferidor, terminar, pedidos, naPagina, salvas } = simularConferidor([conferida("a")], paginas(), false);
    conferidor.continuar();
    naPagina("#conferir-contagens").acionar("click");
    await terminar();
    assert.equal(pedidos.length, 0);
    naPagina("#form-contagens").acionar("submit");
    await terminar();
    assert.deepEqual(salvas()[0].ficha.autores, ["Autora a"]);
  });
  await t.test("obras já conferidas ganham só a ficha, uma vez", async () => {
    const mangas = [conferida("a", undefined, { nota: 9, anotacoes: "Minhas", progresso: { unidade: "capitulo", valor: "3" } }), conferida("b"), conferida("c", null)];
    const { conferidor, terminar, pedidos, enviados, salvas, avisos, contexto } = simularConferidor(mangas, paginas());
    conferidor.continuar();
    await terminar();
    assert.deepEqual([enviados("en"), enviados("pt")], [["Ensaio a|Ensaio b"], ["Prova a|Prova b"]]);
    assert.equal(pedidos.length, 2, "Os números não são consultados de novo.");
    for (const [indice, salva] of salvas().entries()) {
      const { ficha, ...resto } = salva;
      assert.deepEqual(resto, mangas[indice], "Só a ficha muda.");
      assert.equal(!!ficha, indice < 2);
    }
    assert.ok(avisos.includes("Buscando autor, revista e resumo: faltam 2 obras."), avisos.join("\n"));
    assert.match(avisos.at(-1) ?? "", /^Conferência concluída\. /);
    assert.deepEqual(gravar(contexto.catalogo[0].ficha), salvas()[0].ficha, "A tela usa o mesmo dado.");
    conferidor.continuar();
    await terminar();
    assert.equal(pedidos.length, 2);
  });
  await t.test("obra nova é conferida e depois ganha a ficha", async () => {
    const { conferidor, terminar, salvas } = simularConferidor([{ id: "a", titulo: "Ensaio a", situacao: "Próximos" }], paginas());
    conferidor.continuar();
    await terminar();
    assert.deepEqual([salvas()[0].conferencia.contagens.pagina, salvas()[0].ficha.pagina, salvas()[0].ficha.resumo.pagina], ["Ensaio a", "Ensaio a", "Prova a"]);
  });
  await t.test("mais de 20 obras vão em lotes, e a obra aberta é atualizada", async () => {
    const mangas = Array.from({ length: 45 }, (_, i) => conferida(String(i)));
    const { conferidor, terminar, enviados, salvas, refeitos, contexto } = simularConferidor(mangas, { en: { "Ensaio 30": { texto: infobox({ author: "Autora" }) } } });
    contexto.obraAberta = { id: "30" };
    conferidor.continuar();
    await terminar();
    assert.deepEqual(enviados("en").map((titulos) => titulos.split("|").length), [20, 20, 5]);
    assert.ok(salvas().every((/** @type {Dados} */ manga) => manga.ficha));
    assert.deepEqual(refeitos.map(({ id, ficha }) => [id, ficha.autores.join()]), [["30", "Autora"]]);
  });
});

test("CA-58: falha, desligamento e mudança no meio não perdem dados", async (t) => {
  const en = { "Ensaio a": { texto: infobox({ author: "Autora" }), introducao: frase }, Outra: { texto: infobox({ author: "Outra autora" }) } };
  await t.test("limite de uso: para, espera e tenta de novo", async () => {
    const { conferidor, terminar, salvas, avisos } = simularConferidor([conferida("a")], { en, falhas: [{ status: 429, espera: "120" }] });
    conferidor.continuar();
    await terminar();
    assert.ok(avisos.some((aviso) => /^As fontes não responderam\. O que já foi conferido está salvo\. Nova tentativa/.test(aviso)));
    assert.deepEqual(salvas()[0].ficha.autores, ["Autora"]);
  });
  await t.test("fontes fora do ar: desiste depois de algumas tentativas, sem mexer na coleção", async () => {
    const mangas = [conferida("a")];
    const { conferidor, terminar, salvas, pedidos } = simularConferidor(mangas, { falhas: Array.from({ length: 50 }, () => new TypeError("Failed to fetch")) });
    conferidor.continuar();
    await terminar();
    assert.deepEqual([salvas(), pedidos.length], [mangas, 4]);
  });
  await t.test("cada lote é gravado antes do próximo", async () => {
    const mangas = Array.from({ length: 45 }, (_, i) => conferida(String(i)));
    const falhas = [undefined, ...Array.from({ length: 10 }, () => new TypeError("Failed to fetch"))];
    const { conferidor, terminar, salvas } = simularConferidor(mangas, { falhas });
    conferidor.continuar();
    await terminar();
    assert.equal(salvas().filter((/** @type {Dados} */ manga) => manga.ficha).length, 20);
  });
  await t.test("desligada no meio, nada é gravado", async () => {
    const mangas = [conferida("a")];
    const { conferidor, terminar, salvas, naPagina, avisos } = simularConferidor(mangas, { en });
    conferidor.continuar();
    naPagina("#desligar-contagens").acionar("click");
    await terminar();
    assert.deepEqual(salvas(), mangas);
    assert.match(avisos.at(-1) ?? "", /^Conferência automática desligada/);
  });
  await t.test("obra removida ou conferida em outra página durante a consulta não recebe a ficha antiga", () => {
    const { contexto, trocarColecao, salvas } = simularConferidor([]);
    trocarColecao([conferida("a", "Outra"), conferida("b")]);
    const fichas = new Map([["a", fichaPronta()], ["x", fichaPronta()], ["b", fichaPronta({ pagina: "Ensaio b" })]].map(([id, { consultadaEm: _, ...ficha }]) => /** @type {any} */ ([id, ficha])));
    igual(contexto.gravarFichas(fichas, consultadaEm).map((/** @type {Dados} */ { id }) => id), ["b"]);
    assert.deepEqual(salvas().map((/** @type {Dados} */ { ficha }) => ficha?.pagina), [undefined, "Ensaio b"]);
  });
});

/** Elemento fictício, com o mínimo que os detalhes usam. */
class Elemento {
  /** @type {any} */
  static emFoco = null;
  /** @param {string} [tag] */
  constructor(tag = "") {
    this.tag = tag;
    this.className = "";
    this.texto = "";
    /** @type {any} */
    this.pai = null;
    /** @type {any[]} */
    this.children = [];
    /** @type {Dados} */
    this.dataset = {};
    /** @type {Record<string, string>} */
    this.atributos = {};
    /** @type {Function} */
    this.click = () => {};
  }

  get textContent() { return this.texto + this.children.map((filho) => filho.textContent ?? filho).join("|"); }
  set textContent(texto) { this.texto = texto; }
  /** @param {any[]} itens */
  append(...itens) { this.children.push(...itens); for (const item of itens) if (item instanceof Elemento) item.pai = this; }
  /** @param {string} nome @param {string} valor */
  setAttribute(nome, valor) { this.atributos[nome] = valor; }
  /** @param {string} _ @param {Function} acao */
  addEventListener(_, acao) { this.click = acao; }
  focus() { Elemento.emFoco = this; }
  /** @returns {any[]} */
  todos() { return this.children.flatMap((filho) => filho instanceof Elemento ? [filho, ...filho.todos()] : []); }
  /** @param {any} outro */
  contains(outro) { return this.todos().includes(outro); }
  /** @param {any} outro */
  isEqualNode(outro) { return this.tag === outro.tag && this.textContent === outro.textContent && JSON.stringify(this.atributos) === JSON.stringify(outro.atributos); }
  /** @param {string} seletor @returns {any} */
  closest(seletor) { return `.${this.className}` === seletor ? this : this.pai?.closest(seletor) ?? null; }
  /** @param {any} outro */
  replaceWith(outro) { this.pai.children[this.pai.children.indexOf(this)] = outro; outro.pai = this.pai; }
  /** @param {string} seletor @returns {any[]} classe, tag, atributo ou o último pedaço dentro da classe do primeiro */
  querySelectorAll(seletor) {
    const [dentroDe, resto] = seletor.split(/ (?=[^,]*$)/);
    if (resto && !seletor.includes(",")) return this.querySelectorAll(dentroDe).flatMap((item) => item.querySelectorAll(resto));
    const partes = seletor.split(", ");
    return this.todos().filter((item) => partes.some((parte) => {
      const [, nome, , valor] = /^\[([\w-]+)(="(.*)")?\]$/.exec(parte) ?? [];
      if (!nome) return parte === `.${item.className}` || parte === item.tag;
      const chave = nome.replace("data-", "").replace(/-(\w)/g, (_, letra) => letra.toUpperCase());
      const atual = nome.startsWith("data-") ? item.dataset[chave] : item.atributos[nome];
      return atual !== undefined && (valor === undefined || atual === valor);
    }));
  }
  /** @param {string} seletor */
  querySelector(seletor) { return this.querySelectorAll(seletor)[0] ?? null; }
}

/** Detalhes de uma obra abertos na página simulada. @param {Dados} manga @param {Dados} [dados] */
function abrirDetalhes(manga, dados = {}) {
  Elemento.emFoco = null;
  const guardado = new Map([["colecao", JSON.stringify({ versao: 2, arquivo: "", mangas: [manga] })]]);
  const catalogo = [gravar(manga)];
  const detalhesObra = new Elemento("article");
  const contexto = carregarApp({
    document: { createElement: (/** @type {string} */ tag) => new Elemento(tag), get activeElement() { return Elemento.emFoco; } }, detalhesObra, catalogo, obraAberta: catalogo[0],
    chaveColecao: "colecao", colecaoSalva: null, localStorage: { getItem: (/** @type {string} */ chave) => guardado.get(chave), setItem: (/** @type {string} */ chave, /** @type {string} */ valor) => guardado.set(chave, valor) }, ...dados,
  });
  const estado = new Elemento("p");
  estado.dataset.estadoDetalhes = "";
  detalhesObra.append(new Elemento("h2"), estado, contexto.criarDadosDaObra(catalogo[0]));
  return {
    contexto, catalogo, guardado, estado,
    dados: () => detalhesObra.querySelector(".dados-obra"),
    resumo: () => detalhesObra.querySelector(".resumo-obra"),
    botao: (/** @type {string} */ texto) => detalhesObra.querySelectorAll("button").find((item) => item.textContent === texto),
    salva: () => JSON.parse(guardado.get("colecao") ?? "").mangas[0],
  };
}
const emIngles = (/** @type {string} */ texto = `${frase}\nSecond paragraph.`) => conferida("a", undefined, { ficha: fichaPronta({ resumo: { texto, idioma: "en", pagina: "Ensaio a" } }) });

test("CA-54 e CA-56: os detalhes mostram a ficha, com o crédito da Wikipédia", async (t) => {
  await t.test("linhas de quem fez e de onde saiu, só com o que existe", () => {
    igual(app.linhasDaFicha({ ficha: fichaPronta({ autores: ["Um", "Dois"], arte: ["Três"], revistas: ["Alfa", "Beta"] }) }), [["Autores", "Um, Dois"], ["Arte", "Três"], ["Revistas", "Alfa, Beta"]]);
    igual(app.linhasDaFicha({}), []);
    const { dados } = abrirDetalhes(conferida("a", undefined, { ficha: fichaPronta({ autores: [], revistas: ["Alfa"], resumo: null }) }));
    assert.deepEqual(dados().querySelectorAll("dt").map((/** @type {any} */ item) => item.textContent).slice(0, 3), ["Revista", "Publicação", "Capítulos"]);
    assert.equal(dados().querySelector(".resumo-obra"), null);
  });
  await t.test("resumo curto, inteiro, com a página e a licença", () => {
    const { resumo, botao } = abrirDetalhes(conferida("a", undefined, { ficha: fichaPronta({ resumo: { texto: frase, idioma: "pt", pagina: "Ensaio (mangá)" } }) }), { tradutorDisponivel: true });
    assert.match(resumo().textContent, /\|Trecho da \|?Wikipédia: Ensaio \(mangá\)\| · \|CC BY-SA 4\.0$/);
    assert.deepEqual(resumo().querySelectorAll("a").map((/** @type {any} */ { href, rel }) => [href, rel]), [
      ["https://pt.wikipedia.org/wiki/Ensaio_(mang%C3%A1)", "noopener noreferrer"], ["https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br", "noopener noreferrer"],
    ]);
    assert.deepEqual([botao("Ler mais"), botao("Traduzir resumo")], [undefined, undefined]);
  });
  await t.test("resumo longo abre e fecha, e continua aberto quando os detalhes são refeitos", () => {
    const { contexto, resumo, botao, catalogo } = abrirDetalhes(conferida("a", undefined, { ficha: fichaPronta({ resumo: { texto: `${frase} `.repeat(6).trim(), idioma: "pt", pagina: "Ensaio a" } }) }));
    const paragrafo = () => resumo().querySelector("p");
    assert.deepEqual([paragrafo().className, botao("Ler mais").atributos["aria-expanded"]], ["encurtado", "false"]);
    botao("Ler mais").click();
    assert.deepEqual([paragrafo().className, botao("Ler menos").atributos["aria-expanded"]], ["", "true"]);
    botao("Ler menos").focus();
    contexto.refazerDadosDaObra(catalogo[0]);
    assert.deepEqual([paragrafo().className, Elemento.emFoco === botao("Ler menos")], ["", true]);
    const doMais = contexto.criarDadosDaObra(catalogo[0]).querySelector(".resumo-obra");
    assert.equal(doMais.querySelector("p").className, "", "Um passo da leitura refaz os detalhes inteiros.");
    Object.assign(contexto, { titulos: { children: [] }, renderizarDetalhes() {}, posicionarDetalhes() {}, levarAAltura() {}, detalhesObra: { querySelector: () => ({ focus() {} }) } });
    contexto.abrirDetalhes(catalogo[0], { closest: () => null, getBoundingClientRect: () => ({ top: 0 }) });
    assert.equal(contexto.criarDadosDaObra(catalogo[0]).querySelector(".resumo-obra p").className, "encurtado", "Ao abrir os detalhes, ele começa encurtado.");
  });
  await t.test("o texto da fonte aparece como texto, nunca como HTML", () => {
    assert.doesNotMatch(codigoApp, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
  });
});

/** Tradutor do navegador simulado. @param {{traduzir?: (texto: string) => any, criar?: (opcoes: Dados) => any, estado?: string}} [opcoes] */
function simularTradutor({ traduzir = (texto) => `PT ${texto}`, criar = () => {}, estado = "downloadable" } = {}) {
  /** @type {any[]} */
  const chamadas = [];
  const Translator = {
    availability: async (/** @type {Dados} */ idiomas) => { chamadas.push(["disponivel", gravar(idiomas)]); return estado; },
    create: async (/** @type {Dados} */ opcoes) => {
      chamadas.push(["criar", opcoes.sourceLanguage, opcoes.targetLanguage]);
      await criar(opcoes);
      return { translate: async (/** @type {string} */ texto) => { chamadas.push(["traduzir", texto]); return traduzir(texto); }, destroy: () => { chamadas.push(["fechar"]); } };
    },
  };
  return { chamadas, ambiente: { Translator, self: { Translator }, tradutorDisponivel: true } };
}

test("CA-57: o botão de traduzir só aparece quando dá para traduzir", async (t) => {
  await t.test("o app pergunta ao navegador sem baixar nada", async () => {
    for (const [estado, esperado] of [["available", true], ["downloadable", true], ["unavailable", false]]) {
      const { ambiente, chamadas } = simularTradutor({ estado: String(estado) });
      assert.equal(await carregarApp(ambiente).consultarTradutor(), esperado);
      assert.deepEqual(chamadas, [["disponivel", { sourceLanguage: "en", targetLanguage: "pt" }]]);
    }
    assert.equal(await carregarApp({ self: {} }).consultarTradutor(), false, "Firefox e Safari.");
    const comErro = { availability: async () => { throw new Error("bloqueado"); } };
    assert.equal(await carregarApp({ Translator: comErro, self: { Translator: comErro } }).consultarTradutor(), false);
  });
  await t.test("sem tradutor, ou na prévia de uma planilha, fica o texto em inglês", () => {
    for (const dados of [{}, { tradutorDisponivel: true, catalogoEditavel: false }]) {
      const { botao, resumo } = abrirDetalhes(emIngles(), dados);
      assert.equal(botao("Traduzir resumo"), undefined);
      assert.equal(resumo().querySelector("p").lang, "en");
      assert.match(resumo().textContent, /Só há resumo em inglês\. Trecho da \|?Wikipédia: Ensaio a/);
    }
  });
});

test("CA-57: a tradução acontece no aparelho, é gravada e diz que é automática", async () => {
  const { ambiente, chamadas } = simularTradutor({ criar: ({ monitor }) => {
    monitor({ addEventListener: (/** @type {string} */ tipo, /** @type {Function} */ ouvir) => { if (tipo === "downloadprogress") ouvir({ loaded: 0.4 }); } });
    assert.equal(tela.resumo().querySelector(".andamento-traducao").textContent, "Baixando o idioma, só na primeira vez: 40%.");
  } });
  const manga = emIngles();
  const tela = abrirDetalhes(manga, ambiente);
  const { contexto, resumo, botao, salva, estado } = tela;
  botao("Traduzir resumo").focus();
  const primeira = contexto.traduzirResumo(tela.catalogo[0]);
  assert.deepEqual(chamadas.map(([nome]) => nome), ["criar"], "O navegador só baixa o idioma se o pedido vier junto do clique.");
  assert.equal(botao("Traduzir resumo").atributos["aria-disabled"], "true");
  await contexto.traduzirResumo(tela.catalogo[0]);
  await primeira;
  assert.deepEqual(chamadas, [["criar", "en", "pt"], ["traduzir", frase], ["traduzir", "Second paragraph."], ["fechar"]], "O segundo clique não traduz de novo.");
  const { ficha, ...resto } = salva();
  assert.deepEqual(ficha, { ...manga.ficha, resumo: { texto: `PT ${frase}\nPT Second paragraph.`, idioma: "pt", pagina: "Ensaio a", traduzido: true } });
  assert.deepEqual(resto, gravar({ ...manga, ficha: undefined }), "O resto da obra não muda.");
  assert.equal(resumo().querySelector("p").lang, "pt-BR");
  assert.match(resumo().textContent, /Tradução automática do seu navegador, pode ter erros\. Trecho em inglês da \|?Wikipédia: Ensaio a/);
  assert.equal(resumo().querySelector("a").href, "https://en.wikipedia.org/wiki/Ensaio_a", "O original continua a um clique.");
  assert.deepEqual([botao("Traduzir resumo"), estado.textContent, Elemento.emFoco === resumo().querySelector("h3")], [undefined, "Resumo traduzido.", true]);
});

test("CA-57: se a tradução falha, o texto em inglês continua", async (t) => {
  /** @type {[string, Parameters<typeof simularTradutor>[0], RegExp][]} */
  const casos = [
    ["idioma que não baixou", { criar: () => { throw new Error("NetworkError"); } }, /^Não foi possível traduzir agora\. O texto em inglês continua aqui\.$/],
    ["erro ao traduzir", { traduzir: () => { throw new Error("QuotaExceededError"); } }, /^Não foi possível traduzir agora/],
    ["tradução vazia", { traduzir: () => " " }, /^Não foi possível traduzir agora/],
  ];
  for (const [nome, opcoes, aviso] of casos) {
    await t.test(nome, async () => {
      const manga = emIngles();
      const { ambiente } = simularTradutor(opcoes);
      const { contexto, catalogo, resumo, botao, salva } = abrirDetalhes(manga, ambiente);
      await contexto.traduzirResumo(catalogo[0]);
      assert.deepEqual(salva(), manga);
      assert.match(resumo().querySelector(".andamento-traducao").textContent, aviso);
      assert.equal(botao("Traduzir resumo").atributos["aria-disabled"], "false", "Dá para tentar de novo.");
    });
  }
  await t.test("obra que mudou de título ou saiu da coleção durante a tradução", async () => {
    for (const [mangas, aviso] of /** @type {[Dados[], RegExp][]} */ ([
      [[conferida("a", "Outra", { titulo: "Outra" })], /O resumo mudou/], [[conferida("a", undefined, { ficha: fichaPronta() })], /O resumo mudou/], [[], /não está mais na coleção/],
    ])) {
      const { ambiente } = simularTradutor();
      const { contexto, catalogo, guardado, resumo } = abrirDetalhes(emIngles(), ambiente);
      const depois = JSON.stringify({ versao: 2, arquivo: "", mangas });
      const traducao = contexto.traduzirResumo(catalogo[0]);
      guardado.set("colecao", depois);
      await traducao;
      assert.equal(guardado.get("colecao"), depois);
      assert.match(resumo().querySelector(".andamento-traducao").textContent, aviso);
    }
  });
  await t.test("detalhes fechados no meio: a tradução é gravada, e a tela não é tocada", async () => {
    const { ambiente } = simularTradutor();
    const { contexto, catalogo, salva, estado } = abrirDetalhes(emIngles(), ambiente);
    const traducao = contexto.traduzirResumo(catalogo[0]);
    contexto.obraAberta = null;
    await traducao;
    assert.deepEqual([salva().ficha.resumo.traduzido, catalogo[0].ficha.resumo.traduzido, estado.textContent], [true, true, ""]);
  });
});

test("CA-55: a página diz de onde vêm autor, revista e resumo", () => {
  assert.match(pagina, /Autor, revista e resumo: Wikipédia em inglês e <a href="https:\/\/pt\.wikipedia\.org\/"[^>]*>em português<\/a>, sob a licença <a href="https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\//);
  assert.match(codigoApp, /títulos da sua coleção irão para a Kitsu e a Wikipédia, em inglês e em português; nada mais é enviado\. De lá vêm também autor, revista e resumo\./);
  assert.match(codigoApp, /Só os títulos vão para a Kitsu e a Wikipédia, em inglês e em português\./);
});
