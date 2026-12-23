// @ts-check
"use strict";

// Testes do progresso, dos passos da leitura e dos cartões de "Continuar lendo", com obras fictícias.
// Execute na pasta do projeto: node --test

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createContext, runInContext } = require("node:vm");

/** @typedef {{total: number, tempoMesmoEscopo: boolean}} Ajuste */
/**
 * @typedef {object} Obra
 * @property {string} [id]
 * @property {string} [titulo]
 * @property {string} [situacao]
 * @property {string} [publicacao]
 * @property {string} [volumes]
 * @property {string} [capitulos]
 * @property {string} [tempo]
 * @property {{unidade: string, valor: string}} [progresso]
 * @property {{capitulo?: Ajuste, volume?: Ajuste}} [totaisParaCalculo]
 * @property {string} [situacaoPessoal]
 * @property {string} [inicio]
 * @property {string | null} [inicioPessoal]
 * @property {string} [conclusao]
 * @property {any} [conclusaoPessoal]
 * @property {any} [conferencia]
 * @property {string} [capa]
 */

const codigoApp = readFileSync(join(__dirname, "..", "app.js"), "utf8");
const codigoContagens = readFileSync(join(__dirname, "..", "contagens.js"), "utf8");
const codigoCapas = readFileSync(join(__dirname, "..", "capas.js"), "utf8");
const pagina = readFileSync(join(__dirname, "..", "index.html"), "utf8");

/** @param {string} nome @returns {string} */
function constanteDoApp(nome) {
  const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
  assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
  return trecho[0];
}

// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const constantes = ["publicacoes", "unidadesProgresso", "situacoesLeitura", "rotulosDeLeitura", "formatoBackup", "camposDaLeitura", "rotulosDaEdicao", "gruposDeLeitura", "sugestoesPorVez", "ordemAlfabetica"].map(constanteDoApp);
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];

/** @returns {Record<string, any>} ambiente novo, com os dois arquivos carregados em separado, como na página */
function carregarApp() {
  const contexto = createContext({ crypto, performance, structuredClone, ultimoToque: 0, abertosEm: 0 });
  runInContext(codigoContagens, contexto);
  runInContext([...constantes, ...funcoes].join("\n"), contexto);
  return contexto;
}

const app = carregarApp();

/** @param {string} valor @param {Obra} [dados] @returns {Obra} obra de 12 volumes e 120 capítulos, lida por volume e com o tempo confirmado numa versão anterior */
const porVolume = (valor, dados) => ({
  titulo: "Ensaio", situacao: "Lendo", publicacao: "Complete", volumes: "12", capitulos: "120", tempo: "24–30 h",
  progresso: { unidade: "volume", valor }, totaisParaCalculo: { volume: { total: 12, tempoMesmoEscopo: true } }, ...dados,
});

/** @param {string} valor @param {Obra} [dados] @returns {Obra} a mesma obra, lida por capítulo e sem ajuste manual */
const porCapitulo = (valor, dados) => porVolume(valor, { progresso: { unidade: "capitulo", valor }, totaisParaCalculo: undefined, ...dados });

/** @param {number} total @param {boolean} [tempoMesmoEscopo] verdadeiro só em dados de versões anteriores @returns {Ajuste} */
const manual = (total, tempoMesmoEscopo = false) => ({ total, tempoMesmoEscopo });

/** @param {Obra} obra @returns {string[]} linhas do cartão; "[a revisar]" indica a marca do tempo */
function cartao(obra) {
  const antes = JSON.stringify(obra);
  const { quantidades, tempos, revisarTempo } = app.restanteDaLeitura(obra);
  assert.equal(JSON.stringify(obra), antes, "O cartão não pode alterar a obra.");
  return [...quantidades, ...tempos, ...(revisarTempo ? ["[a revisar]"] : [])];
}

/** @param {import("node:test").TestContext} t @param {[string, Obra, string[]][]} casos nome, obra e linhas esperadas */
async function conferirCartoes(t, casos) {
  for (const [nome, obra, linhas] of casos) await t.test(nome, () => assert.deepEqual(cartao(obra), linhas));
}

test("cartão mostra o que falta, o tempo restante e o tempo médio", (t) => conferirCartoes(t, [
  ["CA-03: 2 de 12 volumes, com tempo confirmado", porVolume("2"),
    ["Faltam 10 volumes", "≈ 100 capítulos", "20–25 h restantes (estimativa)", "2 h a 2 h 30 por volume"]],
  ["CA-04: 30 de 120 capítulos", porCapitulo("30"),
    ["Faltam 90 capítulos", "≈ 9 volumes", "18 h a 22 h 30 restantes (estimativa)", "12–15 min por capítulo"]],
  ["capítulo fracionado continua exato", porCapitulo("12.5", { tempo: "" }), ["Faltam 107,5 capítulos", "≈ 11 volumes"]],
  ["uma unidade fica no singular", porVolume("11", { tempo: "" }), ["Falta 1 volume", "≈ 10 capítulos"]],
  ["menos de meia unidade não vira zero", porCapitulo("119", { tempo: "" }), ["Falta 1 capítulo", "≈ menos de 1 volume"]],
]));

test("a outra unidade só aparece com os dois totais exatos", (t) => conferirCartoes(t, [
  ["capítulos \"419+\"", porVolume("2", { capitulos: "419+", tempo: "" }), ["Faltam 10 volumes"]],
  ["volumes \"~65\"", porCapitulo("30", { volumes: "~65", tempo: "" }), ["Faltam 90 capítulos"]],
  ["outro total ausente", porCapitulo("30", { volumes: "", tempo: "" }), ["Faltam 90 capítulos"]],
  ["total combinado", porCapitulo("30", { volumes: "22 + 2 21st Century Boys", tempo: "" }), ["Faltam 90 capítulos"]],
  ["total manual torna a outra unidade exata",
    porVolume("2", { capitulos: "419+", totaisParaCalculo: { volume: { total: 12, tempoMesmoEscopo: true }, capitulo: { total: 420, tempoMesmoEscopo: false } }, tempo: "" }),
    ["Faltam 10 volumes", "≈ 350 capítulos"]],
  ["sem total exato na unidade registrada, não há conta", porCapitulo("100", { capitulos: "419+" }), ["Total exato desconhecido."]],
]));

test("CA-08: o tempo acompanha o total em uso, sem pedir confirmação", (t) => conferirCartoes(t, [
  ["volume 2 de 12", porVolume("2", { totaisParaCalculo: undefined }),
    ["Faltam 10 volumes", "≈ 100 capítulos", "20–25 h restantes (estimativa)", "2 h a 2 h 30 por volume"]],
  ["total manual de 15 volumes", porVolume("2", { totaisParaCalculo: { volume: manual(15) } }),
    ["Faltam 13 volumes", "≈ 104 capítulos", "20 h 48 a 26 h restantes (estimativa)", "1 h 36 a 2 h por volume"]],
  ["total manual de 150 capítulos", porCapitulo("30", { totaisParaCalculo: { capitulo: manual(150) } }),
    ["Faltam 120 capítulos", "≈ 10 volumes", "24–30 h restantes (estimativa)", "12–15 min por capítulo"]],
  ["o mesmo total, já confirmado numa versão anterior", porCapitulo("30", { totaisParaCalculo: { capitulo: manual(150, true) } }),
    ["Faltam 120 capítulos", "≈ 10 volumes", "19 h 12 a 24 h restantes (estimativa)", "10–12 min por capítulo"]],
  ["\"~130\" na coleção e total manual de 130", porCapitulo("30", { capitulos: "~130", totaisParaCalculo: { capitulo: manual(130) } }),
    ["Faltam 100 capítulos", "≈ 9 volumes", "18 h 28 a 23 h 05 restantes (estimativa)", "11–14 min por capítulo"]],
  ["ritmo fora do esperado leva a marca", porVolume("1", { volumes: "2", capitulos: "10", tempo: "40 h", totaisParaCalculo: undefined }),
    ["Falta 1 volume", "≈ 5 capítulos", "20 h restantes (estimativa)", "20 h por volume", "[a revisar]"]],
]));

