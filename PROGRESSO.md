# Progresso — Manga Backlog

## Estado atual

Aplicativo local e online para organizar mangás, escolher leituras e acompanhar capítulos e volumes. Usa JavaScript, HTML e CSS, com Node.js como lançador local. A coleção permanece no navegador, sem sincronização automática entre endereços ou dispositivos. Cadastro, importação e acompanhamento funcionam localmente; consultas opcionais de cadastro e capas usam internet.

A versão do projeto em `develop` preserva o aplicativo e os dados existentes. Codex e Claude compartilham as regras em [AGENTS.md](AGENTS.md). A coordenação dos agentes foi concluída (`f9a2323`). A memória técnica foi consolidada neste PROGRESSO.md na etapa 2A. A etapa documental 2D-01 acrescentou ao README os links para AGENTS.md e PROGRESSO.md; o fechamento foi concluído após revisão independente favorável. O Bloco 2 foi concluído nas regras do projeto após a validação do 2D e a aprovação de Gustavo para retirar o perfil de memória; o agente principal assume o fechamento e o registro em PROGRESSO.md.

## Próximos passos

- Permitir baixar uma cópia da coleção danificada antes de restaurar outra. Hoje o botão de baixar fica bloqueado nesse caso, e a restauração substitui os dados. Muda a tela de backup: aguarda aprovação de Gustavo.
- Gustavo decide quando levar a `develop` à `main` e publicar. A versão online ainda não tem as Partes 1 e 2.
- No próximo trabalho que afetar a coleção, verificar abertura, restauração e recuperação de falhas com dados fictícios em perfil separado.
- Reavaliar o armazenamento somente quando medições justificarem uma mudança. A migração para IndexedDB não foi aprovada.

## Decisões técnicas

- **Perfis e colaboração:** as regras de Codex e Claude ficam em [AGENTS.md](AGENTS.md).
- **Coleção e compatibilidade:** manter o armazenamento no navegador enquanto não houver evidência que justifique migrar. A coleção versão 2 utiliza identificadores individuais para preservar obras homônimas; abrir uma coleção versão 1 prepara os identificadores. Referência: `carregarColecaoSalva`, `validarColecao` e `adicionarIdentificadores` em [app.js](app.js).
- **Restauração:** o formato de backup possui versão própria; o leitor aceita backup versão 1 com coleção versão 1 ou 2. A restauração valida os dados, exige confirmação e substitui a coleção de destino. Interromper se outra aba alterar os dados após a seleção; isso evita sobrescrever mudanças recentes. Referência: `lerBackup` e `configurarBackup` em [app.js](app.js).
- **Importação:** a aba V2 da planilha fornece prévia; os cabeçalhos identificam os campos mesmo se as colunas mudarem de posição. A gravação exige ação explícita. Referência: [importar-v2.js](importar-v2.js) e `salvarPrevia` em [app.js](app.js).
- **Busca de capas:** o título principal do Kitsu costuma ser o japonês romanizado, por isso a comparação inclui os títulos alternativos, sempre por igualdade. No Open Library, "Título 1" só é consultado quando não há "Vol. 1", e só o número 1 é lido como volume, para não confundir obras como "Area 88". Esse volume deduzido exige confirmação e não entra no preenchimento automático. O assunto do registro não serve para separar mangás de homônimos, pois falta em obras legítimas. Referência: `buscarEdicoesDeCapa` e `candidataDaEdicao` em [capas.js](capas.js); `tituloCorrespondente` em [app.js](app.js).
- **Cartões de "Continuar lendo":** a unidade registrada é exata; a outra é proporcional, leva "≈" e só aparece com os dois totais exatos. O tempo segue a regra anterior: por volume ou com total manual, exige `tempoMesmoEscopo`. O atalho "Confirmar tempo" leva ao editor, com o total preenchido, e não grava nada; assim a confirmação continua sendo uma ação explícita. Enter no total ou na caixa de confirmação aciona "Salvar total"; antes acionava "Salvar progresso" e a confirmação se perdia. O tempo é escrito do mesmo jeito nos cartões, no catálogo e nos detalhes ("20–25 h", "18 h a 22 h 30"), por decisão de Gustavo. O aviso do "+1" aparece no próprio cartão, inclusive em falha; como o cartão é refeito ao salvar, o botão recebe o foco com o aviso como descrição, para leitores de tela. O formato dos dados não mudou. Referência: `restanteDaLeitura`, `dadosDeProgresso`, `faixaDeTempo`, `pedirConfirmacaoDoTempo` e `criarAvancoRapido` em [app.js](app.js).

## Validações

