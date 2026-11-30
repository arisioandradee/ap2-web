# Zela

Sistema web em que **moradores registram problemas do bairro** (buraco, poste apagado, lixo acumulado, vazamento) e a **prefeitura acompanha, atende e responde**. Cada ocorrência tem um status que só avança, um prazo por categoria e um histórico de quem mudou o quê.

**Regra principal:** o mesmo morador não pode ter duas ocorrências ativas (`aberta` ou `em_analise`) da mesma categoria no mesmo endereço.

> Projeto final — Linguagens e Tecnologias para Desenvolvimento WEB (UniCatólica Quixadá).
> Stack: Node.js + Express + SQLite (better-sqlite3) + bcrypt + JWT + front end em HTML/CSS/JS puro.

## Telas

| Entrada | Visão geral (agente) |
|---|---|
| ![Tela de entrada](docs/img/entrada.png) | ![Visão geral com indicadores e gráficos](docs/img/visao-geral.png) |

| Ocorrências (agente) | Relatórios (agente) |
|---|---|
| ![Lista de ocorrências com filtros e mudança de status](docs/img/ocorrencias.png) | ![Relatórios por bairro e tempo médio contra o prazo](docs/img/relatorios.png) |

**Nova ocorrência (morador)**

![Formulário de nova ocorrência em um cartão no meio da tela](docs/img/nova-ocorrencia.png)

As imagens usam os dados fictícios do `npm run seed:demo`.

## 1. Atores e principais casos de uso

| Ator | Casos de uso |
|---|---|
| **Morador** | criar conta, entrar, registrar ocorrência, ver *suas* ocorrências, editar ou remover a sua enquanto estiver aberta, ver o histórico |
| **Agente da prefeitura** | entrar, ver *todas* as ocorrências (com filtros por status e bairro), mudar o status com comentário, ver relatórios por bairro e tempo médio de resolução, gerenciar as categorias e seus prazos, cadastrar outros agentes |

**Telas do front end** (`publico/`), todas com os quatro estados de tela (carregando, erro, vazio e dados):

| Quem | Tela |
|---|---|
| Todos | **entrar** e **criar conta**, em um cartão central sobre fundo verde, com olho para mostrar a senha, requisitos da senha marcados enquanto se digita, botão com "carregando" e avisos de erro do servidor; detalhe da ocorrência com prazo e linha do tempo do histórico |
| Morador | **Minha visão geral** (só os números das próprias ocorrências), menu **Ocorrências** (histórico do que registrou, com editar e remover enquanto abertas, e o botão **Nova ocorrência**, que abre um cartão no meio da tela; o mesmo cartão serve para editar) |
| Agente | **Visão geral** (indicadores e gráficos: rosca por status, por categoria e criadas × resolvidas por dia), menu **Ocorrências** (filtros e mudança de status com comentário), **Relatórios** (barras empilhadas por bairro e tempo médio contra o prazo), **Categorias** e **Agentes** (a lista em destaque; o cadastro e a edição abrem em um cartão no meio da tela) |

**Navegação da área logada:** **menu lateral** com a marca no topo, as opções de cada papel e o **avatar do usuário no rodapé** (com nome e e-mail; ao clicar aparece o **Sair**). No celular o menu vira uma **gaveta** aberta por um botão flutuante e fechada ao escolher uma opção, tocar no fundo ou apertar Esc.

O front funciona no celular (layout responsivo), tem foco visível para quem usa o teclado e link "Pular para o conteúdo". A marca em `publico/img/logo.svg` é provisória: para usar a logo oficial, basta substituir esse arquivo (mantendo o nome).

## 2. Como instalar e rodar

Requer **Node.js 22 ou superior** (exigência do `better-sqlite3`).

```bash
npm install
cp .env.example .env      # depois edite o .env e preencha o JWT_SECRET (os demais são opcionais)
npm run seed              # cria o banco e os dados de demonstração
npm start                 # http://localhost:3000
```

Não é preciso instalar compilador: o arquivo `.npmrc` do projeto faz o npm usar os binários prontos que o `better-sqlite3` e o `bcrypt` já trazem. Sem ele, o `npm install` com o `package-lock.json` tenta compilar o `better-sqlite3` e falha em máquinas sem Visual Studio.

