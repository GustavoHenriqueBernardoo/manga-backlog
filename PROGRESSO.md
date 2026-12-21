# Progresso — Manga Backlog

## Estado atual

Aplicativo local e online para organizar mangás, escolher leituras e acompanhar capítulos e volumes. Usa JavaScript, HTML e CSS, com Node.js como lançador local. A coleção permanece no navegador, sem sincronização automática entre endereços ou dispositivos. Cadastro, importação e acompanhamento funcionam localmente; consultas opcionais de cadastro e capas usam internet.

A versão do projeto em `develop` preserva o aplicativo e os dados existentes. Codex e Claude compartilham as regras em [AGENTS.md](AGENTS.md). A coordenação dos agentes foi concluída (`f9a2323`). A memória técnica foi consolidada neste PROGRESSO.md na etapa 2A. A etapa documental 2D-01 acrescentou ao README os links para AGENTS.md e PROGRESSO.md; o fechamento foi concluído após revisão independente favorável. O Bloco 2 foi concluído nas regras do projeto após a validação do 2D e a aprovação de Gustavo para retirar o perfil de memória; o agente principal assume o fechamento e o registro em PROGRESSO.md.

## Próximos passos

- No próximo trabalho que afetar a coleção, verificar abertura, restauração e recuperação de falhas com dados fictícios em perfil separado.
- Reavaliar o armazenamento somente quando medições justificarem uma mudança. A migração para IndexedDB não foi aprovada.

## Decisões técnicas

- **Perfis e colaboração:** as regras de Codex e Claude ficam em [AGENTS.md](AGENTS.md).
- **Coleção e compatibilidade:** manter o armazenamento no navegador enquanto não houver evidência que justifique migrar. A coleção versão 2 utiliza identificadores individuais para preservar obras homônimas; abrir uma coleção versão 1 prepara os identificadores. Referência: `carregarColecaoSalva`, `validarColecao` e `adicionarIdentificadores` em [app.js](app.js).
- **Restauração:** o formato de backup possui versão própria; o leitor aceita backup versão 1 com coleção versão 1 ou 2. A restauração valida os dados, exige confirmação e substitui a coleção de destino. Interromper se outra aba alterar os dados após a seleção; isso evita sobrescrever mudanças recentes. Referência: `lerBackup` e `configurarBackup` em [app.js](app.js).
- **Importação:** a aba V2 da planilha fornece prévia; os cabeçalhos identificam os campos mesmo se as colunas mudarem de posição. A gravação exige ação explícita. Referência: [importar-v2.js](importar-v2.js) e `salvarPrevia` em [app.js](app.js).

## Validações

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
