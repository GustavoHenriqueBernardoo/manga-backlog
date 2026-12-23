// @ts-check
"use strict";

// Testes do menu Manutenção, das abas, dos filtros, do rodapé das janelas, das cores e das capas do fundo, com obras fictícias.
// Execute na pasta do projeto: node --test

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createContext, runInContext } = require("node:vm");

const [codigoApp, codigoCapas, pagina, estilo] = ["app.js", "capas.js", "index.html", "estilo.css"]
  .map((nome) => readFileSync(join(__dirname, "..", nome), "utf8").replaceAll("\r\n", "\n"));

// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const constantes = ["situacoesLeitura", "rotulosDeLeitura", "gruposDeLeitura"].map((nome) => {
  const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
  assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
  return trecho[0];
});
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];
/** @type {Record<string, any>} */
const app = createContext({ URL, performance });
for (const codigo of [codigoCapas, [...constantes, ...funcoes].join("\n")]) runInContext(codigo, app);

const situacoes = ["Já li", "Prioridade", "Próximos", "Sem classificação", "Lendo"];
const abas = [...pagina.matchAll(/<button type="button" data-leitura="([^"]*)" aria-pressed="(true|false)">([^<]+)</g)]
  .map(([, filtro, ligada, rotulo]) => ({ filtro, ligada: ligada === "true", rotulo }));

const semComentarios = estilo.replace(/\/\*[\s\S]*?\*\//g, "");
const blocosDeTela = /^@media \(([^)]+)\) \{\n([\s\S]*?)^\}/gm;

/**
 * Valor que o estilo.css dá a uma propriedade; a última declaração vence, como no navegador.
 * @param {string} seletor igual ao escrito no arquivo
 * @param {string} propriedade
 * @param {string} [tela] condição do @media; vazia para as regras gerais
 * @returns {string | undefined}
 */
function valorNoEstilo(seletor, propriedade, tela = "") {
  const regras = tela
    ? [...semComentarios.matchAll(blocosDeTela)].filter(([, condicao]) => condicao === tela).map(([, , corpo]) => corpo).join("\n")
    : semComentarios.replace(blocosDeTela, "");
  return [...regras.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, nome]) => nome.trim() === seletor)
    .flatMap(([, , corpo]) => corpo.split(";").map((linha) => linha.split(/:(.*)/s).map((parte) => parte.trim())))
    .filter(([nome]) => nome === propriedade).at(-1)?.[1];
}

/** @param {string} id @returns {string} HTML do rodapé, onde ficam os botões da janela */
function rodapeDoFormulario(id) {
  const formulario = new RegExp(`<form id="${id}"[\\s\\S]*?</form>`).exec(pagina)?.[0] ?? "";
  return /<div class="acoes-dialogo">[\s\S]*?<\/div>/.exec(formulario)?.[0] ?? "";
}

/** Controle fictício, com o mínimo que o catálogo usa. @param {Record<string, any>} [dados] @returns {Record<string, any>} */
function criarControle(dados = {}) {
  /** @type {Map<string, string>} */
  const atributos = new Map(Object.entries(dados.atributos ?? {}));
  /** @type {(() => void)[]} */
  const acoes = [];
  return {
    value: "", textContent: "", dataset: {}, children: [], validity: { valid: true }, valueAsNumber: NaN, ...dados,
    getAttribute: (/** @type {string} */ nome) => atributos.get(nome) ?? null,
    setAttribute: (/** @type {string} */ nome, /** @type {string} */ valor) => atributos.set(nome, valor),
    removeAttribute: (/** @type {string} */ nome) => atributos.delete(nome),
    addEventListener: (/** @type {string} */ _tipo, /** @type {() => void} */ acao) => acoes.push(acao),
    clicar: () => acoes.forEach((acao) => acao()),
  };
}

