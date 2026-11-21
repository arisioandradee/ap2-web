# Exemplos de `curl` (roteiro de demonstração)

Todos os comandos abaixo foram executados contra o servidor local e devolveram o status indicado. Servem para provar, **sem passar pela tela**, que as regras estão no servidor.

Rode no **Git Bash** (ou em qualquer shell com `curl`). Antes, na pasta do projeto: `npm run seed && npm start`.

## Preparação

```bash
B=http://localhost:3000; J='Content-Type: application/json'

# login: devolve o token JWT (senha de todos os usuários de teste: Senha123)
tok() { curl -s -X POST $B/auth/login -H "$J" -d "{\"email\":\"$1\",\"senha\":\"Senha123\"}" \
        | sed -E 's/.*"token":"([^"]+)".*/\1/'; }

MARIA=$(tok maria@bairro.test); JOAO=$(tok joao@bairro.test); AG=$(tok agente@prefeitura.test)
auth() { echo "Authorization: Bearer $1"; }
```

## Autenticação e papéis (401 e 403)

| Comando | Esperado |
|---|---|
| `curl -i $B/ocorrencias` | **401** (sem token) |
| `curl -i $B/ocorrencias -H "$(auth ${MARIA}x)"` | **401** (token adulterado) |
| `curl -i $B/relatorios/por-bairro -H "$(auth $MARIA)"` | **403** (morador numa rota de agente) |
| `curl -i -X POST $B/auth/login -H "$J" -d '{"email":"maria@bairro.test","senha":"errada123"}'` | **401** (mensagem única, não revela se o e-mail existe) |

### Limite de tentativas de login (429)

```bash
# 6 tentativas erradas seguidas para o mesmo e-mail: as 5 primeiras dão 401, a 6a dá 429
for i in 1 2 3 4 5 6; do
  curl -s -o /dev/null -w "$i -> %{http_code}\n" -X POST $B/auth/login -H "$J" \
    -d '{"email":"joao@bairro.test","senha":"errada123"}'
done
# agora até a senha CERTA é recusada, com o tempo de espera no cabeçalho Retry-After
curl -i -X POST $B/auth/login -H "$J" -d '{"email":"joao@bairro.test","senha":"Senha123"}'   # 429
```

> O bloqueio dura 15 minutos e fica na memória do servidor: para repetir o roteiro, reinicie o servidor (`npm start`).

## A regra principal: ocorrência duplicada (409)

```bash
NOVA='{"categoriaId":1,"titulo":"Buraco fundo na esquina","descricao":"Buraco com mais de meio metro de profundidade.","bairro":"Centro","endereco":"Rua Nova, 10"}'

curl -i -X POST $B/ocorrencias -H "$J" -H "$(auth $MARIA)" -d "$NOVA"   # 201 Created
curl -i -X POST $B/ocorrencias -H "$J" -H "$(auth $MARIA)" -d "$NOVA"   # 409: "Você já tem uma ocorrência em aberto..."
curl -i -X POST $B/ocorrencias -H "$J" -H "$(auth $MARIA)" -d '{"titulo":"abc"}'   # 400 com a lista de campos inválidos
```

## Controle de acesso por dono (trocar o `id` na URL)

```bash
ID=3   # ocorrência do João no seed
curl -i $B/ocorrencias/$ID -H "$(auth $MARIA)"            # 403: não é dela
curl -i $B/ocorrencias/$ID -H "$(auth $JOAO)"             # 200: é dele
curl -i $B/ocorrencias/$ID -H "$(auth $AG)"               # 200: o agente vê todas
curl -i -X DELETE $B/ocorrencias/$ID -H "$(auth $MARIA)"  # 403
```

## Fluxo de status do agente (só avança, com justificativa)

```bash
ID=1   # aberta no seed
S() { curl -s -o /dev/null -w "%{http_code}\n" -X PATCH $B/ocorrencias/$ID/status -H "$J" -H "$(auth $AG)" -d "$1"; }

S '{"status":"resolvida","comentario":"Tapado."}'       # 409: pulou a análise
S '{"status":"em_analise"}'                              # 200
S '{"status":"resolvida"}'                               # 400: falta a justificativa
S '{"status":"resolvida","comentario":"Buraco tapado pela equipe."}'   # 200
S '{"status":"em_analise"}'                              # 409: resolvida é final

curl -s $B/ocorrencias/$ID/historico -H "$(auth $MARIA)" # quem mudou, de/para e comentário
curl -i -X PUT $B/ocorrencias/$ID -H "$J" -H "$(auth $MARIA)" -d "$NOVA"   # 409: já não está aberta
```

## Cadastro de agentes (só agente)

```bash
curl -i $B/agentes -H "$(auth $MARIA)"                       # 403: morador não acessa
curl -i -X POST $B/agentes -H "$J" -H "$(auth $AG)" \
  -d '{"nome":"Paulo Atendente","email":"paulo@prefeitura.test","senha":"Senha1234","papel":"morador"}'
# 201 com "papel":"agente" (o papel enviado no corpo é ignorado)
curl -i -X POST $B/agentes -H "$J" -H "$(auth $AG)" \
  -d '{"nome":"Outro","email":"paulo@prefeitura.test","senha":"Senha1234"}'   # 409: e-mail já cadastrado
curl -s $B/agentes -H "$(auth $AG)"                          # lista de agentes, sem o hash da senha
```

## Resumo e série diária (alimentam os gráficos)

```bash
curl -s $B/ocorrencias/resumo -H "$(auth $AG)"          # total, por status, em atraso, tempo médio e por categoria (todas)
curl -s $B/ocorrencias/resumo -H "$(auth $MARIA)"       # a mesma resposta, só com as ocorrências da Maria
curl -s "$B/ocorrencias/serie?dias=7" -H "$(auth $AG)"  # [{ "dia": "2026-11-21", "criadas": 1, "resolvidas": 0 }, ...] (7 dias)
curl -i "$B/ocorrencias/serie?dias=3" -H "$(auth $AG)"  # 400: dias deve ser inteiro entre 7 e 90
```

## Paginação

```bash
curl -s "$B/ocorrencias?limite=2&pagina=1" -H "$(auth $AG)"   # { "itens": [2 registros], "total": 5, "pagina": 1, "limite": 2, "totalPaginas": 3 }
curl -s "$B/ocorrencias?limite=2&pagina=3" -H "$(auth $AG)"   # última página, com 1 registro
curl -i "$B/ocorrencias?limite=999" -H "$(auth $AG)"          # 400: limite deve ser inteiro entre 1 e 50
curl -s "$B/ocorrencias?status=rejeitada" -H "$(auth $AG)"    # o total respeita o filtro
```

## Relatórios (agregação) e categorias

```bash
curl -s $B/relatorios/por-bairro  -H "$(auth $AG)"   # total e contagem por status, por bairro
curl -s $B/relatorios/tempo-medio -H "$(auth $AG)"   # tempo médio x prazo, fora do prazo, em atraso

curl -i -X POST $B/categorias -H "$J" -H "$(auth $AG)" -d '{"nome":"Calçada quebrada","prazoDias":10}'   # 201
curl -i -X DELETE $B/categorias/1 -H "$(auth $AG)"   # 409: categoria com ocorrências
```

## Senha no banco

```bash
node -e "const d=require('better-sqlite3')('dados/zela.db');console.log(d.prepare('SELECT email, substr(senha_hash,1,7) AS hash FROM usuarios').all())"
# hash começa com $2b$10$ (bcrypt, com sal)
```

> O seed **apaga e recria** os dados. Rode `npm run seed` antes de repetir o roteiro.
