// @ts-check
"use strict";

// Testes do cadastro de uma obra nova: capas oferecidas, escolha e gravação, com buscas simuladas e obras fictícias.
// Execute na pasta do projeto: node --test

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createContext, runInContext } = require("node:vm");

const [codigoApp, codigoCapas] = ["app.js", "capas.js"]
  .map((nome) => readFileSync(join(__dirname, "..", nome), "utf8").replaceAll("\r\n", "\n"));
// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const constantes = ["publicacoes", "situacoesLeitura", "unidadesProgresso"].map((nome) => {
  const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
  assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
  return trecho[0];
});
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];

/** Elemento fictício, com o mínimo da página que o cadastro usa. */
class Elemento {
  /** @param {string} [tag] */
  constructor(tag = "") {
    this.tag = tag;
    /** @type {any[]} */
    this.children = [];
    /** @type {Record<string, string>} */
    this.dataset = {};
    /** @type {Record<string, string>} */
    this.atributos = {};
    /** @type {Record<string, Function[]>} */
    this.ouvintes = {};
    /** @type {any} */
    this.pai = null;
    this.hidden = false;
    this.value = "";
    this.texto = "";
    this.focado = 0;
  }

  get textContent() { return this.texto + this.children.map((filho) => filho.textContent).join(""); }
  set textContent(texto) { this.children = []; this.texto = texto; }
  get firstElementChild() { return this.children[0]; }
  /** @param {any[]} filhos */
  append(...filhos) { for (const filho of filhos) { filho.pai = this; this.children.push(filho); } }
  /** @param {any[]} filhos */
  replaceChildren(...filhos) { this.textContent = ""; this.append(...filhos); }
  remove() { this.pai.children = this.pai.children.filter((/** @type {any} */ filho) => filho !== this); }
  /** @param {string} nome @param {string} valor */
  setAttribute(nome, valor) { this.atributos[nome] = valor; }
  /** @param {string} tipo @param {Function} acao */
  addEventListener(tipo, acao) { (this.ouvintes[tipo] ??= []).push(acao); }
  /** @param {string} tipo */
  acionar(tipo) { for (const acao of this.ouvintes[tipo] ?? []) acao({ currentTarget: this, preventDefault() {} }); }
  /** @param {string} tag @returns {any} */
  querySelector(tag) { return this.children.flatMap((filho) => (filho.tag === tag ? filho : filho.querySelector(tag) ?? []))[0]; }
  focus() { this.focado += 1; }
}

/** @param {number} numero @param {Record<string, any>} [dados] @returns {Record<string, any>} edição do Open Library */
const edicao = (numero, dados) => ({
  titulo: "Ensaio", imagem: `https://covers.openlibrary.org/b/id/${numero}-M.jpg?default=false`, volume: 1, editora: "Editora", idioma: "eng",
  isbn: "9780000000000", fonte: `https://openlibrary.org/books/OL${numero}M`, prioridade: 1, ...dados,
});
const daSerie = "https://media.kitsu.app/manga/1/poster_image/medium.jpeg";
const obraDoKitsu = (/** @type {Record<string, any>} */ dados = {}) => ({ title: "Ensaio Nihongo", outrosTitulos: [], type: "manga", capa: daSerie, ...dados });
const respirar = () => new Promise((resolver) => setImmediate(resolver));

/** @param {Record<string, any>} [dados] @returns {Record<string, any>} ambiente novo, com os arquivos do app */
function carregarApp(dados) {
  const contexto = createContext({ URL, AbortController, crypto, structuredClone });
  runInContext(codigoCapas, contexto);
  runInContext([...constantes, ...funcoes].join("\n"), contexto);
  return Object.assign(contexto, dados);
}

/**
 * Janela "Adicionar mangá" do app, com as buscas nas mãos do teste.
 * @param {(titulo: string, sinal: AbortSignal) => Promise<Record<string, any>[]>} buscarEdicoesDeCapa
 * @param {Record<string, any>} [obra] diferenças da obra encontrada no Kitsu
 * @param {Record<string, any>} [ambiente] outras diferenças do app
 */
