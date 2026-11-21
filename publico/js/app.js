import { api, sessao, mensagemDeErro } from './api.js';
import { el, mostrar, mensagem, montarLista, estadoCarregando, estadoVazio, estadoErro } from './ui.js';
import { icone } from './icones.js';
import { rosca, linhas, barras, barrasEmpilhadas, metas, legenda } from './graficos.js';
import {
  ROTULO_STATUS, ROTULO_PAPEL, iniciaisDe, formatarData, formatarDataHora, descreverPrazo, numeroBR,
} from './formatar.js';
import { avaliarSenha } from './senha.js';
import { desenharTrilhas } from './entrada.js';

const $ = (id) => document.getElementById(id);

// ---------- navegacao entre telas ----------
// Preenche o avatar, o nome e o papel (barra do topo e painel do usuario).
function preencherUsuario(u) {
  const iniciais = iniciaisDe(u.nome);
  $('usuario-avatar').textContent = iniciais;
  $('usuario-avatar-grande').textContent = iniciais;
  $('usuario-nome').textContent = u.nome;
  $('usuario-nome-curto').textContent = u.nome.trim().split(/\s+/)[0];
  $('usuario-email').textContent = u.email ?? '';
  $('usuario-papel').textContent = ROTULO_PAPEL[u.papel] ?? u.papel;
}

function atualizarTela() {
  const usuario = sessao.token ? sessao.usuario : null;
  mostrar($('tela-auth'), !usuario);
  mostrar($('tela-app'), !!usuario);
  document.body.classList.toggle('tela-entrada', !usuario); // a entrada ocupa a tela inteira, sem topo nem menu
  fecharPainelDoUsuario();
  fecharGaveta();
  if (!usuario) {
    document.title = tituloDaEntrada();
    esconderSenhas();
    // foco no primeiro campo, so em telas com mouse (no celular abriria o teclado sem a pessoa pedir)
    if (window.matchMedia('(hover: hover)').matches) {
      (modoLogin ? $('form-login').elements.email : $('form-cadastro').elements.nome).focus();
    }
    return;
  }

  mostrar($('bloco-detalhe'), false); // sempre comeca na lista
  mostrar($('cartao-lista'), true);
  cancelarEdicao();
  cancelarEdicaoCategoria();
  mensagem($('msg-ocorrencia'), '');
  mensagem($('msg-lista'), '');
  mensagem($('msg-categoria'), '');
  mensagem($('msg-novo-agente'), '');
  $('form-agente').reset(); // nunca deixa a senha de um agente anterior no formulario
  preencherUsuario(usuario);
  const ehAgente = usuario.papel === 'agente';
  $('ocorrencias-titulo').textContent = ehAgente ? 'Ocorrências' : 'Minhas ocorrências';
  $('ocorrencias-desc').textContent = ehAgente
    ? 'Acompanhe, analise e responda as ocorrências registradas pelos moradores.'
    : 'Acompanhe o que você registrou e o que a prefeitura já respondeu.';
  mostrar($('btn-nova-rapida'), !ehAgente);
  mostrar($('bloco-agente'), usuario.papel === 'agente');
  mostrar($('nav-agente'), usuario.papel === 'agente');
  mostrar($('nav-morador'), usuario.papel === 'morador');
  mostrarVisao('geral');
  carregarGeral();
  if (usuario.papel === 'morador') carregarCategorias();
  if (usuario.papel === 'agente') {
    $('filtro-status').value = '';
    mensagem($('msg-agente'), '');
    carregarBairros();
  }
  carregarOcorrencias({ pagina: 1 });
}

document.addEventListener('sessao-expirada', () => {
  mensagem($('aviso-global'), 'Sua sessão expirou. Entre novamente.');
  atualizarTela();
});

$('btn-sair').addEventListener('click', () => {
  sessao.limpar();
  mensagem($('aviso-global'), '');
  atualizarTela();
});

// ---------- menu lateral: secoes, gaveta (celular), recolher e painel do usuario ----------
const VISOES = ['geral', 'ocorrencias', 'nova', 'relatorios', 'categorias', 'agentes'];

function tituloDaVisao(nome) {
  const agente = sessao.usuario?.papel === 'agente';
  if (nome === 'geral') return 'Visão geral';
  if (nome === 'ocorrencias') return agente ? 'Ocorrências' : 'Minhas ocorrências';
  if (nome === 'nova') return editandoId !== null ? 'Editar ocorrência' : 'Nova ocorrência';
  return { relatorios: 'Relatórios', categorias: 'Categorias', agentes: 'Agentes' }[nome];
}

