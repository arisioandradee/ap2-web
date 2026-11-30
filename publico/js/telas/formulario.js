// Nova ocorrencia e edicao (cartao no meio da tela) e remocao pelo morador.
import { api, mensagemDeErro } from '../api.js';
import { el, mostrar, mensagem } from '../ui.js';
import { $, aviso, focarSeMouse } from './base.js';
import { mostrarVisao } from './navegacao.js';
import { carregarOcorrencias } from './ocorrencias.js';

// ---------- nova ocorrencia (morador) ----------
export async function carregarCategorias() {
  const sel = $('sel-categoria');
  try {
    const categorias = await api('/categorias');
    sel.replaceChildren(...categorias.map((c) =>
      el('option', { value: c.id }, `${c.nome} (prazo de ${c.prazo_dias} dias)`)));
  } catch (e) {
    sel.replaceChildren(el('option', { value: '' }, 'Erro ao carregar categorias'));
  }
}

// ---------- editar e remover a propria ocorrencia (morador) ----------
// O mesmo formulario (no cartao do meio da tela) serve para criar e editar: se "editandoId" esta preenchido, o envio e um PUT.
let editandoId = null;

function modoEdicao(ativo) {
  $('titulo-form').textContent = ativo ? 'Editar ocorrência' : 'Nova ocorrência';
  $('btn-enviar-ocorrencia').querySelector('span').textContent = ativo ? 'Salvar alterações' : 'Registrar ocorrência';
  if (!ativo) editandoId = null;
}

export async function iniciarEdicao(o) {
  cancelarEdicao();
  await carregarCategorias(); // o select precisa das opcoes antes de receber o valor
  const f = $('form-ocorrencia').elements;
  editandoId = o.id;
  f.categoriaId.value = o.categoria_id;
  f.titulo.value = o.titulo;
  f.bairro.value = o.bairro;
  f.endereco.value = o.endereco;
  f.descricao.value = o.descricao;
  modoEdicao(true);
  abrirModalOcorrencia();
}

function cancelarEdicao() {
  $('form-ocorrencia').reset();
  modoEdicao(false);
}

// ---------- cartao do formulario no meio da tela ----------
const modalOcorrencia = $('modal-ocorrencia');

function abrirModalOcorrencia() {
  mensagem($('msg-ocorrencia'), '');
  if (!modalOcorrencia.open) modalOcorrencia.showModal();
  focarSeMouse($('form-ocorrencia').elements.titulo);
}

export function fecharModalOcorrencia() {
  if (modalOcorrencia.open) modalOcorrencia.close();
  cancelarEdicao();
  mensagem($('msg-ocorrencia'), '');
}

export function novaOcorrencia() {
  cancelarEdicao();
  carregarCategorias();
  abrirModalOcorrencia();
}

$('btn-fechar-modal').addEventListener('click', fecharModalOcorrencia);
$('btn-cancelar-ocorrencia').addEventListener('click', fecharModalOcorrencia);
// Esc: o navegador fecha o dialog sozinho; aqui so limpamos o formulario
modalOcorrencia.addEventListener('cancel', () => { cancelarEdicao(); mensagem($('msg-ocorrencia'), ''); });
// clique no fundo escuro fecha (so se o clique comecou fora do cartao, para nao perder texto ao arrastar)
let cliqueNoFundo = false;
modalOcorrencia.addEventListener('mousedown', (ev) => { cliqueNoFundo = ev.target === modalOcorrencia; });
modalOcorrencia.addEventListener('click', (ev) => {
  if (cliqueNoFundo && ev.target === modalOcorrencia) fecharModalOcorrencia();
});

export async function removerOcorrencia(o) {
  if (!confirm(`Remover a ocorrência "${o.titulo}"? Essa ação não pode ser desfeita.`)) return;
  try {
    await api(`/ocorrencias/${o.id}`, { metodo: 'DELETE' });
    if (editandoId === o.id) cancelarEdicao();
    aviso('msg-lista', 'Ocorrência removida.', true);
    await carregarOcorrencias();
  } catch (e) {
    aviso('msg-lista', mensagemDeErro(e)); // 403 (nao e sua) ou 409 (ja nao esta aberta)
    await carregarOcorrencias();
  }
}

$('form-ocorrencia').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const botao = $('btn-enviar-ocorrencia');
  const editando = editandoId !== null;
  // Protecao contra clique duplo: desabilita ate a resposta (o finally reabilita).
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
    fecharModalOcorrencia();
    // depois de salvar, volta para a lista e mostra o resultado la em cima
    mostrarVisao('ocorrencias');
    mostrar($('bloco-detalhe'), false);
    mostrar($('cartao-lista'), true);
    window.scrollTo(0, 0);
    aviso('msg-lista', editando ? 'Ocorrência atualizada.' : 'Ocorrência registrada com sucesso.', true);
    // a nova ocorrencia aparece no topo (primeira pagina); a editada fica na pagina em que estava
    await carregarOcorrencias(editando ? {} : { pagina: 1 });
  } catch (e) {
    // 400: detalhes dos campos; 403/409: sem permissao, nao esta mais aberta ou duplicada.
    // O texto vem do servidor.
    aviso('msg-ocorrencia', mensagemDeErro(e));
  } finally {
    botao.disabled = false;
  }
});
