// Gestao de categorias e prazos.
import { api, mensagemDeErro } from '../api.js';
import { el, mensagem, montarLista } from '../ui.js';
import { $, aviso } from './base.js';
import { criarModal } from './modal.js';

// ---------- gestao de categorias (agente) ----------
// O servidor valida (nome unico, prazo de 1 a 365) e bloqueia a exclusao de categoria
// que ja tem ocorrencias (409). Aqui so mostramos a resposta.
let editandoCategoriaId = null;

function modoEdicaoCategoria(ativo) {
  $('titulo-form-categoria').textContent = ativo ? 'Editar categoria' : 'Nova categoria';
  $('btn-enviar-categoria').querySelector('span').textContent = ativo ? 'Salvar alterações' : 'Criar categoria';
  if (!ativo) editandoCategoriaId = null;
}

function limparFormularioDeCategoria() {
  $('form-categoria').reset();
  modoEdicaoCategoria(false);
  mensagem($('msg-categoria'), '');
}

const modal = criarModal($('modal-categoria'), limparFormularioDeCategoria);

$('btn-nova-categoria').addEventListener('click', () => {
  limparFormularioDeCategoria();
  modal.abrir($('form-categoria').elements.nome);
});

// Ao entrar, sair ou abrir a secao: fecha o cartao e apaga avisos antigos.
export function reiniciarCategorias() {
  modal.fechar();
  mensagem($('msg-lista-categorias'), '');
}

export function carregarListaCategorias() {
  return montarLista($('lista-categorias'), {
    carregar: () => api('/categorias'),
    textoVazio: 'Nenhuma categoria cadastrada.',
    desenhar: (c) => el('div', { class: 'linha' },
      el('div', { class: 'rel-info' },
        el('strong', {}, c.nome),
        el('div', { class: 'pequeno' }, `Prazo de atendimento: ${c.prazo_dias} dias`)),
      el('div', { class: 'acoes' },
        el('button', { type: 'button', class: 'secundario', onclick: () => editarCategoria(c) }, 'Editar'),
        el('button', { type: 'button', class: 'perigo', onclick: () => excluirCategoria(c) }, 'Excluir'))),
  });
}

function editarCategoria(c) {
  limparFormularioDeCategoria();
  const f = $('form-categoria').elements;
  editandoCategoriaId = c.id;
  f.nome.value = c.nome;
  f.prazoDias.value = c.prazo_dias;
  modoEdicaoCategoria(true);
  modal.abrir(f.nome);
}

async function excluirCategoria(c) {
  if (!confirm(`Excluir a categoria "${c.nome}"?`)) return;
  try {
    await api(`/categorias/${c.id}`, { metodo: 'DELETE' });
    aviso('msg-lista-categorias', 'Categoria excluída.', true);
    await carregarListaCategorias();
  } catch (e) {
    aviso('msg-lista-categorias', mensagemDeErro(e)); // 409: categoria com ocorrencias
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
    modal.fechar();
    aviso('msg-lista-categorias', editando ? 'Categoria atualizada.' : 'Categoria criada.', true);
    await carregarListaCategorias();
  } catch (e) {
    aviso('msg-categoria', mensagemDeErro(e)); // 400 campos, 409 nome repetido
  } finally {
    botao.disabled = false;
  }
});
