// @ts-check
"use strict";

// Testes da conferência de volumes e capítulos, com textos fictícios e fontes simuladas, sem acesso à internet.
// Execute na pasta do projeto: node --test

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createContext, runInContext } = require("node:vm");

/** @typedef {Record<string, any>} Dados */
/** @typedef {{status?: number, espera?: string, dados?: unknown}} RespostaSimulada */

const pasta = join(__dirname, "..");
const [codigoApp, codigoCapas, codigoContagens] = ["app.js", "capas.js", "contagens.js"].map((nome) => readFileSync(join(pasta, nome), "utf8"));
const hoje = "2026-12-22";

// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const declaracoesDoApp = [
  ...["publicacoes", "unidadesProgresso", "situacoesLeitura", "formatoBackup"].map((nome) => {
    const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
    assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
    return trecho[0];
  }),
  ...codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [],
].join("\n");

/** @param {Dados} [ambiente] @returns {Dados} ambiente novo, sem consultas anteriores */
function carregar(ambiente = {}) {
  const contexto = createContext({
    URL, URLSearchParams, AbortController, AbortSignal, Date, setTimeout, clearTimeout, crypto,
    fetch: async () => { throw new Error("Este teste não deveria consultar a rede."); }, ...ambiente,
  });
  for (const codigo of [codigoCapas, codigoContagens, declaracoesDoApp]) runInContext(codigo, contexto);
  return contexto;
}

const app = carregar();

/** Compara sem o protótipo, que muda entre o teste e o ambiente isolado. @param {unknown} obtido @param {unknown} esperado @param {string} [nome] */
function igual(obtido, esperado, nome) {
  assert.deepEqual(JSON.parse(JSON.stringify(obtido ?? null)), esperado, nome);
}

/** @param {Dados} campos @returns {string} */
const ficha = (campos) => `{{Infobox animanga/Print\n${Object.entries(campos).map(([nome, valor]) => `| ${nome} = ${valor}\n`).join("")}}}`;

/** @param {number} numero @param {Dados} [campos] @returns {string} volume lançado no Japão, salvo indicação */
const volume = (numero, campos = {}) => `{{Graphic novel list\n${Object.entries({
  VolumeNumber: numero, OriginalRelDate: `{{Start date|${2000 + numero}|1|5}}`, ...campos,
}).map(([nome, valor]) => ` | ${nome} = ${valor}\n`).join("")}}}`;

/** @param {number} quantidade @param {(numero: number) => Dados} [campos] @returns {string} */
const volumes = (quantidade, campos = () => ({})) => Array.from({ length: quantidade }, (_, i) => volume(i + 1, campos(i + 1))).join("\n");

/** @param {string} texto @param {string[]} [listas] @param {Dados | null} [kitsu] @returns {Dados} */
const contar = (texto, listas = [], kitsu = null) => app.contarNaWikipedia("Ensaio", app.lerFicha(texto, ["Ensaio"]), listas, kitsu, hoje);

test("reconhece os formatos de numeração dos capítulos", async (t) => {
  /** @type {[string, string, number][]} */
  const casos = [
    ["lista numerada com início", "{{Numbered list|start=135\n|{{Nihongo|\"Um\"|一|Ichi}}\n|\"Dois\"\n|\"Três\"\n}}", 137],
    ["lista numerada sem início", "{{Numbered list|\"Um\"|\"Dois\"}}", 2],
    ["parâmetros de aparência não são capítulos", "{{Numbered list|start=5|type=disc|list_style=margin:0|item_style=color:red\n|\"Um\"\n}}", 5],
    ["lista gerada por módulo", "{{#invoke:list|ordered|start=879\n|\"Um\"\n|\"Dois\"\n}}", 880],
    ["número e ponto", "* 675. {{nihongo|\"Fim\"|終}}\n* 676. \"Depois\"", 676],
    ["número colado ao asterisco", "*107. \"Fim\"", 107],
    ["nome da unidade antes do número", "*Round 1494: \"Fim\"", 1494],
    ["unidade abreviada", "* Ch. 88: \"Fim\"", 88],
    ["faixa de capítulos", "* Chapters 97–102", 102],
    ["faixa depois de dois-pontos", "*Mission: 128–137\n*Short Mission: 19", 137],
    ["itens de uma lista sem marcador", "{{Unbulleted list\n|111. \"Um\"\n|Bonus Chapter: \"Extra\"\n|113. \"Dois\"\n}}", 113],
    ["negrito antes do número", "* '''44. Fim'''", 44],
    ["lista dentro de outra é um item só", "{{Numbered list|\"Um\"|\"Dois\"|{{Numbered list|\"a\"|\"b\"}}|\"Quatro\"}}", 4],
    ["a lista de dentro também conta", "{{Numbered list|{{Numbered list|start=40|\"a\"|\"b\"}}|\"Dois\"}}", 41],
    ["número impossível", "{{Numbered list|start=99999999999999999999|\"Um\"}}", 0],
    ["sem números", "* \"Um\"\n* Bonus", 0],
    ["número no meio do texto não conta", "* The story of 300 men", 0],
  ];
  for (const [nome, texto, maior] of casos) await t.test(nome, () => assert.equal(app.maiorCapitulo(texto), maior));
  await t.test("o limite descarta anos soltos na página", () => assert.equal(app.maiorCapitulo("* 88. \"Fim\"\n* 2011. Edição", 188), 88));
});

test("lê as datas de lançamento nos formatos da Wikipédia", async (t) => {
  /** @type {[string, string | undefined][]} */
  const casos = [
    ["{{Start date|2019|3|4}}", "2019-03-04"],
    ["{{dts|2021|11|5|format=mdy}}", "2021-11-05"],
    ["{{Start date|2019|3}}", "2019-03-01"],
    ["March 4, 2019", "2019-03-04"],
    ["4 March 2019", "2019-03-04"],
    ["2019-03-04", "2019-03-04"],
    ["March 2019", "2019-03-01"],
    ["December 17, 2008 (regular)<br>November 5, 2008 (limited)", "2008-11-05"],
    ["TBA", undefined],
    ["", undefined],
  ];
  for (const [texto, data] of casos) await t.test(texto || "vazio", () => assert.equal(app.primeiraData(texto), data));
});

test("escolhe a ficha do mangá certo", async (t) => {
  const principal = ficha({ type: "Manga", title: "", volumes: 14 });
  const continuacao = ficha({ title: "''Ensaio'': depois", volumes: "16 (list)" });
  const romance = ficha({ type: "Light novel", volumes: 22 });
  /** @type {[string, string, string[], string | undefined][]} nome, página, títulos da obra e volumes da ficha escolhida */
  const casos = [
    ["pelo título da ficha", principal + continuacao, ["Ensaio: Depois"], "16 (list)"],
    ["pelo outro título da Kitsu", principal + continuacao, ["Shiken", "Ensaio Depois"], "16 (list)"],
    ["sem título igual, a que não é de outra obra", ficha({ title: "Conto" }) + continuacao + principal, ["Ensaio"], "14"],
    ["o romance de origem não é o mangá", romance + ficha({ type: "novel", title: "Ensaio", volumes: 3 }) + principal, ["Ensaio"], "14"],
    ["a única com volumes, mesmo com outro título", ficha({ title: "Webcomic" }) + ficha({ title: "Remake", volumes: 38 }), ["Ensaio"], "38"],
    ["várias obras com outros títulos são ambíguas", ficha({ title: "Parte 1", volumes: 2 }) + ficha({ title: "Parte 2", volumes: 5 }), ["Ensaio"], undefined],
    ["comentários e referências não atrapalham", "{{Infobox animanga/Print <!-- }} -->\n| volumes = 9<ref name=\"a\">{{cite|volumes=3}}</ref>\n}}", ["Ensaio"], "9"],
    ["página só com o romance", romance, ["Ensaio"], undefined],
    ["página de outro assunto", "{{Infobox person|name=Ensaio}}", ["Ensaio"], undefined],
  ];
  for (const [nome, pagina, titulos, esperado] of casos) await t.test(nome, () => assert.equal(app.lerFicha(pagina, titulos)?.volumes, esperado));
});

test("encontra a lista de volumes do mangá", async (t) => {
  igual(app.lerEnderecoDaLista({ volume_list: "[[List of Ensaio chapters#Depois|lista]]" }), { lista: "List of Ensaio chapters", secao: "Depois" });
  igual(app.lerEnderecoDaLista({ chapter_list: "#List of volumes" }), { lista: "", secao: "List of volumes" });
  igual(app.lerEnderecoDaLista({}), { lista: "", secao: "" });
  igual(app.lerListasDivididas("[[List of ''Ensaio'' chapters]] {{:List of Ensaio chapters (1–20)}} [[List of Ensaio chapters (21–current)|''List of Ensaio chapters (21–current)'']]"),
    ["List of Ensaio chapters (1–20)", "List of Ensaio chapters (21–current)"]);

  const pagina = `== Antes ==\n${volumes(9)}\n== ''Ensaio'' ==\n${volumes(2)}\n=== Parte ===\n${volume(3)}\n== Ensaio ==\n${volumes(5)}\n== Fim ==\n${volume(6)}`;
  /** @type {[string, string, string, number][]} nome, texto, seção indicada e quantidade de volumes no trecho */
  const casos = [
    ["seção indicada, com as subseções", pagina, "ensaio", 3],
    ["segunda seção com o mesmo título", pagina, "Ensaio_2", 5],
    ["título que termina em número", `== Ensaio ==\n${volumes(4)}\n== Ensaio 2 ==\n${volumes(7)}`, "Ensaio 2", 7],
    ["seção que não existe", pagina, "Outra", 9],
    ["sem seção indicada", pagina, "", 9],
    ["lista do romance antes da lista do mangá", `== Light novels ==\n${volumes(16)}\n== Manga ==\n${volumes(4)}`, "", 4],
    ["a seção do mangá sem volumes não serve", `== Manga ==\nTexto\n== Volumes ==\n${volumes(4)}`, "", 4],
  ];
  for (const [nome, texto, secao, quantidade] of casos) {
    await t.test(nome, () => assert.equal(app.lerVolumes(app.recortarLista(texto, secao)).length, quantidade));
  }
});

test("conta volumes lançados e separa a edição que reúne volumes", async (t) => {
  /** @type {[string, Dados, Dados][]} nome, contagem obtida e campos esperados */
  const casos = [
    ["obra completa", contar(ficha({ volumes: 3, last: "June 2004" }), [volumes(3, (n) => ({ LicensedRelDate: `May 1, ${2010 + n}`, LicensedISBN: `978-1-00-00000${n}-0` }))]),
      { completa: true, japoneses: 3, americanos: 3, livros: null }],
    ["só o ano do fim basta", contar(ficha({ volumes: 3, last: "2004" })), { completa: true, japoneses: 3, americanos: null }],
    ["hiato não é fim", contar(ficha({ volumes: 3, last: "June 2004 (on hiatus)" })), { completa: false }],
    ["em publicação", contar(ficha({ volumes: 3, last: "present" })), { completa: false }],
    ["volume anunciado e volume sem data não saíram",
      contar(ficha({ volumes: 2 }), [volumes(4, (n) => (n === 3 ? { OriginalRelDate: "January 19, 2027" } : n === 4 ? { OriginalRelDate: "" } : { LicensedRelDate: n === 2 ? "January 19, 2027" : "May 2020" }))]),
      { japoneses: 2, americanos: 1 }],
    ["o mesmo ISBN reúne volumes", contar(ficha({ volumes: 4, last: "2004" }), [volumes(4, (n) => ({ LicensedRelDate: "May 1, 2012", LicensedISBN: `978-1-00-00000${Math.ceil(n / 2)}-0` }))]),
      { japoneses: 4, americanos: 4, livros: 2 }],
    ["ISBN repetido em datas diferentes é erro de digitação", contar(ficha({ volumes: 4, last: "2004" }), [volumes(4, (n) => ({ LicensedRelDate: `May 1, ${2010 + n}`, LicensedISBN: "978-1-00-000001-0" }))]),
      { americanos: 4, livros: null }],
    ["em andamento, a lista pode estar 2 volumes à frente da ficha", contar(ficha({ volumes: 3 }), [volumes(5)]), { japoneses: 5 }],
    ["3 à frente já é outra contagem", contar(ficha({ volumes: 3 }), [volumes(6, () => ({ LicensedRelDate: "May 1, 2012" }))]), { japoneses: 3, americanos: null }],
    ["em obra completa, a lista precisa ser igual", contar(ficha({ volumes: 3, last: "2004" }), [volumes(4)]), { japoneses: 3 }],
    ["lista atrasada não serve", contar(ficha({ volumes: 8 }), [volumes(5, () => ({ LicensedRelDate: "May 1, 2012" }))]), { japoneses: 8, americanos: null }],
    ["numeração que recomeça é de outra obra", contar(ficha({ volumes: 3, last: "2004" }), [`${volumes(3)}\n${volumes(2)}`]), { japoneses: 3 }],
    ["referência sem conteúdo não engole o campo seguinte",
      contar(ficha({ volumes: 2, last: "2004" }), [volumes(2, (n) => ({ OriginalRelDate: `May 1, ${2000 + n}<ref name="a"/>`, LicensedRelDate: `May 1, ${2010 + n}<ref>{{cite web|date=June 1, 2030}}</ref>` }))]),
      { japoneses: 2, americanos: 2 }],
    ["partes de uma lista dividida se somam", contar(ficha({ volumes: 4, last: "2004" }), [volume(3) + volume(4), volumes(2)]), { japoneses: 4 }],
    ["lista com uma data só, sem a do Japão à parte", contar(ficha({ volumes: 2, last: "2004" }), [volumes(2, () => ({ OriginalRelDate: "", RelDate: "May 2003", LicensedRelDate: "May 2012" }))]),
      { japoneses: 2, americanos: 2 }],
    ["volume americano sem a data japonesa não passa dos lançados no Japão",
      contar(ficha({ volumes: 3 }), [volumes(4, (n) => ({ LicensedRelDate: "May 1, 2012", ...(n === 4 && { OriginalRelDate: "" }) }))]), { japoneses: 3, americanos: 3 }],
    ["número negativo na ficha", contar(ficha({ volumes: "-4" })), { japoneses: null }],
    ["número grande demais na ficha", contar(ficha({ volumes: "9".repeat(30) })), { japoneses: null }],
    ["sem número na ficha, a lista não tem com o que ser comparada", contar(ficha({ volumes: "{{ubl|7 (Part 1)|13 (Part 2)}}", last: "2004" }), [volumes(7)]),
      { completa: true, japoneses: null, americanos: null }],
  ];
  for (const [nome, obtido, esperado] of casos) {
    await t.test(nome, () => {
      igual(Object.fromEntries(Object.keys(esperado).map((campo) => [campo, obtido[campo]])), esperado);
      conferir(obra(undefined), obtido);
    });
  }
  await t.test("chaves fora do lugar não escondem volumes nem mudam a ordem", () => {
    const semFecho = `${volumes(3).replace("}}\n{{Graphic", "\n{{Graphic")}\n}}`;
    const comChaveAMais = volumes(3).replace("\n{{Graphic", "\n{{{Graphic");
    for (const texto of [semFecho, comChaveAMais]) igual(app.lerVolumes(texto).map((/** @type {Dados} */ { numero }) => numero), [1, 2, 3]);
    const comCapitulos = `${volumes(3, (n) => ({ ChapterList: `* ${n * 10}. "Fim"` })).replace("}}\n{{Graphic", "\n{{Graphic")}\n}}`;
    igual(app.lerVolumes(comCapitulos).map((/** @type {Dados} */ { capitulo }) => capitulo), [10, 20, 30], "Cada volume fica só com os seus capítulos.");
  });
});