// Mostra uma secao, marca o item do menu e atualiza o titulo da barra e da aba do navegador.
function mostrarVisao(nome) {
  for (const v of VISOES) mostrar($(`visao-${v}`), v === nome);
  document.querySelectorAll('.menu-item[data-visao]').forEach((b) => {
    const ativo = b.dataset.visao === nome;
    b.classList.toggle('ativo', ativo);
    if (ativo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const titulo = tituloDaVisao(nome);
  $('topo-secao').textContent = titulo;
  document.title = `Zela — ${titulo}`;
  if (nome !== 'ocorrencias') mensagem($('msg-lista'), ''); // o aviso da lista nao acompanha outras secoes
}

// foco no primeiro campo, so em telas com mouse (no celular abriria o teclado sem a pessoa pedir)
function focarSeMouse(campo) {
  if (window.matchMedia('(hover: hover)').matches) campo.focus();
}

// Vai para uma secao pelo menu e carrega o que ela precisa.
function irPara(nome) {
  if (nome === 'nova') cancelarEdicao(); // pelo menu e sempre uma ocorrencia nova
  mostrarVisao(nome);
  window.scrollTo(0, 0);
  if (nome === 'geral') carregarGeral();
  if (nome === 'ocorrencias') voltarParaLista(); // fecha o detalhe, se estiver aberto
  if (nome === 'nova') {
    mensagem($('msg-ocorrencia'), '');
    carregarCategorias();
    focarSeMouse($('form-ocorrencia').elements.titulo);
  }
  if (nome === 'relatorios') carregarRelatorios();
  if (nome === 'categorias') carregarListaCategorias();
  if (nome === 'agentes') carregarListaAgentes();
}

document.querySelectorAll('.menu-item[data-visao]').forEach((botao) =>
  botao.addEventListener('click', () => {
    irPara(botao.dataset.visao);
    fecharGaveta();
  }));

// gaveta: no celular o menu abre por cima da tela
function abrirGaveta() {
  document.body.classList.add('menu-aberto');
  $('menu-abrir').setAttribute('aria-expanded', 'true');
}
function fecharGaveta() {
  document.body.classList.remove('menu-aberto');
  $('menu-abrir').setAttribute('aria-expanded', 'false');
}
$('menu-abrir').addEventListener('click', abrirGaveta);
$('menu-fechar').addEventListener('click', fecharGaveta);
$('menu-fundo').addEventListener('click', fecharGaveta);

// recolher: no computador o menu vira so icones; a escolha fica guardada neste navegador
const CHAVE_MENU = 'zela_menu';
function definirMenuRecolhido(recolhido, guardar = true) {
  if (recolhido) document.documentElement.dataset.menu = 'recolhido';
  else delete document.documentElement.dataset.menu;
  const botao = $('menu-recolher');
  const texto = recolhido ? 'Expandir menu' : 'Recolher menu';
  botao.setAttribute('aria-pressed', String(recolhido));
  botao.title = texto;
  botao.querySelector('.menu-rotulo').textContent = texto;
  if (guardar) {
    try { localStorage.setItem(CHAVE_MENU, recolhido ? 'recolhido' : 'aberto'); } catch { /* sem armazenamento: tudo bem */ }
  }
}
$('menu-recolher').addEventListener('click', () =>
  definirMenuRecolhido(document.documentElement.dataset.menu !== 'recolhido'));
try {
  if (localStorage.getItem(CHAVE_MENU) === 'recolhido') definirMenuRecolhido(true, false);
} catch { /* sem armazenamento: menu aberto */ }

// painel do usuario (avatar no canto superior direito): nome, e-mail, papel e Sair
function fecharPainelDoUsuario(devolverFoco = false) {
  if ($('usuario-painel').hidden) return;
  $('usuario-painel').hidden = true;
  $('usuario-botao').setAttribute('aria-expanded', 'false');
  if (devolverFoco) $('usuario-botao').focus();
}
$('usuario-botao').addEventListener('click', () => {
  const abrir = $('usuario-painel').hidden;
  $('usuario-painel').hidden = !abrir;
  $('usuario-botao').setAttribute('aria-expanded', String(abrir));
  if (abrir) $('btn-sair').focus();
});
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('.usuario')) fecharPainelDoUsuario(); // clique fora fecha
});
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  fecharPainelDoUsuario(true);
  fecharGaveta();
});

// ---------- entrada: login e criar conta ----------
let modoLogin = true;

const tituloDaEntrada = () => (modoLogin ? 'Zela — Entrar' : 'Zela — Criar conta');

function trocarAba(login) {
  modoLogin = login;
  mostrar($('form-login'), login);
  mostrar($('form-cadastro'), !login);
  mostrar($('troca-login'), login);
  mostrar($('troca-cadastro'), !login);
  $('titulo-entrada').textContent = login ? 'Bem-vindo de volta' : 'Crie sua conta';
  $('subtitulo-entrada').textContent = login
    ? 'Entre com o seu e-mail e a sua senha.'
    : 'Leva menos de um minuto. Depois é só registrar e acompanhar as ocorrências do seu bairro.';
  mensagem($('erro-auth'), '');
  if (!sessao.token) document.title = tituloDaEntrada();
}
// Ao trocar entre entrar e criar conta, o foco vai para o primeiro campo.
$('ir-cadastro').addEventListener('click', () => { trocarAba(false); $('form-cadastro').elements.nome.focus(); });
$('ir-login').addEventListener('click', () => { trocarAba(true); $('form-login').elements.email.focus(); });

// Botao com "carregando": desabilita, mostra o giro e troca o texto.
function carregando(botao, ativo, textoCarregando) {
  const rotulo = botao.querySelector('.rotulo-botao');
  if (ativo) { botao.dataset.rotulo = rotulo.textContent; rotulo.textContent = textoCarregando; }
  else if (botao.dataset.rotulo) rotulo.textContent = botao.dataset.rotulo;
  botao.classList.toggle('carregando', ativo);
  botao.disabled = ativo;
}

