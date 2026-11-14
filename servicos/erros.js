// Erro de negocio com status HTTP. Lancado nos servicos e tratado em UM lugar
// (middlewares/tratarErros.js).
class ErroApp extends Error {
  constructor(status, mensagem, detalhes) {
    super(mensagem);
    this.status = status;
    this.detalhes = detalhes;
  }
}

// Marca funcoes que ainda serao implementadas pela equipe (responde 501).
function naoImplementado() {
  throw new ErroApp(501, 'Funcionalidade ainda não implementada');
}

module.exports = { ErroApp, naoImplementado };
