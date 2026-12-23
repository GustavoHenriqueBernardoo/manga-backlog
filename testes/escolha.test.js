// @ts-check
"use strict";

// Testes de "Ordenar por", da faixa "O que ler agora" e de onde a nota e as anotações aparecem, com obras fictícias.
// Execute na pasta do projeto: node --test

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createContext, runInContext } = require("node:vm");

/** @typedef {Record<string, any>} Dados */

const [codigoApp, codigoCapas, codigoContagens, pagina, estilo] = ["app.js", "capas.js", "contagens.js", "index.html", "estilo.css"]
  .map((nome) => readFileSync(join(__dirname, "..", nome), "utf8").replaceAll("\r\n", "\n"));
// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const constantes = ["publicacoes", "situacoesLeitura", "rotulosDeLeitura", "gruposDeLeitura", "unidadesProgresso", "sugestoesPorVez", "ordemAlfabetica"].map((nome) => {
  const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
  assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
  return trecho[0];
});
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];

/** Elemento fictício, com o mínimo que o catálogo, a faixa e os detalhes usam. */
class Elemento {
  /** @param {string} [tag] */
  constructor(tag = "") {
    this.tag = tag;
    this.className = "";
    this.hidden = false;
    this.scrollLeft = 0;
    this.trocas = 0;
    /** @type {any[]} */
    this.children = [];
    /** @type {Dados} */
    this.dataset = {};
    /** @type {Record<string, string>} */
    this.atributos = {};
    /** @type {Record<string, Function>} */
    this.acoes = {};
    this.texto = "";
  }

  get textContent() { return this.texto + this.children.map((filho) => filho.textContent ?? filho).join("|"); }
  set textContent(texto) { this.texto = texto; }
  get firstElementChild() { return this.children[0]; }
  /** @param {any[]} itens */
  append(...itens) { this.children.push(...itens); }
  /** @param {any[]} itens */
  replaceChildren(...itens) { this.children = itens; this.trocas += 1; }
  /** @param {any} outro @returns {boolean} */
  contains(outro) { return outro === this || this.children.some((filho) => filho.contains?.(outro)); }
  /** @param {string} nome @param {string} valor */
  setAttribute(nome, valor) { this.atributos[nome] = valor; }
  /** @param {string} tipo @param {Function} acao */
  addEventListener(tipo, acao) { this.acoes[tipo] = acao; }
}

/** @param {Dados} [dados] @returns {Dados} ambiente novo, com os arquivos do app */
function carregarApp(dados) {
  const contexto = createContext({ URL, Intl, performance, document: { createElement: (/** @type {string} */ tag) => new Elemento(tag), activeElement: null }, ...dados });
  for (const codigo of [codigoCapas, codigoContagens, [...constantes, ...funcoes].join("\n")]) runInContext(codigo, contexto);
  return contexto;
}

/** @param {string} id @param {Dados} [dados] @returns {Dados} obra ainda não começada */
const obra = (id, dados) => ({ id, titulo: `Ensaio ${id}`, situacao: "Próximos", publicacao: "Complete", volumes: "8", capitulos: "65", tempo: "8 h", ...dados });

/**
 * Catálogo do próprio app, com a faixa e a ordem, na página simulada.
 * @param {Dados[]} obras @param {{ordem?: string, editavel?: boolean, guardado?: Map<string, string>, dados?: Dados}} [opcoes]
 */
function abrirCatalogo(obras, { ordem = "", editavel = true, guardado = new Map(), dados = {} } = {}) {
  const [titulos, sugestoes, lerAgora, verOutras] = Array.from({ length: 4 }, () => new Elemento());
  const valores = [...(/<select id="ordenar-por"[\s\S]*?<\/select>/.exec(pagina)?.[0] ?? "").matchAll(/<option value="(\w*)">/g)].map(([, value]) => ({ value }));
  const ordenarPor = { value: ordem, options: valores };
  /** @type {Dados[]} */
  const abertas = [];
  const app = carregarApp({
    titulos, sugestoes, lerAgora, verOutras, ordenarPor, primeiraSugestao: 0, obraAberta: null, origemDetalhes: null, tituloCatalogo: {}, mensagemLeitura: {}, previa: {}, podeSalvar: true, chaveOrdem: "ordem",
    localStorage: { getItem: (/** @type {string} */ chave) => guardado.get(chave) ?? null, setItem: (/** @type {string} */ chave, /** @type {string} */ valor) => guardado.set(chave, valor) },
  });
  Object.assign(app, {
    fecharDetalhes() {}, atualizarResumo() {}, mostrarLeiturasAtuais() {}, limparFiltros() {}, atualizarCatalogo() {}, seletorDeCapa: { atualizarPendencias() {} }, conferidor: { continuar() {} },
    miniaturaDaObra: () => new Elemento("img"), abrirDetalhes: (/** @type {Dados} */ manga) => abertas.push(manga), ...dados,
  });
  app.mostrarCatalogo(obras, "Coleção salva", editavel);
  return {
    app, sugestoes, lerAgora, verOutras, abertas, guardado,
    noCatalogo: () => titulos.children.map((linha) => linha.dataset.id).join(" "),
    naFaixa: () => sugestoes.children.map((item) => item.dataset.id).join(" "),
    ordenar: (/** @type {string} */ nova) => { ordenarPor.value = nova; app.ordenarCatalogo(); },
  };
}