test("lê o último capítulo e descarta os números que não servem", async (t) => {
  /** @param {(numero: number) => string} texto @returns {(numero: number) => Dados} */
  const capitulos = (texto) => (numero) => ({ ChapterList: texto(numero) });
  const dezPorVolume = capitulos((n) => `* ${n * 10}. "Fim"`);
  /** @type {[string, Dados, number | null][]} */
  const casos = [
    ["obra completa usa o último volume", contar(ficha({ volumes: 3, last: "2004" }), [`${volumes(3, dezPorVolume)}\n* 99. "Extra"`]), 30],
    ["em andamento, contam os capítulos ainda fora dos volumes", contar(ficha({ volumes: 3 }), [`${volumes(3, dezPorVolume)}\n{{Numbered list|start=31|"Um"|"Dois"}}`]), 32],
    ["ano solto na página não é capítulo", contar(ficha({ volumes: 3 }), [`${volumes(3, dezPorVolume)}\n* 2011. Edição`]), 30],
    ["colunas de capítulos", contar(ficha({ volumes: 2, last: "2004" }), [volumes(2, (n) => ({ ChapterListCol1: `* ${n * 10 - 5}. "a"`, ChapterListCol2: `* ${n * 10}. "b"` }))]), 20],
    ["numeração que recomeça a cada volume", contar(ficha({ volumes: 9, last: "2004" }), [volumes(9, capitulos(() => "* 7. \"Fim\""))]), null],
    ["a Kitsu difere mais de 10% com os mesmos volumes", contar(ficha({ volumes: 3, last: "2004" }), [volumes(3, dezPorVolume)], { volumes: 3, capitulos: 60 }), null],
    ["a Kitsu com outros volumes não descarta", contar(ficha({ volumes: 3, last: "2004" }), [volumes(3, dezPorVolume)], { volumes: 2, capitulos: 60 }), 30],
    ["lista que não vale não dá capítulos", contar(ficha({ volumes: 9, last: "2004" }), [volumes(3, dezPorVolume)]), null],
    ["capítulos sem número", contar(ficha({ volumes: 3, last: "2004" }), [volumes(3, capitulos(() => "* \"Fim\""))]), null],
  ];
  for (const [nome, obtido, ultimo] of casos) await t.test(nome, () => assert.equal(obtido.ultimoCapitulo, ultimo));
});

test("uma página estragada não trava a leitura nem esconde os números", async (t) => {
  /** @param {string} trecho @param {number} letras @returns {string} */
  const repetir = (trecho, letras) => trecho.repeat(Math.ceil(letras / trecho.length));
  /** @param {string} abertura @param {number} letras @param {string} [meio] @returns {string} modelos um dentro do outro, todos com fecho */
  const aninhar = (abertura, letras, meio = "") => {
    const vezes = Math.ceil(letras / (abertura.length + 2));
    return abertura.repeat(vezes) + meio + "}}".repeat(vezes);
  };
  const capitulos = "\n* 1. Um\n* 2. Dois\n";
  /** @param {Dados} [campos] @returns {string} */
  const pagina = (campos) => `${ficha({ volumes: 1 })}\n${volume(1, { ChapterList: capitulos, ...campos })}\n`;
  /** Uma expressão que volta atrás várias vezes leva de 3 segundos a minutos em cada uma. @type {[string, string][]} */
  const casos = [
    ["um = seguido de muitos espaços", `${pagina()}=${repetir(" ", 2000)}`],
    ["linha só de =", pagina() + repetir("=", 80000)],
    ["referências sem fecho", pagina() + repetir("<ref", 100000)],
    ["comentários sem fecho", pagina() + repetir("<!--", 160000)],
    ["nomes de listas sem fim", pagina() + repetir("List of ", 400000)],
    ["nomes de listas sem fecho", pagina() + repetir("List of a chapters (", 16000)],
    ["linhas vazias", pagina() + repetir("\n", 100000)],
    ["item seguido de muitos espaços", `${pagina()}*${repetir(" ", 200000)}`],
    ["modelos sem fecho", pagina() + repetir("{{Graphic novel list\n", 600000)],
    ["palavra enorme na lista numerada", pagina({ ChapterList: `{{Numbered list|${repetir("start", 150000)}|Dois}}` })],
    ["centenas de milhares de itens", pagina() + repetir("*1.\n", 800000)],
    ["DEF-03: listas uma dentro da outra", pagina({ ChapterList: capitulos + aninhar("{{Numbered list|", 300000) })],
    ["DEF-03: volumes um dentro do outro", pagina() + aninhar("{{Graphic novel list|", 300000)],
    ["DEF-03: fichas uma dentro da outra", pagina() + aninhar("{{Infobox animanga/Print|", 400000)],
    ["DEF-03: datas uma dentro da outra", pagina({ OriginalRelDate: `January 5, 2001 ${aninhar("{{a|2001|1", 600000, "}x")}` })],
  ];
  for (const [nome, texto] of casos) {
    await t.test(nome, () => {
      const inicio = performance.now();
      const { japoneses, ultimoCapitulo } = contar(texto, [app.recortarLista(texto, "")]);
      app.lerListasDivididas(texto);
      assert.deepEqual([japoneses, ultimoCapitulo], [1, 2]);
      assert.ok(performance.now() - inicio < 1500, "A leitura passou de 1,5 segundo.");
    });
  }
});

const semFonte = { completa: null, japoneses: null, americanos: null, livros: null, ultimoCapitulo: null, kitsuVolumes: null, kitsuCapitulos: null };

/** @param {Dados} campos @returns {Dados} */
const fatos = (campos) => ({ pagina: "Ensaio", ...semFonte, completa: true, ...campos });

/** Números públicos de 22/12/2026, do critério CA-11. */
const publicos = {
  climber: fatos({ japoneses: 17, americanos: 14, livros: 7, kitsuVolumes: 17, kitsuCapitulos: 170 }),
  vinland: fatos({ japoneses: 29, americanos: 29, livros: 15, ultimoCapitulo: 220, kitsuVolumes: 29, kitsuCapitulos: 220 }),
  bleach: fatos({ japoneses: 74, americanos: 74, ultimoCapitulo: 686, kitsuVolumes: 74, kitsuCapitulos: 706 }),
  oshi: fatos({ japoneses: 16, americanos: 14, ultimoCapitulo: 166, kitsuVolumes: 16, kitsuCapitulos: 168 }),
  onePiece: fatos({ completa: false, japoneses: 116, americanos: 113, ultimoCapitulo: 1202 }),
  kingdom: fatos({ completa: false, japoneses: 81, americanos: 14, ultimoCapitulo: 897 }),
  tokyo: fatos({ japoneses: 16, americanos: 16, ultimoCapitulo: 179, kitsuVolumes: 16, kitsuCapitulos: 179 }),
  chainsaw: fatos({ japoneses: 24, americanos: 22, ultimoCapitulo: 232, kitsuVolumes: 11, kitsuCapitulos: 97 }),
};

/** @param {string | undefined} valor @param {Dados} [campos] @returns {Dados} obra fictícia; com valor, lida por volume */
const obra = (valor, campos = {}) => ({
  id: "a", titulo: "Ensaio", situacao: "Lendo", ...(valor && { progresso: { unidade: "volume", valor } }), ...campos,
});

/** @param {Dados} manga @param {Dados} contagens @param {string} [data] @returns {Dados} a mesma obra, já conferida */
function conferir(manga, contagens, data = `${hoje}T12:00:00.000Z`) {
  const antes = JSON.stringify(manga);
  const conferencia = app.conferirObra(manga, contagens, data);
  assert.equal(JSON.stringify(manga), antes, "A decisão não pode alterar a obra.");
  assert.equal(app.conferenciaValida(JSON.parse(JSON.stringify(conferencia))), true, "A conferência precisa ser aceita de volta.");
  return { ...manga, conferencia };
}

/** @param {Dados} manga @param {string} [unidade] @returns {unknown[]} total em uso, marca e edição */
function emUso(manga, unidade = "volume") {
  const { edicao } = app.contagemEmVigor(manga, unidade) ?? {};
  return [app.totalParaCalculo(manga, unidade), app.marcaDaContagem(manga, unidade), ...(edicao ? [edicao] : [])];
}

test("CA-11: os totais seguem a edição e o progresso", async (t) => {
  const { climber, vinland, bleach, oshi, onePiece, kingdom, tokyo, chainsaw } = publicos;
  /** @type {[string, Dados, Dados, unknown[], unknown[]][]} nome, obra, fontes, volumes e capítulos esperados */
  const casos = [
    ["The Climber no volume 5", obra("5", { volumes: "17", capitulos: "170" }), climber, [17, "conferido", "japonesa"], [170, "conferido"]],
    ["The Climber sem números na coleção", obra("5"), climber, [17, "conferido", "japonesa"], [170, "não conferido"]],
    ["The Climber com a edição americana completa", obra("5", { volumes: "17", capitulos: "170" }), { ...climber, americanos: 17, livros: 8 }, [17, "conferido", "japonesa"], [170, "conferido"]],
    ["Vinland Saga", obra(undefined), vinland, [29, "conferido", "japonesa"], [220, "conferido"]],
    ["Vinland Saga com 15 livros na coleção", obra("7", { volumes: "15" }), vinland, [15, "conferido", "reunida"], [220, "conferido"]],
    ["Bleach", obra(undefined, { volumes: "74", capitulos: "706" }), bleach, [74, "conferido", "americana"], [686, "conferido"]],
    ["Oshi no Ko", obra(undefined), oshi, [16, "conferido", "japonesa"], [166, "conferido"]],
    ["One Piece", obra(undefined, { volumes: "110+", capitulos: "1100+" }), onePiece, [113, "conferido", "americana"], [1202, "conferido"]],
    ["One Piece no volume 114", obra("114", { volumes: "110+" }), onePiece, [116, "conferido", "japonesa"], [1202, "conferido"]],
    ["Kingdom", obra(undefined), kingdom, [81, "conferido", "japonesa"], [897, "conferido"]],
    ["Kingdom com leitura iniciada", obra("5"), kingdom, [81, "conferido", "japonesa"], [897, "conferido"]],
    ["Tokyo Ghoul:re", obra(undefined), tokyo, [16, "conferido", "americana"], [179, "conferido"]],
    ["Chainsaw Man sem número", obra(undefined), chainsaw, [24, "a revisar", "japonesa"], [232, "a revisar"]],
    ["Chainsaw Man com 24", obra(undefined, { volumes: "24", capitulos: "232" }), chainsaw, [24, "conferido", "japonesa"], [232, "conferido"]],
  ];
  for (const [nome, manga, fontes, esperadoVolumes, esperadoCapitulos] of casos) {
    await t.test(nome, () => {
      const conferida = conferir(manga, fontes);
      assert.deepEqual(emUso(conferida), esperadoVolumes);
      assert.deepEqual(emUso(conferida, "capitulo"), esperadoCapitulos);
    });
  }
  await t.test("tempo de The Climber no volume 5, antes e depois do último livro", () => {
    for (const fontes of [climber, { ...climber, americanos: 17, livros: 8 }]) {
      const cartao = app.restanteDaLeitura(conferir(obra("5", { publicacao: "Complete", volumes: "17", capitulos: "170", tempo: "15 h" }), fontes));
      igual([...cartao.quantidades, cartao.marcaDoTotal, cartao.tempos[0]], ["Faltam 12 volumes", "≈ 120 capítulos", "conferido", "10 h 35 restantes (estimativa)"]);
    }
  });
  assert.equal(app.capitulosExtras(bleach), 20);
  assert.equal(app.capitulosExtras(chainsaw), 0, "Diferença acima de 10% não é de extras.");
});

