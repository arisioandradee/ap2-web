// Ponto de entrada do front: decide entre a tela de entrada e a area logada e liga as telas entre si.
import { sessao } from './api.js';
import { mostrar, mensagem } from './ui.js';
import { icone } from './icones.js';
import { $ } from './telas/base.js';
import {
  preencherUsuario, mostrarVisao, registrarTela, fecharGaveta, fecharPainelDoUsuario,
} from './telas/navegacao.js';
import {
  definirAoEntrar, tituloDaEntrada, trocarAba, esconderSenhas, focarEntrada,
} from './telas/entrada.js';
import {
  carregarOcorrencias, carregarBairros, voltarParaLista, definirAcoesDoMorador,
} from './telas/ocorrencias.js';
import {
  carregarCategorias, iniciarEdicao, removerOcorrencia, novaOcorrencia, fecharModalOcorrencia,
} from './telas/formulario.js';
import { carregarGeral } from './telas/visaoGeral.js';
import { carregarRelatorios } from './telas/relatorios.js';
import { carregarListaAgentes, limparFormularioDeAgente } from './telas/agentes.js';
import { carregarListaCategorias, cancelarEdicaoCategoria } from './telas/categorias.js';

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
    focarEntrada();
    return;
  }

  mostrar($('bloco-detalhe'), false); // sempre comeca na lista
  mostrar($('cartao-lista'), true);
  fecharModalOcorrencia();
  cancelarEdicaoCategoria();
  mensagem($('msg-lista'), '');
  mensagem($('msg-categoria'), '');
  limparFormularioDeAgente();
  preencherUsuario(usuario);
  const ehAgente = usuario.papel === 'agente';
  $('ocorrencias-titulo').textContent = 'Ocorrências';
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

registrarTela('geral', carregarGeral);
registrarTela('ocorrencias', voltarParaLista); // fecha o detalhe, se estiver aberto
registrarTela('relatorios', carregarRelatorios);
registrarTela('categorias', carregarListaCategorias);
registrarTela('agentes', carregarListaAgentes);
definirAcoesDoMorador({ editar: iniciarEdicao, remover: removerOcorrencia });
definirAoEntrar(atualizarTela);

// ---------- botoes de apoio ----------
// Icones dos botoes que ja vem no HTML (o texto fica no <span>, que o codigo troca sem apagar o icone).
for (const [id, nome] of [
  ['btn-nova-rapida', 'mais'], ['btn-geral-nova', 'mais'], ['btn-enviar-ocorrencia', 'salvar'], ['btn-enviar-categoria', 'mais'],
  ['btn-enviar-agente', 'mais'], ['btn-limpar-filtros', 'limpar'], ['btn-voltar', 'esquerda'],
]) $(id).prepend(icone(nome, 16));
$('btn-nova-rapida').addEventListener('click', novaOcorrencia);
$('btn-geral-nova').addEventListener('click', novaOcorrencia);

// ---------- inicio ----------
trocarAba(true);
atualizarTela();