// "Olho" do campo de senha: mostra ou esconde o que foi digitado.
function definirSenhaVisivel(botao, visivel) {
  const campo = botao.closest('.campo-senha').querySelector('input');
  campo.type = visivel ? 'text' : 'password';
  botao.setAttribute('aria-pressed', String(visivel));
  botao.setAttribute('aria-label', visivel ? 'Esconder senha' : 'Mostrar senha');
}
document.querySelectorAll('#tela-auth .olho').forEach((botao) =>
  botao.addEventListener('click', () => definirSenhaVisivel(botao, botao.getAttribute('aria-pressed') !== 'true')));
const esconderSenhas = () =>
  document.querySelectorAll('#tela-auth .olho').forEach((b) => definirSenhaVisivel(b, false));

// Requisitos da senha (criar conta): marca o que ja foi atendido enquanto a pessoa digita.
// So orienta: quem decide e o servidor.
function atualizarRegrasDaSenha() {
  const avaliacao = avaliarSenha($('form-cadastro').elements.senha.value);
  document.querySelectorAll('#regras-senha li').forEach((li) =>
    li.classList.toggle('ok', avaliacao[li.dataset.regra]));
}
$('form-cadastro').elements.senha.addEventListener('input', atualizarRegrasDaSenha);

// Digitar de novo apaga o aviso de erro anterior.
document.querySelectorAll('#tela-auth input').forEach((campo) =>
  campo.addEventListener('input', () => mensagem($('erro-auth'), '')));

async function entrar(email, senha) {
  const { token, usuario } = await api('/auth/login', { metodo: 'POST', corpo: { email, senha } });
  sessao.salvar(token, usuario);
  mensagem($('aviso-global'), '');
  atualizarTela();
}

$('form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = ev.target.querySelector('.botao-entrada');
  carregando(botao, true, 'Entrando…');
  try {
    await entrar(f.get('email'), f.get('senha'));
    ev.target.reset();
    esconderSenhas();
    mensagem($('erro-auth'), '');
  } catch (e) {
    mensagem($('erro-auth'), mensagemDeErro(e)); // 401, 429 (muitas tentativas), sem conexao...
  } finally {
    carregando(botao, false);
  }
});

$('form-cadastro').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = ev.target.querySelector('.botao-entrada');
  carregando(botao, true, 'Criando conta…');
  try {
    await api('/auth/cadastro', {
      metodo: 'POST', corpo: { nome: f.get('nome'), email: f.get('email'), senha: f.get('senha') },
    });
    await entrar(f.get('email'), f.get('senha'));
    ev.target.reset();
    esconderSenhas();
    atualizarRegrasDaSenha();
  } catch (e) {
    mensagem($('erro-auth'), mensagemDeErro(e)); // 400 (campos), 409 (e-mail ja cadastrado)...
  } finally {
    carregando(botao, false);
  }
});

// ---------- ocorrencias (lista com os quatro estados) ----------
// O servidor e quem decide as transicoes validas (409 se nao for permitida). Esta tabela so
// evita mostrar botoes que levariam a um erro. Comentario e obrigatorio para resolver e rejeitar.
const ACOES_AGENTE = {
  aberta: [['em_analise', 'Iniciar análise'], ['rejeitada', 'Rejeitar']],
  em_analise: [['resolvida', 'Resolver'], ['rejeitada', 'Rejeitar']],
};
const COMENTARIO_OBRIGATORIO = ['resolvida', 'rejeitada'];
const ICONE_ACAO = { em_analise: 'iniciar', resolvida: 'ok', rejeitada: 'fechar' };

const POR_PAGINA = 5;
let paginaAtual = 1;

// Carrega uma pagina da lista (a paginacao e feita no servidor). Sem argumento, recarrega a
// pagina em que o usuario esta; filtros e novos registros pedem { pagina: 1 }.
function carregarOcorrencias({ pagina = paginaAtual } = {}) {
  const agente = sessao.usuario?.papel === 'agente';
  const filtros = new URLSearchParams({ limite: String(POR_PAGINA) });
  if (agente && $('filtro-status').value) filtros.set('status', $('filtro-status').value);
  if (agente && $('filtro-bairro').value) filtros.set('bairro', $('filtro-bairro').value);
  const filtrado = filtros.has('status') || filtros.has('bairro');
  let resposta = null;

  const lista = montarLista($('lista-ocorrencias'), {
    carregar: async () => {
      filtros.set('pagina', String(pagina));
      let r = await api(`/ocorrencias?${filtros}`);
      if (r.itens.length === 0 && r.total > 0 && r.pagina > r.totalPaginas) {
        // a pagina deixou de existir (ex.: o ultimo item dela foi removido): vai para a ultima
        filtros.set('pagina', String(r.totalPaginas));
        r = await api(`/ocorrencias?${filtros}`);
      }
      resposta = r;
      paginaAtual = r.pagina;
      return r.itens;
    },
    textoVazio: !agente ? 'Você ainda não registrou ocorrências.'
      : filtrado ? 'Nenhuma ocorrência com esses filtros.' : 'Nenhuma ocorrência registrada.',
    desenhar: (o) => desenharOcorrencia(o, agente),
  });
  return lista.then(() => desenharPaginacao(resposta));
}