test("marca os volumes conforme as contagens que concordam", async (t) => {
  const completa = fatos({ japoneses: 20 });
  const aberta = fatos({ completa: false, japoneses: 20, americanos: 15 });
  const daKitsu = { fonteCadastro: { provedor: "Kitsu" } };
  /** @type {[string, Dados, Dados, unknown[]][]} */
  const casos = [
    ["minha e Wikipédia", obra(undefined, { volumes: "20" }), completa, [20, "conferido", "japonesa"]],
    ["Kitsu e Wikipédia trocam a minha antes da leitura", obra(undefined, { volumes: "18" }), { ...completa, kitsuVolumes: 20 }, [20, "conferido", "japonesa"]],
    ["minha e Kitsu", obra(undefined, { volumes: "11" }), { ...completa, kitsuVolumes: 11 }, [11, "conferido"]],
    ["a minha não conta se veio da Kitsu", obra(undefined, { volumes: "11", ...daKitsu }), { ...completa, kitsuVolumes: 11 }, [11, "a revisar"]],
    ["registro antigo, de outra fonte, conta", obra(undefined, { volumes: "11", fonteCadastro: { consultadaEm: hoje } }), { ...completa, kitsuVolumes: 11 }, [11, "conferido"]],
    ["três números diferentes", obra(undefined, { volumes: "18" }), { ...completa, kitsuVolumes: 19 }, [18, "a revisar"]],
    ["dois números diferentes, sem o meu", obra(undefined, { volumes: "~18" }), { ...completa, kitsuVolumes: 19 }, [20, "a revisar", "japonesa"]],
    ["só a Wikipédia", obra(undefined), completa, [20, "não conferido", "japonesa"]],
    ["só a Wikipédia e a minha veio da Kitsu", obra(undefined, { volumes: "18", ...daKitsu }), completa, [18, "não conferido"]],
    ["só a Kitsu", obra(undefined), fatos({ ...semFonte, kitsuVolumes: 19 }), [19, "não conferido"]],
    ["sem a ficha, a minha igual à da Kitsu não basta", obra(undefined, { volumes: "19" }), fatos({ ...semFonte, kitsuVolumes: 19 }), [19, "não conferido"]],
    ["ficha sem o número: a minha igual à da Kitsu basta em obra completa", obra(undefined, { volumes: "19" }), fatos({ kitsuVolumes: 19 }), [19, "conferido"]],
    ["ficha sem o número: a minha discorda da Kitsu", obra(undefined, { volumes: "18" }), fatos({ kitsuVolumes: 19 }), [18, "a revisar"]],
    ["ficha sem o número e a minha veio da Kitsu", obra(undefined, { volumes: "19", ...daKitsu }), fatos({ kitsuVolumes: 19 }), [19, "não conferido"]],
    ["ficha sem o número, em andamento", obra(undefined, { volumes: "19" }), fatos({ completa: false, kitsuVolumes: 19 }), [19, "não conferido"]],
    ["nenhuma fonte", obra(undefined, { volumes: "18" }), fatos(semFonte), [18, "não conferido"]],
    ["nenhum número", obra(undefined), fatos(semFonte), [null, "não conferido"]],
    ["em andamento, basta a Wikipédia", obra(undefined, { volumes: "9" }), aberta, [15, "conferido", "americana"]],
    ["americana abaixo de dois terços", obra(undefined), { ...aberta, americanos: 13 }, [20, "conferido", "japonesa"]],
    ["americana que reúne volumes não vale como volume", obra(undefined), { ...aberta, livros: 8 }, [20, "conferido", "japonesa"]],
    ["em andamento, a Kitsu discorda", obra(undefined), { ...aberta, kitsuVolumes: 9 }, [15, "a revisar", "americana"]],
    ["em andamento, a minha confirma a Wikipédia", obra(undefined, { volumes: "20" }), { ...aberta, kitsuVolumes: 9 }, [15, "conferido", "americana"]],
    ["em andamento, a Kitsu confirma a edição japonesa", obra(undefined), { ...aberta, kitsuVolumes: 20 }, [15, "conferido", "americana"]],
  ];
  for (const [nome, manga, fontes, esperado] of casos) await t.test(nome, () => assert.deepEqual(emUso(conferir(manga, fontes)), esperado));
});

test("marca os capítulos e trata até 10% de diferença como extras", async (t) => {
  const completa = fatos({ japoneses: 20, kitsuVolumes: 20 });
  /** @param {string} capitulos @param {Dados} [campos] */
  const com = (capitulos, campos) => obra(undefined, { capitulos, ...campos });
  /** @type {[string, Dados, Dados, unknown[]][]} */
  const casos = [
    ["vale o último capítulo", com("210"), { ...completa, ultimoCapitulo: 200, kitsuCapitulos: 210 }, [200, "conferido"]],
    ["10% ainda são extras", com(""), { ...completa, ultimoCapitulo: 200, kitsuCapitulos: 220 }, [200, "conferido"]],
    ["11% já não são", com(""), { ...completa, ultimoCapitulo: 200, kitsuCapitulos: 221 }, [200, "a revisar"]],
    ["mais de 10% é discordância", com("150"), { ...completa, kitsuVolumes: 12, ultimoCapitulo: 200, kitsuCapitulos: 120 }, [150, "a revisar"]],
    ["minha e Kitsu contra a Wikipédia", com("120"), { ...completa, kitsuVolumes: 12, ultimoCapitulo: 200, kitsuCapitulos: 120 }, [120, "conferido"]],
    ["só a Wikipédia", com("419+"), { ...completa, kitsuVolumes: null, ultimoCapitulo: 430 }, [430, "não conferido"]],
    ["sem o último, vale a minha", com("205"), { ...completa, kitsuCapitulos: 200 }, [205, "conferido"]],
    ["sem o último, a minha discorda da Kitsu", com("150"), { ...completa, kitsuCapitulos: 200 }, [150, "a revisar"]],
    ["sem o último nem a minha, a Kitsu com os mesmos volumes", com("~190"), { ...completa, kitsuCapitulos: 200 }, [200, "não conferido"]],
    ["a Kitsu com outros volumes não serve", com("~190"), { ...completa, kitsuVolumes: 12, kitsuCapitulos: 120 }, [null, "não conferido"]],
    ["em andamento e sem o último, nada muda", com("~190"), { ...completa, completa: false, kitsuCapitulos: 200 }, [null, "não conferido"]],
    ["em andamento, a minha antiga não discorda", com("90"), { ...completa, completa: false, ultimoCapitulo: 200 }, [200, "conferido"]],
    ["em andamento, a Kitsu discorda", com(""), { ...completa, completa: false, ultimoCapitulo: 200, kitsuCapitulos: 90 }, [200, "a revisar"]],
    ["sem a ficha, a Kitsu é a única fonte", com("~190"), fatos({ ...semFonte, kitsuCapitulos: 201 }), [201, "não conferido"]],
  ];
  for (const [nome, manga, fontes, esperado] of casos) await t.test(nome, () => assert.deepEqual(emUso(conferir(manga, fontes), "capitulo"), esperado));
});

test("proteções: progresso, edição em uso e total manual", async (t) => {
  const completa = fatos({ japoneses: 29, kitsuVolumes: 29 });
  const aberta = fatos({ completa: false, japoneses: 116, americanos: 113 });
  /** @param {Dados} manga @param {...Dados} fontes consultas em sequência */
  const conferirEmSequencia = (manga, ...fontes) => fontes.reduce((atual, fonte) => conferir(atual, fonte), manga);
  /** @type {[string, Dados, unknown[]][]} */
  const casos = [
    ["obra completa com leitura iniciada não troca sozinha", conferir(obra("7", { volumes: "14" }), completa), [14, "a revisar"]],
    ["sem leitura iniciada, troca", conferir(obra(undefined, { volumes: "14" }), completa), [29, "conferido", "japonesa"]],
    ["leitura por capítulo não depende da edição", conferir(obra(undefined, { volumes: "14", progresso: { unidade: "capitulo", valor: "80" } }), completa), [29, "conferido", "japonesa"]],
    ["número da coleção menor que o progresso não está em uso", conferir(obra("20", { volumes: "14" }), completa), [29, "conferido", "japonesa"]],
    ["total das fontes menor que o progresso", conferir(obra("30", { volumes: "31" }), completa), [31, "a revisar"]],
    ["nenhum número cabe no progresso", conferir(obra("30"), completa), [null, "a revisar"]],
    ["em andamento, a mesma edição cresce", conferirEmSequencia(obra("100"), aberta, { ...aberta, japoneses: 118, americanos: 115 }), [115, "conferido", "americana"]],
    ["em andamento, o total não encolhe sozinho", conferirEmSequencia(obra("100"), aberta, { ...aberta, americanos: 112 }), [113, "a revisar", "americana"]],
    ["a edição japonesa em uso continua japonesa", conferirEmSequencia(obra("20"), { ...aberta, americanos: 60 }, { ...aberta, americanos: 110 }), [116, "conferido", "japonesa"]],
    ["sem leitura iniciada, a edição segue a regra", conferirEmSequencia(obra(undefined), { ...aberta, americanos: 60 }, { ...aberta, americanos: 110 }), [110, "conferido", "americana"]],
    ["número acima da americana é da japonesa", conferir(obra("20", { volumes: "115" }), aberta), [116, "conferido", "japonesa"]],
    ["número acima da japonesa pede revisão", conferir(obra("20", { volumes: "120" }), aberta), [120, "a revisar"]],
    ["quando a obra termina, o total em uso espera a pessoa", conferirEmSequencia(obra("100"), aberta, { ...aberta, completa: true, kitsuVolumes: 116 }), [113, "a revisar", "americana"]],
    ["consulta sem a edição em uso não troca de edição", conferirEmSequencia(obra("100"), aberta, { ...aberta, americanos: null }), [113, "não conferido", "americana"]],
    ["consulta sem a ficha mantém o total", conferirEmSequencia(obra("100", { volumes: "108" }), aberta, fatos(semFonte)), [113, "não conferido", "americana"]],
    ["número provisório acompanha a única fonte", conferirEmSequencia(obra(undefined), fatos({ japoneses: 16 }), fatos({ japoneses: 17 })), [17, "não conferido", "japonesa"]],
    ["sem leitura iniciada, a dúvida nova volta ao meu número", conferirEmSequencia(obra(undefined, { volumes: "18" }), completa, { ...completa, kitsuVolumes: 28 }), [18, "a revisar"]],
    ["sem número meu, a dúvida nova usa o da Wikipédia", conferirEmSequencia(obra(undefined), completa, { ...completa, japoneses: 30 }), [30, "a revisar", "japonesa"]],
    ["edição japonesa em uso continua sem a ficha", conferirEmSequencia(obra(undefined, { volumes: "18" }), completa, fatos({ ...semFonte, kitsuVolumes: 20 })), [29, "não conferido", "japonesa"]],
    ["livros da edição que reúne volumes crescem com os lançamentos",
      conferirEmSequencia(obra("5", { volumes: "7" }), publicos.climber, { ...publicos.climber, americanos: 17, livros: 8 }), [8, "conferido", "reunida"]],
    ["quem passou dos livros não está contando livros", conferir(obra("16", { volumes: "15" }), publicos.vinland), [29, "conferido", "japonesa"]],
    ["total manual vale mais que o conferido", conferir(obra("7", { volumes: "14", totaisParaCalculo: { volume: { total: 15, tempoMesmoEscopo: false } } }), completa), [15, "", "japonesa"]],
    ["total manual igual ao conferido leva a marca", conferir(obra("7", { volumes: "14", totaisParaCalculo: { volume: { total: 29, tempoMesmoEscopo: false } } }), completa), [29, "conferido", "japonesa"]],
  ];
  for (const [nome, manga, esperado] of casos) await t.test(nome, () => assert.deepEqual(emUso(manga), esperado));

  await t.test("o total gravado nunca é menor que o progresso", () => {
    igual(conferir(obra("30"), completa).conferencia.volumes, { marca: "a revisar", total: null });
    const capitulos = obra(undefined, { capitulos: "100", progresso: { unidade: "capitulo", valor: "120" } });
    igual(conferir(capitulos, { ...completa, ultimoCapitulo: 130, kitsuCapitulos: 80 }).conferencia.capitulos, { marca: "a revisar", total: 130 });
  });
  for (const [volumes, meu] of [["110+", null], ["113", 113]]) {
    await t.test(`progresso que passa da edição americana segue na japonesa e volta, com ${volumes} na coleção`, () => {
      const manga = conferir(obra("113", { volumes }), aberta);
      assert.deepEqual(emUso(manga), [113, "conferido", "americana"]);
      manga.progresso.valor = "114";
      assert.deepEqual(emUso(manga), [116, "conferido", "japonesa"]);
      manga.progresso.valor = "117";
      assert.deepEqual(emUso(manga), [meu, "a revisar"]);
      manga.progresso.valor = "14";
      assert.deepEqual(emUso(manga), [113, "conferido", "americana"]);
    });
  }
  await t.test("número da coleção já conferido deixa de valer quando o progresso passa dele", () => {
    const manga = conferir(obra("29", { volumes: "29" }), completa);
    assert.deepEqual(emUso(manga), [29, "conferido", "japonesa"]);
    manga.progresso.valor = "30";
    assert.deepEqual(emUso(manga), [29, "a revisar"]);
  });
  await t.test("sem segunda contagem, o progresso acima do número da coleção não muda a marca", () => {
    assert.deepEqual(emUso(conferir(obra("30", { volumes: "29" }), fatos(semFonte))), [29, "não conferido"]);
  });
  await t.test("capítulo além do último conhecido não usa um total menor", () => {
    const manga = conferir(obra(undefined, { capitulos: "1100+", progresso: { unidade: "capitulo", valor: "1202.5" } }), publicos.onePiece);
    assert.deepEqual(emUso(manga, "capitulo"), [null, "a revisar"]);
    assert.equal(app.dadosDeProgresso(manga).restante, "Total exato desconhecido.");
  });
});

