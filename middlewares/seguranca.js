// Camada de middleware: cabecalhos de seguranca (sem dependencia extra).
function seguranca(_req, res, next) {
  // SEGURANCA: o navegador nao tenta adivinhar o tipo do arquivo.
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // SEGURANCA: impede que o sistema seja aberto dentro de outro site (clickjacking).
  res.setHeader('X-Frame-Options', 'DENY');
  // SEGURANCA: o endereco interno nao vaza para outros sites.
  res.setHeader('Referrer-Policy', 'no-referrer');
  // O front nao usa script/estilo inline, entao podemos bloquear tudo que nao for do proprio site.
  res.setHeader('Content-Security-Policy', "default-src 'self'");
  next();
}

module.exports = { seguranca };
