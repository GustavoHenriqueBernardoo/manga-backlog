// @ts-check
"use strict";

// Testes da janela Editar: o que muda na obra, o que fica como estava, as contas, "Desfazer" e a própria janela, com obras fictícias.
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
const constantes = ["publicacoes", "situacoesLeitura", "rotulosDeLeitura", "unidadesProgresso", "formatoBackup", "camposDaLeitura", "camposDaObra", "rotulosDaEdicao"]
  .map((nome) => {
    const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
    assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
    return trecho[0];
  });
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];

/** @param {Dados} [dados] @returns {Dados} ambiente novo, com os arquivos do app */
function carregarApp(dados) {
  const contexto = createContext({ URL, crypto, structuredClone, performance: { now: () => 0 }, ultimoToque: -1000, abertosEm: -1000, ...dados });
  for (const codigo of [codigoCapas, codigoContagens, [...constantes, ...funcoes].join("\n")]) runInContext(codigo, contexto);
  return contexto;
}

const app = carregarApp();
/** @template T @param {T} valor @returns {T} cópia como a coleção a guardaria, sem o que não tem valor */
const gravar = (valor) => JSON.parse(JSON.stringify(valor));

const ficha = { consultadaEm: "2026-12-01T00:00:00.000Z", pagina: "Ensaio", autores: ["Autora"], arte: [], revistas: ["Revista"], resumo: null };
const semFontes = { pagina: null, completa: null, japoneses: null, americanos: null, livros: null, ultimoCapitulo: null, kitsuVolumes: null, kitsuCapitulos: null };
const completa = { ...semFontes, pagina: "Ensaio", completa: true, japoneses: 27, americanos: 27, ultimoCapitulo: 116, kitsuVolumes: 27, kitsuCapitulos: 116 };
const consultadaEm = "2026-12-01T00:00:00.000Z";

/** @param {Dados} [dados] @returns {Dados} obra completa de 27 volumes e 116 capítulos, no capítulo 58, com textos escritos como numa planilha */
const obra = (dados) => ({
  id: "a", titulo: "Ensaio", generos: "Aventura", situacao: "Lendo", publicacao: "✅ Complete", volumes: "27", capitulos: "116", tempo: "18-22 h",
  inicio: "10/01/2026", conclusao: "", progresso: { unidade: "capitulo", valor: "58" }, capa: "https://media.kitsu.app/manga/1/capa.jpeg", ...dados,
});

/** @param {Dados} manga @param {Dados} [contagens] @returns {Dados} a mesma obra, já conferida */
const conferida = (manga, contagens = completa) => gravar({ ...manga, conferencia: app.conferirObra(manga, contagens, consultadaEm) });

/**
 * Edita a obra como a janela faria.
 * @param {Dados} manga @param {Record<string, string>} digitado só os campos em que a pessoa mexeu
 * @returns {{obra: Dados, mudou: Dados, mudancas: Dados, motivo?: string, campo?: string}} `mudou` traz os campos gravados que ficaram diferentes
 */
function editar(manga, digitado) {
  const antes = app.valoresParaEditar(manga);
  const { mudancas, motivo, campo } = app.lerEdicao(antes, { ...antes, ...digitado });
  const salva = gravar(manga);
  app.aplicarEdicao(salva, mudancas);
  const editada = gravar(salva);
  app.validarColecao({ versao: 2, arquivo: "", mangas: [editada] });
  const campos = new Set([...Object.keys(manga), ...Object.keys(editada)]);
  const mudou = [...campos].filter((nome) => JSON.stringify(manga[nome]) !== JSON.stringify(editada[nome])).map((nome) => [nome, editada[nome]]);
  return { obra: editada, mudou: Object.fromEntries(mudou), mudancas: gravar(mudancas), motivo, campo };
}

/** @param {Dados} manga @param {string} unidade @returns {unknown[]} total em uso, marca, edição e se foi escolha da pessoa */
function emUso(manga, unidade) {
  const { edicao = "", escolhido = false } = app.contagemEmVigor(manga, unidade) ?? {};
  return [app.totalParaCalculo(manga, unidade), app.marcaDaContagem(manga, unidade), edicao, escolhido];
}

test("CA-27: abrir e salvar sem tocar em nada não muda nada, em qualquer formato que a coleção aceite", () => {
  const formatos = {
    titulo: ["Ensaio", " Ensaio com espaços ", "Ensaio\nem duas linhas"],
    publicacao: ["✅ Complete", "Em hiato", "Cancelled", "", null],
    volumes: ["27", "42+", "~65", "22 + 2 especiais", "", null], capitulos: ["116", "419+", "249 + 5 extras", "", null],
    tempo: ["18-22 h", "~35 h", "2.5 h", "35h", "0 h", "umas 30 horas", "", null], inicio: ["10/01/2026", "faz tempo", ""], conclusao: ["02/03/2025", "nunca", ""],
    generos: ["Aventura, Drama ", "", null], situacaoPessoal: ["Já li", "Lendo", undefined], inicioPessoal: ["2026-02-03", null, undefined],
    conclusaoPessoal: ["2026-05-06", null, undefined], progresso: [{ unidade: "volume", valor: "3" }, { unidade: "capitulo", valor: "12.5" }, undefined],
    totaisParaCalculo: [{ volume: { total: 12, tempoMesmoEscopo: true } }, {}, undefined],
    nota: [0, 8.5, 10, null, undefined], anotacoes: ["Uma linha", "Duas\n\n  linhas", "Com sobra no fim \n", "", null, undefined],
  };
  for (const [campo, valores] of Object.entries(formatos)) {
    for (const valor of valores) {
      for (const manga of [obra({ [campo]: valor }), conferida(obra({ [campo]: valor }))].map(gravar)) {
        const { mudou, mudancas } = editar(manga, {});
        assert.deepEqual([mudou, mudancas], [{}, {}], `${campo}: ${JSON.stringify(valor)}`);
        const comEspacos = Object.fromEntries(Object.entries(app.valoresParaEditar(manga)).map(([nome, texto]) => [nome, /^(unidade|situacao|inicio|conclusao|publicacao|anotacoes)$/.test(nome) ? texto : ` ${texto} `]));
        assert.deepEqual(editar(manga, comEspacos).mudou, {}, `${campo}: ${JSON.stringify(valor)}, com espaços nas pontas`);
      }
    }
  }
});

test("a janela mostra o tempo sem o \"h\" e com vírgula, e um texto que ela não entende aparece como está", () => {
  const mostrados = ["18-22 h", "~35 h", "2.5 h", "umas 30 horas", "1.5 dias", "", null].map((tempo) => app.valoresParaEditar(obra({ tempo })).tempo);
  assert.deepEqual(mostrados, ["18-22", "~35", "2,5", "umas 30 horas", "1.5 dias", "", ""]);
});

test("CA-27: cada campo muda só o que é dele", async (t) => {
  const semProgresso = gravar(obra({ progresso: undefined }));
  /** @type {[string, Dados, Record<string, string>, Dados][]} nome, obra, o que foi digitado e o que muda na coleção */
  const casos = [
    ["último lido", obra(), { valor: "75" }, { progresso: { unidade: "capitulo", valor: "75" } }],
    ["capítulo com vírgula", obra(), { valor: " 12,5 " }, { progresso: { unidade: "capitulo", valor: "12.5" } }],
    ["outra unidade", obra(), { unidade: "volume", valor: "14" }, { progresso: { unidade: "volume", valor: "14" } }],
    ["último lido em branco tira o progresso", obra(), { valor: "" }, { progresso: undefined }],
    ["primeiro progresso", semProgresso, { valor: "1" }, { progresso: { unidade: "capitulo", valor: "1" } }],
    ["trocar a unidade de quem ainda não tem progresso", semProgresso, { unidade: "volume" }, {}],
    ["situação", obra(), { situacao: "Prioridade" }, { situacaoPessoal: "Prioridade" }],
    ["data de início", obra(), { inicio: "2026-02-03" }, { inicioPessoal: "2026-02-03" }],
    ["data de início apagada", obra(), { inicio: "" }, { inicioPessoal: null }],
    ["nota", obra(), { nota: " 8,5 " }, { nota: 8.5 }],
    ["nota com ponto, trocada", obra({ nota: 7 }), { nota: "9.5" }, { nota: 9.5 }],
    ["nota zero, que não é o mesmo que ficar sem nota", obra(), { nota: "0" }, { nota: 0 }],
    ["nota apagada", obra({ nota: 0 }), { nota: "" }, { nota: undefined }],
    ["anotações, com as linhas e os recuos como escritos", obra(), { anotacoes: "  Primeira\n\n\tsegunda <b>linha</b>\n \n" }, { anotacoes: "  Primeira\n\n\tsegunda <b>linha</b>" }],
    ["só o recuo das anotações", obra({ anotacoes: "Um" }), { anotacoes: "  Um" }, { anotacoes: "  Um" }],
    ["anotações apagadas", obra({ anotacoes: "Um" }), { anotacoes: " \n " }, { anotacoes: undefined }],
    ["anotações só com espaços, onde não havia nenhuma", obra(), { anotacoes: " \n " }, {}],
    ["gênero", obra(), { generos: " Drama " }, { generos: "Drama" }],
    ["publicação", obra(), { publicacao: "Ongoing" }, { publicacao: "Ongoing" }],
    ["publicação sem informação", obra(), { publicacao: "" }, { publicacao: "" }],
    ["volumes, numa obra que ainda vai ser conferida", obra(), { volumes: "30" }, { volumes: "30", numerosDigitados: ["volume"] }],
    ["volumes e capítulos juntos, antes da conferência", obra(), { volumes: "30", capitulos: "300" }, { volumes: "30", capitulos: "300", numerosDigitados: ["capitulo", "volume"] }],
    ["volumes sem número exato, no lugar de um digitado antes", obra({ numerosDigitados: ["volume", "capitulo"] }), { volumes: "30+" }, { volumes: "30+", numerosDigitados: ["capitulo"] }],
    ["capítulos sem número exato", obra(), { capitulos: "120+" }, { capitulos: "120+" }],
    ["tempo", obra(), { tempo: "20" }, { tempo: "20 h" }],
    ["tempo apagado", obra(), { tempo: "" }, { tempo: "" }],
    ["total manual", obra(), { totalVolumes: "15" }, { totaisParaCalculo: { volume: { total: 15, tempoMesmoEscopo: false } } }],
    ["total manual retirado", obra({ totaisParaCalculo: { volume: { total: 15, tempoMesmoEscopo: false }, capitulo: { total: 99, tempoMesmoEscopo: true } } }), { totalVolumes: "" },
      { totaisParaCalculo: { capitulo: { total: 99, tempoMesmoEscopo: true } } }],
    ["os dois totais manuais", obra(), { totalVolumes: "15", totalCapitulos: "150" }, { totaisParaCalculo: { volume: { total: 15, tempoMesmoEscopo: false }, capitulo: { total: 150, tempoMesmoEscopo: false } } }],
    ["vários de uma vez", obra(), { valor: "60", titulo: "Outro", tempo: "2,5" }, { progresso: { unidade: "capitulo", valor: "60" }, titulo: "Outro", tempo: "2,5 h" }],
    ["ponto de milhar, como o app escreve", obra(), { valor: "1.150", capitulos: "1.202", volumes: "~1.100+", totalCapitulos: "1.203" },
      { progresso: { unidade: "capitulo", valor: "1150" }, capitulos: "1202", volumes: "~1100+", numerosDigitados: ["capitulo"], totaisParaCalculo: { capitulo: { total: 1203, tempoMesmoEscopo: false } } }],
    ["ponto decimal continua decimal", obra(), { valor: "12.5" }, { progresso: { unidade: "capitulo", valor: "12.5" } }],
    ["milhar e decimal", obra(), { valor: "1.150,5" }, { progresso: { unidade: "capitulo", valor: "1150.5" } }],
  ];
  for (const [nome, manga, digitado, esperado] of casos) {
    await t.test(nome, () => {
      const { mudou, mudancas, motivo } = editar(manga, digitado);
      assert.deepEqual([mudou, motivo], [esperado, undefined]);
      assert.equal(Object.keys(mudancas).length > 0, Object.keys(esperado).length > 0, "Sem mudança de verdade, não há o que gravar.");
    });
  }
});

