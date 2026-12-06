/**
 * Nossas Finanças — backend gratuito no Google Planilhas.
 * Os dois celulares gravam e leem desta planilha, e os widgets leem o resumo daqui.
 *
 * 1) Troque a CHAVE abaixo por uma senha só de vocês (a mesma vai nos Ajustes do app).
 * 2) Implantar > Nova implantação > App da Web
 *      Executar como: Eu  |  Quem pode acessar: Qualquer pessoa
 * 3) Copie a URL que termina em /exec e cole nos Ajustes do app (nos dois celulares).
 */
const CHAVE = 'troque-esta-chave';
const ABA = 'Lancamentos';
const COLS = ['id', 'tipo', 'valor', 'cat', 'quem', 'divisao', 'data', 'desc', 'criado', 'atualizado'];

function aba_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(ABA);
  if (!s) {
    s = ss.insertSheet(ABA);
    s.appendRow(COLS);
    s.setFrozenRows(1);
    s.getRange('A:A').setNumberFormat('@'); // id como texto
    s.getRange('G:G').setNumberFormat('@'); // data como texto (AAAA-MM-DD)
  }
  return s;
}

function ler_() {
  const v = aba_().getDataRange().getValues();
  v.shift();
  return v.filter(r => r[0] !== '').map(r => {
    const o = {};
    COLS.forEach((c, i) => (o[c] = r[i]));
    o.id = String(o.id);
    o.valor = Number(o.valor) || 0;
    o.data = o.data instanceof Date ? Utilities.formatDate(o.data, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(o.data).slice(0, 10);
    return o;
  });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, erro: 'JSON inválido' }); }
  if (body.chave !== CHAVE) return json_({ ok: false, erro: 'chave incorreta' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const s = aba_();
    const ids = s.getRange(1, 1, s.getLastRow(), 1).getValues().map(r => String(r[0]));
    const agora = new Date().toISOString();

    (body.upserts || []).forEach(it => {
      const linha = COLS.map(c => (c === 'atualizado' ? agora : it[c] ?? ''));
      const idx = ids.indexOf(String(it.id));
      if (idx > 0) s.getRange(idx + 1, 1, 1, COLS.length).setValues([linha]);
      else { s.appendRow(linha); ids.push(String(it.id)); }
    });

    // apaga de baixo para cima para não bagunçar os índices
    (body.deletes || [])
      .map(id => ids.indexOf(String(id)))
      .filter(i => i > 0)
      .sort((a, b) => b - a)
      .forEach(i => s.deleteRow(i + 1));

    return json_({ ok: true, itens: ler_() });
  } finally {
    lock.releaseLock();
  }
}

/**
 * GET ?chave=...            -> todos os lançamentos
 * GET ?chave=...&resumo=1   -> resumo do mês atual (usado pelos widgets)
 *     parâmetros opcionais: &orcamento=5000 &mes=2026-12
 */
function doGet(e) {
  const p = e.parameter || {};
  if (p.chave !== CHAVE) return json_({ ok: false, erro: 'chave incorreta' });
  const itens = ler_();
  if (!p.resumo) return json_({ ok: true, itens: itens });

  const mes = p.mes || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM');
  const r = { ok: true, mes: mes, receitas: 0, gastos: 0, pagoA: 0, pagoB: 0, casalA: 0, casalB: 0, cats: {}, ultimos: [] };
  const doMes = itens.filter(i => i.data.indexOf(mes) === 0);
  doMes.forEach(i => {
    if (i.tipo === 'receita') { r.receitas += i.valor; return; }
    r.gastos += i.valor;
    if (i.quem === 'b') r.pagoB += i.valor; else r.pagoA += i.valor;
    if (i.divisao === 'casal') { if (i.quem === 'b') r.casalB += i.valor; else r.casalA += i.valor; }
    r.cats[i.cat] = (r.cats[i.cat] || 0) + i.valor;
  });
  r.saldo = r.receitas - r.gastos;
  r.acerto = (r.casalA - r.casalB) / 2; // > 0: B deve para A
  const orc = Number(p.orcamento) || 0;
  if (orc) { r.orcamento = orc; r.restante = orc - r.gastos; r.usoPct = Math.round((r.gastos / orc) * 100); }
  r.ultimos = doMes.sort((a, b) => (b.data + b.criado).localeCompare(a.data + a.criado)).slice(0, 3)
    .map(i => ({ desc: i.desc || i.cat, valor: i.valor, tipo: i.tipo, quem: i.quem }));
  return json_(r);
}
