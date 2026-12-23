"use strict";

const arquivo = document.querySelector("#arquivo");
const mensagem = document.querySelector("#mensagem");
const erro = document.querySelector("#erro");
const previa = document.querySelector("#previa");
const resumo = document.querySelector("#resumo");
const titulos = document.querySelector("#titulos");
const buscaTitulo = document.querySelector("#busca-titulo");
const filtroLeitura = document.querySelector("#filtro-leitura");
const abasLeitura = document.querySelector("#abas-leitura");
const abrirFiltros = document.querySelector("#abrir-filtros");
const filtroPublicacao = document.querySelector("#filtro-publicacao");
const filtroTempo = document.querySelector("#filtro-tempo");
const botaoLimparFiltros = document.querySelector("#limpar-filtros");
const resultadoCatalogo = document.querySelector("#resultado-catalogo");
const ordenarPor = document.querySelector("#ordenar-por");
const mensagemLeitura = document.querySelector("#mensagem-leitura");
const tituloCatalogo = document.querySelector("#titulo-previa");
const painelImportacao = document.querySelector("#painel-importacao");
const continuarLendo = document.querySelector("#continuar-lendo");
const leiturasAtuais = document.querySelector("#leituras-atuais");
const lerAgora = document.querySelector("#ler-agora");
const verOutras = document.querySelector("#ver-outras");
const sugestoes = document.querySelector("#sugestoes");
const detalhesDesktop = document.querySelector("#detalhes-desktop");
const detalhesCelular = document.querySelector("#detalhes-celular");
const detalhesObra = document.querySelector("#detalhes-obra");
const telaCompacta = matchMedia("(max-width: 55rem)");
const fundoCapas = document.querySelector("#fundo-capas");
const modoLista = document.querySelector("#modo-lista");
const modoCapas = document.querySelector("#modo-capas");
const avisoEndereco = document.querySelector("#aviso-endereco");
const acoesPrevia = document.querySelector("#acoes-previa");
const avisoSubstituicao = document.querySelector("#aviso-substituicao");
const salvar = document.querySelector("#salvar-colecao");
const voltar = document.querySelector("#voltar-colecao");
const botaoAdicionarManga = document.querySelector("#adicionar-manga");
const botaoDescobrir = document.querySelector("#abrir-descobrir");
const abrirManutencao = document.querySelector("#abrir-manutencao");
const menuManutencao = document.querySelector("#menu-manutencao");
const dialogoAdicionar = document.querySelector("#dialog-adicionar");
const formularioAdicionar = document.querySelector("#form-adicionar");
const erroAdicionar = document.querySelector("#erro-adicionar");
const dialogoRemover = document.querySelector("#dialog-remover");
const formularioRemover = document.querySelector("#form-remover");
const avisoRemover = document.querySelector("#aviso-remover");
const erroRemover = document.querySelector("#erro-remover");
const situacoesLeitura = ["Já li", "Prioridade", "Próximos", "Sem classificação", "Lendo"];
// Só o texto da tela: a coleção e os backups guardam os nomes de situacoesLeitura.
const rotulosDeLeitura = { "Já li": "Lido", Prioridade: "Quero ler: prioridade", "Próximos": "Quero ler: próximos" };
const gruposDeLeitura = { "quero-ler": ["Prioridade", "Próximos"] };
const publicacoes = {
  complete: { rotulo: "Concluída", valor: "Complete", aliases: ["complete", "finished", "concluida"] },
  ongoing: { rotulo: "Em andamento", valor: "Ongoing", aliases: ["ongoing", "publishing", "em andamento"] },
  hiatus: { rotulo: "Em hiato", valor: "Hiatus", aliases: ["hiatus", "on hiatus", "em hiato"] },
};
const obrasPorLista = 20;
/** "Novidades" traz o que começou a sair do ano passado para cá. */
const anoPassado = new Date().getFullYear() - 1;
/** Quantas obras da coleção "Para você" usa como base, no máximo. */
const maximoDeBases = 5;
/** Listas de "Descobrir": o que pedir a cada fonte e o que o número dela quer dizer. A Kitsu é a reserva da MangaBaka. */
const listasDeDescobrir = {
  populares: {
    mangaBaka: { sort_by: "popularity_asc" },
    kitsu: { sort: "popularityRank" },
    medida: "Posição de popularidade entre os mangás, segundo a MangaBaka.",
    reserva: "A MangaBaka não respondeu. Esta é a lista da Kitsu, pela quantidade de pessoas que têm a obra na lista de lá.",
  },
  avaliados: {
    mangaBaka: { sort_by: "score_desc" },
    // Sem o mínimo de leitores, a lista da Kitsu começaria por obras com poucas notas.
    kitsu: { sort: "ratingRank", "filter[user_count]": "5000.." },
    medida: "Média de vários sites, de 0 a 100, calculada pela MangaBaka.",
    reserva: "A MangaBaka não respondeu. Esta é a lista da Kitsu: média de lá, de 0 a 100, só de obras com 5 mil leitores ou mais.",
  },
  novidades: {
    mangaBaka: { sort_by: "popularity_asc", published_start_date_lower: `${anoPassado}-01-01` },
    kitsu: { sort: "popularityRank", "filter[year]": `${anoPassado}..` },
    medida: `Mangás que começaram a sair de ${anoPassado} para cá, dos mais populares aos menos, segundo a MangaBaka. Muitos ainda não saíram no Brasil.`,
    reserva: `A MangaBaka não respondeu. Esta é a lista da Kitsu: mangás que começaram a sair de ${anoPassado} para cá, pela quantidade de pessoas que têm a obra na lista de lá.`,
  },
};
const formatoBackup = "manga-backlog:backup";
// O que um passo da leitura altera, e que "Desfazer" devolve.
const camposDaLeitura = ["progresso", "situacaoPessoal", "inicioPessoal", "conclusaoPessoal"];
// O que a janela Editar altera além da leitura. A conferência, que ela também refaz, é tratada à parte.
const camposDaObra = ["nota", "anotacoes", "titulo", "generos", "publicacao", "volumes", "capitulos", "tempo", "totaisParaCalculo", "capa", "edicaoCapa"];
// Campos da janela Editar, na ordem da tela.
const rotulosDaEdicao = {
  valor: "Último lido", unidade: "Contar por", situacao: "Minha leitura", inicio: "Data de início", conclusao: "Data de conclusão",
  nota: "Minha nota", anotacoes: "Minhas anotações", titulo: "Título", generos: "Gênero", publicacao: "Publicação", volumes: "Volumes", capitulos: "Capítulos", tempo: "Tempo estimado",
  totalVolumes: "Total de volumes", totalCapitulos: "Total de capítulos",
};
const unidadesProgresso = ["capitulo", "volume"];
const sugestoesPorVez = 4;
/** Um resumo maior que isto aparece encurtado, com "Ler mais". */
const resumoLongo = 320;
const idiomasDaTraducao = { sourceLanguage: "en", targetLanguage: "pt" };
const ordemAlfabetica = new Intl.Collator("pt-BR", { numeric: true, ignorePunctuation: true });
const enderecoLocal = "http://127.0.0.1:43295";
const pastaPublicada = "/manga-backlog/";
const estaNoGitHubPages = location.protocol === "https:" && location.hostname.endsWith(".github.io")
  && [pastaPublicada, `${pastaPublicada}index.html`].includes(location.pathname);
const podeSalvar = location.origin === enderecoLocal || estaNoGitHubPages;
const chaveColecao = estaNoGitHubPages ? `manga-backlog:colecao:${pastaPublicada}` : "manga-backlog:colecao";
const chaveConferencia = estaNoGitHubPages ? `manga-backlog:conferencia:${pastaPublicada}` : "manga-backlog:conferencia";
const chaveOrdem = estaNoGitHubPages ? `manga-backlog:ordem:${pastaPublicada}` : "manga-backlog:ordem";
let importacaoAtual = 0;
let colecaoSalva = null;
let colecaoEmPrevia = null;
let substituicaoConfirmavel;
let importando = false;
let idParaRemover = null;
let avisoDeCadastro = false;
let catalogo = [];
let catalogoEditavel = false;
let obraAberta = null;
let origemDetalhes = null;
let abertosPelaLeitura = false;
let abertosEmJanela = false;
let abertosEm = 0;
/** Altura da capa na tela antes e depois de abrir os detalhes ao lado; só diferem quando a página acabou e não deu para rolar. */
let alturasAoAbrir = [0, 0];
let ultimoToque = 0;
let cadastroAbertoEm = 0;
/** Posição, em filaDeLeitura, da primeira obra à vista em "O que ler agora". */
let primeiraSugestao = 0;
/** Obra com o resumo aberto por inteiro; ele continua assim quando os detalhes são refeitos, como depois de um "+1". */
let resumoAberto = null;
/** Se este navegador traduz sozinho do inglês para o português, sem enviar o texto a um serviço. */
let tradutorDisponivel = false;
/** Andamento ou falha da tradução do resumo, por obra. @type {Map<string, {texto: string, ocupado: boolean}>} */
const traducoes = new Map();
const capasIndisponiveis = new Map();
const cadastroAssistido = configurarCadastroAssistido();
configurarBackup();
const seletorDeCapa = configurarSeletorDeCapa();
const conferidor = configurarConferencia();
const janelaEditar = configurarEdicao();
configurarDescobrir();
consultarTradutor().then((disponivel) => { tradutorDisponivel = disponivel; });

modoLista.addEventListener("click", () => alterarVisualizacao(false));
modoCapas.addEventListener("click", () => alterarVisualizacao(true));
telaCompacta.addEventListener("change", posicionarDetalhes);
detalhesCelular.addEventListener("cancel", (evento) => {
  evento.preventDefault();
  fecharDetalhes();
});

for (const situacao of situacoesLeitura) {
  filtroLeitura.add(new Option(rotuloDaSituacao(situacao), situacao));
  const padrao = situacao === "Próximos";
  formularioAdicionar.elements.situacao.add(new Option(rotuloDaSituacao(situacao), situacao, padrao, padrao));
}
buscaTitulo.addEventListener("input", atualizarCatalogo);
filtroLeitura.addEventListener("change", atualizarCatalogo);
for (const aba of abasLeitura.children) {
  aba.addEventListener("click", () => {
    filtroLeitura.value = aba.dataset.leitura;
    atualizarCatalogo();
  });
}
abrirFiltros.addEventListener("click", () => {
  abrirFiltros.setAttribute("aria-expanded", String(abrirFiltros.getAttribute("aria-expanded") !== "true"));
});
filtroPublicacao.addEventListener("change", atualizarCatalogo);
filtroTempo.addEventListener("input", atualizarCatalogo);
botaoLimparFiltros.addEventListener("click", limparFiltros);
ordenarPor.addEventListener("change", () => {
  ordenarCatalogo();
  guardarOrdem();
});
verOutras.addEventListener("click", mostrarOutrasSugestoes);
salvar.addEventListener("click", salvarPrevia);
botaoAdicionarManga.addEventListener("click", () => abrirCadastro());
dialogoAdicionar.addEventListener("click", ignorarCliqueAoAbrir, true);
formularioAdicionar.addEventListener("submit", adicionarManga);
formularioRemover.addEventListener("submit", removerManga);
document.querySelector("#cancelar-adicao").addEventListener("click", () => dialogoAdicionar.close());
document.querySelector("#cancelar-remocao").addEventListener("click", () => dialogoRemover.close());
voltar.addEventListener("click", () => {
  limparPrevia();
  erro.hidden = true;
  mostrarColecaoSalva();
});
// O menu fecha antes da ação, com o foco no botão dele: é para lá que cada janela volta ao fechar.
// "Preencher capas" não o fecha, porque o andamento aparece ali mesmo.
menuManutencao.addEventListener("click", (evento) => {
  if (!evento.target.closest("button:not(#preencher-capas)")) return;
  menuManutencao.hidePopover();
  // No Safari, o clique não dá foco ao botão, e fechar o menu não teria para onde devolvê-lo.
  abrirManutencao.focus({ preventScroll: true });
}, true);
document.querySelector("#importar-planilha").addEventListener("click", () => arquivo.click());
abrirManutencao.hidden = document.querySelector("#dica-backup").hidden = !podeSalvar;
avisoEndereco.hidden = podeSalvar;
if (podeSalvar) {
  recuperarOrdem();
  carregarColecaoSalva();
}
atualizarBotaoAdicionar();

arquivo.addEventListener("change", async () => {
  const selecionado = arquivo.files[0];
  arquivo.value = "";
  if (!selecionado) return;

  const importacao = ++importacaoAtual;
  importando = true;
  limparPrevia();
  if (colecaoSalva) mostrarColecaoSalva();
  else previa.hidden = true;
  erro.hidden = true;
  mensagem.textContent = "Lendo a aba V2…";

  try {
    if (!selecionado.name.toLowerCase().endsWith(".xlsx")) {
      throw new Error("Selecione um arquivo do Excel com extensão .xlsx.");
    }
    if (selecionado.size > 10 * 1024 * 1024) {
      throw new Error("Selecione uma planilha com até 10 MB.");
    }
    const bytes = new Uint8Array(await selecionado.arrayBuffer());
    if (importacao !== importacaoAtual) return;
    const mangas = importarV2(bytes);
    colecaoEmPrevia = { versao: 1, arquivo: selecionado.name, mangas };
    mostrarCatalogo(mangas, "Prévia: títulos na aba V2");
    salvar.hidden = !mangas.length || !podeSalvar;
    voltar.hidden = !colecaoSalva;
    acoesPrevia.hidden = salvar.hidden && voltar.hidden;
    mensagem.textContent = mangas.length
      ? `Prévia não salva: ${selecionado.name} · aba V2`
      : "A aba V2 não contém títulos abaixo do cabeçalho.";
  } catch (falha) {
    if (importacao !== importacaoAtual) return;
    if (colecaoSalva) mostrarColecaoSalva();
    else mensagem.textContent = "";
    erro.textContent = falha instanceof Error
      ? `Não foi possível gerar a prévia. ${mensagemDaFalha(falha)}`
      : "Não foi possível ler a planilha. Confira se é um arquivo .xlsx válido.";
    erro.hidden = false;
  } finally {
    if (importacao === importacaoAtual) {
      importando = false;
      atualizarBotaoAdicionar();
      seletorDeCapa.atualizarPendencias();
      conferidor.atualizar();
    }
  }
});

function carregarColecaoSalva() {
  try {
    colecaoSalva = lerColecaoSalva();
    if (!colecaoSalva) return;
    if (colecaoSalva.versao === 1) {
      try {
        colecaoSalva = gravarColecao(adicionarIdentificadores(colecaoSalva));
      } catch {
        erro.textContent = "A coleção foi aberta, mas não foi possível prepará-la para salvar progresso neste navegador.";
        erro.hidden = false;
      }
    }
    mostrarColecaoSalva();
  } catch (falha) {
    erro.textContent = `Não foi possível abrir a coleção salva. ${mensagemDeValidacaoDaColecao(falha)} Os dados salvos não foram alterados.`;
    erro.hidden = false;
  }
}

function lerColecaoSalva() {
  const dados = localStorage.getItem(chaveColecao);
  if (dados === null) return null;
  return validarColecao(JSON.parse(dados));
}

function validarColecao(colecao) {
  if (![1, 2].includes(colecao?.versao) || typeof colecao.arquivo !== "string"
    || !Array.isArray(colecao.mangas)) {
    throw new Error("Formato de coleção inválido.");
  }
  const ids = new Set();
  const camposTexto = ["generos", "publicacao", "volumes", "capitulos", "tempo", "inicio", "conclusao", "inicioPessoal", "conclusaoPessoal", "anotacoes"];
  for (const [indice, manga] of colecao.mangas.entries()) {
    const titulo = typeof manga?.titulo === "string" ? manga.titulo.trim().slice(0, 160) : "";
    const falha = (motivo) => new Error(titulo ? `Obra ${indice + 1} («${titulo}»): ${motivo}` : `Obra ${indice + 1}: ${motivo}`);
    if (!titulo || !situacoesLeitura.includes(manga.situacao)) throw falha("título ou situação de leitura inválidos.");
    if (colecao.versao === 2) {
      if (typeof manga.id !== "string" || !manga.id || ids.has(manga.id)) {
        throw falha("identificador ausente ou duplicado.");
      }
      ids.add(manga.id);
    }
    if (camposTexto.some((campo) => manga[campo] != null && typeof manga[campo] !== "string")
      || (Object.hasOwn(manga, "situacaoPessoal") && !situacoesLeitura.includes(manga.situacaoPessoal))
      || (Object.hasOwn(manga, "progresso") && !progressoValido(manga.progresso?.unidade, manga.progresso?.valor))) {
      throw falha("dados de leitura inválidos.");
    }
    if (manga.nota != null && !notaValida(manga.nota)) throw falha("nota inválida.");
    if (Object.hasOwn(manga, "totaisParaCalculo")) {
      const totais = manga.totaisParaCalculo;
      if (!totais || typeof totais !== "object" || Array.isArray(totais)
        || !Object.entries(totais).every(([unidade, ajuste]) => unidadesProgresso.includes(unidade)
          && Number.isSafeInteger(ajuste?.total) && ajuste.total > 0 && typeof ajuste.tempoMesmoEscopo === "boolean")) {
        throw falha("totais de leitura inválidos.");
      }
    }
    if (Object.hasOwn(manga, "fonteCadastro")) {
      const fonte = manga.fonteCadastro;
      if (!fonte || typeof fonte !== "object" || Array.isArray(fonte)
        || ["provedor", "consultadaEm", "atualizadaEm", "cacheEm"].some((campo) =>
          fonte[campo] != null && typeof fonte[campo] !== "string")) {
        throw falha("fonte de cadastro inválida.");
      }
    }
    if (Object.hasOwn(manga, "conferencia") && !conferenciaValida(manga.conferencia)) {
      throw falha("conferência de volumes e capítulos inválida.");
    }
    if (Object.hasOwn(manga, "ficha") && !fichaValida(manga.ficha)) throw falha("autor, revista ou resumo inválidos.");
    if (Object.hasOwn(manga, "numerosDigitados") && !(Array.isArray(manga.numerosDigitados)
      && manga.numerosDigitados.every((unidade) => unidadesProgresso.includes(unidade)))) {
      throw falha("números digitados inválidos.");
    }
    if (Object.hasOwn(manga, "capa") && !urlCapaPublicada(manga.capa)) {
      throw falha("endereço de capa inválido.");
    }
    if (Object.hasOwn(manga, "edicaoCapa") && (!manga.edicaoCapa || typeof manga.edicaoCapa.rotulo !== "string"
      || manga.edicaoCapa.rotulo.length > 400 || typeof manga.edicaoCapa.fonte !== "string"
      || !/^https:\/\/openlibrary\.org\/books\/OL\d+M$/.test(manga.edicaoCapa.fonte))) {
      throw falha("edição da capa inválida.");
    }
  }
  return colecao;
}

function lerBackup(conteudo) {
  const backup = JSON.parse(conteudo);
  if (backup?.formato !== formatoBackup || backup.versao !== 1) {
    throw new Error("Formato de backup não reconhecido.");
  }
  return validarColecao(backup.colecao);
}

/** @param {unknown} falha */
function mensagemDeValidacaoDaColecao(falha) {
  if (falha instanceof SyntaxError) return "O conteúdo não é um JSON válido.";
  // Um servidor aberto antes de uma atualização não entrega os arquivos que ela acrescentou.
  if (falha instanceof ReferenceError) {
    return "Uma parte do app não carregou. Feche a janela do Manga Backlog, abra o app de novo e recarregue a página.";
  }
  return falha instanceof Error ? falha.message : "Não foi possível validar os dados.";
}

