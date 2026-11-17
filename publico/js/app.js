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
  if (usuario.papel === 'morador') carregarCategorias();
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
function carregarOcorrencias() {
  const agente = sessao.usuario?.papel === 'agente';
  return montarLista($('lista-ocorrencias'), {
    carregar: () => api('/ocorrencias'),
    textoVazio: agente ? 'Nenhuma ocorrência registrada.' : 'Você ainda não registrou ocorrências.',
    desenhar: (o) => el('div', { class: 'linha' },
      el('div', {},
        el('strong', {}, o.titulo),
        el('div', { class: 'pequeno' },
          `${o.categoria_nome} · ${o.bairro} · ${o.endereco} · ${formatarData(o.criado_em)}` +
          (agente ? ` · ${o.autor_nome}` : ''))),
      el('span', { class: `selo ${o.status}` }, ROTULO_STATUS[o.status] || o.status)),
  });
}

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
