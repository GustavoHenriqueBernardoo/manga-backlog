// @ts-check
"use strict";

// Conferência de volumes e capítulos: lê a Wikipédia em inglês, compara com a Kitsu e com a coleção e decide
// o total de cada obra. Da mesma página saem o autor e a revista; o resumo vem da Wikipédia em português, se houver.
// Este arquivo não acessa a página nem a coleção salva; quem grava é o app.js.

/** @typedef {"volume" | "capitulo"} Unidade */
/** @typedef {"conferido" | "a revisar" | "não conferido"} Marca */
/** @typedef {"japonesa" | "americana" | "reunida"} Edicao a reunida é a americana com mais de um volume por livro */

/**
 * O que as fontes informam sobre uma obra. Nulo quando a fonte não informa.
 * @typedef {object} Contagens
 * @property {string | null} pagina página da Wikipédia usada
 * @property {boolean | null} completa publicação encerrada no Japão; nulo sem a ficha da Wikipédia
 * @property {number | null} japoneses volumes lançados no Japão
 * @property {number | null} americanos último volume lançado nos EUA, pela numeração japonesa
 * @property {number | null} livros livros americanos, quando reúnem mais de um volume
 * @property {number | null} ultimoCapitulo
 * @property {number | null} kitsuVolumes
 * @property {number | null} kitsuCapitulos
 */

/**
 * @typedef {object} Resultado
 * @property {Marca} marca
 * @property {number | null} total total aplicado; nulo mantém o da coleção
 * @property {Edicao} [edicao] só nos volumes
 * @property {boolean} [escolhido] a pessoa decidiu depois de ver os números; vale também para o que esse total cresceu desde então
 */

/** @typedef {{consultadaEm: string, contagens: Contagens, volumes: Resultado, capitulos: Resultado}} Conferencia */

/**
 * Começo de uma página da Wikipédia.
 * @typedef {object} Resumo
 * @property {string} texto
 * @property {"pt" | "en"} idioma do texto
 * @property {string} pagina de onde ele veio; é da Wikipédia em inglês também quando o texto foi traduzido
 * @property {true} [traduzido] pelo tradutor do navegador, a pedido da pessoa
 */

/**
 * O que a Wikipédia diz da obra além dos números. Listas vazias e resumo nulo quando ela não informa.
 * @typedef {object} Ficha
 * @property {string} pagina a da conferência, em inglês; se a conferência passar a outra página, a ficha é buscada de novo
 * @property {string[]} autores
 * @property {string[]} arte vazia quando é dos próprios autores
 * @property {string[]} revistas na ordem em que a obra saiu
 * @property {Resumo | null} resumo
 */

/**
 * Campos da obra usados na conferência.
 * @typedef {object} ObraConferida
 * @property {string} id
 * @property {string} titulo
 * @property {string} [volumes]
 * @property {string} [capitulos]
 * @property {{unidade: string, valor: string}} [progresso]
 * @property {{provedor?: string}} [fonteCadastro]
 * @property {Record<string, {total: number}>} [totaisParaCalculo]
 * @property {Conferencia} [conferencia]
 * @property {Unidade[]} [numerosDigitados] números que a pessoa escreveu em Editar e que esperam a próxima conferência
 * @property {Ficha & {consultadaEm: string}} [ficha]
 */

/** @typedef {{titulo: string, texto: string}} PaginaDaWiki */
/** @typedef {{numero: number, japao?: string, eua?: string, isbn: string, capitulo: number}} VolumeDaWiki */
/** @typedef {{volumes: number | null, capitulos: number | null, titulos: string[]}} ObraNaKitsu */

const modelosDeListaNumerada = "(?:numbered list|ordered list|#invoke:list\\s*\\|\\s*ordered)";

// Qualquer pessoa edita a Wikipédia, e o app lê as páginas sozinho. Por isso a leitura passa pelo texto uma vez só:
// uma expressão que volta atrás várias vezes travaria a tela numa página estragada.

/** @param {number[]} numeros @returns {number} o maior, ou zero; Math.max falha com listas enormes */
function maiorNumero(numeros) {
  return numeros.reduce((maior, numero) => Math.max(maior, numero), 0);
}

/**
 * @param {string} texto @param {RegExp} abertura do começo do trecho até o fim do texto @param {string | RegExp} fecho
 * @returns {string} sem os trechos entre a abertura e o fecho
 */
function retirarTrechos(texto, abertura, fecho) {
  const partes = texto.split(fecho);
  return partes.map((parte, indice) => indice < partes.length - 1 ? parte.replace(abertura, "") : parte).join("");
}

/** @param {string} texto @returns {string} sem comentários e referências, que repetem datas e números */
function limparWikitexto(texto) {
  const comReferencias = retirarTrechos(texto, /<!--[\s\S]*$/, "-->")
    .replace(/<ref[^>]*(?:>|$)/gi, (marca) => marca.endsWith("/>") ? "" : marca);
  return retirarTrechos(comReferencias, /<ref[\s\S]*$/i, /<\/ref>/i).replaceAll("{{!}}", "|");
}

/**
 * Um modelo procurado dentro de outro igual é lido à parte e fica como "{{}}" no de fora; assim, cada trecho é lido uma vez só.
 * @param {string} texto @param {string} nome expressão com o nome do modelo @returns {string[]} conteúdo de cada {{nome …}}, na ordem da página
 */
function lerModelos(texto, nome) {
  // Uma chave a mais, como em "{{{nome", não impede a Wikipédia de reconhecer o modelo.
  const procurado = new RegExp(`\\{?\\s*${nome}\\s*(?=[|}\\n])`, "iy");
  /** Para cada modelo ainda aberto, se é um dos procurados. @type {boolean[]} */
  const abertos = [];
  /** Os procurados ainda abertos, do mais de fora ao mais de dentro. @type {{inicio: number, desde: number, conteudo: string}[]} */
  const emLeitura = [];
  /** @type {{inicio: number, conteudo: string}[]} */
  const encontrados = [];
  for (const { 0: chaves, index } of texto.matchAll(/\{\{|\}\}/g)) {
    if (chaves === "{{") {
      procurado.lastIndex = index + 2;
      const serve = procurado.test(texto);
      abertos.push(serve);
      if (!serve) continue;
      const deFora = emLeitura.at(-1);
      if (deFora) deFora.conteudo += texto.slice(deFora.desde, index + 2);
      emLeitura.push({ inicio: index, desde: index + 2, conteudo: "" });
      continue;
    }
    const modelo = abertos.pop() ? emLeitura.pop() : undefined;
    if (!modelo) continue;
    modelo.conteudo += texto.slice(modelo.desde, index);
    encontrados.push(modelo);
    const deFora = emLeitura.at(-1);
    if (deFora) deFora.desde = index;
  }
  return encontrados.sort((a, b) => a.inicio - b.inicio).map(({ conteudo }) => conteudo);
}

/** @param {string} modelo @returns {string[]} partes separadas por "|", sem dividir modelos e links internos */
function dividirModelo(modelo) {
  const partes = [];
  let nivel = 0;
  let inicio = 0;
  for (const { 0: sinal, index } of modelo.matchAll(/\{\{|\[\[|\}\}|\]\]|\|/g)) {
    if (sinal !== "|") nivel += sinal === "{{" || sinal === "[[" ? 1 : -1;
    else if (nivel === 0) {
      partes.push(modelo.slice(inicio, index));
      inicio = index + 1;
    }
  }
  return [...partes, modelo.slice(inicio)];
}

