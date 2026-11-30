// Camada de rotas (HTTP): recurso /categorias.
// Todos os logados consultam; so o agente cria, altera e remove.

const express = require('express');
const servico = require('../servicos/categoriasServico');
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

const soAgente = exigirPapel('agente');

router.get('/', (_req, res) => res.json(servico.listar()));
router.get('/:id', (req, res) => res.json(servico.obter(lerId(req))));
router.post('/', soAgente, (req, res) => res.status(201).json(servico.criar(req.body)));
router.put('/:id', soAgente, (req, res) => res.json(servico.atualizar(lerId(req), req.body)));
router.delete('/:id', soAgente, (req, res) => {
  servico.remover(lerId(req));
  res.status(204).end();
});

module.exports = router;