test("DEF-01 e DEF-02: com leitura por volume, a edição em uso não muda sozinha", async (t) => {
  const { climber, kingdom } = publicos;
  const aberta = fatos({ completa: false, japoneses: 116, americanos: 113 });
  const adiante = { ...aberta, japoneses: 117, americanos: 114 };
  const manual = { totaisParaCalculo: { volume: { total: 81, tempoMesmoEscopo: false } } };
  /** @param {Dados} manga @param {...(Dados | string)} passos consultas às fontes ou novos progressos, em sequência */
  const seguir = (manga, ...passos) => passos.reduce((/** @type {Dados} */ atual, passo) => typeof passo === "string"
    ? { ...atual, progresso: { unidade: "volume", valor: passo } } : conferir(atual, passo), manga);
  /** @type {[string, Dados, unknown[]][]} */
  const casos = [
    ["quem passou da americana continua na japonesa", seguir(obra("100", { volumes: "110+" }), aberta, "114", adiante), [117, "conferido", "japonesa"]],
    ["o mesmo com o número da americana na coleção", seguir(obra("100", { volumes: "113" }), aberta, "114", adiante), [117, "conferido", "japonesa"]],
    ["o mesmo com a americana em dúvida", seguir(obra("100", { volumes: "113" }), aberta, { ...aberta, americanos: 112 }, "114"), [116, "a revisar", "japonesa"]],
    ["quem passou da americana, quando a obra termina", seguir(obra("100"), aberta, "114", { ...aberta, completa: true, japoneses: 118, kitsuVolumes: 118 }), [116, "a revisar", "japonesa"]],
    ["quem passou também da japonesa continua nela", seguir(obra("100"), aberta, "117", aberta, { ...aberta, japoneses: 120, americanos: 118 }), [120, "conferido", "japonesa"]],
    ["quem lê a japonesa e passa do total continua nela", seguir(obra("16"), { ...aberta, japoneses: 17, americanos: 9 }, "18", { ...aberta, japoneses: 17, americanos: 9 }, { ...aberta, japoneses: 19, americanos: 18 }), [19, "conferido", "japonesa"]],
    ["a edição continua registrada enquanto vale o número da coleção", seguir(seguir(obra(undefined, { volumes: "20" }), { ...aberta, japoneses: 17, americanos: 9 }), "18", fatos(semFonte), { ...aberta, japoneses: 21, americanos: 20 }), [21, "conferido", "japonesa"]],
    ["contagem americana que encolhe não leva à japonesa", seguir(obra("113"), aberta, { ...aberta, americanos: 112 }), [113, "a revisar", "americana"]],
    ["americana que passa a reunir volumes não leva à japonesa", seguir(obra("100"), aberta, { ...aberta, livros: 57 }), [113, "a revisar", "americana"]],
    ["número igual ao da americana é dela", seguir(obra("5", { volumes: "14" }), kingdom), [14, "conferido", "americana"]],
    ["e cresce com ela", seguir(obra("5", { volumes: "14" }), kingdom, { ...kingdom, japoneses: 82, americanos: 15 }), [15, "conferido", "americana"]],
    ["número menor que o da americana pode ser de qualquer uma", seguir(obra("5", { volumes: "10" }), kingdom), [10, "a revisar"]],
    ["número menor que o de livros também", seguir(obra("5", { volumes: "6" }), { ...climber, completa: false }), [6, "a revisar"]],
    ["número maior que o de livros é da japonesa", seguir(obra("5", { volumes: "8" }), { ...climber, completa: false }), [17, "conferido", "japonesa"]],
    ["sem leitura iniciada, vale a regra da edição", seguir(obra(undefined, { volumes: "14" }), kingdom), [81, "conferido", "japonesa"]],
    ["com total manual, também", seguir(obra("5", { volumes: "14", ...manual }), kingdom), [81, "conferido", "japonesa"]],
    ["quem passou dos livros conhecidos não vai para a japonesa", seguir(obra("7", { volumes: "7" }), climber, "8", climber), [7, "a revisar"]],
    ["quem lê a americana não passa a contar livros", seguir(seguir(obra(undefined, { volumes: "7" }), { ...aberta, japoneses: 5, americanos: 4 }), "2", { ...climber, completa: false }), [4, "a revisar", "americana"]],
    ["e volta a contar livros quando a fonte alcança", seguir(obra("7", { volumes: "7" }), climber, "8", climber, { ...climber, americanos: 17, livros: 8 }), [8, "conferido", "reunida"]],
  ];
  for (const [nome, manga, esperado] of casos) await t.test(nome, () => assert.deepEqual(emUso(manga), esperado));
  await t.test("nem um total manual apaga a edição da leitura", () => {
    const naJaponesa = seguir(obra("20", { volumes: "100", fonteCadastro: { provedor: "Kitsu" }, ...manual }), { ...aberta, americanos: 70 });
    const emDuvida = seguir(naJaponesa, { ...aberta, americanos: 100, kitsuVolumes: 90 }, { ...aberta, americanos: 100 });
    delete emDuvida.totaisParaCalculo;
    assert.deepEqual(emUso(emDuvida), [116, "conferido", "japonesa"]);
  });
  await t.test("na dúvida, a pessoa escolhe entre as duas edições e o número dela", () => {
    igual(app.opcoesDeTotal(seguir(obra("5", { volumes: "10" }), kingdom), "volume").map((/** @type {Dados} */ { texto }) => texto), ["Usar 14", "Usar 81", "Manter o meu (10)"]);
  });
});

test("capítulos e tempo da obra inteira não são divididos só pelos volumes americanos", async (t) => {
  const { climber, vinland, onePiece, kingdom } = publicos;
  /** @param {string} volumes @param {Dados} [campos] @returns {Dados} obra em andamento no volume 5 */
  const noQuinto = (volumes, campos) => obra("5", { publicacao: "Ongoing", volumes, capitulos: "897", tempo: "150 h", ...campos });
  /** @param {string} volumes @param {Dados} [campos] @returns {Dados} obra completa no volume 5 */
  const completa = (volumes, campos) => noQuinto(volumes, { publicacao: "Complete", capitulos: "170", tempo: "15 h", ...campos });
  /** @param {string} unidade @param {number} total @param {boolean} [tempoMesmoEscopo] @returns {Dados} */
  const manual = (unidade, total, tempoMesmoEscopo = false) => ({ [unidade]: { total, tempoMesmoEscopo } });
  /** @param {string} valor @returns {Dados} */
  const noCapitulo = (valor) => ({ progresso: { unidade: "capitulo", valor } });
  /** @param {Dados} manga @param {number | null} total @returns {Dados} depois da escolha da pessoa */
  const escolher = (manga, total) => {
    const escolhida = structuredClone(manga);
    app.escolherTotal(escolhida, "volume", total);
    return escolhida;
  };
  const kingdomInteira = ["Faltam 9 volumes publicados", "≈ 100 capítulos", "16 h 40 para ficar em dia (estimativa)", "1 h 51 por volume"];
  const kingdomAte10 = ["Faltam 5 volumes publicados", "≈ 55 capítulos", "9 h 16 para ficar em dia (estimativa)", "1 h 51 por volume"];
  const quatorze = fatos({ japoneses: 16, americanos: 14, ultimoCapitulo: 166, kitsuVolumes: 16, kitsuCapitulos: 166 });
  const quinzeDeDezesseis = conferir(conferir(completa("14", { capitulos: "166", tempo: "16 h" }), quatorze), { ...quatorze, americanos: 15 });
  const oshiNoKo = ["Faltam 9 volumes", "≈ 93 capítulos", "9 h restantes (estimativa)", "1 h por volume"];
  const obraInteira = ["Faltam 7 volumes", "≈ 140 capítulos", "14 h restantes (estimativa)", "2 h por volume"];
  /** @param {string} volumes @param {number | null} americanos @param {Dados} [campos] @returns {Dados} obra completa, de 24 volumes no Japão */
  const outraDivisao = (volumes, americanos, campos) => conferir(completa(volumes, { capitulos: "240", tempo: "24 h", ...campos }),
    fatos({ japoneses: 24, americanos, ultimoCapitulo: 240, kitsuVolumes: 24 }));
  /** @param {string} capitulos @returns {Dados} só a Kitsu informa o último capítulo */
  const soNaKitsu = (capitulos) => conferir(noQuinto("14", { capitulos, tempo: "25 h" }), { ...kingdom, ultimoCapitulo: null, kitsuCapitulos: 897 });
  /** @type {[string, Dados, string[]][]} nome, obra conferida e linhas do cartão */
  const casos = [
    ["14 volumes americanos de 81", conferir(noQuinto("14"), kingdom), kingdomInteira],
    ["sem os capítulos na coleção", conferir(noQuinto("14", { capitulos: "" }), kingdom), kingdomInteira],
    ["nenhum número de capítulos, só o tempo", conferir(noQuinto("", { capitulos: "", tempo: "20 h" }), fatos({ completa: false, japoneses: 20, americanos: 15 })),
      ["Faltam 10 volumes publicados", "10 h para ficar em dia (estimativa)", "1 h por volume"]],
    ["contagem antiga de obra sem edição americana", conferir(noQuinto("10", { capitulos: "", tempo: "24 h" }), fatos({ completa: false, japoneses: 24, kitsuVolumes: 11, ultimoCapitulo: 240 })),
      ["Faltam 5 volumes publicados", "≈ 50 capítulos", "5 h para ficar em dia (estimativa)", "1 h por volume"]],
    ["edição escolhida pela pessoa", escolher(conferir(noQuinto("10"), kingdom), 14), kingdomInteira],
    ["coleção só com os capítulos e o tempo da edição americana", conferir(noQuinto("14", { capitulos: "150", tempo: "25 h" }), kingdom),
      ["Faltam 9 volumes publicados", "≈ 100 capítulos", "16 h 37 para ficar em dia (estimativa)", "1 h 51 por volume"]],
    ["contagem antiga, ainda a revisar", conferir(noQuinto("10", { capitulos: "110", tempo: "18 h" }), kingdom),
      ["Faltam 5 volumes publicados", "≈ 55 capítulos", "9 h 04 para ficar em dia (estimativa)", "1 h 49 por volume"]],
    ["quem registra por capítulo", conferir(noQuinto("110+", { capitulos: "1100+", tempo: "110 h", ...noCapitulo("500") }), onePiece),
      ["Faltam 702 capítulos publicados", "≈ 68 volumes", "70 h 12 para ficar em dia (estimativa)", "6 min por capítulo"]],
    ["livros 2 em 1 que não chegaram ao fim da obra", conferir(completa("7"), climber),
      ["Faltam 2 volumes", "≈ 40 capítulos", "3 h 32 restantes (estimativa)", "1 h 46 por volume"]],
    ["livros 2 em 1 com os capítulos só desses livros", conferir(completa("7", { capitulos: "140", tempo: "14 h" }), climber),
      ["Faltam 2 volumes", "≈ 40 capítulos", "4 h restantes (estimativa)", "2 h por volume"]],
    ["livros 2 em 1 que já trazem a obra inteira", conferir(completa("15", { capitulos: "220", tempo: "30 h" }), vinland),
      ["Faltam 10 volumes", "≈ 147 capítulos", "20 h restantes (estimativa)", "2 h por volume"]],
    ["edição americana mantida depois do fim da obra", conferir(conferir(noQuinto("14"), kingdom), { ...kingdom, completa: true, kitsuVolumes: 81 }), kingdomInteira],
    ["o mesmo, com mais um volume lançado nos EUA", conferir(conferir(noQuinto("14"), kingdom), { ...kingdom, completa: true, americanos: 15, kitsuVolumes: 81 }), kingdomInteira],
    ["o mesmo, quando a americana alcança a japonesa", conferir(conferir(noQuinto("14"), kingdom), { ...kingdom, completa: true, americanos: 81, kitsuVolumes: 81 }), kingdomInteira],
    ["obra completa contada pelo número da americana", conferir(completa("10", { capitulos: "200", tempo: "20 h" }), fatos({ japoneses: 20, americanos: 10, ultimoCapitulo: 200, kitsuVolumes: 20 })),
      ["Faltam 5 volumes", "≈ 50 capítulos", "5 h restantes (estimativa)", "1 h por volume"]],
    ["total manual igual ao da americana", conferir(noQuinto("81", { totaisParaCalculo: manual("volume", 14) }), kingdom), kingdomInteira],
    ["total manual igual ao dos livros", conferir(completa("17", { totaisParaCalculo: manual("volume", 7) }), climber),
      ["Faltam 2 volumes", "≈ 40 capítulos", "3 h 32 restantes (estimativa)", "1 h 46 por volume"]],
    ["o tempo já confirmado para os 14 volumes não muda", conferir(noQuinto("81", { tempo: "25 h", totaisParaCalculo: manual("volume", 14, true) }), kingdom),
      ["Faltam 9 volumes publicados", "≈ 100 capítulos", "16 h 04 para ficar em dia (estimativa)", "1 h 47 por volume"]],
    ["o tempo já confirmado para todos os capítulos é o da obra inteira", conferir(noQuinto("14", { totaisParaCalculo: manual("capitulo", 890, true) }), kingdom),
      ["Faltam 9 volumes publicados", "≈ 99 capítulos", "16 h 40 para ficar em dia (estimativa)", "1 h 51 por volume"]],
    ["DEF-06: total manual, com mais um volume lançado nos EUA", conferir(conferir(noQuinto("81", { totaisParaCalculo: manual("volume", 14) }), kingdom), { ...kingdom, americanos: 15 }), kingdomInteira],
    ["DEF-06: total manual, com mais um livro lançado nos EUA", conferir(conferir(completa("17", { totaisParaCalculo: manual("volume", 7) }), climber), { ...climber, americanos: 16, livros: 8 }),
      ["Faltam 2 volumes", "≈ 40 capítulos", "3 h 32 restantes (estimativa)", "1 h 46 por volume"]],
    ["DEF-06: obra completa, com mais um volume lançado nos EUA", quinzeDeDezesseis, oshiNoKo],
    ["DEF-06: o mesmo, depois de manter o número da coleção", escolher(quinzeDeDezesseis, null), oshiNoKo],
    ["contagem antiga, depois que a obra termina no Japão", conferir(conferir(noQuinto("10"), kingdom), { ...kingdom, completa: true, kitsuVolumes: 81 }), kingdomAte10],
    ["manter 10, o número da coleção", escolher(conferir(noQuinto("10"), kingdom), null), kingdomAte10],
    ["informar 10 à mão dá o mesmo", conferir(noQuinto("81", { totaisParaCalculo: manual("volume", 10) }), kingdom), kingdomAte10],
    ["total manual entre o da americana e o da japonesa", conferir(noQuinto("14", { totaisParaCalculo: manual("volume", 20) }), kingdom),
      ["Faltam 15 volumes publicados", "≈ 166 capítulos", "27 h 47 para ficar em dia (estimativa)", "1 h 51 por volume"]],
    ["DEF-07: 150+ capítulos são só os da edição americana", soNaKitsu("150+"),
      ["Faltam 9 volumes publicados", "16 h 04 para ficar em dia (estimativa)", "1 h 47 por volume"]],
    ["DEF-07: 850+ capítulos são os da obra inteira", soNaKitsu("850+"),
      ["Faltam 9 volumes publicados", "2 h 47 para ficar em dia (estimativa)", "19 min por volume"]],
    ["total manual só dos capítulos que saíram nos EUA", conferir(noQuinto("14", { totaisParaCalculo: manual("capitulo", 150) }), kingdom),
      ["Faltam 9 volumes publicados", "≈ 96 capítulos", "16 h 08 para ficar em dia (estimativa)", "1 h 48 por volume"]],
    ["o mesmo, sem os capítulos na coleção", conferir(noQuinto("14", { capitulos: "", tempo: "25 h", totaisParaCalculo: manual("capitulo", 150) }), kingdom),
      ["Faltam 9 volumes publicados", "≈ 96 capítulos", "16 h 04 para ficar em dia (estimativa)", "1 h 47 por volume"]],
    ["obra completa, com menos volumes que a americana atrasada", outraDivisao("12", 20),
      ["Faltam 7 volumes", "≈ 70 capítulos", "7 h restantes (estimativa)", "1 h por volume"]],
    ["obra completa, com mais volumes que a americana atrasada", outraDivisao("22", 20),
      ["Faltam 17 volumes", "≈ 185 capítulos", "18 h 33 restantes (estimativa)", "1 h 05 por volume"]],
    ["livros maiores com a obra inteira, e a americana completa", outraDivisao("12", 24), obraInteira],
    ["o mesmo, com o total informado à mão", outraDivisao("24", 24, { totaisParaCalculo: manual("volume", 12) }), obraInteira],
    ["livros maiores com a obra inteira, sem edição americana", outraDivisao("12", null), obraInteira],
    ["quem lê a edição japonesa", conferir(noQuinto("81"), kingdom),
      ["Faltam 76 volumes publicados", "≈ 842 capítulos", "140 h 44 para ficar em dia (estimativa)", "1 h 51 por volume"]],
    ["livros sem os volumes que reúnem, num backup editado", conferir(completa("7"), { ...climber, americanos: null }),
      ["Faltam 2 volumes", "≈ 49 capítulos", "4 h 17 restantes (estimativa)", "2 h 09 por volume"]],
    ["o mesmo, para quem registra por capítulo", conferir(completa("7", noCapitulo("30")), { ...climber, americanos: null }),
      ["Faltam 140 capítulos", "≈ 6 volumes", "12 h 21 restantes (estimativa)", "5 min por capítulo"]],
    ["coleção com mais volumes que a edição japonesa conhecida", conferir(noQuinto("90", { capitulos: "" }), { ...kingdom, ultimoCapitulo: null }),
      ["Faltam 85 volumes publicados", "141 h 40 para ficar em dia (estimativa)", "1 h 40 por volume"]],
    ["fonte que deixou de informar os livros", conferir(conferir(completa("7"), climber), { ...climber, livros: null }),
      ["Faltam 2 volumes", "≈ 49 capítulos", "4 h 17 restantes (estimativa)", "2 h 09 por volume"]],
  ];
  for (const [nome, manga, linhas] of casos) {
    await t.test(nome, () => {
      const antes = JSON.stringify(manga);
      const { quantidades, tempos } = app.restanteDaLeitura(manga);
      igual([...quantidades, ...tempos], linhas);
      assert.equal(app.dadosDeProgresso(manga).tempo, tempos[0], "Os detalhes mostram o mesmo tempo.");
      assert.equal(JSON.stringify(manga), antes, "A conta não pode alterar a obra.");
    });
  }
});