test("o tempo aceita um número ou uma faixa, e guarda no formato de sempre", async (t) => {
  /** @type {[string, string | null][]} */
  const casos = [
    ["20", "20 h"], ["2,5", "2,5 h"], ["2.5 h", "2.5 h"], ["18-22", "18-22 h"], ["18 – 22", "18 – 22 h"], ["18 a 22 horas", "18–22 h"], ["18 até 22", "18–22 h"],
    ["~35 h", "~35 h"], ["", ""], ["  ", ""], ["22-18", null], ["vinte", null], ["20 min", null], ["-5", null], ["18-", null], ["1e3", null],
  ];
  for (const [digitado, guardado] of casos) {
    await t.test(JSON.stringify(digitado), () => {
      assert.equal(app.lerTempoDigitado(digitado), guardado);
      if (guardado) assert.ok(app.lerFaixaDeHoras(guardado), "As contas precisam entender o que foi guardado.");
    });
  }
});

test("CA-35: a nota vai de 0 a 10, com meio ponto, e aparece com vírgula", async (t) => {
  /** @type {[string, number | null][]} */
  const casos = [
    ["0", 0], ["0,5", 0.5], ["8", 8], ["8,5", 8.5], ["8.5", 8.5], [" 10 ", 10], ["10,0", 10], ["08", 8], ["8,50", 8.5],
    ["", null], ["10,5", null], ["11", null], ["100", null], ["-1", null], ["8,3", null], ["8,25", null], ["8,", null], [",5", null], ["8 5", null], ["8/10", null], ["oito", null], ["1e1", null], ["Infinity", null],
  ];
  for (const [digitada, nota] of casos) await t.test(JSON.stringify(digitada), () => assert.equal(app.lerNota(digitada), nota));
  const todas = Array.from({ length: 21 }, (_, i) => i / 2);
  assert.deepEqual(todas.filter((nota) => app.lerNota(app.escreverNota(nota)) !== nota), [], "O que o app escreve, ele lê.");
  assert.deepEqual([0, 0.5, 8, 8.5, 10, null, undefined].map((nota) => app.escreverNota(nota)), ["0", "0,5", "8", "8,5", "10", "", ""]);
});

test("CA-27: com um campo inválido, nada é aplicado, e a janela sabe onde corrigir", async (t) => {
  /** @type {[string, Dados, Record<string, string>, string, RegExp][]} */
  const casos = [
    ["zero", obra(), { valor: "0" }, "valor", /capítulo maior que zero/],
    ["texto", obra(), { valor: "doze" }, "valor", /capítulo maior que zero/],
    ["volume fracionado", obra(), { unidade: "volume", valor: "2,5" }, "valor", /volume inteiro/],
    ["trocar para volume e deixar em branco", obra(), { unidade: "volume", valor: "" }, "valor", /último volume lido ou volte a contar por capítulo/],
    ["trocar para capítulo e deixar em branco", obra({ progresso: { unidade: "volume", valor: "3" } }), { unidade: "capitulo", valor: "" }, "valor", /último capítulo lido ou volte a contar por volume/],
    ["data que não existe", obra(), { inicio: "2026-02-31" }, "inicio", /^Confira a data de início\.$/],
    ["nota acima de dez", obra({ nota: 7 }), { nota: "11" }, "nota", /^Informe uma nota de 0 a 10, com meio ponto, como 8 ou 8,5\.$/],
    ["nota que não é de meio ponto", obra(), { nota: "8,3" }, "nota", /meio ponto/],
    ["título vazio", obra(), { titulo: "   " }, "titulo", /não esteja vazio/],
    ["tempo ilegível", obra(), { tempo: "muito" }, "tempo", /em horas/],
    ["total quebrado", obra(), { totalVolumes: "12,5" }, "totalVolumes", /total inteiro/],
    ["total zero", obra(), { totalCapitulos: "0" }, "totalCapitulos", /total inteiro/],
  ];
  for (const [nome, manga, digitado, campo, motivo] of casos) {
    await t.test(nome, () => {
      const resultado = editar(manga, { generos: "Outro", ...digitado });
      assert.deepEqual([resultado.mudou, resultado.campo], [{}, campo]);
      assert.match(resultado.motivo ?? "", motivo);
    });
  }
});

test("CA-28: mudar o título mantém capa, leitura e datas, e tira a conferência do título antigo", async (t) => {
  await t.test("o resto da obra não muda", () => {
    const manga = conferida(obra({ inicioPessoal: "2026-02-03", fonteCadastro: { provedor: "Kitsu", consultadaEm }, edicaoCapa: undefined }));
    assert.deepEqual(editar(manga, { titulo: " Ensaio certo " }).mudou, { titulo: "Ensaio certo", conferencia: undefined });
  });
  await t.test("CA-58: a ficha sai junto e volta com a conferência; sem título novo, ela fica", () => {
    const manga = conferida(obra({ ficha }));
    assert.deepEqual(editar(manga, { titulo: "Ensaio certo" }).mudou, { titulo: "Ensaio certo", conferencia: undefined, ficha: undefined });
    assert.deepEqual(editar(manga, { generos: "Drama" }).mudou, { generos: "Drama" });
  });
  await t.test("sem o resultado antigo, a obra volta para a fila", () => {
    const manga = conferida(obra());
    const daquiAUmAno = Date.parse(consultadaEm) + 365 * 24 * 60 * 60 * 1000;
    assert.equal(app.precisaConferir(manga, daquiAUmAno), false);
    assert.equal(app.precisaConferir(editar(manga, { titulo: "Outra" }).obra, daquiAUmAno), true);
  });
  await t.test("a capa que vem com o app continua, pela mesma edição no Open Library", () => {
    for (const [titulo, arquivo, edicao] of [["Death Note", "capas/death-note-vol-1.jpg", "OL8490509M"], ["Hunter x Hunter", "capas/hunter-x-hunter-vol-1.jpg", "OL8853031M"]]) {
      const manga = gravar(obra({ titulo, capa: undefined }));
      assert.equal(app.enderecoDaCapa(manga), arquivo);
      const { obra: nova } = editar(manga, { titulo: "Outro nome" });
      assert.match(nova.capa, /^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-M\.jpg\?default=false$/);
      assert.deepEqual([app.enderecoDaCapa(nova), nova.edicaoCapa.fonte], [nova.capa, `https://openlibrary.org/books/${edicao}`]);
      assert.match(nova.edicaoCapa.rotulo, /^Vol\. 1 · VIZ · Inglês · ISBN \d{13}$/);
    }
  });
  await t.test("uma capa escolhida pela pessoa não é trocada", () => {
    assert.deepEqual(editar(obra({ titulo: "Death Note" }), { titulo: "Outro nome" }).mudou, { titulo: "Outro nome" });
  });
  await t.test("outro jeito de escrever o mesmo título ainda acha a capa do app", () => {
    assert.deepEqual(editar(gravar(obra({ titulo: "Hunter x Hunter", capa: undefined })), { titulo: "Hunter × Hunter" }).mudou, { titulo: "Hunter × Hunter" });
  });
});