// Controles "Anterior | Pagina X de Y | Proxima". So aparecem quando ha mais de uma pagina.
function desenharPaginacao(r) {
  const nav = $('paginacao');
  if (!r || r.totalPaginas <= 1) {
    nav.replaceChildren();
    mostrar(nav, false);
    return;
  }
  nav.replaceChildren(
    el('button', {
      type: 'button', class: 'secundario pequeno-btn', disabled: r.pagina <= 1 ? '' : null,
      onclick: () => carregarOcorrencias({ pagina: r.pagina - 1 }),
    }, icone('esquerda', 14), 'Anterior'),
    el('span', { class: 'pequeno', 'aria-live': 'polite' },
      `Página ${r.pagina} de ${r.totalPaginas} · ${r.total} ocorrência(s)`),
    el('button', {
      type: 'button', class: 'secundario pequeno-btn', disabled: r.pagina >= r.totalPaginas ? '' : null,
      onclick: () => carregarOcorrencias({ pagina: r.pagina + 1 }),
    }, 'Próxima', icone('direita', 14)));
  mostrar(nav, true);
}

function desenharOcorrencia(o, agente) {
  const linha = el('div', { class: 'linha' },
    el('div', { class: 'rel-info' },
      el('button', { type: 'button', class: 'link-titulo', onclick: () => abrirDetalhe(o.id) }, o.titulo),
      el('div', { class: 'pequeno' },
        `${o.categoria_nome} · ${o.bairro} · ${o.endereco} · ${formatarData(o.criado_em)}` +
        (agente ? ` · ${o.autor_nome}` : ''))),
    el('span', { class: `selo ${o.status}` }, ROTULO_STATUS[o.status] || o.status));

  // Morador: so pode alterar a propria ocorrencia enquanto aberta. O servidor confere
  // (403 se nao for dele, 409 se ja nao estiver aberta); o botao so evita o clique inutil.
  if (!agente && o.status === 'aberta') {
    linha.append(el('div', { class: 'acoes' },
      el('button', { type: 'button', class: 'secundario pequeno-btn', onclick: () => iniciarEdicao(o) }, icone('editar', 14), 'Editar'),
      el('button', { type: 'button', class: 'perigo pequeno-btn', onclick: () => removerOcorrencia(o) }, icone('lixeira', 14), 'Remover')));
  }

  const acoes = agente ? ACOES_AGENTE[o.status] : null;
  if (acoes) {
    const painel = el('div', { class: 'acao-status', hidden: '' });
    linha.append(el('div', { class: 'acoes' },
      ...acoes.map(([novoStatus, rotulo]) =>
        el('button', {
          type: 'button',
          class: novoStatus === 'rejeitada' ? 'perigo pequeno-btn' : 'pequeno-btn',
          onclick: () => abrirPainelStatus(painel, o, novoStatus, rotulo),
        }, icone(ICONE_ACAO[novoStatus], 14), rotulo))));
    linha.append(painel);
  }
  return linha;
}

// Formulario inline da linha: comentario + confirmar. O resultado vem do servidor.
function abrirPainelStatus(painel, ocorrencia, novoStatus, rotulo) {
  const obrigatorio = COMENTARIO_OBRIGATORIO.includes(novoStatus);
  const comentario = el('textarea', {
    rows: '2', maxlength: '500',
    placeholder: obrigatorio ? 'Explique a resposta ou o motivo (mínimo 5 caracteres)' : 'Comentário (opcional)',
  });
  const erro = el('p', { class: 'erro', role: 'alert', hidden: '' });
  const confirmar = el('button', { type: 'button' }, icone('ok', 15), `Confirmar: ${rotulo.toLowerCase()}`);
  const cancelar = el('button', { type: 'button', class: 'secundario', onclick: () => {
    painel.hidden = true; painel.replaceChildren();
  } }, 'Cancelar');

  confirmar.addEventListener('click', async () => {
    confirmar.disabled = true;
    try {
      await api(`/ocorrencias/${ocorrencia.id}/status`, {
        metodo: 'PATCH', corpo: { status: novoStatus, comentario: comentario.value },
      });
      avisoAgente(`"${ocorrencia.titulo}": ${ROTULO_STATUS[novoStatus].toLowerCase()}.`, true);
      await carregarOcorrencias();
    } catch (e) {
      mensagem(erro, mensagemDeErro(e)); // 400 sem justificativa, 409 transicao invalida...
      confirmar.disabled = false;
    }
  });

  painel.replaceChildren(
    el('label', {}, obrigatorio ? 'Comentário (obrigatório)' : 'Comentário', comentario),
    erro,
    el('div', { class: 'acoes' }, confirmar, cancelar));
  painel.hidden = false;
  comentario.focus();
}

function avisoAgente(texto, sucesso = false) {
  const p = $('msg-agente');
  p.className = sucesso ? 'sucesso' : 'erro';
  mensagem(p, texto);
}

