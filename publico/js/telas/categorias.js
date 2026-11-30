// Gestao de categorias e prazos.
import { api, mensagemDeErro } from '../api.js';
import { el, mostrar, mensagem, montarLista } from '../ui.js';
import { $, aviso } from './base.js';

// ---------- gestao de categorias (agente) ----------
// O servidor valida (nome unico, prazo de 1 a 365) e bloqueia a exclusao de categoria
// que ja tem ocorrencias (409). Aqui so mostramos a resposta.
let editandoCategoriaId = null;

function modoEdicaoCategoria(ativo) {
  $('titulo-form-categoria').textContent = ativo ? 'Editar categoria' : 'Nova categoria';
  $('btn-enviar-categoria').querySelector('span').textContent = ativo ? 'Salvar alterações' : 'Criar categoria';
  mostrar($('btn-cancelar-categoria'), ativo);
  if (!ativo) editandoCategoriaId = null;
}

export function cancelarEdicaoCategoria() {
  $('form-categoria').reset();
  modoEdicaoCategoria(false);
}
$('btn-cancelar-categoria').addEventListener('click', () => {
  cancelarEdicaoCategoria();
  mensagem($('msg-categoria'), '');
});

export function carregarListaCategorias() {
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
    aviso('msg-categoria', 'Categoria excluída.', true);
    await carregarListaCategorias();
  } catch (e) {
    aviso('msg-categoria', mensagemDeErro(e)); // 409: categoria com ocorrencias
  }
}

$('form-categoria').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const editando = editandoCategoriaId !== null;
  const botao = $('btn-enviar-categoria');
  // Protecao contra clique duplo: desabilita ate a resposta (o finally reabilita).
  botao.disabled = true;
  try {
    await api(editando ? `/categorias/${editandoCategoriaId}` : '/categorias', {
      metodo: editando ? 'PUT' : 'POST',
      corpo: { nome: f.get('nome'), prazoDias: Number(f.get('prazoDias')) },
    });
    cancelarEdicaoCategoria();
    aviso('msg-categoria', editando ? 'Categoria atualizada.' : 'Categoria criada.', true);
    await carregarListaCategorias();
  } catch (e) {
    aviso('msg-categoria', mensagemDeErro(e)); // 400 campos, 409 nome repetido
  } finally {
    botao.disabled = false;
  }
});