test("CA-38: cada opção de Ordenar por tem a sua ordem; sem o dado, a obra vai para o fim, e o empate segue a coleção", () => {
  const obras = [
    obra("a", { titulo: "Ágata", nota: 7, tempo: "12 h" }), obra("b", { titulo: "zebra", tempo: "" }), obra("c", { titulo: "[Banana]", nota: 0, tempo: "2,5 h" }),
    obra("d", { titulo: "20 anos", nota: 9.5, tempo: "0 h" }), obra("e", { titulo: "3 dias", nota: 10, tempo: "8-12 h" }), obra("f", { titulo: "Abacate", nota: 7, tempo: "umas horas" }),
  ];
  const { noCatalogo, ordenar } = abrirCatalogo(obras);
  const ordens = { "": "a b c d e f", recentes: "f e d c b a", titulo: "e d f a c b", nota: "e d a f c b", tempo: "c a e b d f" };
  for (const [ordem, esperada] of Object.entries(ordens)) {
    ordenar(ordem);
    assert.equal(noCatalogo(), esperada, ordem || "ordem da coleção");
  }
  ordenar("");
  assert.equal(noCatalogo(), ordens[""], "Voltar à ordem da coleção desfaz qualquer outra.");
  const opcoes = [...(/<select id="ordenar-por"[\s\S]*?<\/select>/.exec(pagina)?.[0] ?? "").matchAll(/<option value="(\w*)">([^<]+)</g)].map(([, valor, texto]) => [valor, texto]);
  assert.deepEqual(opcoes, [["", "Ordem da coleção"], ["recentes", "Adicionadas por último"], ["titulo", "Título (A–Z)"], ["nota", "Minha nota"], ["tempo", "Mais curtas primeiro"]]);
});

test("CA-38: a coleção já aparece na ordem escolhida, também depois de incluir uma obra", () => {
  const obras = [obra("a", { nota: 1 }), obra("b", { nota: 3 })];
  const { app, noCatalogo } = abrirCatalogo(obras, { ordem: "nota" });
  assert.equal(noCatalogo(), "b a");
  app.mostrarCatalogo([...obras, obra("c", { nota: 2 })], "Coleção salva", true);
  assert.equal(noCatalogo(), "b c a");
});

test("CA-38: ordenar só muda as linhas de lugar, sem refazer nenhuma nem mexer no que o filtro escondeu", () => {
  const { app, noCatalogo, ordenar } = abrirCatalogo([obra("a", { nota: 1 }), obra("b", { nota: 3 }), obra("c", { nota: 2 })]);
  const [a, b, c] = app.titulos.children;
  c.hidden = true;
  ordenar("nota");
  assert.ok([b, c, a].every((linha, indice) => linha === app.titulos.children[indice]));
  assert.deepEqual([noCatalogo(), c.hidden, b.hidden], ["b c a", true, false]);
  const trocas = app.titulos.trocas;
  ordenar("nota");
  assert.equal(app.titulos.trocas, trocas, "Já em ordem, nada é tocado.");
});