// ---------- detalhe da ocorrencia e linha do tempo ----------
function desenharEvento(h) {
  return el('div', { class: 'evento' },
    el('strong', {}, `${ROTULO_STATUS[h.status_anterior]} → ${ROTULO_STATUS[h.status_novo]}`),
    el('div', { class: 'pequeno' }, `${formatarDataHora(h.criado_em)} · ${h.agente_nome}`),
    ...(h.comentario ? [el('div', { class: 'comentario' }, h.comentario)] : []));
}

async function abrirDetalhe(id) {
  mostrar($('cartao-lista'), false);
  mostrar($('bloco-agente'), false);
  mostrar($('bloco-detalhe'), true);
  window.scrollTo(0, 0);

  const area = $('detalhe-conteudo');
  area.replaceChildren(el('div', { class: 'estado carregando' }, 'Carregando…'));
  $('linha-do-tempo').replaceChildren();
  try {
    const o = await api(`/ocorrencias/${id}`); // 403 se nao for do morador; 404 se nao existe
    const prazo = descreverPrazo(o);
    area.replaceChildren(
      el('div', { class: 'detalhe-cabecalho' },
        el('h2', {}, o.titulo),
        el('span', { class: `selo ${o.status}` }, ROTULO_STATUS[o.status])),
      el('div', { class: 'pequeno' }, `${o.categoria_nome} · ${o.bairro} · ${o.endereco}`),
      el('div', { class: 'pequeno' }, `Registrada em ${formatarDataHora(o.criado_em)} por ${o.autor_nome}`),
      el('div', { class: `prazo ${prazo.classe}`.trim() }, prazo.texto),
      el('p', { class: 'descricao' }, o.descricao));
    await montarLista($('linha-do-tempo'), {
      carregar: () => api(`/ocorrencias/${id}/historico`),
      textoVazio: 'Ainda sem movimentações da prefeitura.',
      desenhar: desenharEvento,
    });
  } catch (e) {
    area.replaceChildren(el('div', { class: 'estado erro' }, `Não foi possível abrir a ocorrência: ${mensagemDeErro(e)}`));
  }
}

function voltarParaLista() {
  const papel = sessao.usuario?.papel;
  mostrar($('bloco-detalhe'), false);
  mostrar($('cartao-lista'), true);
  mostrar($('bloco-agente'), papel === 'agente');
  carregarOcorrencias();
}
$('btn-voltar').addEventListener('click', voltarParaLista);

// ---------- filtros do agente ----------
async function carregarBairros() {
  const sel = $('filtro-bairro');
  const atual = sel.value;
  try {
    const bairros = await api('/relatorios/por-bairro');
    sel.replaceChildren(
      el('option', { value: '' }, 'Todos'),
      ...bairros.map((b) => el('option', { value: b.bairro }, `${b.bairro} (${b.total})`)));
    sel.value = [...sel.options].some((op) => op.value === atual) ? atual : '';
  } catch (e) {
    avisoAgente(`Não foi possível carregar os bairros: ${e.message}`);
  }
}

// Mudou o filtro: volta para a primeira pagina.
$('filtro-status').addEventListener('change', () => carregarOcorrencias({ pagina: 1 }));
$('filtro-bairro').addEventListener('change', () => carregarOcorrencias({ pagina: 1 }));
$('form-filtros').addEventListener('submit', (ev) => ev.preventDefault());
$('btn-limpar-filtros').addEventListener('click', () => {
  $('filtro-status').value = '';
  $('filtro-bairro').value = '';
  carregarOcorrencias({ pagina: 1 });
});

// ---------- nova ocorrencia (morador) ----------
async function carregarCategorias() {
  const sel = $('sel-categoria');
  try {
    const categorias = await api('/categorias');
    sel.replaceChildren(...categorias.map((c) =>
      el('option', { value: c.id }, `${c.nome} (prazo de ${c.prazo_dias} dias)`)));
  } catch (e) {
    sel.replaceChildren(el('option', { value: '' }, 'Erro ao carregar categorias'));
  }
}

// Erros do formulario (400, 409 de duplicata...) ficam no proprio formulario.
function avisoOcorrencia(texto, sucesso = false) {
  const p = $('msg-ocorrencia');
  p.className = sucesso ? 'sucesso' : 'erro';
  mensagem(p, texto);
}

// Resultado de criar, editar e remover aparece em cima da lista (que e para onde a pessoa volta).
function avisoLista(texto, sucesso = false) {
  const p = $('msg-lista');
  p.className = sucesso ? 'sucesso' : 'erro';
  mensagem(p, texto);
}


// ---------- visao geral: numeros e graficos (agente ve tudo; morador ve so o que e dele) ----------
const CLASSES_STATUS = ['aberta', 'em_analise', 'resolvida', 'rejeitada'];

function cartaoKpi(classe, nomeIcone, numero, rotulo) {
  return el('div', { class: `kpi ${classe}` },
    el('div', { class: 'kpi-icone' }, icone(nomeIcone, 20)),
    el('div', {}, el('strong', { class: 'kpi-numero' }, String(numero)), el('span', { class: 'kpi-rotulo' }, rotulo)));
}

function cartaoGrafico(titulo, subtitulo, ...conteudo) {
  return el('div', { class: 'cartao cartao-grafico' },
    el('h2', {}, titulo), subtitulo ? el('p', { class: 'cartao-sub' }, subtitulo) : '', ...conteudo);
}