test("o menu Manutenção reúne os cinco botões, e nenhum fica fora dele", () => {
  const menu = /<div id="menu-manutencao"[^>]* popover>([\s\S]*?)<\/div>/.exec(pagina)?.[1] ?? "";
  const itens = ["revisar-capas", "preencher-capas", "conferir-contagens", "importar-planilha", "abrir-backup"];
  assert.deepEqual([...menu.matchAll(/<button id="([^"]+)"/g)].map(([, id]) => id), itens);
  for (const id of itens) assert.equal(pagina.split(`id="${id}"`).length, 2, id);
  assert.match(pagina, /<button id="abrir-manutencao" type="button" popovertarget="menu-manutencao"/);
  assert.ok(menu.includes('id="progresso-capas"'), "O andamento da busca de capas aparece onde ela começa.");
  assert.equal(valorNoEstilo(".menu", "display"), undefined, "Um display fixo deixaria o menu sempre aberto.");
});

test("o botão do menu soma as pendências à vista", () => {
  /** @param {[number, boolean][]} pendencias quantidade de cada item e se ele está escondido */
  const somar = (...pendencias) => {
    const itens = pendencias.map(([quantidade, hidden]) => ({ dataset: { pendencias: String(quantidade) }, hidden }));
    app.abrirManutencao = {};
    app.menuManutencao = { querySelectorAll: (/** @type {string} */ seletor) => {
      assert.equal(seletor, "[data-pendencias]:not([hidden])");
      return itens.filter((item) => !item.hidden);
    } };
    app.atualizarManutencao();
    return [app.abrirManutencao.textContent, app.abrirManutencao.ariaDescription];
  };
  assert.deepEqual(somar(), ["Manutenção", null]);
  assert.deepEqual(somar([0, false], [0, false]), ["Manutenção", null]);
  assert.deepEqual(somar([1, false], [0, false]), ["Manutenção (1)", "1 pendência"]);
  assert.deepEqual(somar([2, false], [3, false]), ["Manutenção (5)", "5 pendências"]);
  assert.deepEqual(somar([2, false], [3, true]), ["Manutenção (2)", "2 pendências"]);
});

test("sem internet, uma capa que não carrega não vira pendência", () => {
  /** @param {boolean} onLine @returns {number} capas marcadas para revisão */
  const falhar = (onLine) => {
    /** @type {Record<string, Function>} */
    const ouvintes = {};
    const imagem = { addEventListener: (/** @type {string} */ tipo, /** @type {Function} */ acao) => { ouvintes[tipo] = acao; } };
    Object.assign(app, {
      navigator: { onLine }, capasIndisponiveis: new Map(), seletorDeCapa: { atualizarPendencias() {} },
      enderecoDaCapa: () => "capa.jpg", criarMiniatura: () => ({ querySelector: () => imagem }),
    });
    app.miniaturaDaObra({ id: "a", titulo: "Ensaio" });
    ouvintes.error();
    return app.capasIndisponiveis.size;
  };
  const originais = { enderecoDaCapa: app.enderecoDaCapa, criarMiniatura: app.criarMiniatura };
  assert.deepEqual([falhar(false), falhar(true)], [0, 1]);
  Object.assign(app, originais);
});

test("escolher um item fecha o menu e leva o foco ao botão antes da ação, menos no preenchimento de capas", () => {
  // Na fase de captura (`true`), o foco chega ao botão do menu antes de a janela abrir, e é para ele que ela o devolve.
  const acao = /^menuManutencao\.addEventListener\("click"[\s\S]*?^\}, true\);$/m.exec(codigoApp);
  assert.ok(acao);
  /** @param {string} id botão que contém o ponto clicado; vazio para a borda do menu */
  const fecha = (id) => {
    /** @type {string[]} */
    const passos = [];
    /** @type {Function} */
    let aoClicar = () => {};
    app.abrirManutencao = { focus: () => { passos.push("foco"); } };
    app.menuManutencao = { hidePopover: () => { passos.push("fechou"); }, addEventListener: (/** @type {string} */ _tipo, /** @type {Function} */ ouvinte) => { aoClicar = ouvinte; } };
    runInContext(acao[0], app);
    aoClicar({ target: { closest: (/** @type {string} */ seletor) => (id && !(seletor === "button:not(#preencher-capas)" && id === "preencher-capas") ? {} : null) } });
    return passos.join();
  };
  assert.deepEqual(["revisar-capas", "abrir-backup", "preencher-capas", ""].map(fecha), ["fechou,foco", "fechou,foco", "", ""]);
});

