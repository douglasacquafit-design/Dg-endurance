/**
 * Nossas Finanças — backend gratuito no Google Planilhas.
 * Os dois celulares gravam e leem desta planilha, e os widgets leem o resumo daqui.
 *
 * 1) Troque a CHAVE abaixo por uma senha só de vocês (a mesma vai nos Ajustes do app).
 * 2) Implantar > Nova implantação > App da Web
 *      Executar como: Eu  |  Quem pode acessar: Qualquer pessoa
 * 3) Copie a URL que termina em /exec e cole nos Ajustes do app (nos dois celulares).
 *
 * As colunas se ajustam sozinhas: se o app passar a enviar um campo novo, ele ganha
 * uma coluna nova, sem precisar mexer neste código.
 */
const CHAVE = 'troque-esta-chave';
const APP_URL = 'https://ENDERECO-DO-APP/financas-casal/index.html'; // onde o app está publicado
const ABA = 'Lancamentos';
const COLS = ['id', 'tipo', 'valor', 'cat', 'quem', 'divisao', 'data', 'desc', 'criado', 'atualizado',
  'renda', 'serie', 'fim', 'ign', 'pago', 'cartao', 'ate'];
const TEXTO = ['id', 'data', 'desc', 'criado', 'atualizado', 'serie', 'ate']; // não deixar o Sheets converter

// Funciona colado dentro de uma planilha (Extensões > Apps Script) ou como projeto avulso
// em script.google.com: nesse caso cria a planilha "Finanças do casal (app)" no seu Drive.
function planilha_() {
  const ativa = SpreadsheetApp.getActiveSpreadsheet();
  if (ativa) return ativa;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PLANILHA_ID');
  if (id) return SpreadsheetApp.openById(id);
  const nova = SpreadsheetApp.create('Finanças do casal (app)');
  props.setProperty('PLANILHA_ID', nova.getId());
  return nova;
}

function aba_() {
  const ss = planilha_();
  let s = ss.getSheetByName(ABA);
  if (!s) {
    s = ss.insertSheet(ABA);
    s.setFrozenRows(1);
  }
  garantirColunas_(s, COLS);
  return s;
}

/** Cabeçalho atual da aba (nomes das colunas). */
function cabecalho_(s) {
  const n = s.getLastColumn();
  return n ? s.getRange(1, 1, 1, n).getValues()[0].map(String) : [];
}

/** Acrescenta ao cabeçalho as colunas que ainda não existem. */
function garantirColunas_(s, nomes) {
  const cab = cabecalho_(s);
  const faltam = nomes.filter(c => c && cab.indexOf(c) < 0);
  if (faltam.length) {
    s.getRange(1, cab.length + 1, 1, faltam.length).setValues([faltam]);
    faltam.forEach((c, k) => {
      if (TEXTO.indexOf(c) >= 0) s.getRange(1, cab.length + k + 1, s.getMaxRows(), 1).setNumberFormat('@');
    });
  }
  return cabecalho_(s);
}

function texto_(v, c) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), c === 'ate' ? 'yyyy-MM' : 'yyyy-MM-dd');
  return v;
}

