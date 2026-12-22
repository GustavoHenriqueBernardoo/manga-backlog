# Manga Backlog — preferências do projeto

Estas instruções valem para o Manga Backlog, não para os demais projetos da pasta.

## Iniciativa e aprovação

- Antes de propor ou implementar, examine os arquivos e fluxos afetados e quem depende deles. Examine o projeto inteiro só quando a mudança for ampla. Durante o trabalho autorizado, aplique por conta própria melhorias gratuitas, seguras e reversíveis que preservem os dados e o comportamento esperado. Teste com dados fictícios em um perfil separado quando a coleção salva estiver envolvida.
- Se uma melhoria mudar a aparência, a navegação, o jeito de usar o app ou um recurso existente, explique em linguagem simples o que muda e por quê, recomende uma opção e aguarde a aprovação antes de executar essa mudança.
- Quando identificar uma técnica avançada que o usuário não pediu, sugira-a e explique o ganho concreto e o custo ou limite. Não adicione complexidade quando a solução nativa mais simples basta.

## Código e dependências

- Mantenha o projeto 100% gratuito e autossuficiente. Use código próprio, arquivos locais e recursos nativos do navegador. Não adicione engines, bibliotecas, serviços ou servidores pagos, CDNs, fontes, imagens ou sons externos, nem geradores de imagem. Capas reais de mangá são a exceção à regra de imagens externas, conforme abaixo.
- Use JavaScript moderno e APIs nativas atuais, conforme o problema e a compatibilidade necessária. Prefira módulos ES, `async`/`await` e CSS moderno; considere campos privados, Canvas 2D ou WebGL, Web Audio com AudioWorklet, Web Workers, OffscreenCanvas, `requestAnimationFrame`, Service Worker, Web App Manifest, IndexedDB, Pointer Events e View Transitions quando trouxerem um ganho concreto. O operador ternário é permitido.
- Use `// @ts-check` no início de cada arquivo JavaScript próprio e JSDoc completo para parâmetros, retornos e estruturas de dados, usando a checagem do editor sem instalar TypeScript ou dependências. Não acrescente TypeScript compilado só para obter tipagem.

## Transição do app existente

- A importação `.xlsx` usa `fflate`; o cadastro assistido e algumas capas usam Kitsu; a execução local atual usa Node.js como lançador. Isso não cria outras exceções à meta de independência. Antes de mudar essas integrações ou introduzir uma nova fonte externa, explique o impacto e aguarde aprovação para alterações de fluxo.
- Preserve a coleção e os backups existentes durante qualquer migração. Demonstre abertura e restauração com dados antigos e fictícios antes de considerar a mudança concluída.

## Capas de mangá

- Busque capas reais na internet para os títulos novos e para os já existentes sem capa. Priorize a capa do primeiro volume; verifique a obra e a edição por título, editora e ISBN quando disponíveis. Uma imagem geral da série não comprova o número do volume.
- Quando não houver uma capa verificável do primeiro volume, proponha uma capa real da mesma obra, identifique o volume quando conhecido e deixe correspondências ambíguas ou obras combinadas para revisão. Não gere, desenhe nem monte capas tipográficas. Use um indicador neutro de pendência até encontrar uma capa real.

## Testes

- Rode `node --test` na pasta do projeto depois de mudar código. Os testes ficam em `testes/`, usam só recursos nativos do Node.js e não acessam a internet nem a coleção.
- Ao corrigir ou acrescentar um comportamento, inclua o teste correspondente em vez de criar uma verificação descartável.

## Coordenação e memória

Codex e Claude Code seguem as regras globais de papéis, subagentes, Juiz e troca de ferramenta. Neste projeto:

- O commit local na `develop` segue a autorização permanente das regras globais. Merge, push e publicação dependem de autorização do usuário.
- As duas ferramentas não alteram esta pasta ao mesmo tempo. A troca acontece depois de um commit.
- Proponha revisão independente para mudanças com risco relevante a dados, persistência, backups, importação, segurança, integrações, fluxos essenciais ou regras de negócio. Um parecer APROVADO não substitui decisões reservadas ao usuário.
- Preserve coleção, backups, formatos antigos e comportamentos fora do escopo.
- Consulte [PROGRESSO.md](PROGRESSO.md) antes de retomar um trabalho e atualize-o uma vez por etapa, reutilizando a entrada da mesma etapa. Registre também impedimentos e pendências. Toda a memória técnica fica nele.
- Não registre coleções pessoais, backups, credenciais ou informações confidenciais.
