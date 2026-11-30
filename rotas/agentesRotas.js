// Camada de rotas (HTTP): recurso /agentes.

const express = require('express');
const auth = require('../servicos/authServico');
const { autenticar, exigirPapel } = require('../middlewares/autenticar');

// Gestao de agentes da prefeitura: so quem ja e agente entra aqui (401 sem token, 403 para morador).
const router = express.Router();
router.use(autenticar, exigirPapel('agente'));

router.get('/', (_req, res) => res.json(auth.listarAgentes()));

router.post('/', async (req, res, next) => {
  try {
    res.status(201).json(await auth.cadastrarAgente(req.body));
  } catch (e) { next(e); }
});

module.exports = router;