function configurarBackup() {
  const abrir = document.querySelector("#abrir-backup");
  const dialogo = document.querySelector("#dialog-backup");
  const formulario = document.querySelector("#form-backup");
  const exportar = document.querySelector("#exportar-backup");
  const seletor = document.querySelector("#arquivo-backup");
  const confirmar = document.querySelector("#confirmar-backup");
  const estado = document.querySelector("#estado-backup");
  const falha = document.querySelector("#erro-backup");
  let selecao = 0;
  let restauracao = null;

  function limparSelecao() {
    selecao += 1;
    restauracao = null;
    confirmar.disabled = true;
    estado.textContent = "";
    falha.textContent = "";
    seletor.value = "";
  }

  abrir.addEventListener("click", () => {
    limparSelecao();
    try {
      exportar.disabled = !lerColecaoSalva();
      if (exportar.disabled) estado.textContent = "Não há uma coleção salva para baixar.";
    } catch (problema) {
      exportar.disabled = true;
      falha.textContent = `Não foi possível preparar um backup válido. ${mensagemDeValidacaoDaColecao(problema)}`;
    }
    dialogo.showModal();
  });
  document.querySelector("#fechar-backup").addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("close", limparSelecao);

  exportar.addEventListener("click", () => {
    falha.textContent = "";
    try {
      const colecao = lerColecaoSalva();
      if (!colecao) throw new Error("Nenhuma coleção salva.");
      const backup = JSON.stringify({ formato: formatoBackup, versao: 1, colecao }, null, 2);
      const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `manga-backlog-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (problema) {
      falha.textContent = `Não foi possível baixar o backup. ${mensagemDeValidacaoDaColecao(problema)}`;
    }
  });

  seletor.addEventListener("change", async () => {
    const selecionado = seletor.files[0];
    limparSelecao();
    if (!selecionado) return;
    const leitura = selecao;
    estado.textContent = "Conferindo o backup…";
    try {
      const colecao = lerBackup(await selecionado.text());
      if (leitura !== selecao || !dialogo.open) return;
      const anterior = localStorage.getItem(chaveColecao);
      restauracao = { colecao, anterior };
      const quantidade = colecao.mangas.length;
      estado.textContent = `${selecionado.name} · ${quantidade} ${quantidade === 1 ? "mangá" : "mangás"}. `
        + (anterior === null ? "Confirme para salvar esta coleção neste navegador."
          : "Ao confirmar, a coleção salva será substituída, incluindo situações de leitura, progresso, notas e anotações. Baixe um backup antes se quiser mantê-la.");
      confirmar.textContent = anterior === null ? "Restaurar backup" : "Confirmar substituição";
      confirmar.disabled = false;
    } catch (problema) {
      if (leitura !== selecao || !dialogo.open) return;
      estado.textContent = "";
      falha.textContent = `Não foi possível abrir este backup. ${mensagemDeValidacaoDaColecao(problema)} A coleção salva não foi alterada.`;
    }
  });

  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (!podeSalvar || !restauracao || !dialogo.open) return;
    const { colecao, anterior } = restauracao;
    try {
      if (anterior !== localStorage.getItem(chaveColecao)) {
        limparSelecao();
        falha.textContent = "A coleção salva mudou em outra aba. Selecione o backup novamente para confirmar a substituição.";
        return;
      }
      colecaoSalva = gravarColecao(colecao.versao === 1 ? adicionarIdentificadores(colecao) : colecao);
    } catch {
      falha.textContent = "Não foi possível gravar o backup neste navegador. A coleção anterior não foi alterada.";
      return;
    }

    importacaoAtual += 1;
    importando = false;
    dialogo.close();
    limparPrevia();
    erro.hidden = true;
    mostrarColecaoSalva();
    mensagemLeitura.textContent = "Backup restaurado neste navegador.";
  });
}

function adicionarIdentificadores(colecao) {
  return {
    ...colecao,
    versao: 2,
    mangas: colecao.mangas.map((manga) => ({ ...manga, id: crypto.randomUUID() })),
  };
}

function gravarColecao(colecao) {
  localStorage.setItem(chaveColecao, JSON.stringify(validarColecao(colecao)));
  return colecao;
}

function salvarPrevia() {
  if (!podeSalvar || !colecaoEmPrevia?.mangas.length) return;
  erro.hidden = true;

  try {
    const existente = localStorage.getItem(chaveColecao);
    if (existente !== null && existente !== substituicaoConfirmavel) {
      substituicaoConfirmavel = existente;
      avisoSubstituicao.hidden = false;
      salvar.textContent = "Confirmar substituição";
      return;
    }
    colecaoSalva = gravarColecao(adicionarIdentificadores(colecaoEmPrevia));
  } catch {
    erro.textContent = "Não foi possível salvar a prévia neste navegador. A coleção anterior, se houver, não foi substituída.";
    erro.hidden = false;
    return;
  }

  limparPrevia();
  mostrarColecaoSalva();
}

function limparPrevia() {
  colecaoEmPrevia = null;
  substituicaoConfirmavel = undefined;
  acoesPrevia.hidden = true;
  avisoSubstituicao.hidden = true;
  salvar.textContent = "Salvar coleção";
  atualizarBotaoAdicionar();
}

function mostrarColecaoSalva(preservarFiltros = false) {
  // Com uma coleção salva, a importação fica no menu Manutenção.
  painelImportacao.open = false;
  painelImportacao.hidden = true;
  mostrarCatalogo(colecaoSalva.mangas, "Coleção salva", colecaoSalva.versao === 2, preservarFiltros);
  mensagem.textContent = colecaoSalva.arquivo
    ? `Coleção salva neste navegador · ${colecaoSalva.arquivo}`
    : "Coleção salva neste navegador.";
}

function podeGerenciarColecao() {
  return podeSalvar && !importando && !colecaoEmPrevia;
}

function atualizarBotaoAdicionar() {
  botaoAdicionarManga.hidden = botaoDescobrir.hidden = !podeGerenciarColecao();
}

/** Põe no botão do menu a soma das pendências mostradas dentro dele. */
function atualizarManutencao() {
  const pendencias = [...menuManutencao.querySelectorAll("[data-pendencias]:not([hidden])")]
    .reduce((soma, item) => soma + Number(item.dataset.pendencias), 0);
  abrirManutencao.textContent = "Manutenção" + (pendencias ? ` (${pendencias})` : "");
  abrirManutencao.ariaDescription = pendencias ? `${pendencias} ${pendencias === 1 ? "pendência" : "pendências"}` : null;
}

/** @param {Record<string, any>} [obra] escolhida em "Descobrir"; sem ela, a janela abre em branco */
function abrirCadastro(obra) {
  if (!podeGerenciarColecao()) return;
  formularioAdicionar.reset();
  cadastroAssistido.reiniciar();
  erroAdicionar.textContent = "";
  dialogoAdicionar.showModal();
  cadastroAbertoEm = performance.now();
  if (obra) cadastroAssistido.escolher(obra);
}

/**
 * "Salvar mangá" e "Cancelar" podem surgir bem embaixo de "Quero ler", e o segundo clique de um duplo não é para eles.
 * Os outros cliques ficam anotados: ao fechar o cadastro, o segundo de um duplo cairia no "Quero ler" que estava atrás.
 * @param {Event} evento clique em qualquer ponto do cadastro
 */
function ignorarCliqueAoAbrir(evento) {
  if (evento.timeStamp - cadastroAbertoEm >= 500) {
    ultimoToque = evento.timeStamp;
    return;
  }
  evento.preventDefault();
  evento.stopPropagation();
}

function adicionarManga(evento) {
  evento.preventDefault();
  if (!podeGerenciarColecao()) return;
  const campos = formularioAdicionar.elements;
  const titulo = campos.titulo.value.trim();
  if (!titulo) {
    erroAdicionar.textContent = "Informe um título que não esteja vazio.";
    campos.titulo.focus();
    return;
  }
  const tempo = campos.tempo.value;
  if (!campos.tempo.validity.valid || (tempo && !/^\d+(\.\d+)?$/.test(tempo))) {
    erroAdicionar.textContent = "Informe o tempo em horas, por exemplo 2 ou 2,5.";
    campos.tempo.focus();
    return;
  }

  let manga;
  try {
    const atual = lerColecaoSalva() ?? { versao: 2, arquivo: "", mangas: [] };
    const colecao = atual.versao === 1 ? adicionarIdentificadores(atual) : atual;
    manga = {
      id: crypto.randomUUID(),
      titulo,
      generos: campos.generos.value.trim(),
      situacao: campos.situacao.value,
      publicacao: campos.publicacao.value,
      volumes: campos.volumes.value.trim(),
      capitulos: campos.capitulos.value.trim(),
      tempo: tempo ? `${tempo} h` : "",
      inicio: "",
      conclusao: "",
    };
    const fonteCadastro = cadastroAssistido.fonte();
    if (fonteCadastro) manga.fonteCadastro = fonteCadastro;
    const capa = cadastroAssistido.capa();
    if (capa) aplicarCapaEscolhida(manga, capa);
    colecao.mangas.push(manga);
    colecaoSalva = gravarColecao(colecao);
  } catch {
    erroAdicionar.textContent = "Não foi possível salvar o mangá. Nenhuma obra foi adicionada.";
    return;
  }

  dialogoAdicionar.close();
  mostrarColecaoSalva(true);
  const linha = [...titulos.children].find((item) => item.dataset.id === manga.id);
  mensagemLeitura.textContent = linha.hidden
    ? `${titulo} foi adicionado. Ele não aparece com os filtros atuais; limpe os filtros para vê-lo.`
    : `${titulo} foi adicionado à coleção.`;
  avisoDeCadastro = true;
}

function configurarCadastroAssistido() {
  const campos = formularioAdicionar.elements;
  const lista = document.querySelector("#resultados-busca-manga");
  const estado = document.querySelector("#estado-busca-manga");
  const tentarNovamente = document.querySelector("#tentar-busca-manga");
  const origem = document.querySelector("#fonte-manga");
  const divergencias = document.querySelector("#divergencias-manga");
  const baseTempo = document.querySelector("#base-tempo-manga");
  const avisoDados = document.querySelector("#aviso-dados-manga");
  const secaoCapas = document.querySelector("#capas-cadastro");
  const faixaCapas = document.querySelector("#opcoes-capa-cadastro");
  const estadoCapas = document.querySelector("#estado-capas-cadastro");
  const botaoCapa = document.querySelector("#buscar-capa-cadastro");
  const manual = document.querySelector("#preencher-manualmente");
  const editados = new Set();
  const sugeridos = new Set();
  const camposAssistidos = ["publicacao", "volumes", "capitulos", "tempo"];
  let agendamento;
  let pedido;
  let versaoBusca = 0;
  let obraEscolhida = null;
  /** @type {Record<string, any>[]} */
  let capasOferecidas = [];
  let capaEscolhida = null;
  let orientacaoDasCapas = "";

  function abrirBuscaCapa() {
    const titulo = campos.titulo.value.trim();
    if (titulo.length < 2) {
      estado.textContent = "Informe um título para buscar a capa.";
      campos.titulo.focus();
      return;
    }
    seletorDeCapa.rascunho(titulo, (capa) => {
      capaEscolhida = capa;
      mostrarCapas([capa, ...capasOferecidas]);
    });
  }
  botaoCapa.addEventListener("click", abrirBuscaCapa);

  /** Marca uma capa da faixa. @param {Record<string, any> | null} capa nula para ficar sem capa */
  function escolherCapa(capa) {
    capaEscolhida = capa;
    for (const { firstElementChild: botao } of faixaCapas.children) {
      botao.setAttribute("aria-pressed", String(botao.dataset.imagem === capa?.imagem));
    }
    estadoCapas.textContent = capa
      ? `Escolhida: ${rotuloDaEdicao({ ...capa, isbn: undefined })}. Selecione de novo para tirar.` : orientacaoDasCapas;
  }

  /** Refaz a faixa de capas, sem repetir imagem e mantendo a escolhida. @param {Record<string, any>[]} capas em ordem */
  function mostrarCapas(capas) {
    capasOferecidas = capas.filter((capa, indice) => capas.findIndex(({ imagem }) => imagem === capa.imagem) === indice);
    faixaCapas.replaceChildren(...capasOferecidas.map(criarOpcaoDeCapa));
    faixaCapas.hidden = !capasOferecidas.length;
    secaoCapas.hidden = false;
    botaoCapa.textContent = "Buscar outra capa";
    escolherCapa(capaEscolhida);
  }

  /** @param {Record<string, any>} capa @returns {HTMLLIElement} */
  function criarOpcaoDeCapa(capa) {
    const item = document.createElement("li");
    const botao = criarBotao("", () => escolherCapa(capaEscolhida?.imagem === capa.imagem ? null : capa));
    botao.dataset.imagem = capa.imagem;
    botao.title = `${capa.titulo} · ${descreverCapa(capa)}`;
    const miniatura = criarMiniatura(capa.imagem);
    miniatura.querySelector("img").addEventListener("error", () => {
      item.remove();
      if (capaEscolhida?.imagem === capa.imagem) escolherCapa(null);
      if (faixaCapas.children.length) return;
      faixaCapas.hidden = true;
      estadoCapas.textContent = "As capas encontradas não abriram. Você pode escolher uma depois, em Manutenção.";
    }, { once: true });
    botao.append(miniatura, criarTexto("span", rotuloDaEdicao({ ...capa, editora: undefined, isbn: undefined })));
    item.append(botao);
    return item;
  }

  /** @param {Record<string, any>} obra escolhida na lista do Kitsu */
  async function buscarCapas(obra) {
    const controle = new AbortController();
    const versao = versaoBusca;
    pedido = controle;
    secaoCapas.hidden = faixaCapas.hidden = false;
    estadoCapas.textContent = "Buscando capas…";
    const resposta = await buscarCapasDaObra(obra, controle.signal);
    if (versao !== versaoBusca || !dialogoAdicionar.open) return;
    orientacaoDasCapas = orientarEscolhaDeCapa(resposta);
    mostrarCapas(capaEscolhida ? [capaEscolhida, ...resposta.capas] : resposta.capas);
  }

  function cancelarBusca() {
    clearTimeout(agendamento);
    pedido?.abort();
    versaoBusca += 1;
  }

  function limparResultados() {
    lista.replaceChildren();
    lista.hidden = true;
    estado.textContent = "";
    tentarNovamente.hidden = true;
  }

  function avisarDadosAusentes() {
    const rotulos = { publicacao: "publicação", volumes: "volumes", capitulos: "capítulos", tempo: "tempo estimado" };
    const faltam = camposAssistidos.filter((nome) => !campos[nome].value.trim()).map((nome) => rotulos[nome]);
    avisoDados.textContent = campos.titulo.value.trim() && faltam.length
      ? `Se salvar agora, estes dados ficarão sem informação: ${faltam.join(", ")}. Você pode preenchê-los manualmente.`
      : "";
  }

  function limparSugestoes() {
    for (const nome of sugeridos) campos[nome].value = "";
    sugeridos.clear();
    obraEscolhida = null;
    capasOferecidas = [];
    capaEscolhida = null;
    orientacaoDasCapas = "";
    faixaCapas.replaceChildren();
    secaoCapas.hidden = true;
    botaoCapa.textContent = "Buscar capa do volume 1";
    origem.hidden = true;
    divergencias.replaceChildren();
    divergencias.hidden = true;
    baseTempo.textContent = "";
  }

  function sugerir(nome, valor) {
    if (editados.has(nome)) return;
    campos[nome].value = valor;
    if (valor !== "") sugeridos.add(nome);
    else sugeridos.delete(nome);
  }

  function atualizarEstimativa() {
    if (!obraEscolhida) return;
    const { capitulos } = obraEscolhida;
    const minutos = campos.minutos.valueAsNumber;
    if (!capitulos || campos.capitulos.value.trim() !== capitulos || !campos.minutos.validity.valid
      || !Number.isFinite(minutos)) {
      sugerir("tempo", "");
      baseTempo.textContent = "Sem estimativa automática. Informe o tempo manualmente se desejar.";
      return;
    }

    const horas = Math.ceil(Number(capitulos) * minutos * 100 / 60) / 100;
    sugerir("tempo", String(horas));
    const status = campos.publicacao.value;
    const objetivo = status === "Complete" ? "Tempo para ler a obra"
      : ["Ongoing", "Hiatus"].includes(status) ? "Tempo para alcançar o que já foi publicado"
        : "Tempo para ler os capítulos informados";
    const formatar = (valor) => valor.toLocaleString("pt-BR");
    const texto = `${objetivo}: ${capitulos} capítulos × ${formatar(minutos)} min ≈ ${formatar(horas)} h.`;
    baseTempo.textContent = editados.has("tempo")
      ? `Tempo informado manualmente mantido. Referência: ${texto}`
      : texto;
  }

  /** @param {Record<string, any>} obra com os dados da Kitsu, achada na busca ou em "Descobrir" */
  function escolherObra(obra) {
    const consulta = { provedor: "Kitsu", consultadaEm: obra.consultadaEm ?? new Date().toISOString(), atualizadaEm: obra.atualizadaEm };
    limparSugestoes();
    const volumes = contagemDoCatalogo(obra.volumes);
    const capitulos = contagemDoCatalogo(obra.chapters);
    const status = publicacoes[classificarPublicacao(obra.status)]?.valor ?? "";
    obraEscolhida = { capitulos: "", consulta };
    campos.titulo.value = obra.title;
    const correspondencias = obra.type === "manga" ? (colecaoSalva?.mangas ?? []).filter(
      (manga) => normalizarBusca(manga.titulo) === normalizarBusca(obra.title),
    ) : [];
    sugerirComConferencia("volumes", "volumes", volumes, correspondencias.map((manga) => manga.volumes));
    sugerirComConferencia("capitulos", "capítulos", capitulos, correspondencias.map((manga) => manga.capitulos));
    sugerirComConferencia("publicacao", "publicação", status, correspondencias.map(
      (manga) => publicacoes[classificarPublicacao(manga.publicacao)]?.valor,
    ));
    atualizarEstimativa();
    avisarDadosAusentes();

    const mensagens = [descreverConsultaManga(consulta)];
    const ausentes = [!volumes && "volumes", !capitulos && "capítulos", !status && "status"].filter(Boolean);
    if (ausentes.length) mensagens.push(`Não informado pela fonte: ${ausentes.join(", ")}.`);
    if (status !== "Complete") mensagens.push("A fonte não garante a contagem do capítulo mais recente.");
    origem.textContent = mensagens.join(" ");
    origem.hidden = false;
    lista.hidden = true;
    estado.textContent = `Obra selecionada: ${obra.title}. Escolha a capa e confira os dados.`;
    buscarCapas(obra);
    secaoCapas.focus();
  }

  function sugerirComConferencia(campo, rotulo, remoto, anteriores) {
    const locais = [...new Set(anteriores.map((valor) => valor?.trim()).filter(Boolean))];
    const definir = (valor) => {
      if (campo === "capitulos") obraEscolhida.capitulos = /^\d+$/.test(valor) ? valor : "";
      sugerir(campo, valor);
    };
    if (!remoto || !locais.some((valor) => valor !== remoto)) {
      definir(remoto);
      return;
    }
    const formatar = (valor) => campo === "publicacao"
      ? (publicacoes[classificarPublicacao(valor)]?.rotulo ?? valor) : valor;
    const bloco = document.createElement("div");
    bloco.append(criarTexto("p", `Divergência em ${rotulo}: Kitsu informa ${formatar(remoto)}; na coleção consta ${locais.map(formatar).join(" / ")}. Escolha um valor ou preencha manualmente.`));
    const adicionarEscolha = (valor, fonte) => {
      const botao = criarTexto("button", `Usar ${formatar(valor)} (${fonte}: ${rotulo})`);
      botao.type = "button";
      botao.addEventListener("click", () => {
        editados.delete(campo);
        definir(valor);
        atualizarEstimativa();
        avisarDadosAusentes();
        bloco.remove();
        divergencias.hidden = !divergencias.children.length;
        campos[campo].focus();
      });
      bloco.append(botao);
    };
    adicionarEscolha(remoto, "Kitsu");
    for (const valor of locais.filter((local) => local !== remoto)) adicionarEscolha(valor, "coleção salva");
    divergencias.append(bloco);
    divergencias.hidden = false;
  }

  async function buscar(termo, versao) {
    const controle = new AbortController();
    pedido = controle;
    try {
      const { obras, semNomesBrasileiros } = await buscarObras(termo, controle.signal);
      if (versao !== versaoBusca || !dialogoAdicionar.open) return;
      lista.append(...obras.map((obra) => criarResultadoKitsu(obra, () => escolherObra(obra))));
      lista.hidden = !lista.children.length;
      estado.textContent = [
        lista.hidden ? "Nenhuma obra encontrada. Você pode preencher os dados manualmente." : "Escolha a obra para sugerir os dados.",
        semNomesBrasileiros && "A busca por nomes brasileiros não respondeu; se a obra não aparecer, tente o nome original.",
      ].filter(Boolean).join(" ");
    } catch {
      if (versao !== versaoBusca || !dialogoAdicionar.open) return;
      estado.textContent = "Não foi possível consultar o Kitsu. Você pode preencher os dados manualmente.";
      tentarNovamente.hidden = false;
    }
  }

  function agendarBusca() {
    cancelarBusca();
    limparResultados();
    limparSugestoes();
    avisarDadosAusentes();
    const termo = campos.titulo.value.trim();
    if (termo.length < 2) return;
    const versao = versaoBusca;
    estado.textContent = "Buscando obras…";
    agendamento = setTimeout(() => buscar(termo, versao), 450);
  }
  campos.titulo.addEventListener("input", agendarBusca);
  tentarNovamente.addEventListener("click", agendarBusca);
  manual.addEventListener("click", () => {
    cancelarBusca();
    limparResultados();
    limparSugestoes();
    avisarDadosAusentes();
    campos.generos.focus();
  });

  for (const campo of camposAssistidos) {
    campos[campo].addEventListener("input", () => {
      editados.add(campo);
      sugeridos.delete(campo);
      atualizarEstimativa();
      avisarDadosAusentes();
    });
  }
  campos.minutos.addEventListener("input", () => {
    atualizarEstimativa();
    avisarDadosAusentes();
  });
  dialogoAdicionar.addEventListener("close", () => {
    if (!dialogoAdicionar.open) cancelarBusca();
  });

  return {
    reiniciar() {
      cancelarBusca();
      limparResultados();
      limparSugestoes();
      editados.clear();
      avisarDadosAusentes();
    },
    escolher: escolherObra,
    fonte: () => obraEscolhida?.consulta,
    capa: () => capaEscolhida,
  };
}

/**
 * Capas para oferecer no cadastro: as edições do Open Library, com o volume 1 primeiro, e por último a da série, do Kitsu.
 * O título principal do Kitsu costuma ser o japonês; se ele não trouxer o volume 1, vale também o título em inglês.
 * @param {{title: string, tituloIngles?: string, capa?: string}} obra @param {AbortSignal} sinal
 * @returns {Promise<{capas: Record<string, any>[], semResposta: boolean}>}
 */
async function buscarCapasDaObra(obra, sinal) {
  /** @type {Record<string, any>[]} */
  const edicoes = [];
  let semResposta = false;
  for (const titulo of [obra.title, obra.tituloIngles]) {
    if (!titulo || semResposta || edicoes.some((capa) => capa.volume === 1)) break;
    try {
      edicoes.push(...await buscarEdicoesDeCapa(tituloParaBuscarCapa(titulo), sinal));
    } catch {
      semResposta = true;
    }
  }
  edicoes.sort((a, b) => a.prioridade - b.prioridade);
  if (obra.capa) edicoes.push({ titulo: obra.title, imagem: obra.capa });
  return { capas: edicoes, semResposta };
}

/** @param {{capas: Record<string, any>[], semResposta: boolean}} resposta @returns {string} texto sob a faixa de capas enquanto nenhuma foi escolhida */
function orientarEscolhaDeCapa({ capas, semResposta }) {
  if (capas.some((capa) => capa.volume === 1)) return "O volume 1 vem primeiro.";
  const motivo = semResposta ? "O Open Library não respondeu." : "Capa do volume 1 não encontrada.";
  return `${motivo} ${capas.length ? "Veja se há uma que sirva." : "Você pode escolher uma capa depois, em Manutenção."}`;
}

/** @param {Record<string, any>} capa candidata @returns {string} volume, editora, idioma, ISBN e fonte */
function descreverCapa(capa) {
  return rotuloDaEdicao(capa) + (capa.fonte ? " · Open Library" : " · Kitsu");
}

/**
 * Consulta uma fonte pública, sem cookies nem o endereço da página. Ela ainda vê o IP e o site de onde vem o pedido, como em qualquer consulta.
 * @param {string} endereco @param {Record<string, string> | string[][]} parametros em pares, quando um deles se repete @param {AbortSignal} sinal
 * @returns {Promise<Record<string, any>>} a resposta, com as obras em `data`
 */
async function consultarFonte(endereco, parametros, sinal) {
  const url = new URL(endereco);
  url.search = String(new URLSearchParams(parametros));
  const resposta = await fetch(url, {
    signal: AbortSignal.any([sinal, AbortSignal.timeout(12000)]),
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!resposta.ok) throw Object.assign(new Error("Fonte indisponível"), { resposta });
  const dados = await resposta.json();
  if (!Array.isArray(dados.data)) throw new Error("Resposta inválida");
  return dados;
}

/** @param {Record<string, string>} parametros @param {AbortSignal} sinal @returns {Promise<Record<string, any>>} */
function consultarKitsu(parametros, sinal) {
  return consultarFonte("https://kitsu.app/api/edge/manga", parametros, sinal);
}

async function buscarObrasKitsu(termo, sinal) {
  const { data } = await consultarKitsu({ "filter[text]": termo, "page[limit]": "8" }, sinal);
  return exatasPrimeiro(data.map(obraDoKitsu).filter(Boolean), termo);
}

/** @param {Record<string, any>[]} obras @param {string} termo @returns {Record<string, any>[]} as de mesmo título na frente, sem mudar o resto da ordem */
function exatasPrimeiro(obras, termo) {
  const exata = (obra) => obra.type === "manga" && !!tituloCorrespondente(obra, termo);
  return obras.toSorted((a, b) => Number(exata(b)) - Number(exata(a)));
}

/**
 * Busca do cadastro. A MangaBaka conhece os nomes brasileiros; os dados e o título gravado continuam os da Kitsu.
 * Sem a MangaBaka, vale a busca da Kitsu sozinha.
 * @param {string} termo @param {AbortSignal} sinal
 * @returns {Promise<{obras: Record<string, any>[], semNomesBrasileiros: boolean}>}
 */
async function buscarObras(termo, sinal) {
  const [daKitsu, achadas] = await Promise.all([buscarObrasKitsu(termo, sinal), buscarNaMangaBaka(termo, sinal).catch(() => null)]);
  if (!achadas?.length) return { obras: daKitsu, semNomesBrasileiros: !achadas };
  const palavras = normalizarBusca(termo).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // A Kitsu completa a resposta com obras de nome distante; ao lado das certas, elas só atrapalhariam.
  const parecida = ({ title, outrosTitulos }) => [title, ...outrosTitulos].some((titulo) => {
    const nome = normalizarBusca(titulo);
    return palavras.every((palavra) => nome.includes(palavra));
  });
  const soParecidas = achadas.some(parecida);
  const obras = achadas.map((obra) => ({ ...obra, nomeProcurado: nomeProcurado(obra, termo) }));
  obras.push(...daKitsu.filter((obra) => (!soParecidas || parecida(obra)) && !achadas.some(({ id }) => id === obra.id)));
  return { obras: exatasPrimeiro(obras, termo), semNomesBrasileiros: false };
}

/** @param {string} termo @param {AbortSignal} sinal @returns {Promise<Record<string, any>[]>} */
async function buscarNaMangaBaka(termo, sinal) {
  // Um prazo só para os dois passos: os nomes brasileiros não podem segurar a busca da Kitsu.
  const prazo = AbortSignal.any([sinal, AbortSignal.timeout(6000)]);
  const { registros } = await consultarMangaBaka({ q: termo, limit: "8" }, prazo);
  return completarNaKitsu(registros, prazo);
}

/**
 * Nome em português mais próximo do que a pessoa digitou, para ela reconhecer a obra na lista.
 * @param {Record<string, any>} obra @param {string} termo @returns {string} vazio se nenhum serve ou se é o próprio título
 */
function nomeProcurado({ title, emPortugues }, termo) {
  const chave = chaveDoTitulo(termo);
  const nome = emPortugues.filter((titulo) => chave && chaveDoTitulo(titulo).includes(chave)).sort((a, b) => a.length - b.length)[0];
  return nome && chaveDoTitulo(nome) !== chaveDoTitulo(title) ? nome : "";
}

/**
 * Obras da MangaBaka que têm código na Kitsu, de onde saem a capa e os dados. Ficam de fora as que ela marca como pornográficas.
 * @param {Record<string, string>} parametros @param {AbortSignal} sinal
 * @returns {Promise<{registros: Record<string, any>[], temMais: boolean}>}
 */
async function consultarMangaBaka(parametros, sinal) {
  const { data, pagination } = await consultarFonte("https://api.mangabaka.org/v1/series/search", {
    not_content_rating: "pornographic", ...parametros,
  }, sinal);
  return { registros: data.map(lerRegistroDaMangaBaka).filter(Boolean), temMais: !!pagination?.next };
}

/** @param {any} registro @param {number} indice lugar dele na resposta @returns {Record<string, any> | null} */
function lerRegistroDaMangaBaka(registro, indice) {
  const codigo = Number(registro?.source?.kitsu?.id);
  if (!Number.isSafeInteger(codigo) || codigo < 1) return null;
  const titulos = titulosDoRegistro(registro);
  // Sem a marca de oficial, há traduções que nunca foram usadas aqui, como "20th Século Meninos".
  const oficiais = titulos.filter(({ language, traits }) => language === "pt-br" && Array.isArray(traits) && traits.includes("official"));
  return {
    codigo: String(codigo),
    indice,
    nomes: titulos.map(({ title }) => title),
    emPortugues: titulos.filter(({ language }) => /^pt\b/.test(language)).map(({ title }) => title),
    noBrasil: (oficiais.find((titulo) => titulo.is_primary) ?? oficiais[0])?.title ?? "",
    nota: notaDaFonte(registro.rating),
  };
}

/** @param {any} registro da MangaBaka @returns {Record<string, any>[]} os nomes da obra que dá para ler */
function titulosDoRegistro(registro) {
  return (Array.isArray(registro?.titles) ? registro.titles : []).filter((titulo) => typeof titulo?.title === "string" && titulo.title.trim());
}

/** @param {unknown} valor @returns {number | null} média de 0 a 100; zero é falta de notas */
function notaDaFonte(valor) {
  const nota = Number(valor);
  return nota > 0 && nota <= 100 ? nota : null;
}

/**
 * Junta aos registros da MangaBaka os dados da Kitsu, na mesma ordem e sem repetir obra.
 * @param {Record<string, any>[]} registros no máximo 20, o limite da Kitsu @param {AbortSignal} sinal @returns {Promise<Record<string, any>[]>}
 */
async function completarNaKitsu(registros, sinal) {
  const unicos = registros.filter(({ codigo }, indice) => registros.findIndex((outro) => outro.codigo === codigo) === indice);
  if (!unicos.length) return [];
  const { data } = await consultarKitsu({
    "filter[id]": unicos.map(({ codigo }) => codigo).join(","), "page[limit]": String(unicos.length),
  }, sinal);
  const obras = new Map(data.map(obraDoKitsu).filter(Boolean).map((obra) => [obra.id, obra]));
  return unicos.flatMap(({ codigo, nomes, ...registro }) => {
    const obra = obras.get(codigo);
    return obra ? [{ ...obra, ...registro, outrosTitulos: [...obra.outrosTitulos, ...nomes] }] : [];
  });
}

/**
 * Uma página das listas de "Descobrir". A lista que começou numa fonte continua nela, porque a ordem da outra é diferente.
 * @param {keyof typeof listasDeDescobrir} nome @param {number} pagina a partir de 1 @param {string} fonte da página anterior; vazia na primeira
 * @param {AbortSignal} sinal
 * @returns {Promise<{obras: Record<string, any>[], fonte: string, temMais: boolean}>}
 */
async function listarObras(nome, pagina, fonte, sinal) {
  const { mangaBaka, kitsu } = listasDeDescobrir[nome];
  const anteriores = (pagina - 1) * obrasPorLista;
  const numerar = (obras) => obras.map((obra) => ({ ...obra, posicao: anteriores + obra.indice + 1 }));
  if (fonte !== "Kitsu") {
    const resposta = await consultarMangaBaka({
      type: "manga", ...mangaBaka, limit: String(obrasPorLista), page: String(pagina),
    }, sinal).catch((falha) => {
      if (fonte || sinal.aborted) throw falha;
      return null;
    });
    if (fonte || resposta?.registros.length) {
      return { obras: numerar(await completarNaKitsu(resposta.registros, sinal)), fonte: "MangaBaka", temMais: resposta.temMais };
    }
  }
  const { data, links } = await consultarKitsu({
    "filter[subtype]": "manga", ...kitsu, "page[limit]": String(obrasPorLista), "page[offset]": String(anteriores),
  }, sinal);
  const obras = data.map((registro, indice) => ({ ...obraDoKitsu(registro), indice })).filter(({ title }) => title);
  return { obras: numerar(obras), fonte: "Kitsu", temMais: !!links?.next };
}

/**
 * Bases que "Para você" propõe: primeiro as obras de maior nota, de 7 para cima, e depois as lidas ou em leitura mais
 * recentes que ainda não têm nota. Uma obra com nota baixa não serve de exemplo do que a pessoa gosta.
 * @param {Record<string, any>[]} mangas @returns {Record<string, any>[]}
 */
function obrasParaSugerir(mangas) {
  const ultimaData = (manga) => [dataInicio(manga), dataConclusao(manga)].sort()[1];
  const maisRecente = (a, b) => ultimaData(b).localeCompare(ultimaData(a));
  const bemAvaliadas = mangas.filter(({ nota }) => nota >= 7).sort((a, b) => b.nota - a.nota || maisRecente(a, b));
  const semNota = mangas.filter((manga) => manga.nota == null && ["Já li", "Lendo"].includes(situacaoAtual(manga))).sort(maisRecente);
  return [...bemAvaliadas, ...semNota].slice(0, maximoDeBases);
}

/**
 * Código da obra na MangaBaka, de que as sugestões precisam. Só vale um nome igual, em qualquer idioma; entre homônimos,
 * o mangá vem antes, e o romance, por último.
 * @param {string} titulo da coleção @param {AbortSignal} sinal @returns {Promise<number | null>} nulo se ela não conhece a obra
 */
async function codigoNaMangaBaka(titulo, sinal) {
  const procurado = tituloParaBuscarCapa(titulo);
  const chave = chaveDoTitulo(procurado);
  if (!chave) return null;
  const { data } = await consultarFonte("https://api.mangabaka.org/v1/series/search", {
    not_content_rating: "pornographic", q: procurado, limit: "5",
  }, sinal);
  const iguais = data.filter((registro) => Number.isSafeInteger(registro?.id) && registro.id > 0
    && titulosDoRegistro(registro).some(({ title }) => chaveDoTitulo(title) === chave));
  return (iguais.find(({ type }) => type === "manga") ?? iguais.find(({ type }) => type !== "novel") ?? iguais[0])?.id ?? null;
}

/**
 * Uma página de mangás parecidos com as obras dadas. O recurso está em teste na MangaBaka e pode mudar sem aviso; uma
 * resposta que não dá para ler é tratada como falha. Não há reserva: a Kitsu não tem sugestões.
 * @param {number[]} codigos das obras na MangaBaka @param {number} pagina a partir de 1 @param {AbortSignal} sinal
 * @returns {Promise<{obras: Record<string, any>[], temMais: boolean}>}
 */
async function listarSugestoes(codigos, pagina, sinal) {
  const { data, pagination } = await consultarFonte("https://api.mangabaka.org/v2/series/mix", [
    ["not_content_rating", "pornographic"], ["type", "manga"], ["limit", String(obrasPorLista)], ["page", String(pagina)],
    ...codigos.map((codigo) => ["series", String(codigo)]),
  ], sinal);
  const registros = data.map((sugestao, indice) => lerRegistroDaMangaBaka(sugestao?.series, indice)).filter(Boolean);
  if (data.length && !registros.length) throw new Error("Resposta inválida");
  return { obras: await completarNaKitsu(registros, sinal), temMais: !!pagination?.next };
}

/**
 * O título principal do Kitsu costuma ser o japonês romanizado; os demais idiomas ficam nos alternativos.
 * @param {{title: string, outrosTitulos: string[]}} obra @param {string} termo
 * @returns {string | undefined} título da obra que coincide com o termo
 */
function tituloCorrespondente(obra, termo) {
  const alvo = normalizarBusca(termo);
  return [obra.title, ...obra.outrosTitulos].find((titulo) => normalizarBusca(titulo) === alvo);
}

function obraDoKitsu(registro) {
  const dados = registro?.attributes;
  if (typeof dados?.canonicalTitle !== "string" || !dados.canonicalTitle.trim()) return null;
  const status = { finished: "Complete", current: "Ongoing", hiatus: "Hiatus" };
  const atualizado = Date.parse(dados.updatedAt ?? "");
  const abreviados = Array.isArray(dados.abbreviatedTitles) ? dados.abbreviatedTitles : [];
  return {
    id: String(registro.id),
    title: dados.canonicalTitle,
    outrosTitulos: [...Object.values(dados.titles ?? {}), ...abreviados]
      .filter((titulo) => typeof titulo === "string" && titulo.trim()),
    tituloIngles: [dados.titles?.en, dados.titles?.en_us].find((titulo) => typeof titulo === "string" && titulo.trim()),
    type: dados.subtype,
    inicio: dados.startDate,
    volumes: dados.volumeCount,
    chapters: dados.chapterCount,
    capa: [dados.posterImage?.medium, dados.posterImage?.small, dados.posterImage?.original].find(urlCapaKitsu),
    status: status[dados.status] ?? "",
    nota: notaDaFonte(dados.averageRating),
    consultadaEm: new Date().toISOString(),
    atualizadaEm: Number.isFinite(atualizado) ? new Date(atualizado).toISOString() : null,
  };
}

/** Janela "Descobrir". Nada é consultado antes de ela abrir, e as listas ficam só na memória da página. */
function configurarDescobrir() {
  const dialogo = document.querySelector("#dialog-descobrir");
  const abas = document.querySelector("#abas-descobrir");
  const explicacao = document.querySelector("#explicacao-descobrir");
  const grade = document.querySelector("#obras-descobrir");
  const estado = document.querySelector("#estado-descobrir");
  const mais = document.querySelector("#mais-obras");
  const lancamentos = document.querySelector("#lancamentos-brasil");
  const credito = document.querySelector("#credito-descobrir");
  const formulario = document.querySelector("#form-sugestoes");
  const escolhidas = document.querySelector("#obras-escolhidas");
  const campoAcrescentar = document.querySelector("#campo-acrescentar");
  const acrescentar = document.querySelector("#acrescentar-obra");
  const buscar = document.querySelector("#buscar-sugestoes");
  const resultado = document.querySelector("#resultado-sugestoes");
  const umDia = 24 * 60 * 60 * 1000;
  /**
   * Só a de "Para você" tem `base`, os títulos que a formaram. `parada` interrompe só aquela lista.
   * @type {Map<string, {cartoes: Record<string, any>[], pagina: number, fonte: string, temMais: boolean, carregando: boolean, falhou: boolean, desde: number, parada: AbortController, base?: string[]}>}
   */
  const listas = new Map();
  /** Códigos já achados na MangaBaka, por título, para não perguntar de novo; nulo é obra que ela não conhece. @type {Map<string, number | null>} */
  const codigos = new Map();
  /** Obras que a pessoa escolheu como base; nulo enquanto vale a proposta do app. @type {string[] | null} */
  let idsEscolhidos = null;
  /** Obras que estão na tela como base. Só elas são enviadas, mesmo que a coleção mude por trás. @type {Record<string, any>[]} */
  let mostradas = [];
  const enumerar = (/** @type {string[]} */ nomes) => new Intl.ListFormat("pt-BR").format(nomes);
  let aba = "populares";
  let controle = new AbortController();

  /** Troca de aba. Cada lista é buscada na primeira vez em que aparece; "Para você" espera o toque em "Buscar sugestões". @param {string} nova */
  function abrirAba(nova) {
    aba = nova;
    for (const botao of abas.children) botao.setAttribute("aria-pressed", String(botao.dataset.aba === aba));
    lancamentos.hidden = aba !== "lancamentos";
    grade.hidden = credito.hidden = !lancamentos.hidden;
    if (Object.hasOwn(listasDeDescobrir, aba) && !listas.has(aba)) iniciarLista(aba);
    mostrarEscolha();
    grade.replaceChildren(...(listas.get(aba)?.cartoes ?? []).map(({ item }) => item));
    mostrarEstado();
    dialogo.scrollTop = 0;
  }

  /** Começa a lista do zero. @param {string} nome @param {string[]} [base] títulos, só em "Para você" */
  function iniciarLista(nome, base) {
    listas.set(nome, { cartoes: [], pagina: 0, fonte: "", temMais: true, carregando: false, falhou: false, desde: Date.now(), parada: new AbortController(), base });
    carregar(nome);
  }

  /** @param {string} nome lista que recebe a próxima página */
  async function carregar(nome) {
    const lista = listas.get(nome);
    if (lista.carregando) return;
    const signal = AbortSignal.any([controle.signal, lista.parada.signal]);
    Object.assign(lista, { carregando: true, falhou: false });
    if (nome === aba) mostrarEstado();
    try {
      const { obras, fonte, temMais, pagina = lista.pagina + 1 } = lista.base ? await sugerir(lista, signal) : await listarObras(nome, lista.pagina + 1, lista.fonte, signal);
      if (signal.aborted) return;
      // Entre uma página e outra, a ordem da fonte pode mudar e repetir uma obra.
      const novos = obras.filter(({ id }) => !lista.cartoes.some(({ obra }) => obra.id === id)).map((obra) => criarCartao(obra, nome));
      lista.cartoes.push(...novos);
      Object.assign(lista, { pagina, fonte, temMais, carregando: false });
      if (nome !== aba) return;
      grade.append(...novos.map(({ item }) => item));
      // Quem está no teclado segue pelas obras novas; o botão desce com elas ou some.
      if (document.activeElement === mais) novos[0]?.item.lastElementChild.focus({ preventScroll: true });
    } catch {
      if (signal.aborted) return;
      Object.assign(lista, { carregando: false, falhou: true });
      if (nome !== aba) return;
    }
    mostrarEstado();
  }

  /**
   * Próximas sugestões, sem as obras que já estão na coleção. Só aqui sai algo da coleção: os títulos da base, para achar os
   * códigos, um de cada vez por causa do limite de buscas da MangaBaka, e depois só os códigos.
   * @param {{base?: string[], pagina: number}} lista @param {AbortSignal} sinal
   */
  async function sugerir({ base = [], pagina }, sinal) {
    for (const titulo of base) if (!codigos.has(titulo)) codigos.set(titulo, await codigoNaMangaBaka(titulo, sinal));
    const conhecidos = [...new Set(base.map((titulo) => codigos.get(titulo)).filter(Boolean))];
    const obras = [];
    let temMais = conhecidos.length > 0;
    // Quem já tem muitas das parecidas receberia páginas quase vazias.
    while (temMais && obras.length < obrasPorLista / 2) {
      pagina += 1;
      const resposta = await listarSugestoes(conhecidos, pagina, sinal);
      const titulos = titulosDaColecao();
      obras.push(...resposta.obras.filter((obra) => !estaNaColecao(chavesDaObra(obra), titulos)));
      temMais = resposta.temMais;
    }
    return { obras, fonte: "MangaBaka", temMais, pagina };
  }

  /** @returns {Record<string, any>[]} obras da coleção que servem de base; as removidas saem da escolha */
  function basesEscolhidas() {
    const mangas = colecaoSalva?.mangas ?? [];
    return idsEscolhidos ? idsEscolhidos.flatMap((id) => mangas.find((manga) => manga.id === id) ?? []) : obrasParaSugerir(mangas);
  }

  /** Mostra as obras que serão enviadas, antes de qualquer envio, e as que ainda podem entrar. */
  function mostrarEscolha() {
    const mangas = colecaoSalva?.mangas ?? [];
    formulario.hidden = aba !== "sugestoes" || !mangas.length;
    if (formulario.hidden) return;
    const bases = basesEscolhidas();
    mostradas = bases;
    descartarBuscaAntiga();
    escolhidas.replaceChildren(...bases.map(({ id, titulo }) => {
      const item = document.createElement("li");
      const botao = criarBotao(titulo, () => trocarBases(bases.filter((base) => base.id !== id)));
      botao.ariaLabel = `Tirar ${titulo} da escolha`;
      item.append(botao);
      return item;
    }));
    campoAcrescentar.hidden = bases.length >= maximoDeBases || bases.length === mangas.length;
    const outras = mangas.filter(({ id }) => !bases.some((base) => base.id === id)).sort((a, b) => ordemAlfabetica.compare(a.titulo, b.titulo));
    acrescentar.replaceChildren(...outras.map(({ id, titulo }) => Object.assign(criarTexto("option", titulo), { value: id })));
    buscar.disabled = !bases.length;
  }

  /** Uma busca em curso ou que falhou, ainda sem sugestões, não vale para outra escolha: ela enviaria obras que saíram da tela. */
  function descartarBuscaAntiga() {
    const lista = listas.get(aba);
    if (!lista || lista.cartoes.length || !(lista.carregando || lista.falhou)) return;
    if (lista.base.join("\n") === mostradas.map(({ titulo }) => titulo).join("\n")) return;
    lista.parada.abort();
    listas.delete(aba);
    mostrarEstado();
  }

  /** @param {Record<string, any>[]} bases a nova escolha; o foco segue para onde a pessoa continua */
  function trocarBases(bases) {
    idsEscolhidos = bases.map(({ id }) => id);
    mostrarEscolha();
    (campoAcrescentar.hidden ? buscar : acrescentar).focus({ preventScroll: true });
  }

  function mostrarEstado() {
    const lista = listas.get(aba);
    const { medida, reserva } = listasDeDescobrir[aba] ?? {};
    explicacao.textContent = aba === "lancamentos" ? "O app só leva você até as páginas, que abrem em outra aba. Nada é copiado delas."
      : aba !== "sugestoes" ? (lista?.fonte === "Kitsu" ? reserva : medida)
        : formulario.hidden ? "As sugestões partem das obras da sua coleção, que ainda está vazia."
          : "Mangás parecidos com as obras abaixo. Ao tocar em Buscar sugestões, só os títulos e os códigos delas vão para a MangaBaka. Notas, anotações e progresso não saem do app.";
    const semCodigo = (lista?.base ?? []).filter((titulo) => codigos.get(titulo) === null);
    const comCodigo = (lista?.base ?? []).filter((titulo) => codigos.get(titulo));
    resultado.textContent = !lista?.fonte ? "" : [
      comCodigo.length && `Parecidos com ${enumerar(comCodigo)}.`, semCodigo.length && `A MangaBaka não reconheceu ${enumerar(semCodigo)}.`,
    ].filter(Boolean).join(" ");
    if (!lista) {
      estado.textContent = "";
      mais.hidden = true;
      return;
    }
    const quantidade = lista.cartoes.length;
    estado.textContent = lista.carregando ? "Buscando obras…"
      : lista.falhou && quantidade ? "Uma das fontes não respondeu. Confira a internet e tente de novo; se continuar, feche e abra Descobrir para refazer a lista."
        : lista.falhou && lista.base ? "Não foi possível buscar as sugestões. Confira a internet e tente de novo. Se só esta aba falhar, a MangaBaka pode ter mudado este recurso, que está em teste."
          : lista.falhou ? "Não foi possível buscar as obras. Confira a internet e tente de novo."
            : quantidade ? `${quantidade} ${quantidade === 1 ? "obra" : "obras"}`
              : comCodigo.length ? "Tudo o que veio já está na sua coleção. Troque as obras escolhidas e busque de novo."
                : lista.base ? "Sem uma obra reconhecida, não há sugestões. Troque as obras escolhidas e busque de novo." : "Nenhuma obra encontrada.";
    mais.textContent = lista.falhou ? "Tentar de novo" : "Ver mais";
    // Enquanto tenta de novo, o botão em foco não some, para o teclado não perder o lugar.
    mais.hidden = !lista.falhou && !(lista.temMais && (quantidade || document.activeElement === mais));
  }

  /**
   * @param {Record<string, any>} obra @param {string} nome lista em que ela está
   * @returns {{obra: Record<string, any>, chaves: Set<string>, item: HTMLLIElement, naColecao: boolean}}
   */
  function criarCartao(obra, nome) {
    const item = document.createElement("li");
    const ano = /^\d{4}/.exec(obra.inicio ?? "")?.[0];
    const nota = obra.nota && `${obra.nota.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} de 100`;
    const resumo = nome === "avaliados" ? [nota, ano] : [ano, publicacoes[classificarPublicacao(obra.status)]?.rotulo];
    const dados = criarTexto("div", "", "generos");
    if (obra.noBrasil && chaveDoTitulo(obra.noBrasil) !== chaveDoTitulo(obra.title)) dados.append(criarTexto("p", `No Brasil: ${obra.noBrasil}`));
    dados.append(criarTexto("p", resumo.filter(Boolean).join(" · ")));
    // As sugestões não têm posição: as que já estão na coleção ficam de fora, e a conta teria buracos.
    const titulo = obra.posicao ? `${obra.posicao}. ${obra.title}` : obra.title;
    item.append(criarMiniatura(obra.capa), criarTexto("h3", titulo, "titulo-entrada"), dados, document.createElement("span"));
    const cartao = { obra, chaves: chavesDaObra(obra), item, naColecao: false };
    marcar(cartao, titulosDaColecao());
    return cartao;
  }

  /** @param {Record<string, any>} obra @returns {Set<string>} todos os nomes dela, prontos para comparar */
  function chavesDaObra({ title, outrosTitulos }) {
    return new Set([title, ...outrosTitulos].map(chaveDoTitulo));
  }

  /** @param {Set<string>} chaves @param {Set<string>} titulos da coleção @returns {boolean} */
  function estaNaColecao(chaves, titulos) {
    return [...chaves].some((chave) => chave && titulos.has(chave));
  }

  /** @returns {Set<string>} títulos da coleção, prontos para comparar; o que junta dois nomes vale como na busca de capas */
  function titulosDaColecao() {
    return new Set((colecaoSalva?.mangas ?? []).map(({ titulo }) => chaveDoTitulo(tituloParaBuscarCapa(titulo))));
  }

  /** Põe no cartão "Quero ler" ou "Na sua coleção". @param {ReturnType<typeof criarCartao>} cartao @param {Set<string>} titulos */
  function marcar(cartao, titulos) {
    const { obra, chaves, item } = cartao;
    cartao.naColecao = estaNaColecao(chaves, titulos);
    const rodape = cartao.naColecao ? criarTexto("p", "Na sua coleção", "na-colecao") : criarBotao("Quero ler", ignorarToqueSeguido(() => abrirCadastro(obra)));
    if (cartao.naColecao) rodape.tabIndex = -1;
    else rodape.ariaLabel = `Quero ler ${obra.title}`;
    item.lastElementChild.replaceWith(rodape);
  }

  /** Refaz as marcas que mudaram. @returns {Record<string, any> | undefined} cartão que acabou de entrar na coleção */
  function atualizarMarcas() {
    const titulos = titulosDaColecao();
    const mudaram = [...listas.values()].flatMap(({ cartoes }) => cartoes)
      .filter(({ chaves, naColecao }) => naColecao !== estaNaColecao(chaves, titulos));
    for (const cartao of mudaram) marcar(cartao, titulos);
    return mudaram.find(({ item, naColecao }) => naColecao && item.isConnected);
  }

  function interromper() {
    controle.abort();
    for (const lista of listas.values()) lista.carregando = false;
  }

  botaoDescobrir.addEventListener("click", () => {
    if (!podeGerenciarColecao()) return;
    interromper();
    controle = new AbortController();
    // A reserva vale só enquanto a MangaBaka não volta, a lista que parou no meio recomeça na fonte que responder, e nenhuma
    // fica velha numa página esquecida aberta.
    for (const [nome, { fonte, falhou, desde }] of listas) {
      if (fonte !== "MangaBaka" || falhou || Date.now() - desde > umDia) listas.delete(nome);
    }
    atualizarMarcas();
    dialogo.showModal();
    abrirAba(aba);
  });
  for (const botao of abas.children) botao.addEventListener("click", () => abrirAba(botao.dataset.aba));
  mais.addEventListener("click", () => carregar(aba));
  // Um botão à parte, porque no Windows as setas do teclado já trocam a opção da lista fechada.
  document.querySelector("#confirmar-acrescentar").addEventListener("click", () => {
    const obra = colecaoSalva?.mangas.find(({ id }) => id === acrescentar.value);
    if (obra) trocarBases([...mostradas, obra]);
  });
  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    // Um segundo toque durante a busca gastaria à toa o limite de uso da MangaBaka.
    if (!mostradas.length || listas.get(aba)?.carregando) return;
    grade.replaceChildren();
    iniciarLista(aba, mostradas.map(({ titulo }) => titulo));
  });
  document.querySelector("#fechar-descobrir").addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("close", () => {
    // O navegador avisa o fechamento um pouco depois; se a janela já reabriu, a busca em curso é a nova.
    if (!dialogo.open) interromper();
  });
  // O cadastro abre por cima desta janela. Ao salvar, a obra passa a "Na sua coleção", e o foco não se perde com o botão.
  dialogoAdicionar.addEventListener("close", () => {
    if (!dialogo.open) return;
    const incluida = atualizarMarcas();
    mostrarEscolha();
    if (!incluida) return;
    estado.textContent = `${incluida.obra.title} foi adicionado à coleção.`;
    incluida.item.lastElementChild.focus({ preventScroll: true });
  });
}

function contagemDoCatalogo(valor) {
  return Number.isSafeInteger(valor) && valor > 0 ? String(valor) : "";
}

function criarResultadoKitsu(obra, selecionar) {
  const formatos = { manga: "Mangá", oneshot: "One-shot", novel: "Romance", manhwa: "Manhwa", manhua: "Manhua" };
  const ano = /^\d{4}/.exec(obra.inicio ?? "")?.[0];
  const volumes = contagemDoCatalogo(obra.volumes);
  const info = [formatos[obra.type], ano, volumes && `${volumes} vol.`].filter(Boolean).join(" · ");
  const item = document.createElement("li");
  const botao = criarBotao("", (evento) => selecionar(evento.currentTarget));
  const texto = criarTexto("span", obra.nomeProcurado || obra.title);
  if (obra.nomeProcurado) texto.append(criarTexto("small", obra.title));
  if (info) texto.append(criarTexto("small", info));
  botao.append(criarMiniatura(obra.capa, obra.capa ? "Capa candidata" : "Sem capa"), texto);
  item.append(botao);
  return item;
}

function aplicarCapaEscolhida(manga, capa) {
  if (capa) manga.capa = capa.imagem;
  else delete manga.capa;
  if (capa?.fonte) manga.edicaoCapa = { rotulo: rotuloDaEdicao(capa).slice(0, 400), fonte: capa.fonte };
  else delete manga.edicaoCapa;
}

function configurarSeletorDeCapa() {
  const dialogo = document.querySelector("#dialog-capa");
  const formulario = document.querySelector("#form-capa");
  const termo = formulario.elements.termo;
  const pendente = formulario.elements.pendente;
  const revisar = document.querySelector("#revisar-capas");
  const rotuloRevisar = document.querySelector("#revisar-capas span");
  const preencher = document.querySelector("#preencher-capas");
  const rotuloPreencher = document.querySelector("#preencher-capas span");
  const explicacaoPreencher = document.querySelector("#preencher-capas small");
  const progressoLote = document.querySelector("#progresso-capas");
  const resultados = document.querySelector("#resultados-capa");
  const estado = document.querySelector("#estado-capa");
  const fonte = document.querySelector("#fonte-capa");
  const confirmar = document.querySelector("#confirmar-capa");
  const retirar = document.querySelector("#retirar-capa");
  let pedido;
  let obra;
  let candidata;
  let aceitarRascunho;
  let lote;

  function pendencias() {
    return catalogoEditavel && podeGerenciarColecao() ? catalogo.filter(
      (manga) => {
        const url = enderecoDaCapa(manga);
        return !url || capasIndisponiveis.get(manga.id) === url;
      },
    ) : [];
  }

  function atualizarPendencias() {
    const quantidade = pendencias().length;
    revisar.hidden = !quantidade;
    revisar.dataset.pendencias = String(quantidade);
    rotuloRevisar.textContent = `Revisar capas pendentes (${quantidade})`;
    revisar.disabled = !!lote;
    preencher.hidden = !quantidade && !lote;
    rotuloPreencher.textContent = lote ? "Parar busca de capas" : "Preencher capas verificadas";
    explicacaoPreencher.hidden = !!lote;
    atualizarManutencao();
  }

  function podePreencher(manga) {
    return !enderecoDaCapa(manga) && !localizarCapa(manga.titulo)?.revisao
      && chaveParaEditarCapa(manga.titulo) !== "jojo s bizarre adventure";
  }

  async function preencherCapas() {
    if (lote) {
      lote.abort();
      return;
    }
    const pendentes = pendencias();
    const obras = pendentes.filter(podePreencher);
    progressoLote.hidden = false;
    if (!obras.length) {
      progressoLote.textContent = "Os títulos restantes precisam de revisão individual.";
      return;
    }
    const controle = new AbortController();
    const geracao = importacaoAtual;
    lote = controle;
    atualizarPendencias();
    const resultadosLote = {
      gravadas: 0, semCapa: 0, revisao: pendentes.length - obras.length,
      imagemIndisponivel: 0, falhaConsulta: 0, ignoradas: 0,
    };
    let consultadas = 0;
    let errosSeguidos = 0;
    let erroAoGravar = false;
    try {
      for (const [i, manga] of obras.entries()) {
        if (controle.signal.aborted || geracao !== importacaoAtual) break;
        progressoLote.textContent = `Procurando volume 1: ${manga.titulo} (${i + 1} de ${obras.length}). Capas preenchidas: ${resultadosLote.gravadas}.`;
        let edicoes;
        try {
          edicoes = await buscarEdicoesDeCapa(tituloParaBuscarCapa(manga.titulo), controle.signal);
          errosSeguidos = 0;
        } catch {
          if (controle.signal.aborted || geracao !== importacaoAtual) break;
          consultadas += 1;
          resultadosLote.falhaConsulta += 1;
          errosSeguidos += 1;
          if (errosSeguidos >= 4) break;
          continue;
        }
        if (controle.signal.aborted || geracao !== importacaoAtual) break;
        const edicao = primeiroVolumeSemAmbiguidade(edicoes);
        if (!edicao) {
          consultadas += 1;
          if (edicoes.length) resultadosLote.revisao += 1;
          else resultadosLote.semCapa += 1;
          continue;
        }
        const imagemDisponivel = await verificarImagemDeCapa(edicao.imagem, controle.signal);
        if (controle.signal.aborted || geracao !== importacaoAtual) break;
        consultadas += 1;
        if (!imagemDisponivel) {
          resultadosLote.imagemIndisponivel += 1;
          continue;
        }
        let alterada = false;
        editarObraSalva(manga.id, (recente) => {
          if (recente.titulo !== manga.titulo || !podePreencher(recente)) return;
          aplicarCapaEscolhida(recente, edicao);
          alterada = true;
        });
        if (alterada) {
          resultadosLote.gravadas += 1;
          atualizarCapaVisivel(manga.id, edicao);
        } else resultadosLote.ignoradas += 1;
      }
    } catch {
      erroAoGravar = true;
    } finally {
      lote = null;
      atualizarPendencias();
      const faltam = pendencias().length;
      const resumo = `Capas de volume 1 preenchidas: ${resultadosLote.gravadas}. Títulos ainda pendentes: ${faltam}.`;
      const motivos = [
        ["Sem capa correspondente", resultadosLote.semCapa], ["Exigem revisão da obra ou edição", resultadosLote.revisao],
        ["Imagem indisponível", resultadosLote.imagemIndisponivel], ["Falha na consulta", resultadosLote.falhaConsulta],
        ["Pulados por alteração na coleção", resultadosLote.ignoradas], ["Consultas não concluídas", obras.length - consultadas],
      ].filter(([, quantidade]) => quantidade).map(([rotulo, quantidade]) => `${rotulo}: ${quantidade}.`);
      const interrupcao = erroAoGravar ? " Não foi possível continuar gravando na coleção."
        : controle.signal.aborted ? " Busca interrompida."
          : resultadosLote.falhaConsulta ? " Tente as consultas que falharam novamente mais tarde." : "";
      // Depois de uma importação ou restauração, a contagem seria de outra coleção, e o aviso dela continua valendo.
      const mesmaColecao = geracao === importacaoAtual;
      progressoLote.textContent = mesmaColecao ? [resumo, ...motivos].join(" ") + interrupcao
        : "Busca de capas interrompida pela importação ou pela restauração.";
      // Com o menu fechado, ninguém veria que a busca terminou.
      if (mesmaColecao && !menuManutencao.matches(":popover-open")) mensagemLeitura.textContent = progressoLote.textContent;
    }
  }

  function limparBusca() {
    pedido?.abort();
    resultados.replaceChildren();
    estado.textContent = "";
    fonte.hidden = true;
    candidata = null;
    confirmar.disabled = true;
  }

  function mostrarResultado(capa) {
    const item = document.createElement("li");
    const descricao = criarTexto("span", capa.titulo);
    descricao.append(criarTexto("small", descreverCapa(capa)));
    const miniatura = criarMiniatura(capa.imagem, "Capa candidata");
    const botao = criarBotao("", async () => {
      candidata = capa;
      confirmar.disabled = true;
      fonte.hidden = !capa.fonte;
      if (capa.fonte) fonte.href = capa.fonte;
      for (const opcao of resultados.querySelectorAll("button")) opcao.setAttribute("aria-pressed", String(opcao === botao));
      estado.textContent = "Conferindo se a imagem está disponível…";
      try {
        const imagem = miniatura.querySelector("img");
        if (!imagem) throw new Error("Sem imagem");
        await imagem.decode();
        if (candidata !== capa || !dialogo.open) return;
        if (imagem.naturalWidth <= 1 || imagem.naturalHeight <= 1) throw new Error("Imagem vazia");
        confirmar.disabled = false;
        estado.textContent = "Confira se a obra e a edição estão corretas antes de confirmar.";
      } catch {
        if (candidata === capa && dialogo.open) estado.textContent = "Esta imagem não carregou. Selecione outra capa.";
      }
    });
    botao.setAttribute("aria-pressed", "false");
    botao.append(miniatura, descricao);
    item.append(botao);
    return item;
  }

  async function buscar(evento) {
    evento?.preventDefault();
    limparBusca();
    const titulo = termo.value.trim();
    if (titulo.length < 2) {
      estado.textContent = "Digite pelo menos dois caracteres.";
      return;
    }
    const controle = new AbortController();
    pedido = controle;
    estado.textContent = "Buscando edições com capa…";
    let edicoes = [];
    let falhouEdicao = false;
    try {
      edicoes = await buscarEdicoesDeCapa(titulo, controle.signal);
    } catch {
      falhouEdicao = true;
    }
    if (controle.signal.aborted || !dialogo.open) return;
    const temVolumeUm = edicoes.some((capa) => capa.volume === 1);
    let falhouKitsu = false;
    if (!edicoes.some((capa) => capa.volume === 1 && !capa.volumeInferido)) {
      try {
        const obras = await buscarObrasKitsu(titulo, controle.signal);
        edicoes = edicoes.concat(obras.flatMap((item) => {
          const nome = tituloCorrespondente(item, titulo);
          if (!item.capa || !nome) return [];
          return [{ titulo: nome === item.title ? nome : `${nome} (${item.title})`, imagem: item.capa, prioridade: 6 }];
        }));
      } catch {
        falhouKitsu = true;
      }
    }
    if (controle.signal.aborted || !dialogo.open) return;
    resultados.append(...edicoes.map(mostrarResultado));
    if (temVolumeUm) estado.textContent = "Primeiro volume no topo. Confira a editora e o idioma.";
    else if (edicoes.length) estado.textContent = falhouEdicao
      ? "Não foi possível verificar o volume 1 no Open Library. As capas do Kitsu são da série, sem volume verificado."
      : "Primeiro volume não confirmado. Confira as capas encontradas antes de selecionar.";
    else if (falhouEdicao || falhouKitsu) estado.textContent = "Não foi possível consultar todas as fontes. Tente novamente ou busque por outro título.";
    else estado.textContent = "Nenhuma capa correspondente encontrada. Tente o título original ou deixe a obra pendente.";
  }

  function mostrarObra(manga) {
    obra = manga;
    termo.value = tituloParaBuscarCapa(manga.titulo);
    retirar.hidden = !manga.capa;
    buscar();
  }

  function salvarCapa(capa) {
    if (aceitarRascunho && capa) {
      aceitarRascunho(capa);
      dialogo.close();
      return;
    }
    try {
      const atual = editarObraSalva(obra.id, (manga) => aplicarCapaEscolhida(manga, capa));
      atualizarObraVisivel(atual);
      if (obraAberta?.id === atual.id) {
        renderizarDetalhes();
        detalhesObra.querySelector("h2")?.focus({ preventScroll: true });
        detalhesObra.querySelector("[data-estado-detalhes]").textContent = capa ? "Capa salva." : "Capa escolhida removida.";
      }
      if (!pendente.closest("[hidden]")) {
        const lista = pendencias();
        if (lista.length) {
          pendente.replaceChildren(...lista.map((manga) => new Option(manga.titulo, manga.id)));
          mostrarObra(lista[0]);
          pendente.focus();
          return;
        }
      }
      dialogo.close();
      mensagemLeitura.textContent = capa ? "Capa salva: " + atual.titulo + "." : "Capa escolhida removida.";
    } catch (falha) {
      estado.textContent = falha.message;
    }
  }

  formulario.addEventListener("submit", buscar);
  preencher.addEventListener("click", preencherCapas);
  termo.addEventListener("input", limparBusca);
  pendente.addEventListener("change", () => {
    const manga = pendencias().find((item) => item.id === pendente.value);
    if (manga) mostrarObra(manga);
  });
  revisar.addEventListener("click", () => {
    const lista = pendencias();
    if (!lista.length) return;
    aceitarRascunho = null;
    pendente.closest("label").hidden = false;
    pendente.replaceChildren(...lista.map((manga) => new Option(manga.titulo, manga.id)));
    dialogo.showModal();
    mostrarObra(lista[0]);
  });
  document.querySelector("#fechar-capa").addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("close", () => { if (!dialogo.open) limparBusca(); });
  confirmar.addEventListener("click", () => { if (!confirmar.disabled && candidata) salvarCapa(candidata); });
  retirar.addEventListener("click", () => salvarCapa(null));
  return {
    atualizarPendencias,
    abrir(manga) {
      aceitarRascunho = null;
      pendente.closest("label").hidden = true;
      dialogo.showModal();
      mostrarObra(manga);
    },
    rascunho(titulo, aceitar) {
      aceitarRascunho = aceitar;
      pendente.closest("label").hidden = true;
      dialogo.showModal();
      mostrarObra({ titulo });
    },
  };
}

/**
 * Grava os resultados de um lote. Relê a coleção, que pode ter mudado durante a consulta, e só altera `conferencia`, que passa a
 * guardar também a decisão sobre os números digitados.
 * @param {{id: string, titulo: string}[]} consultadas @param {Map<string, Record<string, any>>} contagens
 * @param {string} consultadaEm @returns {Record<string, any>[]} obras gravadas; as removidas nesse meio-tempo ficam de fora
 */
function gravarConferencias(consultadas, contagens, consultadaEm) {
  const colecao = lerColecaoSalva();
  if (colecao?.versao !== 2) return [];
  const obras = consultadas.flatMap(({ id, titulo }) => contagens.has(id)
    ? colecao.mangas.filter((manga) => manga.id === id && manga.titulo === titulo) : []);
  if (!obras.length) return [];
  for (const obra of obras) {
    obra.conferencia = conferirObra(obra, contagens.get(obra.id), consultadaEm);
    guardarNumerosDigitados(obra, []);
  }
  colecaoSalva = gravarColecao(colecao);
  return obras;
}

/**
 * Grava as fichas de um lote. Relê a coleção, que pode ter mudado durante a consulta, e só altera `ficha`.
 * @param {Map<string, Record<string, any>>} fichas pelo identificador da obra @param {string} consultadaEm
 * @returns {Record<string, any>[]} obras gravadas; ficam de fora as removidas e as que passaram a outra página nesse meio-tempo
 */
function gravarFichas(fichas, consultadaEm) {
  const colecao = lerColecaoSalva();
  if (colecao?.versao !== 2) return [];
  const obras = colecao.mangas.filter((manga) => precisaDeFicha(manga) && fichas.get(manga.id)?.pagina === manga.conferencia.contagens.pagina);
  if (!obras.length) return [];
  for (const obra of obras) obra.ficha = { consultadaEm, ...fichas.get(obra.id) };
  colecaoSalva = gravarColecao(colecao);
  return obras;
}

/**
 * Conferência de volumes e capítulos: autorização, fila de consultas e diálogo. Depois dos números, busca também a ficha das
 * obras. Nenhum título sai do app antes da autorização, que fica guardada fora da coleção e do backup.
 */
function configurarConferencia() {
  const abrir = document.querySelector("#conferir-contagens");
  const rotulo = document.querySelector("#conferir-contagens span");
  const andamento = document.querySelector("#progresso-contagens");
  const dialogo = document.querySelector("#dialog-contagens");
  const dialogoBackup = document.querySelector("#dialog-backup");
  const explicacao = document.querySelector("#explicacao-contagens");
  const estado = document.querySelector("#estado-contagens");
  const tituloLista = document.querySelector("#titulo-a-revisar");
  const lista = document.querySelector("#obras-a-revisar");
  const erroDialogo = document.querySelector("#erro-contagens");
  const iniciar = document.querySelector("#iniciar-contagens");
  const desligar = document.querySelector("#desligar-contagens");
  const fechar = document.querySelector("#fechar-contagens");
  const minuto = 60 * 1000;
  const obrasPorLote = 25;
  const fichasPorLote = 20;
  /** Obras que uma fonte recusou; só voltam à fila com um clique ou ao reabrir o app. */
  const recusadas = new Set();
  let lote = null;
  let retomada;
  let tentativas = 0;
  /** O texto na página é o resumo do fim, que acompanha as escolhas e mudanças feitas depois. */
  let comResumo = false;

  /** @returns {{autorizadaEm: string, retomarEm?: number} | null} */
  function lerAutorizacao() {
    try {
      const dados = JSON.parse(localStorage.getItem(chaveConferencia));
      return typeof dados?.autorizadaEm === "string" ? dados : null;
    } catch {
      return null;
    }
  }

  /** @returns {number} ms da pausa que uma fonte pediu; zero ou menos quando já passou */
  function pausaPedida() {
    return Math.min((lerAutorizacao()?.retomarEm ?? 0) - Date.now(), 24 * 60 * minuto);
  }

  const horario = (ms) => new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  /** @returns {Record<string, any>[]} obras a conferir na coleção salva; primeiro as que nunca foram conferidas */
  function pendentes() {
    const colecao = lerColecaoSalva();
    if (colecao?.versao !== 2) return [];
    const obras = colecao.mangas.filter((manga) => !recusadas.has(manga.id) && precisaConferir(manga, Date.now()));
    return [...obras.filter((manga) => !manga.conferencia), ...obras.filter((manga) => manga.conferencia)];
  }

  /** @returns {Record<string, any>[]} obras conferidas na coleção salva que ainda esperam autor, revista e resumo */
  function semFicha() {
    const colecao = lerColecaoSalva();
    return colecao?.versao === 2 ? colecao.mangas.filter(precisaDeFicha) : [];
  }

  /** @returns {string} quantidade de obras por marca, em volumes e em capítulos */
  function descreverMarcas() {
    return ["volume", "capitulo"].map((unidade) => {
      const quantidades = new Map([["conferido", 0], ["a revisar", 0], ["não conferido", 0]]);
      for (const manga of catalogo) {
        const marca = manga.conferencia ? marcaDaContagem(manga, unidade) || "definido por você" : "sem conferência";
        quantidades.set(marca, (quantidades.get(marca) ?? 0) + 1);
      }
      const textos = [...quantidades].map(([marca, quantidade]) => `${marca} ${quantidade}`);
      return `${unidade === "volume" ? "Volumes" : "Capítulos"}: ${textos.join(" · ")}.`;
    }).join(" ");
  }

  /** @returns {string} vazio se nenhuma fonte recusou uma obra */
  function descreverRecusadas() {
    return recusadas.size ? `Obras sem resposta das fontes: ${recusadas.size}. Elas voltam à fila com Conferir agora ou ao reabrir o app.` : "";
  }

  /** @returns {string} quantidades por marca e onde achar as obras a revisar */
  function descreverResumo() {
    return ["Conferência concluída.", descreverMarcas(), descreverRecusadas(),
      catalogo.some((manga) => contagensARevisar(manga).length) ? "Abra Conferir volumes e capítulos, em Manutenção, para ver as obras a revisar." : "",
    ].filter(Boolean).join(" ");
  }

  /** @param {string} texto @param {boolean} [trabalhando] adia o aviso do leitor de tela até o texto final */
  function informar(texto, trabalhando = false) {
    comResumo = false;
    andamento.setAttribute("aria-busy", String(trabalhando));
    andamento.hidden = false;
    andamento.textContent = texto;
    if (dialogo.open) preencherDialogo();
  }

  /** @param {AbortSignal} sinal */
  async function conferirLotes(sinal) {
    // Outra aba pode ter conferido a coleção enquanto esta aguardava a vez.
    const visiveis = new Map(catalogo.map((manga) => [manga.id, manga]));
    const salvas = lerColecaoSalva()?.mangas ?? [];
    atualizarContagensVisiveis(salvas.filter((manga) => manga.conferencia
      && visiveis.get(manga.id)?.conferencia?.consultadaEm !== manga.conferencia.consultadaEm));
    atualizarFichasVisiveis(salvas.filter((manga) => manga.ficha && visiveis.get(manga.id)?.ficha?.consultadaEm !== manga.ficha.consultadaEm));
    let feitas = 0;
    for (let obras = pendentes(); obras.length || semFicha().length; obras = pendentes()) {
      if (!lerAutorizacao()) {
        informar("Conferência automática desligada em outra aba.");
        return;
      }
      if (!obras.length) {
        if (!await buscarFichas(sinal)) return;
        continue;
      }
      const parte = obras.slice(0, obrasPorLote);
      const total = feitas + obras.length;
      let consultadas = 0;
      const mostrarAndamento = () => informar(`Conferindo volumes e capítulos: ${feitas + consultadas} de ${total} obras.`, true);
      mostrarAndamento();
      let contagens;
      try {
        contagens = await consultarContagens(parte, sinal, () => {
          consultadas += 1;
          mostrarAndamento();
        });
      } catch (falha) {
        sinal.throwIfAborted();
        adiar(falha);
        return;
      }
      const consultadaEm = new Date().toISOString();
      // Se o título foi corrigido durante a consulta, o recusado foi o antigo; a obra continua na fila.
      const titulosSalvos = new Map((lerColecaoSalva()?.mangas ?? []).map((manga) => [manga.id, manga.titulo]));
      for (const { id, titulo } of parte) if (!contagens.has(id) && titulosSalvos.get(id) === titulo) recusadas.add(id);
      // A importação e a restauração conferem se a coleção salva mudou; a gravação espera a pessoa terminar.
      while (!podeGerenciarColecao() || dialogoBackup.open) await pausar(500, sinal);
      const gravadas = gravarConferencias(parte, contagens, consultadaEm);
      tentativas = 0;
      feitas += gravadas.length;
      atualizarContagensVisiveis(gravadas);
      atualizar();
    }
    informar(descreverResumo());
    comResumo = true;
  }

  /** Busca um lote de fichas, quando não falta conferir nenhum número. @param {AbortSignal} sinal @returns {Promise<boolean>} falso se as fontes não responderam */
  async function buscarFichas(sinal) {
    const obras = semFicha();
    informar(`Buscando autor, revista e resumo: ${obras.length === 1 ? "falta 1 obra" : `faltam ${obras.length} obras`}.`, true);
    let fichas;
    try {
      fichas = await consultarFichas(obras.slice(0, fichasPorLote), sinal);
    } catch (falha) {
      sinal.throwIfAborted();
      adiar(falha);
      return false;
    }
    while (!podeGerenciarColecao() || dialogoBackup.open) await pausar(500, sinal);
    const gravadas = gravarFichas(fichas, new Date().toISOString());
    tentativas = 0;
    atualizarFichasVisiveis(gravadas);
    return true;
  }

  /** @param {any} falha para e marca a próxima tentativa, sem perder os lotes já gravados */
  function adiar(falha) {
    tentativas += 1;
    const agora = Date.now();
    const espera = Math.max(esperaDepoisDaFalha(falha), minuto * 5 ** (tentativas - 1));
    const autorizacao = lerAutorizacao();
    if (falha.resposta && autorizacao) {
      try {
        localStorage.setItem(chaveConferencia, JSON.stringify({ ...autorizacao, retomarEm: agora + espera }));
      } catch {
        // Sem espaço para guardar a pausa, ela vale enquanto o app estiver aberto.
      }
    }
    const automatica = tentativas <= 3;
    if (automatica) retomada = setTimeout(conferir, espera);
    informar("As fontes não responderam. O que já foi conferido está salvo. "
      + (automatica ? `Nova tentativa às ${horario(agora + espera)}.` : "A conferência continua quando você reabrir o app ou usar Conferir agora."));
  }

  async function conferir() {
    if (lote || !lerAutorizacao()) return;
    const controle = new AbortController();
    lote = controle;
    clearTimeout(retomada);
    try {
      if (!pendentes().length && !semFicha().length) return;
      informar("Conferindo volumes e capítulos…", true);
      // A trava deixa uma aba por vez consultar as fontes; as outras aguardam.
      const conferirUmaVez = () => conferirLotes(controle.signal);
      await (navigator.locks ? navigator.locks.request(chaveConferencia, { signal: controle.signal }, conferirUmaVez) : conferirUmaVez());
    } catch {
      informar(controle.signal.aborted ? "Conferência automática desligada. Os números já conferidos continuam na coleção."
        : "Não foi possível ler ou gravar a coleção neste navegador. A conferência parou, e os dados salvos foram mantidos.");
    } finally {
      lote = null;
      atualizar();
    }
  }

  /** Depois da autorização, confere sozinha o que falta sempre que a coleção é aberta ou muda. */
  function continuar() {
    atualizar();
    clearTimeout(retomada);
    const pausa = pausaPedida();
    if (pausa > 0) retomada = setTimeout(conferir, pausa);
    else conferir();
  }

  function atualizar() {
    const obras = catalogoEditavel && podeGerenciarColecao() ? catalogo : [];
    const aRevisar = obras.filter((manga) => contagensARevisar(manga).length).length;
    abrir.hidden = !obras.length;
    abrir.dataset.pendencias = String(aRevisar);
    rotulo.textContent = "Conferir volumes e capítulos" + (aRevisar ? ` (${aRevisar} a revisar)` : "");
    atualizarManutencao();
    if (comResumo) {
      // Na prévia de uma importação, o resumo da coleção salva não se aplica.
      andamento.hidden = !obras.length;
      const resumo = descreverResumo();
      if (obras.length && andamento.textContent !== resumo) andamento.textContent = resumo;
    }
    if (dialogo.open) preencherDialogo();
  }

  /** @param {Record<string, any>} manga */
  function criarItemARevisar(manga) {
    const item = document.createElement("li");
    item.dataset.id = manga.id;
    const texto = criarTexto("span", manga.titulo);
    texto.append(criarTexto("small", contagensARevisar(manga).map(campoDaUnidade).join(" e ").replace("capitulos", "capítulos")));
    const botao = criarBotao("", () => {
      dialogo.close();
      abrirDetalhes(manga, abrirManutencao);
      detalhesObra.querySelector(".revisao-contagens h3")?.focus();
    });
    botao.append(texto);
    item.append(botao);
    return item;
  }

  function preencherDialogo() {
    const ligada = !!lerAutorizacao();
    explicacao.textContent = ligada
      ? "A conferência automática está ligada. O app confere sozinho as obras novas e, a cada 30 dias, as que ainda podem mudar, e busca autor, revista e resumo. Só os títulos vão para a Kitsu e a Wikipédia, em inglês e em português."
      : "Os títulos da sua coleção irão para a Kitsu e a Wikipédia, em inglês e em português; nada mais é enviado. De lá vêm também autor, revista e resumo. Depois da primeira vez, o app confere sozinho as obras novas e, a cada 30 dias, as que ainda podem mudar.";
    const quantidades = catalogo.some((manga) => manga.conferencia) ? descreverMarcas() : "";
    estado.setAttribute("aria-busy", String(!!lote));
    // O que parou ou ficou sem resposta vem antes das quantidades: na página, ficaria atrás da janela.
    const parada = comResumo ? "" : andamento.textContent;
    estado.textContent = lote ? parada : [parada, descreverRecusadas(), quantidades].filter(Boolean).join(" ");
    let faltam = recusadas.size > 0;
    try {
      faltam ||= pendentes().length > 0 || semFicha().length > 0;
    } catch {
      faltam = false;
    }
    iniciar.textContent = ligada ? "Conferir agora" : "Autorizar e conferir";
    iniciar.hidden = ligada && (!!lote || !faltam);
    desligar.hidden = !ligada;

    const obras = catalogo.filter((manga) => contagensARevisar(manga).length);
    tituloLista.hidden = lista.hidden = !obras.length;
    const chave = obras.map((manga) => `${manga.id} ${contagensARevisar(manga)}`).join();
    if (chave === lista.dataset.mostradas) return;
    lista.dataset.mostradas = chave;
    const emFoco = lista.contains(document.activeElement) ? document.activeElement.closest("li").dataset.id : null;
    lista.replaceChildren(...obras.map(criarItemARevisar));
    if (emFoco) ([...lista.children].find((item) => item.dataset.id === emFoco)?.firstElementChild ?? fechar).focus();
  }

  abrir.addEventListener("click", () => {
    erroDialogo.textContent = "";
    delete lista.dataset.mostradas;
    preencherDialogo();
    dialogo.showModal();
  });
  fechar.addEventListener("click", () => dialogo.close());
  // O navegador avisa aqui o que outra aba gravou. Desligar lá interrompe também o lote desta.
  addEventListener("storage", () => {
    if (lote && !lerAutorizacao()) lote.abort();
  });
  desligar.addEventListener("click", () => {
    clearTimeout(retomada);
    try {
      localStorage.removeItem(chaveConferencia);
    } catch {
      erroDialogo.textContent = "Não foi possível desligar neste navegador. Tente novamente.";
      return;
    }
    lote?.abort();
    informar("Conferência automática desligada. Os números já conferidos continuam na coleção.");
    fechar.focus();
  });
  document.querySelector("#form-contagens").addEventListener("submit", (evento) => {
    evento.preventDefault();
    erroDialogo.textContent = "";
    if (!lerAutorizacao()) {
      try {
        localStorage.setItem(chaveConferencia, JSON.stringify({ autorizadaEm: new Date().toISOString() }));
      } catch {
        erroDialogo.textContent = "Não foi possível guardar a autorização neste navegador. Nenhum título foi enviado.";
        return;
      }
    }
    const pausa = pausaPedida();
    if (pausa > 0) {
      erroDialogo.textContent = `Uma das fontes pediu uma pausa. A conferência continua às ${horario(Date.now() + pausa)}.`;
      return;
    }
    tentativas = 0;
    recusadas.clear();
    // A janela continua aberta, com o andamento no alto: na página, ele fica no catálogo, longe do menu.
    dialogo.scrollTop = 0;
    conferir();
    fechar.focus();
  });
  return {
    atualizar, continuar,
    /** Confere uma obra que mudou de título, mesmo que uma fonte tenha recusado o anterior. @param {string} id */
    refazer(id) {
      recusadas.delete(id);
      continuar();
    },
    ligada: () => !!lerAutorizacao(),
  };
}

function descreverConsultaManga(consulta) {
  const formatar = (valor) => new Date(valor).toLocaleString("pt-BR");
  const fonte = `Fonte consultada: ${consulta.provedor ?? "Jikan (MyAnimeList)"} · ${formatar(consulta.consultadaEm)}.`;
  if (consulta.atualizadaEm) return `${fonte} Registro da fonte em ${formatar(consulta.atualizadaEm)}.`;
  return consulta.cacheEm ? `${fonte} Cache de ${formatar(consulta.cacheEm)}.` : fonte;
}

function pedirRemocao(manga) {
  if (!podeGerenciarColecao()) return;
  idParaRemover = manga.id;
  const nome = manga.generos ? `${manga.titulo} (${manga.generos})` : manga.titulo;
  avisoRemover.textContent = `Remover “${nome}” da coleção? O progresso, a nota e as anotações desta obra também serão removidos.`;
  erroRemover.textContent = "";
  dialogoRemover.showModal();
}

function removerManga(evento) {
  evento.preventDefault();
  if (!dialogoRemover.open || !podeGerenciarColecao() || !idParaRemover) return;

  let obra;
  try {
    const colecao = lerColecaoSalva();
    obra = colecao?.mangas.find((manga) => manga.id === idParaRemover);
    if (!obra) {
      erroRemover.textContent = "A obra não está mais na coleção salva. Reabra a página para atualizar.";
      return;
    }
    colecao.mangas = colecao.mangas.filter((manga) => manga.id !== idParaRemover);
    colecaoSalva = gravarColecao(colecao);
  } catch {
    erroRemover.textContent = "Não foi possível remover o mangá. Nenhuma obra foi removida.";
    return;
  }

  dialogoRemover.close();
  mostrarColecaoSalva(true);
  botaoAdicionarManga.focus({ preventScroll: true });
  mensagemLeitura.textContent = `${obra.titulo} foi removido da coleção.`;
}

function mensagemDaFalha(falha) {
  // Erros da biblioteca ZIP não são úteis para quem usa a prévia.
  return falha.code !== undefined || falha instanceof TypeError || falha instanceof ReferenceError
    ? "Confira se o arquivo é uma planilha .xlsx válida e tente novamente."
    : falha.message;
}

function atualizarResumo() {
  resumo.replaceChildren();
  const totais = new Map(situacoesLeitura.map((situacao) => [situacao, 0]));
  for (const linha of titulos.children) {
    const leitura = linha.dataset.leitura;
    totais.set(leitura, totais.get(leitura) + 1);
  }
  for (const [nome, quantidade] of [["Total de títulos", titulos.children.length], ...totais]) {
    const item = document.createElement("div");
    item.append(criarTexto("dt", rotuloDaSituacao(nome)), criarTexto("dd", String(quantidade)));
    resumo.append(item);
  }
}

/** @param {string} situacao nome gravado na coleção @returns {string} texto da tela, igual ao das abas */
function rotuloDaSituacao(situacao) {
  return rotulosDeLeitura[situacao] ?? situacao;
}

function situacaoAtual(manga) {
  return situacoesLeitura.includes(manga.situacaoPessoal) ? manga.situacaoPessoal : manga.situacao;
}

function mostrarCatalogo(mangas, titulo, podeEditar = false, preservarFiltros = false) {
  catalogo = mangas;
  catalogoEditavel = podeEditar;
  if (!preservarFiltros || !mangas.some((manga) => manga.id && manga.id === obraAberta?.id)) fecharDetalhes(false);
  tituloCatalogo.textContent = titulo === "Coleção salva" ? "Catálogo" : titulo;
  mensagemLeitura.textContent = "";
  titulos.replaceChildren(...mangas.map(criarEntradaCatalogo));
  ordenarCatalogo();
  previa.hidden = false;
  atualizarResumo();
  mostrarLeiturasAtuais();
  mostrarSugestoes();
  seletorDeCapa.atualizarPendencias();
  if (preservarFiltros) atualizarCatalogo();
  else limparFiltros();
  conferidor.continuar();
}

function alterarVisualizacao(capas) {
  titulos.classList.toggle("modo-capas", capas);
  modoCapas.setAttribute("aria-pressed", String(capas));
  modoLista.setAttribute("aria-pressed", String(!capas));
}

/** @param {Record<string, any>} manga @param {number} posicao na coleção @returns {HTMLLIElement} */
function criarEntradaCatalogo(manga, posicao) {
  const linha = document.createElement("li");
  linha.dataset.posicao = String(posicao);
  linha.dataset.id = manga.id ?? "";
  linha.dataset.titulo = normalizarBusca(manga.titulo);
  linha.dataset.leitura = situacaoAtual(manga);
  linha.dataset.publicacao = classificarPublicacao(manga.publicacao);
  linha.dataset.tempoMaximo = String(horasMaximasEstimadas(manga.tempo) ?? "");
  linha.dataset.nota = String(manga.nota ?? "");
  const abrir = criarBotao(manga.titulo, () => abrirDetalhes(manga, abrir), "entrada-catalogo");
  abrir.setAttribute("aria-expanded", String(obraAberta === manga || !!manga.id && obraAberta?.id === manga.id));
  abrir.setAttribute("aria-controls", "detalhes-obra");
  const texto = criarTexto("span", manga.titulo, "titulo-entrada");
  abrir.replaceChildren(miniaturaDaObra(manga), texto, seloLeitura(manga), resumoProgresso(manga));
  linha.append(abrir);
  return linha;
}

/**
 * Compara duas obras pelos dados da linha de cada uma no catálogo, os mesmos dos filtros. No empate, vale a ordem da coleção.
 * @param {string} ordem valor de "Ordenar por" @param {DOMStringMap} a @param {DOMStringMap} b @returns {number}
 */
function compararObras(ordem, a, b) {
  const naColecao = Number(a.posicao) - Number(b.posicao);
  if (ordem === "recentes") return -naColecao;
  if (ordem === "titulo") return ordemAlfabetica.compare(a.titulo, b.titulo) || naColecao;
  // Sem nota ou sem tempo, a obra vai para o fim. Nota 0 é uma nota; "0 h" vale como tempo ausente.
  if (ordem === "nota") return Number(b.nota || -1) - Number(a.nota || -1) || naColecao;
  if (ordem === "tempo") return (Number(a.tempoMaximo) || Number.MAX_VALUE) - (Number(b.tempoMaximo) || Number.MAX_VALUE) || naColecao;
  return naColecao;
}

/** Arruma as linhas que já estão na tela, sem refazê-las. */
function ordenarCatalogo() {
  const linhas = [...titulos.children];
  const arrumadas = linhas.toSorted((a, b) => compararObras(ordenarPor.value, a.dataset, b.dataset));
  if (arrumadas.some((linha, indice) => linha !== linhas[indice])) titulos.replaceChildren(...arrumadas);
}

/** A ordem escolhida fica neste navegador, fora da coleção e do backup. Sem espaço para gravar, ela vale até recarregar. */
function guardarOrdem() {
  try {
    if (podeSalvar) localStorage.setItem(chaveOrdem, ordenarPor.value);
  } catch { /* A ordem na tela já mudou, e nenhum dado se perde. */ }
}

/** Um valor que não está na lista é ignorado. Sem acesso ao armazenamento, quem avisa é a abertura da coleção. */
function recuperarOrdem() {
  try {
    const guardada = localStorage.getItem(chaveOrdem);
    if ([...ordenarPor.options].some((opcao) => opcao.value === guardada)) ordenarPor.value = guardada;
  } catch { /* Fica a ordem da coleção. */ }
}

function seloLeitura(manga) {
  const situacao = situacaoAtual(manga);
  const selo = criarTexto("span", rotuloDaSituacao(situacao), "situacao");
  selo.dataset.situacao = situacao;
  selo.hidden = situacao === "Sem classificação";
  return selo;
}

/**
 * @param {Record<string, any>} manga
 * @param {boolean} [noCatalogo] falso no cartão de leitura, que não traz a nota e mostra o tempo restante à parte
 * @returns {HTMLElement}
 */
function resumoProgresso(manga, noCatalogo = true) {
  const bloco = criarTexto("span", "", "resumo-progresso");
  const dados = dadosDeProgresso(manga);
  if (manga.nota != null && noCatalogo) bloco.append(criarTexto("span", `Nota ${escreverNota(manga.nota)}`, "nota-obra"));
  if (dados.registro) bloco.append(criarTexto("span", dados.registro));
  if (dados.tempo && noCatalogo) bloco.append(criarTextoComMarca("span", dados.tempo, dados.motivoRevisao && "a revisar"));
  else if (!dados.registro && manga.tempo && situacaoAtual(manga) !== "Já li") {
    bloco.append(criarTexto("span", manga.tempo + " estimadas"));
  }
  return bloco;
}

/**
 * Capas do fundo da página: primeiro as das obras em leitura, depois as demais, sem repetir.
 * @param {Record<string, any>[]} mangas @returns {string[]} endereços já aceitos pelo catálogo, no máximo dez
 */
function capasDoFundo(mangas) {
  const lendo = mangas.filter((manga) => situacaoAtual(manga) === "Lendo");
  return [...new Set([...lendo, ...mangas].map(enderecoDaCapa).filter(Boolean))].slice(0, 10);
}

/** Refaz o fundo só quando as capas mudam. É decoração: uma imagem que falha apenas sai. */
function atualizarFundo() {
  const enderecos = capasDoFundo(catalogo);
  if (fundoCapas.dataset.capas === enderecos.join(" ")) return;
  fundoCapas.dataset.capas = enderecos.join(" ");
  fundoCapas.hidden = !enderecos.length;
  fundoCapas.replaceChildren(...enderecos.map((endereco) => {
    const imagem = document.createElement("img");
    imagem.alt = "";
    imagem.referrerPolicy = "no-referrer";
    imagem.addEventListener("error", () => imagem.remove(), { once: true });
    imagem.src = endereco;
    return imagem;
  }));
}

function mostrarLeiturasAtuais() {
  atualizarFundo();
  const lendo = catalogoEditavel ? catalogo.filter((manga) => situacaoAtual(manga) === "Lendo") : [];
  continuarLendo.hidden = !lendo.length;
  leiturasAtuais.replaceChildren(...lendo.map((manga) => criarCartaoLeitura(manga)));
}

/**
 * Fila de "O que ler agora": o "Quero ler", com a prioridade primeiro e, em cada grupo, as mais curtas. Sem tempo, a obra
 * fica no fim do grupo; no empate, vale a ordem da coleção.
 * @param {Record<string, any>[]} mangas @returns {Record<string, any>[]}
 */
function filaDeLeitura(mangas) {
  const grupos = gruposDeLeitura["quero-ler"];
  const grupo = (manga) => grupos.indexOf(situacaoAtual(manga));
  const tempo = (manga) => horasMaximasEstimadas(manga.tempo) || Number.MAX_VALUE;
  return mangas.filter((manga) => grupo(manga) >= 0).sort((a, b) => grupo(a) - grupo(b) || tempo(a) - tempo(b));
}

/** Mostra a faixa. Ela só é refeita quando algo nela muda, para não perder um toque no meio. */
function mostrarSugestoes() {
  const fila = catalogoEditavel ? filaDeLeitura(catalogo) : [];
  lerAgora.hidden = !fila.length;
  verOutras.hidden = fila.length <= sugestoesPorVez;
  if (verOutras.hidden || primeiraSugestao >= fila.length) primeiraSugestao = 0;
  // Depois da última obra, a faixa recomeça pela primeira.
  const daVez = Array.from({ length: Math.min(sugestoesPorVez, fila.length) }, (_, indice) => fila[(primeiraSugestao + indice) % fila.length]);
  const conteudo = JSON.stringify(daVez.map((manga) => [manga.id, manga.titulo, enderecoDaCapa(manga), ...descreverSugestao(manga)]));
  if (sugestoes.dataset.conteudo === conteudo) return;
  sugestoes.dataset.conteudo = conteudo;
  // Quem está num botão da faixa, ou volta para ele ao fechar os detalhes, continua na mesma obra.
  const [emFoco, aoFechar] = [document.activeElement, origemDetalhes].map((elemento) => [...sugestoes.children].find((item) => item.contains(elemento))?.dataset.id);
  sugestoes.replaceChildren(...daVez.map(criarSugestao));
  if (emFoco) (sugestaoDaObra(emFoco) ?? verOutras).focus({ preventScroll: true });
  if (aoFechar) origemDetalhes = sugestaoDaObra(aoFechar) ?? origemDetalhes;
}

function mostrarOutrasSugestoes() {
  primeiraSugestao = (primeiraSugestao + sugestoesPorVez) % filaDeLeitura(catalogo).length;
  mostrarSugestoes();
  sugestoes.scrollLeft = 0;
}

/** @param {Record<string, any>} manga @returns {string[]} grupo no "Quero ler" e, se houver, tempo e tamanho ou até onde a pessoa já leu */
function descreverSugestao(manga) {
  const unidade = unidadesProgresso.toReversed().find((nome) => totalParaCalculo(manga, nome) !== null);
  const tamanho = dadosDeProgresso(manga).registro || unidade && contarUnidades(totalParaCalculo(manga, unidade), unidade);
  const dados = [horasMaximasEstimadas(manga.tempo) && manga.tempo.trim(), tamanho].filter(Boolean).join(" · ");
  return [situacaoAtual(manga), dados].filter(Boolean);
}

/** @param {Record<string, any>} manga @returns {HTMLLIElement} */
function criarSugestao(manga) {
  const item = document.createElement("li");
  item.dataset.id = manga.id;
  // A obra pode ter sido editada sem que nada mudasse na faixa; por isso, vale a que está no catálogo agora.
  const abrir = criarBotao("", () => abrirDetalhes(catalogo.find(({ id }) => id === manga.id), abrir), "sugestao");
  const texto = criarTexto("span", "", "texto-sugestao");
  texto.append(criarTexto("span", manga.titulo, "titulo-entrada"), ...descreverSugestao(manga).map((linha) => criarTexto("span", linha)));
  abrir.append(miniaturaDaObra(manga), texto);
  item.append(abrir);
  return item;
}

/** @param {string} id @returns {HTMLElement | undefined} botão da obra em "O que ler agora", se ela estiver à vista ali */
function sugestaoDaObra(id) {
  return [...sugestoes.children].find((item) => item.dataset.id === id)?.firstElementChild;
}

/** @param {Record<string, any>} manga em leitura ou recém-terminada pelo próprio cartão @returns {HTMLLIElement} */
function criarCartaoLeitura(manga) {
  const item = document.createElement("li");
  item.className = "leitura-atual";
  item.dataset.id = manga.id;
  const abrir = criarBotao(manga.titulo, () => abrirDetalhes(manga, abrir), "titulo-entrada");
  const ficha = criarTexto("div", "", "ficha-leitura");
  ficha.append(criarBotaoEditar(manga, "editar-atalho"));
  const estado = criarTexto("p", "", "estado-leitura");
  estado.setAttribute("role", "status");
  item.append(miniaturaDaObra(manga), abrir, ficha, estado);
  preencherCartao(item, manga);
  return item;
}

/** @param {string} id @returns {HTMLElement | undefined} cartão da obra em "Continuar lendo" */
function cartaoDaObra(id) {
  return [...leiturasAtuais.children].find((item) => item.dataset.id === id);
}

/**
 * Escreve no cartão o que depende dos totais. Serve também para atualizá-lo.
 * @param {HTMLElement} item @param {Record<string, any>} manga
 */
function preencherCartao(item, manga) {
  for (const antigo of item.querySelectorAll(".resumo-progresso, progress, .restante-atual")) antigo.remove();
  const ficha = item.querySelector(".ficha-leitura");
  refazerPassos(ficha, criarPassos(manga), item.querySelector(".titulo-entrada"));
  const barra = barraProgresso(dadosDeProgresso(manga).percentual);
  ficha.prepend(resumoProgresso(manga, false), ...(barra ? [barra] : []));
  const restante = criarRestanteDaLeitura(manga);
  if (restante) item.append(restante);
}

/** @param {Record<string, any>} manga @param {string} [classe] @returns {HTMLButtonElement} achado por [data-editar] para receber o foco de volta */
function criarBotaoEditar(manga, classe) {
  // Na obra recém-terminada, ele surge onde estava "Terminei"; um toque duplo não pode abrir a janela.
  const botao = criarBotao("Editar", ignorarToqueSeguido((evento) => janelaEditar.abrir(manga.id, evento.currentTarget)), classe);
  botao.dataset.editar = "";
  // São vários na mesma tela; o leitor de tela precisa dizer de qual obra é cada um.
  botao.setAttribute("aria-label", `Editar ${manga.titulo}`);
  return botao;
}

/**
 * Bloco do cartão com o que falta ler e o tempo estimado.
 * @param {Record<string, any>} manga @returns {HTMLElement | null} nulo sem progresso registrado
 */
function criarRestanteDaLeitura(manga) {
  const { quantidades, tempos, marcaDoTotal, revisarTempo } = restanteDaLeitura(manga);
  if (!quantidades.length) return null;
  const bloco = criarTexto("div", "", "restante-atual");
  for (const [linhas, marca] of [[quantidades, marcaDoTotal], [tempos, revisarTempo && "a revisar"]]) {
    if (!linhas.length) continue;
    const grupo = document.createElement("div");
    grupo.append(...linhas.map((linha, indice) => criarTextoComMarca("p", linha, indice ? "" : marca)));
    bloco.append(grupo);
  }
  return bloco;
}

function criarBotao(texto, acao, classe) {
  const botao = criarTexto("button", texto, classe);
  botao.type = "button";
  botao.addEventListener("click", acao);
  return botao;
}

/**
 * O que a coleção e a conferência dizem da publicação. Se discordam, valem as duas respostas, e a pessoa escolhe.
 * @param {Record<string, any>} manga @returns {{podeCrescer: boolean, podeTerminar: boolean}}
 */
function publicacaoParaLeitura(manga) {
  const naColecao = ["ongoing", "hiatus"].includes(classificarPublicacao(manga.publicacao));
  const completa = manga.conferencia?.contagens.completa;
  return { podeCrescer: naColecao || completa === false, podeTerminar: !naColecao || completa === true };
}

/**
 * Unidades do "+1": a registrada ou, no começo da leitura, as duas. Só a obra que ainda pode crescer passa do total.
 * @param {Record<string, any>} manga @returns {string[]} vazia quando não há próxima unidade inteira
 */
function unidadesParaAvancar(manga) {
  const { progresso } = manga;
  const situacao = situacaoAtual(manga);
  if (situacao === "Já li") return [];
  if (!progresso) return situacao === "Lendo" ? unidadesProgresso : [];
  const lido = Number(progresso.valor);
  const { total } = dadosDeProgresso(manga);
  if (!Number.isSafeInteger(lido) || lido >= Number.MAX_SAFE_INTEGER) return [];
  return total === null || lido < total || publicacaoParaLeitura(manga).podeCrescer ? [progresso.unidade] : [];
}

/**
 * Próximos passos da leitura. O azul fica no "+1" e, sem ele, no passo que sobra.
 * @param {Record<string, any>} manga
 * @param {boolean} [nosDetalhes] neles, "Terminei" não espera o total, que pode ser desconhecido
 * @returns {HTMLButtonElement[]}
 */
function criarPassos(manga, nosDetalhes = false) {
  const situacao = situacaoAtual(manga);
  if (situacao === "Já li") return [];
  const unidades = unidadesParaAvancar(manga);
  const passos = unidades.map((unidade) => criarAvanco(manga, unidade));
  const classe = unidades.length ? "" : "passo-principal";
  if (situacao !== "Lendo") return [...passos, criarComeco(manga, classe)];
  const { total } = dadosDeProgresso(manga);
  const chegouAoTotal = total !== null && Number(manga.progresso.valor) >= total;
  if (publicacaoParaLeitura(manga).podeTerminar && (nosDetalhes || chegouAoTotal)) passos.push(criarFim(manga, classe));
  return passos;
}

/**
 * Atualiza os botões de passo já na tela. O que está com o foco só é trocado se os passos mudaram, para não perder um toque no meio.
 * @param {HTMLElement} lugar @param {HTMLButtonElement[]} novos
 * @param {HTMLElement} titulo recebe o foco se o botão em uso deixou de valer; "Terminei" não o recebe, porque um toque a mais concluiria a obra
 */
function refazerPassos(lugar, novos, titulo) {
  const antigos = [...lugar.querySelectorAll("[data-passo]")];
  const emFoco = antigos.find((botao) => botao === document.activeElement);
  if (emFoco && antigos.map((botao) => botao.textContent).join() === novos.map((botao) => botao.textContent).join()) return;
  for (const botao of antigos) botao.remove();
  lugar.prepend(...novos);
  if (emFoco) (novos.find((botao) => botao.textContent === emFoco.textContent) ?? titulo).focus({ preventScroll: true });
}

/** @param {Record<string, any>} manga @param {string} unidade @returns {HTMLButtonElement} botão "+1" */
function criarAvanco(manga, unidade) {
  const { progresso } = manga;
  return criarBotaoDePasso("avancar", unidade === "capitulo" ? "+1 capítulo" : "+1 volume", (evento) => registrarPasso(manga, evento, (atual) => {
    const recente = atual.progresso;
    if (situacaoAtual(atual) === "Já li" || recente?.unidade !== progresso?.unidade || recente?.valor !== progresso?.valor) {
      throw new Error("O progresso mudou. Abra Editar para ver o atual.");
    }
    if (recente && !unidadesParaAvancar(atual).length) throw new Error("O progresso já alcançou o total informado.");
    atual.progresso = { ...recente, unidade, valor: String(Number(recente?.valor ?? 0) + 1) };
  }, () => "Progresso salvo."), "passo-principal", !!progresso);
}

/** @param {Record<string, any>} manga @param {string} classe @returns {HTMLButtonElement} uma data de início já registrada é mantida */
function criarComeco(manga, classe) {
  return criarBotaoDePasso("comecar", "Começar a ler", (evento) => registrarPasso(manga, evento, (atual) => {
    conferirSituacao(atual, manga);
    atual.situacaoPessoal = "Lendo";
    if (!dataInicio(atual)) atual.inicioPessoal = dataDeHoje();
  }, (obra) => `Lendo desde ${exibirData(dataInicio(obra))}.`), classe);
}

/** @param {Record<string, any>} manga @param {string} classe @returns {HTMLButtonElement} */
function criarFim(manga, classe) {
  return criarBotaoDePasso("terminar", "Terminei", (evento) => registrarPasso(manga, evento, (atual) => {
    conferirSituacao(atual, manga);
    atual.situacaoPessoal = "Já li";
    atual.conclusaoPessoal = dataDeHoje();
  }, (obra) => `Lido em ${exibirData(dataConclusao(obra))}.`), classe);
}

/**
 * @param {string} passo @param {string} texto @param {(evento: MouseEvent) => void} acao @param {string} classe
 * @param {boolean} [aceitaSeguidos] veja ignorarToqueSeguido @returns {HTMLButtonElement}
 */
function criarBotaoDePasso(passo, texto, acao, classe, aceitaSeguidos = false) {
  const botao = criarBotao(texto, ignorarToqueSeguido(acao, aceitaSeguidos), classe);
  botao.dataset.passo = passo;
  return botao;
}

/**
 * Um passo troca os botões de lugar: "Terminei" aparece onde estava o "+1", e "Desfazer", onde estava "Terminei". Por isso
 * o botão ignora o toque a menos de meio segundo do anterior ou da hora em que ele surgiu: era para o botão de antes.
 * A contagem de cliques do navegador (`detail`) não serve, porque no celular pode voltar a 1 no meio de uma sequência.
 * @param {(evento: MouseEvent) => void} acao
 * @param {boolean} [aceitaSeguidos] só no "+1" de quem já tem progresso, para avançar vários capítulos.
 *   Ele ignora apenas o segundo toque de quem acabou de abrir os detalhes.
 * @returns {(evento: MouseEvent) => void} ação para um botão criado agora
 */
function ignorarToqueSeguido(acao, aceitaSeguidos = false) {
  const surgiu = performance.now();
  return (evento) => {
    const anteriores = aceitaSeguidos ? [abertosEm] : [ultimoToque, surgiu];
    const seguido = anteriores.some((antes) => Math.abs(evento.timeStamp - antes) < 500);
    ultimoToque = evento.timeStamp;
    if (!seguido) acao(evento);
  };
}

/** Recusa o passo de uma tela desatualizada. @param {Record<string, any>} atual obra salva @param {Record<string, any>} manga obra da tela */
function conferirSituacao(atual, manga) {
  if (situacaoAtual(atual) !== situacaoAtual(manga)) throw new Error("A situação mudou em outra aba. Reabra a página para atualizar.");
}

/** @param {Record<string, any>} obra @returns {Record<string, any>} só os campos que ela tem, para "Desfazer" devolver também a ausência */
function copiarLeitura(obra) {
  return Object.fromEntries(camposDaLeitura.filter((campo) => Object.hasOwn(obra, campo)).map((campo) => [campo, obra[campo]]));
}

/**
 * Grava um passo da leitura e avisa no lugar em que o botão foi usado, com "Desfazer" enquanto o aviso estiver à vista.
 * @param {Record<string, any>} manga @param {Event} evento clique no botão do passo
 * @param {(atual: Record<string, any>) => void} editar altera a obra salva ou lança o motivo da recusa
 * @param {(obra: Record<string, any>) => string} descrever aviso depois de salvar
 * @param {boolean} [podeDesfazer]
 */
function registrarPasso(manga, evento, editar, descrever, podeDesfazer = true) {
  const botao = evento.currentTarget;
  try {
    /** @type {Record<string, any>} */
    let antes = {};
    const obra = editarObraSalva(manga.id, (atual) => {
      antes = copiarLeitura(atual);
      editar(atual);
    });
    mostrarMudanca(obra, detalhesObra.contains(botao), descrever(obra), podeDesfazer ? () => criarDesfazer(obra, antes) : null);
  } catch (falha) {
    const aviso = avisarNoLugar(botao, falha.message);
    // "Desfazer" fica dentro do aviso: sem isto, a falha o apagaria, e não daria para tentar de novo.
    if (botao.dataset.passo === "desfazer") {
      aviso.append(" ", botao);
      botao.focus({ preventScroll: true });
    }
  }
}

/**
 * Mostra uma obra já gravada e avisa no lugar em que o botão foi usado, o cartão ou os detalhes.
 * @param {Record<string, any>} obra @param {boolean} nosDetalhes @param {string} aviso
 * @param {(() => HTMLButtonElement) | null} criarVolta cria o "Desfazer" que acompanha o aviso
 * @param {string} [destino] seletor do botão que recebe o foco
 */
function mostrarMudanca(obra, nosDetalhes, aviso, criarVolta, destino = "[data-passo=avancar]") {
  atualizarObraVisivel(obra, !nosDetalhes);
  if (obraAberta?.id === obra.id) renderizarDetalhes();
  const cartao = nosDetalhes ? null : cartaoDaObra(obra.id);
  mensagemLeitura.textContent = cartao ? "" : `${aviso.split(". ")[0].replace(/\.$/, "")}: ${obra.titulo}.`;
  const lugar = nosDetalhes ? detalhesObra : cartao;
  const estado = lugar?.querySelector(".estado-leitura, [data-estado-detalhes]");
  // Sem o cartão, ou com os detalhes já fechados, fica o resumo no catálogo.
  if (!estado) return;
  estado.textContent = aviso;
  if (criarVolta) estado.append(" ", criarVolta());
  // O lugar foi refeito, então o leitor de tela recebe o aviso junto com o foco. "Terminei" não o recebe: um toque a mais concluiria a obra.
  const foco = lugar.querySelector(destino) ?? lugar.querySelector(nosDetalhes ? "h2" : "button");
  foco.ariaDescribedByElements = [estado];
  foco.focus({ preventScroll: true });
}

/** @param {HTMLElement} botao de um cartão ou dos detalhes @param {string} texto @returns {HTMLElement} aviso do lugar em que o botão está */
function avisarNoLugar(botao, texto) {
  const aviso = botao.closest(".leitura-atual")?.querySelector(".estado-leitura")
    ?? detalhesObra.querySelector("[data-estado-detalhes]");
  mensagemLeitura.textContent = "";
  aviso.textContent = texto;
  return aviso;
}

/**
 * @param {Record<string, any>} obra como o passo a gravou @param {Record<string, any>} antes leitura anterior ao passo
 * @returns {HTMLButtonElement} volta só esse passo, e só se nada mudou depois dele
 */
function criarDesfazer(obra, antes) {
  const depois = JSON.stringify(copiarLeitura(obra));
  return criarBotaoDePasso("desfazer", "Desfazer", (evento) => registrarPasso(obra, evento, (atual) => {
    if (JSON.stringify(copiarLeitura(atual)) !== depois) throw new Error("A leitura mudou depois deste passo. Nada foi desfeito.");
    for (const campo of camposDaLeitura) delete atual[campo];
    Object.assign(atual, antes);
  }, () => "Passo desfeito.", false), "desfazer");
}

/**
 * Volta uma edição inteira, e só se nada do que ela mudou foi alterado depois.
 * @param {Record<string, any>} obra como Editar a gravou @param {Record<string, any>} antes a obra toda, antes disso
 * @returns {HTMLButtonElement}
 */
function criarDesfazerEdicao(obra, antes) {
  // A tela usa este mesmo objeto e o altera quando chega uma conferência, uma escolha ou uma capa; a comparação precisa do que foi gravado.
  const depois = structuredClone(obra);
  const igual = (a, b, campo) => JSON.stringify(a[campo]) === JSON.stringify(b[campo]);
  const mudados = [...camposDaLeitura, ...camposDaObra].filter((campo) => !igual(depois, antes, campo));
  return criarBotaoDePasso("desfazer", "Desfazer", (evento) => registrarPasso(obra, evento, (atual) => {
    if (!mudados.every((campo) => igual(atual, depois, campo))) throw new Error("A obra mudou depois desta edição. Nada foi desfeito.");
    // A conferência que chegou depois continua valendo, menos se for do título que está saindo.
    const voltaConferencia = mudados.includes("titulo") || igual(atual, depois, "conferencia");
    const campos = [...mudados, ...(voltaConferencia ? ["conferencia", "numerosDigitados"] : []), ...(mudados.includes("titulo") ? ["ficha"] : [])];
    for (const campo of campos) {
      if (Object.hasOwn(antes, campo)) atual[campo] = antes[campo];
      else delete atual[campo];
    }
    if (voltaConferencia) return;
    const daPessoa = numerosDaPessoa(antes);
    for (const unidade of unidadesProgresso) if (mudados.includes(campoDaUnidade(unidade))) decidirDeNovo(atual, unidade, daPessoa.includes(unidade));
  }, () => "Alterações desfeitas.", false), "desfazer");
}

function editarObraSalva(id, editar) {
  const colecao = lerColecaoSalva();
  const obra = colecao?.mangas.find((item) => item.id === id);
  if (!obra) throw new Error("Esta obra não está mais na coleção salva.");
  editar(obra);
  try {
    colecaoSalva = gravarColecao(colecao);
  } catch {
    throw new Error("Não foi possível salvar. Os dados anteriores foram mantidos.");
  }
  return obra;
}

/** @param {Record<string, any>} obra já gravada @param {boolean} [peloCartao] se a mudança veio de um botão do cartão, ele fica até com a obra terminada */
function atualizarObraVisivel(obra, peloCartao = false) {
  const outroTitulo = catalogo.some((item) => item.id === obra.id && item.titulo !== obra.titulo);
  catalogo = catalogo.map((item) => item.id === obra.id ? obra : item);
  if (obraAberta?.id === obra.id) obraAberta = obra;
  const entrada = [...titulos.children].find((item) => item.dataset.id === obra.id);
  let manterAltura = () => {};
  if (entrada) {
    const nova = criarEntradaCatalogo(obra, catalogo.indexOf(obra));
    if (entrada.contains(origemDetalhes)) {
      origemDetalhes = nova.firstElementChild;
      // Com outra nota, título ou tempo, a obra pode mudar de lugar no catálogo; a página acompanha quem a abriu por ali.
      const altura = entrada.getBoundingClientRect().top;
      if (!abertosPelaLeitura && !entrada.hidden) manterAltura = () => { if (!nova.hidden) levarAAltura(nova, altura); };
    }
    entrada.replaceWith(nova);
    ordenarCatalogo();
  }
  atualizarResumo();
  atualizarCatalogo();
  seletorDeCapa.atualizarPendencias();
  if (outroTitulo) conferidor.refazer(obra.id);
  else conferidor.atualizar();
  // Os outros cartões só são refeitos quando uma obra entra ou sai: se mudassem de lugar, um segundo toque cairia em outra obra.
  const cartao = cartaoDaObra(obra.id);
  const lendo = situacaoAtual(obra) === "Lendo";
  if (cartao && (lendo || peloCartao)) cartao.replaceWith(criarCartaoLeitura(obra));
  else if (cartao || lendo) mostrarLeiturasAtuais();
  mostrarSugestoes();
  atualizarFundo();
  manterAltura();
  if (abertosPelaLeitura && obraAberta?.id === obra.id) {
    origemDetalhes = cartaoDaObra(obra.id)?.querySelector(".titulo-entrada") ?? sugestaoDaObra(obra.id)
      ?? [...titulos.children].find((item) => item.dataset.id === obra.id)?.firstElementChild;
  }
}

/**
 * Mostra uma capa achada em segundo plano. Só a imagem é trocada, porque a pessoa pode estar usando os botões ou digitando.
 * @param {string} id @param {Record<string, any>} edicao capa já gravada na obra
 */
function atualizarCapaVisivel(id, edicao) {
  const manga = catalogo.find((item) => item.id === id);
  // Os botões da tela guardam este mesmo objeto; por isso ele é alterado, e não trocado.
  aplicarCapaEscolhida(manga, edicao);
  const entrada = [...titulos.children].find((item) => item.dataset.id === id);
  for (const lugar of [entrada, cartaoDaObra(id), obraAberta?.id === id && detalhesObra]) {
    if (lugar) lugar.querySelector(".miniatura").replaceWith(miniaturaDaObra(manga));
  }
  mostrarSugestoes();
  seletorDeCapa.atualizarPendencias();
  atualizarFundo();
}

function abrirDetalhes(manga, origem) {
  obraAberta = manga;
  resumoAberto = null;
  origemDetalhes = origem;
  abertosPelaLeitura = !!(origem.closest(".leitura-atual") || origem.closest("#sugestoes"));
  abertosEmJanela = !origem.closest("#titulos");
  abertosEm = performance.now();
  for (const entrada of titulos.children) {
    entrada.firstElementChild.setAttribute("aria-expanded", String(catalogoEditavel ? entrada.dataset.id === manga.id : entrada.contains(origem)));
  }
  renderizarDetalhes();
  // Com os detalhes ao lado, a grade tem menos colunas, e a capa usada iria para outra linha, às vezes fora da tela.
  const altura = origem.getBoundingClientRect().top;
  posicionarDetalhes();
  levarAAltura(origem, altura);
  alturasAoAbrir = [altura, origem.getBoundingClientRect().top];
  detalhesObra.querySelector("h2").focus({ preventScroll: true });
}

/** Rola a página até o elemento ficar nessa altura da tela. @param {HTMLElement} elemento @param {number} altura */
function levarAAltura(elemento, altura) {
  const deslocou = elemento.getBoundingClientRect().top - altura;
  if (deslocou) scrollBy({ top: deslocou, behavior: "instant" });
}

/** O painel lateral só está à vista no catálogo; de outro lugar, os detalhes abrem em janela também no computador, sem rolar a página. */
function posicionarDetalhes() {
  const emJanela = telaCompacta.matches || abertosEmJanela;
  detalhesDesktop.hidden = !obraAberta || emJanela;
  if (!obraAberta) return;
  if (emJanela) {
    detalhesCelular.append(detalhesObra);
    if (!detalhesCelular.open) janelaEditar.continuarNaFrente(() => detalhesCelular.showModal());
  } else {
    detalhesDesktop.append(detalhesObra);
    if (detalhesCelular.open) detalhesCelular.close();
  }
}

function fecharDetalhes(restaurarFoco = true) {
  const origem = restaurarFoco && origemDetalhes?.isConnected && !origemDetalhes.closest("[hidden]") ? origemDetalhes : null;
  const altura = origem?.getBoundingClientRect().top;
  const [antesDeAbrir, aberta] = alturasAoAbrir;
  obraAberta = null;
  if (detalhesCelular.open) detalhesCelular.close();
  detalhesDesktop.hidden = true;
  // Quem não rolou a página volta ao ponto exato de antes; quem rolou continua onde está.
  if (origem) levarAAltura(origem, altura === aberta ? antesDeAbrir : altura);
  detalhesDesktop.append(detalhesObra);
  detalhesObra.replaceChildren();
  for (const botao of titulos.querySelectorAll('[aria-expanded="true"]')) botao.setAttribute("aria-expanded", "false");
  if (restaurarFoco) (origem ?? buscaTitulo).focus({ preventScroll: true });
  origemDetalhes = null;
}

function renderizarDetalhes() {
  const manga = obraAberta;
  if (!manga) return;
  const cabecalho = document.createElement("header");
  const titulo = criarTexto("h2", manga.titulo);
  titulo.id = "titulo-detalhes";
  titulo.tabIndex = -1;
  const voltar = criarBotao(abertosPelaLeitura ? "Voltar às leituras" : "Voltar ao catálogo", () => fecharDetalhes(), "voltar-detalhes");
  const ficha = criarTexto("div", "", "ficha-manga");
  const estado = criarTexto("p", "", "estado-detalhes");
  estado.dataset.estadoDetalhes = "";
  estado.setAttribute("role", "status");
  const leitor = document.createElement("div");
  leitor.append(titulo, seloLeitura(manga));
  if (manga.nota != null) leitor.append(criarTexto("p", `Minha nota: ${escreverNota(manga.nota)}`, "nota-obra"));
  leitor.append(criarTexto("div", "", "restante-leitura"));
  ficha.append(miniaturaDaObra(manga), leitor);
  cabecalho.append(voltar, ficha);
  const passos = criarTexto("div", "", "acoes-dialogo passos-detalhes");
  if (catalogoEditavel) passos.append(...criarPassos(manga, true), criarBotaoEditar(manga));
  // O aviso e o que falta ler vêm depois dos botões: mudam de altura e empurrariam o "+1" entre um toque e outro.
  const anotacoes = manga.anotacoes ? [criarTexto("div", "", "anotacoes")] : [];
  anotacoes[0]?.append(criarTexto("h3", "Minhas anotações"), criarTexto("p", manga.anotacoes));
  detalhesObra.replaceChildren(cabecalho, passos, estado, criarTexto("div", "", "falta-ler"), ...anotacoes, criarDadosDaObra(manga));
  mostrarRestante(manga);

  const capaLocal = localizarCapa(manga.titulo);
  if (!manga.capa && capaLocal?.revisao) detalhesObra.append(criarTexto("p", capaLocal.revisao, "capa-revisao"));
  if (manga.edicaoCapa && /^https:\/\/openlibrary\.org\/books\/OL\d+M$/.test(manga.edicaoCapa.fonte)) {
    const link = criarTexto("a", `Capa · ${manga.edicaoCapa.rotulo}`, "generos");
    link.href = manga.edicaoCapa.fonte;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    detalhesObra.append(link);
  }
  if (manga.fonteCadastro) detalhesObra.append(criarTexto("p", descreverConsultaManga(manga.fonteCadastro), "generos"));
  if (catalogoEditavel) {
    const acoes = criarTexto("div", "", "acoes-dialogo");
    acoes.append(criarBotao(manga.capa || capaLocal?.arquivo ? "Trocar capa" : "Escolher capa", () => seletorDeCapa.abrir(manga)));
    const remocao = criarTexto("div", "", "remocao");
    remocao.append(criarBotao("Remover mangá", () => pedirRemocao(manga)));
    detalhesObra.append(acoes, remocao);
  }
}

/**
 * Trecho dos detalhes que a conferência atualiza sozinho, sem refazer os editores.
 * @param {Record<string, any>} manga @returns {HTMLElement}
 */
function criarDadosDaObra(manga) {
  const bloco = criarTexto("div", "", "dados-obra");
  if (catalogoEditavel) bloco.append(...contagensARevisar(manga).map((unidade) => criarRevisaoDoTotal(manga, unidade)));
  if (manga.ficha?.resumo) bloco.append(criarResumoDaObra(manga));
  const publicacao = publicacoes[classificarPublicacao(manga.publicacao)]?.rotulo;
  const metadados = [
    ...linhasDaFicha(manga), ["Publicação", publicacao], ...linhasDasContagens(manga),
    ["Gênero", manga.generos], ["Tempo total estimado", manga.tempo],
    ["Início da leitura", dataInicio(manga) && exibirData(dataInicio(manga))],
    ["Conclusão", dataConclusao(manga) && exibirData(dataConclusao(manga))],
  ].filter(([, valor]) => valor);
  const textosDaPlanilha = [["Início na planilha", manga.inicio], ["Conclusão na planilha", manga.conclusao]]
    .filter(([, valor]) => typeof valor === "string" && valor.trim() && !dataIso(valor));
  if (metadados.length || textosDaPlanilha.length) {
    const fichaTecnica = document.createElement("dl");
    fichaTecnica.className = "metadados-obra";
    for (const [nome, valor, marca] of [...metadados, ...textosDaPlanilha]) {
      fichaTecnica.append(criarTexto("dt", nome), criarTextoComMarca("dd", valor, marca));
    }
    bloco.append(criarTexto("h3", "Sobre a obra"), fichaTecnica);
  }
  if (manga.conferencia) bloco.append(criarFonteDasContagens(manga.conferencia));
  return bloco;
}

/** @param {Record<string, any>} manga @returns {string[][]} rótulo e valor de quem fez a obra e de onde ela saiu; vazia sem ficha */
function linhasDaFicha({ ficha }) {
  if (!ficha) return [];
  const { autores, arte, revistas } = ficha;
  return [
    [autores.length > 1 ? "Autores" : "Autor", autores.join(", ")], ["Arte", arte.join(", ")],
    [revistas.length > 1 ? "Revistas" : "Revista", revistas.join(", ")],
  ];
}

/**
 * Resumo da obra, encurtado quando é longo, com a origem e, se só houver em inglês, o botão de traduzir.
 * @param {Record<string, any>} manga com resumo na ficha @returns {HTMLElement}
 */
function criarResumoDaObra(manga) {
  const { texto, idioma, pagina, traduzido } = manga.ficha.resumo;
  const bloco = criarTexto("section", "", "resumo-obra");
  const titulo = criarTexto("h3", "Resumo");
  titulo.tabIndex = -1;
  const paragrafo = criarTexto("p", texto);
  paragrafo.lang = idioma === "pt" ? "pt-BR" : "en";
  bloco.append(titulo, paragrafo);
  const acoes = criarTexto("div", "", "acoes-resumo");
  if (texto.length > resumoLongo) {
    const lerMais = criarBotao("", () => {
      resumoAberto = resumoAberto === manga.id ? null : manga.id;
      mostrarTamanho();
    });
    const mostrarTamanho = () => {
      const aberto = resumoAberto === manga.id;
      paragrafo.className = aberto ? "" : "encurtado";
      lerMais.textContent = aberto ? "Ler menos" : "Ler mais";
      lerMais.setAttribute("aria-expanded", String(aberto));
    };
    mostrarTamanho();
    acoes.append(lerMais);
  }
  const andamento = [];
  if (idioma === "en" && tradutorDisponivel && catalogoEditavel) {
    const traduzir = criarBotao("Traduzir resumo", () => traduzirResumo(manga));
    traduzir.dataset.traduzir = "";
    acoes.append(traduzir);
    andamento.push(criarTexto("p", "", "andamento-traducao"));
    andamento[0].setAttribute("role", "status");
  }
  if (acoes.children.length) bloco.append(acoes);
  bloco.append(...andamento, criarFonteDoResumo(pagina, idioma === "en" || traduzido ? "en" : "pt", traduzido));
  mostrarTraducao(manga.id, bloco);
  return bloco;
}

/**
 * Crédito que a licença da Wikipédia pede: a página, a licença e o que foi mudado no texto.
 * @param {string} pagina @param {"pt" | "en"} idioma da Wikipédia @param {boolean} [traduzido] @returns {HTMLElement}
 */
function criarFonteDoResumo(pagina, idioma, traduzido = false) {
  const linha = criarTexto("p", traduzido ? "Tradução automática do seu navegador, pode ter erros. Trecho em inglês da " : idioma === "en" ? "Só há resumo em inglês. Trecho da " : "Trecho da ", "generos");
  const enderecos = [
    [`Wikipédia: ${pagina}`, `https://${idioma}.wikipedia.org/wiki/${encodeURIComponent(pagina.replaceAll(" ", "_"))}`],
    ["CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br"],
  ];
  const [daPagina, daLicenca] = enderecos.map(([texto, endereco]) => {
    const link = criarTexto("a", texto);
    link.href = endereco;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  });
  linha.append(daPagina, " · ", daLicenca);
  return linha;
}

/** Põe na tela o andamento da tradução. @param {string} id da obra @param {HTMLElement | null} [bloco] o do resumo; sem ele, o que está aberto */
function mostrarTraducao(id, bloco = obraAberta?.id === id ? detalhesObra.querySelector(".resumo-obra") : null) {
  const { texto = "", ocupado = false } = traducoes.get(id) ?? {};
  const andamento = bloco?.querySelector(".andamento-traducao");
  if (!andamento) return;
  andamento.textContent = texto;
  // Desativado de verdade, o botão perderia o foco do teclado no meio da tradução.
  bloco.querySelector("[data-traduzir]")?.setAttribute("aria-disabled", String(ocupado));
}

/** @returns {Promise<boolean>} se o navegador tem tradutor próprio do inglês para o português; perguntar não baixa nada */
async function consultarTradutor() {
  try {
    return "Translator" in self && await Translator.availability(idiomasDaTraducao) !== "unavailable";
  } catch {
    return false;
  }
}

/**
 * Traduz o resumo no próprio aparelho e grava o resultado na ficha. No primeiro uso, o navegador baixa o pacote do idioma.
 * @param {Record<string, any>} manga com resumo em inglês
 */
async function traduzirResumo({ id, ficha: { resumo: original } }) {
  if (traducoes.get(id)?.ocupado) return;
  const informar = (texto, ocupado = true) => {
    traducoes.set(id, { texto, ocupado });
    mostrarTraducao(id);
  };
  informar("Preparando o tradutor do navegador…");
  let texto = "";
  try {
    // O navegador só baixa o idioma logo depois de um clique; por isso nada é esperado antes daqui.
    const tradutor = await Translator.create({
      ...idiomasDaTraducao, signal: AbortSignal.timeout(5 * 60 * 1000),
      monitor: (aviso) => aviso.addEventListener("downloadprogress", ({ loaded }) => informar(`Baixando o idioma, só na primeira vez: ${Math.round(loaded * 100)}%.`)),
    });
    try {
      informar("Traduzindo…");
      const partes = [];
      for (const parte of original.texto.split("\n")) partes.push(await tradutor.translate(parte));
      texto = partes.join("\n").trim().slice(0, 5000).toWellFormed();
    } finally {
      tradutor.destroy();
    }
    if (!texto) throw new Error("Tradução vazia.");
  } catch {
    informar("Não foi possível traduzir agora. O texto em inglês continua aqui.", false);
    return;
  }
  let obra;
  try {
    obra = editarObraSalva(id, (atual) => {
      if (atual.ficha?.resumo?.texto !== original.texto) throw new Error("O resumo mudou durante a tradução. Nada foi gravado.");
      atual.ficha.resumo = { texto, idioma: "pt", pagina: original.pagina, traduzido: true };
    });
  } catch (falha) {
    informar(falha.message, false);
    return;
  }
  traducoes.delete(id);
  atualizarFichasVisiveis([obra]);
  if (obraAberta?.id === id) detalhesObra.querySelector("[data-estado-detalhes]").textContent = "Resumo traduzido.";
}

/**
 * Volumes e capítulos dos detalhes: o total em uso, a edição e, se for diferente, o número da coleção.
 * @param {Record<string, any>} manga @returns {string[][]} rótulo, valor e marca
 */
function linhasDasContagens(manga) {
  if (!manga.conferencia) return [["Capítulos", manga.capitulos], ["Volumes", manga.volumes]];
  const { completa, japoneses, americanos, livros } = manga.conferencia.contagens;
  const edicoes = { japonesa: "edição japonesa", americana: "edição americana", reunida: "livros da edição americana" };
  /** @type {string[][]} */
  const linhas = [];
  /** @type {string[][]} */
  const daColecao = [];
  for (const unidade of unidadesProgresso) {
    const campo = campoDaUnidade(unidade);
    const rotulo = unidade === "volume" ? "Volumes" : "Capítulos";
    const total = totalParaCalculo(manga, unidade);
    const { edicao, escolhido } = contagemEmVigor(manga, unidade) ?? {};
    const manual = !!manga.totaisParaCalculo?.[unidade];
    const extras = !manual && unidade === "capitulo" && total === manga.conferencia.contagens.ultimoCapitulo
      ? capitulosExtras(manga.conferencia.contagens) : 0;
    const texto = total === null ? manga[campo]?.trim() || "Sem número" : [
      total + (completa === false && !manual ? " lançados até agora" : "") + (extras ? `, mais ${extras} extras` : ""),
      !manual && edicao && edicoes[edicao],
      manual ? "definido por você" : escolhido && "escolhido por você",
    ].filter(Boolean).join(", ");
    linhas.push([rotulo, texto, marcaDaContagem(manga, unidade)]);
    if (total !== null && manga[campo]?.trim() && inteiroPositivo(manga[campo]) !== total) {
      daColecao.push([`${rotulo} na coleção`, manga[campo]]);
    }
  }
  const emUso = contagemEmVigor(manga, "volume")?.edicao;
  if (livros !== null) {
    linhas.push(["Edição americana", `${livros} livros, que reúnem os volumes 1 a ${americanos}`]);
  } else if (americanos !== null && emUso !== "americana") {
    linhas.push(["Edição americana", `${americanos} de ${japoneses} volumes`]);
  }
  if (emUso === "americana" && japoneses !== americanos) linhas.push(["Edição japonesa", `${japoneses} volumes`]);
  return [...linhas, ...daColecao];
}

/** @param {{consultadaEm: string, contagens: Record<string, any>}} conferencia @returns {HTMLElement} data e origem dos números */
function criarFonteDasContagens({ consultadaEm, contagens }) {
  const linha = criarTexto("p", `Volumes e capítulos consultados em ${new Date(consultadaEm).toLocaleDateString("pt-BR")}`, "generos");
  const daKitsu = contagens.kitsuVolumes !== null || contagens.kitsuCapitulos !== null;
  if (contagens.pagina) {
    const link = criarTexto("a", `Wikipédia: ${contagens.pagina}`);
    link.href = `https://en.wikipedia.org/wiki/${encodeURIComponent(contagens.pagina.replaceAll(" ", "_"))}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    linha.append(" · ", link, daKitsu ? " e Kitsu." : ".");
  } else linha.append(daKitsu ? " · Kitsu. A Wikipédia em inglês não tem a ficha desta obra." : ". As fontes não têm os números desta obra.");
  return linha;
}

/**
 * Pergunta mostrada quando os números não batem ou quando uma proteção impediu a troca.
 * @param {Record<string, any>} manga @param {"volume" | "capitulo"} unidade @returns {HTMLElement}
 */
function criarRevisaoDoTotal(manga, unidade) {
  const naColecao = manga[campoDaUnidade(unidade)]?.trim();
  const opcoes = opcoesDeTotal(manga, unidade);
  const bloco = criarTexto("section", "", "revisao-contagens");
  const titulo = criarTexto("h3", unidade === "volume" ? "Volumes a revisar" : "Capítulos a revisar");
  titulo.tabIndex = -1;
  const lista = document.createElement("ul");
  if (naColecao) lista.append(criarTexto("li", `Na sua coleção: ${naColecao}`));
  lista.append(...numerosDasFontes(manga, unidade).map(({ total, origem }) => criarTexto("li", `${origem}: ${total}`)));
  const erro = criarTexto("p", "");
  erro.setAttribute("role", "alert");
  const acoes = criarTexto("div", "", "acoes-dialogo");
  acoes.append(...opcoes.map(({ total, texto }) => criarBotao(texto, () => {
    erro.textContent = salvarEscolha(manga, unidade, total);
  })));
  let pergunta = "Os números não batem. Qual vale para esta obra?";
  if (!opcoes.length) {
    pergunta = `Seu progresso passou destes números. Se ele estiver certo, corrija os ${unidade === "volume" ? "volumes" : "capítulos"} em Editar.`
      + (manga.conferencia.contagens.completa ? "" : " Com a conferência automática ligada, o app consulta as fontes de novo a partir de amanhã.");
  }
  bloco.append(titulo, criarTexto("p", pergunta), lista, erro, acoes);
  return bloco;
}

/** @param {Record<string, any>} manga @returns {("volume" | "capitulo")[]} unidades que pedem uma escolha da pessoa */
function contagensARevisar(manga) {
  return unidadesProgresso.filter((unidade) => marcaDaContagem(manga, unidade) === "a revisar");
}

/**
 * @param {Record<string, any>} manga @param {"volume" | "capitulo"} unidade
 * @param {number | null} total nulo mantém o número da coleção @returns {string} motivo da falha; vazio quando a escolha foi salva
 */
function salvarEscolha(manga, unidade, total) {
  let obra;
  try {
    obra = editarObraSalva(manga.id, (atual) => escolherTotal(atual, unidade, total));
  } catch (falha) {
    return falha.message;
  }
  atualizarContagensVisiveis([obra]);
  conferidor.atualizar();
  detalhesObra.querySelector("[data-estado-detalhes]").textContent = "Escolha salva.";
  return "";
}

/**
 * Mostra os totais novos sem recriar botões em foco.
 * @param {Record<string, any>[]} obras já gravadas
 */
function atualizarContagensVisiveis(obras) {
  for (const { id, conferencia } of obras) {
    const manga = catalogo.find((item) => item.id && item.id === id);
    if (!manga) continue;
    // Os botões da tela guardam este mesmo objeto; por isso ele é alterado, e não trocado.
    manga.conferencia = conferencia;
    const entrada = [...titulos.children].find((item) => item.dataset.id === id);
    entrada?.querySelector(".resumo-progresso").replaceWith(resumoProgresso(manga));
    const cartao = [...leiturasAtuais.children].find((item) => item.dataset.id === id);
    if (cartao) preencherCartao(cartao, manga);
    if (obraAberta?.id === id) atualizarTotaisNosDetalhes(manga);
  }
  mostrarSugestoes();
}

/** Mostra autor, revista e resumo recém-gravados. @param {Record<string, any>[]} obras já gravadas */
function atualizarFichasVisiveis(obras) {
  for (const { id, ficha } of obras) {
    const manga = catalogo.find((item) => item.id && item.id === id);
    if (!manga) continue;
    // Os botões da tela guardam este mesmo objeto; por isso ele é alterado, e não trocado.
    manga.ficha = ficha;
    if (obraAberta?.id === id) refazerDadosDaObra(manga);
  }
}

/** @param {Record<string, any>} manga a obra aberta nos detalhes */
function atualizarTotaisNosDetalhes(manga) {
  mostrarRestante(manga);
  if (catalogoEditavel) refazerPassos(detalhesObra.querySelector(".passos-detalhes"), criarPassos(manga, true), detalhesObra.querySelector("h2"));
  refazerDadosDaObra(manga);
}

/** Troca só o trecho dos dados, sem perder o foco. @param {Record<string, any>} manga a obra aberta nos detalhes */
function refazerDadosDaObra(manga) {
  const dados = detalhesObra.querySelector(".dados-obra");
  const emFoco = dados.contains(document.activeElement) ? document.activeElement : null;
  const novos = criarDadosDaObra(manga);
  dados.replaceWith(novos);
  if (!emFoco) return;
  // Depois de uma escolha, o botão usado não existe mais; o foco segue para a próxima pergunta. Depois da tradução, vai para o resumo.
  const mesmo = [...novos.querySelectorAll("h3, button, a")].find((item) => item.isEqualNode(emFoco));
  const doResumo = emFoco.closest(".resumo-obra") && novos.querySelector(".resumo-obra h3");
  (mesmo ?? doResumo ?? novos.querySelector(".revisao-contagens h3") ?? detalhesObra.querySelector("h2")).focus({ preventScroll: true });
}

function dataIso(valor) {
  const texto = typeof valor === "string" ? valor.trim() : "";
  const brasileira = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/.exec(texto);
  const iso = brasileira
    ? `${brasileira[3].length === 2 ? "20" : ""}${brasileira[3]}-${brasileira[2].padStart(2, "0")}-${brasileira[1].padStart(2, "0")}`
    : texto;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith("0000")) return "";
  const data = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === iso ? iso : "";
}

function dataInicio(manga) {
  return dataIso(Object.hasOwn(manga, "inicioPessoal") ? manga.inicioPessoal : manga.inicio);
}

/** @param {Record<string, any>} manga @returns {string} a de "Terminei" ou de Editar, até apagada, só vale com a obra em "Lido"; fora disso, a da planilha */
function dataConclusao(manga) {
  const daPessoa = situacaoAtual(manga) === "Já li" && Object.hasOwn(manga, "conclusaoPessoal");
  return dataIso(daPessoa ? manga.conclusaoPessoal : manga.conclusao);
}

/** @param {Date} [agora] @returns {string} data em ISO no fuso do aparelho; à noite, no Brasil, toISOString já daria a de amanhã */
function dataDeHoje(agora = new Date()) {
  return [agora.getFullYear(), agora.getMonth() + 1, agora.getDate()].map((parte) => String(parte).padStart(2, "0")).join("-");
}

function exibirData(iso) {
  return iso ? iso.split("-").reverse().join("/") : "—";
}

/**
 * O que a janela Editar mostra de uma obra, sempre em texto. Serve também para saber se outra aba mudou algo.
 * @param {Record<string, any>} obra @returns {Record<string, string>} um valor para cada campo de rotulosDaEdicao
 */
function valoresParaEditar(obra) {
  const { progresso, totaisParaCalculo: totais } = obra;
  const tempo = obra.tempo ?? "";
  return {
    valor: progresso?.valor.replace(".", ",") ?? "", unidade: progresso?.unidade ?? "capitulo",
    situacao: situacaoAtual(obra), inicio: dataInicio(obra), conclusao: dataConclusao(obra),
    nota: escreverNota(obra.nota), anotacoes: obra.anotacoes ?? "",
    titulo: obra.titulo, generos: obra.generos ?? "", publicacao: publicacoes[classificarPublicacao(obra.publicacao)]?.valor ?? "",
    volumes: obra.volumes ?? "", capitulos: obra.capitulos ?? "",
    tempo: lerFaixaDeHoras(tempo) ? tempo.replace(/\s*h\s*$/i, "").replaceAll(".", ",") : tempo,
    totalVolumes: String(totais?.volume?.total ?? ""), totalCapitulos: String(totais?.capitulo?.total ?? ""),
  };
}

/** @param {unknown} nota @returns {boolean} de 0 a 10, com meio ponto */
function notaValida(nota) {
  return typeof nota === "number" && nota >= 0 && nota <= 10 && Number.isInteger(nota * 2);
}

/** @param {string} texto nota digitada, como "8", "8,5" ou "8.5" @returns {number | null} nulo se não for uma nota */
function lerNota(texto) {
  const limpo = texto.trim().replace(",", ".");
  const nota = /^\d+(\.\d+)?$/.test(limpo) ? Number(limpo) : NaN;
  return notaValida(nota) ? nota : null;
}

/** @param {number | null} [nota] @returns {string} como "8,5"; vazio para a obra sem nota, que não é o mesmo que nota 0 */
function escreverNota(nota) {
  return nota == null ? "" : nota.toLocaleString("pt-BR");
}

/** @param {string} texto horas digitadas, como "20", "2,5", "18–22" ou "18 a 22" @returns {string | null} como a coleção guarda; nulo se não der para ler */
function lerTempoDigitado(texto) {
  const limpo = texto.trim().replace(/\s*h(?:oras?)?$/i, "").replace(/\s+(?:a|até)\s+/i, "–");
  if (!limpo) return "";
  const faixa = lerFaixaDeHoras(`${limpo} h`);
  return faixa && faixa.minimo <= faixa.maximo ? `${limpo} h` : null;
}

/** @param {string} texto @returns {string} "1.150", como o app escreve mil cento e cinquenta, vira "1150"; "12.5" continua doze e meio */
function semPontoDeMilhar(texto) {
  return /^[~≈]?\s*\d{1,3}(?:\.\d{3})+(?:,\d+)?\s*\+?$/.test(texto.trim()) ? texto.replaceAll(".", "") : texto;
}

/**
 * Confere o que foi digitado em Editar e separa só o que mudou. O que a pessoa não tocou fica de fora e, assim, continua idêntico
 * na coleção, mesmo escrito de um jeito que a janela não usaria.
 * @param {Record<string, string>} antes campos ao abrir @param {Record<string, string>} agora
 * @returns {{mudancas: Record<string, any>, alterados: string[], campo?: string, motivo?: string}}
 *   `mudancas` vai para aplicarEdicao; com `motivo`, nada pode ser salvo, e `campo` é onde corrigir
 */
function lerEdicao(antes, agora) {
  // Nas anotações, o recuo da primeira linha é da pessoa; só as sobras do fim não contam.
  const limpar = (campo, texto) => campo === "anotacoes" ? texto.trimEnd() : texto.trim();
  // A data de conclusão só aparece com a obra em "Lido".
  const alterados = Object.keys(rotulosDaEdicao).filter((campo) => limpar(campo, agora[campo]) !== limpar(campo, antes[campo])
    && (campo !== "conclusao" || agora.situacao === "Já li"));
  const mudou = (campo) => alterados.includes(campo);
  const recusar = (campo, motivo) => ({ mudancas: {}, alterados: [], campo, motivo });
  /** @type {Record<string, any>} */
  const mudancas = {};

  const porVolume = agora.unidade === "volume";
  const valor = semPontoDeMilhar(agora.valor).trim().replace(",", ".");
  if (mudou("valor") || mudou("unidade")) {
    if (valor && !progressoValido(agora.unidade, valor)) {
      return recusar("valor", porVolume ? "Informe um volume inteiro maior que zero." : "Informe um capítulo maior que zero, como 12 ou 12,5.");
    }
    if (!valor && antes.valor && mudou("unidade")) {
      return recusar("valor", porVolume ? "Informe o último volume lido ou volte a contar por capítulo." : "Informe o último capítulo lido ou volte a contar por volume.");
    }
    // Em branco, na mesma unidade, tira o progresso.
    if (valor || antes.valor) mudancas.progresso = valor ? { unidade: agora.unidade, valor } : null;
  }
  if (mudou("situacao")) mudancas.situacao = agora.situacao;
  for (const campo of ["inicio", "conclusao"]) {
    if (!mudou(campo)) continue;
    const data = dataIso(agora[campo]);
    if (agora[campo] && !data) return recusar(campo, `Confira a ${rotulosDaEdicao[campo].toLowerCase()}.`);
    mudancas[campo] = data || null;
  }
  if (mudou("nota")) {
    mudancas.nota = lerNota(agora.nota);
    if (agora.nota.trim() && mudancas.nota === null) return recusar("nota", "Informe uma nota de 0 a 10, com meio ponto, como 8 ou 8,5.");
  }
  if (mudou("anotacoes")) mudancas.anotacoes = agora.anotacoes.trimEnd() || null;
  for (const campo of ["titulo", "generos", "publicacao"]) if (mudou(campo)) mudancas[campo] = agora[campo].trim();
  for (const campo of ["volumes", "capitulos"]) if (mudou(campo)) mudancas[campo] = semPontoDeMilhar(agora[campo]).trim();
  if (mudancas.titulo === "") return recusar("titulo", "Informe um título que não esteja vazio.");
  if (mudou("tempo")) {
    mudancas.tempo = lerTempoDigitado(agora.tempo);
    if (mudancas.tempo === null) return recusar("tempo", "Informe o tempo em horas, como 20, 2,5 ou 18–22, com o número menor primeiro.");
  }
  for (const [campo, unidade] of [["totalVolumes", "volume"], ["totalCapitulos", "capitulo"]]) {
    if (!mudou(campo)) continue;
    const total = inteiroPositivo(semPontoDeMilhar(agora[campo]));
    if (agora[campo].trim() && total === null) return recusar(campo, "Informe um total inteiro maior que zero ou deixe em branco.");
    mudancas.totais = { ...mudancas.totais, [unidade]: total };
  }
  return { mudancas, alterados };
}

/** @param {Record<string, any>} obra salva, que será alterada @param {Record<string, any>} mudancas de lerEdicao */
function aplicarEdicao(obra, mudancas) {
  const { progresso, situacao, titulo, totais = {} } = mudancas;
  if (progresso) obra.progresso = { ...obra.progresso, ...progresso };
  else if (progresso === null) delete obra.progresso;
  if (situacao) {
    // Fora de "Lido", a data guardada por "Terminei" é de uma leitura anterior.
    if (situacaoAtual(obra) !== "Já li") delete obra.conclusaoPessoal;
    obra.situacaoPessoal = situacao;
  }
  if (Object.hasOwn(mudancas, "inicio")) obra.inicioPessoal = mudancas.inicio;
  if (Object.hasOwn(mudancas, "conclusao")) obra.conclusaoPessoal = mudancas.conclusao;
  for (const campo of ["nota", "anotacoes"]) {
    if (!Object.hasOwn(mudancas, campo)) continue;
    if (mudancas[campo] === null) delete obra[campo];
    else obra[campo] = mudancas[campo];
  }
  if (titulo) trocarTitulo(obra, titulo);
  for (const campo of ["generos", "publicacao", "volumes", "capitulos", "tempo"]) {
    if (Object.hasOwn(mudancas, campo)) obra[campo] = mudancas[campo];
  }
  for (const [unidade, total] of Object.entries(totais)) definirTotalManual(obra, unidade, total);
  // Por último, porque a decisão depende do progresso e do total manual.
  for (const unidade of unidadesProgresso) if (Object.hasOwn(mudancas, campoDaUnidade(unidade))) valerNumeroDigitado(obra, unidade);
}

/** @param {Record<string, any>} obra @param {string} titulo */
function trocarTitulo(obra, titulo) {
  const capaDoApp = capaPublicadaDoApp(obra.titulo);
  // Com outro título, a capa que vem com o app deixaria de ser achada.
  if (!urlCapaPublicada(obra.capa) && capaDoApp && !localizarCapa(titulo)?.arquivo) aplicarCapaEscolhida(obra, capaDoApp);
  obra.titulo = titulo;
  // As contagens foram consultadas pelo título antigo; sem elas, a obra volta para a fila da conferência. O número que é decisão
  // da pessoa continua valendo quando o título novo for conferido.
  const daPessoa = numerosDaPessoa(obra);
  delete obra.conferencia;
  // A ficha veio da página do título antigo e volta com a conferência.
  delete obra.ficha;
  guardarNumerosDigitados(obra, daPessoa);
}

/**
 * @param {Record<string, any>} atual obra salva @param {Record<string, string>} aoAbrir valoresParaEditar de quando a janela abriu
 * @param {Record<string, any>} mudancas @param {string[]} alterados os dois de lerEdicao
 * @returns {string | undefined} primeiro campo que outra aba mudou e que esta edição apagaria
 */
function campoEmConflito(atual, aoAbrir, mudancas, alterados) {
  const gravado = valoresParaEditar(atual);
  const editada = structuredClone(atual);
  aplicarEdicao(editada, mudancas);
  const depois = valoresParaEditar(editada);
  // O número não vale sem a unidade, nem a data de conclusão sem a situação.
  const juntos = { valor: ["valor", "unidade"], unidade: ["valor", "unidade"], conclusao: ["situacao", "conclusao"] };
  return alterados.flatMap((campo) => juntos[campo] ?? [campo])
    .find((campo) => gravado[campo] !== aoAbrir[campo] && !(alterados.includes(campo) && gravado[campo] === depois[campo]));
}

/**
 * Minutos por capítulo que os campos de Editar dão. Se só os capítulos mudaram, sugere o tempo que mantém o ritmo de antes.
 * @param {Record<string, string>} antes campos ao abrir @param {Record<string, string>} agora
 * @param {boolean} sugerir falso quando a própria pessoa já escreveu o tempo
 * @returns {{texto: string, sugestao: string}} vazios quando não há o que dizer
 */
function descreverRitmo(antes, agora, sugerir) {
  const ler = ({ tempo, capitulos }) => {
    const faixa = lerFaixaDeHoras(lerTempoDigitado(tempo) ?? "");
    const quantidade = capitulosDaColecao({ capitulos: semPontoDeMilhar(capitulos) });
    return faixa?.maximo && quantidade ? { ...faixa, quantidade } : null;
  };
  const escrever = ({ minimo, maximo, quantidade }) => faixaDeTempo(minimo * 60 / quantidade, maximo * 60 / quantidade);
  const [base, atual] = [ler(antes), ler(agora)];
  if (!atual) return { texto: "", sugestao: "" };
  const vezes = base && atual.quantidade / base.quantidade;
  const proporcional = vezes === 1 ? antes.tempo : vezes ? escreverHoras(base.minimo * vezes, base.maximo * vezes) : "";
  const sugestao = sugerir && proporcional !== agora.tempo ? proporcional : "";
  const estranho = motivoParaRevisarTempo({ tempo: lerTempoDigitado(agora.tempo), capitulos: semPontoDeMilhar(agora.capitulos) });
  return {
    texto: `Dá ${escrever(atual)} por capítulo${sugestao ? `; antes, ${escrever(base)}` : ""}.${estranho ? " O esperado é de 1 a 60 min." : ""}`,
    sugestao,
  };
}

/** @param {number} minimo @param {number} maximo @returns {string} horas arredondadas para o campo de Editar, como "2,5" ou "31–38" */
function escreverHoras(minimo, maximo) {
  const casas = maximo >= 10 ? 0 : maximo >= 1 ? 1 : 2;
  const [de, ate] = [minimo, maximo].map((horas) => horas.toLocaleString("pt-BR", { maximumFractionDigits: casas, useGrouping: false }));
  return de === ate ? ate : `${de}–${ate}`;
}

/** @param {Record<string, any>} obra @returns {string} totais das contas que não são os números dos campos; vazio quando são os mesmos */
function descreverTotaisEmUso(obra) {
  const outros = ["volume", "capitulo"].flatMap((unidade) => {
    const total = totalParaCalculo(obra, unidade);
    if (total === null || total === inteiroPositivo(obra[campoDaUnidade(unidade)])) return [];
    return [{ texto: contarUnidades(total, unidade), manual: !!obra.totaisParaCalculo?.[unidade] }];
  });
  const listar = (manual) => outros.filter((total) => total.manual === manual).map(({ texto }) => texto).join(" e ");
  const [conferidos, manuais] = [listar(false), listar(true)];
  return [
    conferidos && `As contas usam ${conferidos}, da conferência. Se você mudar o número aqui, vale o seu.`,
    manuais && `As contas usam ${manuais}, de Mais opções.`,
  ].filter(Boolean).join(" ");
}

/** Janela Editar: a leitura e os dados da obra, com um só salvar. Nada é gravado antes dele. */
function configurarEdicao() {
  const dialogo = document.querySelector("#dialog-editar");
  const formulario = document.querySelector("#form-editar");
  const cabecalho = document.querySelector("#titulo-editar");
  const totaisEmUso = document.querySelector("#totais-em-uso");
  const ritmo = document.querySelector("#ritmo-editar");
  const manterRitmo = document.querySelector("#manter-ritmo");
  const maisOpcoes = document.querySelector("#mais-opcoes");
  const erroEditar = document.querySelector("#erro-editar");
  const campos = formulario.elements;
  const nomes = Object.keys(rotulosDaEdicao);
  const lerCampos = () => Object.fromEntries(nomes.map((nome) => [nome, campos[nome].value]));
  let idDaObra = "";
  let nosDetalhes = false;
  /** O que a obra salva tinha ao abrir e o mesmo relido dos campos, que tiram, por exemplo, uma quebra de linha da planilha. */
  let [aoAbrir, mostrado] = [{}, {}];
  /** Tempo que o app pôs no campo; outro valor ali é da pessoa. */
  let tempoDoApp = "";
  let fechadaEm = -1000;

  for (const situacao of situacoesLeitura) campos.situacao.add(new Option(rotuloDaSituacao(situacao), situacao));

  /** Atualiza o que depende dos campos. */
  function atualizar() {
    campos.conclusao.closest("label").hidden = campos.situacao.value !== "Já li";
    const { texto, sugestao } = descreverRitmo(mostrado, lerCampos(), campos.tempo.value === tempoDoApp);
    ritmo.textContent = texto;
    manterRitmo.hidden = !sugestao;
    manterRitmo.dataset.tempo = sugestao;
    manterRitmo.textContent = `Manter o ritmo: ${sugestao} h`;
  }

  function limparErro() {
    for (const nome of nomes) campos[nome].removeAttribute("aria-invalid");
    erroEditar.textContent = "";
  }

  /** @param {string} nome campo a corrigir @param {string} motivo */
  function recusar(nome, motivo) {
    limparErro();
    if (maisOpcoes.contains(campos[nome])) maisOpcoes.open = true;
    campos[nome].setAttribute("aria-invalid", "true");
    erroEditar.textContent = motivo;
    campos[nome].focus();
  }

  function fechar() {
    fechadaEm = performance.now();
    dialogo.close();
  }

  /** @param {Record<string, any>} antes @param {Record<string, any>} obra já gravada @returns {string} com o que saiu junto, para ninguém perder algo sem notar */
  function descreverSalvamento(antes, obra) {
    const outroTitulo = antes.titulo !== obra.titulo;
    return [
      "Alterações salvas.",
      antes.progresso && !obra.progresso && "O progresso foi retirado.",
      outroTitulo && conferidor.ligada() && "A conferência será refeita.",
      outroTitulo && !conferidor.ligada() && antes.conferencia && "A conferência do título antigo saiu.",
    ].filter(Boolean).join(" ");
  }

  formulario.addEventListener("input", () => {
    limparErro();
    atualizar();
  });
  campos.unidade.addEventListener("change", () => {
    // O capítulo 58 não é o volume 58: o número registrado só serve para a unidade dele.
    if (campos.unidade.value !== mostrado.unidade) {
      if (campos.valor.value === mostrado.valor) campos.valor.value = "";
    } else if (!campos.valor.value) campos.valor.value = mostrado.valor;
  });
  manterRitmo.addEventListener("click", () => {
    tempoDoApp = manterRitmo.dataset.tempo;
    campos.tempo.value = tempoDoApp;
    limparErro();
    atualizar();
    campos.tempo.focus();
  });
  document.querySelector("#cancelar-edicao").addEventListener("click", fechar);
  // O segundo clique de um clique duplo em "Salvar alterações" cairia no que está atrás da janela, como um "+1".
  document.addEventListener("click", (evento) => {
    if (Math.abs(evento.timeStamp - fechadaEm) >= 500) return;
    evento.preventDefault();
    evento.stopPropagation();
  }, true);

  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (!dialogo.open) return;
    // Uma data pela metade chega vazia: sem isto, ela apagaria a que está salva. Uma data estranha que já estava lá não impede as outras mudanças.
    const recusada = ["inicio", "conclusao"].find((nome) => {
      const { validity, value } = campos[nome];
      return !campos[nome].closest("[hidden]") && (validity.badInput || (!validity.valid && value !== mostrado[nome]));
    });
    if (recusada) {
      recusar(recusada, `Confira a ${rotulosDaEdicao[recusada].toLowerCase()}: complete dia, mês e ano ou apague o campo.`);
      return;
    }
    const { mudancas, alterados, campo, motivo } = lerEdicao(mostrado, lerCampos());
    if (motivo) {
      recusar(campo, motivo);
      return;
    }
    if (!Object.keys(mudancas).length) {
      fechar();
      return;
    }
    let antes;
    let obra;
    try {
      if (!podeGerenciarColecao()) throw new Error("Há uma importação em andamento. Conclua ou cancele antes de salvar.");
      obra = editarObraSalva(idDaObra, (atual) => {
        const conflito = campoEmConflito(atual, aoAbrir, mudancas, alterados);
        if (conflito) throw new Error(`“${rotulosDaEdicao[conflito]}” mudou em outra aba. Nada foi salvo. Cancele e abra Editar de novo para ver o valor atual.`);
        antes = structuredClone(atual);
        aplicarEdicao(atual, mudancas);
      });
    } catch (falha) {
      erroEditar.textContent = falha.message;
      return;
    }
    fechar();
    mostrarMudanca(obra, nosDetalhes, descreverSalvamento(antes, obra), () => criarDesfazerEdicao(obra, antes), "[data-editar]");
  });

  return {
    /** @param {string} id @param {HTMLElement} botao de um cartão ou dos detalhes, para onde a pessoa volta */
    abrir(id, botao) {
      if (!podeGerenciarColecao()) return;
      let obra;
      try {
        obra = lerColecaoSalva()?.mangas.find((manga) => manga.id === id);
        if (!obra) throw new Error("Esta obra não está mais na coleção salva.");
      } catch (falha) {
        avisarNoLugar(botao, mensagemDeValidacaoDaColecao(falha));
        return;
      }
      idDaObra = id;
      nosDetalhes = detalhesObra.contains(botao);
      aoAbrir = valoresParaEditar(obra);
      for (const nome of nomes) campos[nome].value = aoAbrir[nome];
      mostrado = lerCampos();
      tempoDoApp = mostrado.tempo;
      cabecalho.textContent = `Editar ${obra.titulo}`;
      totaisEmUso.textContent = descreverTotaisEmUso(obra);
      maisOpcoes.open = !!(mostrado.totalVolumes || mostrado.totalCapitulos);
      limparErro();
      atualizar();
      dialogo.showModal();
      dialogo.scrollTop = 0;
      campos.valor.focus();
      campos.valor.select();
    },
    /**
     * Quando a tela estreita, os detalhes passam do painel para uma janela, que cobriria esta. Ela volta para a frente, com o
     * cursor no mesmo campo.
     * @param {() => void} abrirOutra
     */
    continuarNaFrente(abrirOutra) {
      const emUso = document.activeElement;
      const rolagem = dialogo.scrollTop;
      abrirOutra();
      if (!dialogo.open) return;
      dialogo.close();
      dialogo.showModal();
      emUso.focus({ preventScroll: true });
      dialogo.scrollTop = rolagem;
    },
  };
}

/**
 * A versão publicada recusa a coleção sem `tempoMesmoEscopo`. Salvar o mesmo total preserva o valor antigo.
 * @param {Record<string, any>} obra @param {string} unidade @param {number | null} total nulo remove o total manual
 */
function definirTotalManual(obra, unidade, total) {
  const totais = { ...obra.totaisParaCalculo };
  if (total === null) delete totais[unidade];
  else if (totais[unidade]?.total !== total) totais[unidade] = { total, tempoMesmoEscopo: false };
  obra.totaisParaCalculo = totais;
}

function progressoValido(unidade, valor) {
  if (!unidadesProgresso.includes(unidade) || typeof valor !== "string") return false;
  const formato = unidade === "volume" ? /^\d+$/ : /^\d+(\.\d+)?$/;
  return formato.test(valor) && Number(valor) > 0 && Number(valor) <= Number.MAX_SAFE_INTEGER;
}

/**
 * Total exato da unidade: o manual, o conferido nas fontes ou o da coleção, nesta ordem.
 * @param {Record<string, any>} manga @param {string} unidade @returns {number | null} nulo para "419+", "~65" ou ausente
 */
function totalParaCalculo(manga, unidade) {
  return inteiroPositivo(manga.totaisParaCalculo?.[unidade]?.total ?? contagemEmVigor(manga, unidade)?.total ?? manga[campoDaUnidade(unidade)]);
}

/** @param {Record<string, any>} manga @returns {number | null} só para o ritmo; aqui "419+" vale 419 e "~65" vale 65 */
function capitulosDaColecao(manga) {
  return inteiroPositivo(/^[~≈]?\s*(\d+)\s*\+?$/.exec((manga.capitulos ?? "").trim())?.[1]);
}

/**
 * Parte da obra que os volumes em uso trazem. A edição americana pode estar atrás da japonesa, mas os capítulos e o
 * tempo são da obra inteira; sem este desconto, cada volume americano levaria também os que ainda não saíram nos EUA.
 * @param {Record<string, any>} manga @param {number | null} capitulos total em uso; nulo sem nenhum número
 * @returns {number} entre 0 e 1; é 1 quando os volumes trazem a obra inteira ou são de uma divisão desconhecida
 */
function parteDaObra(manga, capitulos) {
  const { completa, japoneses, americanos, livros, ultimoCapitulo, kitsuCapitulos } = manga.conferencia?.contagens ?? {};
  const total = totalParaCalculo(manga, "volume");
  if (!total) return 1;
  const edicao = manga.totaisParaCalculo?.volume ? undefined : contagemEmVigor(manga, "volume")?.edicao;
  // Sem edição registrada, um total até o número de livros conta livros. Ele pode ser antigo: a edição segue saindo.
  const reunida = edicao ? edicao === "reunida" : total <= livros;
  const parte = total / (reunida ? japoneses * livros / americanos : japoneses);
  // Obra completa: com a americana também completa, um total menor costuma ser de livros maiores, com a obra inteira.
  const incompleta = edicao || completa === false || (americanos < japoneses && total <= americanos);
  if (!incompleta || !(parte > 0 && parte < 1)) return 1;
  // Mais perto do fim da edição que do último capítulo conhecido, o número já é só desses volumes.
  const ultimo = ultimoCapitulo ?? kitsuCapitulos;
  return capitulos && ultimo && capitulos * 2 <= ultimo * (1 + parte) ? 1 : parte;
}

/**
 * Horas até o total em uso: o tempo da coleção na proporção entre os capítulos em uso e os da coleção e, na leitura por
 * volume, só a parte da obra que esses volumes trazem.
 * Um `tempoMesmoEscopo` antigo diz que o tempo já cobre o total manual; nesse caso, não há proporção.
 * @param {Record<string, any>} manga @param {string} unidade a registrada no progresso
 * @returns {{minimo: number, maximo: number} | null} nulo sem tempo utilizável
 */
function tempoAteOTotal(manga, unidade) {
  const faixa = lerFaixaDeHoras(manga.tempo ?? "");
  if (!faixa?.maximo || faixa.minimo > faixa.maximo) return null;
  const totais = manga.totaisParaCalculo;
  if (totais?.[unidade]?.tempoMesmoEscopo) return faixa;
  const naColecao = capitulosDaColecao(manga);
  const emUso = totalParaCalculo(manga, "capitulo");
  const parte = unidade === "volume" ? parteDaObra(manga, emUso ?? naColecao) : 1;
  const [vezes, sobre] = naColecao && emUso && !totais?.capitulo?.tempoMesmoEscopo ? [emUso, naColecao] : [1, 1];
  return { minimo: faixa.minimo * vezes / sobre * parte, maximo: faixa.maximo * vezes / sobre * parte };
}

/** @param {Record<string, any>} manga @returns {string} vazio se o ritmo da coleção é plausível ou desconhecido */
function motivoParaRevisarTempo(manga) {
  const faixa = lerFaixaDeHoras(manga.tempo ?? "");
  const capitulos = capitulosDaColecao(manga);
  if (!faixa || !capitulos || (faixa.minimo * 60 >= capitulos && faixa.maximo <= capitulos)) return "";
  return `São ${manga.tempo.trim()} para ${contarUnidades(capitulos, "capitulo")}; o esperado é de 1 a 60 min por capítulo.`;
}

/** @param {number} quantidade @param {string} unidade @returns {string} */
function contarUnidades(quantidade, unidade) {
  const nome = unidade === "capitulo" ? "capítulo" : "volume";
  return quantidade.toLocaleString("pt-BR", { maximumFractionDigits: 12 }) + " " + nome + (quantidade === 1 ? "" : "s");
}

/**
 * @typedef {object} DadosDeProgresso
 * @property {number | null} total total exato da unidade registrada
 * @property {number | null} faltam unidades restantes; nulo sem total exato, com progresso acima dele ou em obra lida antes do fim
 * @property {{minimo: number, maximo: number} | null} faixa horas até o total em uso, se ainda houver o que ler
 * @property {number | null} percentual
 * @property {string} registro
 * @property {string} restante
 * @property {string} tempo
 * @property {string} motivoRevisao por que o tempo está "a revisar"; vazio quando não está
 */

/** @param {Record<string, any>} manga @returns {DadosDeProgresso} */
function dadosDeProgresso(manga) {
  const progresso = manga.progresso;
  /** @type {DadosDeProgresso} */
  const dados = {
    total: null, faltam: null, faixa: null, percentual: null, registro: "", restante: "", tempo: "", motivoRevisao: "",
  };
  if (!progressoValido(progresso?.unidade, progresso?.valor)) return dados;

  const capitulo = progresso.unidade === "capitulo";
  const unidade = capitulo ? "Cap." : "Vol.";
  const total = totalParaCalculo(manga, progresso.unidade);
  const lido = Number(progresso.valor);
  const publicacao = classificarPublicacao(manga.publicacao);
  const publicado = ["ongoing", "hiatus"].includes(publicacao);
  dados.registro = unidade + " " + progresso.valor.replace(".", ",") + (total === null ? "" : " de " + total);
  dados.total = total;
  if (total === null) {
    dados.restante = "Total exato desconhecido.";
    return dados;
  }
  if (lido > total) {
    dados.restante = "Progresso acima do total informado.";
    return dados;
  }

  const faltam = total - lido;
  dados.percentual = 100 * lido / total;
  // Quem deu a obra por lida antes do fim não tem mais o que ler.
  if (faltam > 0 && situacaoAtual(manga) === "Já li") return dados;
  dados.faltam = faltam;
  if (faltam > 0) {
    const escopo = publicado ? (faltam === 1 ? " publicado" : " publicados") : "";
    dados.restante = (faltam === 1 ? "Falta " : "Faltam ") + contarUnidades(faltam, progresso.unidade) + escopo + ".";
  } else if (publicacao === "complete") dados.restante = "Nenhuma unidade restante.";
  else if (publicado) dados.restante = "Em dia com a publicação.";
  else dados.restante = "Você chegou ao total informado. A situação da publicação é desconhecida.";

  const faixa = faltam > 0 ? tempoAteOTotal(manga, progresso.unidade) : null;
  if (!faixa) return dados;
  dados.faixa = faixa;
  dados.tempo = faixaDeTempo(faixa.minimo * faltam / total * 60, faixa.maximo * faltam / total * 60)
    + (publicado ? " para ficar em dia (estimativa)" : " restantes (estimativa)");
  dados.motivoRevisao = motivoParaRevisarTempo(manga);
  return dados;
}

/** @typedef {{quantidades: string[], tempos: string[], marcaDoTotal: string, revisarTempo: boolean}} TextosDoCartao */

/**
 * Textos do cartão "Continuar lendo". A unidade registrada é exata; a outra é proporcional, marcada com "≈",
 * e só aparece quando os dois totais são exatos.
 * @param {Record<string, any>} manga @returns {TextosDoCartao} listas vazias sem progresso registrado
 */
function restanteDaLeitura(manga) {
  const { total, faltam, faixa, restante, tempo, motivoRevisao } = dadosDeProgresso(manga);
  /** @type {TextosDoCartao} */
  const textos = {
    quantidades: restante ? [restante] : [], tempos: [],
    marcaDoTotal: restante ? marcaDaContagem(manga, manga.progresso.unidade) : "", revisarTempo: !!motivoRevisao,
  };
  if (!faltam) return textos;

  const { unidade } = manga.progresso;
  textos.quantidades = [restante.replace(/\.$/, "")];
  const outra = unidade === "capitulo" ? "volume" : "capitulo";
  const totalDaOutra = totalParaCalculo(manga, outra);
  if (totalDaOutra !== null) {
    const parte = parteDaObra(manga, unidade === "capitulo" ? total : totalDaOutra);
    const equivalente = Math.round(faltam * totalDaOutra / total * (unidade === "capitulo" ? 1 / parte : parte));
    textos.quantidades.push("≈ " + (equivalente ? contarUnidades(equivalente, outra) : "menos de " + contarUnidades(1, outra)));
  }

  if (!faixa) return textos;
  const media = faixaDeTempo(faixa.minimo / total * 60, faixa.maximo / total * 60);
  textos.tempos = [tempo, media + (unidade === "capitulo" ? " por capítulo" : " por volume")];
  return textos;
}

/**
 * Escreve a unidade uma vez só quando ela é a mesma nas duas pontas: "20–25 h", "12–15 min" ou "18 h a 22 h 30".
 * @param {number} minimo em minutos @param {number} maximo em minutos @returns {string}
 */
function faixaDeTempo(minimo, maximo) {
  const [de, ate] = [Math.round(minimo), Math.round(maximo)];
  const horas = (minutos) => Math.floor(minutos / 60).toLocaleString("pt-BR");
  const escrever = (minutos) => {
    if (minutos === 0) return "menos de 1 min";
    if (minutos < 60) return minutos + " min";
    const resto = minutos % 60;
    return horas(minutos) + " h" + (resto ? " " + String(resto).padStart(2, "0") : "");
  };
  if (de === ate) return escrever(ate);
  if (de > 0 && ate < 60) return de + "–" + ate + " min";
  if (de > 0 && de % 60 === 0 && ate % 60 === 0) return horas(de) + "–" + horas(ate) + " h";
  return escrever(de) + " a " + escrever(ate);
}

/** Escreve nos detalhes o progresso, antes dos botões, e o que falta ler, depois deles. @param {Record<string, any>} manga a obra aberta */
function mostrarRestante(manga) {
  const dados = dadosDeProgresso(manga);
  const leitura = detalhesObra.querySelector(".restante-leitura");
  leitura.replaceChildren(criarTexto("p", dados.registro || "Progresso não registrado."));
  const barra = barraProgresso(dados.percentual);
  if (barra) leitura.append(criarTexto("p", barra.getAttribute("aria-label")), barra);
  const falta = detalhesObra.querySelector(".falta-ler");
  falta.replaceChildren();
  if (dados.restante) falta.append(criarTextoComMarca("p", dados.restante, marcaDaContagem(manga, manga.progresso.unidade)));
  if (!dados.tempo) return;
  const tempo = criarTextoComMarca("p", dados.tempo, dados.motivoRevisao && "a revisar");
  tempo.className = "tempo-restante";
  if (dados.motivoRevisao) tempo.append(criarTexto("span", `${dados.motivoRevisao} Se algo estiver errado, corrija em Editar.`, "motivo-marca"));
  falta.append(tempo);
}

function barraProgresso(percentual) {
  if (percentual === null) return null;
  const barra = document.createElement("progress");
  barra.max = 100;
  barra.value = percentual;
  const valor = percentual.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  barra.setAttribute("aria-label", valor + "% lido");
  return barra;
}

function limparFiltros() {
  buscaTitulo.value = "";
  filtroLeitura.value = "";
  filtroPublicacao.value = "";
  filtroTempo.value = "";
  atualizarCatalogo();
}

/** @param {string} filtro situação, grupo de situações ou vazio @param {string} situacao @returns {boolean} */
function atendeAoFiltroDeLeitura(filtro, situacao) {
  return !filtro || (gruposDeLeitura[filtro] ?? [filtro]).includes(situacao);
}

/** @param {boolean[]} ligados um valor por filtro que o celular recolhe @returns {string} nome do botão, com a quantidade em uso */
function rotuloDosFiltros(ligados) {
  const quantidade = ligados.filter(Boolean).length;
  return quantidade ? `Filtros (${quantidade})` : "Filtros";
}

function atualizarCatalogo() {
  if (avisoDeCadastro) {
    mensagemLeitura.textContent = "";
    avisoDeCadastro = false;
  }
  const busca = normalizarBusca(buscaTitulo.value);
  const leitura = filtroLeitura.value;
  for (const aba of abasLeitura.children) aba.setAttribute("aria-pressed", String(aba.dataset.leitura === leitura));
  const publicacao = filtroPublicacao.value;
  const limite = filtroTempo.value === "" ? null : filtroTempo.valueAsNumber;
  const tempoValido = filtroTempo.validity.valid;
  if (tempoValido) filtroTempo.removeAttribute("aria-invalid");
  else filtroTempo.setAttribute("aria-invalid", "true");
  const semAba = ![...abasLeitura.children].some((aba) => aba.dataset.leitura === leitura);
  abrirFiltros.textContent = rotuloDosFiltros([semAba, publicacao !== "", limite !== null || !tempoValido]);
  let visiveis = 0;

  for (const linha of titulos.children) {
    const correspondeAoTitulo = linha.dataset.titulo.includes(busca);
    const correspondeALeitura = atendeAoFiltroDeLeitura(leitura, linha.dataset.leitura);
    const correspondeAPublicacao = !publicacao || linha.dataset.publicacao === publicacao;
    const horas = linha.dataset.tempoMaximo;
    const cabeNoTempo = limite === null || (horas !== "" && Number(horas) <= limite);
    linha.hidden = !(tempoValido && correspondeAoTitulo && correspondeALeitura && correspondeAPublicacao && cabeNoTempo);
    if (!linha.hidden) visiveis += 1;
  }

  titulos.hidden = visiveis === 0;
  if (!tempoValido) {
    resultadoCatalogo.textContent = "Informe um tempo máximo válido em horas, maior ou igual a zero.";
    return;
  }
  resultadoCatalogo.textContent = visiveis === 0
    ? (titulos.children.length === 0 && !colecaoEmPrevia
      ? "Sua coleção está vazia. Use Adicionar mangá para começar."
      : "Nenhum título encontrado.")
    : `${visiveis} de ${titulos.children.length} títulos`;
}

function classificarPublicacao(texto) {
  const status = normalizarBusca(typeof texto === "string" ? texto : "").replace(/^[^a-z]+/, "").trim();
  return Object.keys(publicacoes).find((id) => publicacoes[id].aliases.includes(status)) ?? "sem-informacao";
}

function horasMaximasEstimadas(texto) {
  return lerFaixaDeHoras(texto ?? "")?.maximo ?? null;
}

function lerFaixaDeHoras(texto) {
  const faixa = texto.trim().match(/^~?\s*(\d+(?:[.,]\d+)?)(?:\s*[-–—]\s*(\d+(?:[.,]\d+)?))?\s*h$/i);
  if (!faixa) return null;
  const minimo = Number(faixa[1].replace(",", "."));
  const maximo = Number((faixa[2] ?? faixa[1]).replace(",", "."));
  return Number.isFinite(minimo) && Number.isFinite(maximo) ? { minimo, maximo } : null;
}

function normalizarBusca(texto) {
  return texto.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("×", "x");
}

function miniaturaDaObra(manga) {
  const endereco = enderecoDaCapa(manga);
  const miniatura = criarMiniatura(endereco);
  const imagem = miniatura.querySelector("img");
  if (imagem && manga.id) {
    imagem.addEventListener("error", () => {
      // Sem internet, nenhuma capa carrega, e isso não é uma pendência.
      if (!navigator.onLine) return;
      capasIndisponiveis.set(manga.id, endereco);
      seletorDeCapa.atualizarPendencias();
    }, { once: true });
    imagem.addEventListener("load", () => {
      if (capasIndisponiveis.get(manga.id) !== endereco) return;
      capasIndisponiveis.delete(manga.id);
      seletorDeCapa.atualizarPendencias();
    }, { once: true });
  }
  return miniatura;
}

function enderecoDaCapa(manga) {
  return urlCapaPublicada(manga.capa) || localizarCapa(manga.titulo)?.arquivo;
}

function criarTexto(tag, texto, classe) {
  const elemento = document.createElement(tag);
  elemento.textContent = texto;
  if (classe) elemento.className = classe;
  return elemento;
}

/** @param {string} tag @param {string} texto @param {string} [marca] vazia quando não há o que marcar @returns {HTMLElement} */
function criarTextoComMarca(tag, texto, marca) {
  const elemento = criarTexto(tag, texto);
  if (marca) {
    const selo = criarTexto("span", marca, "marca-dado");
    selo.dataset.marca = marca;
    elemento.append(" ", selo);
  }
  return elemento;
}
