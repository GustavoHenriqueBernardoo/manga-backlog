// @ts-check
"use strict";

/** @typedef {{titulo: string, imagem: string, volume?: number, volumeInferido?: boolean, coletanea?: boolean, editora?: string, isbn?: string, idioma?: string, fonte?: string, prioridade: number}} CandidataDeCapa */
/** @typedef {{key?: string, title?: string, cover_i?: number, publisher?: string[], isbn?: string[], language?: string[]}} EdicaoOpenLibrary */

const catalogoCapas = [
  {
    titulos: ["Death Note"],
    arquivo: "capas/death-note-vol-1.jpg",
    edicao: "Death Note, vol. 1 — edição regular da VIZ",
    isbn: "9781421501680",
    openLibrary: { edicao: "OL8490509M", capa: 764904 },
    fonte: "https://www.viz.com/manga-books/manga/death-note-volume-1/product/513",
  },
  {
    titulos: ["Hunter × Hunter", "Hunter x Hunter"],
    arquivo: "capas/hunter-x-hunter-vol-1.jpg",
    edicao: "Hunter × Hunter, vol. 1 — edição regular da VIZ",
    isbn: "9781591167532",
    openLibrary: { edicao: "OL8853031M", capa: 15269125 },
    fonte: "https://www.viz.com/manga-books/manga/hunter-x-hunter-volume-1/product/339/paperback",
  },
  {
    titulos: ["Tokyo Ghoul + :re"],
    revisao: "Capa a revisar: a entrada reúne duas séries.",
    edicao: "Candidata: Tokyo Ghoul, vol. 1 — edição regular da VIZ",
    isbn: "9781421580364",
    fonte: "https://www.viz.com/manga-books/manga/tokyo-ghoul-volume-1-0/product/3689",
  },
];

/** @param {string} titulo @returns {(typeof catalogoCapas)[number] | undefined} */
function localizarCapa(titulo) {
  const chave = titulo.trim().normalize("NFC").toLowerCase();
  return catalogoCapas.find((obra) => obra.titulos.some((alias) => alias.toLowerCase() === chave));
}

/**
 * As capas que vêm com o app são achadas pelo título. Esta é a mesma edição no Open Library, para a obra que muda de nome.
 * @param {string} titulo @returns {CandidataDeCapa | undefined} nada se o título não tem capa no app
 */
function capaPublicadaDoApp(titulo) {
  const obra = localizarCapa(titulo);
  if (!obra?.openLibrary) return;
  return {
    titulo: obra.titulos[0], imagem: `https://covers.openlibrary.org/b/id/${obra.openLibrary.capa}-M.jpg?default=false`, volume: 1,
    editora: "VIZ", isbn: obra.isbn, idioma: "eng", fonte: `https://openlibrary.org/books/${obra.openLibrary.edicao}`, prioridade: 1,
  };
}

/** @param {unknown} valor @returns {string} */
function urlCapaKitsu(valor) {
  return urlRemotaDaCapa(valor, ["media.kitsu.app", "media.kitsu.io", "kitsu-production-media.s3.amazonaws.com"]);
}

/** @param {unknown} valor @returns {string} */
function urlCapaPublicada(valor) {
  const kitsu = urlCapaKitsu(valor);
  if (kitsu) return kitsu;
  const capa = urlRemotaDaCapa(valor, ["covers.openlibrary.org"]);
  return /^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-M\.jpg\?default=false$/.test(capa) ? capa : "";
}

/** @param {unknown} valor @param {string[]} hosts @returns {string} */
function urlRemotaDaCapa(valor, hosts) {
  if (typeof valor !== "string" || valor.length > 2048) return "";
  try {
    const url = new URL(valor);
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && hosts.includes(url.hostname) ? url.href : "";
  } catch {
    return "";
  }
}