test("CA-29: o número digitado vale nas contas, e a marca nunca sobra do número anterior", async (t) => {
  const aberta = { ...completa, completa: false, japoneses: 116, americanos: 113, ultimoCapitulo: 1202, kitsuVolumes: null, kitsuCapitulos: null };
  const porVolume = (/** @type {string} */ valor, /** @type {Dados} */ dados = {}) => obra({ progresso: { unidade: "volume", valor }, ...dados });
  /** @type {[string, Dados, Record<string, string>, string, unknown[]][]} nome, obra, digitado, unidade e [total, marca, edição, escolhido] */
  const casos = [
    ["diferente das fontes: vale o meu, como escolha", conferida(obra()), { volumes: "30" }, "volume", [30, "conferido", "", true]],
    ["o mesmo, lendo por volume", conferida(porVolume("10")), { volumes: "30" }, "volume", [30, "conferido", "", true]],
    ["igual ao das fontes: conferido, sem escolha", conferida(obra({ volumes: "25" })), { volumes: "27" }, "volume", [27, "conferido", "americana", false]],
    ["capítulos diferentes das fontes", conferida(obra()), { capitulos: "300" }, "capitulo", [300, "conferido", "", true]],
    ["capítulos iguais aos das fontes", conferida(obra({ capitulos: "100" })), { capitulos: "116" }, "capitulo", [116, "conferido", "", false]],
    ["texto sem número exato: continuam as fontes", conferida(obra()), { volumes: "27+" }, "volume", [27, "conferido", "americana", false]],
    ["em branco: continuam as fontes", conferida(obra()), { capitulos: "" }, "capitulo", [116, "conferido", "", false]],
    ["menor que o progresso: não serve de total", conferida(porVolume("10")), { volumes: "8" }, "volume", [27, "conferido", "americana", false]],
    ["as fontes não têm o número: vale o meu, sem marca de conferido", conferida(obra(), semFontes), { volumes: "30" }, "volume", [30, "não conferido", "", false]],
    ["DEF-20: a única fonte diz outro número", conferida(obra({ capitulos: "" }), { ...semFontes, kitsuCapitulos: 50 }), { capitulos: "100" }, "capitulo", [100, "conferido", "", true]],
    ["DEF-20: a única fonte diz o mesmo número", conferida(obra({ volumes: "" }), { ...semFontes, kitsuVolumes: 30 }), { volumes: "30" }, "volume", [30, "não conferido", "", false]],
    ["número da edição japonesa, lendo a americana", conferida(porVolume("100", { volumes: "110+" }), aberta), { volumes: "116" }, "volume", [116, "conferido", "japonesa", false]],
    ["número da edição americana, lendo a japonesa", conferida(porVolume("20", { volumes: "116" }), aberta), { volumes: "113" }, "volume", [113, "conferido", "americana", false]],
    ["as fontes discordam entre si: vale o meu, com a edição dele", conferida(porVolume("5", { volumes: "" }), { ...completa, kitsuVolumes: 11 }), { volumes: "27" }, "volume", [27, "conferido", "americana", false]],
    ["número que veio da Kitsu e a pessoa corrigiu", conferida(obra({ volumes: "11", fonteCadastro: { provedor: "Kitsu" } }), { ...completa, kitsuVolumes: 11 }), { volumes: "27" }, "volume", [27, "conferido", "americana", true]],
    ["número da edição americana, que as fontes não confirmam", conferida(porVolume("5"), { ...completa, americanos: 20, kitsuVolumes: 15 }), { volumes: "20" }, "volume", [20, "conferido", "americana", true]],
    ["último volume americano, numa edição que reúne volumes: não é o total dela", conferida(porVolume("5"), { ...completa, japoneses: 17, americanos: 14, livros: 7, kitsuVolumes: 17 }), { volumes: "14" }, "volume", [14, "conferido", "", true]],
    ["sem conferência, só o número", obra(), { volumes: "30" }, "volume", [30, "", "", false]],
    ["com total manual, ele continua valendo", conferida(obra({ totaisParaCalculo: { volume: { total: 15, tempoMesmoEscopo: false } } })), { volumes: "30" }, "volume", [15, "", "", true]],
  ];
  for (const [nome, manga, digitado, unidade, esperado] of casos) {
    await t.test(nome, () => {
      const { obra: nova, mudou } = editar(manga, digitado);
      assert.deepEqual(emUso(nova, unidade), esperado);
      if (!manga.conferencia) return;
      if (esperado[3]) assert.equal(nova.conferencia[app.campoDaUnidade(unidade)].total, null, "Total nulo quer dizer que vale o número da coleção.");
      const outra = unidade === "volume" ? "capitulos" : "volumes";
      assert.deepEqual(nova.conferencia[outra], manga.conferencia[outra], "A outra unidade não é decidida de novo.");
      assert.deepEqual([nova.conferencia.contagens, nova.conferencia.consultadaEm], [manga.conferencia.contagens, consultadaEm], "Nada é consultado.");
      assert.deepEqual(Object.keys(mudou).filter((campo) => campo !== "conferencia"), Object.keys(digitado));
    });
  }
  await t.test("uma escolha anterior não segura o número novo", () => {
    const manga = conferida(obra({ volumes: "25" }), { ...completa, kitsuVolumes: 26 });
    app.escolherTotal(manga, "volume", 26);
    assert.deepEqual(emUso(editar(manga, { volumes: "24" }).obra, "volume"), [24, "conferido", "", true]);
    assert.deepEqual(emUso(editar(manga, { volumes: "" }).obra, "volume"), [27, "a revisar", "americana", false], "Sem número meu, a pergunta volta.");
  });
  await t.test("a escolha feita em Editar vale na próxima consulta", () => {
    const { obra: nova } = editar(conferida(obra()), { volumes: "30" });
    assert.deepEqual(emUso(conferida(nova), "volume"), [30, "conferido", "", true]);
  });
});

test("CA-29: em milhares de combinações, a decisão é a de um número novo ou a escolha da pessoa", () => {
  let semente = 7;
  const sortear = (/** @type {any[]} */ lista) => lista[(semente = (semente * 48271) % 2147483647) % lista.length];
  const numeros = [null, null, 5, 7, 11, 14, 17, 27, 30, 116, 120];
  const textos = ["", "5", "7", "11", "14", "17", "27", "30", "110", "116", "120", "27+", "~14", "abc"];
  for (let vez = 0; vez < 20000; vez += 1) {
    const japoneses = sortear(numeros);
    const americanos = japoneses && sortear([null, japoneses, Math.ceil(japoneses / 2)]);
    const contagens = { pagina: null, completa: sortear([true, false, null]), japoneses, americanos, livros: americanos && sortear([null, null, Math.ceil(americanos / 2)]), ultimoCapitulo: sortear(numeros), kitsuVolumes: sortear(numeros), kitsuCapitulos: sortear(numeros) };
    const unidade = sortear(["volume", "capitulo"]);
    let manga = conferida(gravar(obra({ volumes: sortear(textos), capitulos: sortear(textos), progresso: sortear([undefined, { unidade: "volume", valor: "6" }, { unidade: "capitulo", valor: "13" }]) })), contagens);
    const opcoes = app.opcoesDeTotal(manga, unidade);
    if (opcoes.length && sortear([true, false])) app.escolherTotal(manga, unidade, sortear([...opcoes]).total);
    const campo = app.campoDaUnidade(unidade);
    const texto = sortear(textos);
    if (texto === manga[campo]) continue;
    const { obra: nova } = editar(manga, { [campo]: texto });
    const caso = JSON.stringify({ antes: manga, digitado: { [campo]: texto }, depois: nova.conferencia[campo] });
    assert.equal(app.conferenciaValida(nova.conferencia), true, caso);
    assert.equal(nova.numerosDigitados, undefined, `Já conferida, a obra não espera nada: ${caso}`);
    const meu = app.inteiroPositivo(texto);
    const { marca, escolhido = false } = nova.conferencia[campo];
    if (meu === null || meu < app.lidoNaUnidade(nova, unidade)) {
      const doZero = conferida({ ...nova, conferencia: undefined }, contagens).conferencia[campo];
      assert.deepEqual(nova.conferencia[campo], doZero, `Sem um total digitado, decidem só as fontes: ${caso}`);
      continue;
    }
    // O que as fontes dizem, sem passar pela decisão do app: igual ou, nos capítulos, até 10% de diferença.
    const dasFontes = (unidade === "volume" ? ["japoneses", "americanos", "livros", "kitsuVolumes"] : ["ultimoCapitulo", "kitsuCapitulos"]).map((nome) => contagens[nome]).filter((numero) => numero !== null);
    const confirmam = dasFontes.some((numero) => numero === meu || (unidade === "capitulo" && Math.abs(numero - meu) <= numero * 0.1));
    assert.equal(app.totalParaCalculo(nova, unidade), meu, `O número digitado não vale: ${caso}`);
    assert.notEqual(marca, "a revisar", `O app perguntou o que a pessoa acabou de responder: ${caso}`);
    if (!confirmam && dasFontes.length) assert.equal(escolhido, true, `As fontes dizem outro número, e a escolha não foi registrada: ${caso}`);
    if (!dasFontes.length) assert.deepEqual([marca, escolhido], ["não conferido", false], `Ninguém confirmou o número: ${caso}`);
    if (marca === "conferido") assert.ok(confirmam || escolhido, `Conferido sem fonte nem escolha: ${caso}`);

    // DEF-18: digitar antes da conferência, ou junto com o título, dá no mesmo que digitar depois dela.
    const semConferencia = gravar({ ...manga, conferencia: undefined });
    const esperado = { ...nova.conferencia[campo] };
    for (const [nome, editada] of [["antes da conferência", editar(semConferencia, { [campo]: texto })], ["junto com o título", editar(manga, { [campo]: texto, titulo: "Outro" })]]) {
      assert.deepEqual(conferida(editada.obra, contagens).conferencia[campo], esperado, `${nome}: ${caso}`);
    }
  }
});