test("CA-38: em mil obras sorteadas, a ordem é a de uma conta independente", () => {
  let semente = 7;
  const sortear = (/** @type {number} */ ate) => { semente = (semente * 48271) % 2147483647; return semente % ate; };
  const obras = Array.from({ length: 1000 }, (_, i) => obra(String(i), {
    nota: sortear(4) ? sortear(21) / 2 : undefined, tempo: sortear(5) ? `${sortear(60)} h` : "",
  }));
  const { ordenar, noCatalogo } = abrirCatalogo(obras);
  const grupos = (/** @type {(manga: Dados) => number | null} */ valor, /** @type {number[]} */ emOrdem) => [...emOrdem.map((nivel) => obras.filter((manga) => valor(manga) === nivel)), obras.filter((manga) => valor(manga) === null)]
    .flat().map(({ id }) => id).join(" ");
  ordenar("nota");
  assert.equal(noCatalogo(), grupos((manga) => manga.nota ?? null, Array.from({ length: 21 }, (_, i) => 10 - i / 2)));
  ordenar("tempo");
  assert.equal(noCatalogo(), grupos((manga) => Number.parseInt(manga.tempo, 10) || null, Array.from({ length: 59 }, (_, i) => i + 1)));
});

test("a ordem escolhida é lembrada neste navegador, fora da coleção", async (t) => {
  await t.test("guarda e recupera", () => {
    const { app, guardado, ordenar } = abrirCatalogo([obra("a")]);
    ordenar("nota");
    app.guardarOrdem();
    assert.deepEqual([...guardado], [["ordem", "nota"]]);
    const outra = abrirCatalogo([obra("a")], { guardado });
    outra.app.recuperarOrdem();
    assert.equal(outra.app.ordenarPor.value, "nota");
  });
  await t.test("um valor desconhecido é ignorado", () => {
    for (const valor of ["autor", "null", "<b>"]) {
      const { app } = abrirCatalogo([], { guardado: new Map([["ordem", valor]]) });
      app.recuperarOrdem();
      assert.equal(app.ordenarPor.value, "");
    }
  });
  await t.test("armazenamento cheio ou bloqueado não impede de ordenar nem de abrir o app", () => {
    const { app } = abrirCatalogo([obra("a")], { ordem: "titulo" });
    app.localStorage = { getItem() { throw new Error("bloqueado"); }, setItem() { throw new Error("cheio"); } };
    app.guardarOrdem();
    app.recuperarOrdem();
    assert.equal(app.ordenarPor.value, "titulo");
  });
  await t.test("onde não dá para salvar a coleção, nada é guardado", () => {
    const { app, guardado } = abrirCatalogo([obra("a")], { ordem: "titulo" });
    app.podeSalvar = false;
    app.guardarOrdem();
    assert.equal(guardado.size, 0);
  });
  await t.test("a chave é própria, e a ordem é recuperada antes de a coleção aparecer", () => {
    assert.match(codigoApp, /^const chaveOrdem = estaNoGitHubPages \? `manga-backlog:ordem:\$\{pastaPublicada\}` : "manga-backlog:ordem";$/m);
    assert.match(codigoApp, /^if \(podeSalvar\) \{\n  recuperarOrdem\(\);\n  carregarColecaoSalva\(\);\n\}$/m);
    assert.match(codigoApp, /^ordenarPor\.addEventListener\("change", \(\) => \{\n  ordenarCatalogo\(\);\n  guardarOrdem\(\);\n\}\);$/m);
    assert.match(pagina, /<select id="ordenar-por" autocomplete="off">/, "O navegador não pode repor outro valor ao recarregar.");
  });
});

test("CA-39: a faixa traz o Quero ler, com a prioridade primeiro e, em cada grupo, as mais curtas", () => {
  const obras = [
    obra("lendo", { situacao: "Lendo" }), obra("p-longa", { tempo: "40 h" }), obra("p-sem", { tempo: "" }), obra("lida", { situacao: "Já li" }), obra("p-curta", { tempo: "2-3 h" }),
    obra("A-longa", { situacao: "Prioridade", tempo: "100 h" }), obra("fora", { situacao: "Sem classificação" }), obra("A-zero", { situacao: "Prioridade", tempo: "0 h" }),
    obra("A-escolhida", { situacao: "Já li", situacaoPessoal: "Prioridade", tempo: "3 h" }), obra("p-curta-2", { tempo: "3 h" }), obra("saiu", { situacaoPessoal: "Lendo", tempo: "1 h" }),
  ];
  const original = JSON.stringify(obras);
  const { app, naFaixa, lerAgora, verOutras } = abrirCatalogo(obras);
  assert.equal(app.filaDeLeitura(obras).map((/** @type {Dados} */ manga) => manga.id).join(" "), "A-escolhida A-longa A-zero p-curta p-curta-2 p-longa p-sem");
  assert.deepEqual([naFaixa(), lerAgora.hidden, verOutras.hidden, JSON.stringify(obras)], ["A-escolhida A-longa A-zero p-curta", false, false, original]);
});

