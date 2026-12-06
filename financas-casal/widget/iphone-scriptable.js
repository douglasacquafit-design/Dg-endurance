// Nossas Finanças — widget para iPhone (app gratuito "Scriptable")
// Mostra saldo do mês, gastos, orçamento e quem deve para quem.
// Tocar no widget abre o app; o widget pequeno vira um atalho de "novo gasto".

// ====== CONFIGURE AQUI ======
const URL_SCRIPT = 'https://script.google.com/macros/s/COLE_AQUI/exec'; // mesma URL dos Ajustes do app
const CHAVE = 'troque-esta-chave';                                       // mesma chave do Apps Script
const ORCAMENTO = 5000;                                                  // 0 para esconder
const NOME_A = 'Pessoa 1';
const NOME_B = 'Pessoa 2';
const URL_APP = 'https://SEU-ENDERECO/financas-casal/index.html';        // onde o app está publicado
// ============================

const fmt = (v) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtK = (v) => Math.abs(v) >= 10000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : fmt(v);

async function dados() {
  const url = `${URL_SCRIPT}?resumo=1&chave=${encodeURIComponent(CHAVE)}&orcamento=${ORCAMENTO}`;
  const fm = FileManager.local();
  const cache = fm.joinPath(fm.documentsDirectory(), 'financas-casal.json');
  try {
    const j = await new Request(url).loadJSON();
    if (!j.ok) throw new Error(j.erro);
    fm.writeString(cache, JSON.stringify(j));
    return j;
  } catch (e) {
    if (fm.fileExists(cache)) return Object.assign(JSON.parse(fm.readString(cache)), { offline: true });
    return { erro: String(e.message || e) };
  }
}

function texto(stack, t, size, cor = Color.white(), peso = 'regular', opac = 1) {
  const el = stack.addText(t);
  el.font = peso === 'bold' ? Font.boldSystemFont(size) : peso === 'heavy' ? Font.heavySystemFont(size) : Font.systemFont(size);
  el.textColor = cor; el.textOpacity = opac; el.minimumScaleFactor = 0.6; el.lineLimit = 1;
  return el;
}

function barra(stack, pct, largura) {
  const ctx = new DrawContext();
  ctx.size = new Size(largura, 8); ctx.opaque = false; ctx.respectScreenScale = true;
  const fundo = new Path(); fundo.addRoundedRect(new Rect(0, 0, largura, 8), 4, 4);
  ctx.addPath(fundo); ctx.setFillColor(new Color('#ffffff', 0.25)); ctx.fillPath();
  const w = Math.max(8, Math.min(pct, 100) / 100 * largura);
  const fr = new Path(); fr.addRoundedRect(new Rect(0, 0, w, 8), 4, 4);
  ctx.addPath(fr); ctx.setFillColor(new Color(pct > 100 ? '#fecaca' : pct > 80 ? '#fbbf24' : '#ffffff')); ctx.fillPath();
  stack.addImage(ctx.getImage()).imageSize = new Size(largura, 8);
}

async function montar() {
  const d = await dados();
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [new Color('#7c3aed'), new Color('#db2777'), new Color('#f97316')];
  g.locations = [0, 0.65, 1.15];
  g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1);
  w.backgroundGradient = g;
  w.setPadding(14, 14, 14, 14);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const familia = config.widgetFamily || 'medium';
  w.url = familia === 'small' ? URL_APP + '?add=gasto' : URL_APP;

  if (d.erro) { texto(w, '💜 Nossas Finanças', 13, Color.white(), 'bold'); w.addSpacer(6); texto(w, 'Configure a URL e a chave', 12); return w; }

  const topo = w.addStack(); topo.centerAlignContent();
  texto(topo, '💜 Saldo do mês', 12, Color.white(), 'bold', 0.9);
  topo.addSpacer();
  if (d.offline) texto(topo, 'offline', 10, Color.white(), 'regular', 0.7);
  w.addSpacer(2);
  texto(w, fmt(d.saldo), familia === 'small' ? 22 : 28, Color.white(), 'heavy');
  w.addSpacer(6);

  if (familia === 'small') {
    texto(w, '↓ ' + fmtK(d.gastos) + ' gastos', 12, Color.white(), 'regular', 0.9);
    if (d.orcamento) { w.addSpacer(6); barra(w, d.usoPct, 120); w.addSpacer(3); texto(w, d.restante >= 0 ? 'resta ' + fmtK(d.restante) : 'passou ' + fmtK(-d.restante), 10, Color.white(), 'regular', 0.85); }
    w.addSpacer();
    texto(w, '＋ tocar p/ anotar gasto', 10, Color.white(), 'bold', 0.85);
    return w;
  }

  const linha = w.addStack();
  const caixa = (t, v) => {
    const c = linha.addStack(); c.layoutVertically(); c.backgroundColor = new Color('#ffffff', 0.16);
    c.cornerRadius = 12; c.setPadding(6, 10, 6, 10);
    texto(c, t, 10, Color.white(), 'regular', 0.85); texto(c, v, 14, Color.white(), 'bold');
    return c;
  };
  caixa('↑ Entradas', fmtK(d.receitas)); linha.addSpacer(8);
  caixa('↓ Gastos', fmtK(d.gastos)); linha.addSpacer();

  w.addSpacer(8);
  if (d.orcamento) {
    const o = w.addStack();
    texto(o, `Orçamento ${d.usoPct}%`, 10, Color.white(), 'regular', 0.9); o.addSpacer();
    texto(o, d.restante >= 0 ? 'resta ' + fmtK(d.restante) : 'passou ' + fmtK(-d.restante), 10, Color.white(), 'bold');
    w.addSpacer(3); barra(w, d.usoPct, 290); w.addSpacer(6);
  }
  const ac = d.acerto;
  texto(w, Math.abs(ac) < 0.01 ? '🤝 Contas do casal equilibradas'
    : `🤝 ${ac > 0 ? NOME_B : NOME_A} deve ${fmt(Math.abs(ac))} p/ ${ac > 0 ? NOME_A : NOME_B}`, 11, Color.white(), 'bold');

  if (familia === 'large' && d.ultimos?.length) {
    w.addSpacer(10); texto(w, 'Últimos lançamentos', 12, Color.white(), 'bold', 0.9); w.addSpacer(4);
    d.ultimos.forEach((u) => {
      const l = w.addStack();
      texto(l, `${u.quem === 'b' ? NOME_B : NOME_A} · ${u.desc}`, 11, Color.white(), 'regular', 0.9); l.addSpacer();
      texto(l, (u.tipo === 'gasto' ? '−' : '+') + fmt(u.valor), 11, Color.white(), 'bold');
      w.addSpacer(3);
    });
  }
  return w;
}

const widget = await montar();
if (config.runsInWidget) Script.setWidget(widget); else await widget.presentMedium();
Script.complete();
