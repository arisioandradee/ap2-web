// Menu lateral: troca de secoes, gaveta no celular e o usuario no rodape.
import { mostrar, mensagem } from '../ui.js';
import { iniciaisDe } from '../formatar.js';
import { $ } from './base.js';

// Preenche o avatar, o nome e o papel no rodape do menu.
export function preencherUsuario(u) {
  const iniciais = iniciaisDe(u.nome);
  $('usuario-avatar').textContent = iniciais;
  $('usuario-nome').textContent = u.nome;
  $('usuario-email').textContent = u.email ?? '';
}

// ---------- menu lateral: secoes, gaveta (celular) e painel do usuario ----------
const VISOES = ['geral', 'ocorrencias', 'relatorios', 'categorias', 'agentes'];

// Cada tela registra o que carregar quando e aberta (assim o menu nao precisa conhecer as telas).
const aoAbrir = {};
export function registrarTela(nome, carregar) {
  aoAbrir[nome] = carregar;
}

function tituloDaVisao(nome) {
  return { geral: 'Visão geral', ocorrencias: 'Ocorrências', relatorios: 'Relatórios', categorias: 'Categorias', agentes: 'Agentes' }[nome];
}

// Mostra uma secao, marca o item do menu e atualiza o titulo da aba do navegador.
export function mostrarVisao(nome) {
  for (const v of VISOES) mostrar($(`visao-${v}`), v === nome);
  document.querySelectorAll('.menu-item[data-visao]').forEach((b) => {
    const ativo = b.dataset.visao === nome;
    b.classList.toggle('ativo', ativo);
    if (ativo) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const titulo = tituloDaVisao(nome);
  document.title = `Zela | ${titulo}`;
  if (nome !== 'ocorrencias') mensagem($('msg-lista'), ''); // o aviso da lista nao acompanha outras secoes
}

// Vai para uma secao pelo menu e carrega o que ela precisa.
export function irPara(nome) {
  mostrarVisao(nome);
  window.scrollTo(0, 0);
  aoAbrir[nome]?.();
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
export function fecharGaveta() {
  document.body.classList.remove('menu-aberto');
  $('menu-abrir').setAttribute('aria-expanded', 'false');
}
$('menu-abrir').addEventListener('click', abrirGaveta);
$('menu-fechar').addEventListener('click', fecharGaveta);
$('menu-fundo').addEventListener('click', fecharGaveta);

// painel do usuario (avatar no rodape do menu): so o botao Sair
export function fecharPainelDoUsuario(devolverFoco = false) {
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