test("DEF-18: o número da pessoa continua valendo quando a obra é conferida depois", async (t) => {
  /** Conferência que chega depois, gravada como o app grava. @param {Dados} manga @param {Dados} [contagens] @returns {Dados} */
  const receber = (manga, contagens = completa) => {
    const naPagina = carregarApp();
    let salva = gravar({ versao: 2, arquivo: "", mangas: [manga] });
    Object.assign(naPagina, { lerColecaoSalva: () => gravar(salva), gravarColecao: (/** @type {Dados} */ colecao) => { salva = gravar(app.validarColecao(colecao)); } });
    naPagina.gravarConferencias([{ id: "a", titulo: manga.titulo }], new Map([["a", contagens]]), "2026-12-24T00:00:00.000Z");
    return salva.mangas[0];
  };
  const minha = [30, "conferido", "", true];
  await t.test("título e volumes corrigidos juntos", () => {
    const { obra: editada } = editar(conferida(obra()), { titulo: "Outro", volumes: "30" });
    assert.deepEqual(editada.numerosDigitados, ["volume"]);
    const depois = receber(editada);
    assert.deepEqual([emUso(depois, "volume"), emUso(depois, "capitulo")], [minha, [116, "conferido", "", false]]);
    assert.equal("numerosDigitados" in depois, false, "A decisão passou para a conferência.");
  });
  await t.test("obra que nunca foi conferida", () => {
    assert.deepEqual(emUso(receber(editar(obra(), { volumes: "30" }).obra), "volume"), minha);
  });
  await t.test("escolha feita antes, e depois só o título muda", () => {
    const comEscolha = editar(conferida(obra()), { volumes: "30" }).obra;
    const { obra: editada } = editar(comEscolha, { titulo: "Outro" });
    assert.deepEqual(emUso(receber(editada), "volume"), minha);
    assert.deepEqual(emUso(receber(editar(editada, { titulo: "Mais um" }).obra), "volume"), minha, "Dois títulos antes da conferência também.");
  });
  await t.test("a escolha de um número das fontes sai com o título antigo", () => {
    const manga = conferida(obra({ volumes: "25" }), { ...completa, kitsuVolumes: 26 });
    app.escolherTotal(manga, "volume", 26);
    const { obra: editada } = editar(manga, { titulo: "Outro" });
    assert.equal(editada.numerosDigitados, undefined);
    assert.deepEqual(emUso(receber(editada), "volume"), [27, "conferido", "americana", false]);
  });
  await t.test("o número da planilha, que a pessoa não digitou, segue a regra de sempre", () => {
    assert.deepEqual(emUso(receber(editar(obra({ volumes: "25" }), { generos: "Drama" }).obra), "volume"), [27, "conferido", "americana", false]);
  });
  await t.test("se a leitura passar do número antes da conferência, ele deixa de servir", () => {
    const { obra: editada } = editar(obra({ progresso: { unidade: "volume", valor: "10" } }), { volumes: "12" });
    editada.progresso.valor = "13";
    const depois = receber(editada);
    assert.deepEqual([emUso(depois, "volume"), "numerosDigitados" in depois], [[27, "conferido", "americana", false], false]);
  });
  await t.test("uma obra conferida por uma versão anterior, que não conhece o campo, volta para a fila", () => {
    const manga = { ...conferida(obra({ volumes: "30" })), numerosDigitados: ["volume"] };
    const logoDepois = Date.parse(consultadaEm) + 1000;
    assert.deepEqual([app.precisaConferir(manga, logoDepois), app.precisaConferir(gravar({ ...manga, numerosDigitados: undefined }), logoDepois)], [true, false]);
    assert.deepEqual(emUso(receber(manga), "volume"), minha);
  });
  await t.test("a coleção aceita o campo e recusa um valor estragado", () => {
    const validar = (/** @type {any} */ numerosDigitados) => app.validarColecao({ versao: 2, arquivo: "", mangas: [obra({ numerosDigitados })] });
    validar(["volume", "capitulo"]);
    for (const estragado of ["volume", ["paginas"], null, {}]) assert.throws(() => validar(estragado), /números digitados inválidos/);
  });
});

test("CA-29: o que falta acompanha os números e o tempo novos", () => {
  const cartao = (/** @type {Dados} */ manga) => { const { quantidades, tempos } = app.restanteDaLeitura(manga); return [...quantidades, ...tempos].join(" | "); };
  const manga = conferida(obra());
  assert.equal(cartao(manga), "Faltam 58 capítulos | ≈ 14 volumes | 9–11 h restantes (estimativa) | 9–11 min por capítulo");
  assert.equal(cartao(editar(manga, { tempo: "10" }).obra), "Faltam 58 capítulos | ≈ 14 volumes | 5 h restantes (estimativa) | 5 min por capítulo");
  assert.equal(cartao(editar(manga, { capitulos: "174", tempo: "27–33" }).obra), "Faltam 116 capítulos | ≈ 18 volumes | 18–22 h restantes (estimativa) | 9–11 min por capítulo");
  assert.equal(app.dadosDeProgresso(editar(obra({ tempo: "200 h", capitulos: "20", progresso: { unidade: "capitulo", valor: "3" } }), { tempo: "3" }).obra).motivoRevisao, "", "Corrigir o tempo tira a marca.");
});

test("a janela mostra os minutos por capítulo e oferece manter o ritmo quando só os capítulos mudam", async (t) => {
  const campos = (/** @type {string} */ tempo, /** @type {string} */ capitulos) => ({ tempo, capitulos });
  /** @type {[string, Record<string, string>, Record<string, string>, boolean, string, string][]} nome, ao abrir, agora, se pode sugerir, texto e sugestão */
  const casos = [
    ["sem mudança", campos("18-22", "116"), campos("18-22", "116"), true, "Dá 9–11 min por capítulo.", ""],
    ["capítulos novos", campos("18-22", "116"), campos("18-22", "200"), true, "Dá 5–7 min por capítulo; antes, 9–11 min.", "31–38"],
    ["depois de aceitar a sugestão", campos("18-22", "116"), campos("31–38", "200"), true, "Dá 9–11 min por capítulo.", ""],
    ["aceitou e voltou aos capítulos de antes", campos("18-22", "116"), campos("31–38", "116"), true, "Dá 16–20 min por capítulo; antes, 9–11 min.", "18-22"],
    ["tempo escrito pela pessoa não recebe sugestão", campos("18-22", "116"), campos("25", "200"), false, "Dá 8 min por capítulo.", ""],
    ["\"150+\" serve de base", campos("12,5", "150+"), campos("12,5", "200"), true, "Dá 4 min por capítulo; antes, 5 min.", "17"],
    ["poucas horas ficam com decimais", campos("1,2", "10"), campos("1,2", "15"), true, "Dá 5 min por capítulo; antes, 7 min.", "1,8"],
    ["ritmo estranho avisa", campos("200", "20"), campos("200", "20"), true, "Dá 10 h por capítulo. O esperado é de 1 a 60 min.", ""],
    ["capítulos com ponto de milhar", campos("100", "1202"), campos("100", "1.202"), true, "Dá 5 min por capítulo.", ""],
    ["sem capítulos", campos("20", ""), campos("20", ""), true, "", ""],
    ["capítulos que apareceram agora", campos("20", ""), campos("20", "100"), true, "Dá 12 min por capítulo.", ""],
    ["sem tempo", campos("", "116"), campos("", "200"), true, "", ""],
    ["zero hora vale como tempo ausente", campos("0", "116"), campos("0", "200"), true, "", ""],
    ["tempo ilegível", campos("umas 30 horas", "116"), campos("umas 30 horas", "200"), true, "", ""],
  ];
  for (const [nome, antes, agora, sugerir, texto, sugestao] of casos) {
    await t.test(nome, () => assert.deepEqual(gravar(app.descreverRitmo(antes, agora, sugerir)), { texto, sugestao }));
  }
});

test("a janela diz quando as contas usam outro total", () => {
  assert.equal(app.descreverTotaisEmUso(conferida(obra())), "");
  assert.equal(app.descreverTotaisEmUso(conferida(obra({ volumes: "25", capitulos: "110+" }))),
    "As contas usam 27 volumes e 116 capítulos, da conferência. Se você mudar o número aqui, vale o seu.");
  const comManual = conferida(obra({ capitulos: "110+", totaisParaCalculo: { volume: { total: 15, tempoMesmoEscopo: false } } }));
  assert.equal(app.descreverTotaisEmUso(comManual), "As contas usam 116 capítulos, da conferência. Se você mudar o número aqui, vale o seu. As contas usam 15 volumes, de Mais opções.");
  assert.equal(app.descreverTotaisEmUso(obra({ volumes: "~65", capitulos: "" })), "", "Sem total em uso, não há o que explicar.");
});

test("CA-30: as datas podem ser corrigidas e apagadas, e a de conclusão só vale em Lido", async (t) => {
  const lida = (/** @type {Dados} */ dados) => obra({ situacao: "Já li", ...dados });
  const mostrar = (/** @type {Dados} */ manga) => app.dataConclusao(manga);
  await t.test("corrigir a data de Terminei", () => {
    const { obra: nova, mudou } = editar(lida({ conclusaoPessoal: "2026-12-23" }), { conclusao: "2026-12-20" });
    assert.deepEqual([mudou, mostrar(nova)], [{ conclusaoPessoal: "2026-12-20" }, "2026-12-20"]);
  });
  await t.test("corrigir e apagar a que veio da planilha, sem mexer no texto dela", () => {
    const manga = lida({ conclusao: "02/03/2025" });
    assert.equal(app.valoresParaEditar(manga).conclusao, "2025-03-02");
    assert.equal(mostrar(editar(manga, { conclusao: "2025-03-05" }).obra), "2025-03-05");
    const { obra: nova, mudou } = editar(manga, { conclusao: "" });
    assert.deepEqual([mudou, mostrar(nova)], [{ conclusaoPessoal: null }, ""]);
    assert.deepEqual(editar(nova, {}).mudou, {}, "Apagada, ela não volta ao abrir de novo.");
  });
  await t.test("marcar Lido com e sem data", () => {
    assert.deepEqual(editar(obra(), { situacao: "Já li" }).mudou, { situacaoPessoal: "Já li" });
    assert.deepEqual(editar(obra(), { situacao: "Já li", conclusao: "2026-12-20" }).mudou, { situacaoPessoal: "Já li", conclusaoPessoal: "2026-12-20" });
  });
  await t.test("uma data de leitura anterior não volta quando a obra é relida", () => {
    const relendo = obra({ situacaoPessoal: "Lendo", conclusaoPessoal: "2024-05-06" });
    assert.equal(app.valoresParaEditar(relendo).conclusao, "");
    assert.equal(mostrar(editar(relendo, { situacao: "Já li" }).obra), "");
  });
  await t.test("fora de Lido, o que está no campo escondido não é gravado", () => {
    assert.deepEqual(editar(lida({ conclusaoPessoal: "2026-12-23" }), { situacao: "Lendo", conclusao: "2020-01-01" }).mudou, { situacaoPessoal: "Lendo" });
  });
});