test("com uma coleção salva, importar fica só no menu, que abre a escolha do arquivo", () => {
  let escolhas = 0;
  const painelImportacao = { open: true, hidden: false };
  Object.assign(app, { painelImportacao, colecaoSalva: { versao: 2, arquivo: "", mangas: [] }, mostrarCatalogo() {}, mensagem: {}, arquivo: { click: () => { escolhas += 1; } } });
  app.mostrarColecaoSalva();
  assert.deepEqual(painelImportacao, { open: false, hidden: true });
  const acao = /^document\.querySelector\("#importar-planilha"\)\.addEventListener\("click".*$/m.exec(codigoApp);
  assert.ok(acao);
  const botao = criarControle();
  app.document = { querySelector: () => botao };
  runInContext(acao[0], app);
  botao.clicar();
  assert.equal(escolhas, 1);
});

test("obra nova entra em Quero ler: próximos, e a lista continua com todas as situações", () => {
  const trecho = /^for \(const situacao of situacoesLeitura\) \{[\s\S]*?^\}$/m.exec(codigoApp);
  assert.ok(trecho);
  /** @type {any[]} */
  const opcoes = [];
  Object.assign(app, {
    Option: class { constructor(/** @type {any[]} */ ...dados) { this.dados = dados; } }, filtroLeitura: { add() {} },
    formularioAdicionar: { elements: { situacao: { add: (/** @type {any} */ opcao) => opcoes.push(opcao.dados) } } },
  });
  runInContext(trecho[0], app);
  assert.deepEqual(opcoes.map(([, valor]) => valor), situacoes);
  assert.deepEqual(opcoes.filter(([, , padrao, marcada]) => padrao && marcada), [["Quero ler: próximos", "Próximos", true, true]]);
});

test("Remover mangá fica sozinho no fim dos detalhes, em vermelho", () => {
  const criarElemento = () => {
    /** @type {any} */
    const elemento = { filhos: [], dataset: {}, className: "", setAttribute() {}, addEventListener() {} };
    elemento.append = (/** @type {any[]} */ ...itens) => { elemento.filhos.push(...itens); };
    elemento.replaceChildren = (/** @type {any[]} */ ...itens) => { elemento.filhos = itens; };
    return elemento;
  };
  const detalhesObra = criarElemento();
  Object.assign(app, {
    document: { createElement: criarElemento }, detalhesObra, catalogoEditavel: true, abertosPelaLeitura: false, obraAberta: { titulo: "Ensaio", situacao: "Já li" },
    mostrarRestante() {}, ...Object.fromEntries(["miniaturaDaObra", "seloLeitura", "criarDadosDaObra"].map((nome) => [nome, criarElemento])),
  });
  app.renderizarDetalhes();
  const [acoes, remocao] = detalhesObra.filhos.slice(-2);
  const textos = (/** @type {any} */ lugar) => lugar.filhos.map((/** @type {any} */ item) => item.textContent);
  assert.deepEqual([textos(acoes), textos(remocao), remocao.className], [["Escolher capa"], ["Remover mangá"], "remocao"]);
  assert.match(valorNoEstilo(".remocao", "border-top") ?? "", /solid/);
  assert.equal(valorNoEstilo('.remocao button, #form-remover [type="submit"]', "color"), "var(--perigo)", "A confirmação também fica em vermelho.");
});

test("CA-25 e CA-32: nos detalhes, Editar vem depois dos passos, e o que muda de altura, depois dos botões", () => {
  /** @param {string} [_tag] @returns {any} */
  const criarElemento = (_tag) => {
    /** @type {any} */
    const elemento = { filhos: [], dataset: {}, className: "", textContent: "", atributos: {}, addEventListener() {}, setAttribute: (/** @type {string} */ nome, /** @type {string} */ valor) => { elemento.atributos[nome] = valor; } };
    elemento.append = (/** @type {any[]} */ ...itens) => { elemento.filhos.push(...itens); };
    elemento.replaceChildren = (/** @type {any[]} */ ...itens) => { elemento.filhos = itens; };
    elemento.getAttribute = (/** @type {string} */ nome) => elemento.atributos[nome];
    elemento.querySelector = (/** @type {string} */ seletor) => {
      const achar = (/** @type {any} */ item) => item.filhos?.flatMap((/** @type {any} */ filho) => (`.${filho.className}` === seletor ? filho : achar(filho) ?? []))[0];
      return achar(elemento);
    };
    return elemento;
  };
  const detalhesObra = criarElemento();
  const contexto = createContext({ URL, performance: { now: () => 0 } });
  const doApp = [...constantes, ...["publicacoes", "unidadesProgresso"].map((nome) => new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp)?.[0])];
  for (const codigo of [codigoCapas, readFileSync(join(__dirname, "..", "contagens.js"), "utf8"), [...doApp, ...funcoes].join("\n")]) runInContext(codigo, contexto);
  Object.assign(contexto, {
    document: { createElement: criarElemento }, detalhesObra, catalogoEditavel: true, abertosPelaLeitura: false, miniaturaDaObra: criarElemento, criarDadosDaObra: () => ({ className: "dados-obra" }),
    obraAberta: { titulo: "Ensaio", situacao: "Lendo", publicacao: "Complete", capitulos: "10", tempo: "100 h", progresso: { unidade: "capitulo", valor: "3" } },
  });
  contexto.renderizarDetalhes();
  assert.deepEqual(detalhesObra.filhos.slice(0, 5).map((/** @type {any} */ item) => item.className || "cabeçalho"), ["cabeçalho", "acoes-dialogo passos-detalhes", "estado-detalhes", "falta-ler", "dados-obra"]);
  const textos = (/** @type {any} */ lugar) => lugar.filhos.map((/** @type {any} */ item) => item.textContent);
  assert.deepEqual(textos(detalhesObra.filhos[1]), ["+1 capítulo", "Terminei", "Editar"]);
  assert.equal(detalhesObra.filhos[1].filhos[2].atributos["aria-label"], "Editar Ensaio");
  assert.deepEqual(textos(detalhesObra.querySelector(".restante-leitura")), ["Cap. 3 de 10", "30% lido", ""], "Antes dos botões, só linhas de altura fixa.");
  const [falta, tempo] = detalhesObra.querySelector(".falta-ler").filhos;
  assert.deepEqual([falta.textContent, tempo.textContent, tempo.className], ["Faltam 7 capítulos.", "70 h restantes (estimativa)", "tempo-restante"]);
  assert.match(tempo.filhos.at(-1).textContent, /^São 100 h para 10 capítulos; .* Se algo estiver errado, corrija em Editar\.$/);
  contexto.obraAberta.situacaoPessoal = "Já li";
  contexto.renderizarDetalhes();
  assert.deepEqual([textos(detalhesObra.filhos[1]), detalhesObra.querySelector(".falta-ler").filhos], [["Editar"], []], "Em Lido, resta Editar, e nada falta ler.");
});

