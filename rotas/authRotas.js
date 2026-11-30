// Camada de rotas (HTTP): cadastro e login, publicas.

const express = require('express');
const auth = require('../servicos/authServico');
const limitarLogin = require('../middlewares/limitarLogin');

// Rotas finas: so traduzem HTTP <-> servico. Nenhum SQL e nenhuma regra aqui.
const router = express.Router();

router.post('/cadastro', async (req, res, next) => {
  try {
    res.status(201).json(await auth.cadastrar(req.body || {}));
  } catch (e) { next(e); }
});

// O limitador confere antes (429 se passou do limite) e aqui contamos so as credenciais erradas.
router.post('/login', limitarLogin.antes, async (req, res, next) => {
  try {
    const resultado = await auth.login(req.body || {});
    limitarLogin.registrarSucesso(req);
    res.json(resultado);
  } catch (e) {
    if (e.status === 401) limitarLogin.registrarFalha(req);
    next(e);
  }
});

module.exports = router;
