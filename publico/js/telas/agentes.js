// Gestao de agentes da prefeitura.
import { api, sessao, mensagemDeErro } from '../api.js';
import { el, mensagem, montarLista } from '../ui.js';
import { formatarData } from '../formatar.js';
import { $, aviso } from './base.js';
import { criarModal } from './modal.js';

// ---------- gestao de agentes (agente) ----------
// So um agente logado cria outro agente; o servidor confere o papel pelo token (403 para morador).
export function carregarListaAgentes() {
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
  // Protecao contra clique duplo: desabilita ate a resposta (o finally reabilita).
  botao.disabled = true;
  try {
    const criado = await api('/agentes', {
      metodo: 'POST', corpo: { nome: f.get('nome'), email: f.get('email'), senha: f.get('senha') },
    });
    modal.fechar();
    aviso('msg-lista-agentes', `Agente "${criado.nome}" cadastrado.`, true);
    await carregarListaAgentes();
  } catch (e) {
    aviso('msg-novo-agente', mensagemDeErro(e)); // 400 (campos / senha fraca) ou 409 (e-mail ja usado)
  } finally {
    botao.disabled = false;
  }
});

// Fechar o cartao sempre limpa o formulario: a senha digitada nunca fica guardada na tela.
const modal = criarModal($('modal-agente'), () => {
  $('form-agente').reset();
  mensagem($('msg-novo-agente'), '');
});

$('btn-novo-agente').addEventListener('click', () => modal.abrir($('form-agente').elements.nome));

// Ao entrar, sair ou abrir a secao: fecha o cartao e apaga avisos antigos.
export function reiniciarAgentes() {
  modal.fechar();
  mensagem($('msg-lista-agentes'), '');
}