export function montarVisaoGeral(resumo, serie, agente) {
  const frag = document.createDocumentFragment();
  const p = resumo.porStatus;
  frag.append(el('div', { class: 'kpis' },
    cartaoKpi('', 'lista', resumo.total, agente ? 'ocorrências no total' : 'registradas por você'),
    cartaoKpi('aberta', 'pino', p.aberta, 'abertas'),
    cartaoKpi('em_analise', 'relogio', p.em_analise, 'em análise'),
    cartaoKpi('resolvida', 'ok', p.resolvida, 'resolvidas'),
    cartaoKpi('atraso', 'alerta', resumo.emAtraso, 'em atraso'),
    cartaoKpi('', 'tendencia', resumo.tempoMedioDias === null ? '—' : numeroBR(resumo.tempoMedioDias), 'dias, tempo médio')));

  const fatias = CLASSES_STATUS.map((c) => ({ rotulo: ROTULO_STATUS[c], valor: p[c], classe: c }));
  const paineis = el('div', { class: 'paineis' });
  paineis.append(cartaoGrafico('Situação das ocorrências', 'Como estão distribuídas agora.',
    el('div', { class: 'rosca-bloco' }, rosca(fatias), legenda(fatias))));
  paineis.append(cartaoGrafico('Por categoria', 'Quantidade de ocorrências em cada tipo de problema.',
    resumo.porCategoria.length
      ? barras(resumo.porCategoria.map((c) => ({ rotulo: c.categoria, valor: c.total })))
      : estadoVazio('Nenhuma categoria cadastrada.')));
  paineis.append(el('div', { class: 'painel-largo' }, cartaoGrafico(
    `Últimos ${serie.length} dias`, 'Ocorrências criadas e resolvidas por dia.',
    linhas(serie),
    legenda([{ rotulo: 'Criadas', classe: 'criadas' }, { rotulo: 'Resolvidas', classe: 'resolvidas' }], { horizontal: true }),
  )));
  frag.append(paineis);
  return frag;
}

async function carregarGeral() {
  const agente = sessao.usuario?.papel === 'agente';
  $('geral-titulo').textContent = agente ? 'Visão geral' : 'Minha visão geral';
  $('geral-desc').textContent = agente
    ? 'Um retrato do atendimento da prefeitura: status, prazos e ritmo das últimas semanas.'
    : 'Um resumo das ocorrências que você registrou e do que a prefeitura já resolveu.';
  const alvo = $('geral-conteudo');
  alvo.replaceChildren(estadoCarregando(3, 'esqueleto-bloco'));
  try {
    const [resumo, serie] = await Promise.all([api('/ocorrencias/resumo'), api('/ocorrencias/serie?dias=30')]);
    alvo.replaceChildren(montarVisaoGeral(resumo, serie, agente));
  } catch (e) {
    alvo.replaceChildren(estadoErro(e.message, carregarGeral));
  }
}
$('btn-geral-atualizar').addEventListener('click', carregarGeral);

// ---------- relatorios (agente) ----------
function carregarRelatorios() {
  let maximo = 1;
  const porBairro = montarLista($('rel-bairros'), {
    carregar: async () => {
      const linhas = await api('/relatorios/por-bairro');
      maximo = Math.max(1, ...linhas.map((l) => l.total));
      $('rel-grafico-bairros').replaceChildren(
        barrasEmpilhadas(linhas.map((l) => ({ rotulo: l.bairro, partes: [
          { rotulo: 'aberta(s)', valor: l.abertas, classe: 'aberta' },
          { rotulo: 'em análise', valor: l.em_analise, classe: 'em_analise' },
          { rotulo: 'resolvida(s)', valor: l.resolvidas, classe: 'resolvida' },
          { rotulo: 'rejeitada(s)', valor: l.rejeitadas, classe: 'rejeitada' },
        ] }))),
        legenda(CLASSES_STATUS.map((c) => ({ rotulo: ROTULO_STATUS[c], classe: c })), { horizontal: true }));
      return linhas;
    },
    textoVazio: 'Ainda não há ocorrências para o relatório.',
    desenhar: (b) => el('div', { class: 'linha' },
      el('div', { class: 'rel-info' },
        el('strong', {}, b.bairro),
        el('div', { class: 'pequeno' },
          `${b.total} no total · ${b.abertas} aberta(s) · ${b.em_analise} em análise · ` +
          `${b.resolvidas} resolvida(s) · ${b.rejeitadas} rejeitada(s)`))),
  });

  const tempoMedio = montarLista($('rel-tempo'), {
    carregar: async () => {
      const cats = await api('/relatorios/tempo-medio');
      $('rel-grafico-tempo').replaceChildren(
        metas(cats.map((c) => ({ rotulo: c.categoria, valor: c.tempo_medio_dias, meta: c.prazo_dias }))),
        legenda([{ rotulo: 'Dentro do prazo', classe: 'resolvida' }, { rotulo: 'Acima do prazo', classe: 'rejeitada' }], { horizontal: true }));
      return cats;
    },
    textoVazio: 'Nenhuma categoria cadastrada.',
    desenhar: (c) => {
      const acimaDaMedia = c.tempo_medio_dias !== null && c.tempo_medio_dias > c.prazo_dias;
      const alertas = [];
      if (acimaDaMedia) alertas.push('média acima do prazo');
      if (c.resolvidas_fora_do_prazo > 0) alertas.push(`${c.resolvidas_fora_do_prazo} resolvida(s) fora do prazo`);
      if (c.em_atraso > 0) alertas.push(`${c.em_atraso} em atraso`);
      return el('div', { class: 'linha' },
        el('div', { class: 'rel-info' },
          el('strong', {}, c.categoria),
          el('div', { class: 'pequeno' },
            `Prazo de ${c.prazo_dias} dias · ${c.resolvidas} resolvida(s) · ` +
            `tempo médio: ${c.tempo_medio_dias === null ? 'sem resolvidas' : `${numeroBR(c.tempo_medio_dias)} dias`}`)),
        el('div', { class: 'acoes' },
          ...(alertas.length
            ? alertas.map((a) => el('span', { class: 'selo alerta' }, a))
            : [el('span', { class: 'selo resolvida' }, 'sem atrasos')])));
    },
  });
  return Promise.all([porBairro, tempoMedio]);
}

