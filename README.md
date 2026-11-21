# Zela

Sistema web em que **moradores registram problemas do bairro** (buraco, poste apagado, lixo acumulado, vazamento) e a **prefeitura acompanha, atende e responde**. Cada ocorrência tem um status que só avança, um prazo por categoria e um histórico de quem mudou o quê.

> Projeto final — Linguagens e Tecnologias para Desenvolvimento WEB (UniCatólica Quixadá).
> Stack: Node.js + Express + SQLite (better-sqlite3) + bcrypt + JWT + front end em HTML/CSS/JS puro.

## 1. Atores e principais casos de uso

| Ator | Casos de uso |
|---|---|
| **Morador** | criar conta, entrar, registrar ocorrência, ver *suas* ocorrências, editar ou remover a sua enquanto estiver aberta, ver o histórico |
| **Agente da prefeitura** | entrar, ver *todas* as ocorrências (com filtros por status e bairro), mudar o status com comentário, ver relatórios por bairro e tempo médio de resolução, gerenciar as categorias e seus prazos |

**Telas do front end** (`publico/`), todas com os quatro estados de tela (carregando, erro, vazio e dados):

| Quem | Tela |
|---|---|
| Todos | login e cadastro; detalhe da ocorrência com prazo e linha do tempo do histórico |
| Morador | formulário de nova ocorrência (que também serve para editar); lista das próprias ocorrências com editar e remover enquanto abertas |
| Agente | abas **Ocorrências** (filtros e mudança de status com comentário), **Relatórios** e **Categorias** (criar, editar e excluir) |

O front funciona no celular (layout responsivo), tem foco visível para quem usa o teclado e link "Pular para o conteúdo". A marca em `publico/img/logo.svg` é provisória: para usar a logo oficial, basta substituir esse arquivo (mantendo o nome).

## 2. Como instalar e rodar

Requer **Node.js 20+**.

```bash
npm install
cp .env.example .env      # depois edite o .env e preencha o JWT_SECRET
npm run seed              # cria o banco e os dados de demonstração
npm start                 # http://localhost:3000
```

Outros comandos: `npm run dev` (reinicia ao salvar) e `npm test` (testes automatizados).

Para gerar um `JWT_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

## 3. Variáveis de ambiente (`.env`)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `JWT_SECRET` | sim | segredo usado para assinar os tokens (longo e único; nunca vai para o Git) |
| `PORT` | não | porta do servidor (padrão `3000`) |
| `DB_FILE` | não | caminho do arquivo SQLite (padrão `dados/zela.db`) |

## 4. Usuários de teste (criados pelo `npm run seed`)

Todos os dados são fictícios. O seed **apaga e recria** o banco.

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
| POST | `/auth/login` | público | 200, 400, 401 | ✅ |
| GET | `/categorias` 🔒 | qualquer | 200 | ✅ |
| GET | `/categorias/:id` 🔒 | qualquer | 200, 400, 404 | ✅ |
| POST / PUT / DELETE | `/categorias[/:id]` 🔒 | agente | 201/200/204, 400, 403, 404, **409** (nome repetido ou com ocorrências) | ✅ |
| GET | `/ocorrencias?status=&bairro=` 🔒 | morador (só as suas) / agente (todas) | 200, 400 | ✅ |
| POST | `/ocorrencias` 🔒 | morador | 201, 400, **409** (duplicada) | ✅ |
| GET | `/ocorrencias/:id` 🔒 | dono / agente | 200, 400, 403, 404 | ✅ |
| GET | `/ocorrencias/:id/historico` 🔒 | dono / agente | 200, 400, 403, 404 | ✅ |
| PUT | `/ocorrencias/:id` 🔒 | morador (autor) | 200, 400, 403, 404, **409** (não está aberta ou duplicada) | ✅ |
| PATCH | `/ocorrencias/:id/status` 🔒 | agente | 200, 400, 403, 404, **409** (transição inválida) | ✅ |
| DELETE | `/ocorrencias/:id` 🔒 | morador (autor) | 204, 400, 403, 404, **409** (não está aberta) | ✅ |
| GET | `/relatorios/por-bairro` 🔒 | agente | 200, 401, 403 | ✅ |
| GET | `/relatorios/tempo-medio` 🔒 | agente | 200, 401, 403 | ✅ |

Exemplo de corpo do `POST /ocorrencias`:

```json
{ "categoriaId": 1, "titulo": "Buraco grande na rua", "descricao": "Buraco com mais de um metro.",
  "bairro": "Centro", "endereco": "Rua das Flores, 120" }
