const ocorrencias = require('../dados/ocorrenciasDados');
const categorias = require('../dados/categoriasDados');
const { ErroApp } = require('./erros');

const STATUS = ['aberta', 'em_analise', 'resolvida', 'rejeitada'];

const LIMITE_PADRAO = 10;
const LIMITE_MAXIMO = 50;

// Le um numero inteiro da query string (sempre texto). Ausente -> padrao; invalido -> 400.
function lerInteiro(valor, padrao, nome, minimo, maximo) {
  if (valor === undefined || valor === '') return padrao;
  if (!/^\d+$/.test(String(valor)) || Number(valor) < minimo || Number(valor) > maximo)
    throw new ErroApp(400, 'Dados inválidos', [`${nome} deve ser um inteiro entre ${minimo} e ${maximo}`]);
  return Number(valor);
}

const dono = (usuario) => (usuario.papel === 'morador' ? usuario.sub : undefined); // escopo vem do TOKEN

// GET /ocorrencias/resumo: numeros para os cartoes e graficos da "Visao geral".
// Morador ve so as dele; agente ve tudo. Todos os status aparecem (mesmo com zero).
function resumo(usuario) {
  const bruto = ocorrencias.resumo({ autorId: dono(usuario) });
  const porStatus = Object.fromEntries(STATUS.map((s) => [s, 0]));
  for (const linha of bruto.porStatus) porStatus[linha.status] = linha.total;
  return {
    total: Object.values(porStatus).reduce((soma, n) => soma + n, 0),
    porStatus,
    emAtraso: bruto.emAtraso,
    tempoMedioDias: bruto.tempoMedioDias, // null quando ainda nao ha resolvidas
    porCategoria: bruto.porCategoria,
  };
}

// GET /ocorrencias/serie?dias=30: criadas e resolvidas por dia, com os dias sem movimento zerados.
function serie(usuario, { dias } = {}) {
  const quantidade = lerInteiro(dias, 30, 'dias', 7, 90);
  const hoje = Date.now();
  const lista = [];
  for (let i = quantidade - 1; i >= 0; i--) lista.push(new Date(hoje - i * 86400000).toISOString().slice(0, 10));

  const { criadas, resolvidas } = ocorrencias.serieDiaria({ autorId: dono(usuario), desde: lista[0] });
  const criadasPorDia = new Map(criadas.map((l) => [l.dia, l.total]));
  const resolvidasPorDia = new Map(resolvidas.map((l) => [l.dia, l.total]));
  return lista.map((dia) => ({ dia, criadas: criadasPorDia.get(dia) ?? 0, resolvidas: resolvidasPorDia.get(dia) ?? 0 }));
}

// GET /ocorrencias: o morador so enxerga o que e dele; o agente enxerga tudo. O filtro por dono
// vem do TOKEN, nunca de parametro da requisicao. A resposta e paginada (padrao 10, maximo 50).
function listar(usuario, { status, bairro, pagina, limite } = {}) {
  if (status && !STATUS.includes(status)) throw new ErroApp(400, 'status inválido');
  // a query string pode trazer lista/objeto (?bairro=a&bairro=b): so texto e aceito
  if (bairro !== undefined && typeof bairro !== 'string') throw new ErroApp(400, 'bairro inválido');
  const numeroPagina = lerInteiro(pagina, 1, 'pagina', 1, 1000000);
  const porPagina = lerInteiro(limite, LIMITE_PADRAO, 'limite', 1, LIMITE_MAXIMO);

  const filtros = {
    autorId: usuario.papel === 'morador' ? usuario.sub : undefined,
    status,
    bairro,
  };
  const total = ocorrencias.contar(filtros);
  const itens = ocorrencias.listar({ ...filtros, limite: porPagina, deslocamento: (numeroPagina - 1) * porPagina });
  return {
    itens,
    total,
    pagina: numeroPagina,
    limite: porPagina,
    totalPaginas: Math.max(1, Math.ceil(total / porPagina)),
  };
}

