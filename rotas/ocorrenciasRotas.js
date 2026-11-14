const express = require('express');
const servico = require('../servicos/ocorrenciasServico');
const { autenticar, exigirPapel } = require('../middlewares/autenticar');
const { ErroApp } = require('../servicos/erros');

const router = express.Router();
router.use(autenticar); // TODAS as rotas deste recurso exigem login

function lerId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ErroApp(400, 'id inválido');
  return id;
}

const soMorador = exigirPapel('morador');
const soAgente = exigirPapel('agente');

// Implementada (exemplo): lista com JOIN, filtrada pelo papel do token.
router.get('/', (req, res) =>
  res.json(servico.listar(req.user, { status: req.query.status, bairro: req.query.bairro }))
);

// As rotas abaixo ja estao protegidas e com o papel correto; falta implementar o servico.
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