test("cada aba mostra só as situações do seu grupo", () => {
  const esperado = { Todos: situacoes, Lendo: ["Lendo"], "Quero ler": ["Prioridade", "Próximos"], Lido: ["Já li"] };
  const obtido = Object.fromEntries(abas.map(({ filtro, rotulo }) =>
    [rotulo, situacoes.filter((situacao) => app.atendeAoFiltroDeLeitura(filtro, situacao))]));
  assert.deepEqual(obtido, esperado);
  assert.deepEqual(abas.filter((aba) => aba.ligada).map((aba) => aba.rotulo), ["Todos"]);
});

test("a lista de situações continua filtrando uma situação por vez", () => {
  for (const situacao of situacoes) {
    assert.deepEqual(situacoes.filter((outra) => app.atendeAoFiltroDeLeitura(situacao, outra)), [situacao]);
  }
  assert.match(pagina, /<option value="quero-ler">/, "A aba Quero ler precisa da opção equivalente na lista.");
});

test("a situação aparece com o nome da aba, sem mudar o que é gravado", () => {
  assert.deepEqual(situacoes.map((situacao) => app.rotuloDaSituacao(situacao)),
    ["Lido", "Quero ler: prioridade", "Quero ler: próximos", "Sem classificação", "Lendo"]);
  for (const { filtro, rotulo } of abas.filter((aba) => aba.filtro)) {
    for (const situacao of situacoes.filter((nome) => app.atendeAoFiltroDeLeitura(filtro, nome))) {
      assert.ok(app.rotuloDaSituacao(situacao).startsWith(rotulo), `${situacao} deveria começar com ${rotulo}.`);
    }
  }
  assert.match(codigoApp, /^const situacoesLeitura = \["Já li", "Prioridade", "Próximos", "Sem classificação", "Lendo"\];$/m);
  assert.equal(codigoApp.match(/new Option\(rotuloDaSituacao\(situacao\), situacao[,)]/g)?.length, 3, "As três listas gravam o nome original.");
  assert.doesNotMatch(codigoApp, /new Option\(situacao,/);
});

test("o botão Filtros conta só os filtros em uso", () => {
  assert.equal(app.rotuloDosFiltros([false, false, false]), "Filtros");
  assert.equal(app.rotuloDosFiltros([true, false, true]), "Filtros (2)");
});

test("o botão Filtros recebe os filtros recolhidos em uso, sem contar a busca nem a aba", () => {
  const [buscaTitulo, filtroLeitura, filtroPublicacao, filtroTempo, abrirFiltros, titulos, resultadoCatalogo] = Array.from({ length: 7 }, () => criarControle());
  const abasLeitura = { children: abas.map(({ filtro }) => criarControle({ dataset: { leitura: filtro } })) };
  Object.assign(app, { buscaTitulo, filtroLeitura, filtroPublicacao, filtroTempo, abrirFiltros, titulos, resultadoCatalogo, abasLeitura, avisoDeCadastro: false, colecaoEmPrevia: null });
  const rotulo = () => { app.atualizarCatalogo(); return abrirFiltros.textContent; };
  buscaTitulo.value = "ensaio";
  for (const { filtro } of abas) {
    filtroLeitura.value = filtro;
    assert.equal(rotulo(), "Filtros", `A aba ${filtro || "Todos"} já está à vista.`);
  }
  filtroLeitura.value = "Prioridade";
  assert.equal(rotulo(), "Filtros (1)");
  filtroPublicacao.value = "ongoing";
  assert.equal(rotulo(), "Filtros (2)");
  Object.assign(filtroTempo, { value: "10", valueAsNumber: 10 });
  assert.equal(rotulo(), "Filtros (3)");
  Object.assign(filtroTempo, { value: "", valueAsNumber: NaN, validity: { valid: false } });
  assert.equal(rotulo(), "Filtros (3)", "Um tempo inválido também esconde obras.");
});

test("no celular, o botão Filtros abre e recolhe; no computador, os filtros ficam sempre à vista", () => {
  const botao = /<button id="abrir-filtros"[^>]*aria-expanded="false"[^>]*aria-controls="filtros-extras"[^>]*>Filtros<\/button>\s*<div id="filtros-extras" class="filtros-extras">([\s\S]*?)<\/div>/.exec(pagina);
  assert.ok(botao, "O botão começa recolhido e vem logo antes dos filtros, como o estilo exige.");
  for (const id of ["filtro-leitura", "filtro-publicacao", "filtro-tempo", "limpar-filtros"]) assert.ok(botao[1].includes(`id="${id}"`), id);
  const acao = /^abrirFiltros\.addEventListener\("click"[\s\S]*?^\}\);$/m.exec(codigoApp);
  assert.ok(acao, "A ação do botão não foi encontrada em app.js.");
  app.abrirFiltros = criarControle({ atributos: { "aria-expanded": "false" } });
  runInContext(acao[0], app);
  for (const esperado of ["true", "false", "true"]) {
    app.abrirFiltros.clicar();
    assert.equal(app.abrirFiltros.getAttribute("aria-expanded"), esperado);
  }
  const celular = "max-width: 34rem";
  assert.equal(valorNoEstilo("#abrir-filtros", "display"), "none");
  assert.equal(valorNoEstilo(".filtros-extras", "display"), "contents");
  assert.equal(valorNoEstilo("#abrir-filtros", "display", celular), "block");
  assert.equal(valorNoEstilo(".filtros-extras", "display", celular), "none");
  assert.equal(valorNoEstilo('#abrir-filtros[aria-expanded="true"] + .filtros-extras', "display", celular), "grid");
});