test("CA-32: obra lida antes do fim não mostra o que falta nem o tempo", () => {
  const parou = conferida(obra({ situacaoPessoal: "Já li", publicacao: "Complete" }));
  const { registro, percentual, restante, tempo, motivoRevisao, faltam } = app.dadosDeProgresso(parou);
  assert.deepEqual([registro, percentual, restante, tempo, motivoRevisao, faltam], ["Cap. 58 de 116", 50, "", "", "", null]);
  assert.deepEqual(gravar(app.restanteDaLeitura(parou)), { quantidades: [], tempos: [], marcaDoTotal: "", revisarTempo: false });
  const noFim = { ...parou, progresso: { unidade: "capitulo", valor: "116" } };
  assert.equal(app.dadosDeProgresso(noFim).restante, "Nenhuma unidade restante.");
  assert.equal(app.dadosDeProgresso({ ...parou, situacaoPessoal: "Lendo" }).restante, "Faltam 58 capítulos.");
});

test("CA-27: uma mudança feita em outra aba não é apagada", async (t) => {
  /** @type {[string, Dados, Record<string, string>, Dados, string | undefined][]} nome, obra ao abrir, digitado, o que outra aba gravou e o campo recusado */
  const casos = [
    ["a outra aba mexeu em outro campo", obra(), { generos: "Drama" }, { progresso: { unidade: "capitulo", valor: "59" } }, undefined],
    ["as duas avançaram a leitura", obra(), { valor: "60" }, { progresso: { unidade: "capitulo", valor: "59" } }, "valor"],
    ["a outra passou a contar por volume", obra(), { valor: "60" }, { progresso: { unidade: "volume", valor: "58" } }, "unidade"],
    ["as duas chegaram ao mesmo número", obra(), { valor: "60" }, { progresso: { unidade: "capitulo", valor: "60" } }, undefined],
    ["a outra terminou a obra, e aqui também", obra(), { situacao: "Já li" }, { situacaoPessoal: "Já li", conclusaoPessoal: "2026-12-23" }, undefined],
    ["a outra terminou a obra, e aqui ela ia para Quero ler", obra(), { situacao: "Prioridade" }, { situacaoPessoal: "Já li" }, "situacao"],
    ["a data de conclusão de uma obra que a outra tirou de Lido", obra({ situacao: "Já li" }), { conclusao: "2026-12-20" }, { situacaoPessoal: "Lendo" }, "situacao"],
    ["a nota mudou nas duas", obra(), { nota: "8" }, { nota: 9 }, "nota"],
    ["a mesma nota nas duas", obra({ nota: 5 }), { nota: "8,0" }, { nota: 8 }, undefined],
    ["a outra aba apagou a nota", obra({ nota: 5 }), { nota: "8" }, { nota: undefined }, "nota"],
    ["as anotações mudaram nas duas", obra(), { anotacoes: "Daqui" }, { anotacoes: "De lá" }, "anotacoes"],
    ["as anotações mudaram na outra, e aqui só a nota", obra(), { nota: "8" }, { anotacoes: "De lá" }, undefined],
    ["o título mudou nas duas", obra(), { titulo: "Um" }, { titulo: "Dois" }, "titulo"],
    ["o total manual mudou na outra", obra(), { totalVolumes: "15" }, { totaisParaCalculo: { volume: { total: 20, tempoMesmoEscopo: false } } }, "totalVolumes"],
    ["uma conferência que chegou não é conflito", obra(), { volumes: "30" }, { conferencia: conferida(obra()).conferencia }, undefined],
  ];
  for (const [nome, manga, digitado, deOutraAba, campo] of casos) {
    await t.test(nome, () => {
      const antes = app.valoresParaEditar(manga);
      const { mudancas, alterados } = app.lerEdicao(antes, { ...antes, ...digitado });
      const salva = gravar({ ...manga, ...deOutraAba });
      const intacta = JSON.stringify(salva);
      assert.equal(app.campoEmConflito(salva, antes, mudancas, alterados), campo);
      assert.equal(JSON.stringify(salva), intacta, "Conferir não altera a obra salva.");
    });
  }
});

/**
 * Edita, salva e deixa o botão "Desfazer" do próprio app pronto para usar. O botão recebe o objeto que a tela continua usando,
 * que muda quando chega uma conferência, uma escolha ou uma capa.
 * @param {Dados} manga @param {Record<string, string>} digitado
 */
function editarESalvar(manga, digitado) {
  const { obra: editada } = editar(manga, digitado);
  const naTela = gravar(editada);
  const tela = { salva: { versao: 2, arquivo: "", mangas: [gravar(editada)] }, aviso: "" };
  const naPagina = carregarApp({
    detalhesObra: { contains: () => false, querySelector: () => ({ append() {}, set textContent(/** @type {string} */ texto) { tela.aviso = texto; } }) }, mensagemLeitura: {},
  });
  Object.assign(naPagina, {
    lerColecaoSalva: () => gravar(tela.salva), gravarColecao: (/** @type {typeof tela.salva} */ colecao) => { tela.salva = gravar(app.validarColecao(colecao)); return colecao; },
    mostrarMudanca: (/** @type {Dados} */ _obra, /** @type {boolean} */ _onde, /** @type {string} */ aviso) => { tela.aviso = aviso; },
    criarBotaoDePasso: (/** @type {string} */ passo, /** @type {string} */ _texto, /** @type {Function} */ acao) => ({ acao, dataset: { passo }, closest: () => null, focus() {} }),
  });
  const botao = naPagina.criarDesfazerEdicao(naTela, gravar(manga));
  const atual = () => tela.salva.mangas[0];
  return {
    tela, atual, editada, desfazer: () => botao.acao({ currentTarget: botao }),
    /** Muda a obra salva e a da tela, como fazem a conferência, a escolha de um total e a busca de capas. @param {(obra: Dados) => void} mudar */
    chegar(mudar) {
      mudar(atual());
      mudar(naTela);
    },
    /** @param {Dados} contagens que chegam depois da edição */
    conferir(contagens) {
      const conferencia = gravar(app.conferirObra(atual(), contagens, "2026-12-24T00:00:00.000Z"));
      this.chegar((destino) => { destino.conferencia = conferencia; });
      delete atual().numerosDigitados;
    },
  };
}

