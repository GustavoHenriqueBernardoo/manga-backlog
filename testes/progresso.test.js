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

/** @param {string} nome @returns {string} */
function constanteDoApp(nome) {
  const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
  assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
  return trecho[0];
}

// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const constantes = ["publicacoes", "unidadesProgresso", "situacoesLeitura", "formatoBackup"].map(constanteDoApp);
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];
/** @type {Record<string, any>} */
const app = createContext({ crypto });
runInContext([...constantes, ...funcoes].join("\n"), app);

/** @param {string} valor @param {Obra} [dados] @returns {Obra} obra de 12 volumes e 120 capítulos, lida por volume e com tempo confirmado */
const porVolume = (valor, dados) => ({
  titulo: "Ensaio", situacao: "Lendo", publicacao: "Complete", volumes: "12", capitulos: "120", tempo: "24–30 h",
  progresso: { unidade: "volume", valor }, totaisParaCalculo: { volume: { total: 12, tempoMesmoEscopo: true } }, ...dados,
});

/** @param {string} valor @param {Obra} [dados] @returns {Obra} a mesma obra, lida por capítulo e sem ajuste manual */
const porCapitulo = (valor, dados) => porVolume(valor, { progresso: { unidade: "capitulo", valor }, totaisParaCalculo: undefined, ...dados });

/** @param {Obra} obra @returns {string[]} linhas do cartão; "[Confirmar tempo]" indica o atalho */
function cartao(obra) {
  const antes = JSON.stringify(obra);
  const { quantidades, tempos, confirmarTempo } = app.restanteDaLeitura(obra);
  assert.equal(JSON.stringify(obra), antes, "O cartão não pode alterar a obra.");
  return [...quantidades, ...tempos, ...(confirmarTempo ? ["[Confirmar tempo]"] : [])];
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

test("tempo só é estimado quando cobre o mesmo total", (t) => conferirCartoes(t, [
  ["volumes sem confirmação mostram o atalho", porVolume("2", { totaisParaCalculo: undefined }),
    ["Faltam 10 volumes", "≈ 100 capítulos", "Falta confirmar se o tempo total (24–30 h) cobre os 12 volumes.", "[Confirmar tempo]"]],
  ["total manual de capítulos sem confirmação também",
    porCapitulo("30", { capitulos: "~130", volumes: "", totaisParaCalculo: { capitulo: { total: 130, tempoMesmoEscopo: false } } }),
    ["Faltam 100 capítulos", "Falta confirmar se o tempo total (24–30 h) cobre os 130 capítulos.", "[Confirmar tempo]"]],
  ["sem tempo cadastrado, nem estimativa nem atalho", porVolume("2", { tempo: "", totaisParaCalculo: undefined }), ["Faltam 10 volumes", "≈ 100 capítulos"]],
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
  ["concluída sem confirmação não pede confirmação", porVolume("12", { totaisParaCalculo: undefined }), ["Nenhuma unidade restante."]],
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
  const semConfirmar = app.dadosDeProgresso(porVolume("2", { totaisParaCalculo: undefined }));
  assert.equal(semConfirmar.tempo, "");
  assert.equal(semConfirmar.motivoTempo, "Para estimar o tempo, confirme no editor que o tempo total cobre as mesmas unidades.");
});

/**
 * Aciona o "+1" numa página simulada, com o salvamento do próprio app.
 * @param {{nosDetalhes?: boolean, falha?: boolean, cartaoSumiu?: boolean}} [situacao]
 */
function avancar({ nosDetalhes = false, falha = false, cartaoSumiu = false } = {}) {
  /** @type {Record<string, any>} */
  const pagina = createContext({ crypto });
  runInContext([...constantes, ...funcoes].join("\n"), pagina);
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
