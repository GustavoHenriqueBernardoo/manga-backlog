# Manga Backlog

Estante pessoal para organizar mangás, escolher a próxima leitura e acompanhar capítulos ou volumes.

## Usar online

Abra o [Manga Backlog no GitHub Pages](https://gustavohenriquebernardoo.github.io/manga-backlog/). Não é preciso baixar o projeto nem criar conta. Use **Adicionar mangá** ou importe uma planilha `.xlsx` com a aba **V2** e os cabeçalhos **Manga**, **Volumes** e **Chapters**.

A coleção e o progresso ficam no navegador, não no GitHub. A versão online começa vazia e não sincroniza com a versão local nem com outros dispositivos. Para levar uma coleção de um endereço ao outro, use **Manutenção** e **Backup e restauração**: baixe o backup na origem e restaure no destino. Restaurar substitui a coleção do destino após confirmação.

## Usar localmente

1. Baixe ou clone este repositório. O app roda localmente com o Node.js; não precisa instalar pacotes adicionais.
2. No Windows, abra [Abrir Manga Backlog.cmd](<./Abrir Manga Backlog.cmd>). Se preferir usar o terminal, execute `node servidor.js` na pasta do projeto e abra [127.0.0.1:43295](http://127.0.0.1:43295/).

O app oferece busca e filtros, modos Lista e Capas, acompanhamento de progresso e exportação e restauração de backups. Em cada obra, **Editar** corrige a leitura, as datas e os dados cadastrados, e guarda a sua nota, de 0 a 10, e as suas anotações. Os detalhes mostram também autor, revista e um resumo, em português quando a Wikipédia tem; se só houver em inglês, **Traduzir resumo** usa o tradutor do próprio navegador, no Chrome para computador. **Ordenar por** arruma o catálogo por título, nota, tempo ou inclusão, e **O que ler agora** sugere obras do seu Quero ler. **Descobrir** mostra os mangás mais populares, os mais bem avaliados e as novidades, com **Quero ler** em cada um, e leva às páginas de lançamentos no Brasil. Na aba **Para você**, ele sugere mangás parecidos com até cinco obras da sua coleção. Use o mesmo perfil e endereço para reencontrar a coleção. O repositório não inclui coleções, planilhas nem backups pessoais.

Cadastro manual, importação e acompanhamento funcionam localmente. Estas consultas são opcionais e precisam de internet:

- cadastro: MangaBaka, que conhece os nomes brasileiros, e Kitsu, de onde vêm os dados;
- **Descobrir**: MangaBaka e Kitsu, só quando você abre a janela; a Kitsu cobre as listas se a MangaBaka falhar;
- **Para você**, em Descobrir: MangaBaka, só quando você toca em **Buscar sugestões**; saem apenas os títulos e os códigos das obras mostradas ali, nunca notas, anotações ou progresso. Esse recurso da MangaBaka está em teste e não tem reserva;
- capas: Kitsu e Open Library, também ao adicionar uma obra encontrada na busca;
- volumes e capítulos: Kitsu e Wikipédia em inglês;
- autor, revista e resumo: Wikipédia em inglês e em português, junto com a conferência de volumes e capítulos.

A conferência de volumes e capítulos só começa depois que você autoriza, em **Manutenção**, no botão **Conferir volumes e capítulos**. A partir daí, o app confere sozinho as obras novas e, a cada 30 dias, as que ainda podem mudar. Autor, revista e resumo vêm na mesma conferência, uma vez por obra. Só os títulos são enviados, e dá para desligar no mesmo lugar. A tradução acontece no seu aparelho: o texto não é enviado, mas o navegador baixa o idioma no primeiro uso.

As listas e as sugestões de **Descobrir** e a busca por nomes brasileiros usam dados da [MangaBaka](https://mangabaka.org/), sob a licença [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.pt-br), que não permite uso comercial.

Os resumos são trechos da Wikipédia, sob a licença [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br), com o link da página em cada um.

As capas oficiais incluídas são creditadas em [capas.js](./capas.js). A leitura de arquivos Excel usa [fflate](./vendor/fflate-LICENSE.txt).

## Desenvolvimento

Para retomar o trabalho, consulte [AGENTS.md](AGENTS.md) e [PROGRESSO.md](PROGRESSO.md).