/** @param {string} titulo @returns {string} */
function chaveParaEditarCapa(titulo) {
  return titulo.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replaceAll("×", "x").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const marcaVolumeCapa = /(?:^|[\s,:(])(?:vol(?:ume)?\.?|tomo|tome|tank[oō]bon|#|第)\s*(\d{1,3})(?=巻|[^\p{L}\p{N}]|$)/iu;
const continuacaoDeVolumes = /^\s*(?:巻\s*)?[-–—−~〜,+&/\uFF5E]\s*(?:(?:vol(?:ume)?\.?|tomo|tome|#|第)\s*)?\d+|^\s*(?:巻\s*)?(?:a|at[eé]|and|e|to|through)\s+\d+/iu;
const descricaoDeColetanea = /\b(?:box\s*set|colet[aâ]nea|omnibus|[23]\s*(?:-\s*)?(?:in|em)\s*(?:-\s*)?1)\b/iu;

/** @param {string} titulo @returns {string} */
function tituloParaBuscarCapa(titulo) {
  const semEtiqueta = titulo.replace(/\s*🆕\s*$/u, "").trim();
  const chave = chaveParaEditarCapa(semEtiqueta);
  if (chave === "sakura cardcaptor") return "Cardcaptor Sakura";
  if (chave === "my hero academia boku no hero academia") return "My Hero Academia";
  return semEtiqueta;
}

/**
 * Usada no preenchimento automático: volume deduzido só pelo número final exige confirmação da pessoa.
 * @param {CandidataDeCapa[]} edicoes @returns {CandidataDeCapa | undefined}
 */
function primeiroVolumeSemAmbiguidade(edicoes) {
  const primeiros = edicoes.filter((capa) => capa.volume === 1 && !capa.volumeInferido && !capa.coletanea
    && capa.isbn && capa.editora && capa.fonte);
  const emPortugues = primeiros.filter((capa) => capa.idioma === "por");
  const melhores = emPortugues.length ? emPortugues : primeiros;
  const isbns = new Set(melhores.map((capa) => capa.isbn));
  return isbns.size === 1 ? melhores[0] : undefined;
}

/** @param {string} url @param {AbortSignal} sinal @returns {Promise<boolean>} */
async function verificarImagemDeCapa(url, sinal) {
  if (sinal.aborted) return false;
  const limite = AbortSignal.any([sinal, AbortSignal.timeout(8000)]);
  const imagem = new Image();
  imagem.referrerPolicy = "no-referrer";
  imagem.src = url;
  const cancelar = () => imagem.removeAttribute("src");
  limite.addEventListener("abort", cancelar, { once: true });
  try {
    await imagem.decode();
    return !limite.aborted && imagem.naturalWidth > 1 && imagem.naturalHeight > 1;
  } catch {
    return false;
  } finally {
    limite.removeEventListener("abort", cancelar);
  }
}

/** @type {Map<string, CandidataDeCapa[]>} */
const edicoesDeCapaConsultadas = new Map();
let proximaConsultaDeCapa = 0;

/** @param {string} termo @param {AbortSignal} sinal @returns {Promise<CandidataDeCapa[]>} */
async function buscarEdicoesDeCapa(termo, sinal) {
  const chave = chaveParaEditarCapa(termo);
  const anterior = edicoesDeCapaConsultadas.get(chave);
  if (anterior) return anterior;

  const alvo = termo.replace(marcaVolumeCapa, "");
  // Algumas editoras registram "Título 1", sem "vol.". Essa forma só é consultada se a primeira não trouxer o volume 1.
  const consultas = /\b(?:vol(?:ume)?\.?|tomo|tome)\s*\d/i.test(termo) ? [termo] : [`${termo} vol 1`, `${termo} 1`];
  /** @type {Map<string, CandidataDeCapa>} */
  const encontradas = new Map();
  let completa = true;
  let volumeUmExplicito = false;
  for (const [indice, consulta] of consultas.entries()) {
    try {
      for (const candidata of await consultarOpenLibrary(consulta, alvo, sinal)) {
        if (candidata.fonte && (indice === 0 || candidata.volume === 1)) encontradas.set(candidata.fonte, candidata);
      }
    } catch (falha) {
      if (sinal.aborted || !encontradas.size) throw falha;
      completa = false;
    }
    volumeUmExplicito = [...encontradas.values()].some((capa) => capa.volume === 1 && !capa.volumeInferido);
    if (volumeUmExplicito) break;
  }

  // Com um "Vol. 1" explícito, "Título 1" só acrescentaria o risco de trazer outra obra de mesmo nome.
  const candidatas = [...encontradas.values()].filter((capa) => !volumeUmExplicito || !capa.volumeInferido)
    .sort((a, b) => a.prioridade - b.prioridade).slice(0, 6);
  if (completa) {
    if (edicoesDeCapaConsultadas.size >= 60) edicoesDeCapaConsultadas.clear();
    edicoesDeCapaConsultadas.set(chave, candidatas);
  }
  return candidatas;
}

/** @param {string} consulta @param {string} alvo @param {AbortSignal} sinal @returns {Promise<CandidataDeCapa[]>} */
async function consultarOpenLibrary(consulta, alvo, sinal) {
  const agora = Date.now();
  const espera = Math.max(0, proximaConsultaDeCapa - agora);
  proximaConsultaDeCapa = agora + espera + 1100;
  if (espera) await new Promise((resolver) => setTimeout(resolver, espera));
  sinal.throwIfAborted();

  const url = new URL("https://openlibrary.org/search.json");
  url.search = new URLSearchParams({
    q: consulta, limit: "15",
    fields: "key,title,editions,editions.key,editions.title,editions.cover_i,editions.publisher,editions.isbn,editions.language",
  }).toString();
  const resposta = await fetch(url, {
    signal: AbortSignal.any([sinal, AbortSignal.timeout(7000)]), credentials: "omit", referrerPolicy: "no-referrer",
  });
  if (!resposta.ok) throw new Error("Open Library indisponível.");
  const dados = await resposta.json();
  if (!Array.isArray(dados?.docs)) throw new Error("Resposta do Open Library inválida.");

  /** @type {CandidataDeCapa[]} */
  const candidatas = [];
  for (const obra of dados.docs) {
    if (!Array.isArray(obra?.editions?.docs)) continue;
    for (const edicao of obra.editions.docs) {
      const candidata = candidataDaEdicao(alvo, edicao);
      if (candidata) candidatas.push(candidata);
    }
  }
  return candidatas;
}

/** @param {string} alvo @param {EdicaoOpenLibrary} edicao @returns {CandidataDeCapa | undefined} */
function candidataDaEdicao(alvo, edicao) {
  if (typeof edicao?.title !== "string" || typeof edicao.key !== "string" || !/^\/books\/OL\d+M$/.test(edicao.key)
    || typeof edicao.cover_i !== "number" || !Number.isSafeInteger(edicao.cover_i) || edicao.cover_i < 1) return;
  const marca = marcaVolumeCapa.exec(edicao.title);
  const titulo = marca ? edicao.title.slice(0, marca.index) : edicao.title;
  const chaveTitulo = chaveParaEditarCapa(titulo);
  const chaveAlvo = chaveParaEditarCapa(alvo);
  // Sem "vol.", só o número 1 é lido como volume: outro número pode ser do nome de outra obra, como "Area 88".
  const volumeInferido = !marca && chaveTitulo.startsWith(`${chaveAlvo} `)
    && /^0{0,2}1$/.test(chaveTitulo.slice(chaveAlvo.length + 1));
  if (chaveTitulo !== chaveAlvo && !volumeInferido) return;

  const coletanea = descricaoDeColetanea.test(edicao.title)
    || Boolean(marca && continuacaoDeVolumes.test(edicao.title.slice(marca.index + marca[0].length)));
  const volume = coletanea ? undefined : marca ? Number(marca[1]) : volumeInferido ? 1 : undefined;
  const idioma = Array.isArray(edicao.language) ? edicao.language[0] : undefined;
  return {
    titulo: edicao.title,
    imagem: `https://covers.openlibrary.org/b/id/${edicao.cover_i}-M.jpg?default=false`,
    volume,
    volumeInferido,
    coletanea,
    editora: Array.isArray(edicao.publisher) ? edicao.publisher[0] : undefined,
    isbn: Array.isArray(edicao.isbn) ? edicao.isbn.find((codigo) => /^\d{13}$/.test(codigo)) : undefined,
    idioma,
    fonte: `https://openlibrary.org${edicao.key}`,
    prioridade: (volume === 1 ? 0 : volume ? 2 : 4) + Number(idioma !== "por"),
  };
}

/** @param {CandidataDeCapa} capa @returns {string} */
function rotuloDaEdicao(capa) {
  const volume = capa.coletanea ? "Coletânea" : capa.volume ? `Vol. ${capa.volume}` : "Volume não confirmado";
  const idiomas = { por: "Português", eng: "Inglês", jpn: "Japonês", spa: "Espanhol", fre: "Francês" };
  /** @type {Record<string, string>} */
  const nomes = idiomas;
  return [volume, capa.editora, capa.idioma && (nomes[capa.idioma] ?? capa.idioma), capa.isbn && `ISBN ${capa.isbn}`].filter(Boolean).join(" · ");
}

/** @param {string | undefined} url @param {string} [rotulo] @returns {HTMLSpanElement} */
function criarMiniatura(url, rotulo = "") {
  const miniatura = document.createElement("span");
  miniatura.className = "miniatura";
  if (!rotulo) miniatura.setAttribute("aria-hidden", "true");
  const padrao = document.createElement("span");
  padrao.className = "miniatura-padrao";
  padrao.textContent = "Sem capa";
  if (!url) miniatura.append(padrao);
  else {
    const imagem = document.createElement("img");
    imagem.alt = rotulo;
    imagem.loading = "lazy";
    imagem.referrerPolicy = "no-referrer";
    imagem.addEventListener("error", () => miniatura.replaceChildren(padrao), { once: true });
    imagem.src = url;
    miniatura.append(imagem);
  }
  return miniatura;
}