function abrirCadastro(buscarEdicoesDeCapa, obra, ambiente) {
  /** @type {Map<string, any>} */
  const elementos = new Map();
  const naPagina = (/** @type {string} */ seletor) => elementos.get(seletor) ?? elementos.set(seletor, new Elemento()).get(seletor);
  /** @type {Record<string, any>} */
  const campos = Object.fromEntries(["titulo", "generos", "situacao", "publicacao", "volumes", "capitulos", "minutos", "tempo"]
    .map((nome) => [nome, Object.assign(new Elemento("input"), { validity: { valid: true }, valueAsNumber: 5 })]));
  const dialogoAdicionar = Object.assign(new Elemento("dialog"), { open: true });
  /** @type {{agendada: Function, aceitar: Function}} */
  const espera = { agendada() {}, aceitar() {} };
  const pagina = carregarApp({
    document: { querySelector: naPagina, createElement: (/** @type {string} */ tag) => new Elemento(tag) },
    formularioAdicionar: { elements: campos }, dialogoAdicionar, colecaoSalva: null, clearTimeout() {},
    setTimeout: (/** @type {Function} */ acao) => { espera.agendada = acao; },
    seletorDeCapa: { rascunho: (/** @type {string} */ _titulo, /** @type {Function} */ aceitar) => { espera.aceitar = aceitar; } },
    buscarObrasKitsu: async () => [obraDoKitsu(obra)], buscarEdicoesDeCapa, ...ambiente,
  });
  naPagina("#capas-cadastro").hidden = true; // como no index.html
  const cadastro = pagina.configurarCadastroAssistido();
  const faixa = naPagina("#opcoes-capa-cadastro");
  const buscarTitulo = async () => {
    campos.titulo.value = "Ensaio";
    campos.titulo.acionar("input");
    await espera.agendada();
  };
  const opcoes = () => faixa.children.map((/** @type {any} */ item) => item.firstElementChild);
  return {
    cadastro, campos, naPagina, opcoes, dialogoAdicionar,
    buscarTitulo,
    /** Busca pelo título e escolhe a obra encontrada. */
    async escolherObra() {
      await buscarTitulo();
      naPagina("#resultados-busca-manga").children[0].firstElementChild.acionar("click");
      await respirar();
    },
    /** @param {Record<string, any>} capa confirmada na janela "Escolher capa" */
    confirmarNaOutraJanela(capa) {
      naPagina("#buscar-capa-cadastro").acionar("click");
      espera.aceitar(capa);
    },
    /** @returns {string[]} legendas das capas; "*" marca a escolhida */
    capas: () => opcoes().map((/** @type {any} */ botao) => botao.textContent + (botao.atributos["aria-pressed"] === "true" ? "*" : "")),
    estado: () => naPagina("#estado-capas-cadastro").textContent,
  };
}

test("escolher a obra já mostra as capas, com o volume 1 primeiro e a da série no fim", async () => {
  const { cadastro, capas, estado, naPagina, opcoes, escolherObra } = abrirCadastro(async () => [
    edicao(3, { volume: 2, prioridade: 3 }), edicao(1), edicao(2, { idioma: "por", prioridade: 0 }),
  ]);
  assert.equal(cadastro.capa(), null);
  await escolherObra();
  assert.equal(naPagina("#capas-cadastro").hidden, false);
  assert.equal(naPagina("#capas-cadastro").focado, 1, "A faixa fica à vista, e o teclado segue por ela.");
  assert.deepEqual(capas(), ["Vol. 1 · Português", "Vol. 1 · Inglês", "Vol. 2 · Inglês", "Volume não confirmado"]);
  assert.equal(estado(), "O volume 1 vem primeiro.");
  assert.equal(cadastro.capa(), null, "Nenhuma vem escolhida.");
  assert.equal(opcoes()[0].title, "Ensaio · Vol. 1 · Editora · Português · ISBN 9780000000000 · Open Library");
  assert.equal(opcoes()[3].title, "Ensaio Nihongo · Volume não confirmado · Kitsu");
  assert.equal(naPagina("#buscar-capa-cadastro").textContent, "Buscar outra capa");
  assert.match(naPagina("#estado-busca-manga").textContent, /^Obra selecionada: Ensaio Nihongo\. Escolha a capa/);
});

test("sem nenhuma capa, a faixa some e resta a orientação", async () => {
  const { capas, estado, naPagina, escolherObra } = abrirCadastro(async () => [], { capa: undefined });
  await escolherObra();
  assert.deepEqual([capas(), naPagina("#opcoes-capa-cadastro").hidden, naPagina("#capas-cadastro").hidden], [[], true, false]);
  assert.match(estado(), /^Capa do volume 1 não encontrada\. Você pode escolher uma capa depois/);
});