test("a escolha da pessoa vale até as fontes mudarem", async (t) => {
  const { chainsaw } = publicos;
  // A Kitsu parou na primeira parte da obra; a Wikipédia conta as duas.
  const manga = conferir(obra(undefined, { volumes: "11", fonteCadastro: { provedor: "Kitsu" } }), chainsaw);
  igual(app.numerosDasFontes(manga, "volume"), [{ total: 24, origem: "Wikipédia, edição japonesa" }, { total: 11, origem: "Kitsu" }]);
  igual(app.contagensARevisar(manga), ["capitulo", "volume"]);

  await t.test("usar o número da fonte", () => {
    const escolhida = structuredClone(manga);
    app.escolherTotal(escolhida, "volume", 24);
    assert.deepEqual(emUso(escolhida), [24, "conferido", "japonesa"]);
    assert.equal(escolhida.volumes, "11", "O número da coleção não muda.");
    igual(app.contagensARevisar(escolhida), ["capitulo"]);
    assert.deepEqual(emUso(conferir(escolhida, { ...chainsaw, americanos: 23 })), [24, "conferido", "japonesa"], "A edição americana não é a dúvida.");
    assert.deepEqual(emUso(conferir(escolhida, { ...chainsaw, kitsuVolumes: 12 })), [24, "a revisar", "japonesa"], "A Kitsu mudou.");
  });
  await t.test("manter o meu", () => {
    const escolhida = structuredClone(manga);
    app.escolherTotal(escolhida, "volume", null);
    assert.deepEqual(emUso(escolhida), [11, "conferido"]);
    assert.deepEqual(emUso(conferir(escolhida, chainsaw)), [11, "conferido"]);
    assert.deepEqual(emUso(conferir({ ...escolhida, progresso: { unidade: "volume", valor: "12" } }, chainsaw)), [24, "a revisar", "japonesa"],
      "A escolha deixa de valer quando o progresso passa dela.");
  });
  await t.test("a escolha não é trocada sozinha, nem quando as fontes passam a concordar", () => {
    const escolhida = structuredClone(manga);
    app.escolherTotal(escolhida, "volume", null);
    assert.deepEqual(emUso(conferir(escolhida, { ...chainsaw, kitsuVolumes: 24 })), [11, "a revisar"]);
    const daKitsu = conferir(obra(undefined), chainsaw);
    app.escolherTotal(daKitsu, "volume", 11);
    assert.deepEqual(emUso(conferir(daKitsu, { ...chainsaw, japoneses: 25 })), [11, "a revisar"]);
  });
  await t.test("capítulos escolhidos crescem com a obra em andamento", () => {
    const aberta = { ...chainsaw, completa: false };
    const escolhida = conferir(obra(undefined), aberta);
    app.escolherTotal(escolhida, "capitulo", 232);
    assert.deepEqual(emUso(conferir(escolhida, { ...aberta, ultimoCapitulo: 236, kitsuCapitulos: null }), "capitulo"), [236, "conferido"]);
  });
  await t.test("DEF-04: a escolha não cresce com outra contagem", () => {
    const duvida = fatos({ completa: false, japoneses: 20, americanos: 15, ultimoCapitulo: 200, kitsuVolumes: 9, kitsuCapitulos: 90 });
    const daKitsu = conferir(obra(undefined), duvida);
    app.escolherTotal(daKitsu, "volume", 9);
    app.escolherTotal(daKitsu, "capitulo", 90);
    const depois = conferir(daKitsu, { ...duvida, ultimoCapitulo: 205, kitsuVolumes: 15, kitsuCapitulos: 205 });
    assert.deepEqual([emUso(depois), emUso(depois, "capitulo")], [[9, "a revisar"], [90, "a revisar"]]);
    const minha = conferir(obra(undefined, { volumes: "12" }), duvida);
    app.escolherTotal(minha, "volume", null);
    assert.deepEqual(emUso(conferir(minha, { ...duvida, americanos: 16, kitsuVolumes: null })), [12, "a revisar"]);
    const livros = conferir(obra(undefined, { volumes: "6" }), { ...duvida, livros: 8 });
    app.escolherTotal(livros, "volume", null);
    assert.deepEqual(emUso(conferir(livros, { ...duvida, livros: 9, kitsuVolumes: 20 })), [6, "a revisar"]);
  });
  await t.test("DEF-04: a edição escolhida cresce com os lançamentos dela", () => {
    const { kingdom } = publicos;
    const escolhida = conferir(obra(undefined), { ...kingdom, kitsuVolumes: 50 });
    app.escolherTotal(escolhida, "volume", 14);
    const maior = { ...kingdom, japoneses: 82, americanos: 15 };
    assert.deepEqual(emUso(conferir(escolhida, maior)), [15, "conferido", "americana"]);
    assert.deepEqual(emUso(conferir(conferir(escolhida, maior), { ...maior, kitsuVolumes: 82 })), [15, "conferido", "americana"], "Uma consulta depois, a edição continua a escolhida.");
  });
  await t.test("DEF-04: a dúvida nova espera a resposta, mesmo repetindo a consulta", () => {
    const escolhida = conferir(obra(undefined, { volumes: "12", capitulos: "100" }), fatos({ completa: false, japoneses: 20, americanos: 15, ultimoCapitulo: 200, kitsuVolumes: 9, kitsuCapitulos: 90 }));
    app.escolherTotal(escolhida, "volume", null);
    app.escolherTotal(escolhida, "capitulo", null);
    const concordam = fatos({ completa: false, japoneses: 20, americanos: 16, ultimoCapitulo: 205, kitsuVolumes: 20, kitsuCapitulos: 205 });
    const depois = conferir(conferir(conferir(escolhida, concordam), concordam), { ...concordam, ultimoCapitulo: 210 });
    assert.deepEqual([emUso(depois), emUso(depois, "capitulo")], [[12, "a revisar"], [100, "a revisar"]]);
    igual(app.linhasDasContagens(depois).slice(0, 2), [["Capítulos", "100 lançados até agora, escolhido por você", "a revisar"], ["Volumes", "12 lançados até agora, escolhido por você", "a revisar"]]);
  });
  await t.test("quem passa da edição escolhida segue na japonesa, que a pessoa não escolheu", () => {
    const duvida = fatos({ completa: false, japoneses: 116, americanos: 113, kitsuVolumes: 50 });
    const escolhida = conferir(obra("100"), duvida);
    app.escolherTotal(escolhida, "volume", 113);
    igual(app.contagemEmVigor(escolhida, "volume"), { marca: "conferido", total: 113, edicao: "americana", escolhido: true });
    escolhida.progresso.valor = "114";
    igual(app.contagemEmVigor(escolhida, "volume"), { marca: "conferido", total: 116, edicao: "japonesa" });
    igual(conferir(escolhida, duvida).conferencia.volumes, { marca: "a revisar", total: 116, edicao: "japonesa" });
  });
  await t.test("manter o total em uso conserva a edição", () => {
    const aberta = fatos({ completa: false, japoneses: 116, americanos: 113 });
    const encerrada = { ...aberta, completa: true, kitsuVolumes: 116 };
    const escolhida = conferir(conferir(obra("100"), aberta), encerrada);
    app.escolherTotal(escolhida, "volume", 113);
    assert.deepEqual(emUso(escolhida), [113, "conferido", "americana"]);
    assert.deepEqual(emUso(conferir(escolhida, encerrada)), [113, "conferido", "americana"]);
  });
  const aberta = fatos({ completa: false, japoneses: 116, americanos: 113 });
  const encerrada = { ...aberta, completa: true, kitsuVolumes: 116 };
  /** @type {[string, Dados, string[]][]} */
  const botoes = [
    ["número igual ao da Kitsu é o meu", manga, ["Usar 24", "Manter o meu (11)"]],
    ["sem número meu", conferir(obra(undefined), chainsaw), ["Usar 24", "Usar 11"]],
    ["número menor que o progresso não é oferecido", conferir(obra("12", { volumes: "13" }), chainsaw), ["Usar 24", "Manter o meu (13)"]],
    ["total em uso que nenhuma fonte informa mais", conferir(conferir(obra("100"), aberta), encerrada), ["Usar 116", "Manter 113"]],
    ["o meu, quando outro está em uso", conferir(conferir(obra("100", { volumes: "108" }), aberta), encerrada), ["Usar 116", "Manter 113", "Usar o meu (108)"]],
    ["nenhum número cabe no progresso", conferir(obra("30"), fatos({ japoneses: 29, kitsuVolumes: 29 })), []],
  ];
  for (const [nome, conferida, textos] of botoes) {
    await t.test(nome, () => igual(app.opcoesDeTotal(conferida, "volume").map((/** @type {Dados} */ opcao) => opcao.texto), textos));
  }
  await t.test("obra sem conferência, trocada por outra aba, não aceita a escolha", () => {
    assert.throws(() => app.escolherTotal(obra("5"), "volume", 24), /outra aba/);
  });
});

test("reconfere a cada 30 dias só o que ainda pode mudar", async (t) => {
  const completa = fatos({ japoneses: 20, americanos: 20, ultimoCapitulo: 200, kitsuVolumes: 20, kitsuCapitulos: 200 });
  const agora = Date.parse(`${hoje}T12:00:00.000Z`);
  /** @type {[string, Dados, string, boolean][]} nome, fontes, data da consulta e resultado */
  const casos = [
    ["em andamento há 30 dias", { ...completa, completa: false, kitsuVolumes: null, kitsuCapitulos: null }, "2026-11-22T12:00:00.000Z", true],
    ["em andamento há 29 dias", { ...completa, completa: false, kitsuVolumes: null, kitsuCapitulos: null }, "2026-11-23T12:00:01.000Z", false],
    ["completa e conferida", completa, "2020-01-01T00:00:00.000Z", false],
    ["edição americana incompleta", { ...completa, americanos: 14 }, "2026-11-01T00:00:00.000Z", true],
    ["sem edição americana", { ...completa, americanos: null }, "2026-11-01T00:00:00.000Z", false],
    ["volumes a revisar", { ...completa, kitsuVolumes: 19 }, "2026-11-01T00:00:00.000Z", true],
    ["capítulos não conferidos", { ...completa, ultimoCapitulo: null }, "2026-11-01T00:00:00.000Z", true],
    ["data futura, do relógio errado", { ...completa, americanos: 14 }, "2030-01-01T00:00:00.000Z", true],
  ];
  for (const [nome, fontes, data, esperado] of casos) {
    await t.test(nome, () => assert.equal(app.precisaConferir(conferir(obra(undefined), fontes, data), agora), esperado));
  }
  assert.equal(app.precisaConferir(obra(undefined), agora), true, "Obra ainda sem conferência.");

  const { onePiece, bleach } = publicos;
  const [umDia, menosDeUmDia] = ["2026-12-21T12:00:00.000Z", "2026-12-21T12:00:01.000Z"];
  /** @type {[string, Dados, string, string, string, boolean][]} nome, fontes, data, unidade e progresso atuais, resultado */
  const adiantadas = [
    ["capítulo posterior à consulta de ontem", onePiece, umDia, "capitulo", "1203", true],
    ["no mesmo dia da consulta", onePiece, menosDeUmDia, "capitulo", "1203", false],
    ["no último capítulo conhecido", onePiece, umDia, "capitulo", "1202", false],
    ["volume além da edição japonesa", onePiece, umDia, "volume", "117", true],
    ["volume além só da americana", onePiece, umDia, "volume", "114", false],
    ["obra completa não ganha capítulos", bleach, umDia, "capitulo", "700", false],
    ["sem número nas fontes", { ...onePiece, ultimoCapitulo: null }, umDia, "capitulo", "1203", false],
  ];
  for (const [nome, fontes, data, unidade, valor, esperado] of adiantadas) {
    await t.test(nome, () => assert.equal(app.precisaConferir({ ...conferir(obra(undefined), fontes, data), progresso: { unidade, valor } }, agora), esperado));
  }
});

test("CA-09: a coleção aceita a conferência e recusa a que estiver estragada", async (t) => {
  const manga = conferir(obra("5", { volumes: "17", capitulos: "170" }), publicos.climber);
  const colecao = { versao: 2, arquivo: "", mangas: [manga] };
  igual(app.lerBackup(JSON.stringify({ formato: "manga-backlog:backup", versao: 1, colecao })), JSON.parse(JSON.stringify(colecao)));
  /** @type {[string, (conferencia: Dados) => unknown][]} */
  const estragos = [
    ["não é um objeto", () => "sim"], ["nula", () => null], ["sem contagens", (c) => ({ ...c, contagens: undefined })],
    ["data ilegível", (c) => ({ ...c, consultadaEm: "ontem" })],
    ["marca desconhecida", (c) => ({ ...c, volumes: { marca: "certo", total: null } })],
    ["total negativo", (c) => ({ ...c, volumes: { ...c.volumes, total: -1 } })],
    ["total em texto", (c) => ({ ...c, capitulos: { ...c.capitulos, total: "170" } })],
    ["edição desconhecida", (c) => ({ ...c, volumes: { ...c.volumes, edicao: "francesa" } })],
    ["edição nos capítulos", (c) => ({ ...c, capitulos: { ...c.capitulos, edicao: "japonesa" } })],
    ["escolha que não é verdadeira", (c) => ({ ...c, volumes: { ...c.volumes, escolhido: "sim" } })],
    ["contagem fracionada", (c) => ({ ...c, contagens: { ...c.contagens, japoneses: 1.5 } })],
    ["contagem ausente", (c) => ({ ...c, contagens: { ...c.contagens, livros: undefined } })],
    ["página que não é texto", (c) => ({ ...c, contagens: { ...c.contagens, pagina: {} } })],
    ["página longa demais", (c) => ({ ...c, contagens: { ...c.contagens, pagina: "a".repeat(256) } })],
  ];
  for (const [nome, estragar] of estragos) {
    await t.test(nome, () => {
      const estragada = JSON.parse(JSON.stringify({ ...colecao, mangas: [{ ...manga, conferencia: estragar(manga.conferencia) }] }));
      assert.throws(() => app.validarColecao(estragada), /Obra 1 \(«Ensaio»\): conferência de volumes e capítulos inválida\./);
    });
  }
});