/** @param {string} modelo @returns {Record<string, string>} parâmetros nomeados, com o nome em minúsculas */
function lerParametros(modelo) {
  return Object.fromEntries(dividirModelo(modelo).slice(1).map((parte) => {
    const igual = parte.indexOf("=");
    return [parte.slice(0, Math.max(igual, 0)).trim().toLowerCase(), parte.slice(igual + 1).trim()];
  }));
}

/** @param {string} [texto] @returns {string | undefined} primeira data, em AAAA-MM-DD; mês e ano valem pelo dia 1 */
function primeiraData(texto = "") {
  const meses = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  /** @type {string[]} */
  const datas = [];
  /** @param {string} ano @param {string} mes número ou nome em inglês @param {string} [dia] @returns {string} */
  const anotar = (ano, mes, dia = "1") => {
    const numero = Number(mes) || meses.indexOf(mes.slice(0, 3).toLowerCase()) + 1;
    if (numero) datas.push(`${ano}-${String(numero).padStart(2, "0")}-${dia.padStart(2, "0")}`);
    return "";
  };
  texto.replace(/\{\{[^{|}]*\|\s*(\d{4})\s*\|\s*(\d{1,2})(?:\s*\|\s*(\d{1,2}))?[^}]{0,200}\}\}/g, (_, ano, mes, dia) => anotar(ano, mes, dia))
    .replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, ano, mes, dia) => anotar(ano, mes, dia))
    .replace(/([A-Z][a-z]+)\.? (\d{1,2}), (\d{4})/g, (_, mes, dia, ano) => anotar(ano, mes, dia))
    .replace(/(\d{1,2}) ([A-Z][a-z]+) (\d{4})/g, (_, dia, mes, ano) => anotar(ano, mes, dia))
    .replace(/([A-Z][a-z]+),? (\d{4})/g, (_, mes, ano) => anotar(ano, mes));
  return datas.sort()[0];
}