// ---------- gestao de agentes (agente) ----------
// So um agente logado cria outro agente; o servidor confere o papel pelo token (403 para morador).
function avisoNovoAgente(texto, sucesso = false) {
  const p = $('msg-novo-agente');
  p.className = sucesso ? 'sucesso' : 'erro';
  mensagem(p, texto);
}

function carregarListaAgentes() {
  const meuId = sessao.usuario?.id;
  return montarLista($('lista-agentes'), {
    carregar: () => api('/agentes'),
    textoVazio: 'Nenhum agente cadastrado.',
    desenhar: (a) => el('div', { class: 'linha' },
      el('div', { class: 'rel-info' },
        el('strong', {}, a.id === meuId ? `${a.nome} (você)` : a.nome),
        el('div', { class: 'pequeno' }, `${a.email} · cadastrado em ${formatarData(a.criado_em)}`))),
  });
}

$('form-agente').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = $('btn-enviar-agente');
  botao.disabled = true;
  try {
    const criado = await api('/agentes', {
      metodo: 'POST', corpo: { nome: f.get('nome'), email: f.get('email'), senha: f.get('senha') },
    });
    ev.target.reset();
    avisoNovoAgente(`Agente "${criado.nome}" cadastrado.`, true);
    await carregarListaAgentes();
  } catch (e) {
    avisoNovoAgente(mensagemDeErro(e)); // 400 (campos / senha fraca) ou 409 (e-mail ja usado)
  } finally {
    botao.disabled = false;
  }
});

// ---------- gestao de categorias (agente) ----------
// O servidor valida (nome unico, prazo de 1 a 365) e bloqueia a exclusao de categoria
// que ja tem ocorrencias (409). Aqui so mostramos a resposta.
let editandoCategoriaId = null;

function avisoCategoria(texto, sucesso = false) {
  const p = $('msg-categoria');
  p.className = sucesso ? 'sucesso' : 'erro';
  mensagem(p, texto);
}

function modoEdicaoCategoria(ativo) {
  $('titulo-form-categoria').textContent = ativo ? 'Editar categoria' : 'Nova categoria';
  $('btn-enviar-categoria').querySelector('span').textContent = ativo ? 'Salvar alterações' : 'Criar categoria';
  mostrar($('btn-cancelar-categoria'), ativo);
  if (!ativo) editandoCategoriaId = null;
}

function cancelarEdicaoCategoria() {
  $('form-categoria').reset();
  modoEdicaoCategoria(false);
}
$('btn-cancelar-categoria').addEventListener('click', () => {
  cancelarEdicaoCategoria();
  mensagem($('msg-categoria'), '');
});

function carregarListaCategorias() {
  return montarLista($('lista-categorias'), {
    carregar: () => api('/categorias'),
    textoVazio: 'Nenhuma categoria cadastrada.',
    desenhar: (c) => el('div', { class: 'linha' },
      el('div', { class: 'rel-info' },
        el('strong', {}, c.nome),
        el('div', { class: 'pequeno' }, `Prazo de atendimento: ${c.prazo_dias} dias`)),
      el('div', { class: 'acoes' },
        el('button', { type: 'button', class: 'secundario pequeno-btn', onclick: () => editarCategoria(c) }, 'Editar'),
        el('button', { type: 'button', class: 'perigo pequeno-btn', onclick: () => excluirCategoria(c) }, 'Excluir'))),
  });
}

function editarCategoria(c) {
  const f = $('form-categoria').elements;
  editandoCategoriaId = c.id;
  f.nome.value = c.nome;
  f.prazoDias.value = c.prazo_dias;
  modoEdicaoCategoria(true);
  mensagem($('msg-categoria'), '');
  $('form-categoria').scrollIntoView({ behavior: 'smooth', block: 'center' });
  f.nome.focus();
}

async function excluirCategoria(c) {
  if (!confirm(`Excluir a categoria "${c.nome}"?`)) return;
  try {
    await api(`/categorias/${c.id}`, { metodo: 'DELETE' });
    if (editandoCategoriaId === c.id) cancelarEdicaoCategoria();
    avisoCategoria('Categoria excluída.', true);
    await carregarListaCategorias();
  } catch (e) {
    avisoCategoria(mensagemDeErro(e)); // 409: categoria com ocorrencias
  }
}

