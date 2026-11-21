// Erro de negocio com status HTTP. Lancado nos servicos e tratado em UM lugar
// (middlewares/tratarErros.js).
class ErroApp extends Error {
  constructor(status, mensagem, detalhes) {
    super(mensagem);
    this.status = status;
    this.detalhes = detalhes;
  }
}

module.exports = { ErroApp };
