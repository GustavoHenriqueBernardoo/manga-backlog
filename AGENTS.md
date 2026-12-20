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

O agente principal coordena os especialistas arquiteto,
implementador, revisor e cronista conforme a complexidade, o risco
e as necessidades da tarefa.

Utilize os subagentes explicitamente quando as condições abaixo
forem atendidas. Preserve as instruções do usuário e todas as
regras de aprovação deste projeto.

O agente principal permanece responsável pela integração dos
resultados, resolução de divergências e entrega final.

### Seleção dos especialistas

- Resolva diretamente tarefas simples, localizadas e de baixo
  risco quando a delegação não trouxer benefício concreto.

- Utilize o arquiteto para funcionalidades relevantes, decisões
  estruturais, alternativas técnicas com consequências diferentes,
  mudanças de persistência, migrações, integrações ou problemas
  cuja causa ou solução ainda sejam incertas.

- Utilize o implementador para desenvolver funcionalidades,
  executar correções ou realizar alterações autorizadas que
  exijam trabalho técnico substancial e testes.

- Utilize o revisor para mudanças que afetem dados, persistência,
  backups, importação, segurança, integrações, fluxos essenciais,
  regras de negócio ou componentes com risco relevante de regressão.
  Utilize-o também quando o usuário solicitar revisão independente.

- Utilize o cronista ao concluir mudanças substanciais, decisões
  duradouras, investigações relevantes ou sessões com trabalho
  pendente que precise ser retomado posteriormente.

Não mobilize todos os especialistas automaticamente.

### Delegação

Forneça a cada especialista o objetivo, o pedido original relevante,
as restrições aplicáveis, o escopo autorizado e os resultados esperados.

Informe os arquivos ou responsabilidades atribuídos a quem puder
editar o projeto.

Evite delegações recursivas, trabalho duplicado e edição concorrente
dos mesmos arquivos.

Execute em paralelo apenas atividades realmente independentes.

A instalação dos perfis não elimina as exigências de aprovação
do usuário previstas neste documento.

### Planejamento e implementação

Para mudanças relevantes, solicite ao arquiteto um plano com
critérios de aceitação verificáveis.

Analise a recomendação e obtenha as aprovações necessárias antes
de iniciar as alterações correspondentes.

O implementador deve preservar a coleção, os backups, os formatos
anteriores e os comportamentos existentes fora do escopo aprovado.

Quando uma verificação envolver a coleção salva, utilize dados
fictícios em perfil separado.

### Revisão independente

O revisor deve receber o pedido original, os critérios de aceitação,
a referência de comparação e o escopo das alterações.

Sempre que possível, permita que forme sua avaliação inicial sem
influência das conclusões do arquiteto ou do implementador.

O revisor não pode editar arquivos do projeto.

Diante de um parecer REPROVADO, encaminhe os defeitos confirmados
ao implementador dentro do escopo autorizado e solicite nova revisão.

Diante de um parecer INCONCLUSIVO, investigue as lacunas materiais
antes de declarar o trabalho aprovado.

Após duas rodadas sem resolução do mesmo problema, reavalie a causa,
a estratégia e as limitações antes de continuar.

Um parecer APROVADO não substitui decisões reservadas ao usuário.

### Memória técnica

Consulte os registros técnicos relevantes antes de retomar
trabalhos anteriores.

O cronista deve atualizar exclusivamente a documentação autorizada,
preservar o histórico e distinguir atividades concluídas, planejadas
e bloqueadas.

Registre decisões, justificativas, alterações, testes, pareceres,
riscos e próximos passos relevantes.

Mantenha a documentação técnica deste projeto no próprio repositório.
Não registre coleções pessoais, backups, credenciais ou informações
confidenciais.

### Responsabilidade final

O agente principal deve conferir as evidências recebidas, decidir
como integrar os resultados e comunicar ao usuário as mudanças,
limitações, riscos e verificações realizadas.

Caso um especialista esteja indisponível, prossiga com as etapas
que puder executar de forma segura e informe qualquer perda material
de independência ou capacidade de verificação.

O usuário mantém a autoridade final sobre o projeto.