/**
 * Fontes simuladas com relógio próprio: cada pausa avança o relógio na hora.
 * @param {{kitsu?: Record<string, Dados | RespostaSimulada>, wiki?: Record<string, string>, falhasDaWiki?: (RespostaSimulada | Error)[], porParte?: number}} [fontes]
 */
function simularFontes({ kitsu = {}, wiki = {}, falhasDaWiki = [], porParte = Infinity } = {}) {
  let agora = Date.parse(`${hoje}T12:00:00.000Z`);
  class Relogio extends Date {
    /** @param {...any} argumentos */
    constructor(...argumentos) {
      super(...(argumentos.length ? /** @type {[any]} */ (argumentos) : /** @type {[any]} */ ([agora])));
    }
    static now() { return agora; }
  }
  /** @type {{url: URL, opcoes: Dados, em: number}[]} */
  const pedidos = [];
  let simultaneos = 0;
  let agendadas = 0;
  /** @param {RespostaSimulada} resposta */
  const responder = ({ status = 200, espera, dados }) => ({
    ok: status === 200, status, json: async () => dados,
    headers: { get: (/** @type {string} */ nome) => (nome === "Retry-After" ? espera ?? null : null) },
  });
  /** @param {URL} url @param {Dados} opcoes */
  const fetch = async (url, opcoes) => {
    assert.equal(simultaneos, 0, "Só pode haver um pedido por vez.");
    simultaneos += 1;
    pedidos.push({ url, opcoes, em: agora });
    await null;
    simultaneos -= 1;
    if (url.hostname === "kitsu.app") {
      const obraDaKitsu = kitsu[url.searchParams.get("filter[text]") ?? ""];
      if (obraDaKitsu instanceof Error) throw obraDaKitsu;
      if (obraDaKitsu?.status) return responder(obraDaKitsu);
      return responder({ dados: { data: obraDaKitsu ? [{ attributes: { subtype: "manga", titles: {}, ...obraDaKitsu } }] : [] } });
    }
    const falha = falhasDaWiki.shift();
    if (falha instanceof Error) throw falha;
    if (falha) return responder(falha);
    const pedidas = (url.searchParams.get("titles") ?? "").split("|");
    const inicio = Number(url.searchParams.get("rvcontinue") ?? 0);
    const parte = pedidas.slice(inicio, inicio + porParte);
    const redirects = parte.filter((nome) => /^→/.test(wiki[nome] ?? "")).map((nome) => ({ from: nome, to: wiki[nome].slice(1) }));
    const pages = parte.map((nome) => {
      const real = redirects.find(({ from }) => from === nome)?.to ?? nome;
      return real in wiki ? { title: real, revisions: [{ slots: { main: { content: wiki[real] } } }] } : { title: real, missing: true };
    });
    return responder({ dados: {
      query: { redirects, pages }, ...(inicio + porParte < pedidas.length && { continue: { rvcontinue: String(inicio + porParte), continue: "||" } }),
    } });
  };
  const ambiente = carregar({
    Date: Relogio, fetch,
    // A espera só avança o relógio; como no navegador, a ação roda depois que o código atual termina.
    setTimeout: (/** @type {() => void} */ acao, /** @type {number} */ ms) => {
      agora += ms;
      agendadas += 1;
      return setImmediate(() => { agendadas -= 1; acao(); });
    },
    clearTimeout: () => {},
  });
  let avisos = 0;
  return {
    ambiente,
    pedidos,
    terminar: async () => {
      do await new Promise((pronto) => { setImmediate(pronto); });
      while (agendadas);
    },
    /** @param {string[]} titulos @param {AbortSignal} [sinal] */
    consultar: (titulos, sinal = new AbortController().signal) => ambiente.consultarContagens(
      titulos.map((titulo) => ({ id: titulo, titulo })), sinal, () => { avisos += 1; }),
    avisos: () => avisos,
    /** @param {string} site @returns {string[]} títulos enviados em cada pedido */
    enviados: (site) => pedidos.filter(({ url }) => url.hostname === site)
      .map(({ url }) => url.searchParams.get("filter[text]") ?? url.searchParams.get("titles") ?? ""),
  };
}

const wikipedia = "en.wikipedia.org";
const fichaDeEnsaio = ficha({ volumes: 3, last: "2004", volume_list: "[[List of Ensaio chapters]]" });

test("consulta as fontes em série, enviando só títulos", async (t) => {
  await t.test("ficha, lista e contagens", async () => {
    const { consultar, pedidos, enviados, avisos } = simularFontes({
      kitsu: { Ensaio: { canonicalTitle: "Ensaio", volumeCount: 3, chapterCount: 30 }, Outra: { canonicalTitle: "Outra", volumeCount: 0 } },
      wiki: { "Ensaio (manga)": fichaDeEnsaio, "List of Ensaio chapters": volumes(3, (n) => ({ ChapterList: `* ${n * 10}. "Fim"` })) },
    });
    const contagens = await consultar(["Ensaio", "Outra"]);
    igual(contagens.get("Ensaio"), { ...semFonte, pagina: "Ensaio (manga)", completa: true, japoneses: 3, ultimoCapitulo: 30, kitsuVolumes: 3, kitsuCapitulos: 30 });
    igual(contagens.get("Outra"), { ...semFonte, pagina: null });
    assert.deepEqual(enviados("kitsu.app"), ["Ensaio", "Outra"]);
    assert.deepEqual(enviados(wikipedia), ["Ensaio (manga)|Ensaio|Outra (manga)|Outra", "List of Ensaio chapters"]);
    assert.equal(avisos(), 2);
    const [ficha, lista] = pedidos.filter(({ url }) => url.hostname === wikipedia);
    assert.ok(lista.em - ficha.em >= 1500, "A Wikipédia pede uma pausa entre os pedidos.");
    assert.equal(ficha.url.searchParams.get("rvsection"), "0");
    assert.equal(lista.url.searchParams.get("rvsection"), null);
    for (const { url, opcoes } of pedidos) {
      assert.equal(url.protocol, "https:");
      assert.deepEqual([opcoes.credentials, opcoes.referrerPolicy, opcoes.headers, opcoes.body], ["omit", "no-referrer", undefined, undefined]);
    }
    assert.deepEqual([...ficha.url.searchParams.keys()].sort(), ["action", "format", "formatversion", "origin", "prop", "redirects", "rvprop", "rvsection", "rvslots", "titles"]);
    assert.equal(ficha.url.searchParams.get("origin"), "*");
  });
  await t.test("outros títulos da Kitsu, redirecionamento e lista na própria página", async () => {
    const { consultar, enviados } = simularFontes({
      kitsu: { Shiken: { canonicalTitle: "Shiken", titles: { en: "The Trial", ja: "試験" }, abbreviatedTitles: ["SHK", "Trial Run"], volumeCount: 2 } },
      wiki: { "The Trial": "→Trial (manga)", "Trial (manga)": `${ficha({ volumes: 2, last: "2004" })}\n${volumes(2)}` },
    });
    const contagens = await consultar(["Shiken"]);
    igual([contagens.get("Shiken").pagina, contagens.get("Shiken").japoneses], ["Trial (manga)", 2]);
    assert.deepEqual(enviados(wikipedia), ["Shiken (manga)|Shiken", "The Trial (manga)|The Trial|Trial Run (manga)|Trial Run", "Trial (manga)"],
      "Títulos em japonês e siglas curtas não são procurados.");
  });
  await t.test("lista dividida em páginas e resposta em partes", async () => {
    const partes = { "List of Ensaio chapters (1–2)": volumes(2), "List of Ensaio chapters (3–current)": volume(3, { ChapterList: "* 33. \"Fim\"" }) };
    const especiais = volumes(1);
    const { consultar, enviados } = simularFontes({
      porParte: 1,
      wiki: { Ensaio: fichaDeEnsaio, "List of Ensaio chapters": Object.keys(partes).map((nome) => `[[${nome}]]`).join(" ") + especiais, ...partes },
    });
    const contagens = await consultar(["Ensaio"]);
    igual([contagens.get("Ensaio").japoneses, contagens.get("Ensaio").ultimoCapitulo], [3, 33]);
    assert.equal(enviados(wikipedia).length, 5, "2 partes da ficha, 1 da lista e 2 das divididas.");
  });
  await t.test("página com todos os volumes não busca as listas de outras obras", async () => {
    const { consultar, enviados } = simularFontes({ wiki: {
      Ensaio: fichaDeEnsaio, "List of Ensaio chapters": `${volumes(3)}\n[[List of Ensaio chapters (continuação)]]`, "List of Ensaio chapters (continuação)": volumes(5),
    } });
    assert.equal((await consultar(["Ensaio"])).get("Ensaio").japoneses, 3);
    assert.deepEqual(enviados(wikipedia), ["Ensaio (manga)|Ensaio", "List of Ensaio chapters"]);
  });
  await t.test("até 50 títulos por pedido e endereço curto", async () => {
    const { consultar, enviados, pedidos } = simularFontes();
    await consultar(Array.from({ length: 30 }, (_, i) => `Obra ${i}`));
    assert.deepEqual(enviados(wikipedia).map((titulos) => titulos.split("|").length), [50, 10]);
    const longos = simularFontes();
    await longos.consultar(Array.from({ length: 25 }, (_, i) => `試験の長い題名${"漢".repeat(40)}${i}`));
    assert.ok(longos.pedidos.every(({ url }) => url.href.length < 7000), "Endereço longo demais seria recusado.");
    assert.ok(pedidos.every(({ url }) => url.href.length < 7000));
  });
  await t.test("caracteres que a Wikipédia recusa não chegam ao pedido", async () => {
    const { consultar, enviados } = simularFontes();
    await consultar(["#Ensaio | [parte] {2}", "|||", "Corte\ud83d"]);
    assert.deepEqual(enviados(wikipedia), ["Ensaio parte 2 (manga)|Ensaio parte 2|Corte (manga)|Corte"]);
  });
  await t.test("romance ou outra obra de título parecido não conta", async () => {
    const { consultar } = simularFontes({ kitsu: {
      Ensaio: { canonicalTitle: "Ensaio", subtype: "novel", volumeCount: 9 }, Prova: { canonicalTitle: "Prova Final", volumeCount: 9 },
      "Título-Certo!": { canonicalTitle: "[Titulo Certo]", volumeCount: 9 },
    } });
    const contagens = await consultar(["Ensaio", "Prova", "Título-Certo!"]);
    igual([...contagens.values()].map(({ kitsuVolumes }) => kitsuVolumes), [null, null, 9]);
  });
});

test("CA-12: falha para a consulta e a retomada não repete a Kitsu", async (t) => {
  const kitsu = { A: { canonicalTitle: "A", volumeCount: 3 }, B: { canonicalTitle: "B", volumeCount: 4 } };
  await t.test("limite de uso da Wikipédia", async () => {
    const { consultar, enviados } = simularFontes({ kitsu, falhasDaWiki: [{ status: 429, espera: "120" }] });
    const falha = await consultar(["A", "B"]).then(() => null, (/** @type {any} */ erro) => erro);
    assert.equal(app.falhaTemporaria(falha), true);
    assert.equal(app.esperaDepoisDaFalha(falha), 120000);
    assert.equal(enviados(wikipedia).length, 1, "Depois de um 429, nada mais é pedido.");
    igual([...(await consultar(["A", "B"])).values()].map(({ kitsuVolumes }) => kitsuVolumes), [3, 4]);
    assert.deepEqual(enviados("kitsu.app"), ["A", "B"]);
    await consultar(["A"]);
    assert.deepEqual(enviados("kitsu.app"), ["A", "B", "A"], "Terminado o lote, uma nova conferência consulta de novo.");
  });
  await t.test("queda de rede no meio da Kitsu", async () => {
    /** @type {Record<string, any>} */
    const instavel = { ...kitsu, B: new TypeError("Failed to fetch") };
    const { consultar, enviados } = simularFontes({ kitsu: instavel });
    await assert.rejects(consultar(["A", "B"]), /Failed to fetch/);
    assert.equal(enviados(wikipedia).length, 0);
    instavel.B = kitsu.B;
    assert.equal((await consultar(["A", "B"])).size, 2);
    assert.deepEqual(enviados("kitsu.app"), ["A", "B", "B"]);
  });
  await t.test("título que a Kitsu recusa fica de fora e não trava os outros", async () => {
    const { consultar } = simularFontes({ kitsu: { ...kitsu, X: { status: 400 } } });
    assert.deepEqual([...(await consultar(["A", "X", "B"])).keys()], ["A", "B"]);
  });
  await t.test("fonte fora do ar não é título recusado", async () => {
    const { consultar, enviados } = simularFontes({ kitsu: { ...kitsu, X: { status: 503 } } });
    await assert.rejects(consultar(["X", "A"]), /Fonte indisponível/);
    assert.deepEqual(enviados("kitsu.app"), ["X"]);
  });
  await t.test("quatro recusas seguidas indicam que a fonte caiu", async () => {
    const nomes = ["C", "D", "E", "F", "G"];
    const { consultar, enviados } = simularFontes({ kitsu: Object.fromEntries(nomes.map((nome) => [nome, { status: 500 }])) });
    await assert.rejects(consultar(nomes), /Fonte indisponível/);
    assert.equal(enviados("kitsu.app").length, 4);
  });
  await t.test("resposta sem o conteúdo esperado", async () => {
    const { consultar } = simularFontes({ kitsu, falhasDaWiki: [{ dados: { error: { code: "internal_api_error" } } }] });
    await assert.rejects(consultar(["A"]), /Resposta da Wikipédia inválida/);
  });
  await t.test("interrupção pela pessoa", async () => {
    const controle = new AbortController();
    const { consultar, pedidos } = simularFontes({ kitsu });
    controle.abort();
    await assert.rejects(consultar(["A"], controle.signal));
    assert.ok(pedidos.length <= 1);
  });
  await t.test("espera pedida em segundos ou em data, entre 1 minuto e 1 dia", () => {
    /** @param {string | null} valor @param {number} [status] */
    const espera = (valor, status = 429) => app.esperaDepoisDaFalha({ resposta: { status, headers: { get: () => valor } } });
    assert.deepEqual([espera("5"), espera("300"), espera("999999"), espera(null), espera("logo"), app.esperaDepoisDaFalha(new TypeError())],
      [60000, 300000, 86400000, 60000, 60000, 60000]);
    const emData = espera(new Date(Date.now() + 600000).toUTCString());
    assert.ok(emData > 590000 && emData <= 600000);
  });
});