test("a capa selecionada vai para o cadastro, e selecionar de novo a tira", async () => {
  const { cadastro, capas, estado, opcoes, escolherObra } = abrirCadastro(async () => [edicao(1), edicao(2, { volume: 2, prioridade: 3 })]);
  await escolherObra();
  opcoes()[1].acionar("click");
  assert.equal(cadastro.capa().volume, 2);
  opcoes()[0].acionar("click");
  assert.equal(cadastro.capa().volume, 1);
  assert.deepEqual(capas(), ["Vol. 1 · Inglês*", "Vol. 2 · Inglês", "Volume não confirmado"]);
  assert.equal(estado(), "Escolhida: Vol. 1 · Editora · Inglês. Selecione de novo para tirar.");
  opcoes()[0].acionar("click");
  assert.equal(cadastro.capa(), null);
  assert.equal(estado(), "O volume 1 vem primeiro.");
});

test("o título em inglês só é consultado se o principal não trouxer o volume 1", async (t) => {
  /** @param {Record<string, Record<string, any>[] | Error>} respostas @param {Record<string, any>} [obra] */
  const buscar = async (respostas, obra = { tituloIngles: "Trial" }) => {
    /** @type {string[]} */
    const consultas = [];
    const app = carregarApp({
      buscarEdicoesDeCapa: async (/** @type {string} */ titulo) => {
        consultas.push(titulo);
        const resposta = respostas[titulo];
        if (resposta instanceof Error) throw resposta;
        return resposta ?? [];
      },
    });
    const { capas, semResposta } = await app.buscarCapasDaObra(obraDoKitsu(obra), new AbortController().signal);
    return { consultas, semResposta, imagens: Array.from(capas, (/** @type {any} */ capa) => /\/id\/(\d+)-/.exec(capa.imagem)?.[1] ?? "série") };
  };
  await t.test("o principal basta", async () => {
    assert.deepEqual(await buscar({ "Ensaio Nihongo": [edicao(1)], Trial: [edicao(2)] }), { consultas: ["Ensaio Nihongo"], semResposta: false, imagens: ["1", "série"] });
  });
  await t.test("sem volume 1, junta as do título em inglês, em ordem", async () => {
    const respostas = { "Ensaio Nihongo": [edicao(5, { volume: 5, prioridade: 3 })], Trial: [edicao(1)] };
    assert.deepEqual(await buscar(respostas), { consultas: ["Ensaio Nihongo", "Trial"], semResposta: false, imagens: ["1", "5", "série"] });
  });
  await t.test("obra sem título em inglês", async () => {
    assert.deepEqual(await buscar({}, {}), { consultas: ["Ensaio Nihongo"], semResposta: false, imagens: ["série"] });
  });
  await t.test("fonte fora do ar não é consultada de novo, e resta a capa da série", async () => {
    assert.deepEqual(await buscar({ "Ensaio Nihongo": new Error("fora do ar") }), { consultas: ["Ensaio Nihongo"], semResposta: true, imagens: ["série"] });
  });
  await t.test("obra sem capa no Kitsu", async () => {
    assert.deepEqual(await buscar({}, { capa: undefined }), { consultas: ["Ensaio Nihongo"], semResposta: false, imagens: [] });
  });
  await t.test("o Kitsu informa o título em inglês, quando há um", () => {
    const ingles = (/** @type {any} */ titles) => carregarApp().obraDoKitsu({ attributes: { canonicalTitle: "Ensaio", titles } }).tituloIngles;
    assert.deepEqual([ingles({ en_jp: "Ensaio", en: "Trial" }), ingles({ en: " ", en_us: "Trial" }), ingles({ en: 3 }), ingles(null)], ["Trial", "Trial", undefined, undefined]);
  });
});

test("cada resultado da busca de capas tem a sua orientação", () => {
  const orientar = (/** @type {Record<string, any>[]} */ capas, semResposta = false) => carregarApp().orientarEscolhaDeCapa({ capas, semResposta });
  assert.equal(orientar([edicao(1)]), "O volume 1 vem primeiro.");
  assert.equal(orientar([edicao(1)], true), "O volume 1 vem primeiro.");
  assert.equal(orientar([{ imagem: daSerie }]), "Capa do volume 1 não encontrada. Veja se há uma que sirva.");
  assert.equal(orientar([{ imagem: daSerie }], true), "O Open Library não respondeu. Veja se há uma que sirva.");
  assert.equal(orientar([]), "Capa do volume 1 não encontrada. Você pode escolher uma capa depois, em Manutenção.");
});

