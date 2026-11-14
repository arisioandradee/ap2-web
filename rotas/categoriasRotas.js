const express = require('express');
const servico = require('../servicos/categoriasServico');
const { autenticar } = require('../middlewares/autenticar');

// Exemplo completo do padrao: rota fina, protegida, sem SQL e sem regra.
const router = express.Router();
router.use(autenticar);

router.get('/', (_req, res) => res.json(servico.listar()));

// TODO: POST, PUT e DELETE (somente agente: exigirPapel('agente')).

module.exports = router;