test("CA-12: a gravação relê a coleção e só altera a conferência", async (t) => {
  /** @param {Dados[]} mangas @param {boolean} [cheio] */
  const preparar = (mangas, cheio = false) => {
    const ambiente = carregar();
    let salva = JSON.stringify({ versao: 2, arquivo: "", mangas });
    Object.assign(ambiente, {
      chaveColecao: "colecao", colecaoSalva: null,
      localStorage: { getItem: () => salva, setItem: (/** @type {string} */ _chave, /** @type {string} */ valor) => { if (cheio) throw new Error("cheio"); salva = valor; } },
    });
    return { ambiente, salvas: () => JSON.parse(salva).mangas };
  };
  const consultadas = [{ id: "a", titulo: "Ensaio" }, { id: "b", titulo: "Removida" }, { id: "c", titulo: "Trocada" }];
  const contagens = new Map(consultadas.map(({ id }) => [id, publicos.climber]));
  const data = `${hoje}T12:00:00.000Z`;

  await t.test("usa o progresso mais recente e ignora obras removidas ou trocadas", () => {
    const atual = obra("6", { volumes: "17", capitulos: "170", tempo: "15 h", publicacao: "Complete", totaisParaCalculo: { capitulo: { total: 171, tempoMesmoEscopo: true } } });
    const { ambiente, salvas } = preparar([atual, obra("1", { id: "c", titulo: "Outra obra" }), obra("1", { id: "d", titulo: "Nova" })]);
    igual(ambiente.gravarConferencias(consultadas, contagens, data).map((/** @type {Dados} */ manga) => manga.id), ["a"]);
    const [{ conferencia, ...resto }, ...outras] = salvas();
    assert.deepEqual(resto, atual, "Nenhum outro campo pode mudar.");
    igual(conferencia.volumes, { marca: "conferido", total: null, edicao: "japonesa" });
    assert.ok(outras.every((/** @type {Dados} */ manga) => !("conferencia" in manga)));
  });
  await t.test("falha de gravação mantém tudo como estava", () => {
    const { ambiente, salvas } = preparar([obra("6")], true);
    assert.throws(() => ambiente.gravarConferencias(consultadas, contagens, data), /cheio/);
    assert.deepEqual(salvas(), [obra("6")]);
  });
  await t.test("obra que a fonte recusou não é gravada", () => {
    const { ambiente, salvas } = preparar([obra("6")]);
    igual(ambiente.gravarConferencias(consultadas, new Map(), data), []);
    assert.deepEqual(salvas(), [obra("6")]);
  });
});

/**
 * Controlador da conferência numa página mínima, com o armazenamento em memória e as fontes simuladas.
 * @param {{mangas: Dados[], autorizada?: boolean, cheio?: boolean, kitsu?: Record<string, any>, wiki?: Record<string, string>, falhasDaWiki?: any[], aoPedir?: (numero: number) => void}} opcoes
 */
function simularConferidor({ mangas, autorizada = false, cheio = false, aoPedir = () => {}, ...fontes }) {
  const { ambiente, pedidos, enviados, terminar } = simularFontes(fontes);
  const elemento = () => {
    /** @type {Map<string, (evento: Dados) => void>} */
    const ouvintes = new Map();
    /** @type {Dados} */
    const criado = {
      hidden: true, open: false, textContent: "", dataset: {}, children: [], atributos: {},
      setAttribute: (/** @type {string} */ nome, /** @type {string} */ valor) => { criado.atributos[nome] = valor; },
      addEventListener: (/** @type {string} */ tipo, /** @type {() => void} */ acao) => { ouvintes.set(tipo, acao); },
      acionar: (tipo = "click") => ouvintes.get(tipo)?.({ preventDefault() {} }),
      replaceChildren: (/** @type {Dados[]} */ ...filhos) => { criado.children = filhos; },
      contains: () => false, append() {}, focus: () => { criado.focado = true; }, showModal: () => { criado.open = true; }, close: () => { criado.open = false; },
    };
    return criado;
  };
  /** @type {Map<string, Dados>} */
  const elementos = new Map();
  /** @param {string} seletor @returns {Dados} */
  const pagina = (seletor) => elementos.get(seletor) ?? elementos.set(seletor, elemento()).get(seletor) ?? {};
  const guardado = new Map([["colecao", JSON.stringify({ versao: 2, arquivo: "", mangas })]]);
  if (autorizada) guardado.set("conferencia", JSON.stringify({ autorizadaEm: `${hoje}T11:00:00.000Z` }));
  let gravacoes = 0;
  /** @type {string[]} */
  const travas = [];
  /** @type {Map<string, () => void>} */
  const daJanela = new Map();
  const { fetch } = ambiente;
  Object.assign(ambiente, {
    fetch: async (/** @type {URL} */ url, /** @type {Dados} */ opcoes) => {
      assert.ok(pedidos.length < 200, "A conferência não termina.");
      aoPedir(pedidos.length + 1);
      opcoes.signal.throwIfAborted();
      return fetch(url, opcoes);
    },
    document: { querySelector: pagina, createElement: elemento, activeElement: null },
    addEventListener: (/** @type {string} */ tipo, /** @type {() => void} */ acao) => { daJanela.set(tipo, acao); },
    navigator: { locks: { request: (/** @type {string} */ nome, /** @type {unknown} */ _, /** @type {() => Promise<void>} */ acao) => { travas.push(nome); return acao(); } } },
    localStorage: {
      getItem: (/** @type {string} */ chave) => guardado.get(chave) ?? null,
      removeItem: (/** @type {string} */ chave) => guardado.delete(chave),
      setItem: (/** @type {string} */ chave, /** @type {string} */ valor) => {
        if (chave === "colecao" && cheio) throw new Error("cheio");
        if (chave === "colecao") gravacoes += 1;
        guardado.set(chave, valor);
      },
    },
    chaveColecao: "colecao", chaveConferencia: "conferencia", colecaoSalva: null, colecaoEmPrevia: null, importando: false, podeSalvar: true,
    catalogo: mangas, catalogoEditavel: true, obraAberta: null, titulos: { children: [] }, leiturasAtuais: { children: [] }, mostrarSugestoes() {},
    abrirManutencao: elemento(),
    menuManutencao: { querySelectorAll: () => [pagina("#conferir-contagens")].filter((item) => item.dataset.pendencias && !item.hidden) },
  });
  const conferidor = ambiente.configurarConferencia();
  return {
    ambiente, conferidor, enviados, pagina, pedidos, terminar, travas,
    gravacoes: () => gravacoes,
    salvas: () => JSON.parse(guardado.get("colecao") ?? "").mangas,
    conferidas: () => JSON.parse(guardado.get("colecao") ?? "").mangas.filter((/** @type {Dados} */ manga) => manga.conferencia).length,
    autorizacao: () => JSON.parse(guardado.get("conferencia") ?? "null"),
    /** O que outra aba grava ou apaga vale para todas, e o navegador avisa as demais. @param {string} [apagada] */
    mudarEmOutraAba: (apagada = "") => { guardado.delete(apagada); daJanela.get("storage")?.(); },
    /** @param {Dados[]} novas */
    trocarColecao: (novas) => { guardado.set("colecao", JSON.stringify({ versao: 2, arquivo: "", mangas: novas })); ambiente.catalogo = novas; },
    mensagem: () => pagina("#progresso-contagens").textContent,
  };
}

test("CA-28: a obra que mudou de título é conferida de novo, mesmo recusada antes", async () => {
  const mangas = [obra(undefined, { id: "a", titulo: "Errado" })];
  const { conferidor, terminar, trocarColecao, salvas, enviados, pagina } = simularConferidor({
    mangas, autorizada: true, kitsu: { Errado: { status: 400 }, Certo: { canonicalTitle: "Certo", volumeCount: 4 } },
  });
  assert.equal(conferidor.ligada(), true);
  conferidor.continuar();
  await terminar();
  assert.equal(salvas()[0].conferencia, undefined);
  const pedidosAntes = enviados("kitsu.app").length;
  conferidor.continuar();
  await terminar();
  assert.equal(enviados("kitsu.app").length, pedidosAntes, "Recusada, ela não é repetida sozinha.");
  trocarColecao([{ ...salvas()[0], titulo: "Certo" }]);
  conferidor.refazer("a");
  await terminar();
  assert.equal(salvas()[0].conferencia?.contagens.kitsuVolumes, 4);
  pagina("#desligar-contagens").acionar();
  assert.equal(conferidor.ligada(), false);
});

test("DEF-21: título corrigido enquanto a fonte recusava o antigo continua na fila", async () => {
  const mangas = [obra(undefined, { id: "a", titulo: "Errado" }), obra(undefined, { id: "b", titulo: "Recusado" })];
  /** @type {any} */
  let simulado = null;
  simulado = simularConferidor({
    mangas, autorizada: true, kitsu: { Errado: { status: 400 }, Recusado: { status: 400 }, Certo: { canonicalTitle: "Certo", volumeCount: 4 } },
    aoPedir: (numero) => {
      if (numero !== 1) return;
      simulado.trocarColecao([{ ...mangas[0], titulo: "Certo" }, mangas[1]]);
      simulado.conferidor.refazer("a");
    },
  });
  simulado.conferidor.continuar();
  await simulado.terminar();
  assert.equal(simulado.salvas()[0].conferencia?.contagens.kitsuVolumes, 4, "Na mesma rodada, com o título novo.");
  assert.equal(simulado.salvas()[1].conferencia, undefined);
  assert.deepEqual(simulado.enviados("kitsu.app"), ["Errado", "Recusado", "Certo"], "O que foi mesmo recusado não é repetido.");
});

/** @param {number} quantidade @returns {Dados[]} obras com o título igual ao identificador */
const obrasDeEnsaio = (quantidade) => Array.from({ length: quantidade }, (_, i) => obra(undefined, { id: `Obra ${i + 1}`, titulo: `Obra ${i + 1}` }));

test("CA-10: nenhum título sai do app antes do clique; depois dele, a conferência segue sozinha", async () => {
  const mangas = obrasDeEnsaio(2);
  const app10 = simularConferidor({ mangas });
  app10.conferidor.continuar();
  app10.pagina("#conferir-contagens").acionar();
  await app10.terminar();
  assert.equal(app10.pedidos.length, 0, "Abrir o app e a janela não autoriza a consulta.");
  assert.equal(app10.mensagem(), "");
  assert.equal(app10.pagina("#dialog-contagens").open, true);
  assert.equal(app10.pagina("#iniciar-contagens").textContent, "Autorizar e conferir");
  assert.equal(app10.pagina("#desligar-contagens").hidden, true);

  app10.pagina("#form-contagens").acionar("submit");
  assert.equal(app10.pagina("#dialog-contagens").open, true, "O andamento aparece na própria janela, perto do menu.");
  assert.match(app10.pagina("#estado-contagens").textContent, /^Conferindo volumes e capítulos/);
  assert.equal(app10.pagina("#fechar-contagens").focado, true, "O botão usado some; o foco vai para Fechar.");
  assert.equal(app10.pagina("#estado-contagens").atributos["aria-busy"], "true");
  await app10.terminar();
  assert.match(app10.pagina("#estado-contagens").textContent, /^Volumes: conferido 0 · a revisar 0 · não conferido 2\./);
  assert.equal(app10.pagina("#estado-contagens").atributos["aria-busy"], "false");
  assert.deepEqual(app10.enviados("kitsu.app"), ["Obra 1", "Obra 2"]);
  assert.equal(app10.conferidas(), 2);
  assert.equal(app10.autorizacao().autorizadaEm, `${hoje}T12:00:00.000Z`);
  assert.deepEqual(app10.travas, ["conferencia"], "Uma aba por vez.");
  assert.match(app10.mensagem(), /^Conferência concluída\. Volumes: conferido 0 · a revisar 0 · não conferido 2\./);

  app10.trocarColecao([...app10.salvas(), obra(undefined, { id: "Obra 3", titulo: "Obra 3" })]);
  app10.conferidor.continuar();
  await app10.terminar();
  assert.deepEqual(app10.enviados("kitsu.app"), ["Obra 1", "Obra 2", "Obra 3"], "Só a obra nova é consultada.");
  const total = app10.pedidos.length;
  app10.conferidor.continuar();
  await app10.terminar();
  assert.equal(app10.pedidos.length, total, "Sem pendência, nada é pedido.");
});