test("capas que chegam tarde não aparecem no cadastro de outra obra", async (t) => {
  /** @type {[string, (janela: ReturnType<typeof abrirCadastro>) => void][]} */
  const casos = [
    ["mudou o título", ({ campos }) => { campos.titulo.value = "Outra"; campos.titulo.acionar("input"); }],
    ["fechou a janela", ({ dialogoAdicionar }) => { dialogoAdicionar.open = false; dialogoAdicionar.acionar("close"); }],
    ["fechou e abriu de novo", ({ cadastro }) => cadastro.reiniciar()],
    ["preferiu preencher à mão", ({ naPagina }) => naPagina("#preencher-manualmente").acionar("click")],
  ];
  for (const [nome, agir] of casos) {
    await t.test(nome, async () => {
      /** @type {(edicoes: Record<string, any>[]) => void} */
      let responder = () => {};
      /** @type {AbortSignal[]} */
      const sinais = [];
      const janela = abrirCadastro((_titulo, sinal) => new Promise((resolver) => { sinais.push(sinal); responder = resolver; }));
      await janela.escolherObra();
      assert.equal(janela.estado(), "Buscando capas…");
      agir(janela);
      assert.deepEqual(sinais.map((sinal) => sinal.aborted), [true], "A consulta é interrompida.");
      responder([edicao(1)]);
      await respirar();
      assert.deepEqual([janela.capas(), janela.cadastro.capa()], [[], null]);
    });
  }
});

test("a capa confirmada em Buscar outra capa vem primeiro e já escolhida", async (t) => {
  const outra = edicao(9, { volume: 3, prioridade: 3 });
  await t.test("depois das outras", async () => {
    const janela = abrirCadastro(async () => [edicao(1)]);
    await janela.escolherObra();
    janela.confirmarNaOutraJanela(outra);
    assert.deepEqual(janela.capas(), ["Vol. 3 · Inglês*", "Vol. 1 · Inglês", "Volume não confirmado"]);
    janela.confirmarNaOutraJanela(edicao(1));
    assert.deepEqual(janela.capas(), ["Vol. 1 · Inglês*", "Vol. 3 · Inglês", "Volume não confirmado"], "A mesma capa não se repete.");
  });
  await t.test("antes de as outras chegarem", async () => {
    /** @type {(edicoes: Record<string, any>[]) => void} */
    let responder = () => {};
    const janela = abrirCadastro(() => new Promise((resolver) => { responder = resolver; }));
    await janela.escolherObra();
    janela.confirmarNaOutraJanela(outra);
    responder([edicao(1)]);
    await respirar();
    assert.deepEqual(janela.capas(), ["Vol. 3 · Inglês*", "Vol. 1 · Inglês", "Volume não confirmado"]);
    assert.equal(janela.cadastro.capa(), outra);
  });
  await t.test("no preenchimento à mão, sem outras", () => {
    const janela = abrirCadastro(async () => []);
    janela.campos.titulo.value = "Ensaio";
    janela.confirmarNaOutraJanela(outra);
    assert.deepEqual([janela.capas(), janela.naPagina("#capas-cadastro").hidden], [["Vol. 3 · Inglês*"], false]);
    janela.cadastro.reiniciar();
    assert.deepEqual([janela.capas(), janela.naPagina("#capas-cadastro").hidden, janela.cadastro.capa()], [[], true, null]);
    assert.equal(janela.naPagina("#buscar-capa-cadastro").textContent, "Buscar capa do volume 1");
  });
});

test("uma imagem que não abre sai da faixa e deixa de estar escolhida", async () => {
  const { cadastro, capas, estado, naPagina, opcoes, escolherObra } = abrirCadastro(async () => [edicao(1), edicao(2, { volume: 2, prioridade: 3 })]);
  await escolherObra();
  const [primeira, segunda] = opcoes();
  primeira.acionar("click");
  segunda.querySelector("img").acionar("error");
  assert.deepEqual([capas(), cadastro.capa().volume], [["Vol. 1 · Inglês*", "Volume não confirmado"], 1]);
  primeira.querySelector("img").acionar("error");
  assert.deepEqual([capas(), cadastro.capa(), estado()], [["Volume não confirmado"], null, "O volume 1 vem primeiro."]);
  opcoes()[0].querySelector("img").acionar("error");
  assert.equal(naPagina("#opcoes-capa-cadastro").hidden, true, "Vazia e à vista, a faixa pareceria ainda carregar.");
  assert.match(estado(), /^As capas encontradas não abriram\./);
});

