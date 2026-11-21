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

function segredo() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET nao definido (veja .env.example)');
  return process.env.JWT_SECRET;
}

// Validacao e criacao compartilhadas. O PAPEL e decidido por quem chama (nunca vem do corpo).
async function criarUsuario({ nome, email, senha } = {}, papel) {
  const erros = [];
  if (typeof nome !== 'string' || nome.trim().length < 2 || nome.trim().length > 100)
    erros.push('nome deve ter de 2 a 100 caracteres');
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()))
    erros.push('e-mail inválido');
  if (typeof senha !== 'string' || senha.length < 8 || !/[A-Za-z]/.test(senha) || !/\d/.test(senha))
    erros.push('senha deve ter 8+ caracteres, com letra e número');
  if (erros.length) throw new ErroApp(400, 'Dados inválidos', erros);

  const emailNormalizado = email.trim().toLowerCase();
  if (usuarios.buscarPorEmail(emailNormalizado)) throw new ErroApp(409, 'E-mail já cadastrado');

  const senhaHash = await bcrypt.hash(senha, CUSTO_HASH);
  try {
    const id = usuarios.inserir({ nome: nome.trim(), email: emailNormalizado, senhaHash, papel });
    return { id, nome: nome.trim(), email: emailNormalizado, papel };
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new ErroApp(409, 'E-mail já cadastrado'); // corrida
    throw e;
  }
}

// Autocadastro publico: sempre "morador", mesmo que o corpo envie outro papel.
const cadastrar = (dados) => criarUsuario(dados, 'morador');

// Rota exclusiva de agente (exigirPapel): so um agente ja logado cria outro agente.
const cadastrarAgente = (dados) => criarUsuario(dados, 'agente');

// Lista de agentes para a tela de gestao (nunca inclui o hash da senha).
const listarAgentes = () => usuarios.listarPorPapel('agente');

async function login({ email, senha }) {
  if (typeof email !== 'string' || typeof senha !== 'string')
    throw new ErroApp(400, 'Informe e-mail e senha');

  const usuario = usuarios.buscarPorEmail(email.trim().toLowerCase());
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

function verificarToken(token) {
  return jwt.verify(token, segredo(), { algorithms: ['HS256'] });
}

module.exports = { cadastrar, cadastrarAgente, listarAgentes, login, verificarToken };