test("o motivo de uma falha fica no mesmo rodapé dos botões", () => {
  const janelas = {
    "form-adicionar": ['id="aviso-dados-manga"', 'id="erro-adicionar"', "Salvar mangá"],
    "form-contagens": ['id="erro-contagens"', 'id="desligar-contagens"', 'id="iniciar-contagens"'],
  };
  for (const [id, trechos] of Object.entries(janelas)) {
    for (const trecho of trechos) assert.ok(rodapeDoFormulario(id).includes(trecho), `${id}: ${trecho}`);
  }
});

test("o rodapé das janelas fica preso, sem cobrir o campo em foco", () => {
  const rodape = ".form-colecao .acoes-dialogo";
  assert.equal(valorNoEstilo(rodape, "position"), "sticky");
  assert.equal(valorNoEstilo(rodape, "bottom"), "0");
  assert.equal(valorNoEstilo(rodape, "background"), "var(--folha)", "Sem fundo, o formulário apareceria por trás dos botões.");
  assert.equal(valorNoEstilo(rodape, "position", "max-height: 30rem"), "static", "Em tela baixa, ele tomaria metade do formulário.");
  // O rodapé mais alto medido tem 285 px, ou 17,8rem: "Conferir volumes e capítulos" com erro, em 320 px de largura.
  const reserva = valorNoEstilo("dialog:has(> .form-colecao)", "scroll-padding-bottom") ?? "";
  assert.match(reserva, /^[\d.]+rem$/);
  assert.ok(Number.parseFloat(reserva) >= 18, reserva);
});