- Parte 2, cartões de "Continuar lendo" (22/12, Claude Code, a partir de `60a3d73`), CA-03 a CA-06 EXECUTADA E APROVADA com dados fictícios e armazenamento vazio no início e no fim: `node --test` com 105 aprovados, 51 deles novos em `testes/progresso.test.js`; 21 defeitos plantados em cópias temporárias da versão final, todos detectados. Ao unificar a escrita do tempo (`7b7bee1`), 18.432 combinações mantiveram os mesmos minutos e os demais textos. Na tela, "+1", edição, confirmação do tempo, falha de gravação, coleção versão 1, backups das versões 1 e 2 e arquivos inválidos; obra terminada e progresso acima do total; 1280×720 e 390×844 sem cortes nem erros de console. Depois do ajuste do aviso do "+1", repetidos "+1" no cartão e nos detalhes, falha de gravação, coleção versão 1 e as duas telas, mais as larguras 560, 885 e 1024 (`517272c`). No fechamento, a repetição dos defeitos plantados revelou um campo sem uso em `dadosDeProgresso`, retirado; depois disso, repetidos na tela os exemplos CA-03 e CA-04, a confirmação do tempo pelo teclado, a exportação e a restauração das versões 1 e 2 e a recusa de arquivo inválido. Limites: celular emulado, não aparelho real; leitor de tela não usado, só a descrição do botão conferida. Juiz não solicitado.
- Parte 1, capas (22/12, Claude Code), EXECUTADA E APROVADA com coleção fictícia e perfil separado: 50 verificações simuladas; comparação real de 12 títulos entre a versão anterior e a nova; na tela, Land of the Lustrous, The Promised Neverland e The Climber com capa correta, falha de gravação, preenchimento automático, restauração das versões 1 e 2, 1280×720 e 390×844 sem cortes nem erros de console. The Promised Neverland e The Climber têm só a capa da série no Kitsu, sem volume confirmado. Limite: um homônimo "Título 1" ainda pode aparecer quando não existe "Vol. 1". Juiz não solicitado.
- Testes e regras (22/12, após `13f48e6`), EXECUTADA E APROVADA: as verificações simuladas de capas viraram testes permanentes em `testes/capas.test.js` (`node --test`, 54 aprovados). Eles falham com o `capas.js` anterior à Parte 1 e com quatro defeitos plantados em cópias temporárias. O AGENTS.md deixou de contradizer as regras globais sobre commit e uso simultâneo da pasta; conferido por inspeção. O código do aplicativo não mudou. Cadastro, importação e gravação ainda não têm testes permanentes; o cálculo do progresso e a leitura de coleções e backups passaram a ter na Parte 2.
- Verificação funcional geral (22/12, em `3396d30`): cadastro, filtros, progresso, importação, backup e falhas aprovados com dados fictícios. Achado em aberto: com a coleção danificada, o app não permite baixar uma cópia antes de restaurar outra.
- Nenhuma nova verificação funcional do aplicativo ou acesso à coleção pessoal foi realizado nesta migração documental.
- Etapa 2D-01: links do README conferidos, conteúdo anterior preservado e Juiz APROVADO em uma nova sessão MXC read-only/never, sem erros inesperados. Inspeção documental EXECUTADA E APROVADA; testes funcionais NÃO APLICÁVEIS. A entrada anterior foi atualizada após o parecer, sem duplicação.
- Etapa 2D-02 (CA-06, recorte documental): inspeção EXECUTADA E APROVADA na sessão normal MXC workspace-write/never. Listagem dos perfis personalizados confirmou apenas juiz.toml e pesquisador.toml; fechar-etapa aplicada pelo principal sem dependência do perfil retirado, sem acionamento de subagentes e com registro único. Conforme evidências da sessão principal, develop na referência f522a6b, alteração restrita a AGENTS.md antes deste registro, diff --check aprovado e backups de ambos os documentos verificados. Teste funcional NÃO APLICÁVEL; revisão independente não solicitada.

## Histórico

- 2026-12-18 — Primeira versão do Manga Backlog publicada (`b24f1a7`).
- 2026-12-19 — Contratos de dados e regras do projeto documentados.
- 2026-12-20 — Regras e memória compartilhadas entre Codex e Claude (`a2da2a7`).
- 2026-12-21 — Coordenação atualizada para Juiz e Pesquisador (`f9a2323`).
- 2026-12-21 — Etapa 2A: memória técnica consolidada no PROGRESSO.md.
- 2026-12-21 — Etapa 2D-01: links de desenvolvimento adicionados ao README; fechar-etapa validada com parecer APROVADO.
- 2026-12-21 — Etapa 2D-02: retirada do perfil de memória e fechamento documental pelo principal.
- 2026-12-22 — Parte 1: busca de capas por títulos alternativos do Kitsu e por "Título 1" no Open Library (`13f48e6`).
- 2026-12-22 — Testes permanentes de capas e AGENTS.md alinhado às regras globais (`60a3d73`).
- 2026-12-22 — Parte 2: cartões de "Continuar lendo" com o que falta, tempo restante e tempo médio (`1a80e93`); escrita do tempo unificada (`7b7bee1`); aviso do "+1" no próprio cartão (`517272c`); etapa fechada.