Outros comandos: `npm run dev` (reinicia ao salvar) e `npm test` (todos os testes automatizados). Também: `npm run test:api` (só a API) e `npm run test:front` (só o front).

Para gerar um `JWT_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## 3. Variáveis de ambiente (`.env`)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `JWT_SECRET` | sim | segredo usado para assinar os tokens (longo e único; nunca vai para o Git) |
| `PORT` | não | porta do servidor (padrão `3000`) |
| `DB_FILE` | não | caminho do arquivo SQLite (padrão `dados/zela.db`) |

## 4. Usuários de teste (criados pelo `npm run seed`)

Todos os dados são fictícios. O seed **apaga e recria** o banco.

Para a **demonstração** (gráficos com bastante dado), use `npm run seed:demo`: é o mesmo seed mais ~50 ocorrências espalhadas pelos últimos 28 dias, 5 moradores e um segundo agente (`paulo@prefeitura.test`), todos com a senha `Senha123`. Os testes automáticos usam o seed básico.

| Papel | E-mail | Senha |
|---|---|---|
| Agente | `agente@prefeitura.test` | `Senha123` |
| Morador | `maria@bairro.test` | `Senha123` |
| Morador | `joao@bairro.test` | `Senha123` |

## 5. Rotas da API

`🔒` = exige `Authorization: Bearer <token>` (sem token → 401). Papel errado → 403.
**Situação:** todas as rotas do back end estão ✅ implementadas e testadas (`npm test`). Exemplos prontos de `curl`, com o status esperado de cada um: [`docs/exemplos-curl.md`](docs/exemplos-curl.md).

| Método | Rota | Papel | Respostas | Situação |
|---|---|---|---|---|
| POST | `/auth/cadastro` | público | 201, 400, 409 | ✅ |
| POST | `/auth/login` | público | 200, 400, 401, **429** (muitas tentativas) | ✅ |
| GET | `/categorias` 🔒 | qualquer | 200 | ✅ |
| GET | `/categorias/:id` 🔒 | qualquer | 200, 400, 404 | ✅ |
| POST / PUT / DELETE | `/categorias[/:id]` 🔒 | agente | 201/200/204, 400, 403, 404, **409** (nome repetido ou com ocorrências) | ✅ |
| GET | `/ocorrencias?status=&bairro=&pagina=&limite=` 🔒 | morador (só as suas) / agente (todas) | 200 (paginado), 400 | ✅ |
| GET | `/ocorrencias/resumo` 🔒 | morador (só as suas) / agente (todas) | 200 | ✅ |
| GET | `/ocorrencias/serie?dias=30` 🔒 | morador (só as suas) / agente (todas) | 200, 400 (`dias` de 7 a 90) | ✅ |
| POST | `/ocorrencias` 🔒 | morador | 201, 400, **409** (duplicada) | ✅ |
| GET | `/ocorrencias/:id` 🔒 | dono / agente | 200, 400, 403, 404 | ✅ |
| GET | `/ocorrencias/:id/historico` 🔒 | dono / agente | 200, 400, 403, 404 | ✅ |
| PUT | `/ocorrencias/:id` 🔒 | morador (autor) | 200, 400, 403, 404, **409** (não está aberta ou duplicada) | ✅ |
| PATCH | `/ocorrencias/:id/status` 🔒 | agente | 200, 400, 403, 404, **409** (transição inválida) | ✅ |
| DELETE | `/ocorrencias/:id` 🔒 | morador (autor) | 204, 400, 403, 404, **409** (não está aberta) | ✅ |
| GET | `/relatorios/por-bairro` 🔒 | agente | 200, 401, 403 | ✅ |
| GET | `/relatorios/tempo-medio` 🔒 | agente | 200, 401, 403 | ✅ |
| GET | `/agentes` 🔒 | agente | 200, 401, 403 | ✅ |
| POST | `/agentes` 🔒 | agente | 201, 400, 401, 403, **409** (e-mail já cadastrado) | ✅ |

A listagem é **paginada** (`pagina` a partir de 1; `limite` de 1 a 50, padrão 10) e responde com o total, para o front montar os controles:

```json
{ "itens": [ { "id": 7, "titulo": "...", "status": "aberta" } ], "total": 14, "pagina": 1, "limite": 5, "totalPaginas": 3 }
```

Exemplo de corpo do `POST /ocorrencias`:

```json
{ "categoriaId": 1, "titulo": "Buraco grande na rua", "descricao": "Buraco com mais de um metro.",
  "bairro": "Centro", "endereco": "Rua das Flores, 120" }