test("em Editar, a data tem largura para mostrar o ano, e com pouca altura o motivo de um erro não fica longe do campo", () => {
  assert.match(pagina, /<div class="par-campos par-datas">\s*<label>Data de início <input name="inicio" type="date"[^>]*><\/label>\s*<label>Data de conclusão <input name="conclusao" type="date"/);
  assert.match(valorNoEstilo(".par-campos", "grid-template-columns") ?? "", /^repeat\(auto-fill, minmax\(min\(100%, max\(var\(--largura\), 34%\)\), 1fr\)\)$/, "No máximo duas colunas, e uma só quando não couberem.");
  assert.ok(Number.parseFloat(valorNoEstilo(".par-datas", "--largura") ?? "") >= 10);
  assert.equal(valorNoEstilo("#erro-editar:not(:empty)", "position", "max-height: 30rem"), "fixed");
});

test("na Lista, o progresso tem coluna própria mesmo sem o selo da situação", () => {
  const linha = ".titulos-catalogo:not(.modo-capas)";
  assert.equal(valorNoEstilo(".entrada-catalogo", "grid-template-columns")?.match(/minmax\([^)]*\)|\S+/g)?.length, 4);
  assert.equal(valorNoEstilo(`${linha} .resumo-progresso`, "grid-column"), "4");
  assert.equal(valorNoEstilo(`${linha} :is(.titulo-entrada, .situacao, .resumo-progresso)`, "grid-column", "max-width: 55rem"), "2");
});