$('form-categoria').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const editando = editandoCategoriaId !== null;
  const botao = $('btn-enviar-categoria');
  botao.disabled = true;
  try {
    await api(editando ? `/categorias/${editandoCategoriaId}` : '/categorias', {
      metodo: editando ? 'PUT' : 'POST',
      corpo: { nome: f.get('nome'), prazoDias: Number(f.get('prazoDias')) },
    });
    cancelarEdicaoCategoria();
    avisoCategoria(editando ? 'Categoria atualizada.' : 'Categoria criada.', true);
    await carregarListaCategorias();
  } catch (e) {
    avisoCategoria(mensagemDeErro(e)); // 400 campos, 409 nome repetido
  } finally {
    botao.disabled = false;
  }
});

// ---------- editar e remover a propria ocorrencia (morador) ----------
// O mesmo formulario serve para criar e editar: se "editandoId" esta preenchido, o envio e um PUT.
let editandoId = null;

function modoEdicao(ativo) {
  $('titulo-form').textContent = ativo ? 'Editar ocorrência' : 'Nova ocorrência';
  $('btn-enviar-ocorrencia').querySelector('span').textContent = ativo ? 'Salvar alterações' : 'Registrar ocorrência';
  mostrar($('btn-cancelar-edicao'), ativo);
  if (!ativo) editandoId = null;
}

function iniciarEdicao(o) {
  const f = $('form-ocorrencia').elements;
  editandoId = o.id;
  f.categoriaId.value = o.categoria_id;
  f.titulo.value = o.titulo;
  f.bairro.value = o.bairro;
  f.endereco.value = o.endereco;
  f.descricao.value = o.descricao;
  modoEdicao(true);
  mensagem($('msg-ocorrencia'), '');
  mostrar($('bloco-detalhe'), false);
  mostrarVisao('nova'); // a edicao acontece na secao "Nova ocorrencia", ja com os campos preenchidos
  window.scrollTo(0, 0);
  focarSeMouse(f.titulo);
}

function cancelarEdicao() {
  $('form-ocorrencia').reset();
  modoEdicao(false);
}
$('btn-cancelar-edicao').addEventListener('click', () => {
  cancelarEdicao();
  mensagem($('msg-ocorrencia'), '');
  irPara('ocorrencias'); // desistiu de editar: volta para a lista
});

async function removerOcorrencia(o) {
  if (!confirm(`Remover a ocorrência "${o.titulo}"? Essa ação não pode ser desfeita.`)) return;
  try {
    await api(`/ocorrencias/${o.id}`, { metodo: 'DELETE' });
    if (editandoId === o.id) cancelarEdicao();
    avisoLista('Ocorrência removida.', true);
    await carregarOcorrencias();
  } catch (e) {
    avisoLista(mensagemDeErro(e)); // 403 (nao e sua) ou 409 (ja nao esta aberta)
    await carregarOcorrencias();
  }
}

$('form-ocorrencia').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = $('btn-enviar-ocorrencia');
  const editando = editandoId !== null;
  botao.disabled = true;
  try {
    await api(editando ? `/ocorrencias/${editandoId}` : '/ocorrencias', {
      metodo: editando ? 'PUT' : 'POST',
      corpo: {
        categoriaId: Number(f.get('categoriaId')),
        titulo: f.get('titulo'),
        descricao: f.get('descricao'),
        bairro: f.get('bairro'),
        endereco: f.get('endereco'),
      },
    });
    cancelarEdicao();
    mensagem($('msg-ocorrencia'), '');
    // depois de salvar, volta para a lista e mostra o resultado la em cima
    mostrarVisao('ocorrencias');
    mostrar($('bloco-detalhe'), false);
    mostrar($('cartao-lista'), true);
    window.scrollTo(0, 0);
    avisoLista(editando ? 'Ocorrência atualizada.' : 'Ocorrência registrada com sucesso.', true);
    // a nova ocorrencia aparece no topo (primeira pagina); a editada fica na pagina em que estava
    await carregarOcorrencias(editando ? {} : { pagina: 1 });
  } catch (e) {
    // 400: detalhes dos campos; 403/409: sem permissao, nao esta mais aberta ou duplicada.
    // O texto vem do servidor.
    avisoOcorrencia(mensagemDeErro(e));
  } finally {
    botao.disabled = false;
  }
});

// ---------- botoes de apoio ----------
// Icones dos botoes que ja vem no HTML (o texto fica no <span>, que o codigo troca sem apagar o icone).
for (const [id, nome] of [
  ['btn-nova-rapida', 'mais'], ['btn-enviar-ocorrencia', 'salvar'], ['btn-enviar-categoria', 'mais'],
  ['btn-enviar-agente', 'mais'], ['btn-limpar-filtros', 'limpar'], ['btn-voltar', 'esquerda'],
]) $(id).prepend(icone(nome, 16));
$('btn-nova-rapida').addEventListener('click', () => irPara('nova'));

// ---------- inicio ----------
desenharTrilhas($('trilhas')); // ondas de luz do fundo da tela de entrada
trocarAba(true);
atualizarTela();
