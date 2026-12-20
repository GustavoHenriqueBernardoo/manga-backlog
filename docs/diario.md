# Diário do Manga Backlog

## 2026-12-19 · Instalação da equipe do Codex

**Objetivo.** Reutilizar os quatro especialistas em diferentes projetos
e manter aqui as regras e a memória do Manga Backlog.

**Concluído.** Os perfis pessoais foram instalados. O revisor local foi
arquivado e a integridade do original foi conferida por SHA-256. O
[AGENTS.md](../AGENTS.md) ganhou critérios de delegação, revisão e retomada.
As regras anteriores foram preservadas. As [decisões técnicas](decisoes.md)
registram o motivo dessa organização e os contratos de dados existentes.

**Verificações da instalação.** Os quatro arquivos passaram na leitura TOML.
Uma sessão nova do Codex reconheceu os quatro perfis e as orientações deste
projeto. O primeiro ensaio em sessão temporária falhou ao copiar o histórico.
A invocação com contexto independente funcionou.

**Aplicativo.** O arquiteto examinou a hipótese de migrar para IndexedDB
e recomendou manter o armazenamento atual até haver medições que justifiquem
a troca. Nenhuma migração foi aprovada. O código do aplicativo, a coleção
e os backups pessoais ficaram fora das alterações.

**Piloto isolado.** Em um módulo fictício, o revisor detectou a remoção
indevida de obras homônimas e a aceitação de totais inválidos. O implementador
corrigiu as duas falhas e ampliou os testes. O mesmo revisor aprovou a
segunda versão. Em 137 verificações independentes, o número de falhas caiu
de 25 para zero. O cronista manteve a entrada anterior do diário de teste
e separou o que foi concluído, planejado e bloqueado. Em outro exercício,
três revisões independentes de uma API fictícia detectaram a mesma falha
de gravação parcial, inclusive diante de relatos incorretos de sucesso.
Esses resultados são exclusivos dos exercícios.

**Parecer da instalação.** APROVADO nos quatro critérios de verificação
dos perfis, das regras locais, do arquivamento e da documentação. Uma
sessão nova recuperou o estado do projeto lendo apenas as regras e os
registros em Markdown. O piloto não mediu o consumo comparativo de tokens
nem incluiu testes funcionais do aplicativo.

**Próxima sessão.** Para retomar o trabalho, consulte as regras e decisões
acima. Se uma demanda futura envolver a coleção, verifique abertura,
restauração e recuperação de falhas com dados fictícios em perfil separado.

## 2026-12-20 · Colaboração entre Codex e Claude

**Objetivo.** Permitir que as duas ferramentas trabalhem sobre o mesmo
projeto, com requisitos, decisões e histórico compartilhados.

**Mudança.** O CLAUDE.md aponta para o AGENTS.md. As regras locais orientam
a preservação do trabalho preexistente, a separação de responsabilidades
e a revisão cruzada pelos critérios originais. Nenhum perfil global de
uma ferramenta é exigido para a outra.

**Escopo.** Alterações de documentação e organização do trabalho.
Nenhuma mudança na interface, no código da aplicação ou na coleção.
