/**
 * Ponte · Planilha de acompanhamento dos alunos
 * Cole este código em Extensões → Apps Script da sua planilha (veja LEIA-ME.md).
 *
 * Abas criadas:
 *   Alunos  → uma linha por aluno (atualizada a cada envio)
 *   Acessos → uma linha por envio (histórico de quem entrou e quando)
 */

const ABA_ALUNOS = 'Alunos';
const ABA_ACESSOS = 'Acessos';
const CABECALHO_ALUNOS = ['ID', 'Nome', 'Aprendendo', 'Cadastro', 'Último acesso', 'Acessou hoje?',
  'Dias sem entrar', 'Dias de estudo', 'Verbos (de 100)', 'Base (de 3)', 'Total de acessos'];
const CABECALHO_ACESSOS = ['Data e hora', 'Nome', 'Evento', 'Verbos', 'Base', 'ID'];

/** Rode UMA vez (botão ▶ Executar) para criar as abas e a formatação. */
function configurar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const alunos = ss.getSheetByName(ABA_ALUNOS) || ss.insertSheet(ABA_ALUNOS);
  const acessos = ss.getSheetByName(ABA_ACESSOS) || ss.insertSheet(ABA_ACESSOS);

  alunos.getRange(1, 1, 1, CABECALHO_ALUNOS.length).setValues([CABECALHO_ALUNOS])
    .setFontWeight('bold').setBackground('#2b59c3').setFontColor('#ffffff');
  acessos.getRange(1, 1, 1, CABECALHO_ACESSOS.length).setValues([CABECALHO_ACESSOS])
    .setFontWeight('bold').setBackground('#007a2e').setFontColor('#ffffff');
  alunos.setFrozenRows(1);
  acessos.setFrozenRows(1);
  alunos.hideColumns(1); // o ID é só para o app; você não precisa ver

  // Vermelho para quem está há mais de 3 dias sem entrar, verde para quem entrou hoje.
  const colDias = alunos.getRange('G2:G1000');
  const colHoje = alunos.getRange('F2:F1000');
  alunos.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(3)
      .setBackground('#fde8e3').setFontColor('#c2412d').setRanges([colDias]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$F2=TRUE')
      .setBackground('#e2f5e8').setFontColor('#007a2e').setRanges([colHoje]).build()
  ]);

  // "Acessou hoje?" vira caixinha ☑ (fórmula sem vírgula/ponto e vírgula: funciona em planilha em qualquer idioma).
  // Também corrige linhas antigas que mostravam #ERROR!.
  for (let linha = 2; linha <= alunos.getLastRow(); linha++) acessouHoje(alunos, linha);

  // apaga a aba vazia que vem com toda planilha nova ("Página1" / "Sheet1")
  ss.getSheets().forEach((aba) => {
    if (![ABA_ALUNOS, ABA_ACESSOS].includes(aba.getName()) && aba.getLastRow() === 0) ss.deleteSheet(aba);
  });
}

/** Recebe os dados enviados pelo app. */
function doPost(e) {
  const trava = LockService.getScriptLock();
  trava.waitLock(10000);
  try {
    const d = JSON.parse(e.postData.contents);
    const id = String(d.id || '');
    if (!/^p[a-z0-9]{4,40}$/i.test(id)) return resposta('id inválido');

    const nome = limpar(d.nome, 20);
    const aprendendo = d.aprendendo === 'português' ? 'Português' : 'Inglês';
    const evento = ['cadastro', 'acesso', 'progresso'].includes(d.evento) ? d.evento : 'acesso';
    const verbos = numero(d.verbos, 100);
    const base = numero(d.base, 3);
    const dias = numero(d.dias, 10000);
    const agora = new Date();

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const alunos = ss.getSheetByName(ABA_ALUNOS);
    const acessos = ss.getSheetByName(ABA_ACESSOS);
    if (!alunos || !acessos) return resposta('rode configurar() primeiro');

    acessos.appendRow([agora, nome, evento, verbos, base, id]);

    // Procura o aluno pelo ID; se não achar, cria a linha.
    const ids = alunos.getLastRow() > 1 ? alunos.getRange(2, 1, alunos.getLastRow() - 1, 1).getValues().flat() : [];
    let linha = ids.indexOf(id) + 2;
    let total = 1;
    if (linha < 2) {
      linha = alunos.getLastRow() + 1;
      alunos.getRange(linha, 1, 1, 4).setValues([[id, nome, aprendendo, limpar(d.cadastro, 10)]]);
    } else {
      total = (Number(alunos.getRange(linha, 11).getValue()) || 0) + (evento === 'progresso' ? 0 : 1);
      alunos.getRange(linha, 2, 1, 2).setValues([[nome, aprendendo]]);
    }
    alunos.getRange(linha, 5).setValue(agora).setNumberFormat('dd/MM/yyyy HH:mm');
    acessouHoje(alunos, linha);
    alunos.getRange(linha, 7).setFormula(`=TODAY()-INT(E${linha})`).setNumberFormat("0");
    alunos.getRange(linha, 8, 1, 4).setValues([[dias, verbos, base, total]]);
    return resposta('ok');
  } catch (erro) {
    return resposta('erro');
  } finally {
    trava.releaseLock();
  }
}

/** Coluna F: caixinha marcada se o último acesso (coluna E) foi hoje. */
function acessouHoje(alunos, linha) {
  alunos.getRange(linha, 6).insertCheckboxes().setFormula(`=INT(E${linha})=TODAY()`).setHorizontalAlignment('center');
}

/** Abrir o endereço no navegador só mostra que está funcionando. */
function doGet() {
  return resposta('Planilha do Ponte funcionando ✔');
}

// ---------------------------------------------------------------- segurança dos dados recebidos

/** Texto curto e sem "=", "+", "-", "@" no começo (evita injeção de fórmula na planilha). */
function limpar(valor, max) {
  return String(valor || '').replace(/[\u0000-\u001f]/g, '').slice(0, max).replace(/^[=+\-@]+/, '');
}

function numero(valor, max) {
  const n = Math.floor(Number(valor));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
}

function resposta(texto) {
  return ContentService.createTextOutput(texto).setMimeType(ContentService.MimeType.TEXT);
}