```

O `autorId` **não** é enviado: vem do token verificado.

## 6. Regras de negócio

Todas verificadas no servidor (e cobertas por testes). No código, cada uma está marcada como `REGRA R1` a `R8`.

- ✅ **R1 · Autocadastro sempre cria `morador`:** o papel nunca é lido do corpo da requisição.
  Onde: `servicos/authServico.js` (`cadastrar`).
- ✅ **R2 · Escopo por papel:** o morador só enxerga as próprias ocorrências (na lista, no detalhe e no histórico; trocar o `id` na URL devolve 403); o papel vem do token.
  Onde: `servicos/ocorrenciasServico.js` (`dono`, `listar`, `buscarComAcesso`).
- ✅ **R3 · Sem duplicata ativa:** o mesmo morador não mantém duas ocorrências ativas (`aberta` ou `em_analise`) da mesma categoria no mesmo endereço (409). O endereço é normalizado antes da comparação, o serviço checa e o índice único parcial do banco é a última barreira; resolvida ou rejeitada liberam o endereço.
  Onde: `servicos/ocorrenciasServico.js` (`criar`, `atualizar`) e índice `ux_ocorrencia_ativa_duplicada` em `dados/schema.sql`.
- ✅ **R4 · Status só avança:** `aberta → em_analise → resolvida | rejeitada`, e também `aberta → rejeitada` (triagem: fora da competência da prefeitura). Resolvida e rejeitada são finais; qualquer outra transição devolve 409.
  Onde: `servicos/ocorrenciasServico.js` (`TRANSICOES`, `mudarStatus`).
- ✅ **R5 · Justificativa obrigatória:** rejeitar e resolver exigem comentário de pelo menos 5 caracteres (400); para `em_analise` o comentário é opcional.
  Onde: `servicos/ocorrenciasServico.js` (`mudarStatus`).
- ✅ **R6 · Só o autor edita ou remove, e só enquanto estiver aberta** (403 / 409). Ao editar, a regra de duplicata continua valendo (ignorando a própria ocorrência). Depois que a prefeitura começa a analisar, o registro vira histórico e não muda mais.
  Onde: `servicos/ocorrenciasServico.js` (`buscarEditavel`).
- ✅ **R7 · Histórico atômico:** mudar status grava em `atualizacoes` (quem, de, para, comentário) e preenche `resolvido_em` na mesma transação. O `UPDATE ... WHERE status = ?` impede que duas mudanças simultâneas passem; se a ocorrência mudou no meio do caminho, nada é gravado (409).
  Onde: `dados/ocorrenciasDados.js` (`mudarStatusComHistorico`), chamada por `mudarStatus`.
- ✅ **R8 · Categoria em uso não é removida:** excluir uma categoria que já tem ocorrências devolve 409; o nome de categoria também não se repete (409).
  Onde: `servicos/categoriasServico.js` (`remover`, `gravarComNomeUnico`); chave estrangeira e `UNIQUE` em `dados/schema.sql`.

## 7. Arquitetura e segurança

```
rotas/        HTTP fino (sem SQL, sem regra)
servicos/     regras de negócio (lançam ErroApp com status HTTP)
dados/        SQL parametrizado + schema.sql
middlewares/  autenticar (401), exigirPapel (403), tratarErros, seguranca
publico/      front end em módulos (quatro estados de tela)
  js/app.js   ponto de entrada: só liga as telas
  js/telas/   um módulo por tela: entrada, navegacao, visaoGeral, ocorrencias, detalhe, formulario, relatorios, categorias, agentes (e modal, o cartão dos cadastros)
  js/         apoio: api, ui, graficos, icones, formatar, senha