test("o tempo da obra segue a proporção entre os capítulos em uso e os da coleção", (t) => conferirCartoes(t, [
  ["\"419+\" serve de divisor", porCapitulo("100", { volumes: "", capitulos: "419+", tempo: "35 h", totaisParaCalculo: { capitulo: manual(430) } }),
    ["Faltam 330 capítulos", "27 h 34 restantes (estimativa)", "5 min por capítulo"]],
  ["\"~65\" também", porCapitulo("30", { volumes: "", capitulos: "~65", tempo: "10 h", totaisParaCalculo: { capitulo: manual(130) } }),
    ["Faltam 100 capítulos", "15 h 23 restantes (estimativa)", "9 min por capítulo"]],
  ["total manual de capítulos também vale na leitura por volume", porVolume("2", { totaisParaCalculo: { capitulo: manual(150) } }),
    ["Faltam 10 volumes", "≈ 125 capítulos", "25 h a 31 h 15 restantes (estimativa)", "2 h 30 a 3 h 08 por volume"]],
  ["confirmação antiga dos capítulos vale na leitura por volume", porVolume("2", { totaisParaCalculo: { capitulo: manual(150, true) } }),
    ["Faltam 10 volumes", "≈ 125 capítulos", "20–25 h restantes (estimativa)", "2 h a 2 h 30 por volume"]],
  ["confirmação antiga dos volumes vale com outro total de capítulos",
    porVolume("2", { totaisParaCalculo: { volume: manual(12, true), capitulo: manual(150) } }),
    ["Faltam 10 volumes", "≈ 125 capítulos", "20–25 h restantes (estimativa)", "2 h a 2 h 30 por volume"]],
  ["sem capítulos na coleção, vale o tempo da coleção", porCapitulo("30", { capitulos: "", totaisParaCalculo: { capitulo: manual(130) } }),
    ["Faltam 100 capítulos", "≈ 9 volumes", "18 h 28 a 23 h 05 restantes (estimativa)", "11–14 min por capítulo"]],
  ["total combinado não serve de divisor", porVolume("2", { capitulos: "249 + 5 extras", totaisParaCalculo: undefined }),
    ["Faltam 10 volumes", "20–25 h restantes (estimativa)", "2 h a 2 h 30 por volume"]],
]));

test("tempo ausente ou ilegível não gera estimativa", (t) => conferirCartoes(t, [
  ["sem tempo cadastrado", porVolume("2", { tempo: "", totaisParaCalculo: undefined }), ["Faltam 10 volumes", "≈ 100 capítulos"]],
  ["zero hora vale como tempo ausente", porVolume("2", { tempo: "0 h", totaisParaCalculo: undefined }), ["Faltam 10 volumes", "≈ 100 capítulos"]],
  ["tempo ilegível também não gera estimativa", porCapitulo("30", { tempo: "umas 30 horas" }), ["Faltam 90 capítulos", "≈ 9 volumes"]],
  ["faixa invertida também não", porCapitulo("30", { tempo: "30–24 h" }), ["Faltam 90 capítulos", "≈ 9 volumes"]],
]));

test("obra em andamento ou em hiato conta só o que foi publicado", (t) => conferirCartoes(t, [
  ["em andamento", porVolume("2", { publicacao: "Ongoing" }),
    ["Faltam 10 volumes publicados", "≈ 100 capítulos", "20–25 h para ficar em dia (estimativa)", "2 h a 2 h 30 por volume"]],
  ["em hiato", porCapitulo("119", { publicacao: "Em hiato", volumes: "" }),
    ["Falta 1 capítulo publicado", "12–15 min para ficar em dia (estimativa)", "12–15 min por capítulo"]],
  ["em dia", porVolume("12", { publicacao: "Ongoing" }), ["Em dia com a publicação."]],
]));

test("cartão não inventa conta nos limites do progresso", (t) => conferirCartoes(t, [
  ["obra concluída", porVolume("12"), ["Nenhuma unidade restante."]],
  ["concluída com ritmo fora do esperado não leva a marca", porVolume("12", { tempo: "900 h", totaisParaCalculo: undefined }), ["Nenhuma unidade restante."]],
  ["publicação desconhecida", porCapitulo("120", { publicacao: "" }),
    ["Você chegou ao total informado. A situação da publicação é desconhecida."]],
  ["progresso acima do total", porCapitulo("121"), ["Progresso acima do total informado."]],
  ["sem progresso registrado", porCapitulo("30", { progresso: undefined }), []],
]));

test("faixa de tempo escreve a unidade uma vez só quando ela é a mesma", async (t) => {
  /** @type {[number, number, string][]} minutos mínimos, máximos e texto */
  const casos = [
    [1200, 1500, "20–25 h"],
    [1080, 1350, "18 h a 22 h 30"],
    [12, 15, "12–15 min"],
    [50, 65, "50 min a 1 h 05"],
    [45, 60, "45 min a 1 h"],
    [90, 90, "1 h 30"],
    [11.6, 12.4, "12 min"],
    [0.2, 0.4, "menos de 1 min"],
    [0.2, 120, "menos de 1 min a 2 h"],
    [72000, 90030, "1.200 h a 1.500 h 30"],
  ];
  for (const [minimo, maximo, texto] of casos) {
    await t.test(texto, () => assert.equal(app.faixaDeTempo(minimo, maximo), texto));
  }
});

test("catálogo e detalhes escrevem o tempo como o cartão", () => {
  const { registro, restante, tempo } = app.dadosDeProgresso(porCapitulo("30"));
  assert.deepEqual([registro, restante, tempo], ["Cap. 30 de 120", "Faltam 90 capítulos.", "18 h a 22 h 30 restantes (estimativa)"]);
  assert.equal(app.dadosDeProgresso(porVolume("2")).tempo, "20–25 h restantes (estimativa)");
  assert.equal(app.dadosDeProgresso(porVolume("2", { publicacao: "Ongoing" })).tempo, "20–25 h para ficar em dia (estimativa)");
  assert.equal(app.dadosDeProgresso(porVolume("2", { totaisParaCalculo: undefined })).tempo, "20–25 h restantes (estimativa)");
});

test("ritmo menor que 1 ou maior que 60 min por capítulo pede revisão, com o motivo", async (t) => {
  /** @type {[string, string, string][]} capítulos, tempo e motivo esperado */
  const casos = [
    ["10", "40 h", "São 40 h para 10 capítulos; o esperado é de 1 a 60 min por capítulo."],
    ["120", "1,99 h", "São 1,99 h para 120 capítulos; o esperado é de 1 a 60 min por capítulo."],
    ["419+", "400–420 h", "São 400–420 h para 419 capítulos; o esperado é de 1 a 60 min por capítulo."],
    ["1", "2 h", "São 2 h para 1 capítulo; o esperado é de 1 a 60 min por capítulo."],
    ["120", "2 h", ""],
    ["120", "120 h", ""],
    ["~65", "60–65 h", ""],
    ["", "900 h", ""],
    ["10", "sem tempo", ""],
  ];
  for (const [capitulos, tempo, motivo] of casos) {
    await t.test(`${tempo} para "${capitulos}"`, () => {
      assert.equal(app.dadosDeProgresso(porVolume("1", { capitulos, tempo, totaisParaCalculo: undefined })).motivoRevisao, motivo);
    });
  }
});

test("CA-07: nenhum cartão, detalhe ou editor pede confirmação do tempo", () => {
  assert.doesNotMatch(codigoApp + pagina, /Confirmar tempo|Falta confirmar|confirme no editor|cobre esse mesmo total|name="mesmoEscopo"/);
  for (const criar of [porVolume, porCapitulo]) {
    for (const totaisParaCalculo of [undefined, { volume: manual(15) }, { capitulo: manual(150) }, { volume: manual(12, true), capitulo: manual(150, true) }]) {
      const obra = criar("3", { totaisParaCalculo });
      assert.doesNotMatch(cartao(obra).concat(Object.values(app.dadosDeProgresso(obra)).map(String)).join(), /confirm/i);
      assert.match(app.dadosDeProgresso(obra).tempo, /restantes \(estimativa\)$/);
    }
  }
});

test("salvar o total grava o campo que a versão publicada exige", async (t) => {
  /** @type {[string, Obra["totaisParaCalculo"], string, number | null, Obra["totaisParaCalculo"]][]} nome, antes, unidade, total digitado e depois */
  const casos = [
    ["total novo", undefined, "volume", 15, { volume: manual(15) }],
    ["total alterado perde a confirmação antiga", { volume: manual(12, true) }, "volume", 15, { volume: manual(15) }],
    ["o mesmo total preserva a confirmação antiga", { volume: manual(12, true) }, "volume", 12, { volume: manual(12, true) }],
    ["a outra unidade não muda", { volume: manual(12, true) }, "capitulo", 150, { volume: manual(12, true), capitulo: manual(150) }],
    ["total em branco remove só a unidade escolhida", { volume: manual(12, true), capitulo: manual(150) }, "capitulo", null, { volume: manual(12, true) }],
  ];
  for (const [nome, antes, unidade, total, depois] of casos) {
    await t.test(nome, () => {
      const obra = porVolume("2", { id: "a", totaisParaCalculo: antes });
      if (!antes) delete obra.totaisParaCalculo;
      const original = structuredClone(obra);
      app.definirTotalManual(obra, unidade, total);
      assert.equal(JSON.stringify(obra), JSON.stringify({ ...original, totaisParaCalculo: depois }));
      app.validarColecao({ versao: 2, arquivo: "", mangas: [obra] });
    });
  }
});

/**
 * Aciona o "+1" numa página simulada, com o salvamento do próprio app.
 * @param {{nosDetalhes?: boolean, falha?: boolean, cartaoSumiu?: boolean}} [situacao]
 */
