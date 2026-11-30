// Script de dados de demonstracao (npm run seed): apaga e recria o banco com usuarios,
// categorias e ocorrencias ficticias. Tambem e usado pelos testes.

require('dotenv').config();
const bcrypt = require('bcrypt');
const db = require('./dados/conexao');

// Usuarios de teste (documentados no README). Todos os dados sao ficticios.
const SENHA_TESTE = 'Senha123';

// O banco grava datas em UTC (CURRENT_TIMESTAMP). Para o seed ficar coerente com os registros
// reais, tambem usamos UTC: 13:00 UTC aparece como 10:00 no horario de Brasilia.
function diasAtras(n) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  d.setUTCHours(13, 0, 0, 0);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function popular() {
  const hash = bcrypt.hashSync(SENHA_TESTE, 10);
  const tx = db.transaction(() => {
    db.exec(`DELETE FROM atualizacoes; DELETE FROM ocorrencias; DELETE FROM categorias;
             DELETE FROM usuarios; DELETE FROM sqlite_sequence;`);

    const usuario = db.prepare('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)');
    usuario.run('Carla Agente', 'agente@prefeitura.test', hash, 'agente');
    usuario.run('Maria Moradora', 'maria@bairro.test', hash, 'morador');
    usuario.run('João Morador', 'joao@bairro.test', hash, 'morador');

    const categoria = db.prepare('INSERT INTO categorias (nome, prazo_dias) VALUES (?, ?)');
    categoria.run('Buraco na via', 15);
    categoria.run('Iluminação pública', 7);
    categoria.run('Coleta de lixo', 3);
    categoria.run('Vazamento de esgoto', 5);
    categoria.run('Poda de árvore', 20);

    const ocorrencia = db.prepare(
      `INSERT INTO ocorrencias
         (autor_id, categoria_id, titulo, descricao, bairro, endereco, status, criado_em, resolvido_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    ocorrencia.run(2, 1, 'Buraco grande na rua', 'Buraco com mais de um metro, risco para motos e carros.',
      'Centro', 'rua das flores, 120', 'aberta', diasAtras(2), null);
    ocorrencia.run(2, 2, 'Poste apagado', 'O poste em frente à praça está apagado há uma semana.',
      'Centro', 'praça da matriz, s/n', 'em_analise', diasAtras(6), null);
    ocorrencia.run(3, 3, 'Lixo acumulado na esquina', 'A coleta não passa há quatro dias e o lixo se espalhou.',
      'Vila Nova', 'rua do comércio, 45', 'aberta', diasAtras(1), null);
    ocorrencia.run(3, 4, 'Esgoto vazando na calçada', 'Vazamento constante, mau cheiro e água parada.',
      'Jardim América', 'avenida central, 800', 'resolvida', diasAtras(12), diasAtras(8));
    ocorrencia.run(2, 5, 'Árvore com galho sobre a fiação', 'Galho grande encostando nos fios da rede elétrica.',
      'Vila Nova', 'rua das acácias, 33', 'rejeitada', diasAtras(20), diasAtras(18));

    const atualizacao = db.prepare(
      `INSERT INTO atualizacoes (ocorrencia_id, agente_id, status_anterior, status_novo, comentario, criado_em)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    atualizacao.run(2, 1, 'aberta', 'em_analise', 'Equipe de iluminação acionada.', diasAtras(5));
    atualizacao.run(4, 1, 'aberta', 'em_analise', 'Vistoria agendada.', diasAtras(11));
    atualizacao.run(4, 1, 'em_analise', 'resolvida', 'Tubulação reparada.', diasAtras(8));
    atualizacao.run(5, 1, 'aberta', 'rejeitada', 'Competência da concessionária de energia.', diasAtras(18));
  });
  tx();
}

module.exports = popular;

if (require.main === module) {
  popular();
  console.log('Banco populado. Usuarios de teste (senha: %s):', SENHA_TESTE);
  console.log('  agente@prefeitura.test | maria@bairro.test | joao@bairro.test');
}
