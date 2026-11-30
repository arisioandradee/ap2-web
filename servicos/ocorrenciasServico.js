// Camada de servico: regras de negocio das ocorrencias.
// E aqui que o servidor garante as regras (marcadas como REGRA R1..R8, a mesma numeracao do README),
// mesmo que alguem chame a API direto, sem passar pela tela.

const ocorrencias = require('../dados/ocorrenciasDados');
const categorias = require('../dados/categoriasDados');
const { ErroApp } = require('./erros');

const STATUS = ['aberta', 'em_analise', 'resolvida', 'rejeitada'];

const LIMITE_PADRAO = 10;
const LIMITE_MAXIMO = 50;

/**
 * Le um numero inteiro da query string, que chega sempre como texto.
 *
 * @param {*} valor valor recebido
 * @param {number} padrao usado quando o parametro nao vem
 * @param {string} nome nome do parametro, para a mensagem de erro
 * @param {number} minimo menor valor aceito
 * @param {number} maximo maior valor aceito
 * @returns {number} o inteiro validado
 * @throws {ErroApp} 400 se nao for um inteiro dentro da faixa
 */
function lerInteiro(valor, padrao, nome, minimo, maximo) {
  if (valor === undefined || valor === '') return padrao;
  if (!/^\d+$/.test(String(valor)) || Number(valor) < minimo || Number(valor) > maximo)
    throw new ErroApp(400, 'Dados inválidos', [`${nome} deve ser um inteiro entre ${minimo} e ${maximo}`]);
  return Number(valor);
}

/**
 * Define o escopo da consulta pelo papel.
 * REGRA R2 / SEGURANCA: o filtro por dono sai do TOKEN, nunca de um parametro da requisicao.
 *
 * @param {{sub: number, papel: string}} usuario conteudo do token
 * @returns {number|undefined} id do morador, ou undefined (sem filtro) para o agente
 */
const dono = (usuario) => (usuario.papel === 'morador' ? usuario.sub : undefined); // escopo vem do TOKEN

/**
 * Numeros dos cartoes e graficos da Visao geral (GET /ocorrencias/resumo).
 * Todos os status aparecem, mesmo com zero, para a tela nao precisar adivinhar.
 *
 * @param {{sub: number, papel: string}} usuario conteudo do token (o morador ve so os dele)
 * @returns {{total: number, porStatus: object, emAtraso: number, tempoMedioDias: number|null, porCategoria: object[]}}
 */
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

/**
 * Ocorrencias criadas e resolvidas por dia (GET /ocorrencias/serie).
 * Os dias sem movimento entram zerados, para o grafico nao pular datas.
 *
 * @param {{sub: number, papel: string}} usuario conteudo do token
 * @param {{dias?: string}} consulta query string; "dias" de 7 a 90 (padrao 30)
 * @returns {Array<{dia: string, criadas: number, resolvidas: number}>}
 * @throws {ErroApp} 400 se "dias" for invalido
 */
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

/**
 * Lista paginada de ocorrencias (GET /ocorrencias).
 * REGRA R2: o morador so enxerga as proprias; o agente enxerga todas. A paginacao (maximo 50) impede
 * pedir a tabela inteira de uma vez.
 *
 * @param {{sub: number, papel: string}} usuario conteudo do token
 * @param {{status?: string, bairro?: string, pagina?: string, limite?: string}} consulta query string
 * @returns {{itens: object[], total: number, pagina: number, limite: number, totalPaginas: number}}
 * @throws {ErroApp} 400 se algum filtro for invalido
 */