function avancar({ nosDetalhes = false, falha = false, cartaoSumiu = false } = {}) {
  const pagina = carregarApp();
  const obra = porVolume("2", { id: "a" });
  let salva = { versao: 2, arquivo: "", mangas: [obra] };
  const criarLugar = () => {
    const estado = { textContent: "", append() {} };
    /** @type {Record<string, any>} */
    const botao = { focado: false, focus() { botao.focado = true; } };
    return { estado, botao, dataset: { id: "a" }, querySelector: (/** @type {string} */ seletor) => (/estado/.test(seletor) ? estado : botao) };
  };
  const [antigo, refeito, detalhes] = [criarLugar(), criarLugar(), criarLugar()];
  Object.assign(pagina, {
    obraAberta: null,
    mensagemLeitura: { textContent: "aviso anterior" },
    leiturasAtuais: { children: [antigo] },
    detalhesObra: { ...detalhes, contains: () => nosDetalhes },
    lerColecaoSalva: () => structuredClone(salva),
    gravarColecao: (/** @type {typeof salva} */ colecao) => { if (falha) throw new Error("cheio"); return salva = colecao; },
    atualizarObraVisivel: () => { pagina.leiturasAtuais.children = cartaoSumiu ? [] : [refeito]; },
    criarBotao: (/** @type {string} */ _texto, /** @type {Function} */ acao) => ({ acao, dataset: {}, closest: () => (nosDetalhes ? null : antigo) }),
  });
  const maisUm = pagina.criarPassos(obra, nosDetalhes)[0];
  maisUm.acao({ currentTarget: maisUm });
  return {
    valor: salva.mangas[0].progresso?.valor, noCartaoAntigo: antigo.estado.textContent, noCartao: refeito.estado.textContent,
    nosDetalhes: detalhes.estado.textContent, noCatalogo: pagina.mensagemLeitura.textContent, refeito, detalhes,
  };
}

test("aviso do \"+1\" aparece onde o botão foi usado", async (t) => {
  await t.test("no cartão, com o foco e a descrição no botão refeito", () => {
    const { valor, noCartao, nosDetalhes, noCatalogo, refeito } = avancar();
    assert.deepEqual([valor, noCartao, nosDetalhes, noCatalogo], ["3", "Progresso salvo.", "", ""]);
    assert.equal(refeito.botao.focado, true);
    assert.equal(refeito.botao.ariaDescribedByElements[0], refeito.estado);
  });
  await t.test("falha ao salvar avisa no cartão e mantém o progresso", () => {
    const { valor, noCartaoAntigo, nosDetalhes, noCatalogo } = avancar({ falha: true });
    assert.deepEqual([valor, noCartaoAntigo, nosDetalhes, noCatalogo], ["2", "Não foi possível salvar. Os dados anteriores foram mantidos.", "", ""]);
  });
  await t.test("nos detalhes", () => {
    const { valor, noCartao, nosDetalhes, noCatalogo, detalhes } = avancar({ nosDetalhes: true });
    assert.deepEqual([valor, noCartao, nosDetalhes, noCatalogo], ["3", "", "Progresso salvo.", "Progresso salvo: Ensaio."]);
    assert.equal(detalhes.botao.focado, true);
  });
  await t.test("falha nos detalhes", () => {
    const { noCartao, nosDetalhes, noCatalogo } = avancar({ nosDetalhes: true, falha: true });
    assert.deepEqual([noCartao, nosDetalhes, noCatalogo], ["", "Não foi possível salvar. Os dados anteriores foram mantidos.", ""]);
  });
  await t.test("no catálogo, se o cartão deixou de existir", () => {
    assert.equal(avancar({ cartaoSumiu: true }).noCatalogo, "Progresso salvo: Ensaio.");
  });
});

/**
 * Página simulada para uma obra, com o salvamento do próprio app. Os botões guardam o texto, a classe e a ação, e ficam na
 * tela até o próximo desenho, como na página; o relógio só anda com os toques.
 * @param {Obra} obra @param {boolean} [nosDetalhes]
 */
function abrirObra(obra, nosDetalhes = false) {
  const pagina = carregarApp();
  const tela = {
    salva: { versao: 2, arquivo: "", mangas: [{ id: "a", ...obra }] }, falha: false, aviso: "", peloCartao: false, relogio: 10_000,
    /** @type {any[]} */ passos: [], /** @type {any} */ desfazer: null, /** @type {any} */ foco: null,
  };
  const desenhar = () => { tela.passos = [...pagina.criarPassos(tela.salva.mangas[0], nosDetalhes)]; };
  const estado = {
    set textContent(/** @type {string} */ texto) { tela.aviso = texto; tela.desfazer = null; },
    append: (/** @type {any[]} */ ...itens) => { tela.desfazer = itens.at(-1); },
  };
  const lugar = {
    dataset: { id: "a" }, contains: () => nosDetalhes,
    querySelector: (/** @type {string} */ seletor) => (/estado/.test(seletor) ? estado : { focus() {} }),
  };
  Object.assign(pagina, {
    obraAberta: null, mensagemLeitura: {}, leiturasAtuais: { children: [lugar] }, detalhesObra: lugar, performance: { now: () => tela.relogio },
    lerColecaoSalva: () => structuredClone(tela.salva),
    gravarColecao: (/** @type {typeof tela.salva} */ colecao) => {
      if (tela.falha) throw new Error("cheio");
      return tela.salva = structuredClone(pagina.validarColecao(colecao));
    },
    atualizarObraVisivel: (/** @type {Obra} */ _obra, /** @type {boolean} */ peloCartao) => { tela.peloCartao = peloCartao; desenhar(); },
    criarBotao: (/** @type {string} */ texto, /** @type {Function} */ acao, /** @type {string} */ classe) => {
      const botao = { texto, acao, classe, dataset: {}, closest: () => (nosDetalhes ? null : lugar), focus: () => { tela.foco = botao; } };
      return botao;
    },
  });
  /** @param {any} botao @param {number} espera milissegundos desde o toque anterior */
  const clicar = (botao, espera) => botao.acao({ currentTarget: botao, timeStamp: tela.relogio += espera });
  desenhar();
  return {
    pagina, tela, atual: () => tela.salva.mangas[0],
    /** @returns {string[]} botões em ordem; "*" marca os azuis */
    passos: () => tela.passos.map(({ texto, classe }) => texto + (classe === "passo-principal" ? "*" : "")),
    /** @param {string} texto @param {number} [espera] */
    tocar: (texto, espera = 1000) => clicar(tela.passos.find((passo) => passo.texto === texto), espera),
    desfazer: (espera = 1000) => clicar(tela.desfazer, espera),
    /** Muda a situação em Editar. @param {string} situacao @param {Obra} [naTela] obra mostrada, se outra aba já mudou a salva */
    escolher: (situacao, naTela = tela.salva.mangas[0]) => {
      const antes = pagina.valoresParaEditar(naTela);
      const { mudancas, alterados } = pagina.lerEdicao(antes, { ...antes, situacao });
      pagina.editarObraSalva("a", (/** @type {Obra} */ obra) => {
        assert.equal(pagina.campoEmConflito(obra, antes, mudancas, alterados), undefined);
        pagina.aplicarEdicao(obra, mudancas);
      });
    },
  };
}

const conferida = (/** @type {boolean | null} */ completa) => ({
  consultadaEm: "2026-12-01T00:00:00.000Z", volumes: { marca: "não conferido", total: null }, capitulos: { marca: "não conferido", total: null },
  contagens: { completa, pagina: null, japoneses: null, americanos: null, livros: null, ultimoCapitulo: null, kitsuVolumes: null, kitsuCapitulos: null },
});

test("cada momento da leitura mostra o próximo passo, com o azul nele", async (t) => {
  const semProgresso = { progresso: undefined };
  /** @type {[string, Obra, string[], string[]][]} nome, obra, botões no cartão e nos detalhes */
  const casos = [
    ["quero ler", porVolume("2", { situacao: "Próximos", ...semProgresso }), ["Começar a ler*"], ["Começar a ler*"]],
    ["sem classificação, com progresso antigo", porVolume("2", { situacao: "Sem classificação" }), ["+1 volume*", "Começar a ler"], ["+1 volume*", "Começar a ler"]],
    ["lendo, sem progresso", porVolume("2", semProgresso), ["+1 capítulo*", "+1 volume*"], ["+1 capítulo*", "+1 volume*", "Terminei"]],
    ["lendo, no meio", porCapitulo("30"), ["+1 capítulo*"], ["+1 capítulo*", "Terminei"]],
    ["completa, no total", porCapitulo("120"), ["Terminei*"], ["Terminei*"]],
    ["completa, acima do total", porCapitulo("121"), ["Terminei*"], ["Terminei*"]],
    ["publicação desconhecida, no total", porCapitulo("120", { publicacao: "" }), ["Terminei*"], ["Terminei*"]],
    ["completa, sem total exato", porCapitulo("30", { capitulos: "~65" }), ["+1 capítulo*"], ["+1 capítulo*", "Terminei"]],
    ["em andamento, em dia", porVolume("12", { publicacao: "Ongoing" }), ["+1 volume*"], ["+1 volume*"]],
    ["em andamento, além do total", porVolume("13", { publicacao: "Ongoing" }), ["+1 volume*"], ["+1 volume*"]],
    ["em hiato, em dia", porCapitulo("120", { publicacao: "Em hiato" }), ["+1 capítulo*"], ["+1 capítulo*"]],
    ["em andamento na coleção, completa na conferência", porVolume("12", { publicacao: "Ongoing", conferencia: conferida(true) }), ["+1 volume*", "Terminei"], ["+1 volume*", "Terminei"]],
    ["completa na coleção, em andamento na conferência", porVolume("12", { conferencia: conferida(false) }), ["+1 volume*", "Terminei"], ["+1 volume*", "Terminei"]],
    ["capítulo fracionado", porCapitulo("12.5"), [], ["Terminei*"]],
    ["lido", porVolume("2", { situacao: "Já li" }), [], []],
    ["a situação escolhida vale mais que a da planilha", porVolume("2", { situacao: "Lendo", situacaoPessoal: "Já li" }), [], []],
  ];
  for (const [nome, obra, noCartao, nosDetalhes] of casos) {
    if (!obra.progresso) delete obra.progresso;
    if (!obra.totaisParaCalculo) delete obra.totaisParaCalculo;
    await t.test(nome, () => assert.deepEqual([abrirObra(obra).passos(), abrirObra(obra, true).passos()], [noCartao, nosDetalhes]));
  }
});

