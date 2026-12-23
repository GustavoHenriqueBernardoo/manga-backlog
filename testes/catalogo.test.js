// @ts-check
"use strict";

// Testes das abas de leitura e das capas do fundo da página, com obras fictícias.
// Execute na pasta do projeto: node --test

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createContext, runInContext } = require("node:vm");

const [codigoApp, codigoCapas, pagina] = ["app.js", "capas.js", "index.html"]
  .map((nome) => readFileSync(join(__dirname, "..", nome), "utf8"));

// O app.js depende da página; por isso só as declarações são carregadas, sem executar o início do app.
const constantes = ["situacoesLeitura", "rotulosDeLeitura", "gruposDeLeitura"].map((nome) => {
  const trecho = new RegExp(`^const ${nome} = [\\s\\S]*?;$`, "m").exec(codigoApp);
  assert.ok(trecho, `A constante ${nome} não foi encontrada em app.js.`);
  return trecho[0];
});
const funcoes = codigoApp.match(/^(?:async )?function \w+\([\s\S]*?^}/gm) ?? [];
/** @type {Record<string, any>} */
const app = createContext({ URL });
for (const codigo of [codigoCapas, [...constantes, ...funcoes].join("\n")]) runInContext(codigo, app);

const situacoes = ["Já li", "Prioridade", "Próximos", "Sem classificação", "Lendo"];
const abas = [...pagina.matchAll(/<button type="button" data-leitura="([^"]*)" aria-pressed="(true|false)">([^<]+)</g)]
  .map(([, filtro, ligada, rotulo]) => ({ filtro, ligada: ligada === "true", rotulo }));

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

test("o aviso e o erro do cadastro ficam no mesmo rodapé de Salvar mangá", () => {
  const formulario = /<form id="form-adicionar"[\s\S]*?<\/form>/.exec(pagina)?.[0] ?? "";
  const rodape = /<div class="acoes-dialogo">[\s\S]*?<\/div>/.exec(formulario)?.[0] ?? "";
  for (const trecho of ['id="aviso-dados-manga"', 'id="erro-adicionar"', "Salvar mangá"]) assert.ok(rodape.includes(trecho), trecho);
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
