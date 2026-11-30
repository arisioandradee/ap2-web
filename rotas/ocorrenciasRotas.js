// Camada de rotas (HTTP): recurso /ocorrencias.
// Confere login e papel, le os parametros e chama o servico. Sem regra e sem SQL.

const express = require('express');
const servico = require('../servicos/ocorrenciasServico');
const { autenticar, exigirPapel } = require('../middlewares/autenticar');
const { ErroApp } = require('../servicos/erros');

const router = express.Router();
router.use(autenticar); // TODAS as rotas deste recurso exigem login

// Validacao da URL: o id precisa ser um inteiro positivo antes de chegar ao servico (400).
function lerId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ErroApp(400, 'id inválido');
  return id;
}

const soMorador = exigirPapel('morador');
const soAgente = exigirPapel('agente');

// Lista paginada com JOIN, filtrada pelo papel do token: ?status=&bairro=&pagina=&limite=
router.get('/', (req, res) =>
  res.json(servico.listar(req.user, {
    status: req.query.status, bairro: req.query.bairro, pagina: req.query.pagina, limite: req.query.limite,
  }))
);

// ATENCAO: /resumo e /serie precisam vir ANTES de /:id (senao viram um "id"). Ambas respeitam o
// papel do token: o morador ve so os numeros dele; o agente ve os de todos.
router.get('/resumo', (req, res) => res.json(servico.resumo(req.user)));
router.get('/serie', (req, res) => res.json(servico.serie(req.user, { dias: req.query.dias })));

router.post('/', soMorador, (req, res) => res.status(201).json(servico.criar(req.user, req.body)));
router.get('/:id', (req, res) => res.json(servico.obter(req.user, lerId(req))));
router.get('/:id/historico', (req, res) => res.json(servico.historico(req.user, lerId(req))));
router.put('/:id', soMorador, (req, res) => res.json(servico.atualizar(req.user, lerId(req), req.body)));
router.patch('/:id/status', soAgente, (req, res) =>
  res.json(servico.mudarStatus(req.user, lerId(req), req.body))
);
router.delete('/:id', soMorador, (req, res) => {
  servico.remover(req.user, lerId(req));
  res.status(204).end();
});

module.exports = router;