test("CA-31: Desfazer devolve a obra exatamente como estava", async (t) => {
  /** @type {[string, Dados, Record<string, string>][]} */
  const casos = [
    ["leitura", obra(), { valor: "75", situacao: "Já li", conclusao: "2026-12-20", inicio: "" }],
    ["progresso retirado", obra(), { valor: "" }],
    ["primeiro progresso", gravar(obra({ progresso: undefined })), { valor: "1" }],
    ["data apagada antes", obra({ inicioPessoal: null }), { inicio: "2026-01-02" }],
    ["troca por engano de uma obra lida", obra({ situacaoPessoal: "Já li", conclusaoPessoal: "2026-12-20" }), { situacao: "Lendo" }],
    ["primeira nota e primeiras anotações", obra(), { nota: "0", anotacoes: "Um\nDois" }],
    ["nota e anotações trocadas", obra({ nota: 8.5, anotacoes: "Um\nDois" }), { nota: "3", anotacoes: "Outra" }],
    ["nota e anotações apagadas", obra({ nota: 0, anotacoes: "Um\nDois" }), { nota: "", anotacoes: "" }],
    ["dados da obra", obra(), { generos: "", publicacao: "Hiatus", tempo: "30", capitulos: "300" }],
    ["números de uma obra conferida", conferida(obra()), { volumes: "30", capitulos: "300" }],
    ["título de uma obra conferida", conferida(obra()), { titulo: "Outro" }],
    ["título de uma obra com ficha", conferida(obra({ ficha })), { titulo: "Outro" }],
    ["título com a capa do app", conferida(gravar(obra({ titulo: "Death Note", capa: undefined }))), { titulo: "Outro" }],
    ["total manual", obra({ totaisParaCalculo: { volume: { total: 12, tempoMesmoEscopo: true } } }), { totalVolumes: "15", totalCapitulos: "120" }],
  ];
  for (const [nome, manga, digitado] of casos) {
    await t.test(nome, () => {
      const { tela, atual, desfazer } = editarESalvar(manga, digitado);
      assert.notDeepEqual(atual(), gravar(manga));
      desfazer();
      assert.deepEqual([atual(), tela.aviso], [gravar(manga), "Alterações desfeitas."]);
    });
  }
  await t.test("se outra coisa mudou depois, ela fica", () => {
    const { atual, editada, desfazer } = editarESalvar(obra(), { generos: "Drama" });
    Object.assign(atual(), { progresso: { unidade: "capitulo", valor: "59" }, situacaoPessoal: "Prioridade" });
    desfazer();
    assert.deepEqual(atual(), { ...editada, generos: "Aventura", progresso: { unidade: "capitulo", valor: "59" }, situacaoPessoal: "Prioridade" });
  });
  await t.test("CA-58: a ficha que chegou depois fica, menos a do título que está saindo", () => {
    const outro = editarESalvar(obra(), { generos: "Drama" });
    outro.atual().ficha = ficha;
    outro.desfazer();
    assert.deepEqual(outro.atual(), { ...gravar(obra()), ficha });
    const titulo = editarESalvar(obra(), { titulo: "Outro" });
    titulo.atual().ficha = { ...ficha, pagina: "Outro" };
    titulo.desfazer();
    assert.deepEqual(titulo.atual(), gravar(obra()));
  });
  await t.test("CA-37: desfazer outro campo não leva a nota nem as anotações que chegaram depois", () => {
    const { atual, desfazer } = editarESalvar(obra({ nota: 5 }), { generos: "Drama" });
    Object.assign(atual(), { nota: 9, anotacoes: "Depois" });
    desfazer();
    assert.deepEqual([atual().generos, atual().nota, atual().anotacoes], ["Aventura", 9, "Depois"]);
  });
  await t.test("CA-37: a nota trocada depois não é desfeita", () => {
    const { tela, atual, desfazer } = editarESalvar(obra(), { nota: "8" });
    atual().nota = 9;
    desfazer();
    assert.deepEqual([atual().nota, tela.aviso], [9, "A obra mudou depois desta edição. Nada foi desfeito."]);
  });
  await t.test("se a própria mudança já foi trocada por outra, recusa", () => {
    const { tela, atual, desfazer } = editarESalvar(obra(), { valor: "75" });
    atual().progresso = { unidade: "capitulo", valor: "76" };
    const antes = gravar(atual());
    desfazer();
    assert.deepEqual([atual(), tela.aviso], [antes, "A obra mudou depois desta edição. Nada foi desfeito."]);
  });
  const nova = "2026-12-24T00:00:00.000Z";
  const maior = { ...completa, japoneses: 28, americanos: 28, kitsuVolumes: 28 };
  await t.test("uma conferência que chegou depois é mantida, com a decisão refeita", () => {
    const edicao = editarESalvar(conferida(obra({ volumes: "25" })), { volumes: "30" });
    edicao.conferir(maior);
    edicao.desfazer();
    assert.deepEqual([edicao.atual().volumes, edicao.atual().conferencia.consultadaEm], ["25", nova]);
    assert.deepEqual(emUso(edicao.atual(), "volume"), [28, "conferido", "americana", false], "O número que voltou não é escolha da pessoa.");
  });
  await t.test("se o número que volta já era escolha da pessoa, continua sendo", () => {
    const edicao = editarESalvar(editar(conferida(obra()), { volumes: "24" }).obra, { volumes: "30" });
    edicao.conferir(maior);
    edicao.desfazer();
    assert.deepEqual([edicao.atual().volumes, ...emUso(edicao.atual(), "volume")], ["24", 24, "conferido", "", true]);
  });
  await t.test("também quando a obra não tinha conferência", () => {
    const edicao = editarESalvar(obra({ volumes: "25" }), { volumes: "30" });
    edicao.conferir(completa);
    edicao.desfazer();
    assert.deepEqual([edicao.atual().volumes, edicao.tela.aviso, ...emUso(edicao.atual(), "volume")], ["25", "Alterações desfeitas.", 27, "conferido", "americana", false]);
  });
  await t.test("DEF-19: desfazer outro campo não leva a conferência que chegou na mesma aba", () => {
    const edicao = editarESalvar(obra(), { generos: "Drama" });
    edicao.conferir(completa);
    edicao.desfazer();
    assert.deepEqual([edicao.atual().generos, edicao.atual().conferencia?.consultadaEm], ["Aventura", nova]);
  });
  await t.test("DEF-19: nem a escolha feita na mesma aba", () => {
    const edicao = editarESalvar(conferida(obra({ volumes: "" }), { ...completa, kitsuVolumes: 26 }), { generos: "Drama" });
    edicao.chegar((destino) => app.escolherTotal(destino, "volume", 26));
    edicao.desfazer();
    assert.deepEqual([edicao.atual().generos, ...emUso(edicao.atual(), "volume")], ["Aventura", 26, "conferido", "", true]);
  });
  await t.test("DEF-19: nem a capa que chegou na mesma aba; se a edição também mudou a capa, recusa", () => {
    const capa = "https://media.kitsu.app/manga/2/capa.jpeg";
    const outra = editarESalvar(gravar(obra({ capa: undefined })), { generos: "Drama" });
    outra.chegar((destino) => { destino.capa = capa; });
    outra.desfazer();
    assert.deepEqual([outra.atual().generos, outra.atual().capa], ["Aventura", capa]);
    const comCapa = editarESalvar(gravar(obra({ titulo: "Death Note", capa: undefined })), { titulo: "Outro" });
    comCapa.chegar((destino) => { destino.capa = capa; });
    comCapa.desfazer();
    assert.deepEqual([comCapa.atual().titulo, comCapa.atual().capa, comCapa.tela.aviso], ["Outro", capa, "A obra mudou depois desta edição. Nada foi desfeito."]);
  });
  await t.test("a conferência do título novo sai com ele", () => {
    const manga = conferida(obra());
    const edicao = editarESalvar(manga, { titulo: "Outro" });
    edicao.conferir({ ...completa, japoneses: 3, kitsuVolumes: 3 });
    edicao.desfazer();
    assert.deepEqual(edicao.atual(), manga);
    const semConferencia = editarESalvar(obra(), { titulo: "Outro", volumes: "30" });
    semConferencia.conferir(completa);
    semConferencia.desfazer();
    assert.deepEqual(semConferencia.atual(), gravar(obra()), "A obra volta para a fila com o título antigo.");
  });
});

test("CA-33: uma edição só cria um campo novo, opcional, e coleções das versões 1 e 2 podem ser editadas", () => {
  const conhecidos = ["id", "titulo", "generos", "situacao", "publicacao", "volumes", "capitulos", "tempo", "inicio", "conclusao", "progresso", "capa", "edicaoCapa",
    "situacaoPessoal", "inicioPessoal", "conclusaoPessoal", "totaisParaCalculo", "conferencia", "numerosDigitados"];
  const { id, ...semId } = obra({ titulo: "Death Note", capa: undefined });
  const versao1 = { versao: 1, arquivo: "ficticia.xlsx", mangas: [gravar(semId)] };
  const [daVersao1] = app.adicionarIdentificadores(app.lerBackup(JSON.stringify({ formato: "manga-backlog:backup", versao: 1, colecao: versao1 }))).mangas;
  for (const manga of [gravar(daVersao1), conferida(gravar(obra({ id, titulo: "Death Note", capa: undefined })))]) {
    const { obra: nova } = editar(manga, {
      valor: "3", unidade: "volume", situacao: "Já li", inicio: "2026-01-02", conclusao: "2026-02-03", titulo: "Outro", generos: "Drama", publicacao: "Ongoing",
      volumes: "30", capitulos: "300", tempo: "20", totalVolumes: "31", totalCapitulos: "310",
    });
    assert.deepEqual(Object.keys(nova).filter((campo) => !conhecidos.includes(campo)), []);
    assert.deepEqual(Object.keys(nova.progresso), ["unidade", "valor"]);
  }
});

test("CA-40: nota e anotações são opcionais, passam pelo backup, e um valor estragado é recusado com o nome da obra", () => {
  const abrir = (/** @type {Dados} */ dados) => gravar(app.lerBackup(JSON.stringify({
    formato: "manga-backlog:backup", versao: 1, colecao: { versao: 2, arquivo: "", mangas: [obra(dados)] },
  })).mangas[0]);
  for (const dados of [{}, { nota: 0 }, { nota: 8.5, anotacoes: "Um\n  dois" }, { nota: null, anotacoes: null }]) assert.deepEqual(abrir(dados), gravar(obra(dados)));
  for (const nota of [10.5, -0.5, 8.3, "8", true, {}, []]) assert.throws(() => abrir({ nota }), /^Error: Obra 1 \(«Ensaio»\): nota inválida\.$/, JSON.stringify(nota));
  for (const anotacoes of [5, {}, ["Um"]]) assert.throws(() => abrir({ anotacoes }), /dados de leitura inválidos/, JSON.stringify(anotacoes));
});

/** Campo ou elemento fictício, com o mínimo que a janela usa. */
class Elemento {
  /** @param {any} [pai] */
  constructor(pai = null) {
    this.pai = pai;
    this.value = "";
    this.textContent = "";
    this.hidden = false;
    this.open = false;
    this.focado = 0;
    this.selecionado = 0;
    this.scrollTop = 50;
    /** @type {{valid: boolean, badInput: boolean}} */
    this.validity = { valid: true, badInput: false };
    /** @type {Dados} */
    this.dataset = {};
    /** @type {Record<string, string>} */
    this.atributos = {};
    /** @type {Record<string, Function[]>} */
    this.ouvintes = {};
  }

  /** @param {string} tipo @param {Function} acao */
  addEventListener(tipo, acao) { (this.ouvintes[tipo] ??= []).push(acao); }
  /** @param {string} tipo @param {Dados} [dados] */
  acionar(tipo, dados = {}) { for (const acao of this.ouvintes[tipo] ?? []) acao({ currentTarget: this, preventDefault() {}, ...dados }); }
  /** @param {string} seletor @returns {any} */
  closest(seletor) { return seletor === "[hidden]" && !this.pai?.hidden ? null : this.pai; }
  /** @param {any} filho @returns {boolean} */
  contains(filho) { return filho?.pai === this; }
  /** @param {any} _opcao */
  add(_opcao) {}
  /** @param {string} nome @param {string} valor */
  setAttribute(nome, valor) { this.atributos[nome] = valor; }
  /** @param {string} nome */
  removeAttribute(nome) { delete this.atributos[nome]; }
  focus() { this.focado += 1; }
  select() { this.selecionado += 1; }
  showModal() { this.open = true; }
  close() { this.open = false; }
}

/**
 * Janela Editar do próprio app, com campos fictícios e o salvamento em memória.
 * @param {Dados} manga @param {{nosDetalhes?: boolean, ligada?: boolean}} [opcoes]
 */