test("salvar grava a situação e a capa escolhidas, no formato de sempre", () => {
  const capa = edicao(1);
  /** @type {any} */
  let gravada;
  const valores = { titulo: " Ensaio ", generos: "", situacao: "Próximos", publicacao: "Complete", volumes: "12", capitulos: "120", tempo: "10" };
  const elements = Object.fromEntries(Object.entries(valores).map(([nome, value]) => [nome, { value, validity: { valid: true }, focus() {} }]));
  const app = carregarApp({
    formularioAdicionar: { elements }, erroAdicionar: {}, mensagemLeitura: {}, podeSalvar: true, importando: false, colecaoEmPrevia: null,
    cadastroAssistido: { fonte: () => undefined, capa: () => capa }, dialogoAdicionar: { close() {} }, chaveColecao: "colecao",
    lerColecaoSalva: () => null, localStorage: { setItem: (/** @type {string} */ _chave, /** @type {string} */ valor) => { gravada = JSON.parse(valor); } },
    titulos: { get children() { return gravada.mangas.map((/** @type {any} */ { id }) => ({ dataset: { id }, hidden: false })); } }, mostrarColecaoSalva() {},
  });
  app.adicionarManga({ preventDefault() {} });
  assert.equal(app.erroAdicionar.textContent, undefined);
  const [{ id, ...obra }] = gravada.mangas;
  assert.ok(id);
  assert.deepEqual(obra, {
    titulo: "Ensaio", generos: "", situacao: "Próximos", publicacao: "Complete", volumes: "12", capitulos: "120", tempo: "10 h", inicio: "", conclusao: "",
    capa: capa.imagem, edicaoCapa: { rotulo: "Vol. 1 · Editora · Inglês · ISBN 9780000000000", fonte: capa.fonte },
  });
  assert.equal(app.mensagemLeitura.textContent, "Ensaio foi adicionado à coleção.");
});

test("CA-45: a lista mostra o nome procurado e, embaixo, o título que será gravado", async () => {
  const obras = [obraDoKitsu({ nomeProcurado: "Ensaio do Céu", inicio: "1999-01-01", volumes: 3 }), obraDoKitsu({ title: "Outra" })];
  const { campos, naPagina, escolherObra } = abrirCadastro(async () => [], undefined, { buscarObras: async () => ({ obras, semNomesBrasileiros: false }) });
  await escolherObra();
  const linhas = naPagina("#resultados-busca-manga").children.map((/** @type {any} */ item) => item.firstElementChild.children[1]);
  assert.deepEqual(linhas.map((/** @type {any} */ linha) => [linha.texto, ...linha.children.map((/** @type {any} */ filho) => filho.texto)]),
    [["Ensaio do Céu", "Ensaio Nihongo", "Mangá · 1999 · 3 vol."], ["Outra", "Mangá"]]);
  assert.equal(campos.titulo.value, "Ensaio Nihongo", "O título gravado continua o do Kitsu.");
});

test("CA-43: quando só a Kitsu responde, a busca do cadastro diz", async () => {
  /** @param {any} resposta @returns {Promise<string>} aviso mostrado depois da busca */
  const buscar = async (resposta) => {
    const { buscarTitulo, naPagina } = abrirCadastro(async () => [], undefined, { buscarObras: async () => resposta });
    await buscarTitulo();
    return naPagina("#estado-busca-manga").textContent;
  };
  assert.match(await buscar({ obras: [], semNomesBrasileiros: true }), /^Nenhuma obra encontrada. .* A busca por nomes brasileiros não respondeu; se a obra não aparecer, tente o nome original.$/);
  assert.equal(await buscar({ obras: [], semNomesBrasileiros: false }), "Nenhuma obra encontrada. Você pode preencher os dados manualmente.");
});

test("CA-44 e CA-47: a obra escolhida em Descobrir preenche o cadastro com os dados e a fonte de sempre", async () => {
  const { cadastro, campos, capas, naPagina } = abrirCadastro(async () => [edicao(1)]);
  cadastro.reiniciar();
  cadastro.escolher(obraDoKitsu({ volumes: 3, chapters: 30, status: "Complete", consultadaEm: "2026-12-23T10:00:00.000Z", atualizadaEm: null }));
  await respirar();
  assert.deepEqual(["titulo", "volumes", "capitulos", "publicacao", "tempo"].map((nome) => campos[nome].value), ["Ensaio Nihongo", "3", "30", "Complete", "2.5"]);
  assert.deepEqual(JSON.parse(JSON.stringify(cadastro.fonte())), { provedor: "Kitsu", consultadaEm: "2026-12-23T10:00:00.000Z", atualizadaEm: null }, "A data é a da consulta, não a do clique.");
  assert.deepEqual([capas(), cadastro.capa()], [["Vol. 1 · Inglês", "Volume não confirmado"], null]);
  assert.equal(naPagina("#capas-cadastro").focado, 1);
});
