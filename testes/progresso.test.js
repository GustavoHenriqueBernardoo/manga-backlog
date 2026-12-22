// @ts-check
"use strict";

// Testes do progresso e dos cartões de "Continuar lendo", com obras fictícias.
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
 */

const codigoApp = readFileSync(join(__dirname, "..", "app.js"), "utf8");
const codigoContagens = readFileSync(join(__dirname, "..", "contagens.js"), "utf8");
const pagina = readFileSync(join(__dirname, "..", "index.html"), "utf8");

/** @param {string} nome @returns {string} */
function constanteDoApp(nome) {
  const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
  assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
  return trecho[0];
}

// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const constantes = ["publicacoes", "unidadesProgresso", "situacoesLeitura", "formatoBackup"].map(constanteDoApp);
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];

/** @returns {Record<string, any>} ambiente novo, com os dois arquivos carregados em separado, como na página */
function carregarApp() {
  const contexto = createContext({ crypto });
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
    const estado = { textContent: "" };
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
    criarBotao: (/** @type {string} */ _texto, /** @type {Function} */ acao) => ({ acao, dataset: {} }),
  });
  pagina.criarAvancoRapido(obra).acao({ currentTarget: { closest: () => (nosDetalhes ? null : antigo) } });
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