test("o resumo na página acompanha as escolhas feitas depois da conferência", async () => {
  const mangas = [obra(undefined, { id: "Ensaio", titulo: "Ensaio", volumes: "5" })];
  const { ambiente, conferidor, terminar, mensagem, pagina } = simularConferidor({
    mangas, autorizada: true, kitsu: { Ensaio: { canonicalTitle: "Ensaio", volumeCount: 4 } }, wiki: { "Ensaio (manga)": fichaDeEnsaio },
  });
  conferidor.continuar();
  await terminar();
  assert.match(mensagem(), /^Conferência concluída\. Volumes: conferido 0 · a revisar 1 · .* Abra Conferir volumes e capítulos, em Manutenção,/);
  const noMenu = () => [pagina("#conferir-contagens span").textContent, ambiente.abrirManutencao.textContent];
  assert.deepEqual(noMenu(), ["Conferir volumes e capítulos (1 a revisar)", "Manutenção (1)"]);
  /** @type {any[]} */
  const aberta = [];
  const criarElemento = ambiente.document.createElement;
  ambiente.document.createElement = () => Object.assign(criarElemento(), { append(/** @type {any} */ filho) { Object.assign(this, { filho }); } });
  Object.assign(ambiente, {
    criarBotao: (/** @type {string} */ _texto, /** @type {Function} */ acao) => Object.assign(criarElemento(), { acao }),
    abrirDetalhes: (/** @type {any[]} */ ...dados) => aberta.push(...dados), detalhesObra: { querySelector: () => null },
  });
  pagina("#conferir-contagens").acionar();
  pagina("#obras-a-revisar").children[0].filho.acao();
  assert.deepEqual([aberta[0].titulo, aberta[1] === ambiente.abrirManutencao, pagina("#dialog-contagens").open], ["Ensaio", true, false], "Ao fechar os detalhes, o foco volta ao menu.");

  ambiente.colecaoEmPrevia = { mangas: [] };
  conferidor.atualizar();
  assert.equal(pagina("#progresso-contagens").hidden, true, "A prévia de outra coleção não mostra o resumo desta.");
  assert.equal(ambiente.abrirManutencao.textContent, "Manutenção", "Nem as pendências dela.");
  ambiente.colecaoEmPrevia = null;

  ambiente.escolherTotal(mangas[0], "volume", null);
  conferidor.atualizar();
  assert.equal(pagina("#progresso-contagens").hidden, false);
  assert.match(mensagem(), /^Conferência concluída\. Volumes: conferido 1 · a revisar 0 · /);
  assert.doesNotMatch(mensagem(), /Abra Conferir/);
  assert.deepEqual(noMenu(), ["Conferir volumes e capítulos", "Manutenção"]);

  pagina("#desligar-contagens").acionar();
  conferidor.atualizar();
  assert.match(mensagem(), /^Conferência automática desligada/, "O resumo não apaga outro aviso.");
});

test("a janela da conferência diz por que ela parou, junto das quantidades", async (t) => {
  const conferida = conferir(obra(undefined, { id: "Pronta", titulo: "Pronta" }), publicos.vinland);
  const semRede = { "Obra 1": new TypeError("Failed to fetch") };
  const abrirEConferir = async (/** @type {Parameters<typeof simularConferidor>[0]} */ opcoes) => {
    const simulado = simularConferidor(opcoes);
    simulado.pagina("#conferir-contagens").acionar();
    simulado.pagina("#dialog-contagens").scrollTop = 300;
    simulado.pagina("#form-contagens").acionar("submit");
    assert.equal(simulado.pagina("#dialog-contagens").scrollTop, 0, "O andamento fica no alto da janela.");
    await simulado.terminar();
    return { ...simulado, estado: () => simulado.pagina("#estado-contagens").textContent };
  };
  await t.test("sem rede", async () => {
    const { estado, mensagem } = await abrirEConferir({ mangas: [conferida, ...obrasDeEnsaio(1)], kitsu: semRede });
    assert.ok(estado().startsWith(`${mensagem()} Volumes: `), estado());
    assert.match(estado(), /^As fontes não responderam\..* sem conferência 1\./);
  });
  await t.test("sem espaço para gravar", async () => {
    const { estado } = await abrirEConferir({ mangas: obrasDeEnsaio(1), autorizada: true, cheio: true });
    assert.match(estado(), /^Não foi possível ler ou gravar a coleção/);
  });
  await t.test("desligada pela pessoa", async () => {
    const { estado, pagina } = await abrirEConferir({ mangas: obrasDeEnsaio(1) });
    assert.match(estado(), /^Volumes: /, "Terminou: só as quantidades.");
    pagina("#desligar-contagens").acionar();
    assert.match(estado(), /^Conferência automática desligada\. .* Volumes: /);
  });
  await t.test("DEF-16: obras recusadas pela fonte, com e sem outras já conferidas", async () => {
    const recusada = { "Obra 1": { status: 400 } };
    const aviso = "Obras sem resposta das fontes: 1. Elas voltam à fila com Conferir agora ou ao reabrir o app.";
    const sozinha = await abrirEConferir({ mangas: obrasDeEnsaio(1), kitsu: recusada });
    assert.equal(sozinha.estado(), aviso);
    assert.ok(sozinha.mensagem().includes(aviso));
    const comOutra = await abrirEConferir({ mangas: [conferida, ...obrasDeEnsaio(1)], kitsu: recusada });
    assert.ok(comOutra.estado().startsWith(`${aviso} Volumes: conferido 1 `), comOutra.estado());
  });
  await t.test("parou com a janela fechada", async () => {
    const { conferidor, terminar, pagina } = simularConferidor({ mangas: obrasDeEnsaio(1), autorizada: true, kitsu: semRede });
    conferidor.continuar();
    await terminar();
    pagina("#conferir-contagens").acionar();
    assert.match(pagina("#estado-contagens").textContent, /^As fontes não responderam\./);
  });
});

test("CA-12: falhas param a conferência sem perder o que já foi gravado", async (t) => {
  await t.test("grava em lotes e respeita a pausa pedida pela fonte", async () => {
    // O primeiro lote faz um pedido à Wikipédia; o segundo recebe o limite de uso.
    const { conferidor, terminar, conferidas, gravacoes, enviados, pedidos, autorizacao, mensagem } = simularConferidor({
      mangas: obrasDeEnsaio(30), autorizada: true, falhasDaWiki: [null, { status: 429, espera: "600" }],
    });
    conferidor.continuar();
    await terminar();
    assert.equal(conferidas(), 30);
    assert.equal(gravacoes(), 2, "Uma gravação por lote de 25.");
    assert.equal(enviados("kitsu.app").length, 30, "A retomada não repete a Kitsu.");
    const [, limite, retomada] = pedidos.filter(({ url }) => url.hostname === wikipedia);
    assert.equal(retomada.em - limite.em, 600000);
    assert.equal(autorizacao().retomarEm, retomada.em, "A pausa vale também ao reabrir o app.");
    assert.match(mensagem(), /^Conferência concluída/);
  });
  await t.test("sem rede, tenta mais três vezes e espera a pessoa", async () => {
    const { conferidor, terminar, pedidos, conferidas, mensagem, autorizacao } = simularConferidor({
      mangas: obrasDeEnsaio(1), autorizada: true, kitsu: { "Obra 1": new TypeError("Failed to fetch") },
    });
    conferidor.continuar();
    await terminar();
    const minutos = pedidos.map(({ em }) => (em - pedidos[0].em) / 60000);
    assert.deepEqual(minutos, [0, 1, 6, 31]);
    assert.equal(conferidas(), 0);
    assert.equal(autorizacao().retomarEm, undefined, "Ao reabrir com rede, a conferência começa na hora.");
    assert.match(mensagem(), /já foi conferido está salvo.*reabrir o app/);
  });
  await t.test("ao reabrir durante a pausa, espera o horário", async () => {
    const { ambiente, conferidor, terminar, pedidos, pagina } = simularConferidor({ mangas: obrasDeEnsaio(1), autorizada: true });
    ambiente.localStorage.setItem("conferencia", JSON.stringify({ autorizadaEm: hoje, retomarEm: Date.parse(`${hoje}T12:10:00.000Z`) }));
    pagina("#form-contagens").acionar("submit");
    assert.match(pagina("#erro-contagens").textContent, /pediu uma pausa/);
    assert.equal(pedidos.length, 0, "O clique não fura a pausa.");
    conferidor.continuar();
    await terminar();
    assert.equal(new Date(pedidos[0].em).toISOString(), `${hoje}T12:10:00.000Z`);
  });
  await t.test("desligar interrompe na hora e retira a autorização", async () => {
    const simulado = simularConferidor({ mangas: obrasDeEnsaio(5), autorizada: true, aoPedir: (numero) => { if (numero === 3) simulado.pagina("#desligar-contagens").acionar(); } });
    simulado.conferidor.continuar();
    await simulado.terminar();
    assert.equal(simulado.pedidos.length, 2);
    assert.equal(simulado.autorizacao(), null);
    assert.equal(simulado.conferidas(), 0);
    assert.match(simulado.mensagem(), /automática desligada/);
    simulado.conferidor.continuar();
    await simulado.terminar();
    assert.equal(simulado.pedidos.length, 2, "Desligada, não volta sozinha.");
  });
  await t.test("DEF-05: desligar em outra aba também interrompe o lote na hora", async () => {
    const simulado = simularConferidor({ mangas: obrasDeEnsaio(5), autorizada: true, aoPedir: (numero) => { if (numero === 3) simulado.mudarEmOutraAba("conferencia"); } });
    simulado.conferidor.continuar();
    await simulado.terminar();
    assert.equal(simulado.pedidos.length, 2, "Nenhum título sai depois de desligar.");
    assert.equal(simulado.conferidas(), 0);
    assert.match(simulado.mensagem(), /automática desligada/);
    simulado.mudarEmOutraAba();
    simulado.conferidor.continuar();
    await simulado.terminar();
    assert.equal(simulado.pedidos.length, 2, "Desligada, não volta sozinha.");
  });
  await t.test("outras mudanças em outra aba não interrompem o lote", async () => {
    const simulado = simularConferidor({ mangas: obrasDeEnsaio(5), autorizada: true, aoPedir: (numero) => { if (numero === 3) simulado.mudarEmOutraAba(); } });
    simulado.conferidor.continuar();
    await simulado.terminar();
    assert.equal(simulado.conferidas(), 5);
  });
  await t.test("armazenamento cheio mantém a coleção e não insiste", async () => {
    const mangas = obrasDeEnsaio(2);
    const { conferidor, terminar, salvas, mensagem, enviados } = simularConferidor({ mangas, autorizada: true, cheio: true });
    conferidor.continuar();
    await terminar();
    assert.deepEqual(salvas(), mangas);
    assert.equal(enviados("kitsu.app").length, 2);
    assert.match(mensagem(), /Não foi possível ler ou gravar/);
  });
  await t.test("a gravação espera o fim da importação e do backup", async () => {
    const simulado = simularConferidor({ mangas: obrasDeEnsaio(1), autorizada: true });
    let leituras = 0;
    /** @type {number[]} */
    const gravadasDurante = [];
    Object.defineProperty(simulado.pagina("#dialog-backup"), "open", { get: () => { leituras += 1; gravadasDurante.push(simulado.gravacoes()); return leituras < 4; } });
    simulado.conferidor.continuar();
    await simulado.terminar();
    assert.deepEqual(gravadasDurante, [0, 0, 0, 0]);
    assert.equal(simulado.conferidas(), 1);
  });
  await t.test("título recusado não trava a fila nem é repetido", async () => {
    const { conferidor, terminar, conferidas, enviados, mensagem } = simularConferidor({
      mangas: obrasDeEnsaio(3), autorizada: true, kitsu: { "Obra 2": { status: 400 } },
    });
    conferidor.continuar();
    await terminar();
    assert.equal(conferidas(), 2);
    assert.deepEqual(enviados("kitsu.app"), ["Obra 1", "Obra 2", "Obra 3"]);
    assert.match(mensagem(), /sem resposta das fontes: 1\./);
  });
});

test("detalhes mostram edição, extras e o número da coleção quando é diferente", async (t) => {
  const { climber, vinland, bleach, onePiece, chainsaw } = publicos;
  /** @type {[string, Dados, string[][]][]} */
  const casos = [
    ["sem conferência, os números da coleção", obra("5", { volumes: "17", capitulos: "~170" }), [["Capítulos", "~170"], ["Volumes", "17"]]],
    ["obra completa", conferir(obra("5", { volumes: "17", capitulos: "170" }), climber),
      [["Capítulos", "170", "conferido"], ["Volumes", "17, edição japonesa", "conferido"], ["Edição americana", "7 livros, que reúnem os volumes 1 a 14"]]],
    ["capítulos extras e outro número na coleção", conferir(obra(undefined, { volumes: "70", capitulos: "700" }), bleach),
      [["Capítulos", "686, mais 20 extras", "conferido"], ["Volumes", "74, edição americana", "conferido"], ["Capítulos na coleção", "700"], ["Volumes na coleção", "70"]]],
    ["em andamento", conferir(obra("5", { volumes: "110+" }), onePiece),
      [["Capítulos", "1202 lançados até agora", "conferido"], ["Volumes", "113 lançados até agora, edição americana", "conferido"], ["Edição japonesa", "116 volumes"], ["Volumes na coleção", "110+"]]],
    ["livros na coleção", conferir(obra("5", { volumes: "15" }), vinland),
      [["Capítulos", "220", "conferido"], ["Volumes", "15, livros da edição americana", "conferido"], ["Edição americana", "15 livros, que reúnem os volumes 1 a 29"]]],
    ["total manual", conferir(obra("5", { volumes: "24", totaisParaCalculo: { volume: { total: 25, tempoMesmoEscopo: false } } }), chainsaw).valueOf(),
      [["Capítulos", "232", "a revisar"], ["Volumes", "25, definido por você", ""], ["Edição americana", "22 de 24 volumes"], ["Volumes na coleção", "24"]]],
    ["sem número nas fontes nem na coleção", conferir(obra(undefined), fatos({ ...semFonte, pagina: null })),
      [["Capítulos", "Sem número", "não conferido"], ["Volumes", "Sem número", "não conferido"]]],
  ];
  for (const [nome, manga, esperado] of casos) await t.test(nome, () => igual(app.linhasDasContagens(manga), esperado));
});

test("sem o arquivo de contagens, o app diz como abrir de novo e mantém os dados", () => {
  const salva = JSON.stringify({ versao: 2, arquivo: "", mangas: [conferir(obra("5", { volumes: "17" }), publicos.climber)] });
  const erro = { textContent: "", hidden: true };
  let gravacoes = 0;
  const incompleto = createContext({
    chaveColecao: "colecao", colecaoSalva: null, erro, localStorage: { getItem: () => salva, setItem: () => { gravacoes += 1; } },
  });
  for (const codigo of [codigoCapas, declaracoesDoApp]) runInContext(codigo, incompleto);
  incompleto.carregarColecaoSalva();
  assert.equal(erro.hidden, false);
  assert.equal(erro.textContent, "Não foi possível abrir a coleção salva. Uma parte do app não carregou. Feche a janela do Manga Backlog, "
    + "abra o app de novo e recarregue a página. Os dados salvos não foram alterados.");
  assert.equal(gravacoes, 0);
});

test("CA-10: a página avisa quais dados saem do app antes da primeira consulta", () => {
  const pagina = readFileSync(join(pasta, "index.html"), "utf8");
  const servidor = readFileSync(join(pasta, "servidor.js"), "utf8");
  assert.match(pagina, /<script src="contagens\.js" defer><\/script>\s*<script src="app\.js" defer>/);
  assert.match(servidor, /"contagens\.js"/);
  assert.match(codigoApp, /títulos da sua coleção irão para a Kitsu e a Wikipédia, em inglês e em português; nada mais é enviado/);
  assert.doesNotMatch(codigoContagens, /anilist|mangaupdates|Api-User-Agent/i);
});
