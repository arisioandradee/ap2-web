// Camada de servico: cadastro, login e tokens.
// Valida a entrada, guarda a senha somente em hash (bcrypt) e emite o JWT.

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const usuarios = require('../dados/usuariosDados');
const { ErroApp } = require('./erros');

const CUSTO_HASH = 10;
const EXPIRACAO = '1h';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Hash de mentira: comparamos contra ele quando o e-mail nao existe, para o
// login demorar o mesmo tempo e nao revelar se o e-mail esta cadastrado.
const HASH_FALSO = bcrypt.hashSync('senha-falsa-para-tempo-constante', CUSTO_HASH);

/**
 * Le o segredo de assinatura do JWT do ambiente.
 * SEGURANCA: o segredo fica no .env, fora do codigo e do Git.
 *
 * @returns {string} o valor de JWT_SECRET
 * @throws {Error} se a variavel nao estiver definida
 */
function segredo() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET nao definido (veja .env.example)');
  return process.env.JWT_SECRET;
}

/**
 * Valida os dados e cria um usuario. Usada pelo autocadastro e pelo cadastro de agentes.
 *
 * SEGURANCA: o papel e decidido por quem chama, nunca lido do corpo da requisicao.
 *
 * @param {{nome: string, email: string, senha: string}} dados corpo recebido
 * @param {'morador'|'agente'} papel papel definido pelo servidor
 * @returns {Promise<{id: number, nome: string, email: string, papel: string}>} o usuario criado, sem a senha
 * @throws {ErroApp} 400 se algum campo for invalido; 409 se o e-mail ja estiver cadastrado
 */
async function criarUsuario({ nome, email, senha } = {}, papel) {
  const erros = [];
  // Validacao no servidor: tipo, formato e faixa de cada campo.
  if (typeof nome !== 'string' || nome.trim().length < 2 || nome.trim().length > 100)
    erros.push('nome deve ter de 2 a 100 caracteres');
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()))
    erros.push('e-mail inválido');
  if (typeof senha !== 'string' || senha.length < 8 || !/[A-Za-z]/.test(senha) || !/\d/.test(senha))
    erros.push('senha deve ter 8+ caracteres, com letra e número');
  if (erros.length) throw new ErroApp(400, 'Dados inválidos', erros);

  const emailNormalizado = email.trim().toLowerCase();
  if (usuarios.buscarPorEmail(emailNormalizado)) throw new ErroApp(409, 'E-mail já cadastrado');

  // SEGURANCA: so o hash com sal (bcrypt) vai para o banco; a senha em texto nunca e gravada.
  const senhaHash = await bcrypt.hash(senha, CUSTO_HASH);
  try {
    const id = usuarios.inserir({ nome: nome.trim(), email: emailNormalizado, senhaHash, papel });
    return { id, nome: nome.trim(), email: emailNormalizado, papel };
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new ErroApp(409, 'E-mail já cadastrado'); // corrida
    throw e;
  }
}

/**
 * Autocadastro publico.
 * REGRA R1: sempre cria um "morador", mesmo que o corpo envie outro papel.
 *
 * @param {{nome: string, email: string, senha: string}} dados corpo recebido
 * @returns {Promise<object>} o morador criado
 * @throws {ErroApp} 400 campos invalidos; 409 e-mail ja cadastrado
 */
const cadastrar = (dados) => criarUsuario(dados, 'morador');

/**
 * Cria outro agente da prefeitura. A rota so deixa um agente logado chegar aqui.
 *
 * @param {{nome: string, email: string, senha: string}} dados corpo recebido
 * @returns {Promise<object>} o agente criado
 * @throws {ErroApp} 400 campos invalidos; 409 e-mail ja cadastrado
 */
const cadastrarAgente = (dados) => criarUsuario(dados, 'agente');

/**
 * Lista os agentes para a tela de gestao.
 *
 * @returns {Array<{id: number, nome: string, email: string, criado_em: string}>} nunca inclui o hash da senha
 */
const listarAgentes = () => usuarios.listarPorPapel('agente');

/**
 * Confere as credenciais e emite o token.
 *
 * @param {{email: string, senha: string}} credenciais corpo recebido
 * @returns {Promise<{token: string, usuario: object}>} JWT (1 hora) e os dados publicos do usuario
 * @throws {ErroApp} 400 se faltar e-mail ou senha; 401 se as credenciais nao conferirem
 */
async function login({ email, senha }) {
  if (typeof email !== 'string' || typeof senha !== 'string')
    throw new ErroApp(400, 'Informe e-mail e senha');

  const usuario = usuarios.buscarPorEmail(email.trim().toLowerCase());
  // SEGURANCA: sem usuario, compara com um hash falso; o tempo de resposta fica igual.
  const ok = await bcrypt.compare(senha, usuario ? usuario.senha_hash : HASH_FALSO);
  // Mensagem unica: nao diz se foi o e-mail ou a senha que errou.
  if (!usuario || !ok) throw new ErroApp(401, 'Credenciais inválidas');

  // Payload minimo: so id (sub) e papel. Nada sensivel: JWT nao e criptografado.
  const token = jwt.sign({ sub: usuario.id, papel: usuario.papel }, segredo(), {
    algorithm: 'HS256',
    expiresIn: EXPIRACAO,
  });
  return {
    token,
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel },
  };
}

/**
 * Valida a assinatura e a validade de um JWT.
 * SEGURANCA: o algoritmo aceito e fixado (HS256), para um token nao escolher como sera verificado.
 *
 * @param {string} token JWT recebido no cabecalho Authorization
 * @returns {{sub: number, papel: string, iat: number, exp: number}} conteudo do token
 * @throws {Error} se o token for invalido, adulterado ou expirado
 */
function verificarToken(token) {
  return jwt.verify(token, segredo(), { algorithms: ['HS256'] });
}

module.exports = { cadastrar, cadastrarAgente, listarAgentes, login, verificarToken };
