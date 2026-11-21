// Regras da senha, as mesmas que o servidor confere (servicos/authServico.js).
// Servem para o formulario de "Criar conta" mostrar, enquanto a pessoa digita, o que ja foi atendido.
// O servidor continua sendo quem decide: estas regras so orientam.
export const TAMANHO_MINIMO = 8;

export function avaliarSenha(senha) {
  const texto = typeof senha === 'string' ? senha : '';
  const regras = {
    tamanho: texto.length >= TAMANHO_MINIMO,
    letra: /[A-Za-z]/.test(texto),
    numero: /\d/.test(texto),
  };
  return { ...regras, valida: Object.values(regras).every(Boolean) };
}
