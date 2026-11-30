// Script de demonstracao com mais volume (npm run seed:demo), para os graficos.

require('dotenv').config();
const bcrypt = require('bcrypt');
const db = require('./dados/conexao');
const popular = require('./seed');

// Dados de DEMONSTRACAO (todos ficticios): o seed basico + ~50 ocorrencias espalhadas pelos ultimos
// 28 dias, mais alguns moradores e um segundo agente, para os graficos terem o que mostrar.
// Uso: npm run seed:demo   (apaga e recria o banco, como o seed normal)
const SENHA_TESTE = 'Senha123';
const BAIRROS = ['Centro', 'Vila Nova', 'Jardim América', 'Planalto', 'São José', 'Boa Vista'];
const PESO_BAIRROS = [30, 22, 18, 12, 10, 8];
const PRAZOS = { 1: 15, 2: 7, 3: 3, 4: 5, 5: 20 }; // categoria -> prazo (mesmos do seed basico)
const TITULOS = {
  1: ['Buraco na pista', 'Cratera depois da chuva', 'Asfalto cedendo na esquina'],
  2: ['Poste apagado', 'Lâmpada queimada', 'Fio solto no poste'],
  3: ['Lixo acumulado', 'Coleta atrasada', 'Entulho na calçada'],
  4: ['Vazamento de esgoto', 'Mau cheiro na galeria', 'Bueiro entupido'],
  5: ['Galho sobre a fiação', 'Árvore inclinada', 'Mato alto no terreno'],
};

// gerador pseudoaleatorio com semente fixa: o demo e sempre o mesmo
function mulberry32(semente) {
  let a = semente;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const sorteio = mulberry32(2026);
const escolher = (lista) => lista[Math.floor(sorteio() * lista.length)];
function escolherPonderado(lista, pesos) {
  let r = sorteio() * pesos.reduce((s, p) => s + p, 0);
  for (let i = 0; i < lista.length; i++) { r -= pesos[i]; if (r < 0) return lista[i]; }
  return lista[lista.length - 1];
}
const utc = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

popular(); // seed basico (usuarios de teste, categorias e 5 ocorrencias)

const hash = bcrypt.hashSync(SENHA_TESTE, 10);
const novoUsuario = db.prepare('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)');
novoUsuario.run('Paulo Atendente', 'paulo@prefeitura.test', hash, 'agente');
const moradores = [2, 3]; // Maria e Joao, do seed basico
for (const [nome, email] of [
  ['Ana Souza', 'ana@bairro.test'], ['Bruno Lima', 'bruno@bairro.test'], ['Clara Dias', 'clara@bairro.test'],
  ['Davi Rocha', 'davi@bairro.test'], ['Elisa Prado', 'elisa@bairro.test'],
]) moradores.push(Number(novoUsuario.run(nome, email, hash, 'morador').lastInsertRowid));
const agentes = [1, Number(db.prepare("SELECT id FROM usuarios WHERE email = 'paulo@prefeitura.test'").get().id)];

const inserirOcorrencia = db.prepare(
  `INSERT INTO ocorrencias
     (autor_id, categoria_id, titulo, descricao, bairro, endereco, status, criado_em, resolvido_em)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
const inserirHistorico = db.prepare(
  `INSERT INTO atualizacoes (ocorrencia_id, agente_id, status_anterior, status_novo, comentario, criado_em)
   VALUES (?, ?, ?, ?, ?, ?)`
);

const agora = Date.now();
const DIA = 86400000;
const total = 50;

db.transaction(() => {
  for (let i = 0; i < total; i++) {
    const categoria = 1 + Math.floor(sorteio() * 5);
    const idadeDias = Math.floor(Math.pow(sorteio(), 1.25) * 28);          // mais registros recentes
    const criado = agora - idadeDias * DIA - Math.floor(sorteio() * 10 * 3600000);
    const prazo = PRAZOS[categoria];

    // quanto mais antiga, maior a chance de ja ter terminado; entre as terminadas, ~12% foram rejeitadas
    let status;
    if (sorteio() < Math.min(0.85, 0.15 + idadeDias / 30)) status = sorteio() < 0.12 ? 'rejeitada' : 'resolvida';
    else status = sorteio() < 0.5 ? 'em_analise' : 'aberta';

    let resolvidoEm = null;
    let duracaoDias = 0;
    if (status === 'resolvida' || status === 'rejeitada') {
      duracaoDias = Math.max(0.3, Math.min(idadeDias - 0.2, 1 + sorteio() * prazo * 1.5)); // alguns passam do prazo
      resolvidoEm = utc(criado + duracaoDias * DIA);
    }

    const bairro = escolherPonderado(BAIRROS, PESO_BAIRROS);
    const titulo = escolher(TITULOS[categoria]);
    const id = Number(inserirOcorrencia.run(
      moradores[i % moradores.length], categoria, titulo,
      `Ocorrência de demonstração (${titulo.toLowerCase()}), registrada para exemplo.`,
      bairro, `rua demo ${i + 1}, ${10 + i}`, status, utc(criado), resolvidoEm
    ).lastInsertRowid);

    if (status !== 'aberta') {
      const agente = agentes[i % agentes.length];
      const inicio = criado + Math.min(duracaoDias || idadeDias, 1 + sorteio()) * 0.35 * DIA;
      if (status === 'em_analise') {
        inserirHistorico.run(id, agente, 'aberta', 'em_analise', 'Equipe acionada.', utc(inicio));
      } else if (status === 'resolvida') {
        inserirHistorico.run(id, agente, 'aberta', 'em_analise', 'Vistoria agendada.', utc(inicio));
        inserirHistorico.run(id, agente, 'em_analise', 'resolvida', 'Serviço concluído pela equipe.', resolvidoEm);
      } else {
        inserirHistorico.run(id, agente, 'aberta', 'rejeitada', 'Fora da competência da prefeitura.', resolvidoEm);
      }
    }
  }
})();

const porStatus = db.prepare('SELECT status, COUNT(*) AS n FROM ocorrencias GROUP BY status').all();
console.log('Banco de DEMONSTRACAO populado (senha de todos: %s):', SENHA_TESTE);
console.log('  agentes : agente@prefeitura.test | paulo@prefeitura.test');
console.log('  moradores: maria@bairro.test | joao@bairro.test | ana@ | bruno@ | clara@ | davi@ | elisa@bairro.test');
console.log('  ocorrencias:', porStatus.map((l) => `${l.status}=${l.n}`).join(' | '));
