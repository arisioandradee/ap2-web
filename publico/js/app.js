import { api, sessao, mensagemDeErro } from './api.js';
import { el, mostrar, mensagem, montarLista } from './ui.js';

const $ = (id) => document.getElementById(id);

const ROTULO_STATUS = {
  aberta: 'Aberta',
  em_analise: 'Em análise',
  resolvida: 'Resolvida',
  rejeitada: 'Rejeitada',
};

// "2026-11-14 10:00:00" -> "14/11/2026"
function formatarData(texto) {
  const [a, m, d] = texto.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

// ---------- navegacao entre telas ----------
function atualizarTela() {
  const usuario = sessao.token ? sessao.usuario : null;
  mostrar($('tela-auth'), !usuario);
  mostrar($('tela-app'), !!usuario);
  mostrar($('usuario-barra'), !!usuario);
  if (!usuario) return;

  $('usuario-nome').textContent = `${usuario.nome} (${usuario.papel})`;
  $('titulo-ocorrencias').textContent =
    usuario.papel === 'agente' ? 'Todas as ocorrências' : 'Minhas ocorrências';
  mostrar($('bloco-morador'), usuario.papel === 'morador');
  mostrar($('bloco-agente'), usuario.papel === 'agente');
  if (usuario.papel === 'morador') carregarCategorias();
  if (usuario.papel === 'agente') {
    $('filtro-status').value = '';
    mensagem($('msg-agente'), '');
    carregarBairros();
  }
  carregarOcorrencias();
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

// ---------- login / cadastro ----------
function trocarAba(login) {
  mostrar($('form-login'), login);
  mostrar($('form-cadastro'), !login);
  $('aba-login').classList.toggle('ativa', login);
  $('aba-cadastro').classList.toggle('ativa', !login);
  mensagem($('erro-auth'), '');
}
$('aba-login').addEventListener('click', () => trocarAba(true));
$('aba-cadastro').addEventListener('click', () => trocarAba(false));

async function entrar(email, senha) {
  const { token, usuario } = await api('/auth/login', { metodo: 'POST', corpo: { email, senha } });
  sessao.salvar(token, usuario);
  mensagem($('aviso-global'), '');
  atualizarTela();
}

$('form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = ev.target.querySelector('button');
  botao.disabled = true;
  try { await entrar(f.get('email'), f.get('senha')); ev.target.reset(); mensagem($('erro-auth'), ''); }
  catch (e) { mensagem($('erro-auth'), mensagemDeErro(e)); }
  finally { botao.disabled = false; }
});

$('form-cadastro').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = ev.target.querySelector('button');
  botao.disabled = true;
  try {
    await api('/auth/cadastro', {
      metodo: 'POST', corpo: { nome: f.get('nome'), email: f.get('email'), senha: f.get('senha') },
    });
    await entrar(f.get('email'), f.get('senha'));
    ev.target.reset();
  } catch (e) { mensagem($('erro-auth'), mensagemDeErro(e)); }
  finally { botao.disabled = false; }
});

// ---------- ocorrencias (lista com os quatro estados) ----------
// O servidor e quem decide as transicoes validas (409 se nao for permitida). Esta tabela so
// evita mostrar botoes que levariam a um erro. Comentario e obrigatorio para resolver e rejeitar.
const ACOES_AGENTE = {
  aberta: [['em_analise', 'Iniciar análise'], ['rejeitada', 'Rejeitar']],
  em_analise: [['resolvida', 'Resolver'], ['rejeitada', 'Rejeitar']],
};
const COMENTARIO_OBRIGATORIO = ['resolvida', 'rejeitada'];

function carregarOcorrencias() {
  const agente = sessao.usuario?.papel === 'agente';
  const filtros = new URLSearchParams();
  if (agente && $('filtro-status').value) filtros.set('status', $('filtro-status').value);
  if (agente && $('filtro-bairro').value) filtros.set('bairro', $('filtro-bairro').value);
  const consulta = filtros.toString() ? `?${filtros}` : '';
  const filtrado = consulta !== '';

  return montarLista($('lista-ocorrencias'), {
    carregar: () => api(`/ocorrencias${consulta}`),
    textoVazio: !agente ? 'Você ainda não registrou ocorrências.'
      : filtrado ? 'Nenhuma ocorrência com esses filtros.' : 'Nenhuma ocorrência registrada.',
    desenhar: (o) => desenharOcorrencia(o, agente),
  });
}

function desenharOcorrencia(o, agente) {
  const linha = el('div', { class: 'linha' },
    el('div', {},
      el('strong', {}, o.titulo),
      el('div', { class: 'pequeno' },
        `${o.categoria_nome} · ${o.bairro} · ${o.endereco} · ${formatarData(o.criado_em)}` +
        (agente ? ` · ${o.autor_nome}` : ''))),
    el('span', { class: `selo ${o.status}` }, ROTULO_STATUS[o.status] || o.status));

  const acoes = agente ? ACOES_AGENTE[o.status] : null;
  if (acoes) {
    const painel = el('div', { class: 'acao-status', hidden: '' });
    linha.append(el('div', { class: 'acoes' },
      ...acoes.map(([novoStatus, rotulo]) =>
        el('button', {
          type: 'button',
          class: novoStatus === 'rejeitada' ? 'perigo pequeno-btn' : 'pequeno-btn',
          onclick: () => abrirPainelStatus(painel, o, novoStatus, rotulo),
        }, rotulo))));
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
  const confirmar = el('button', { type: 'button' }, `Confirmar: ${rotulo.toLowerCase()}`);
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

$('filtro-status').addEventListener('change', carregarOcorrencias);
$('filtro-bairro').addEventListener('change', carregarOcorrencias);
$('form-filtros').addEventListener('submit', (ev) => ev.preventDefault());
$('btn-limpar-filtros').addEventListener('click', () => {
  $('filtro-status').value = '';
  $('filtro-bairro').value = '';
  carregarOcorrencias();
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

function avisoOcorrencia(texto, sucesso = false) {
  const p = $('msg-ocorrencia');
  p.className = sucesso ? 'sucesso' : 'erro';
  mensagem(p, texto);
}

$('form-ocorrencia').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = ev.target.querySelector('button[type="submit"]');
  botao.disabled = true;
  try {
    await api('/ocorrencias', {
      metodo: 'POST',
      corpo: {
        categoriaId: Number(f.get('categoriaId')),
        titulo: f.get('titulo'),
        descricao: f.get('descricao'),
        bairro: f.get('bairro'),
        endereco: f.get('endereco'),
      },
    });
    ev.target.reset();
    avisoOcorrencia('Ocorrência registrada com sucesso.', true);
    await carregarOcorrencias();
  } catch (e) {
    // 400: detalhes dos campos; 409: ocorrencia ativa duplicada. O texto vem do servidor.
    avisoOcorrencia(mensagemDeErro(e));
  } finally {
    botao.disabled = false;
  }
});

// ---------- inicio ----------
trocarAba(true);
atualizarTela();