test("começar, avançar e terminar grava a situação, as datas e o progresso", () => {
  const hoje = app.dataDeHoje();
  const { pagina, tela, atual, tocar } = abrirObra({ titulo: "Ensaio", situacao: "Próximos", publicacao: "Complete", volumes: "2" });
  const original = structuredClone(atual());
  tocar("Começar a ler");
  assert.deepEqual(atual(), { ...original, situacaoPessoal: "Lendo", inicioPessoal: hoje });
  assert.equal(tela.aviso, `Lendo desde ${pagina.exibirData(hoje)}.`);
  tocar("+1 volume");
  assert.deepEqual(atual().progresso, { unidade: "volume", valor: "1" });
  tocar("+1 volume");
  tocar("Terminei");
  assert.deepEqual(atual(), {
    ...original, situacaoPessoal: "Já li", inicioPessoal: hoje, conclusaoPessoal: hoje, progresso: { unidade: "volume", valor: "2" },
  });
  assert.equal(tela.aviso, `Lido em ${pagina.exibirData(hoje)}.`);
  assert.equal(tela.peloCartao, true, "O cartão fica, para o aviso e o Desfazer não sumirem com ele.");
});

test("dois toques em Começar a ler não escolhem a unidade sem querer", () => {
  const { atual, tocar } = abrirObra({ titulo: "Ensaio", situacao: "Próximos" });
  tocar("Começar a ler");
  tocar("+1 capítulo", 200);
  assert.equal(atual().progresso, undefined);
  tocar("+1 capítulo");
  tocar("+1 capítulo", 200);
  assert.deepEqual(atual().progresso, { unidade: "capitulo", valor: "2" });
});

test("toques seguidos no mesmo ponto avançam, mas não terminam nem desfazem sem querer", () => {
  const { atual, tocar, desfazer } = abrirObra(porVolume("10"));
  tocar("+1 volume");
  tocar("+1 volume", 150);
  // A pessoa continua tocando por quase 1 segundo depois do último volume.
  for (let toque = 0; toque < 6; toque += 1) tocar("Terminei", 150);
  assert.deepEqual([atual().progresso?.valor, atual().situacaoPessoal], ["12", undefined]);
  tocar("Terminei", 500);
  desfazer(499);
  assert.equal(atual().situacaoPessoal, "Já li");
  desfazer(500);
  assert.equal(atual().situacaoPessoal, undefined);
});

test("um toque dado antes de o botão aparecer não vale para ele", async (t) => {
  await t.test("aparelho lento: o toque saiu enquanto a tela era refeita", () => {
    const { atual, tocar } = abrirObra(porVolume("11"));
    tocar("+1 volume");
    tocar("Terminei", -50);
    assert.equal(atual().situacaoPessoal, undefined);
  });
  await t.test("segundo toque de quem acabou de abrir os detalhes", () => {
    const { atual, tocar } = abrirObra({ titulo: "Ensaio", situacao: "Próximos" }, true);
    tocar("Começar a ler", 200);
    assert.equal(atual().situacaoPessoal, undefined);
    tocar("Começar a ler", 500);
    assert.equal(atual().situacaoPessoal, "Lendo");
  });
  await t.test("segundo toque de quem abriu os detalhes de uma obra em leitura", () => {
    const { pagina, atual, tocar } = abrirObra(porVolume("2"), true);
    Object.assign(pagina, { titulos: { children: [] }, renderizarDetalhes() {}, posicionarDetalhes() {} });
    pagina.abrirDetalhes(atual(), { closest: () => null, getBoundingClientRect: () => ({ top: 0 }) });
    tocar("+1 volume", 499);
    assert.equal(atual().progresso?.valor, "2");
    tocar("+1 volume", 1);
    tocar("+1 volume", 150);
    assert.equal(atual().progresso?.valor, "4", "Depois disso, os toques seguidos voltam a valer.");
  });
  await t.test("se o navegador desalinhar os dois relógios, o botão não fica travado", () => {
    const { pagina, atual, tocar } = abrirObra(porVolume("11"));
    pagina.performance = { now: () => 10_000_000 };
    tocar("+1 volume");
    tocar("Terminei", 200);
    assert.equal(atual().situacaoPessoal, undefined, "O intervalo entre os toques continua valendo.");
    tocar("Terminei");
    assert.equal(atual().situacaoPessoal, "Já li");
  });
});

test("terminar nos detalhes não prende a obra em Continuar lendo", () => {
  const { tela, tocar } = abrirObra(porVolume("12"), true);
  tocar("Terminei");
  assert.equal(tela.peloCartao, false);
});

test("começar a ler mantém uma data de início já registrada", async (t) => {
  const hoje = app.dataDeHoje();
  /** @type {[string, Obra, string][]} nome, datas que a obra já tem e início depois do passo */
  const casos = [
    ["da planilha", { inicio: "05/03/2024" }, "2024-03-05"],
    ["escolhida na tela", { inicio: "05/03/2024", inicioPessoal: "2025-01-02" }, "2025-01-02"],
    ["apagada na tela", { inicio: "05/03/2024", inicioPessoal: null }, hoje],
    ["anotação que não é data", { inicio: "faz tempo" }, hoje],
  ];
  for (const [nome, datas, esperado] of casos) {
    await t.test(nome, () => {
      const { pagina, atual, tocar } = abrirObra({ titulo: "Ensaio", situacao: "Prioridade", ...datas });
      tocar("Começar a ler");
      assert.equal(pagina.dataInicio(atual()), esperado);
      assert.equal(atual().inicio, datas.inicio, "O texto da planilha não muda.");
    });
  }
});

test("Desfazer devolve a leitura exatamente como estava", async (t) => {
  /** @type {[string, Obra, string][]} nome, obra e botão usado */
  const casos = [
    ["primeiro +1", { titulo: "Ensaio", situacao: "Lendo" }, "+1 capítulo"],
    ["+1", porVolume("2"), "+1 volume"],
    ["começar, com data apagada antes", { titulo: "Ensaio", situacao: "Próximos", inicioPessoal: null }, "Começar a ler"],
    ["terminar, com conclusão antiga", porVolume("12", { conclusao: "01/02/2020", conclusaoPessoal: "2025-01-02" }), "Terminei"],
  ];
  for (const [nome, obra, passo] of casos) {
    for (const nosDetalhes of [false, true]) {
      await t.test(`${nome}, ${nosDetalhes ? "nos detalhes" : "no cartão"}`, () => {
        const { tela, atual, tocar, desfazer } = abrirObra(obra, nosDetalhes);
        const original = structuredClone(atual());
        tocar(passo);
        assert.notDeepEqual(atual(), original);
        desfazer();
        assert.deepEqual(atual(), original);
        assert.deepEqual([tela.aviso, tela.desfazer], ["Passo desfeito.", null]);
      });
    }
  }
});

test("Desfazer não apaga o que mudou depois nem o que não é da leitura", async (t) => {
  await t.test("progresso mudou em outra aba", () => {
    const { tela, atual, tocar, desfazer } = abrirObra(porVolume("2"));
    tocar("+1 volume");
    atual().progresso = { unidade: "volume", valor: "9" };
    desfazer();
    assert.equal(atual().progresso?.valor, "9");
    assert.equal(tela.aviso, "A leitura mudou depois deste passo. Nada foi desfeito.");
  });
  await t.test("uma conferência feita depois é mantida", () => {
    const { atual, tocar, desfazer } = abrirObra(porVolume("2"));
    tocar("+1 volume");
    atual().conferencia = conferida(true);
    desfazer();
    assert.deepEqual([atual().progresso?.valor, atual().conferencia], ["2", conferida(true)]);
  });
  await t.test("falha ao salvar mantém o passo e o botão, para tentar de novo", () => {
    const { tela, atual, tocar, desfazer } = abrirObra(porVolume("2"));
    tocar("+1 volume");
    tela.falha = true;
    desfazer();
    assert.deepEqual([atual().progresso?.valor, tela.aviso], ["3", "Não foi possível salvar. Os dados anteriores foram mantidos."]);
    assert.equal(tela.foco.texto, "Desfazer");
    tela.falha = false;
    desfazer();
    assert.deepEqual([atual().progresso?.valor, tela.aviso, tela.desfazer], ["2", "Passo desfeito.", null]);
  });
});