function abrirJanela(manga, { nosDetalhes = false, ligada = false } = {}) {
  /** @type {Map<string, any>} */
  const elementos = new Map();
  const no = (/** @type {string} */ seletor) => elementos.get(seletor) ?? elementos.set(seletor, new Elemento()).get(seletor);
  const maisOpcoes = no("#mais-opcoes");
  const nomes = ["valor", "unidade", "situacao", "inicio", "conclusao", "nota", "anotacoes", "titulo", "generos", "publicacao", "volumes", "capitulos", "tempo", "totalVolumes", "totalCapitulos"];
  /** @type {Record<string, any>} */
  const campos = Object.fromEntries(nomes.map((nome) => [nome, new Elemento(nome.startsWith("total") ? maisOpcoes : new Elemento())]));
  no("#form-editar").elements = campos;
  const documento = Object.assign(new Elemento(), { querySelector: no });
  const tela = {
    salva: { versao: 2, arquivo: "", mangas: [gravar(manga)] }, cheia: false, gravacoes: 0, relogio: 10_000,
    /** @type {any[]} */ mostradas: [], aviso: "",
  };
  const app = carregarApp({ document: documento, Option: class {}, performance: { now: () => tela.relogio }, detalhesObra: { contains: () => nosDetalhes } });
  Object.assign(app, {
    podeGerenciarColecao: () => !app.importando, conferidor: { ligada: () => ligada }, lerColecaoSalva: () => gravar(tela.salva),
    gravarColecao: (/** @type {typeof tela.salva} */ colecao) => {
      if (tela.cheia) throw new Error("cheio");
      tela.gravacoes += 1;
      tela.salva = gravar(app.validarColecao(colecao));
      return colecao;
    },
    mostrarMudanca: (/** @type {any[]} */ ...dados) => tela.mostradas.push(dados), avisarNoLugar: (/** @type {any} */ _botao, /** @type {string} */ texto) => { tela.aviso = texto; },
  });
  const janela = app.configurarEdicao();
  const [dialogo, formulario, erro] = [no("#dialog-editar"), no("#form-editar"), no("#erro-editar")];
  janela.abrir("a", {});
  return {
    app, janela, tela, campos, no, dialogo, erro, atual: () => tela.salva.mangas[0],
    /** @param {string} nome @param {string} valor */
    digitar(nome, valor) {
      campos[nome].value = valor;
      formulario.acionar("input");
      campos[nome].acionar("change");
    },
    salvar: () => formulario.acionar("submit"),
    /** Clique em qualquer lugar da página. @param {number} depois ms @returns {boolean} se a página o recebe */
    clicarNaPagina(depois) {
      let passou = true;
      documento.acionar("click", { timeStamp: tela.relogio + depois, stopPropagation() { passou = false; } });
      return passou;
    },
  };
}

test("CA-25: a janela abre com o que está gravado e o último lido já selecionado", async (t) => {
  await t.test("obra em leitura", () => {
    const { campos, no, dialogo } = abrirJanela(conferida(obra({ volumes: "25" })));
    assert.deepEqual(Object.fromEntries(Object.entries(campos).map(([nome, campo]) => [nome, campo.value])), {
      valor: "58", unidade: "capitulo", situacao: "Lendo", inicio: "2026-01-10", conclusao: "", nota: "", anotacoes: "", titulo: "Ensaio", generos: "Aventura", publicacao: "Complete",
      volumes: "25", capitulos: "116", tempo: "18-22", totalVolumes: "", totalCapitulos: "",
    });
    assert.deepEqual([dialogo.open, dialogo.scrollTop, campos.valor.focado, campos.valor.selecionado], [true, 0, 1, 1]);
    assert.equal(no("#titulo-editar").textContent, "Editar Ensaio");
    assert.match(no("#totais-em-uso").textContent, /^As contas usam 27 volumes, da conferência\./);
    assert.deepEqual([no("#ritmo-editar").textContent, no("#manter-ritmo").hidden, no("#mais-opcoes").open], ["Dá 9–11 min por capítulo.", true, false]);
    assert.equal(campos.conclusao.pai.hidden, true);
  });
  await t.test("CA-36: nota e anotações como foram escritas", () => {
    const { campos } = abrirJanela(obra({ nota: 0, anotacoes: "  Um\n\n\tDois" }));
    assert.deepEqual([campos.nota.value, campos.anotacoes.value], ["0", "  Um\n\n\tDois"]);
  });
  await t.test("obra lida, com total manual", () => {
    const { campos, no } = abrirJanela(obra({ situacaoPessoal: "Já li", conclusaoPessoal: "2026-12-20", totaisParaCalculo: { volume: { total: 12, tempoMesmoEscopo: true } } }));
    assert.deepEqual([campos.conclusao.value, campos.conclusao.pai.hidden, campos.totalVolumes.value, no("#mais-opcoes").open], ["2026-12-20", false, "12", true]);
  });
  await t.test("mostra o que está salvo, mesmo que a tela esteja desatualizada", () => {
    const { tela, janela, campos, dialogo } = abrirJanela(obra());
    dialogo.close();
    tela.salva.mangas[0].progresso.valor = "90";
    janela.abrir("a", {});
    assert.equal(campos.valor.value, "90");
  });
  await t.test("obra que não está mais na coleção avisa, sem abrir", () => {
    const { tela, janela, dialogo } = abrirJanela(obra());
    dialogo.close();
    janela.abrir("outra", {});
    assert.deepEqual([dialogo.open, tela.aviso], [false, "Esta obra não está mais na coleção salva."]);
  });
  await t.test("durante uma importação, não abre", () => {
    const { app, janela, dialogo } = abrirJanela(obra());
    dialogo.close();
    app.importando = true;
    janela.abrir("a", {});
    assert.equal(dialogo.open, false);
  });
});

test("CA-26: um só salvar grava tudo de uma vez, e cancelar não grava nada", async (t) => {
  await t.test("salvar", () => {
    const { tela, dialogo, digitar, salvar, atual } = abrirJanela(obra(), { nosDetalhes: true });
    digitar("valor", "75");
    digitar("generos", "Drama");
    salvar();
    assert.deepEqual([atual().progresso.valor, atual().generos, tela.gravacoes, dialogo.open], ["75", "Drama", 1, false]);
    const [[gravada, nosDetalhes, aviso, criarVolta, destino]] = tela.mostradas;
    assert.deepEqual([gravada.id, nosDetalhes, aviso, typeof criarVolta, destino], ["a", true, "Alterações salvas.", "function", "[data-editar]"]);
  });
  await t.test("cancelar", () => {
    const { tela, no, dialogo, digitar, atual } = abrirJanela(obra());
    digitar("valor", "75");
    no("#cancelar-edicao").acionar("click");
    assert.deepEqual([atual(), tela.gravacoes, tela.mostradas.length, dialogo.open], [gravar(obra()), 0, 0, false]);
  });
  await t.test("sem mudança, fecha sem gravar nem avisar", () => {
    const { tela, dialogo, salvar } = abrirJanela(obra());
    salvar();
    assert.deepEqual([tela.gravacoes, tela.mostradas.length, dialogo.open], [0, 0, false]);
  });
  await t.test("o que ficou de uma janela cancelada não aparece na seguinte", () => {
    const { janela, no, campos, erro, digitar, salvar } = abrirJanela(obra());
    digitar("valor", "0");
    digitar("totalVolumes", "9");
    salvar();
    no("#cancelar-edicao").acionar("click");
    janela.abrir("a", {});
    assert.deepEqual([campos.valor.value, campos.totalVolumes.value, erro.textContent, campos.valor.atributos], ["58", "", "", {}]);
  });
  await t.test("o segundo clique de um clique duplo não chega ao que está atrás", () => {
    const { clicarNaPagina, digitar, salvar } = abrirJanela(obra());
    assert.equal(clicarNaPagina(0), true, "Com a janela aberta, os cliques valem.");
    digitar("valor", "75");
    salvar();
    assert.deepEqual([clicarNaPagina(150), clicarNaPagina(499), clicarNaPagina(500)], [false, false, true]);
  });
});