test("CA-39: Ver outras percorre a fila inteira e recomeça", async (t) => {
  /** @type {[number, string[]][]} quantas obras há na fila e o que aparece a cada toque */
  const casos = [
    [0, [""]], [1, ["1"]], [4, ["1 2 3 4"]], [5, ["1 2 3 4", "5 1 2 3", "4 5 1 2"]], [6, ["1 2 3 4", "5 6 1 2", "3 4 5 6", "1 2 3 4"]], [8, ["1 2 3 4", "5 6 7 8", "1 2 3 4"]],
  ];
  for (const [quantas, vezes] of casos) {
    await t.test(`${quantas} obras`, () => {
      const { app, naFaixa, lerAgora, verOutras, sugestoes } = abrirCatalogo(Array.from({ length: quantas }, (_, i) => obra(String(i + 1))));
      assert.deepEqual([lerAgora.hidden, verOutras.hidden], [!quantas, quantas <= 4], "Sem Quero ler, a faixa some; se todas cabem, não há outras.");
      for (const [vez, esperadas] of vezes.entries()) {
        if (vez) {
          sugestoes.scrollLeft = 90;
          app.mostrarOutrasSugestoes();
          assert.equal(sugestoes.scrollLeft, 0, "No celular, as novas começam pela primeira.");
        }
        assert.equal(naFaixa(), esperadas);
      }
    });
  }
  await t.test("se a fila encolhe até caber, volta à ordem da regra", () => {
    const { app, naFaixa } = abrirCatalogo(["1", "2", "3", "4", "5", "6"].map((id) => obra(id)));
    app.mostrarOutrasSugestoes();
    app.mostrarOutrasSugestoes();
    assert.equal(naFaixa(), "3 4 5 6");
    app.catalogo = app.catalogo.slice(0, 4);
    app.mostrarSugestoes();
    assert.equal(naFaixa(), "1 2 3 4");
    app.catalogo = [];
    app.mostrarSugestoes();
    assert.deepEqual([naFaixa(), app.lerAgora.hidden], ["", true]);
  });
});

test("CA-39: um total ou uma capa que chega depois aparece na faixa", () => {
  const { app, sugestoes } = abrirCatalogo([obra("a", { volumes: "" }), obra("b")], { dados: { capasIndisponiveis: new Map(), atualizarFundo() {} } });
  const textos = () => sugestoes.children.map((item) => item.textContent.split("|").at(-1));
  assert.deepEqual(textos(), ["8 h · 65 capítulos", "8 h · 8 volumes"]);
  const contagens = { pagina: "Ensaio", completa: true, japoneses: 9, americanos: 9, livros: null, ultimoCapitulo: 65, kitsuVolumes: 9, kitsuCapitulos: 65 };
  Object.assign(app, { leiturasAtuais: new Elemento(), titulos: new Elemento() });
  app.atualizarContagensVisiveis([{ id: "a", conferencia: app.conferirObra(app.catalogo[0], contagens, "2026-12-01T00:00:00.000Z") }]);
  assert.deepEqual(textos(), ["8 h · 9 volumes", "8 h · 8 volumes"]);
  const antes = sugestoes.children[1];
  app.origemDetalhes = antes.firstElementChild;
  app.atualizarCapaVisivel("b", { imagem: "https://covers.openlibrary.org/b/id/1-M.jpg?default=false", rotulo: "Vol. 1", fonte: "https://openlibrary.org/books/OL1M" });
  assert.notEqual(sugestoes.children[1], antes, "Com outra capa, a sugestão é refeita.");
  assert.equal(app.origemDetalhes, sugestoes.children[1].firstElementChild, "Ao fechar os detalhes abertos por ela, o foco ainda tem para onde voltar.");
});

test("CA-39: o botão Ver outras está ligado", () => {
  assert.match(codigoApp, /^verOutras\.addEventListener\("click", mostrarOutrasSugestoes\);$/m);
  assert.match(pagina, /<button id="ver-outras" type="button" aria-controls="sugestoes">Ver outras<\/button>/);
});

test("CA-39: a prévia de uma planilha não mostra a faixa", () => {
  assert.equal(abrirCatalogo([obra("a")], { editavel: false }).lerAgora.hidden, true);
});