test("um botão de tela desatualizada não grava por cima", async (t) => {
  /** @type {[string, Obra, Obra, string][]} botão, obra na tela, obra já salva por outra aba e aviso */
  const casos = [
    ["+1 volume", porVolume("2"), porVolume("5"), "O progresso mudou. Abra Editar para ver o atual."],
    ["+1 capítulo", { titulo: "Ensaio", situacao: "Lendo" }, porVolume("5"), "O progresso mudou. Abra Editar para ver o atual."],
    ["+1 volume", porVolume("2"), porVolume("2", { totaisParaCalculo: { volume: manual(2) } }), "O progresso já alcançou o total informado."],
    ["Terminei", porVolume("12"), porVolume("12", { situacaoPessoal: "Próximos" }), "A situação mudou em outra aba. Reabra a página para atualizar."],
    ["Começar a ler", porVolume("2", { situacao: "Próximos" }), porVolume("2", { situacao: "Já li" }), "A situação mudou em outra aba. Reabra a página para atualizar."],
  ];
  for (const [passo, naTela, salva, aviso] of casos) {
    await t.test(`${passo}: ${aviso}`, () => {
      const { pagina, tela } = abrirObra(salva);
      const antes = structuredClone(tela.salva);
      const botao = pagina.criarPassos({ id: "a", ...naTela }).find((/** @type {any} */ item) => item.texto === passo);
      botao.acao({ currentTarget: botao });
      assert.deepEqual([tela.salva, tela.aviso], [antes, aviso]);
    });
  }
});

test("a data é a do aparelho, mesmo perto da meia-noite", () => {
  assert.equal(app.dataDeHoje(new Date(2026, 11, 23, 23, 59)), "2026-12-23");
  assert.equal(app.dataDeHoje(new Date(2026, 0, 2, 0, 1)), "2026-01-02");
});

test("a conclusão de \"Terminei\" só vale com a obra em Lido", () => {
  const obra = porVolume("12", { situacao: "Já li", conclusao: "01/02/2020" });
  assert.equal(app.dataConclusao(obra), "2020-02-01");
  assert.equal(app.dataConclusao({ ...obra, conclusaoPessoal: "2026-12-23" }), "2026-12-23");
  assert.equal(app.dataConclusao({ ...obra, conclusaoPessoal: "2026-12-23", situacaoPessoal: "Lendo" }), "2020-02-01");
});

test("a data de \"Terminei\" não volta numa conclusão marcada depois em Editar", async (t) => {
  await t.test("terminou, voltou a ler e marcou Lido em Editar", () => {
    const { pagina, atual, tocar, escolher } = abrirObra(porVolume("12"));
    tocar("Terminei");
    assert.equal(pagina.dataConclusao(atual()), pagina.dataDeHoje());
    escolher("Lendo");
    escolher("Já li");
    assert.deepEqual([atual().situacaoPessoal, pagina.dataConclusao(atual())], ["Já li", ""]);
  });
  await t.test("se outra aba acabou de terminar a obra, a data dela fica", () => {
    const { atual, tocar, escolher } = abrirObra(porVolume("12"));
    const naTela = atual();
    tocar("Terminei");
    escolher("Já li", naTela);
    assert.equal(atual().conclusaoPessoal, app.dataDeHoje());
  });
});

test("a data de conclusão passa pelo backup, e um valor estragado é recusado", () => {
  const lerCom = (/** @type {unknown} */ conclusaoPessoal) => app.lerBackup(JSON.stringify({
    formato: "manga-backlog:backup", versao: 1, colecao: { versao: 2, arquivo: "", mangas: [porVolume("2", { id: "a", conclusaoPessoal })] },
  })).mangas[0].conclusaoPessoal;
  assert.equal(lerCom("2026-12-23"), "2026-12-23");
  assert.equal(lerCom(null), null);
  assert.throws(() => lerCom(20261223), /dados de leitura inválidos/);
});

test("todo cartão tem Editar, também o da obra recém-terminada", () => {
  const pagina = carregarApp();
  const criarElemento = () => ({ dataset: {}, itens: /** @type {any[]} */ ([]), setAttribute() {}, append(/** @type {any[]} */ ...itens) { this.itens.push(...itens); } });
  Object.assign(pagina, {
    document: { createElement: criarElemento }, preencherCartao() {}, miniaturaDaObra() {}, criarBotao: (/** @type {string} */ texto) => ({ ...criarElemento(), texto }),
  });
  const botoes = (/** @type {Obra} */ obra) => pagina.criarCartaoLeitura(obra).itens[2].itens.map((/** @type {any} */ botao) => botao.texto).join();
  assert.equal(botoes(porVolume("2")), "Editar");
  assert.equal(botoes(porVolume("12", { situacaoPessoal: "Já li" })), "Editar");
});

test("um toque duplo em \"Terminei\" não abre Editar, que surge no mesmo lugar", () => {
  const pagina = carregarApp();
  let relogio = 10_000;
  /** @type {string[]} */
  const aberturas = [];
  Object.assign(pagina, {
    performance: { now: () => relogio }, janelaEditar: { abrir: (/** @type {string} */ id) => aberturas.push(id) },
    criarBotao: (/** @type {string} */ _texto, /** @type {Function} */ acao) => ({ acao, dataset: {}, setAttribute() {} }),
  });
  const tocar = (/** @type {any} */ botao, /** @type {number} */ espera) => botao.acao({ currentTarget: botao, timeStamp: relogio += espera });
  tocar(pagina.criarBotaoDePasso("terminar", "Terminei", () => {}, ""), 1000);
  const editar = pagina.criarBotaoEditar({ id: "a", titulo: "Ensaio" });
  tocar(editar, 150);
  tocar(editar, 499);
  assert.deepEqual(aberturas, []);
  tocar(editar, 500);
  assert.deepEqual(aberturas, ["a"], "Um toque de propósito abre.");
});

/**
 * Página simulada com o catálogo, os cartões de "Continuar lendo" e a faixa "O que ler agora". O título de cada item diz em que lista ele está.
 * @param {Obra[]} obras
 */
function abrirListas(obras) {
  const pagina = carregarApp();
  const criarLista = (/** @type {string} */ onde) => {
    const lista = {
      /** @type {any[]} */ children: [], dataset: {},
      replaceChildren: (/** @type {any[]} */ ...itens) => { lista.children = itens; },
      criar: (/** @type {Obra} */ obra, /** @type {number} */ posicao) => {
        const titulo = { onde, id: obra.id, focus: () => { pagina.document.activeElement = titulo; } };
        const item = {
          dataset: { id: obra.id, posicao: String(posicao), nota: String(/** @type {any} */ (obra).nota ?? "") }, getBoundingClientRect: () => ({ top: 200 * (lista.children.indexOf(item) + (onde === "catálogo" ? leiturasAtuais.children.length : 0)) - pagina.rolagem }), obra, miniatura: "", firstElementChild: titulo, contains: (/** @type {any} */ outro) => outro === titulo,
          replaceWith: (/** @type {any} */ novo) => { lista.children = lista.children.map((atual) => (atual === item ? novo : atual)); },
          querySelector: (/** @type {string} */ seletor) => (seletor === ".miniatura" ? { replaceWith: (/** @type {string} */ nova) => { item.miniatura = nova; } } : titulo),
        };
        return item;
      },
    };
    return lista;
  };
  const [titulos, leiturasAtuais, sugestoes] = [criarLista("catálogo"), criarLista("cartão"), criarLista("faixa")];
  Object.assign(pagina, {
    sugestoes, criarSugestao: sugestoes.criar, lerAgora: {}, verOutras: {}, primeiraSugestao: 0, ordenarPor: { value: "" }, document: {},
    enderecoDaCapa: (/** @type {Obra} */ obra) => obra.capa, rolagem: 0, scrollBy: (/** @type {{top: number}} */ { top }) => { pagina.rolagem += top; },
    catalogo: obras, catalogoEditavel: true, obraAberta: null, origemDetalhes: null, abertosPelaLeitura: false, continuarLendo: {}, titulos, leiturasAtuais,
    criarEntradaCatalogo: titulos.criar, criarCartaoLeitura: leiturasAtuais.criar, seletorDeCapa: { atualizarPendencias() {} }, conferidor: { atualizar() {} },
    atualizarResumo() {}, atualizarCatalogo() {}, atualizarFundo() {},
  });
  titulos.replaceChildren(...obras.map(titulos.criar));
  pagina.mostrarLeiturasAtuais();
  pagina.mostrarSugestoes();
  return { pagina, sugestoes: () => sugestoes.children, entradas: () => titulos.children, cartoes: () => leiturasAtuais.children, nosCartoes: () => leiturasAtuais.children.map((item) => item.dataset.id).join() };
}