function ler_() {
  const s = aba_();
  const v = s.getDataRange().getValues();
  const cab = v.shift().map(String);
  return v.filter(r => r[0] !== '').map(r => {
    const o = {};
    cab.forEach((c, i) => { if (c) o[c] = texto_(r[i], c); });
    o.id = String(o.id);
    o.valor = Number(o.valor) || 0;
    o.data = String(o.data).slice(0, 10);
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
    const novos = [];
    (body.upserts || []).forEach(it => Object.keys(it).forEach(k => { if (novos.indexOf(k) < 0) novos.push(k); }));
    const cab = garantirColunas_(s, novos);
    const ids = s.getRange(1, 1, Math.max(s.getLastRow(), 1), 1).getValues().map(r => String(r[0]));
    const agora = new Date().toISOString();

    (body.upserts || []).forEach(it => {
      const linha = cab.map(c => {
        if (c === 'atualizado') return agora;
        const v = it[c];
        return v === undefined || v === null ? '' : v;
      });
      const idx = ids.indexOf(String(it.id));
      if (idx > 0) s.getRange(idx + 1, 1, 1, cab.length).setValues([linha]);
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

const sim_ = v => v === true || v === 'TRUE' || v === 'true';

/**
 * GET (sem chave)           -> página com o botão "Conectar este celular"
 * GET ?chave=...            -> todos os lançamentos
 * GET ?chave=...&resumo=1   -> resumo do mês atual (usado pelos widgets)
 *     parâmetros opcionais: &orcamento=5000 &mes=2026-12
 */
function doGet(e) {
  const p = e.parameter || {};
  if (!p.chave) return paginaConectar_();
  if (p.chave !== CHAVE) return json_({ ok: false, erro: 'chave incorreta' });
  const itens = ler_();
  if (!p.resumo) return json_({ ok: true, itens: itens });

  const mes = p.mes || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM');
  const r = { ok: true, mes: mes, receitas: 0, rendaFixa: 0, rendaVariavel: 0, gastos: 0, aPagar: 0, noCartao: 0,
    pagoA: 0, pagoB: 0, casalA: 0, casalB: 0, cats: {}, ultimos: [] };
  const doMes = itens.filter(i => i.data.indexOf(mes) === 0 && !sim_(i.ign));
  doMes.forEach(i => {
    if (i.tipo === 'receita') {
      r.receitas += i.valor;
      if (i.renda === 'fixa') r.rendaFixa += i.valor; else r.rendaVariavel += i.valor;
      return;
    }
    if (sim_(i.cartao)) { r.noCartao += i.valor; return; }
    if ((i.renda === 'fixa' || i.renda === 'recorrente') && !sim_(i.pago)) { r.aPagar += i.valor; return; }
    r.gastos += i.valor;
    if (i.quem === 'b') r.pagoB += i.valor; else r.pagoA += i.valor;
    if (i.divisao === 'casal') { if (i.quem === 'b') r.casalB += i.valor; else r.casalA += i.valor; }
    r.cats[i.cat] = (r.cats[i.cat] || 0) + i.valor;
  });
  r.saldo = r.receitas - r.gastos;
  r.previsto = r.saldo - r.aPagar;
  r.acerto = (r.casalA - r.casalB) / 2; // > 0: B deve para A
  const orc = Number(p.orcamento) || 0;
  if (orc) { r.orcamento = orc; r.restante = orc - r.gastos; r.usoPct = Math.round((r.gastos / orc) * 100); }
  r.ultimos = doMes.filter(i => !sim_(i.cartao))
    .sort((a, b) => (b.data + b.criado).localeCompare(a.data + a.criado)).slice(0, 3)
    .map(i => ({ desc: i.desc || i.cat, valor: i.valor, tipo: i.tipo, quem: i.quem }));
  return json_(r);
}

/** Abrir a URL /exec no celular mostra um botão que conecta o app sozinho. */
function paginaConectar_() {
  const dados = Utilities.base64Encode(JSON.stringify({ url: ScriptApp.getService().getUrl(), chave: CHAVE }), Utilities.Charset.UTF_8);
  const link = APP_URL + '#conectar=' + encodeURIComponent(dados);
  const html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;font-family:-apple-system,Roboto,sans-serif;background:#0f0b24;color:#fff;text-align:center;padding:48px 24px">' +
    '<div style="font-size:56px">💜</div><h2>Nossas Finanças</h2>' +
    '<p style="color:#a79fd0">Toque no botão neste celular para ligar o app a esta planilha.</p>' +
    '<a href="' + link + '" target="_top" style="display:inline-block;margin-top:16px;padding:16px 28px;border-radius:16px;' +
    'background:linear-gradient(135deg,#8b5cf6,#ff5fa2);color:#fff;font-weight:700;text-decoration:none">🔗 Conectar este celular</a>' +
    '<p style="color:#a79fd0;font-size:12px;margin-top:28px">Não compartilhe este endereço: ele dá acesso aos dados do casal.</p></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('Conectar').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