test("CA-39: cada sugestão diz o grupo, o tempo e o tamanho ou até onde a pessoa já leu", () => {
  const { app } = abrirCatalogo([]);
  /** @type {[Dados, string[]][]} */
  const casos = [
    [{ situacao: "Prioridade" }, ["Prioridade", "8 h · 8 volumes"]], [{ volumes: "1" }, ["Próximos", "8 h · 1 volume"]], [{ volumes: "42+" }, ["Próximos", "8 h · 65 capítulos"]],
    [{ volumes: "", capitulos: "~65" }, ["Próximos", "8 h"]], [{ tempo: "" }, ["Próximos", "8 volumes"]], [{ tempo: "0 h" }, ["Próximos", "8 volumes"]], [{ tempo: "umas horas" }, ["Próximos", "8 volumes"]],
    [{ tempo: null, volumes: null, capitulos: null }, ["Próximos"]], [{ tempo: " 18-22 h " }, ["Próximos", "18-22 h · 8 volumes"]],
    [{ progresso: { unidade: "capitulo", valor: "12.5" } }, ["Próximos", "8 h · Cap. 12,5 de 65"]], [{ totaisParaCalculo: { volume: { total: 9, tempoMesmoEscopo: false } } }, ["Próximos", "8 h · 9 volumes"]],
  ];
  for (const [dados, esperado] of casos) assert.deepEqual([...app.descreverSugestao(obra("a", dados))], esperado, JSON.stringify(dados));
});

test("CA-39: tocar numa sugestão abre a obra como está agora no catálogo", () => {
  const { app, sugestoes, abertas } = abrirCatalogo([obra("a", { titulo: "<b>Ensaio</b>" })]);
  const [botao] = sugestoes.children[0].children;
  assert.deepEqual([botao.tag, botao.type, botao.className, botao.children[1].textContent], ["button", "button", "sugestao", "<b>Ensaio</b>|Próximos|8 h · 8 volumes"]);
  const editada = { ...app.catalogo[0], nota: 8 };
  app.catalogo = [editada];
  app.mostrarSugestoes();
  assert.equal(sugestoes.children[0].children[0], botao, "A nota não aparece na faixa, então ela não é refeita.");
  botao.acoes.click();
  assert.equal(abertas[0], editada);
});

test("CA-35: a nota aparece no catálogo, até a zero, e não se repete no cartão de leitura", () => {
  const { app } = abrirCatalogo([]);
  const linhas = (/** @type {Dados} */ manga, /** @type {boolean} */ noCatalogo) => app.resumoProgresso(manga, noCatalogo).children.map((/** @type {Elemento} */ item) => [item.textContent, item.className]);
  assert.deepEqual(linhas(obra("a", { nota: 8.5 }), true), [["Nota 8,5", "nota-obra"], ["8 h estimadas", ""]]);
  assert.deepEqual(linhas(obra("a", { nota: 0, situacao: "Já li" }), true), [["Nota 0", "nota-obra"]]);
  assert.deepEqual(linhas(obra("a", { nota: null }), true), [["8 h estimadas", ""]]);
  assert.deepEqual(linhas(obra("a", { nota: 8.5, situacao: "Lendo", progresso: { unidade: "volume", valor: "2" } }), false), [["Vol. 2 de 8", ""]]);
});

test("CA-35 e CA-36: os detalhes mostram a nota no alto e as anotações como texto, antes dos dados da obra", () => {
  const { app } = abrirCatalogo([]);
  const detalhesObra = new Elemento();
  const mostrar = (/** @type {Dados} */ manga) => {
    Object.assign(app, { detalhesObra, obraAberta: manga, catalogoEditavel: true, abertosPelaLeitura: false, mostrarRestante() {}, criarPassos: () => [], criarDadosDaObra: () => Object.assign(new Elemento(), { className: "dados-obra" }) });
    app.renderizarDetalhes();
    const [cabecalho, ...resto] = detalhesObra.children;
    return { leitor: cabecalho.children[1].children[1].children.map((/** @type {Elemento} */ item) => item.className || item.tag), cabecalho: cabecalho.textContent, resto: resto.map((item) => item.className), anotacoes: resto.find((item) => item.className === "anotacoes") };
  };
  const texto = "  Primeira\n\n<img src=x onerror=alert(1)>";
  const completa = mostrar(obra("a", { nota: 0, anotacoes: texto }));
  assert.deepEqual(completa.leitor, ["h2", "situacao", "nota-obra", "restante-leitura"]);
  assert.match(completa.cabecalho, /\|Minha nota: 0\|/);
  assert.deepEqual(completa.resto.slice(0, 5), ["acoes-dialogo passos-detalhes", "estado-detalhes", "falta-ler", "anotacoes", "dados-obra"], "Depois dos botões, para não tirar o \"+1\" do lugar.");
  assert.deepEqual(completa.anotacoes.children.map((/** @type {Elemento} */ item) => [item.tag, item.texto]), [["h3", "Minhas anotações"], ["p", texto]]);
  const vazia = mostrar(obra("a", { nota: null, anotacoes: "" }));
  assert.deepEqual([vazia.leitor.includes("nota-obra"), vazia.resto.includes("anotacoes")], [false, false]);
  assert.match(estilo, /^\.anotacoes p \{ white-space: pre-wrap; \}$/m, "Sem isto, as linhas virariam uma só.");
  assert.doesNotMatch(codigoApp, /innerHTML|insertAdjacentHTML|outerHTML/);
});

