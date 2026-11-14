const { verificarToken } = require('../servicos/authServico');
const { ErroApp } = require('../servicos/erros');

// 401 = nao sabemos quem voce e (sem token, invalido, adulterado ou expirado).
function autenticar(req, _res, next) {
  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) return next(new ErroApp(401, 'Autenticação necessária'));
  try {
    req.user = verificarToken(token); // { sub, papel, iat, exp }
    next();
  } catch {
    next(new ErroApp(401, 'Token inválido ou expirado'));
  }
}

// 403 = sabemos quem voce e, mas o seu papel nao pode isto. Papel vem do TOKEN verificado.
const exigirPapel = (...papeis) => (req, _res, next) =>
  papeis.includes(req.user.papel) ? next() : next(new ErroApp(403, 'Acesso negado para o seu papel'));

module.exports = { autenticar, exigirPapel };
