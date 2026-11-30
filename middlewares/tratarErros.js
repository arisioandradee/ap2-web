// Camada de middleware: transforma qualquer erro em resposta HTTP, em um unico lugar.

const { ErroApp } = require('../servicos/erros');

// Tratamento CENTRALIZADO de erros: as rotas so lancam; aqui vira resposta HTTP.
// eslint-disable-next-line no-unused-vars
function tratarErros(err, _req, res, _next) {
  if (err instanceof ErroApp) {
    return res.status(err.status).json({ erro: err.message, detalhes: err.detalhes });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ erro: 'JSON inválido' });
  if (err.type === 'entity.too.large') return res.status(413).json({ erro: 'Corpo grande demais' });
  console.error(err); // detalhe fica no log do servidor, nunca na resposta
  res.status(500).json({ erro: 'Erro interno do servidor' });
}

module.exports = { tratarErros };