const MENSAGEM_DUPLICADA = 'Você já tem uma ocorrência em aberto dessa categoria nesse endereço';

// Valida e normaliza os campos que o morador informa (usado ao criar e ao editar).
// Devolve so os campos do corpo; quem e o autor NUNCA vem daqui.
function validarCampos(corpo) {
  const { categoriaId, titulo, descricao, bairro, endereco } = corpo || {};

  const erros = [];
  if (!Number.isInteger(categoriaId)) erros.push('categoriaId deve ser inteiro');
  if (typeof titulo !== 'string' || titulo.trim().length < 5 || titulo.trim().length > 100)
    erros.push('titulo deve ter de 5 a 100 caracteres');
  if (typeof descricao !== 'string' || descricao.trim().length < 10 || descricao.trim().length > 1000)
    erros.push('descricao deve ter de 10 a 1000 caracteres');
  if (typeof bairro !== 'string' || bairro.trim().length < 2 || bairro.trim().length > 60)
    erros.push('bairro deve ter de 2 a 60 caracteres');
  if (typeof endereco !== 'string' || endereco.trim().length < 5 || endereco.trim().length > 150)
    erros.push('endereco deve ter de 5 a 150 caracteres');
  if (erros.length) throw new ErroApp(400, 'Dados inválidos', erros);

  if (!categorias.buscarPorId(categoriaId)) throw new ErroApp(400, 'Categoria inexistente');

  return {
    categoriaId,
    titulo: titulo.trim(),
    descricao: descricao.trim(),
    bairro: bairro.trim(),
    // Normaliza o endereco para a comparacao funcionar ("Rua A,  10" == "rua a, 10").
    endereco: endereco.trim().replace(/\s+/g, ' ').toLowerCase(),
  };
}

// POST /ocorrencias (morador)
// REGRA: o mesmo morador nao mantem duas ocorrencias ATIVAS da mesma categoria no mesmo
// endereco (409). O indice ux_ocorrencia_ativa_duplicada do banco e a ultima barreira
// caso duas requisicoes cheguem ao mesmo tempo.
function criar(usuario, corpo) {
  const campos = validarCampos(corpo);
  const dados = { ...campos, autorId: usuario.sub }; // autor vem do TOKEN verificado

  if (ocorrencias.existeAtivaDuplicada(dados.autorId, dados.categoriaId, dados.endereco))
    throw new ErroApp(409, MENSAGEM_DUPLICADA);

  try {
    return ocorrencias.buscarPorId(ocorrencias.inserir(dados));
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new ErroApp(409, MENSAGEM_DUPLICADA);
    throw e;
  }
}

// Transicoes permitidas. O status so avanca; resolvida e rejeitada sao finais.
const TRANSICOES = {
  aberta: ['em_analise', 'rejeitada'],
  em_analise: ['resolvida', 'rejeitada'],
  resolvida: [],
  rejeitada: [],
};
const FINAIS = ['resolvida', 'rejeitada'];
const ROTULO = { aberta: 'aberta', em_analise: 'em análise', resolvida: 'resolvida', rejeitada: 'rejeitada' };

