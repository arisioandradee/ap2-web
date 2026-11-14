const express = require('express');
const auth = require('../servicos/authServico');

// Rotas finas: so traduzem HTTP <-> servico. Nenhum SQL e nenhuma regra aqui.
const router = express.Router();

router.post('/cadastro', async (req, res, next) => {
  try {
    res.status(201).json(await auth.cadastrar(req.body || {}));
  } catch (e) { next(e); }
});

router.post('/login', async (req, res, next) => {
  try {
    res.json(await auth.login(req.body || {}));
  } catch (e) { next(e); }
});

module.exports = router;
