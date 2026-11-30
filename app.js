// Zela: ponto de entrada do servidor (camada HTTP).
// Monta os middlewares, serve o front end de publico/ e liga um Router por recurso.
// Nao tem regra de negocio nem SQL.

require('dotenv').config();
const path = require('path');
const express = require('express');

const { seguranca } = require('./middlewares/seguranca');
const { tratarErros } = require('./middlewares/tratarErros');
const authRotas = require('./rotas/authRotas');
const categoriasRotas = require('./rotas/categoriasRotas');
const ocorrenciasRotas = require('./rotas/ocorrenciasRotas');
const relatoriosRotas = require('./rotas/relatoriosRotas');
const agentesRotas = require('./rotas/agentesRotas');

const app = express();
// SEGURANCA: nao anuncia a tecnologia do servidor (facilitaria procurar falhas conhecidas).
app.disable('x-powered-by');
app.use(seguranca);
// SEGURANCA: limita o corpo a 10 kb, para ninguem derrubar o servidor com um JSON gigante.
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'publico'))); // front end

app.use('/auth', authRotas);
app.use('/categorias', categoriasRotas);
app.use('/ocorrencias', ocorrenciasRotas);
app.use('/relatorios', relatoriosRotas);
app.use('/agentes', agentesRotas);

app.use((_req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));
// por ultimo: recebe os erros lancados por qualquer rota ou middleware acima
app.use(tratarErros);

module.exports = app;

// So sobe o servidor quando executado direto (npm start); os testes importam o app.
if (require.main === module) {
  if (!process.env.JWT_SECRET) {
    console.error('Defina JWT_SECRET no arquivo .env (copie de .env.example).');
    process.exit(1);
  }
  const porta = process.env.PORT || 3000;
  app.listen(porta, () => console.log(`Zela rodando em http://localhost:${porta}`));
}