test("um passo no cartão não tira nenhum outro do lugar", () => {
  const [a, b, c] = ["a", "b", "c"].map((id) => porVolume("11", { id }));
  const naoComecada = porVolume("1", { id: "d", situacao: "Próximos" });
  const { pagina, cartoes, nosCartoes } = abrirListas([a, b, c, naoComecada]);
  const [primeiro, , terceiro] = cartoes();
  pagina.atualizarObraVisivel({ ...b, situacaoPessoal: "Já li" }, true);
  assert.equal(nosCartoes(), "a,b,c", "A obra terminada pelo cartão continua nele.");
  assert.equal(cartoes()[1].obra.situacaoPessoal, "Já li");
  assert.ok(cartoes()[0] === primeiro && cartoes()[2] === terceiro, "Os outros guardam o aviso e o Desfazer deles.");
  pagina.atualizarObraVisivel({ ...c, progresso: { unidade: "volume", valor: "12" } }, true);
  assert.equal(nosCartoes(), "a,b,c", "Sem isto, um segundo toque no \"+1\" cairia em outra obra.");
  const antes = [...cartoes()];
  pagina.atualizarObraVisivel({ ...naoComecada, situacaoPessoal: "Prioridade" });
  assert.ok(antes.length === 3 && cartoes().every((cartao, indice) => cartao === antes[indice]), "Mudar uma obra fora da leitura também não mexe neles.");
});

test("CA-28: um título novo pede outra conferência; as outras mudanças só atualizam a contagem", () => {
  const a = porVolume("2", { id: "a" });
  const { pagina } = abrirListas([a]);
  /** @type {string[]} */
  const pedidos = [];
  pagina.conferidor = { atualizar: () => pedidos.push("atualizar"), refazer: (/** @type {string} */ id) => pedidos.push(`refazer ${id}`) };
  pagina.atualizarObraVisivel({ ...a, tempo: "10 h" });
  pagina.atualizarObraVisivel({ ...a, tempo: "10 h", titulo: "Outro" });
  pagina.atualizarObraVisivel({ ...a, titulo: "Outro" });
  assert.deepEqual(pedidos, ["atualizar", "refazer a", "atualizar"]);
});

test("CA-26: depois de salvar, o aviso e o foco ficam no lugar de onde a pessoa saiu", async (t) => {
  /** @param {boolean} nosDetalhes @param {boolean} [comEditar] */
  const mostrar = (nosDetalhes, comEditar = true) => {
    const pagina = carregarApp();
    /** @type {{aviso: string, extra: any[], foco: string, peloCartao: boolean | null, redesenhos: number}} */
    const tela = { aviso: "", extra: [], foco: "", peloCartao: null, redesenhos: 0 };
    const estado = { append: (/** @type {any[]} */ ...itens) => { tela.extra = itens; }, set textContent(/** @type {string} */ texto) { tela.aviso = texto; } };
    const lugar = { dataset: { id: "a" }, querySelector: (/** @type {string} */ seletor) => {
      if (/estado/.test(seletor)) return estado;
      return seletor === "[data-editar]" && !comEditar ? null : { focus: () => { tela.foco = seletor; } };
    } };
    Object.assign(pagina, {
      obraAberta: nosDetalhes ? { id: "a" } : null, detalhesObra: lugar, leiturasAtuais: { children: nosDetalhes ? [] : [lugar] }, mensagemLeitura: {},
      atualizarObraVisivel: (/** @type {Obra} */ _obra, /** @type {boolean} */ peloCartao) => { tela.peloCartao = peloCartao; }, renderizarDetalhes: () => { tela.redesenhos += 1; },
    });
    pagina.mostrarMudanca(porVolume("2", { id: "a", titulo: "Novo" }), nosDetalhes, "Alterações salvas. O app vai conferir de novo.", () => "voltar", "[data-editar]");
    return { ...tela, noCatalogo: pagina.mensagemLeitura.textContent };
  };
  await t.test("no cartão", () => {
    assert.deepEqual(mostrar(false), { aviso: "Alterações salvas. O app vai conferir de novo.", extra: [" ", "voltar"], foco: "[data-editar]", peloCartao: true, redesenhos: 0, noCatalogo: "" });
  });
  await t.test("nos detalhes, também com um resumo no catálogo", () => {
    assert.deepEqual(mostrar(true), { aviso: "Alterações salvas. O app vai conferir de novo.", extra: [" ", "voltar"], foco: "[data-editar]", peloCartao: false, redesenhos: 1, noCatalogo: "Alterações salvas: Novo." });
  });
  await t.test("se o botão não existe mais, o foco vai para o título", () => {
    assert.equal(mostrar(true, false).foco, "h2");
  });
  await t.test("com os detalhes já fechados, resta o resumo no catálogo", () => {
    const pagina = carregarApp();
    Object.assign(pagina, { obraAberta: null, detalhesObra: { querySelector: () => null }, mensagemLeitura: {}, atualizarObraVisivel() {} });
    pagina.mostrarMudanca(porVolume("2", { id: "a" }), true, "Alterações salvas.", () => assert.fail("Não há onde pôr o Desfazer."));
    assert.equal(pagina.mensagemLeitura.textContent, "Alterações salvas: Ensaio.");
  });
});

/**
 * Listas simuladas com o seletor de capas do próprio app, pronto para "Preencher capas verificadas".
 * @param {Obra[]} obras @param {boolean} menuAberto
 * @param {(titulo: string, pagina: Record<string, any>, elemento: (seletor: string) => any) => any[]} buscar edições de capa de cada título
 */
function abrirPreenchimento(obras, menuAberto, buscar) {
  const listas = abrirListas(obras);
  const { pagina } = listas;
  const criarElemento = () => ({ addEventListener(/** @type {string} */ tipo, /** @type {Function} */ acao) { Object.assign(this, { [tipo]: acao }); } });
  /** @type {Map<string, any>} */
  const elementos = new Map();
  const elemento = (/** @type {string} */ seletor) => elementos.get(seletor)
    ?? elementos.set(seletor, { ...criarElemento(), dataset: {}, elements: { termo: criarElemento(), pendente: criarElemento() } }).get(seletor);
  const detalhes = { miniatura: "", refeitos: 0, fundos: 0 };
  runInContext(codigoCapas, pagina);
  Object.assign(pagina, {
    abrirManutencao: {}, mensagemLeitura: { textContent: "" }, menuManutencao: { matches: () => menuAberto, querySelectorAll: () => [elemento("#revisar-capas")].filter((item) => !item.hidden) },
    document: { querySelector: elemento }, URL, AbortController, capasIndisponiveis: new Map(), importacaoAtual: 0, podeSalvar: true, importando: false, colecaoEmPrevia: null,
    detalhesObra: { querySelector: () => ({ replaceWith: (/** @type {string} */ nova) => { detalhes.miniatura = nova; } }) },
    renderizarDetalhes: () => { detalhes.refeitos += 1; }, atualizarFundo: () => { detalhes.fundos += 1; },
    miniaturaDaObra: (/** @type {Obra} */ obra) => obra.capa, verificarImagemDeCapa: async () => true, primeiroVolumeSemAmbiguidade: (/** @type {any[]} */ [edicao]) => edicao,
    buscarEdicoesDeCapa: async (/** @type {string} */ titulo) => buscar(titulo, pagina, elemento),
    editarObraSalva: (/** @type {string} */ id, /** @type {(obra: Obra) => void} */ editar) => {
      const salva = structuredClone(pagina.catalogo.find((/** @type {Obra} */ obra) => obra.id === id));
      editar(salva);
      return salva;
    },
  });
  pagina.seletorDeCapa = pagina.configurarSeletorDeCapa();
  return { ...listas, elemento, detalhes };
}

for (const menuAberto of [true, false]) test(`Preencher capas verificadas troca só a imagem, sem refazer cartões, botões nem detalhes; menu ${menuAberto ? "aberto" : "fechado"}`, async () => {
  const [a, b] = [porVolume("2", { id: "a", titulo: "Ensaio A" }), porVolume("12", { id: "b", titulo: "Ensaio B" })];
  const [capaA, capaB] = [1, 2].map((numero) => `https://covers.openlibrary.org/b/id/${numero}-M.jpg?default=false`);
  /** @type {string[]} */
  const noMenu = [];
  const { pagina, entradas, cartoes, elemento, detalhes } = abrirPreenchimento([a, b], menuAberto, (titulo, { abrirManutencao }, noItem) => {
    noMenu.push(abrirManutencao.textContent, noItem("#revisar-capas span").textContent, noItem("#preencher-capas span").textContent);
    assert.equal(noItem("#preencher-capas small").hidden, true, "A explicação de preencher não vale para parar.");
    return [{ imagem: titulo === "Ensaio A" ? capaA : capaB, volume: 1 }];
  });
  pagina.atualizarObraVisivel({ ...b, situacaoPessoal: "Já li" }, true);
  const antes = [...entradas(), ...cartoes()];
  Object.assign(pagina, { obraAberta: a, abertosPelaLeitura: true, origemDetalhes: cartoes()[0].firstElementChild });
  detalhes.fundos = 0;
  await elemento("#preencher-capas").click();
  assert.match(elemento("#progresso-capas").textContent, /^Capas de volume 1 preenchidas: 2\. Títulos ainda pendentes: 0\.$/);
  assert.equal(pagina.mensagemLeitura.textContent, menuAberto ? "" : elemento("#progresso-capas").textContent, "Com o menu fechado, o fim da busca aparece no catálogo.");
  assert.deepEqual(detalhes, { miniatura: capaA, refeitos: 0, fundos: 2 });
  assert.deepEqual(noMenu, ["Manutenção (2)", "Revisar capas pendentes (2)", "Parar busca de capas", "Manutenção (1)", "Revisar capas pendentes (1)", "Parar busca de capas"], "Os números acompanham a busca.");
  assert.deepEqual([pagina.abrirManutencao.textContent, elemento("#preencher-capas span").textContent, elemento("#preencher-capas").hidden], ["Manutenção", "Preencher capas verificadas", true]);
  assert.equal(elemento("#preencher-capas small").hidden, false);
  const depois = [...entradas(), ...cartoes()];
  assert.ok(depois.length === 4 && depois.every((item, indice) => item === antes[indice]), "Refazer um cartão apagaria o Desfazer e o foco dele.");
  assert.deepEqual(depois.map((item) => item.miniatura), [capaA, capaB, capaA, capaB]);
  assert.deepEqual(depois.map((item) => item.obra.capa), [capaA, capaB, capaA, capaB], "Os botões abrem a obra já com a capa.");
  assert.equal(pagina.origemDetalhes, cartoes()[0].firstElementChild, "Ao fechar a janela, o foco ainda tem para onde voltar.");
});