testes/       api.test.js: testes de integração da API (48); front/: testes do front com jsdom (59)
docs/         roteiro de curl da demonstração (exemplos-curl.md)
```

### Medidas de segurança

| Medida | Arquivo |
|---|---|
| Senha guardada somente como hash **bcrypt** (custo 10) | `servicos/authServico.js` |
| Login com mensagem única e comparação com hash falso: não revela se o e-mail existe | `servicos/authServico.js` |
| **JWT** HS256, expira em 1 hora, só com `sub` e `papel`; o algoritmo aceito é fixado | `servicos/authServico.js` |
| Segredo do JWT fora do código; `.env` e banco fora do Git | `.env.example`, `.gitignore` |
| Rotas protegidas: sem token válido 401, papel errado 403 | `middlewares/autenticar.js`, `rotas/` |
| O papel nunca vem do corpo da requisição | `servicos/authServico.js` |
| **IDOR:** o dono do recurso é conferido pelo token; trocar o `id` na URL devolve 403 | `servicos/ocorrenciasServico.js` (`buscarComAcesso`, `buscarEditavel`) |
| Validação de tipo, formato e faixa no servidor | `servicos/`, `rotas/` (`lerId`) |
| **SQL parametrizado**; os trechos montados são texto fixo, e os valores vão em `?` | `dados/` |
| **Limite de tentativas de login:** 5 falhas por e-mail ou 20 por IP em 15 minutos (429 com `Retry-After`); acertar a senha zera o contador do e-mail | `middlewares/limitarLogin.js` |
| **Content-Security-Policy** `default-src 'self'`, `nosniff`, `X-Frame-Options` e `Referrer-Policy` | `middlewares/seguranca.js` |
| Corpo da requisição limitado a 10 kb e cabeçalho `X-Powered-By` desligado | `app.js` |
| Erros centralizados; o erro 500 não vaza detalhes | `middlewares/tratarErros.js` |
| **XSS:** a tela usa `textContent`, sem `innerHTML` com dados da API | `publico/js/ui.js` |
| **CSRF:** o token vai no cabeçalho `Authorization`, não em cookie | `publico/js/api.js` |

## 8. Modelo de dados

O esquema completo está em [`dados/schema.sql`](dados/schema.sql). Todas as tabelas têm chave primária `id`.

| Tabela | O que guarda | Principais colunas |
|---|---|---|
| `usuarios` | moradores e agentes | `nome`, `email`, `senha_hash`, `papel` |
| `categorias` | tipos de problema | `nome`, `prazo_dias` |
| `ocorrencias` | problemas registrados | `autor_id`, `categoria_id`, `titulo`, `descricao`, `bairro`, `endereco`, `status`, `criado_em`, `resolvido_em` |
| `atualizacoes` | histórico de status | `ocorrencia_id`, `agente_id`, `status_anterior`, `status_novo`, `comentario` |

**Relações** (chaves estrangeiras; `PRAGMA foreign_keys = ON` em `dados/conexao.js`):

```
usuarios (1) ───< (N) ocorrencias      ocorrencias.autor_id     -> usuarios.id
categorias (1) ─< (N) ocorrencias      ocorrencias.categoria_id -> categorias.id
ocorrencias (1) < (N) atualizacoes     atualizacoes.ocorrencia_id -> ocorrencias.id
usuarios (1) ───< (N) atualizacoes     atualizacoes.agente_id   -> usuarios.id
```

**Qual restrição protege qual regra:**

| Restrição | Regra que ela garante |
|---|---|
| Índice `UNIQUE` parcial `ux_ocorrencia_ativa_duplicada` (autor, categoria, endereço; só ativas) | R3: sem duplicata ativa, mesmo com requisições simultâneas |
| `CHECK` em `ocorrencias.status` | só existem os quatro status |
| `CHECK` em `usuarios.papel` | só existem os papéis `morador` e `agente` |
| `UNIQUE` em `usuarios.email` | uma conta por e-mail |
| `UNIQUE` em `categorias.nome` | R8: não há duas categorias com o mesmo nome |
| `CHECK (prazo_dias > 0)` | todo prazo é positivo |
| `CHECK` de tamanho em `titulo` e `descricao` | textos dentro da faixa aceita |
| Chaves estrangeiras | não há ocorrência sem autor ou categoria, e categoria em uso não é apagada (R8) |
| `NOT NULL` | os campos obrigatórios nunca ficam vazios |

O **JOIN** está na listagem de ocorrências (ocorrência + autor + categoria). As **agregações** estão nos relatórios: ocorrências por bairro e status (`GROUP BY` + `SUM(CASE ...)`) e tempo médio de resolução por categoria (`LEFT JOIN` + `AVG`), comparado ao prazo da categoria, com a contagem das que estouraram o prazo ou estão em atraso.

**Transações** (atomicidade: ou tudo, ou nada), em `dados/ocorrenciasDados.js`:
- `mudarStatusComHistorico`: muda o status, grava em `atualizacoes` e preenche `resolvido_em`;
- `remover`: apaga o histórico e a ocorrência juntos.

## 9. Decisões de projeto

| Decisão | Por quê | Alternativa e limite |
|---|---|---|
| **A regra de duplicata fica em duas camadas**: o serviço confere e responde 409 com mensagem clara; o índice `UNIQUE` parcial do banco é a última barreira | duas requisições simultâneas podem passar pela checagem do serviço, mas o banco nunca aceita as duas | só o serviço seria vulnerável a corrida; só o banco daria um erro sem mensagem útil |
| **Índice parcial** (`WHERE status IN ('aberta','em_analise')`) | uma ocorrência resolvida ou rejeitada libera o endereço para uma nova | um `UNIQUE` comum bloquearia o morador para sempre |
| **O endereço é normalizado** (minúsculas, espaços únicos) antes de comparar | `"Rua A,  10"` e `"rua a, 10"` são o mesmo lugar | `"R. A, 10"` ainda não é reconhecido como igual (aceito nesta versão) |
| **O status só avança**; resolvida e rejeitada são finais | o histórico fica confiável e auditável; reabrir apagaria o rastro | um caso reaberto seria uma nova ocorrência |
| **`aberta → rejeitada` é permitido** | triagem: a prefeitura pode recusar de imediato o que não é de sua competência | exigir análise antes de rejeitar atrasaria a resposta ao morador |
| **Resolver ou rejeitar exige comentário** (mínimo de 5 caracteres) | o morador sempre recebe uma resposta ou um motivo | em análise o comentário é opcional |
| **Histórico em tabela própria, gravado numa transação** com `UPDATE ... WHERE status = ?` | nunca existe mudança sem registro, e duas mudanças simultâneas não passam | sem a condição no `UPDATE`, a segunda sobrescreveria a primeira |
| **O morador só edita ou remove enquanto aberta** | depois que a prefeitura começa a analisar, o registro vira histórico | permitir editar mudaria o que o agente já analisou |
| **Categoria com ocorrências não pode ser removida** (409) | preserva o histórico e o relatório de tempo médio | desativar a categoria seria a evolução natural |
| **Cada categoria tem um prazo de atendimento** (`prazo_dias`) | permite medir "fora do prazo" e "em atraso" nos relatórios | prazos em dias úteis ficam como melhoria |
| **O papel vem do token**; o autocadastro sempre cria `morador` | o cliente nunca escolhe o próprio papel (o `papel` enviado no corpo é ignorado) | |
| **Um agente já logado cadastra outros agentes** (`POST /agentes`, só para o papel agente) | o primeiro agente vem do seed e a equipe da prefeitura se expande sem mexer no banco; o endpoint é protegido por token e papel (401/403) e usa a mesma validação e o mesmo bcrypt do cadastro | não há um papel de administrador: qualquer agente cria agentes e não existe desativar ou excluir (evolução natural: papel `admin` e inativação) |
| **403 (e não 404) para a ocorrência de outro morador** | a resposta explica o motivo e é fácil de demonstrar e testar | 404 esconderia até a existência do `id` (mais privado, menos claro) |
| **JWT de 1 hora, sem refresh token** | simples e suficiente para o escopo; expirou, volta ao login | access curto + refresh revogável seria o ideal em produção |
| **Token em `localStorage`** | simples para um front sem framework | cookie `HttpOnly` evita roubo por XSS, mas exigiria proteção contra CSRF; aqui o risco de XSS é reduzido por `textContent` e CSP |
| **Limite de tentativas de login por e-mail e por IP**, feito sem biblioteca, em memória | trava a adivinhação de senha; conta só as falhas (401) e trata e-mail inexistente igual ao existente, para não revelar quem tem conta | quem erra 5 vezes a senha de alguém bloqueia aquela conta por 15 minutos (aceito); em memória, reiniciar o servidor zera os contadores, e com vários servidores seria preciso um armazenamento compartilhado (ex.: Redis) |
| **Datas em UTC no banco**, convertidas para o horário local no front | evita erro de fuso e deixa os relatórios coerentes | |
| **Fontes do sistema** (sem fontes da internet) | o CSP `default-src 'self'` bloqueia fontes e estilos externos, e a demonstração precisa funcionar sem internet | as fontes de um serviço externo dariam um visual mais uniforme entre computadores |
| **Menu lateral só com as opções e usuário no avatar do rodapé**; "Nova ocorrência" abre em um cartão sobre a própria lista | cada papel vê só o que pode usar; a conta (nome, e-mail e Sair) fica sempre no mesmo lugar, no rodapé do menu; o morador tem uma única seção de Ocorrências, com o histórico e o botão de registrar, sem sair da lista | o item ativo vem do que está na tela e o menu é só visual: a permissão de cada seção continua sendo conferida pelo servidor (401/403) |
| **Testes do front sem navegador**: os módulos rodam no `jsdom` (DOM simulado) com `fetch` falso, e um teste carrega o `index.html` com o `app.js` e percorre as telas dos dois papéis; as contas de prazo e formatação ficam em `formatar.js`, puras | testa de verdade os quatro estados de tela, o token no cabeçalho, o tratamento de 401 e a proteção contra XSS, rodando em segundos e com `npm test` | o fluxo completo na tela (cliques e formulários) foi conferido à mão no navegador; um teste de ponta a ponta exigiria uma ferramenta como o Playwright. O `publico/package.json` (`"type": "module"`) existe só para o Node reconhecer os módulos do front |
| **Front em HTML, CSS e JS puros (módulos)**, sem framework | o foco é a integração com a API e os quatro estados de tela, com poucas dependências | um framework ajudaria em telas mais complexas |
| **CSP `default-src 'self'`** e nenhum estilo ou script inline | bloqueia scripts injetados e força o código a ficar em arquivos | |
| **Paginação no servidor** (`LIMIT`/`OFFSET`), com ordem estável (data e `id`) e total na resposta | listas grandes não travam a tela nem a rede, e as páginas nunca repetem nem perdem registros; limite máximo de 50 impede pedir tudo de uma vez | `OFFSET` fica lento com milhões de linhas (a alternativa seria paginar por cursor); se o dado muda entre duas páginas, um item pode "pular" de página |
| **SQLite** (`better-sqlite3`) | zero configuração, roda 100% local e a API síncrona simplifica as transações | um único escritor por vez; para produção, PostgreSQL |
| **`.npmrc` com `ignore-scripts=true`** | o teste do zero mostrou que, com o `package-lock.json`, o npm tentava compilar o `better-sqlite3` e falhava sem compilador; os binários prontos já vêm no pacote | remover o `package-lock.json` também resolveria, mas perderia as versões fixas |

### Limitações conhecidas e o que ficou de fora

- Roda só em HTTP local; o sistema não foi publicado (HTTPS ficaria para a publicação).
- Sair apaga o token apenas no navegador: não há revogação no servidor, e o token vale até expirar (1 hora).
- O token fica no `localStorage`.
- O limite de login fica em memória: reiniciar o servidor zera os contadores, e atrás de um proxy seria preciso configurar o `trust proxy`.
- O bcrypt considera apenas os primeiros 72 bytes da senha.
- O endereço é normalizado, mas `"R. A, 10"` e `"Rua A, 10"` ainda contam como diferentes. O bairro não é normalizado: grafias diferentes aparecem separadas no relatório.
- Não há recuperação de senha nem edição ou desativação de usuários.
- Ficaram de fora: foto na ocorrência, notificações ao morador e integração com sistemas reais da prefeitura.
- Os gráficos se ajustam à largura quando a tela é aberta; ao redimensionar a janela, é preciso abrir a tela de novo.
- Não há teste de ponta a ponta em navegador real.
- O SQLite aceita um escritor por vez.

## 10. Quem fez o quê

Projeto individual.

| Pessoa | Áreas |
|---|---|
| **Arisio Soares Andrade Filho** | Todo o projeto: modelagem do banco (`schema.sql`) e dados de demonstração (`seed.js`); organização em camadas; autenticação com bcrypt e JWT, papéis (401/403) e erros centralizados; API de ocorrências (criar, listar, detalhe, histórico, editar, remover e mudar status em transação), de categorias e de relatórios com agregação; front end completo (login, formulário, painel do agente, detalhe com linha do tempo, relatórios, categorias, agentes, paginação, layout responsivo); limite de tentativas de login; 107 testes automatizados (API e front); documentação (README e roteiro de `curl`) |
