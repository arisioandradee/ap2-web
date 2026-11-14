const categorias = require('../dados/categoriasDados');

// Exemplo do padrao de camadas: a rota chama o servico, o servico chama a camada de dados.
const listar = () => categorias.listar();

// TODO: criar, atualizar e remover categorias (somente agente).
// Regra sugerida: nao remover categoria que ja tem ocorrencias (409).

module.exports = { listar };
