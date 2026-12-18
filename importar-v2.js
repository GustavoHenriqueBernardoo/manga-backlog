"use strict";

// Um XLSX é um pacote ZIP. Lemos a estrutura e a V2 sem abrir as outras abas.
function importarV2(bytes) {
  const meta = abrirPartes(bytes, [
    "xl/workbook.xml", "xl/_rels/workbook.xml.rels",
    "xl/sharedStrings.xml", "xl/styles.xml",
  ]);
  const livro = meta["xl/workbook.xml"];
  if (!livro || !meta["xl/_rels/workbook.xml.rels"]) {
    throw new Error("O arquivo não tem a estrutura de uma planilha .xlsx.");
  }
  const aba = elementos(livro, "sheet").find((folha) => folha.getAttribute("name") === "V2");
  if (!aba) {
    throw new Error("A planilha não tem uma aba chamada V2.");
  }

  const id = aba.getAttribute("r:id") || [...aba.attributes].find((atributo) => atributo.localName === "id")?.value;
  const relacoes = meta["xl/_rels/workbook.xml.rels"];
  const relacao = elementos(relacoes, "Relationship").find((item) => item.getAttribute("Id") === id);
  const destino = relacao?.getAttribute("Target");
  if (!destino || relacao.getAttribute("TargetMode") === "External") {
    throw new Error("Não foi possível localizar os dados da aba V2.");
  }
  const caminho = new URL(destino, "https://arquivo.local/xl/workbook.xml").pathname.slice(1);
  const dados = abrirPartes(bytes, [caminho])[caminho];
  const linhas = elementos(dados, "row").map((linha) => {
    return new Map(elementos(linha, "c").map((celula) => [
      celula.getAttribute("r").replace(/\d+$/, ""), celula,
    ]));
  });
  const textos = elementos(meta["xl/sharedStrings.xml"], "si").map(textoRico);
  const estilos = meta["xl/styles.xml"];
  const formatos = elementos(elementos(estilos, "cellXfs")[0], "xf");
  const preenchimentos = elementos(elementos(estilos, "fills")[0], "fill");
  const formatosPersonalizados = new Map(elementos(estilos, "numFmt").map((formato) => [
    formato.getAttribute("numFmtId"), formato.getAttribute("formatCode"),
  ]));
  const calendario1904 = ["1", "true"].includes(elementos(livro, "workbookPr")[0]?.getAttribute("date1904"));

  function valor(linha, coluna) {
    const celula = linha.get(coluna);
    if (celula?.getAttribute("t") === "inlineStr") return textoRico(elementos(celula, "is")[0]);
    const bruto = elementos(celula, "v")[0]?.textContent ?? "";
    return celula?.getAttribute("t") === "s" ? (textos[Number(bruto)] ?? "") : bruto;
  }

  function dataOuTexto(linha, coluna) {
    const original = valor(linha, coluna);
    const celula = linha.get(coluna);
    if (!celula || !/^\d+(\.\d+)?$/.test(original) || ![null, "n"].includes(celula.getAttribute("t"))) {
      return original;
    }
    const formato = formatos[Number(celula.getAttribute("s"))]?.getAttribute("numFmtId");
    const mascara = formatosPersonalizados.get(formato);
    const ehData = Number(formato) >= 14 && Number(formato) <= 17
      || /^[dmy]+[\/.-][dmy]+([\/.-][dmy]+)?$/i.test(mascara ?? "");
    if (!ehData) return original;

    const dias = Number(original);
    const origem = calendario1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, dias < 60 ? 31 : 30);
    const data = new Date(origem + Math.floor(dias) * 86400000);
    return Number.isNaN(data.getTime()) ? original : data.toLocaleDateString("pt-BR", { timeZone: "UTC" });
  }

  const campos = {
    titulo: ["manga", "mangá"],
    generos: ["genre", "gênero", "gêneros"],
    volumes: ["volumes"],
    capitulos: ["chapters", "capítulos", "capitulos"],
    tempo: ["est. reading time", "tempo estimado"],
    publicacao: ["status", "publicação"],
    inicio: ["started", "starded", "início"],
    conclusao: ["finished", "conclusão"],
  };
  const lerCabecalhos = (linha) => [...linha.keys()].map((coluna) => [
    coluna, valor(linha, coluna).trim().toLowerCase().replace(/\s+/g, " "),
  ]);
  const cabecalho = linhas.findIndex((linha) => lerCabecalhos(linha).some(([, nome]) => campos.titulo.includes(nome)));
  if (cabecalho < 0) throw new Error('Falta o cabeçalho obrigatório "Manga" na aba V2.');

  const nomes = lerCabecalhos(linhas[cabecalho]);
  const colunas = {};
  for (const [campo, opcoes] of Object.entries(campos)) {
    const candidatas = nomes.filter(([, nome]) => opcoes.includes(nome));
    if (candidatas.length > 1) {
      throw new Error(`O cabeçalho "${opcoes[0]}" aparece mais de uma vez na aba V2.`);
    }
    colunas[campo] = candidatas[0]?.[0];
  }
  const obrigatorias = { volumes: "Volumes", capitulos: "Chapters" };
  const ausentes = Object.entries(obrigatorias).filter(([campo]) => !colunas[campo]).map(([, nome]) => nome);
  if (ausentes.length) {
    throw new Error(`Cabeçalho obrigatório ausente na aba V2: ${ausentes.join(", ")}.`);
  }

  const cores = new Map([
    ["00FF00", "Já li"],
    ["CCCCCC", "Prioridade"],
    ["B7B7B7", "Prioridade"],
    ["00FFFF", "Próximos"],
  ]);

  return linhas.slice(cabecalho + 1).filter((linha) => valor(linha, colunas.titulo).trim()).map((linha) => {
    const estilo = formatos[Number(linha.get(colunas.titulo).getAttribute("s"))];
    const fundo = estilo && preenchimentos[Number(estilo.getAttribute("fillId"))];
    const cor = elementos(fundo, "fgColor")[0]?.getAttribute("rgb")?.slice(-6).toUpperCase();
    return {
      titulo: valor(linha, colunas.titulo),
      generos: valor(linha, colunas.generos),
      volumes: valor(linha, colunas.volumes),
      capitulos: valor(linha, colunas.capitulos),
      tempo: valor(linha, colunas.tempo),
      publicacao: valor(linha, colunas.publicacao),
      inicio: dataOuTexto(linha, colunas.inicio),
      conclusao: dataOuTexto(linha, colunas.conclusao),
      situacao: cores.get(cor) ?? "Sem classificação",
    };
  });
}

function abrirPartes(bytes, nomes) {
  const partes = fflate.unzipSync(bytes, {
    filter(entrada) {
      if (!nomes.includes(entrada.name)) return false;
      if (entrada.originalSize > 16 * 1024 * 1024) {
        throw new Error("Uma parte da planilha é grande demais para esta prévia.");
      }
      return true;
    },
  });
  return Object.fromEntries(Object.entries(partes).map(([nome, parte]) => {
    const xml = new DOMParser().parseFromString(new TextDecoder().decode(parte), "application/xml");
    if (elementos(xml, "parsererror").length) throw new Error("O arquivo contém dados inválidos.");
    return [nome, xml];
  }));
}

function elementos(no, nome) {
  return no ? [...no.getElementsByTagNameNS("*", nome)] : [];
}

function textoRico(no) {
  return elementos(no, "t").map((texto) => texto.textContent).join("");
}