test("CA-27: um erro mantém a janela aberta, com o que foi digitado e o cursor no campo", async (t) => {
  await t.test("campo inválido", () => {
    const { tela, campos, dialogo, erro, digitar, salvar } = abrirJanela(obra());
    digitar("titulo", " ");
    digitar("valor", "75");
    salvar();
    assert.deepEqual([tela.gravacoes, dialogo.open, campos.valor.value, campos.titulo.focado, campos.titulo.atributos["aria-invalid"]], [0, true, "75", 1, "true"]);
    assert.equal(erro.textContent, "Informe um título que não esteja vazio.");
    digitar("titulo", "Outro");
    assert.deepEqual([erro.textContent, campos.titulo.atributos], ["", {}], "Ao corrigir, o erro some.");
    salvar();
    assert.equal(tela.salva.mangas[0].titulo, "Outro");
  });
  await t.test("CA-35: nota inválida não grava nada e mostra onde corrigir", () => {
    const { tela, campos, dialogo, erro, digitar, salvar, atual } = abrirJanela(obra({ nota: 7 }));
    digitar("anotacoes", "Gostei");
    digitar("nota", "8,3");
    salvar();
    assert.deepEqual([tela.gravacoes, dialogo.open, campos.nota.focado, campos.nota.atributos["aria-invalid"], campos.anotacoes.value], [0, true, 1, "true", "Gostei"]);
    assert.match(erro.textContent, /^Informe uma nota de 0 a 10/);
    digitar("nota", "8,5");
    salvar();
    assert.deepEqual([atual().nota, atual().anotacoes, tela.gravacoes, dialogo.open], [8.5, "Gostei", 1, false]);
  });
  await t.test("CA-37: nota mudada em outra aba", () => {
    const { tela, erro, digitar, salvar, atual } = abrirJanela(obra({ nota: 7 }));
    digitar("nota", "8");
    tela.salva.mangas[0].nota = 9;
    salvar();
    assert.deepEqual([tela.gravacoes, atual().nota], [0, 9]);
    assert.match(erro.textContent, /^“Minha nota” mudou em outra aba\. Nada foi salvo\./);
  });
  await t.test("erro em Mais opções abre Mais opções", () => {
    const { no, campos, digitar, salvar } = abrirJanela(obra());
    digitar("totalCapitulos", "x");
    salvar();
    assert.deepEqual([no("#mais-opcoes").open, campos.totalCapitulos.focado], [true, 1]);
  });
  await t.test("uma data pela metade não apaga a que está salva", () => {
    const { tela, campos, erro, digitar, salvar } = abrirJanela(obra());
    campos.inicio.validity = { valid: false, badInput: true };
    digitar("inicio", "");
    salvar();
    assert.deepEqual([tela.gravacoes, erro.textContent, campos.inicio.focado], [0, "Confira a data de início: complete dia, mês e ano ou apague o campo.", 1]);
  });
  await t.test("uma data fora dos limites, digitada agora, é recusada; se já estava salva, não impede as outras mudanças", () => {
    const nova = abrirJanela(obra());
    nova.campos.inicio.validity = { valid: false, badInput: false };
    nova.digitar("inicio", "0026-01-10");
    nova.salvar();
    assert.equal(nova.tela.gravacoes, 0);
    const antiga = abrirJanela(obra({ inicioPessoal: "0026-01-10" }));
    antiga.campos.inicio.validity = { valid: false, badInput: false };
    antiga.digitar("valor", "75");
    antiga.salvar();
    assert.deepEqual([antiga.atual().progresso.valor, antiga.atual().inicioPessoal], ["75", "0026-01-10"]);
  });
  await t.test("a data de conclusão escondida não impede de salvar", () => {
    const { tela, campos, digitar, salvar } = abrirJanela(obra());
    campos.conclusao.validity = { valid: false, badInput: true };
    digitar("valor", "75");
    salvar();
    assert.equal(tela.gravacoes, 1);
  });
  await t.test("falha ao gravar", () => {
    const { tela, campos, dialogo, erro, digitar, salvar, atual } = abrirJanela(obra());
    digitar("valor", "75");
    tela.cheia = true;
    salvar();
    assert.deepEqual([dialogo.open, campos.valor.value, erro.textContent, atual().progresso.valor], [true, "75", "Não foi possível salvar. Os dados anteriores foram mantidos.", "58"]);
    tela.cheia = false;
    salvar();
    assert.deepEqual([dialogo.open, atual().progresso.valor], [false, "75"]);
  });
  await t.test("campo mudado em outra aba", () => {
    const { tela, dialogo, erro, digitar, salvar, atual } = abrirJanela(obra());
    digitar("valor", "75");
    tela.salva.mangas[0].progresso.valor = "59";
    salvar();
    assert.deepEqual([dialogo.open, tela.gravacoes, atual().progresso.valor], [true, 0, "59"]);
    assert.match(erro.textContent, /^“Último lido” mudou em outra aba\. Nada foi salvo\./);
  });
  await t.test("obra removida em outra aba", () => {
    const { tela, erro, digitar, salvar } = abrirJanela(obra());
    digitar("valor", "75");
    tela.salva.mangas = [];
    salvar();
    assert.equal(erro.textContent, "Esta obra não está mais na coleção salva.");
  });
  await t.test("importação que começou com a janela aberta", () => {
    const { app, tela, erro, digitar, salvar } = abrirJanela(obra());
    digitar("valor", "75");
    app.importando = true;
    salvar();
    assert.deepEqual([tela.gravacoes, erro.textContent], [0, "Há uma importação em andamento. Conclua ou cancele antes de salvar."]);
  });
});

test("se a tela estreitar com a janela aberta, ela continua na frente dos detalhes, com o cursor no mesmo campo", () => {
  const { app, janela, dialogo, campos, digitar } = abrirJanela(obra(), { nosDetalhes: true });
  /** @type {string[]} */
  const ordem = [];
  dialogo.showModal = () => { ordem.push("editar"); dialogo.open = true; };
  digitar("titulo", "Pela metade");
  dialogo.scrollTop = 120;
  // No navegador, abrir outra janela leva o cursor para ela.
  const detalhesCelular = { open: false, append() {}, showModal() { this.open = true; ordem.push("detalhes"); app.document.activeElement = new Elemento(); } };
  app.document.activeElement = campos.titulo;
  Object.assign(app, { telaCompacta: { matches: true }, abertosEmJanela: false, obraAberta: {}, detalhesDesktop: {}, detalhesCelular, janelaEditar: janela });
  app.posicionarDetalhes();
  assert.deepEqual([ordem, campos.titulo.value, campos.titulo.focado, dialogo.scrollTop], [["detalhes", "editar"], "Pela metade", 1, 120]);
  app.posicionarDetalhes();
  assert.equal(ordem.length, 2, "Já na frente, nada pisca.");
  dialogo.close();
  detalhesCelular.open = false;
  app.posicionarDetalhes();
  assert.deepEqual(ordem.slice(2), ["detalhes"], "Fechada, ela não abre sozinha.");
});

test("a janela acompanha a situação, a unidade e o ritmo", async (t) => {
  await t.test("a data de conclusão aparece com Lido", () => {
    const { campos, digitar } = abrirJanela(obra());
    digitar("situacao", "Já li");
    assert.deepEqual([campos.conclusao.pai.hidden, campos.conclusao.value], [false, ""], "Começa em branco.");
    digitar("situacao", "Lendo");
    assert.equal(campos.conclusao.pai.hidden, true);
  });
  await t.test("o capítulo registrado não vira volume", () => {
    const { campos, digitar } = abrirJanela(obra());
    digitar("unidade", "volume");
    assert.equal(campos.valor.value, "");
    digitar("unidade", "capitulo");
    assert.equal(campos.valor.value, "58", "Ao voltar, o número registrado volta.");
    digitar("valor", "14");
    digitar("unidade", "volume");
    assert.equal(campos.valor.value, "14", "O que a pessoa digitou fica.");
  });
  await t.test("manter o ritmo escreve o tempo, que ainda pode ser mudado", () => {
    const { campos, no, digitar, salvar, atual } = abrirJanela(obra());
    digitar("capitulos", "200");
    const botao = no("#manter-ritmo");
    assert.deepEqual([botao.hidden, botao.textContent], [false, "Manter o ritmo: 31–38 h"]);
    botao.acionar("click");
    assert.deepEqual([campos.tempo.value, campos.tempo.focado, botao.hidden, no("#ritmo-editar").textContent], ["31–38", 1, true, "Dá 9–11 min por capítulo."]);
    digitar("capitulos", "210");
    assert.equal(botao.textContent, "Manter o ritmo: 33–40 h", "Outro número de capítulos, outra sugestão.");
    digitar("tempo", "50");
    assert.equal(botao.hidden, true, "Tempo escrito pela pessoa não é corrigido.");
    digitar("tempo", "31–38");
    salvar();
    assert.deepEqual([atual().capitulos, atual().tempo], ["210", "31–38 h"]);
  });
  await t.test("sem usar o botão, o tempo não muda", () => {
    const { digitar, salvar, atual } = abrirJanela(obra());
    digitar("capitulos", "200");
    salvar();
    assert.deepEqual([atual().capitulos, atual().tempo], ["200", "18-22 h"]);
  });
});

test("CA-28: o aviso de salvar diz o que acontece com a conferência e com o progresso retirado", () => {
  const avisar = (/** @type {Dados} */ manga, /** @type {string} */ campo, /** @type {boolean} */ ligada, valor = "Outro") => {
    const { tela, digitar, salvar } = abrirJanela(manga, { ligada });
    digitar(campo, valor);
    salvar();
    return tela.mostradas[0][2];
  };
  assert.equal(avisar(obra(), "valor", false, ""), "Alterações salvas. O progresso foi retirado.");
  assert.equal(avisar(gravar(obra({ progresso: undefined })), "valor", false, "1"), "Alterações salvas.");
  assert.equal(avisar(gravar(obra({ progresso: undefined })), "generos", false), "Alterações salvas.", "Quem nunca teve progresso não o perdeu.");
  assert.equal(avisar(conferida(obra()), "titulo", true), "Alterações salvas. A conferência será refeita.");
  assert.equal(avisar(conferida(obra()), "titulo", false), "Alterações salvas. A conferência do título antigo saiu.");
  assert.equal(avisar(obra(), "titulo", false), "Alterações salvas.");
  assert.equal(avisar(conferida(obra()), "generos", true), "Alterações salvas.");
});

test("CA-25 e CA-26: os editores antigos saíram, e o rodapé tem só cancelar e salvar", () => {
  assert.doesNotMatch(codigoApp + pagina, /Salvar progresso|Salvar total|Salvar situação|Salvar início|Editar progresso|editor-progresso|editor-inicio|editor-leitura/);
  const formulario = /<form id="form-editar"[\s\S]*?<\/form>/.exec(pagina)?.[0] ?? "";
  const rodape = /<div class="acoes-dialogo">[\s\S]*?<\/div>/.exec(formulario)?.[0] ?? "";
  assert.deepEqual([...rodape.matchAll(/<button[^>]*>([^<]+)</g)].map(([, texto]) => texto), ["Cancelar", "Salvar alterações"]);
  assert.ok(rodape.includes('id="erro-editar" role="alert"'), "O motivo de uma falha fica à vista, junto dos botões.");
  assert.equal(formulario.match(/type="submit"/g)?.length, 1, "Enter aciona o único botão de salvar.");
  assert.match(formulario, /class="form-colecao" novalidate/);
  assert.match(formulario, /<label>Minhas anotações <textarea name="anotacoes" rows="4"><\/textarea><\/label>/, "Num campo de várias linhas, Enter pula linha em vez de salvar.");
  const nomes = [...formulario.matchAll(/ name="(\w+)"/g)].map(([, nome]) => nome);
  assert.deepEqual(nomes, Object.keys(runInContext("rotulosDaEdicao", app)), "Cada campo tem nome na tela, na mesma ordem.");
  assert.match(formulario, /name="tempo"(?![^>]*type="number")/, "Um campo numérico apagaria \"18-22\".");
  assert.match(estilo, /body:has\(:is\(#detalhes-celular, #dialog-editar\)\[open\]\) \{ overflow: hidden; \}/, "A página de trás não rola.");
});