/** @param {string} [titulo] @returns {string} só letras e números, para comparar títulos */
function chaveDoTitulo(titulo = "") {
  return titulo.replace(/\{\{noitalic\|/gi, "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replaceAll("×", "x").replace(/[^\p{L}\p{N}]/gu, "");
}

/** @param {Record<string, string>} ficha @returns {number | null} o número inicial, como em "16 (lista)" */
function volumesDaFicha({ volumes = "" }) {
  return inteiroPositivo(/^\s*\d+/.exec(volumes)?.[0]);
}

/**
 * Escolhe a ficha do mangá. Uma página pode ter várias, como a do romance de origem e a de uma continuação.
 * @param {string} texto @param {string[]} titulos o da coleção e, depois, os outros títulos da Kitsu
 * @returns {Record<string, string> | undefined} nulo também quando só há fichas de várias obras com outros títulos
 */
function lerFicha(texto, titulos) {
  // Sem tipo, ou com um tipo que o modelo não conhece, a ficha é de mangá.
  const fichas = lerModelos(limparWikitexto(texto), "infobox animanga/print").map(lerParametros)
    .filter(({ type = "" }) => !/novel|film|mook|other/i.test(type));
  const comTitulo = titulos.map((titulo) => fichas.find((ficha) => ficha.title && chaveDoTitulo(ficha.title) === chaveDoTitulo(titulo)));
  const comVolumes = fichas.filter(volumesDaFicha);
  return comTitulo.find(Boolean) ?? comVolumes.find((ficha) => !ficha.title)
    ?? (comVolumes.length > 1 ? undefined : comVolumes[0] ?? fichas[0]);
}

/** @param {string} modelo conteúdo de {{…}}, sem outros modelos dentro @returns {string} o texto que ele mostra; vazio em notas e modelos desconhecidos */
function abrirModelo(modelo) {
  const [nome, ...partes] = modelo.split("|");
  const valores = partes.map((parte) => parte.replace(/^\s*1\s*=/, "")).filter((parte) => !/^\s*[\w -]{1,30}=/.test(parte));
  const chave = nome.trim().toLowerCase().replaceAll("_", " ");
  if (/^(?:ubl|ublist|unbulleted list|plain ?list|flat ?list|hlist|ordered list|numbered list)$/.test(chave)) return valores.join("\n");
  return /^(?:ill|illm|interlanguage link(?: multi)?|nihongo|nowrap|nobr|noitalic|nobold|small|smaller|abbr)$/.test(chave) ? valores[0] ?? "" : "";
}

/**
 * Nomes de um campo da ficha, como os autores ou as revistas. Datas, volumes e funções entre parênteses ficam de fora.
 * @param {string} [valor] em wikitexto, já sem referências @returns {string[]} no máximo 6; um nome que não dá para ler é descartado
 */
function lerNomes(valor = "") {
  let texto = valor.slice(0, 5000).replace(/\[\[(?:[^[\]|]*\|)?([^[\]|]*)\]\]/g, "$1").replace(/'{2,}/g, "").replaceAll("&nbsp;", " ").replaceAll("&amp;", "&");
  for (let nivel = 0; nivel < 6 && texto.includes("{{"); nivel += 1) texto = texto.replace(/\{\{([^{}]*)\}\}/g, (_, modelo) => abrirModelo(modelo));
  const nomes = texto.split(/\n|<br\s{0,3}\/?>/i).map((linha) => {
    let nome = linha.replace(/<[^<>]*>/g, "");
    for (let nivel = 0; nivel < 3; nivel += 1) nome = nome.replace(/\([^()]*\)/g, " ");
    return nome.replace(/^[\s*#:;•·–-]+/, "").replace(/\s+/g, " ").replace(/[\s,;:·–-]+$/, "").replaceAll(" ,", ",");
  });
  return [...new Set(nomes)].filter((nome) => nome.length <= 80 && /[\p{L}\p{N}]/u.test(nome) && !/[[\]{}|<>=()]/.test(nome)).slice(0, 6);
}

/**
 * Prepara o começo de uma página para virar resumo. Saem os parênteses com o nome em japonês e avisos como "[carece de fontes]".
 * @param {unknown} texto sem marcação, como a Wikipédia o entrega @returns {string} até 1.500 letras, cortado no fim de uma frase; vazio se for curto demais
 */
function limparResumo(texto) {
  if (typeof texto !== "string") return "";
  const limpo = texto.slice(0, 6000).toWellFormed()
    .replace(/\((?:[^()]|\([^()]*\))*\)/g, (trecho) => /[\u3040-\u30ff\u3400-\u9fff]/.test(trecho) ? "" : trecho)
    .replace(/\[[^[\]\n]{1,40}\]\??/g, "").replace(/[^\S\n]+/g, " ").replace(/ ([,.;:\n])/g, "$1").replace(/\n\s*/g, "\n").trim();
  if (limpo.length < 80) return "";
  if (limpo.length <= 1500) return limpo;
  const inicio = limpo.slice(0, 1500);
  const fimDaFrase = Math.max(inicio.lastIndexOf(". "), inicio.lastIndexOf(".\n")) + 1;
  return `${(fimDaFrase > 500 ? inicio.slice(0, fimDaFrase) : inicio.slice(0, inicio.lastIndexOf(" "))).toWellFormed()} …`;
}

/** @param {Record<string, string>} ficha @returns {{lista: string, secao: string}} nome da página da lista; vazio quando é a própria página */
function lerEnderecoDaLista(ficha) {
  const indicado = ficha.volume_list || ficha.chapter_list || "";
  const [lista, secao = ""] = (/\[\[([^\]|]*)/.exec(indicado)?.[1] ?? indicado).split("#");
  return { lista: lista.trim(), secao: secao.trim() };
}

/** @param {string} texto @param {string} secao @returns {string} a seção até o próximo título do mesmo nível; vazio se ela não existir */
function recortarSecao(texto, secao) {
  /** @type {{chave: string, nivel: number, fim: number}[]} */
  const titulos = [];
  for (const { 0: linha, index } of texto.matchAll(/^=.*$/gm)) {
    const titulo = linha.trimEnd();
    let nivel = 0;
    while (nivel * 2 + 2 < titulo.length && titulo[nivel] === "=" && titulo[titulo.length - 1 - nivel] === "=") nivel += 1;
    if (nivel) titulos.push({ chave: chaveDoTitulo(titulo.slice(nivel, -nivel)), nivel, fim: index + linha.length });
  }
  /** @param {string} nome */
  const comNome = (nome) => titulos.filter(({ chave }) => nome && chave === chaveDoTitulo(nome));
  // Títulos repetidos recebem um número no endereço: "Ensaio_2" é a segunda seção chamada "Ensaio".
  const [, nome, vez] = /^(.+)[ _](\d+)$/.exec(secao) ?? ["", "", "1"];
  const titulo = comNome(secao)[0] ?? comNome(nome)[Number(vez) - 1];
  if (!titulo) return "";
  const resto = texto.slice(titulo.fim);
  const fim = resto.search(new RegExp(`^={1,${titulo.nivel}}[^=]`, "m"));
  return fim < 0 ? resto : resto.slice(0, fim);
}

/**
 * Trecho com os volumes do mangá. A mesma página pode trazer antes os do romance de origem.
 * @param {string} texto @param {string} secao indicada na ficha @returns {string}
 */
function recortarLista(texto, secao) {
  return [secao, "Manga"].map((nome) => recortarSecao(texto, nome)).find((trecho) => lerVolumes(trecho).length) ?? texto;
}

/** @param {string} texto @returns {string[]} páginas em que uma lista longa foi dividida, como "List of … chapters (1–187)" */
function lerListasDivididas(texto) {
  const nomes = limparWikitexto(texto).replaceAll("''", "").matchAll(/\bList of [^\]|{}#\n]{0,200}(?:chapters|volumes) \([^\]|{}#\n]{0,60}\)/g);
  return [...new Set([...nomes].map((achado) => achado[0]))];
}

/** @param {string} texto @param {number} [limite] ignora números maiores, como anos soltos na página @returns {number} 0 sem capítulos numerados */
function maiorCapitulo(texto, limite = 9999) {
  /** @type {number[]} */
  const numeros = [];
  for (const modelo of lerModelos(texto, modelosDeListaNumerada)) {
    const partes = dividirModelo(modelo).slice(1);
    const inicio = Number(/^\s*start\s*=\s*(\d+)/i.exec(partes.find((parte) => /^\s*start\s*=/i.test(parte)) ?? "")?.[1] ?? 1);
    const itens = partes.filter((parte) => parte.trim() && !/^\s*ordered\s*$/i.test(parte)
      && !/start|type|style/i.test(/^\s*([\w-]+)\s*=/.exec(parte)?.[1] ?? ""));
    numeros.push(inicio + itens.length - 1);
  }
  // "* 675. …", "*107. …", "*Round 1494: …", "* Chapters 97–102" e "*Mission: 128–137".
  const linhas = texto.matchAll(/^[ \t]*[*:#|]+\s*(?:'{1,3}\s*)?(?:(?:#|\p{L}+[.:]?)\s*)?(\d{1,4})(?:\s*[-–]\s*(\d{1,4})(?!\d)|\s*[.:)])/gimu);
  for (const linha of linhas) numeros.push(Number(linha[2] ?? linha[1]));
  return maiorNumero(numeros.filter((numero) => numero <= limite));
}

/** @param {string} texto @returns {VolumeDaWiki[]} volumes em ordem; para quando a numeração recomeça, pois ali começa outra obra */
function lerVolumes(texto) {
  /** @type {VolumeDaWiki[]} */
  const volumes = [];
  for (const modelo of lerModelos(limparWikitexto(texto), "graphic novel list")) {
    const campos = lerParametros(modelo);
    const numero = Number(campos.volumenumber);
    if (!Number.isSafeInteger(numero) || numero < 1) continue;
    if (volumes.length && numero <= volumes[volumes.length - 1].numero) break;
    volumes.push({
      numero,
      japao: primeiraData(campos.originalreldate || campos.reldate),
      eua: primeiraData(campos.licensedreldate),
      isbn: (campos.licensedisbn ?? "").replace(/[^\dX]/gi, "").slice(0, 13),
      capitulo: maiorNumero(Object.entries(campos).filter(([nome]) => nome.startsWith("chapterlist")).map(([, lista]) => maiorCapitulo(lista))),
    });
  }
  return volumes;
}

/** @param {unknown} valor @returns {number | null} só números exatos: "419+" e "~65" não contam */
function inteiroPositivo(valor) {
  const texto = String(valor ?? "").trim();
  const numero = Number(texto);
  return /^\d+$/.test(texto) && Number.isSafeInteger(numero) && numero > 0 ? numero : null;
}

/** @param {number | null} valor @param {number | null} referencia @returns {boolean} até 10% de diferença são capítulos extras */
function capitulosProximos(valor, referencia) {
  return valor !== null && referencia !== null && Math.abs(valor - referencia) <= referencia * 0.1;
}

/**
 * Tira os números da ficha e da lista de volumes. A lista só vale se chegar ao volume que a ficha informa.
 * @param {string} pagina @param {Record<string, string>} ficha @param {string[]} listas textos com os volumes, na ordem das páginas
 * @param {ObraNaKitsu | null} kitsu @param {string} hoje AAAA-MM-DD @returns {Contagens}
 */
function contarNaWikipedia(pagina, ficha, listas, kitsu, hoje) {
  const completa = /\b(?:19|20)\d{2}\b/.test(ficha.last ?? "") && !/hiatus|present/i.test(ficha.last);
  const volumes = listas.flatMap(lerVolumes).sort((a, b) => a.numero - b.numero)
    .filter((volume, indice, todos) => volume.numero !== todos[indice - 1]?.numero);
  const naFicha = volumesDaFicha(ficha);
  const naLista = volumes.findLast((volume) => volume.japao && volume.japao <= hoje)?.numero ?? null;
  const adiantada = !completa && naLista !== null && naFicha !== null && naLista > naFicha && naLista - naFicha <= 2;
  const listaVale = naLista !== null && (naLista === naFicha || adiantada);
  const japoneses = listaVale ? naLista : naFicha;

  const nosEua = listaVale ? volumes.filter((volume) => volume.numero <= naLista && volume.eua && volume.eua <= hoje) : [];
  // Volumes do mesmo livro têm o mesmo ISBN e a mesma data; só o ISBN igual é erro de digitação.
  const livros = new Set(nosEua.map(({ numero, isbn, eua }) => isbn ? isbn + eua : numero)).size;

  let ultimoCapitulo = 0;
  if (listaVale) {
    ultimoCapitulo = maiorNumero(volumes.filter((volume) => !completa || volume.numero <= naLista).map((volume) => volume.capitulo));
    // Em andamento, a página lista também os capítulos que ainda não saíram em volume. O limite descarta anos e datas.
    if (ultimoCapitulo && !completa) {
      const limite = ultimoCapitulo + 100;
      ultimoCapitulo = Math.max(ultimoCapitulo, ...listas.map((texto) => maiorCapitulo(limparWikitexto(texto), limite)));
    }
  }
  const outroCorte = completa && kitsu?.capitulos && kitsu.volumes === japoneses && !capitulosProximos(ultimoCapitulo, kitsu.capitulos);
  return {
    pagina,
    completa,
    japoneses,
    americanos: nosEua.at(-1)?.numero ?? null,
    livros: livros < nosEua.length ? livros : null,
    // Numeração que recomeça a cada volume não passa da quantidade de volumes.
    ultimoCapitulo: ultimoCapitulo > (japoneses ?? 0) && !outroCorte ? ultimoCapitulo : null,
    kitsuVolumes: kitsu?.volumes ?? null,
    kitsuCapitulos: kitsu?.capitulos ?? null,
  };
}

/** @param {Unidade} unidade @returns {"volumes" | "capitulos"} o mesmo nome na obra e na conferência */
function campoDaUnidade(unidade) {
  return unidade === "volume" ? "volumes" : "capitulos";
}

/** @param {ObraConferida} obra @param {Unidade} unidade @returns {number} progresso na unidade; zero quando a leitura é contada na outra */
function lidoNaUnidade({ progresso }, unidade) {
  return progresso?.unidade === unidade ? Number(progresso.valor) : 0;
}

/**
 * Resultado que serve ao progresso atual, que pode ter avançado depois da consulta.
 * @param {ObraConferida} obra @param {Unidade} unidade @returns {Resultado | null} nulo sem conferência
 */
function contagemEmVigor(obra, unidade) {
  const campo = campoDaUnidade(unidade);
  const resultado = obra.conferencia?.[campo];
  if (!obra.conferencia || !resultado) return null;
  const { marca, edicao } = resultado;
  const total = resultado.total ?? inteiroPositivo(obra[campo]);
  const lido = lidoNaUnidade(obra, unidade);
  if (total === null || total >= lido) return resultado;
  // A numeração é a mesma: quem passou da edição americana segue na japonesa.
  const { japoneses } = obra.conferencia.contagens;
  if (edicao === "americana" && japoneses !== null && japoneses >= lido) return { marca, total: japoneses, edicao: "japonesa" };
  // Sem total próprio, só a marca "conferido" fala do número da coleção.
  return { marca: resultado.total === null && marca !== "conferido" ? marca : "a revisar", total: null };
}

/**
 * O que está em uso na unidade com o progresso atual, base de cada decisão nova.
 * @param {ObraConferida} obra @param {Unidade} unidade
 */
function usoDoTotal(obra, unidade) {
  const campo = campoDaUnidade(unidade);
  const emVigor = contagemEmVigor(obra, unidade);
  const meu = inteiroPositivo(obra[campo]);
  const lido = lidoNaUnidade(obra, unidade);
  // Um total menor que o progresso não está em uso.
  const emUso = [emVigor?.total, meu].find((total) => total && total >= lido) ?? null;
  // Quem passou do total continua na mesma edição, e a japonesa continua a numeração da americana.
  const gravada = obra.conferencia?.[campo].edicao;
  const edicao = emVigor?.edicao ?? (gravada === "americana" ? "japonesa" : gravada);
  const lendo = unidade === "volume" && lido > 0 && !obra.totaisParaCalculo?.volume;
  return {
    emVigor, meu, lido, emUso, edicao,
    /** O número que veio da Kitsu não confirma a própria Kitsu. */
    conta: obra.fonteCadastro?.provedor === "Kitsu" ? null : meu,
    /** Com leitura por volume iniciada, a edição não muda sozinha, salvo com total manual. */
    lendo,
    /** Também não muda sozinho o total que a pessoa escolheu. */
    protegido: lendo || !!emVigor?.escolhido,
    /**
     * O total em uso acompanha os lançamentos; o escolhido, só os da contagem que já o informava.
     * @param {"japoneses" | "americanos" | "livros" | "ultimoCapitulo"} contagem
     */
    cresceCom: (contagem) => !emVigor?.escolhido || obra.conferencia?.contagens[contagem] === emUso,
  };
}

/**
 * Aplica o total quando a contagem foi confirmada, cabe no progresso e a troca é permitida. Nos outros casos fica o
 * que está protegido ou, sem proteção, o número da coleção; na falta dele, vale o da fonte.
 * @param {ReturnType<typeof usoDoTotal>} uso @param {Marca} marca @param {number | null} alvo
 * @param {Edicao} [edicao] a do alvo @param {boolean} [podeCrescer] @returns {Resultado}
 */
function aplicarTotal({ emVigor, meu, lido, emUso, edicao: daLeitura, protegido }, marca, alvo, edicao, podeCrescer = false) {
  /** @param {number | null} total */
  const cabe = (total) => total !== null && total >= lido;
  const troca = !protegido || emUso === null || emUso === alvo || (podeCrescer && alvo !== null && alvo > emUso);
  const aplica = marca === "conferido" && cabe(alvo) && troca;
  const total = aplica ? alvo : (protegido ? [emUso, alvo] : [meu, alvo, emUso]).find(cabe) ?? null;
  // Durante a leitura, a edição fica registrada para a próxima consulta, qualquer que seja o total em uso.
  const edicaoDoTotal = total !== null && total === alvo ? edicao : lido > 0 || total === emUso ? daLeitura : undefined;
  return {
    marca: marca === "conferido" && !aplica ? "a revisar" : marca,
    total: total === meu ? null : total,
    ...(edicaoDoTotal && { edicao: edicaoDoTotal }),
    ...(emVigor?.escolhido && { escolhido: true }),
  };
}

/** @param {ObraConferida} obra @param {Contagens} contagens @returns {Resultado} */
function decidirVolumes(obra, contagens) {
  const { completa, japoneses, americanos, livros, kitsuVolumes: kitsu } = contagens;
  const uso = usoDoTotal(obra, "volume");
  const { meu, conta, lido, emUso } = uso;
  const daWikipedia = [japoneses, americanos];

  // Sem notícia da edição em uso nesta consulta, o total não muda.
  const porEdicao = { japonesa: japoneses, americana: completa ? japoneses : americanos, reunida: livros };
  if (uso.edicao && porEdicao[uso.edicao] === null && emUso !== null) {
    return aplicarTotal({ ...uso, protegido: true }, "não conferido", null);
  }
  if (japoneses === null) {
    // A ficha pode não trazer os volumes; em obra completa, a minha contagem e a da Kitsu decidem.
    const duas = completa && conta !== null && kitsu !== null;
    return aplicarTotal(uso, !duas ? "não conferido" : conta === kitsu ? "conferido" : "a revisar", kitsu);
  }

  // Quem conta os livros da edição que reúne volumes continua nela, e o total cresce com os lançamentos.
  if (livros !== null && livros >= lido && (meu === livros || uso.edicao === "reunida")) {
    return aplicarTotal(uso, "conferido", livros, "reunida", uso.edicao === "reunida" && uso.cresceCom("livros"));
  }
  // O progresso pode ter chegado a um livro que a fonte ainda não tem. Quem decide se a edição mudou é a pessoa.
  if (uso.lendo && uso.edicao === "reunida") return aplicarTotal(uso, "a revisar", null);

  if (completa) {
    const edicao = americanos === japoneses && livros === null ? "americana" : "japonesa";
    if (kitsu === japoneses || conta === japoneses) return aplicarTotal(uso, "conferido", japoneses, edicao);
    if (conta !== null && conta === kitsu) return aplicarTotal(uso, "conferido", conta);
    return aplicarTotal(uso, kitsu === null && conta === null ? "não conferido" : "a revisar", japoneses, edicao);
  }

  // Em andamento: a americana serve se tiver a mesma divisão, dois terços dos volumes e couber no progresso.
  const lancados = livros === null ? americanos ?? 0 : 0;
  const cabeAmericana = lancados > 0 && lancados >= lido;
  // A edição em leitura ou escolhida não muda. Sem registro dela, o número em uso a indica: igual ao da americana, é dela; maior que o que
  // saiu nos EUA, é da japonesa; menor, pode ser uma contagem antiga de qualquer uma, e só a pessoa pode levar a leitura para a japonesa.
  const peloNumero = emUso !== null && emUso > (livros ?? lancados) ? "japonesa" : uso.protegido && emUso === lancados ? "americana" : undefined;
  const mantida = lido > 0 || uso.protegido ? uso.edicao ?? peloNumero : undefined;
  const edicao = cabeAmericana && (mantida ? mantida === "americana" : lancados * 3 >= japoneses * 2) ? "americana" : "japonesa";
  const mudaEdicao = uso.lendo && emUso !== null && emUso !== japoneses && edicao === "japonesa" && mantida !== "japonesa";
  const kitsuDiscorda = kitsu !== null && !daWikipedia.includes(kitsu) && !(conta !== null && daWikipedia.includes(conta));
  const [alvo, cresce] = edicao === "americana" ? [lancados, uso.cresceCom("americanos")] : [japoneses, uso.cresceCom("japoneses")];
  return aplicarTotal(uso, kitsuDiscorda || mudaEdicao ? "a revisar" : "conferido", alvo, edicao, cresce);
}

/** @param {ObraConferida} obra @param {Contagens} contagens @returns {Resultado} */
function decidirCapitulos(obra, contagens) {
  const { completa, japoneses, ultimoCapitulo: ultimo, kitsuVolumes, kitsuCapitulos: kitsu } = contagens;
  const uso = usoDoTotal(obra, "capitulo");
  const { meu, conta } = uso;
  const minhaComKitsu = capitulosProximos(conta, kitsu);

  if (ultimo !== null) {
    const bastaWikipedia = !completa && kitsu === null;
    if (bastaWikipedia || capitulosProximos(kitsu, ultimo) || capitulosProximos(conta, ultimo)) {
      return aplicarTotal(uso, "conferido", ultimo, undefined, !completa && uso.cresceCom("ultimoCapitulo"));
    }
    if (completa && minhaComKitsu) return aplicarTotal(uso, "conferido", meu);
    return aplicarTotal(uso, kitsu === null && conta === null ? "não conferido" : "a revisar", ultimo);
  }
  if (meu !== null) {
    if (completa !== null && minhaComKitsu) return aplicarTotal(uso, "conferido", meu);
    return aplicarTotal(uso, completa && conta !== null && kitsu !== null ? "a revisar" : "não conferido", meu);
  }
  // Em andamento, a contagem da Kitsu costuma estar atrasada.
  const serveKitsu = completa === null || (completa && japoneses !== null && kitsuVolumes === japoneses);
  return aplicarTotal(uso, "não conferido", serveKitsu ? kitsu : null);
}

/** @param {Contagens} contagens @param {Unidade} unidade @returns {string} números que motivam a pergunta; a escolha vale enquanto não mudarem */
function numerosDaPergunta({ completa, japoneses, americanos, kitsuVolumes, ultimoCapitulo, kitsuCapitulos }, unidade) {
  return (unidade === "volume" ? [completa, japoneses, kitsuVolumes, completa ? null : americanos] : [ultimoCapitulo, kitsuCapitulos]).join();
}

/**
 * Decide os totais com o que as fontes informaram. Não altera a obra.
 * @param {ObraConferida} obra @param {Contagens} contagens @param {string} consultadaEm data em ISO @returns {Conferencia}
 */
function conferirObra(obra, contagens, consultadaEm) {
  const antes = obra.conferencia?.contagens;
  /** @param {Unidade} unidade @returns {Resultado} */
  const decidir = (unidade) => {
    const { emVigor, meu, lido } = usoDoTotal(obra, unidade);
    const escolhaVale = antes && emVigor?.escolhido && (emVigor.total ?? meu ?? 0) >= lido
      && numerosDaPergunta(antes, unidade) === numerosDaPergunta(contagens, unidade);
    if (escolhaVale) return emVigor;
    const decidido = unidade === "volume" ? decidirVolumes(obra, contagens) : decidirCapitulos(obra, contagens);
    return obra.numerosDigitados?.includes(unidade) ? preferirNumeroDaPessoa(obra, unidade, contagens, decidido) : decidido;
  };
  return { consultadaEm, contagens, volumes: decidir("volume"), capitulos: decidir("capitulo") };
}

/**
 * O número que a pessoa escreveu na coleção vale nas contas. Quando as fontes não o confirmam, ele conta como escolha dela.
 * Um texto sem número exato, como "419+", ou menor que o progresso não serve de total; aí a decisão fica com as fontes.
 * @param {ObraConferida} obra @param {Unidade} unidade @param {Contagens} contagens
 * @param {Resultado} decidido só pelas fontes @returns {Resultado}
 */
function preferirNumeroDaPessoa(obra, unidade, contagens, decidido) {
  const meu = inteiroPositivo(obra[campoDaUnidade(unidade)]);
  if (meu === null || meu < lidoNaUnidade(obra, unidade)) return decidido;
  const semOutroNumero = numerosDasContagens(contagens, unidade).every(({ total }) => total === meu);
  if (decidido.total === null && (decidido.marca === "conferido" || (decidido.marca === "não conferido" && semOutroNumero))) return decidido;
  const edicao = unidade === "volume" ? edicaoDoNumero(contagens, meu) : undefined;
  // Total nulo mantém o número da coleção, que é este.
  return { marca: "conferido", total: null, ...(edicao && { edicao }), escolhido: true };
}

/** @param {Contagens} contagens @param {number | null} total em volumes @returns {Edicao | undefined} edição que tem exatamente esse total */
function edicaoDoNumero({ japoneses, americanos, livros }, total) {
  if (total === null) return undefined;
  if (total === americanos && livros === null) return "americana";
  return total === japoneses ? "japonesa" : undefined;
}

/** @param {ObraConferida} obra @param {Unidade} unidade @returns {Marca | ""} vazia sem conferência ou com outro total definido pela pessoa */
function marcaDaContagem(obra, unidade) {
  const emVigor = contagemEmVigor(obra, unidade);
  const manual = obra.totaisParaCalculo?.[unidade]?.total;
  if (!emVigor || !manual) return emVigor?.marca ?? "";
  return emVigor.marca === "conferido" && manual === (emVigor.total ?? inteiroPositivo(obra[campoDaUnidade(unidade)])) ? "conferido" : "";
}

/** @param {ObraConferida} obra @param {Unidade} unidade @returns {{total: number, origem: string}[]} para a pessoa comparar */
function numerosDasFontes(obra, unidade) {
  return obra.conferencia ? numerosDasContagens(obra.conferencia.contagens, unidade) : [];
}

/** @param {Contagens} contagens @param {Unidade} unidade @returns {{total: number, origem: string}[]} */
function numerosDasContagens({ completa, japoneses, americanos, livros, kitsuVolumes, ultimoCapitulo, kitsuCapitulos }, unidade) {
  /** @type {[string, number | null][]} */
  const numeros = unidade === "volume"
    ? [["Wikipédia, edição americana", completa || livros ? null : americanos], ["Wikipédia, edição japonesa", japoneses], ["Kitsu", kitsuVolumes]]
    : [["Wikipédia, último capítulo", ultimoCapitulo], ["Kitsu", kitsuCapitulos]];
  return numeros.flatMap(([origem, total]) => total === null ? [] : [{ total, origem }]);
}

/**
 * Totais que a pessoa pode escolher: os das fontes, o que está em uso e o dela. Os menores que o progresso não servem.
 * @param {ObraConferida} obra @param {Unidade} unidade
 * @returns {{total: number | null, texto: string}[]} total nulo mantém o número da coleção
 */
function opcoesDeTotal(obra, unidade) {
  const { meu, lido, emUso } = usoDoTotal(obra, unidade);
  const dasFontes = numerosDasFontes(obra, unidade).map(({ total }) => total);
  return [...new Set([...dasFontes, emUso, meu])].flatMap((total) => {
    if (total === null || total < lido) return [];
    const texto = total === meu ? `${emUso === meu ? "Manter" : "Usar"} o meu (${meu})` : `${dasFontes.includes(total) ? "Usar" : "Manter"} ${total}`;
    return [{ total: total === meu ? null : total, texto }];
  });
}

/** @param {ObraConferida} obra @param {Unidade} unidade @param {number | null} total nulo mantém o número da coleção */
function escolherTotal(obra, unidade, total) {
  if (!obra.conferencia) throw new Error("A coleção mudou em outra aba. Reabra a página antes de escolher.");
  const campo = campoDaUnidade(unidade);
  const anterior = obra.conferencia[campo];
  const edicao = total === anterior.total ? anterior.edicao : unidade === "volume" ? edicaoDoNumero(obra.conferencia.contagens, total) : undefined;
  obra.conferencia = { ...obra.conferencia, [campo]: { marca: "conferido", total, ...(edicao && { edicao }), escolhido: true } };
}

/**
 * Decide de novo uma unidade com as contagens já consultadas, depois que o número da coleção mudou. A escolha e a edição
 * anteriores ficam de fora, porque eram do outro número. Sem conferência, não faz nada.
 * @param {ObraConferida} obra @param {Unidade} unidade @param {boolean} daPessoa se o número novo é decisão dela
 */
function decidirDeNovo(obra, unidade, daPessoa) {
  if (!obra.conferencia) return;
  const { contagens, consultadaEm } = obra.conferencia;
  const campo = campoDaUnidade(unidade);
  const doZero = { ...obra, conferencia: undefined, numerosDigitados: daPessoa ? [unidade] : [] };
  obra.conferencia = { ...obra.conferencia, [campo]: conferirObra(doZero, contagens, consultadaEm)[campo] };
}

/**
 * Faz valer o número que a pessoa acabou de escrever na coleção. Sem conferência, a obra guarda que ele é dela até a próxima.
 * @param {ObraConferida} obra já com o número novo @param {Unidade} unidade
 */
function valerNumeroDigitado(obra, unidade) {
  const exato = inteiroPositivo(obra[campoDaUnidade(unidade)]) !== null;
  decidirDeNovo(obra, unidade, exato);
  const outros = (obra.numerosDigitados ?? []).filter((outra) => outra !== unidade);
  guardarNumerosDigitados(obra, exato && !obra.conferencia ? [...outros, unidade] : outros);
}

/** @param {ObraConferida} obra @param {Unidade[]} unidades vazia retira o campo */
function guardarNumerosDigitados(obra, unidades) {
  if (unidades.length) obra.numerosDigitados = unidades;
  else delete obra.numerosDigitados;
}

/** @param {ObraConferida} obra @returns {Unidade[]} unidades em que o número da coleção vale por decisão da pessoa */
function numerosDaPessoa(obra) {
  /** @type {Unidade[]} */
  const unidades = ["volume", "capitulo"];
  return unidades.filter((unidade) => {
    const { escolhido, total } = obra.conferencia?.[campoDaUnidade(unidade)] ?? {};
    return obra.numerosDigitados?.includes(unidade) || (escolhido && total === null);
  });
}

/** @param {Contagens} contagens @returns {number} capítulos que a Kitsu conta além do último numerado */
function capitulosExtras({ ultimoCapitulo, kitsuCapitulos }) {
  return ultimoCapitulo !== null && kitsuCapitulos !== null && capitulosProximos(kitsuCapitulos, ultimoCapitulo)
    ? Math.max(0, kitsuCapitulos - ultimoCapitulo) : 0;
}

/** @param {ObraConferida} obra @param {number} agora em ms @returns {boolean} obra sem conferência ou com dados de 30 dias que ainda podem mudar */
function precisaConferir({ conferencia, progresso, numerosDigitados }, agora) {
  // Uma versão anterior do app pode ter conferido a obra sem conhecer os números digitados.
  if (!conferencia || numerosDigitados?.length) return true;
  const { completa, japoneses, americanos, ultimoCapitulo } = conferencia.contagens;
  // Quem passou do último número conhecido já leu um lançamento posterior à consulta; basta esperar um dia.
  const ultimo = progresso?.unidade === "volume" ? japoneses : ultimoCapitulo;
  const passou = !completa && ultimo !== null && Number(progresso?.valor) > ultimo;
  // O valor absoluto cobre uma data futura, gravada com o relógio errado.
  const dias = Math.abs(agora - Date.parse(conferencia.consultadaEm)) / (24 * 60 * 60 * 1000);
  if (dias < (passou ? 1 : 30)) return false;
  return !completa || (americanos !== null && americanos < (japoneses ?? 0))
    || conferencia.volumes.marca !== "conferido" || conferencia.capitulos.marca !== "conferido";
}

/** @param {any} valor campo `conferencia` lido da coleção ou de um backup @returns {boolean} */
function conferenciaValida(valor) {
  const contagens = valor?.contagens;
  /** @param {unknown} numero */
  const numeroOuNulo = (numero) => numero === null || (Number.isSafeInteger(numero) && Number(numero) > 0);
  /** @param {any} resultado @param {string[]} edicoes */
  const resultadoValido = (resultado, edicoes) => ["conferido", "a revisar", "não conferido"].includes(resultado?.marca)
    && numeroOuNulo(resultado.total) && [undefined, true].includes(resultado.escolhido)
    && (resultado.edicao === undefined || edicoes.includes(resultado.edicao));
  return typeof valor?.consultadaEm === "string" && Number.isFinite(Date.parse(valor.consultadaEm))
    && !!contagens && [true, false, null].includes(contagens.completa)
    && (contagens.pagina === null || (typeof contagens.pagina === "string" && contagens.pagina.length > 0 && contagens.pagina.length <= 255))
    && ["japoneses", "americanos", "livros", "ultimoCapitulo", "kitsuVolumes", "kitsuCapitulos"].every((campo) => numeroOuNulo(contagens[campo]))
    && resultadoValido(valor.volumes, ["japonesa", "americana", "reunida"]) && resultadoValido(valor.capitulos, []);
}

/** @param {ObraConferida} obra @returns {boolean} obra com página na Wikipédia, de onde a ficha ainda não veio */
function precisaDeFicha({ conferencia, ficha }) {
  const pagina = conferencia?.contagens.pagina;
  return !!pagina && ficha?.pagina !== pagina;
}

/** @param {any} valor campo `ficha` lido da coleção ou de um backup @returns {boolean} */
function fichaValida(valor) {
  /** @param {unknown} texto @param {number} maximo */
  const textoCurto = (texto, maximo) => typeof texto === "string" && texto.length > 0 && texto.length <= maximo;
  const resumo = valor?.resumo;
  return typeof valor?.consultadaEm === "string" && Number.isFinite(Date.parse(valor.consultadaEm)) && textoCurto(valor.pagina, 255)
    && ["autores", "arte", "revistas"].every((campo) => Array.isArray(valor[campo]) && valor[campo].length <= 6
      && valor[campo].every((/** @type {unknown} */ nome) => textoCurto(nome, 80)))
    && (resumo === null || (textoCurto(resumo?.texto, 5000) && ["pt", "en"].includes(resumo.idioma) && textoCurto(resumo.pagina, 255)
      && [undefined, true].includes(resumo.traduzido)));
}

/**
 * Obra da Kitsu com o mesmo título. Romances e histórias curtas de mesmo nome não servem.
 * @param {{title: string, outrosTitulos: string[], type?: string, volumes?: unknown, chapters?: unknown}[]} obras
 * @param {string} titulo @returns {ObraNaKitsu | null}
 */
function escolherNaKitsu(obras, titulo) {
  const chave = chaveDoTitulo(titulo);
  const obra = obras.find(({ type, title, outrosTitulos }) => ["manga", "manhwa", "manhua"].includes(type ?? "")
    && chave && [title, ...outrosTitulos].some((nome) => chaveDoTitulo(nome) === chave));
  // A Kitsu usa zero para contagem desconhecida.
  return obra ? {
    volumes: inteiroPositivo(obra.volumes), capitulos: inteiroPositivo(obra.chapters), titulos: [obra.title, ...obra.outrosTitulos],
  } : null;
}

/** @param {string} titulo @returns {string[]} nomes de página a procurar; retira o que a Wikipédia não aceita em títulos */
function paginasDoTitulo(titulo) {
  const nome = titulo.replace(/[\[\]{}|<>#\p{Cc}\p{Cs}]+/gu, " ").replace(/\s+/g, " ").trim();
  return nome ? [`${nome} (manga)`, nome] : [];
}

/** @param {number} ms @param {AbortSignal} sinal @returns {Promise<void>} */
async function pausar(ms, sinal) {
  sinal.throwIfAborted();
  if (ms <= 0) return;
  await new Promise((resolver) => {
    const fim = () => {
      clearTimeout(espera);
      sinal.removeEventListener("abort", fim);
      resolver(undefined);
    };
    const espera = setTimeout(fim, ms);
    sinal.addEventListener("abort", fim);
  });
  sinal.throwIfAborted();
}

let proximaConsultaWiki = 0;

const textoDaPagina = { prop: "revisions", rvprop: "content", rvslots: "main" };

/**
 * Lê páginas da Wikipédia em inglês, um pedido por vez.
 * @param {string[]} titulos @param {AbortSignal} sinal @param {boolean} [soFicha] traz só a introdução, onde fica a ficha
 * @returns {Promise<Map<string, PaginaDaWiki>>} pelo título pedido, já com os redirecionamentos seguidos
 */
async function consultarWikipedia(titulos, sinal, soFicha = false) {
  /** @type {Map<string, PaginaDaWiki>} */
  const encontradas = new Map();
  for (const [pedido, pagina] of await consultarPaginas("en", titulos, 50, { ...textoDaPagina, ...(soFicha && { rvsection: "0" }) }, sinal)) {
    const texto = pagina.revisions?.[0]?.slots?.main?.content;
    if (typeof texto === "string") encontradas.set(pedido, { titulo: pagina.title, texto });
  }
  return encontradas;
}

/**
 * @param {"en" | "pt"} idioma da Wikipédia @param {string[]} titulos @param {number} porPedido no máximo 50, o limite da Wikipédia
 * @param {Record<string, string>} parametros o que pedir de cada página @param {AbortSignal} sinal
 * @returns {Promise<Map<string, any>>} páginas pelo título pedido, já com os redirecionamentos seguidos; `emSecao` diz que um deles leva só a um trecho
 */
async function consultarPaginas(idioma, titulos, porPedido, parametros, sinal) {
  /** @type {string[][]} */
  const pedidos = [];
  let tamanho = Infinity;
  for (const titulo of new Set(titulos)) {
    if (/[[\]{}|<>]/.test(titulo)) continue;
    const ocupa = encodeURIComponent(titulo).length + 3;
    // Títulos em japonês ocupam muito espaço no endereço, que tem limite próprio.
    if (tamanho + ocupa > 6000 || pedidos[pedidos.length - 1].length === porPedido) {
      pedidos.push([]);
      tamanho = 0;
    }
    pedidos[pedidos.length - 1].push(titulo);
    tamanho += ocupa;
  }

  /** @type {Map<string, any>} */
  const encontradas = new Map();
  for (const pedido of pedidos) {
    /** @type {Map<string, any>} */
    const paginas = new Map();
    /** @type {Map<string, {to: string, tofragment?: string}>} */
    const destinos = new Map();
    /** @type {Record<string, string> | undefined} */
    let continuacao = {};
    for (let parte = 0; continuacao && parte < 20; parte += 1) {
      const dados = await pedirPaginas(idioma, { ...parametros, titles: pedido.join("|"), ...continuacao }, sinal);
      for (const destino of [...(dados.query.normalized ?? []), ...(dados.query.redirects ?? [])]) destinos.set(destino.from, destino);
      // Cada parte da resposta repete a página só com o que faltava.
      for (const pagina of dados.query.pages ?? []) paginas.set(pagina.title, { ...paginas.get(pagina.title), ...pagina });
      continuacao = dados.continue;
    }
    for (const titulo of pedido) {
      let nome = titulo;
      let emSecao = false;
      for (let salto = 0; salto < 4 && destinos.has(nome); salto += 1) {
        const destino = destinos.get(nome);
        emSecao ||= !!destino?.tofragment;
        nome = destino?.to ?? nome;
      }
      if (paginas.has(nome)) encontradas.set(titulo, { ...paginas.get(nome), emSecao });
    }
  }
  return encontradas;
}

/**
 * @param {"en" | "pt"} idioma @param {Record<string, string>} parametros @param {AbortSignal} sinal
 * @returns {Promise<any>} resposta da API com `query`
 */
async function pedirPaginas(idioma, parametros, sinal) {
  await pausar(proximaConsultaWiki - Date.now(), sinal);
  const url = new URL(`https://${idioma}.wikipedia.org/w/api.php`);
  url.search = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", origin: "*", redirects: "1", ...parametros,
  }).toString();
  try {
    const resposta = await fetch(url, {
      signal: AbortSignal.any([sinal, AbortSignal.timeout(20000)]), credentials: "omit", referrerPolicy: "no-referrer",
    });
    if (!resposta.ok) throw Object.assign(new Error("Wikipédia indisponível."), { resposta });
    const dados = await resposta.json();
    if (!dados?.query) throw new Error("Resposta da Wikipédia inválida.");
    return dados;
  } finally {
    proximaConsultaWiki = Date.now() + 1500;
  }
}

/** Respostas de um lote interrompido, para não repetir a consulta ao retomar. @type {Map<string, ObraNaKitsu | null>} */
const kitsuConsultada = new Map();

/**
 * Consulta as duas fontes para um lote de obras. Obras que a Kitsu recusou ficam fora do resultado.
 * @param {{id: string, titulo: string}[]} obras @param {AbortSignal} sinal @param {() => void} avisar chamado a cada obra
 * @returns {Promise<Map<string, Contagens>>} pelo identificador da obra
 */
async function consultarContagens(obras, sinal, avisar) {
  const consultas = [];
  let recusas = 0;
  for (const { id, titulo } of obras) {
    const termo = tituloParaBuscarCapa(titulo);
    let kitsu = kitsuConsultada.get(termo);
    if (kitsu === undefined) {
      try {
        kitsu = escolherNaKitsu(await buscarObrasKitsu(termo, sinal), termo);
        recusas = 0;
      } catch (falha) {
        recusas += 1;
        if (falhaTemporaria(falha) || recusas === 4) throw falha;
        continue;
      }
      kitsuConsultada.set(termo, kitsu);
    }
    const outros = (kitsu?.titulos ?? []).filter((nome) => nome !== termo && nome.length > 3 && /^[\x20-\x7e\u00c0-\u024f]+$/.test(nome));
    consultas.push({ id, termo, kitsu, outros: [...new Set(outros)].slice(0, 4) });
    avisar();
  }

  const paginas = await consultarWikipedia(consultas.flatMap(({ termo }) => paginasDoTitulo(termo)), sinal, true);
  /** @param {(typeof consultas)[number]} consulta @param {string[]} nomes onde procurar */
  const acharFicha = ({ termo, outros }, nomes) => {
    for (const nome of nomes.flatMap(paginasDoTitulo)) {
      const pagina = paginas.get(nome);
      const ficha = pagina && lerFicha(pagina.texto, [termo, ...outros]);
      if (ficha) return { pagina: pagina.titulo, ficha, ...lerEnderecoDaLista(ficha) };
    }
    return null;
  };
  const semFicha = consultas.filter((consulta) => !acharFicha(consulta, [consulta.termo]));
  const outras = await consultarWikipedia(semFicha.flatMap(({ outros }) => outros.flatMap(paginasDoTitulo)), sinal, true);
  for (const [nome, pagina] of outras) paginas.set(nome, pagina);

  const leituras = consultas.map((consulta) => {
    const achada = acharFicha(consulta, [consulta.termo, ...consulta.outros]);
    return { ...consulta, achada, fonte: achada ? achada.lista || achada.pagina : "" };
  });
  const listas = await consultarWikipedia(leituras.flatMap(({ fonte }) => fonte || []), sinal);
  /** @param {(typeof leituras)[number]} leitura @returns {string[]} nomes das partes, quando a página indicada não tem todos os volumes */
  const partesDaLista = ({ achada, fonte }) => {
    const lista = listas.get(fonte)?.texto;
    if (!lista || !achada?.lista || lerVolumes(lista).length >= (volumesDaFicha(achada.ficha) ?? 0)) return [];
    return lerListasDivididas(lista).slice(-12);
  };
  const divididas = await consultarWikipedia(leituras.flatMap(partesDaLista), sinal);

  const hoje = new Date().toISOString().slice(0, 10);
  /** @type {Map<string, Contagens>} */
  const contagens = new Map();
  for (const leitura of leituras) {
    const { id, termo, kitsu, achada, fonte } = leitura;
    const partes = partesDaLista(leitura).flatMap((nome) => divididas.get(nome)?.texto ?? []);
    const lista = listas.get(fonte)?.texto ?? "";
    contagens.set(id, achada ? contarNaWikipedia(achada.pagina, achada.ficha,
      partes.length ? partes : [recortarLista(lista, achada.secao)], kitsu, hoje) : {
      pagina: null, completa: null, japoneses: null, americanos: null, livros: null, ultimoCapitulo: null,
      kitsuVolumes: kitsu?.volumes ?? null, kitsuCapitulos: kitsu?.capitulos ?? null,
    });
    kitsuConsultada.delete(termo);
  }
  return contagens;
}

/**
 * Busca a ficha de obras já conferidas. Os nomes das páginas vão à Wikipédia em inglês e, se houver a mesma página lá, à em português.
 * @param {ObraConferida[]} obras de precisaDeFicha @param {AbortSignal} sinal
 * @returns {Promise<Map<string, Ficha>>} pelo identificador; toda obra recebe uma, mesmo vazia, para não ser pedida de novo
 */
async function consultarFichas(obras, sinal) {
  // A Wikipédia entrega até 20 introduções por pedido.
  const introducao = { exintro: "1", explaintext: "1", exlimit: "20" };
  const consultas = obras.map(({ id, titulo, conferencia }) => ({ id, titulo, pagina: conferencia?.contagens.pagina ?? "" }));
  const emIngles = await consultarPaginas("en", consultas.map(({ pagina }) => pagina), 20, {
    ...textoDaPagina, ...introducao, prop: "revisions|extracts|langlinks", rvsection: "0", lllang: "pt", lllimit: "max",
  }, sinal);
  /** @param {string} pagina @returns {string} nome da mesma página em português; vazio se for só uma seção de outra */
  const nomeEmPortugues = (pagina) => {
    const nome = emIngles.get(pagina)?.langlinks?.[0]?.title;
    return typeof nome === "string" && nome.length <= 255 && !nome.includes("#") ? nome : "";
  };
  const emPortugues = await consultarPaginas("pt", consultas.flatMap(({ pagina }) => nomeEmPortugues(pagina) || []), 20, {
    prop: "extracts", ...introducao,
  }, sinal);

  return new Map(consultas.map(({ id, titulo, pagina }) => {
    const achada = emIngles.get(pagina);
    const texto = achada?.revisions?.[0]?.slots?.main?.content;
    const semParenteses = pagina.replace(/ \([^()]*\)$/, "");
    const ficha = typeof texto === "string" ? lerFicha(texto, [tituloParaBuscarCapa(titulo), semParenteses]) : undefined;
    const autores = lerNomes(ficha?.author);
    const arte = lerNomes(ficha?.illustrator);
    const traducao = emPortugues.get(nomeEmPortugues(pagina));
    /** @type {Resumo[]} */
    const resumos = [
      { texto: traducao?.emSecao ? "" : limparResumo(traducao?.extract), idioma: "pt", pagina: traducao?.title },
      { texto: limparResumo(achada?.extract), idioma: "en", pagina: achada?.title },
    ];
    return [id, {
      pagina, autores, arte: arte.every((nome) => autores.includes(nome)) ? [] : arte, revistas: lerNomes(ficha?.magazine),
      resumo: resumos.find((resumo) => resumo.texto) ?? null,
    }];
  }));
}

/** @param {any} falha @returns {boolean} falha de rede ou limite de uso: a fonte pode responder mais tarde */
function falhaTemporaria(falha) {
  return !falha?.resposta || [429, 503].includes(falha.resposta.status);
}

/** @param {any} falha @returns {number} ms até a próxima tentativa, entre 1 minuto e 1 dia; respeita Retry-After em segundos ou em data */
function esperaDepoisDaFalha(falha) {
  const pedida = falha?.resposta?.headers.get("Retry-After") ?? "";
  const ms = /^\d+$/.test(pedida) ? Number(pedida) * 1000 : Date.parse(pedida) - Date.now();
  return Math.min(Math.max(60 * 1000, ms || 0), 24 * 60 * 60 * 1000);
}
