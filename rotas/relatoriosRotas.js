const express = require('express');
const servico = require('../servicos/ocorrenciasServico');
const { autenticar, exigirPapel } = require('../middlewares/autenticar');

const router = express.Router();
router.use(autenticar, exigirPapel('agente'));

router.get('/por-bairro', (_req, res) => res.json(servico.relatorioPorBairro()));
router.get('/tempo-medio', (_req, res) => res.json(servico.relatorioTempoMedio()));

module.exports = router;