// PATCH /ocorrencias/:id/status (agente)
// REGRA 1: o status so avanca (409 para qualquer transicao fora de TRANSICOES).
// REGRA 2: resolver ou rejeitar exige comentario de resposta/justificativa (400).
// REGRA 3: a mudanca e o registro no historico acontecem na MESMA transacao.
function mudarStatus(usuario, id, corpo) {
  const { status, comentario } = corpo || {};
  const texto = typeof comentario === 'string' ? comentario.trim() : '';

  const erros = [];
  if (!STATUS.includes(status)) erros.push(`status deve ser um de: ${STATUS.join(', ')}`);
  if (comentario != null && typeof comentario !== 'string') erros.push('comentario deve ser texto');
  if (texto.length > 500) erros.push('comentario deve ter até 500 caracteres');
  if (FINAIS.includes(status) && texto.length < 5)
    erros.push('comentario (mínimo de 5 caracteres) é obrigatório para resolver ou rejeitar');
  if (erros.length) throw new ErroApp(400, 'Dados inválidos', erros);

  const atual = ocorrencias.buscarPorId(id);
  if (!atual) throw new ErroApp(404, 'Ocorrência não encontrada');

  if (!TRANSICOES[atual.status].includes(status))
    throw new ErroApp(409, `Não é possível mudar de ${ROTULO[atual.status]} para ${ROTULO[status]}`);

  const gravou = ocorrencias.mudarStatusComHistorico({
    id,
    agenteId: usuario.sub, // quem mudou vem do TOKEN
    statusAnterior: atual.status,
    statusNovo: status,
    comentario: texto || null,
    finalizada: FINAIS.includes(status),
  });
  if (!gravou) throw new ErroApp(409, 'A ocorrência foi alterada por outra pessoa. Atualize e tente de novo');

  return ocorrencias.buscarPorId(id);
}

// Busca a ocorrencia e confere o acesso: 404 se nao existe; 403 se o morador tenta
// ver a ocorrencia de outra pessoa (o agente ve todas). O papel vem do TOKEN.
function buscarComAcesso(usuario, id) {
  const o = ocorrencias.buscarPorId(id);
  if (!o) throw new ErroApp(404, 'Ocorrência não encontrada');
  if (usuario.papel === 'morador' && o.autor_id !== usuario.sub)
    throw new ErroApp(403, 'Você só pode ver as suas próprias ocorrências');
  return o;
}

// GET /ocorrencias/:id
const obter = (usuario, id) => buscarComAcesso(usuario, id);

// GET /ocorrencias/:id/historico (mesma regra de acesso)
function historico(usuario, id) {
  buscarComAcesso(usuario, id);
  return ocorrencias.historico(id);
}

// Para editar ou remover: so o AUTOR (403) e somente enquanto estiver "aberta" (409).
// Depois que a prefeitura comecou a analisar, o registro vira historico e nao muda mais.
function buscarEditavel(usuario, id) {
  const o = ocorrencias.buscarPorId(id);
  if (!o) throw new ErroApp(404, 'Ocorrência não encontrada');
  if (o.autor_id !== usuario.sub) throw new ErroApp(403, 'Só o autor pode alterar esta ocorrência');
  if (o.status !== 'aberta')
    throw new ErroApp(409, `Ocorrência ${ROTULO[o.status]} não pode mais ser alterada`);
  return o;
}

// PUT /ocorrencias/:id (morador)
// Tambem confere a duplicata ao mudar categoria ou endereco (ignorando a propria ocorrencia).
function atualizar(usuario, id, corpo) {
  buscarEditavel(usuario, id);
  const dados = validarCampos(corpo);

  if (ocorrencias.existeAtivaDuplicada(usuario.sub, dados.categoriaId, dados.endereco, id))
    throw new ErroApp(409, MENSAGEM_DUPLICADA);

  try {
    ocorrencias.atualizar(id, dados);
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') throw new ErroApp(409, MENSAGEM_DUPLICADA);
    throw e;
  }
  return ocorrencias.buscarPorId(id);
}

// DELETE /ocorrencias/:id (morador)
function remover(usuario, id) {
  buscarEditavel(usuario, id);
  ocorrencias.remover(id);
}

// GET /relatorios/por-bairro e GET /relatorios/tempo-medio (somente agente; a rota exige o papel)
const relatorioPorBairro = () => ocorrencias.relatorioPorBairro();
const relatorioTempoMedio = () => ocorrencias.relatorioTempoMedio();

module.exports = {
  listar, resumo, serie, criar, atualizar, mudarStatus, remover, obter, historico,
  relatorioPorBairro, relatorioTempoMedio,
};
