// Camada de rotas (HTTP): relatorios com agregacao, exclusivos do agente.

const express = require('express');
const servico = require('../servicos/ocorrenciasServico');
const { autenticar, exigirPapel } = require('../middlewares/autenticar');

const router = express.Router();
// SEGURANCA: login e papel conferidos no servidor para TODAS as rotas do recurso.
router.use(autenticar, exigirPapel('agente'));

router.get('/por-bairro', (_req, res) => res.json(servico.relatorioPorBairro()));
router.get('/tempo-medio', (_req, res) => res.json(servico.relatorioTempoMedio()));

module.exports = router;