function listar(usuario, { status, bairro, pagina, limite } = {}) {
  if (status && !STATUS.includes(status)) throw new ErroApp(400, 'status inválido');
  // a query string pode trazer lista/objeto (?bairro=a&bairro=b): so texto e aceito
  if (bairro !== undefined && typeof bairro !== 'string') throw new ErroApp(400, 'bairro inválido');
  const numeroPagina = lerInteiro(pagina, 1, 'pagina', 1, 1000000);
  const porPagina = lerInteiro(limite, LIMITE_PADRAO, 'limite', 1, LIMITE_MAXIMO);

  const filtros = {
    // REGRA R2 aplicada aqui: o morador recebe o filtro pelo proprio id, vindo do token.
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

/**
 * Valida e normaliza os campos informados pelo morador (usada ao criar e ao editar).
 * Devolve so os campos permitidos: quem e o autor e qual o status NUNCA vem do corpo.
 *
 * @param {object} corpo corpo recebido
 * @returns {{categoriaId: number, titulo: string, descricao: string, bairro: string, endereco: string}}
 * @throws {ErroApp} 400 campos invalidos ou categoria inexistente
 */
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

/**
 * Registra uma ocorrencia (POST /ocorrencias, morador).
 *
 * REGRA R3: o mesmo morador nao mantem duas ocorrencias ATIVAS da mesma categoria no mesmo endereco.
 * A checagem abaixo da a mensagem clara; o indice unico parcial ux_ocorrencia_ativa_duplicada
 * garante a regra mesmo com duas requisicoes simultaneas.
 *
 * @param {{sub: number}} usuario conteudo do token (o autor vem daqui, nunca do corpo)
 * @param {object} corpo campos da ocorrencia
 * @returns {object} a ocorrencia criada
 * @throws {ErroApp} 400 campos invalidos; 409 duplicada
 */
function criar(usuario, corpo) {
  const campos = validarCampos(corpo);
  const dados = { ...campos, autorId: usuario.sub }; // autor vem do TOKEN verificado

  // REGRA R3 verificada aqui.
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

/**
 * Muda o status de uma ocorrencia (PATCH /ocorrencias/:id/status, agente).
 *
 * REGRA R4: o status so avanca, conforme TRANSICOES.
 * REGRA R5: resolver ou rejeitar exige comentario de pelo menos 5 caracteres.
 * REGRA R7: a mudanca e o historico sao gravados na mesma transacao.
 *
 * @param {{sub: number}} usuario agente que esta mudando (vem do token)
 * @param {number} id id da ocorrencia
 * @param {{status: string, comentario?: string}} corpo novo status e comentario
 * @returns {object} a ocorrencia atualizada
 * @throws {ErroApp} 400 dados invalidos; 404 nao existe; 409 transicao proibida ou alterada por outra pessoa
 */
function mudarStatus(usuario, id, corpo) {
  const { status, comentario } = corpo || {};
  const texto = typeof comentario === 'string' ? comentario.trim() : '';

  const erros = [];
  if (!STATUS.includes(status)) erros.push(`status deve ser um de: ${STATUS.join(', ')}`);
  if (comentario != null && typeof comentario !== 'string') erros.push('comentario deve ser texto');
  if (texto.length > 500) erros.push('comentario deve ter até 500 caracteres');
  // REGRA R5 verificada aqui.
  if (FINAIS.includes(status) && texto.length < 5)
    erros.push('comentario (mínimo de 5 caracteres) é obrigatório para resolver ou rejeitar');
  if (erros.length) throw new ErroApp(400, 'Dados inválidos', erros);

  const atual = ocorrencias.buscarPorId(id);
  if (!atual) throw new ErroApp(404, 'Ocorrência não encontrada');

  // REGRA R4 verificada aqui.
  if (!TRANSICOES[atual.status].includes(status))
    throw new ErroApp(409, `Não é possível mudar de ${ROTULO[atual.status]} para ${ROTULO[status]}`);

  // REGRA R7: grava status e historico juntos; devolve false se o status mudou no meio do caminho.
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

/**
 * Busca a ocorrencia e confere se quem pede pode ve-la.
 * REGRA R2 / SEGURANCA (IDOR): trocar o id na URL nao da acesso a ocorrencia de outro morador.
 *
 * @param {{sub: number, papel: string}} usuario conteudo do token
 * @param {number} id id pedido
 * @returns {object} a ocorrencia
 * @throws {ErroApp} 404 nao existe; 403 se for de outro morador
 */
function buscarComAcesso(usuario, id) {
  const o = ocorrencias.buscarPorId(id);
  if (!o) throw new ErroApp(404, 'Ocorrência não encontrada');
  // REGRA R2: dono do recurso conferido aqui.
  if (usuario.papel === 'morador' && o.autor_id !== usuario.sub)
    throw new ErroApp(403, 'Você só pode ver as suas próprias ocorrências');
  return o;
}

/**
 * Detalhe de uma ocorrencia (GET /ocorrencias/:id).
 *
 * @param {{sub: number, papel: string}} usuario conteudo do token
 * @param {number} id id da ocorrencia
 * @returns {object} a ocorrencia
 * @throws {ErroApp} 404 nao existe; 403 sem acesso
 */
const obter = (usuario, id) => buscarComAcesso(usuario, id);

/**
 * Linha do tempo de uma ocorrencia (GET /ocorrencias/:id/historico), com a mesma regra de acesso.
 *
 * @param {{sub: number, papel: string}} usuario conteudo do token
 * @param {number} id id da ocorrencia
 * @returns {object[]} mudancas de status, da mais antiga para a mais nova
 * @throws {ErroApp} 404 nao existe; 403 sem acesso
 */
function historico(usuario, id) {
  buscarComAcesso(usuario, id);
  return ocorrencias.historico(id);
}

/**
 * Confere se a ocorrencia pode ser editada ou removida por quem pede.
 * REGRA R6: so o autor, e somente enquanto estiver "aberta". Depois que a prefeitura comeca a
 * analisar, o registro vira historico e nao muda mais.
 *
 * @param {{sub: number}} usuario conteudo do token
 * @param {number} id id da ocorrencia
 * @returns {object} a ocorrencia
 * @throws {ErroApp} 404 nao existe; 403 nao e o autor; 409 nao esta mais aberta
 */
function buscarEditavel(usuario, id) {
  const o = ocorrencias.buscarPorId(id);
  if (!o) throw new ErroApp(404, 'Ocorrência não encontrada');
  // REGRA R6 verificada aqui: primeiro o dono, depois o status.
  if (o.autor_id !== usuario.sub) throw new ErroApp(403, 'Só o autor pode alterar esta ocorrência');
  if (o.status !== 'aberta')
    throw new ErroApp(409, `Ocorrência ${ROTULO[o.status]} não pode mais ser alterada`);
  return o;
}

/**
 * Edita a propria ocorrencia (PUT /ocorrencias/:id, morador).
 * A REGRA R3 (duplicata) vale tambem na edicao, ignorando a propria ocorrencia.
 *
 * @param {{sub: number}} usuario conteudo do token
 * @param {number} id id da ocorrencia
 * @param {object} corpo novos campos
 * @returns {object} a ocorrencia atualizada
 * @throws {ErroApp} 400 campos invalidos; 403 nao e o autor; 404 nao existe; 409 nao esta aberta ou duplicada
 */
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

/**
 * Remove a propria ocorrencia (DELETE /ocorrencias/:id, morador).
 *
 * @param {{sub: number}} usuario conteudo do token
 * @param {number} id id da ocorrencia
 * @returns {void}
 * @throws {ErroApp} 403 nao e o autor; 404 nao existe; 409 nao esta aberta
 */
function remover(usuario, id) {
  buscarEditavel(usuario, id);
  ocorrencias.remover(id);
}

/**
 * Relatorio por bairro e status. O acesso exclusivo do agente e garantido na rota.
 *
 * @returns {object[]} totais por bairro
 */
const relatorioPorBairro = () => ocorrencias.relatorioPorBairro();
/**
 * Relatorio de tempo medio de resolucao contra o prazo de cada categoria (rota exclusiva do agente).
 *
 * @returns {object[]} uma linha por categoria
 */
const relatorioTempoMedio = () => ocorrencias.relatorioTempoMedio();

module.exports = {
  listar, resumo, serie, criar, atualizar, mudarStatus, remover, obter, historico,
  relatorioPorBairro, relatorioTempoMedio,
};