test("busca de capas interrompida", async (t) => {
  const obras = [porVolume("2", { id: "a", titulo: "Ensaio A" }), porVolume("3", { id: "b", titulo: "Ensaio B" })];
  await t.test("DEF-17: outra coleção no meio da busca não perde o aviso dela", async () => {
    const { pagina, elemento } = abrirPreenchimento(obras, false, (_titulo, naPagina) => {
      naPagina.importacaoAtual += 1;
      naPagina.mensagemLeitura.textContent = "Backup restaurado neste navegador.";
      return [];
    });
    await elemento("#preencher-capas").click();
    assert.equal(pagina.mensagemLeitura.textContent, "Backup restaurado neste navegador.");
    assert.equal(elemento("#progresso-capas").textContent, "Busca de capas interrompida pela importação ou pela restauração.", "A contagem seria de outra coleção.");
  });
  await t.test("pela pessoa, com o resumo do que faltou", async () => {
    const { elemento } = abrirPreenchimento(obras, true, (_titulo, _pagina, noItem) => { noItem("#preencher-capas").click(); return []; });
    await elemento("#preencher-capas").click();
    assert.equal(elemento("#progresso-capas").textContent, "Capas de volume 1 preenchidas: 0. Títulos ainda pendentes: 2. Consultas não concluídas: 2. Busca interrompida.");
  });
});

test("fora do cartão, a obra começada entra em Continuar lendo e a terminada sai", () => {
  const [a, b, c] = [porVolume("2", { id: "a" }), porVolume("12", { id: "b" }), porVolume("1", { id: "c", situacao: "Próximos" })];
  const { pagina, nosCartoes } = abrirListas([a, b, c]);
  assert.equal(nosCartoes(), "a,b");
  pagina.atualizarObraVisivel({ ...b, situacaoPessoal: "Já li" });
  assert.equal(nosCartoes(), "a");
  pagina.atualizarObraVisivel({ ...c, situacaoPessoal: "Lendo" });
  assert.equal(nosCartoes(), "a,c");
});

test("ao fechar a janela aberta pelo cartão, o foco volta para ele, mesmo depois de terminar e desfazer", () => {
  const [a, b] = [porVolume("2", { id: "a" }), porVolume("12", { id: "b" })];
  const { pagina, cartoes } = abrirListas([a, b]);
  Object.assign(pagina, { obraAberta: b, abertosPelaLeitura: true, origemDetalhes: cartoes()[1].firstElementChild });
  pagina.atualizarObraVisivel({ ...b, progresso: { unidade: "volume", valor: "11" } });
  const origem = () => [pagina.origemDetalhes.onde, pagina.origemDetalhes.id];
  assert.deepEqual(origem(), ["cartão", "b"]);
  assert.equal(pagina.origemDetalhes, cartoes()[1].firstElementChild, "O cartão foi refeito; o foco vai para o novo.");
  pagina.atualizarObraVisivel({ ...b, situacaoPessoal: "Já li" });
  assert.deepEqual(origem(), ["catálogo", "b"], "Sem cartão, resta a obra no catálogo.");
  pagina.atualizarObraVisivel(b);
  assert.deepEqual(origem(), ["cartão", "b"]);
  assert.equal(pagina.rolagem, 0, "O catálogo desce quando o cartão volta, mas quem está nas leituras não sai do lugar.");
});

test("CA-39: a janela aberta pela faixa acompanha a obra: começada, o foco volta para o cartão; desfeita, para a faixa", () => {
  const [a, b] = ["a", "b"].map((id) => porVolume("1", { id, situacao: "Próximos", progresso: undefined }));
  const { pagina, sugestoes, nosCartoes } = abrirListas([a, b]);
  Object.assign(pagina, { obraAberta: b, abertosPelaLeitura: true, origemDetalhes: sugestoes()[1].firstElementChild });
  const origem = () => [pagina.origemDetalhes.onde, pagina.origemDetalhes.id];
  pagina.atualizarObraVisivel({ ...b, generos: "Drama" });
  assert.deepEqual(origem(), ["faixa", "b"]);
  pagina.atualizarObraVisivel({ ...b, situacaoPessoal: "Lendo" });
  assert.deepEqual([sugestoes().map((item) => item.dataset.id), nosCartoes(), origem()], [["a"], "b", ["cartão", "b"]]);
  pagina.atualizarObraVisivel(b);
  assert.deepEqual([sugestoes().map((item) => item.dataset.id), nosCartoes(), origem()], [["a", "b"], "", ["faixa", "b"]]);
});

test("CA-39: a faixa não é refeita à toa, e quem está nela não perde o foco", () => {
  const [lendo, a, b] = [porVolume("2", { id: "l" }), ...["a", "b"].map((id) => porVolume("1", { id, situacao: "Próximos", progresso: undefined }))];
  const { pagina, sugestoes } = abrirListas([lendo, a, b]);
  const antes = [...sugestoes()];
  pagina.conferidor.refazer = () => {};
  pagina.atualizarObraVisivel({ ...lendo, progresso: { unidade: "volume", valor: "3" } }, true);
  pagina.atualizarObraVisivel({ ...a, inicioPessoal: "2026-01-02" });
  assert.ok(sugestoes().every((item, indice) => item === antes[indice]), "Trocar os botões no meio de um toque faria o toque se perder.");
  pagina.document.activeElement = sugestoes()[1].firstElementChild;
  pagina.atualizarObraVisivel({ ...a, titulo: "Outro" });
  assert.ok(sugestoes()[1] !== antes[1] && pagina.document.activeElement === sugestoes()[1].firstElementChild);
});

test("CA-38: com outra nota, a obra muda de lugar no catálogo, e a página acompanha quem a abriu por ali", () => {
  const abrir = () => {
    const obras = [9, 7, 5].map((nota, indice) => ({ ...porVolume("12", { id: "abc"[indice], situacao: "Já li" }), nota }));
    const listas = abrirListas(obras);
    listas.pagina.ordenarPor.value = "nota";
    return { ...listas, obras, ordem: () => listas.entradas().map((item) => item.dataset.id).join("") };
  };
  const peloCatalogo = abrir();
  const { pagina, entradas, obras } = peloCatalogo;
  Object.assign(pagina, { obraAberta: obras[2], origemDetalhes: entradas()[2].firstElementChild });
  pagina.atualizarObraVisivel({ ...obras[2], nota: 10 });
  assert.deepEqual([peloCatalogo.ordem(), pagina.rolagem], ["cab", -400], "A obra subiu duas linhas; a rolagem também.");
  assert.equal(pagina.origemDetalhes, entradas()[0].firstElementChild);
  const peloCartao = abrir();
  peloCartao.pagina.atualizarObraVisivel({ ...peloCartao.obras[2], nota: 10 });
  assert.deepEqual([peloCartao.ordem(), peloCartao.pagina.rolagem], ["cab", 0], "Fora do catálogo, a página não rola.");
  peloCartao.pagina.ordenarPor.value = "recentes";
  peloCartao.pagina.ordenarCatalogo();
  assert.equal(peloCartao.ordem(), "cba");
  peloCartao.pagina.ordenarPor.value = "";
  peloCartao.pagina.ordenarCatalogo();
  assert.equal(peloCartao.ordem(), "abc", "A obra editada guarda a posição dela na coleção.");
  const filtrada = abrir();
  Object.assign(filtrada.pagina, { obraAberta: filtrada.obras[2], origemDetalhes: filtrada.entradas()[2].firstElementChild });
  filtrada.entradas()[2].hidden = true;
  filtrada.pagina.atualizarObraVisivel({ ...filtrada.obras[2], nota: 10 });
  assert.equal(filtrada.pagina.rolagem, 0, "Uma obra escondida pelo filtro não tem altura para manter.");
  const saiu = abrir();
  Object.assign(saiu.pagina, { obraAberta: saiu.obras[2], origemDetalhes: saiu.entradas()[2].firstElementChild, atualizarCatalogo: () => { saiu.entradas()[0].hidden = true; } });
  saiu.pagina.atualizarObraVisivel({ ...saiu.obras[2], nota: 10 });
  assert.deepEqual([saiu.ordem(), saiu.pagina.rolagem], ["cab", 0], "Nem a que o filtro escondeu por causa da edição.");
});

