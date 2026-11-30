// Camada de middleware: limite de tentativas de login.

const { ErroApp } = require('../servicos/erros');

// Limite de tentativas de login (protege contra adivinhacao de senha).
// - So conta FALHAS (401). Um login correto zera o contador daquele e-mail.
// - Duas chaves: por e-mail (5 falhas) e por IP (20 falhas), numa janela de 15 minutos.
// - O e-mail inexistente e tratado igual ao existente: nao revela quem tem conta.
// - Fica na memoria do processo: reiniciar o servidor zera os contadores. Atras de um proxy,
//   e preciso configurar "trust proxy" no Express para o IP ser o do cliente.
const JANELA_MS = 15 * 60 * 1000;
const MAX_POR_EMAIL = 5;
const MAX_POR_IP = 20;
const LIMITE_DE_CHAVES = 5000; // evita crescer sem fim se alguem varrer e-mails

const falhas = new Map(); // chave -> { total, desde }

const chaveEmail = (req) => `e:${String(req.body?.email ?? '').trim().toLowerCase()}`;
const chaveIp = (req) => `i:${req.ip}`;

// Milissegundos que faltam para liberar a chave; 0 se nao esta bloqueada.
function bloqueioRestante(chave, maximo, agora) {
  const registro = falhas.get(chave);
  if (!registro) return 0;
  if (agora - registro.desde >= JANELA_MS) {
    falhas.delete(chave); // janela vencida
    return 0;
  }
  return registro.total >= maximo ? registro.desde + JANELA_MS - agora : 0;
}

function somarFalha(chave, agora) {
  const registro = falhas.get(chave);
  if (!registro || agora - registro.desde >= JANELA_MS) falhas.set(chave, { total: 1, desde: agora });
  else registro.total += 1;
}

function limparVencidas(agora) {
  if (falhas.size < LIMITE_DE_CHAVES) return;
  for (const [chave, r] of falhas) if (agora - r.desde >= JANELA_MS) falhas.delete(chave);
}

// Middleware: roda ANTES de conferir a senha.
function antes(req, res, next) {
  const agora = Date.now();
  const restante = Math.max(
    bloqueioRestante(chaveEmail(req), MAX_POR_EMAIL, agora),
    bloqueioRestante(chaveIp(req), MAX_POR_IP, agora)
  );
  if (restante > 0) {
    res.set('Retry-After', String(Math.ceil(restante / 1000)));
    return next(new ErroApp(429, `Muitas tentativas de login. Tente novamente em ${Math.ceil(restante / 60000)} minuto(s).`));
  }
  next();
}

function registrarFalha(req) {
  const agora = Date.now();
  limparVencidas(agora);
  somarFalha(chaveEmail(req), agora);
  somarFalha(chaveIp(req), agora);
}

function registrarSucesso(req) {
  falhas.delete(chaveEmail(req)); // o IP continua contando: um IP nao "se limpa" acertando uma conta
}

// Usado nos testes.
function reiniciar() {
  falhas.clear();
}

module.exports = { antes, registrarFalha, registrarSucesso, reiniciar, JANELA_MS, MAX_POR_EMAIL, MAX_POR_IP };
