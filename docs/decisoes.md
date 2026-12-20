# Decisões técnicas do Manga Backlog

## 2026-12-19 · Perfis pessoais e regras do projeto

**Em vigor.** O Codex usa os perfis pessoais `arquiteto`, `implementador`,
`revisor` e `cronista` de `~/.codex/agents/`. O [AGENTS.md](../AGENTS.md)
define quando convocar cada perfil e quais mudanças exigem aprovação.
O [diário](diario.md) registra os resultados e as pendências das sessões.

O perfil local do revisor tinha o mesmo nome do global e poderia prevalecer
sobre ele. Manter os quatro perfis no diretório pessoal permite reutilizá-los
em outros projetos e evita atualizar duas cópias do mesmo perfil.
Quem clonar o projeto precisará ter os perfis instalados para usá-los.
O aplicativo funciona independentemente dessa configuração.

O revisor deve trabalhar sem editar o projeto. Como os subagentes herdam
as permissões da sessão, use uma sessão de somente leitura quando a revisão
exigir essa garantia e uma cópia descartável para testes que gravem arquivos.

## Contratos de dados em vigor em 2026-12-19

Estas regras já existiam no aplicativo quando o diário começou.

- **Coleção e progresso.** A coleção fica no navegador. Cada obra tem um
  identificador próprio na versão 2, o que permite acompanhar separadamente
  duas obras de mesmo título. A abertura de uma coleção da versão 1 prepara
  os identificadores para a versão 2. Consulte `carregarColecaoSalva`,
  `validarColecao` e `adicionarIdentificadores` em [app.js](../app.js).
- **Restauração.** O formato do backup tem versão própria. O leitor atual
  aceita um backup de versão 1 contendo uma coleção de versão 1 ou 2.
  A restauração depende de validação e confirmação, substitui a coleção
  de destino e deve ser interrompida se outra aba alterou os dados depois
  da seleção. Consulte `lerBackup` e `configurarBackup` em [app.js](../app.js).
- **Importação.** A aba V2 da planilha é uma entrada para prévia.
  A posição das colunas pode variar. Os cabeçalhos identificam os campos
  e a gravação depende de ação explícita. Consulte [importar-v2.js](../importar-v2.js)
  e `salvarPrevia` em [app.js](../app.js).