test("o próximo passo da leitura usa o azul dos botões principais", () => {
  const regra = /([^{}]+)\{\s*border-color: transparent;\s*background: var\(--lapis\);\s*color: var\(--lapis-tinta\);/.exec(semComentarios);
  assert.ok(regra?.[1].split(",").map((seletor) => seletor.trim()).includes(".passo-principal"));
});

test("a janela dos detalhes ocupa a tela toda só no celular", () => {
  assert.equal(valorNoEstilo("#detalhes-celular", "width"), "min(30rem, calc(100% - 2rem))");
  assert.equal(valorNoEstilo("#detalhes-celular", "width", "max-width: 55rem"), "100%");
  assert.equal(valorNoEstilo("#detalhes-celular", "height", "max-width: 55rem"), "100dvh");
  assert.equal(valorNoEstilo("html", "scrollbar-gutter"), "stable", "Sem isto, a página se desloca ao abrir a janela.");
});

test("os textos têm contraste de 4,5:1, inclusive sobre capas brancas no topo", () => {
  /** @param {number[]} rgb @returns {number} luminância relativa da WCAG */
  const luminancia = (rgb) => rgb.map((canal) => canal / 255)
    .map((canal) => canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4)
    .reduce((soma, canal, i) => soma + canal * [0.2126, 0.7152, 0.0722][i], 0);
  /** @param {string} nome @returns {number[]} */
  const cor = (nome) => {
    const valor = valorNoEstilo(":root", nome) ?? "";
    assert.match(valor, /^#[\da-f]{6}$/, nome);
    return [1, 3, 5].map((i) => Number.parseInt(valor.slice(i, i + 2), 16));
  };
  const brilho = Number(/brightness\(([\d.]+)\)/.exec(valorNoEstilo(".fundo-capas img", "filter") ?? "")?.[1]);
  const capaBranca = Array(3).fill(255 * brilho);
  const superficies = [capaBranca, ...["--tinta", "--folha", "--folha-alta"].map(cor)];
  const pares = [...["--papel", "--grafite"].flatMap((texto) => superficies.map((fundo) => ({ texto, fundo }))),
    ...["--lapis", "--lapis-claro"].map((fundo) => ({ texto: "--lapis-tinta", fundo: cor(fundo) })),
    ...["--folha", "--folha-alta"].map((fundo) => ({ texto: "--perigo", fundo: cor(fundo) }))];
  for (const { texto, fundo } of pares) {
    const [clara, escura] = [luminancia(cor(texto)), luminancia(fundo)].sort((a, b) => b - a);
    const contraste = (clara + 0.05) / (escura + 0.05);
    assert.ok(contraste >= 4.5, `${texto} sobre rgb(${fundo}): ${contraste.toFixed(2)}:1`);
  }
});

test("o fundo usa primeiro as capas em leitura, sem repetir nem passar de dez", () => {
  const capa = (/** @type {number} */ numero) => `https://media.kitsu.app/manga/${numero}/capa.jpeg`;
  const obras = Array.from({ length: 14 }, (_, i) => ({ titulo: `Ensaio ${i}`, situacao: i === 12 ? "Lendo" : "Já li", capa: capa(i) }));
  const enderecos = [...app.capasDoFundo([{ titulo: "Sem capa", situacao: "Lendo" }, ...obras, { ...obras[0] }])];
  assert.deepEqual(enderecos, [12, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(capa));
  assert.deepEqual([...app.capasDoFundo([obras[12], obras[3], { ...obras[3] }])], [capa(12), capa(3)]);
  assert.deepEqual([...app.capasDoFundo([])], []);
});

test("o fundo só aceita os endereços de capa já aceitos pelo catálogo", () => {
  const obras = ["https://exemplo.com/capa.jpg", "javascript:alert(1)", "http://media.kitsu.app/capa.jpg"]
    .map((capa) => ({ titulo: "Ensaio", situacao: "Lendo", capa }));
  assert.deepEqual([...app.capasDoFundo(obras)], []);
});