```

O `autorId` **não** é enviado: vem do token verificado.

## 6. Regras de negócio

Todas verificadas no servidor (e cobertas por testes).

1. ✅ **Autocadastro sempre cria `morador`:** o papel nunca é lido do corpo da requisição.
2. ✅ **Escopo por papel:** o morador só enxerga as próprias ocorrências (na lista, no detalhe e no histórico; trocar o `id` na URL devolve 403); o papel vem do token.
3. ✅ **Sem duplicata ativa:** o mesmo morador não mantém duas ocorrências ativas (`aberta` ou `em_analise`) da mesma categoria no mesmo endereço (409). O endereço é normalizado antes da comparação, o serviço checa e o índice único parcial do banco é a última barreira; resolvida ou rejeitada liberam o endereço.
4. ✅ **Status só avança:** `aberta → em_analise → resolvida | rejeitada`, e também `aberta → rejeitada` (triagem: fora da competência da prefeitura). Resolvida e rejeitada são finais; qualquer outra transição devolve 409.
5. ✅ **Justificativa obrigatória:** rejeitar e resolver exigem comentário de pelo menos 5 caracteres (400); para `em_analise` o comentário é opcional.
6. ✅ **Só o autor edita ou remove, e só enquanto estiver aberta** (403 / 409). Ao editar, a regra de duplicata continua valendo (ignorando a própria ocorrência). Depois que a prefeitura começa a analisar, o registro vira histórico e não muda mais.
7. ✅ **Histórico atômico:** mudar status grava em `atualizacoes` (quem, de, para, comentário) e preenche `resolvido_em` na mesma transação. O `UPDATE ... WHERE status = ?` impede que duas mudanças simultâneas passem; se a ocorrência mudou no meio do caminho, nada é gravado (409).

## 7. Arquitetura e segurança

```
rotas/        HTTP fino (sem SQL, sem regra)
servicos/     regras de negócio (lançam ErroApp com status HTTP)
dados/        SQL parametrizado + schema.sql
middlewares/  autenticar (401), exigirPapel (403), tratarErros, seguranca
publico/      front end (api.js, ui.js, app.js; quatro estados de tela)
testes/       testes de integração (node:test)
```

- Senhas com **bcrypt**; login com mensagem única e tempo constante (não revela se o e-mail existe).
- **JWT** HS256 com `expiresIn: 1h`, payload mínimo (`sub`, `papel`), segredo em variável de ambiente.
- Todo SQL é **parametrizado**; fragmentos dinâmicos são fixos no código.
- Erros centralizados; `500` não vaza detalhes. Cabeçalhos de segurança + CSP.
- O front monta o DOM com `textContent` (sem `innerHTML` com dados da API).
- `.env` e o banco não vão para o Git.

## 8. Modelo de dados

Veja [`dados/schema.sql`](dados/schema.sql): `usuarios`, `categorias`, `ocorrencias` e `atualizacoes` (PK/FK em tudo, `NOT NULL`, `CHECK`s e `UNIQUE`). O **JOIN** está na listagem de ocorrências (ocorrência + autor + categoria). As **agregações** estão nos relatórios: ocorrências por bairro e status (`GROUP BY` + `SUM(CASE ...)`) e tempo médio de resolução por categoria (`LEFT JOIN` + `AVG`), comparado ao prazo da categoria, com a contagem das que estouraram o prazo ou estão em atraso.

## 9. Quem fez o quê

> Atualizar a cada entrega, conforme o histórico real do Git.

| Pessoa | Áreas |
|---|---|
| **Arisio Soares Andrade Filho** | Estrutura inicial do projeto e organização em camadas (`rotas`, `servicos`, `dados`, `middlewares`, `publico`); modelo de dados (`schema.sql`) e dados de demonstração (`seed.js`); autenticação com bcrypt e JWT, controle de papéis (401/403) e tratamento centralizado de erros; listagem de ocorrências (JOIN) e categorias; base do front end (login, cadastro, lista com os quatro estados de tela); testes de integração iniciais; README e checklist do projeto |
