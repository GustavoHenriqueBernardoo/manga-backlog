# Manga Backlog — preferências do projeto

Estas instruções valem para o Manga Backlog, não para os demais projetos da pasta.

## Iniciativa e aprovação

- Examine o projeto inteiro antes de propor ou implementar melhorias. Durante o trabalho autorizado, aplique por conta própria melhorias gratuitas, seguras e reversíveis que preservem os dados e o comportamento esperado. Teste com dados fictícios em um perfil separado quando a coleção salva estiver envolvida.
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

## Coordenação de subagentes

Codex e Claude compartilham as regras e a memória técnica deste projeto.
Use os especialistas disponíveis no ambiente em que estiver trabalhando.
Antes de editar, confira as alterações existentes e preserve o trabalho da
outra ferramenta. Se as duas estiverem ativas, atribua arquivos distintos
ou execute as alterações sequencialmente. Para revisão cruzada, entregue
o pedido original, os critérios e a referência de comparação e mantenha
o parecer separado da implementação. Commits, push e publicação dependem
da autorização do usuário.

O agente principal planeja, implementa, corrige, testa e integra os resultados.
Nenhum subagente pode ser acionado sem autorização explícita do usuário.
No Codex, o Pesquisador atua somente em pesquisa técnica extensa solicitada.
O Juiz atua somente por convocação autorizada, inclusive quando prevista na
skill fechar-etapa. A revisão ocorre em sessão separada de somente leitura,
com aprovação de elevação desabilitada. O principal entrega o pedido original,
critérios, referência completa e evidências da versão, excluindo credenciais.
Na sessão normal, corrija achados autorizados, repita os testes pertinentes e
proponha nova revisão quando necessária. Registre o parecer e realize commit
autorizado somente depois do veredito favorável para a versão entregue.
Se houver lacuna material ou reprovação, registre e investigue antes de concluir.
O Cronista permanece temporariamente disponível mediante autorização explícita.
Proponha revisão independente para mudanças com risco relevante a dados,
persistência, backups, importação, segurança, integrações, fluxos essenciais
ou regras de negócio. Quando houver delegação autorizada, forneça objetivo,
limites, critérios e resultados esperados; mantenha o julgamento independente
em contexto separado e evite delegações recursivas, trabalho duplicado ou
edições concorrentes. Paralelismo apenas em tarefas independentes.
No Claude, respeite a disponibilidade dos perfis e controles equivalentes,
preservando as mesmas responsabilidades e autorizações.

Para mudanças relevantes, o principal planeja com critérios verificáveis e
obtém as aprovações necessárias. Preserve coleção, backups, formatos antigos
e comportamentos fora do escopo. Para verificações envolvendo coleção salva,
utilize dados fictícios em perfil separado.
Após duas rodadas sem resolução, reavalie a causa e estratégia. Um parecer
APROVADO não substitui decisões reservadas ao usuário.

### Memória técnica

Consulte [PROGRESSO.md](PROGRESSO.md) antes de retomar trabalho anterior.
O agente principal atualiza esse arquivo uma vez por etapa na sessão normal,
com estado atual, próximos passos, decisões justificadas, validações e uma
linha curta no histórico. Reutilize a entrada da mesma etapa para evitar
duplicação. Registre também impedimentos e resultados pendentes com precisão.
Os detalhes das alterações ficam nos commits autorizados.
Não registre coleções pessoais, backups, credenciais ou informações
confidenciais. O Cronista continua disponível temporariamente apenas mediante
autorização explícita; toda memória de projeto permanece em PROGRESSO.md.

### Responsabilidade final

O agente principal deve conferir as evidências recebidas, decidir
como integrar os resultados e comunicar ao usuário as mudanças,
limitações, riscos e verificações realizadas.

Caso um especialista esteja indisponível, prossiga com as etapas
que puder executar de forma segura e informe qualquer perda material
de independência ou capacidade de verificação.

O usuário mantém a autoridade final sobre o projeto.