test("um total que chega depois troca os passos sem perder o foco nem o toque", async (t) => {
  /** @param {string[]} antes @param {string[]} depois @param {string} [foco] botão em uso @returns {{passos: any[], antigos: any[], focado: string}} */
  const atualizar = (antes, depois, foco) => {
    const pagina = carregarApp();
    /** @type {{passos: any[], antigos: any[], focado: string}} */
    const tela = { passos: [], antigos: [], focado: "" };
    const criar = (/** @type {string} */ textContent) => {
      const botao = { textContent, remove: () => { tela.passos = tela.passos.filter((item) => item !== botao); }, focus: () => { tela.focado = textContent; } };
      return botao;
    };
    tela.passos = antes.map(criar);
    tela.antigos = [...tela.passos];
    pagina.document = { activeElement: tela.passos.find((botao) => botao.textContent === foco) };
    const lugar = { querySelectorAll: () => tela.passos, prepend: (/** @type {any[]} */ ...novos) => { tela.passos = [...novos, ...tela.passos]; } };
    pagina.refazerPassos(lugar, depois.map(criar), criar("título"));
    assert.deepEqual(tela.passos.map((botao) => botao.textContent), depois);
    return tela;
  };
  await t.test("o +1 em uso continua o mesmo se nada mudou", () => {
    const { passos, antigos, focado } = atualizar(["+1 capítulo"], ["+1 capítulo"], "+1 capítulo");
    assert.ok(passos[0] === antigos[0] && focado === "");
  });
  await t.test("chegou ao total: sai o +1, entra Terminei, e o foco vai para o título", () => {
    assert.equal(atualizar(["+1 capítulo"], ["Terminei"], "+1 capítulo").focado, "título");
  });
  await t.test("o foco segue no +1 se ele continua valendo", () => {
    assert.equal(atualizar(["+1 volume"], ["+1 volume", "Terminei"], "+1 volume").focado, "+1 volume");
  });
  await t.test("fora do foco, os botões são refeitos, porque o progresso pode ser outro", () => {
    const { passos, antigos, focado } = atualizar(["+1 capítulo"], ["+1 capítulo"]);
    assert.ok(passos[0] !== antigos[0] && focado === "");
  });
});

test("detalhes abertos fora do catálogo ficam em janela também no computador", async (t) => {
  /** @type {[string, boolean, string, boolean][]} nome, tela compacta, lugar do botão usado e janela esperada */
  const casos = [
    ["computador, pela faixa", false, "#sugestoes", true], ["celular, pela faixa", true, "#sugestoes", true],
    ["computador, pelo cartão", false, ".leitura-atual", true], ["computador, pelo menu Manutenção", false, ".topo", true], ["computador, pelo catálogo", false, "#titulos", false],
    ["celular, pelo cartão", true, ".leitura-atual", true], ["celular, pelo catálogo", true, "#titulos", true],
  ];
  for (const [nome, compacta, lugar, janela] of casos) {
    await t.test(nome, () => {
      const pagina = carregarApp();
      const criarLugar = () => ({ hidden: true, open: false, conteudo: null, append(/** @type {any} */ item) { this.conteudo = item; }, showModal() { this.open = true; }, close() { this.open = false; } });
      const [detalhesDesktop, detalhesCelular, detalhesObra] = [criarLugar(), criarLugar(), { querySelector: () => ({ focus() {} }) }];
      Object.assign(pagina, { telaCompacta: { matches: compacta }, titulos: { children: [] }, renderizarDetalhes() {}, detalhesDesktop, detalhesCelular, detalhesObra, janelaEditar: { continuarNaFrente: (/** @type {() => void} */ abrir) => abrir() } });
      pagina.abrirDetalhes({}, { closest: (/** @type {string} */ seletor) => (seletor === lugar ? {} : null), getBoundingClientRect: () => ({ top: 0 }) });
      assert.deepEqual([detalhesCelular.open, detalhesDesktop.hidden], [janela, janela]);
      assert.equal((janela ? detalhesCelular : detalhesDesktop).conteudo, detalhesObra);
      assert.equal(pagina.abertosPelaLeitura, [".leitura-atual", "#sugestoes"].includes(lugar), "Do cartão ou da faixa, volta-se às leituras.");
    });
  }
});

test("CA-32: a capa usada fica na mesma altura da tela ao abrir e ao fechar os detalhes ao lado", async (t) => {
  /**
   * Página com uma capa na linha de cima quando os detalhes estão fechados e mais embaixo quando estão ao lado.
   * @param {number} [fim] até onde a página rola com os detalhes ao lado
   */
  const abrirPagina = (fim = 9000) => {
    const pagina = carregarApp();
    const tela = { rolagem: 1000, foco: "" };
    const detalhesDesktop = { hidden: true, append() {} };
    const capa = {
      isConnected: true, focus: () => { tela.foco = "capa"; }, closest: (/** @type {string} */ seletor) => (seletor === "#titulos" ? {} : null),
      getBoundingClientRect: () => ({ top: (detalhesDesktop.hidden ? 1225 : 1984) - tela.rolagem }),
    };
    Object.assign(pagina, {
      alturasAoAbrir: [0, 0], detalhesDesktop, detalhesCelular: { open: false }, detalhesObra: { replaceChildren() {}, querySelector: () => ({ focus() {} }) }, telaCompacta: { matches: false },
      titulos: { children: [], querySelectorAll: () => [] }, renderizarDetalhes() {}, buscaTitulo: { focus: () => { tela.foco = "busca"; } }, origemDetalhes: null,
      scrollBy: (/** @type {{top: number, behavior: string}} */ { top, behavior }) => {
        assert.equal(behavior, "instant");
        tela.rolagem = Math.min(tela.rolagem + top, detalhesDesktop.hidden ? 9000 : fim);
      },
    });
    return { pagina, tela, capa, altura: () => capa.getBoundingClientRect().top };
  };
  await t.test("no meio do catálogo", () => {
    const { pagina, tela, capa, altura } = abrirPagina();
    pagina.abrirDetalhes({}, capa);
    assert.deepEqual([altura(), tela.rolagem], [225, 1759]);
    pagina.fecharDetalhes();
    assert.deepEqual([altura(), tela.rolagem, tela.foco], [225, 1000, "capa"]);
  });
  await t.test("no fim da página, onde não dá para rolar tudo, fechar ainda volta ao ponto de antes", () => {
    const { pagina, tela, capa, altura } = abrirPagina(1500);
    pagina.abrirDetalhes({}, capa);
    assert.deepEqual([altura(), tela.rolagem], [484, 1500]);
    pagina.fecharDetalhes();
    assert.deepEqual([altura(), tela.rolagem], [225, 1000]);
  });
  await t.test("quem rolou com os detalhes abertos continua onde está", () => {
    const { pagina, tela, capa, altura } = abrirPagina(1500);
    pagina.abrirDetalhes({}, capa);
    tela.rolagem = 1400;
    pagina.fecharDetalhes();
    assert.deepEqual([altura(), tela.rolagem], [584, 641]);
  });
  await t.test("capa escondida por um filtro, ou coleção trocada, não mexe na rolagem", () => {
    const filtrada = abrirPagina();
    filtrada.pagina.abrirDetalhes({}, filtrada.capa);
    filtrada.capa.closest = () => ({});
    filtrada.pagina.fecharDetalhes();
    assert.deepEqual([filtrada.tela.rolagem, filtrada.tela.foco], [1759, "busca"]);
    const trocada = abrirPagina();
    trocada.pagina.abrirDetalhes({}, trocada.capa);
    trocada.pagina.fecharDetalhes(false);
    assert.deepEqual([trocada.tela.rolagem, trocada.tela.foco], [1759, ""]);
  });
});

test("CA-05: coleções e backups das versões 1 e 2 continuam aceitos", async (t) => {
  const colecoes = [
    { versao: 1, arquivo: "ficticia.xlsx", mangas: [porVolume("2"), porCapitulo("30")] },
    { versao: 2, arquivo: "", mangas: [porVolume("2", { id: "a" }), porCapitulo("30", { id: "b" })] },
  ];
  for (const colecao of colecoes) {
    await t.test(`versão ${colecao.versao}`, () => {
      const original = JSON.stringify(colecao);
      const restaurada = app.lerBackup(JSON.stringify({ formato: "manga-backlog:backup", versao: 1, colecao }));
      assert.equal(JSON.stringify(restaurada), original);
      const pronta = app.validarColecao(colecao.versao === 1 ? app.adicionarIdentificadores(restaurada) : restaurada);
      assert.equal(pronta.versao, 2);
      assert.equal(new Set(pronta.mangas.map((/** @type {Obra} */ obra) => obra.id)).size, 2);
      assert.equal(pronta.mangas.map((/** @type {Obra} */ obra) => cartao(obra)[0]).join(), "Faltam 10 volumes,Faltam 90 capítulos");
    });
  }
});
