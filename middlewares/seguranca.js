// Cabecalhos de seguranca basicos (sem dependencia extra).
function seguranca(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  // O front nao usa script/estilo inline, entao podemos bloquear tudo que nao for do proprio site.
  res.setHeader('Content-Security-Policy', "default-src 'self'");
  next();
}

module.exports = { seguranca };