test("o texto que veio da planilha não se confunde com a nota, e quem substitui ou remove sabe o que perde", () => {
  const { app } = abrirCatalogo([]);
  Object.assign(app, { catalogoEditavel: false });
  const dados = app.criarDadosDaObra(obra("a", { inicio: "faz tempo", conclusao: "18/10/26 (2 chapters)" })).textContent;
  assert.match(dados, /Início na planilha\|faz tempo\|Conclusão na planilha\|18\/10\/26 \(2 chapters\)/);
  assert.doesNotMatch(codigoApp, /Nota de (início|conclusão)/);
  assert.match(pagina, /<p id="aviso-substituicao" hidden>[^<]*progresso, suas notas e anotações, será substituída/);
  Object.assign(app, { podeGerenciarColecao: () => true, avisoRemover: {}, erroRemover: {}, dialogoRemover: { showModal() {} } });
  app.pedirRemocao(obra("a"));
  assert.equal(app.avisoRemover.textContent, "Remover “Ensaio a” da coleção? O progresso, a nota e as anotações desta obra também serão removidos.");
});

test("DEF-22: quem restaura um backup por cima de uma coleção sabe que as notas e as anotações dela saem", async () => {
  /** @param {string | null} salva coleção que já está no navegador @returns {Promise<string>} aviso depois de escolher o arquivo */
  const escolher = async (salva) => {
    /** @type {Map<string, any>} */
    const elementos = new Map();
    const no = (/** @type {string} */ seletor) => elementos.get(seletor) ?? elementos.set(seletor, new Elemento()).get(seletor);
    const app = carregarApp({ document: { querySelector: no }, localStorage: { getItem: () => salva }, chaveColecao: "colecao", podeSalvar: true, formatoBackup: "manga-backlog:backup" });
    app.configurarBackup();
    const texto = JSON.stringify({ formato: "manga-backlog:backup", versao: 1, colecao: { versao: 2, arquivo: "", mangas: [obra("a")] } });
    Object.assign(no("#arquivo-backup"), { files: [{ name: "antigo.json", text: async () => texto }] });
    no("#dialog-backup").open = true;
    await no("#arquivo-backup").acoes.change();
    return no("#estado-backup").textContent;
  };
  assert.equal(await escolher("{}"), "antigo.json · 1 mangá. Ao confirmar, a coleção salva será substituída, incluindo situações de leitura, progresso, notas e anotações. Baixe um backup antes se quiser mantê-la.");
  assert.equal(await escolher(null), "antigo.json · 1 mangá. Confirme para salvar esta coleção neste navegador.", "Sem coleção salva, nada se perde.");
});

test("a faixa fica entre as leituras e o catálogo, e a ordem, na linha da contagem", () => {
  const lugares = ['id="continuar-lendo"', 'id="ler-agora"', 'id="titulo-previa"', 'id="filtros-extras"', 'id="resultado-catalogo"', 'id="ordenar-por"', 'id="titulos"'].map((trecho) => pagina.indexOf(trecho));
  assert.ok(lugares.every((lugar, indice) => lugar > (lugares[indice - 1] ?? 0)), String(lugares));
  assert.match(pagina, /<section id="ler-agora" aria-labelledby="titulo-ler-agora" hidden>/);
  assert.match(pagina, /<label for="ordenar-por"><span>Ordenar por<\/span>/);
  const celular = /^@media \(max-width: 34rem\) \{\n([\s\S]*?)^\}/m.exec(estilo)?.[1] ?? "";
  assert.doesNotMatch(celular, /\.linha-resultado[^{]*\{[^}]*display: none/, "No celular, o nome da lista some da vista, mas não do leitor de tela.");
  assert.ok(celular.indexOf("#ordenar-por { width: 13rem; }") > celular.indexOf("#filtro-leitura) { width: 100%; }"), "Com o mesmo peso, a última regra vence.");
});
