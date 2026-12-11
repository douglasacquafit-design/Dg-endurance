/* Nossas Finanças — controle financeiro do casal (PWA, sem dependências) */
(() => {
  'use strict';

  // ---------- Categorias ----------
  const CATS = {
    gasto: [
      ['mercado', '🛒', 'Mercado'], ['casa', '🏠', 'Casa'], ['contas', '💡', 'Contas'],
      ['restaurante', '🍔', 'Comida fora'], ['transporte', '🚗', 'Transporte'], ['saude', '❤️', 'Saúde'],
      ['lazer', '🎉', 'Lazer'], ['compras', '🛍️', 'Compras'], ['pets', '🐶', 'Pets'],
      ['viagem', '✈️', 'Viagem'], ['educacao', '📚', 'Educação'], ['cartao', '💳', 'Fatura cartão'],
      ['assinaturas', '📺', 'Assinaturas'], ['outros', '📦', 'Outros'],
    ],
    receita: [
      ['salario', '💼', 'Salário'], ['extra', '💰', 'Extra'], ['investimento', '📈', 'Rendimento'],
      ['presente', '🎁', 'Presente'], ['reembolso', '↩️', 'Reembolso'], ['outros_r', '✨', 'Outros'],
    ],
  };
  const CAT = {};
  Object.values(CATS).flat().forEach(([id, em, nome]) => (CAT[id] = { em, nome }));
  const CORES = ['#ff5fa2', '#8b5cf6', '#38bdf8', '#34d399', '#fbbf24', '#f97316', '#f87171', '#a3e635', '#22d3ee', '#e879f9', '#94a3b8', '#facc15'];

  // ---------- Estado ----------
  const K = { itens: 'fc_itens', cfg: 'fc_cfg', dels: 'fc_dels' };
  const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  let itens = ler(K.itens, []);
  let dels = ler(K.dels, []); // ids apagados ainda não enviados
  let cfg = Object.assign({ nomeA: 'Pessoa 1', nomeB: 'Pessoa 2', orcamento: 0, eu: 'a', url: '', chave: '' }, ler(K.cfg, {}));
  let mesAtual = hojeISO().slice(0, 7);
  let filtro = 'todos';
  let editando = null;
  let novo = {};

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const R = (v) => brl.format(v || 0);
  const Rc = (v) => (Math.abs(v) >= 10000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : R(v));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function hojeISO() {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  function nomeMes(ym, curto) {
    const [y, m] = ym.split('-').map(Number);
    const s = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', curto ? { month: 'short' } : { month: 'long', year: 'numeric' });
    return s.replace('.', '').replace(' de ', ' ');
  }
  function somaMes(ym, n) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  const nome = (q) => (q === 'b' ? cfg.nomeB : cfg.nomeA);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const parseValor = (s) => {
    s = String(s).trim().replace(/[^\d,.-]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    return Math.round(parseFloat(s) * 100) / 100 || 0;
  };

  function salvarLocal() { gravar(K.itens, itens); gravar(K.dels, dels); }

  // ---------- Cálculos ----------
  function resumo(ym) {
    const doMes = itens.filter((i) => !i.ign && i.data.startsWith(ym));
    const r = { itens: doMes, receitas: 0, rFixa: 0, rVar: 0, gastos: 0, aPagar: 0, pagas: 0, noCartao: 0, pagoA: 0, pagoB: 0, casalA: 0, casalB: 0, cats: {} };
    for (const i of doMes) {
      if (i.tipo === 'gasto' && i.cartao) { r.noCartao += i.valor; continue; } // já está na fatura
      if (ehConta(i) && !i.pago) { r.aPagar += i.valor; continue; }           // ainda não saiu do bolso
      if (ehConta(i)) r.pagas += i.valor;
      if (i.tipo === 'receita') {
        r.receitas += i.valor;
        if (i.renda === 'fixa') r.rFixa += i.valor; else r.rVar += i.valor;
        continue;
      }
      r.gastos += i.valor;
      r[i.quem === 'b' ? 'pagoB' : 'pagoA'] += i.valor;
      if (i.divisao === 'casal') r[i.quem === 'b' ? 'casalB' : 'casalA'] += i.valor;
      r.cats[i.cat] = (r.cats[i.cat] || 0) + i.valor;
    }
    r.saldo = r.receitas - r.gastos;
    r.previsto = r.saldo - r.aPagar;
    // Acerto: despesas do casal são divididas meio a meio
    r.acerto = (r.casalA - r.casalB) / 2; // >0: B deve para A
    return r;
  }

  // ---------- Rendas fixas: repetem sozinhas todo mês ----------
  // Cada renda fixa pertence a uma "série" (id da primeira ocorrência). Os meses seguintes
  // ganham o id determinístico fx-<série>-<AAAA-MM>, então os dois celulares geram o mesmo
  // lançamento sem duplicar. A ocorrência mais recente define o valor dos próximos meses.
  const ehConta = (i) => i.tipo === 'gasto' && (i.renda === 'fixa' || i.renda === 'recorrente');
  function ultimoDia(ym) { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); }
  function gerarFixas() {
    const ate = hojeISO().slice(0, 7);
    const series = {};
    for (const i of itens) if (i.serie) (series[i.serie] ||= []).push(i);
    const ids = new Set(itens.map((i) => i.id));
    let novos = 0;
    for (const [serie, occ] of Object.entries(series)) {
      occ.sort((a, b) => a.data.localeCompare(b.data));
      const ultima = occ[occ.length - 1];
      if (ultima.fim || !(ultima.renda === 'fixa' || ultima.renda === 'recorrente')) continue;
      const base = [...occ].reverse().find((o) => !o.ign) || ultima;
      const dia = Number(occ[0].data.slice(8, 10)) || 1;
      const limite = base.ate && base.ate < ate ? base.ate : ate; // "repetir até"
      for (let ym = somaMes(ultima.data.slice(0, 7), 1); ym <= limite; ym = somaMes(ym, 1)) {
        const id = 'fx-' + serie + '-' + ym;
        if (ids.has(id)) continue;
        ids.add(id);
        itens.push({
          id, tipo: base.tipo, valor: base.valor, cat: base.cat, quem: base.quem, divisao: base.divisao,
          data: ym + '-' + String(Math.min(dia, ultimoDia(ym))).padStart(2, '0'), desc: base.desc,
          criado: new Date().toISOString(), renda: base.renda, serie, fim: false, ign: false,
          pago: false, cartao: !!base.cartao, ate: base.ate || '', pend: true,
        });
        novos++;
      }
    }
    if (novos) salvarLocal();
    return novos;
  }

  // ---------- Render ----------
  function render() {
    const r = resumo(mesAtual);
    $('#mesTitulo').textContent = nomeMes(mesAtual);
    $('#ola').textContent = `Olá, ${cfg.nomeA} & ${cfg.nomeB} 💜`;
    $('#saldo').textContent = R(r.saldo);
    $('#receitas').textContent = R(r.receitas);
    $('#gastos').textContent = R(r.gastos);

    // orçamento
    const orc = Number(cfg.orcamento) || 0;
    $('#orcamentoBox').classList.toggle('hidden', !orc);
    if (orc) {
      const pc = (r.gastos / orc) * 100;
      const resta = orc - r.gastos;
      $('#orcTexto').textContent = resta >= 0 ? `resta ${R(resta)}` : `passou ${R(-resta)} 😬`;
      const b = $('#orcBarra');
      b.style.width = Math.min(pc, 100) + '%';
      b.className = 'barra-fill' + (pc > 100 ? ' estouro' : pc > 80 ? ' alerta' : '');
    }

    // casal
    $('#avA').textContent = cfg.nomeA[0]?.toUpperCase() || 'A';
    $('#avB').textContent = cfg.nomeB[0]?.toUpperCase() || 'B';
    $('#nomeA1').textContent = cfg.nomeA; $('#nomeB1').textContent = cfg.nomeB;
    $('#gastoA').textContent = R(r.pagoA); $('#gastoB').textContent = R(r.pagoB);
    $('#fA').textContent = cfg.nomeA; $('#fB').textContent = cfg.nomeB;
    $$('#segQuem button')[0].textContent = cfg.nomeA;
    $$('#segQuem button')[1].textContent = cfg.nomeB;

    const ac = r.acerto;
    $('#acerto').innerHTML = Math.abs(ac) < 0.01
      ? '🤝 Contas do casal equilibradas este mês!'
      : `🤝 Acerto do mês: <b>${esc(nome(ac > 0 ? 'b' : 'a'))}</b> deve <b>${R(Math.abs(ac))}</b> para ${esc(nome(ac > 0 ? 'a' : 'b'))}`;

    $('#previsto').innerHTML = r.aPagar > 0
      ? `Previsto no fim do mês: <b>${R(r.previsto)}</b> (faltam ${R(r.aPagar)} em contas)` : '';
    renderContas(r);

    // rendas fixas x variáveis
    $('#rFixa').textContent = R(r.rFixa);
    $('#rVar').textContent = R(r.rVar);
    const totR = r.rFixa + r.rVar;
    $('#rBarFixa').style.width = (totR ? (r.rFixa / totR) * 100 : 0) + '%';
    $('#rBarVar').style.width = (totR ? (r.rVar / totR) * 100 : 0) + '%';
    const hoje = hojeISO();
    const fixas = r.itens.filter((i) => i.tipo === 'receita' && i.renda === 'fixa').sort((a, b) => a.data.localeCompare(b.data));
    $('#listaFixas').innerHTML = fixas.map((i) => `<li data-id="${esc(i.id)}" class="li-fixa">
        <span>${CAT[i.cat]?.em || '📌'}</span>
        <span class="nm">${esc(i.desc || CAT[i.cat]?.nome || 'Renda')} <small>· ${esc(nome(i.quem))} · dia ${Number(i.data.slice(8, 10))}</small></span>
        ${i.data > hoje ? '<span class="prev">a receber</span>' : ''}<b>${R(i.valor)}</b></li>`).join('')
      || '<li class="vazio-li"><small>Nenhuma renda fixa ainda. Cadastre salários e outras entradas de todo mês em "＋ renda": elas se repetem sozinhas.</small></li>';

    // top categorias
    const top = Object.entries(r.cats).sort((x, y) => y[1] - x[1]);
    $('#topCats').innerHTML = top.length
      ? top.map(([c, v]) => `<div class="cat-pill"><span class="em">${CAT[c]?.em || '📦'}</span><p>${esc(CAT[c]?.nome || c)}</p><b>${Rc(v)}</b></div>`).join('')
      : '<p class="vazio" style="width:100%">Nenhum gasto ainda. Toque no ＋ para começar ✨</p>';

    // últimos
    const ord = [...r.itens].sort(ordenar);
    $('#ultimos').innerHTML = ord.slice(0, 6).map(itemHTML).join('') || '<p class="vazio">Sem lançamentos neste mês.</p>';

    renderLista(r);
    renderRelatorio(r);
  }

  function statusConta(i) {
    if (i.cartao) return '<span class="st info">💳 no cartão</span>';
    if (i.pago) return '<span class="st ok">paga</span>';
    if (!i.valor) return '<span class="st hoje">informar valor</span>';
    const dias = Math.round((new Date(i.data + 'T12:00') - new Date(hojeISO() + 'T12:00')) / 864e5);
    if (dias < 0) return `<span class="st atraso">atrasada ${-dias}d</span>`;
    if (dias === 0) return '<span class="st hoje">vence hoje</span>';
    if (dias <= 5) return `<span class="st breve">vence em ${dias}d</span>`;
    return '';
  }
  function contaLi(i) {
    const c = CAT[i.cat] || { em: '📦' };
    return `<li class="${i.pago ? 'paga' : ''}" data-id="${esc(i.id)}">
      ${i.cartao ? `<span style="font-size:20px">${c.em}</span>` : `<button class="ck" data-acao="pagar" aria-label="Marcar como paga">✓</button>`}
      <div class="nm" data-acao="abrir"><span>${esc(i.desc || c.nome)}</span>
        <small>${c.em} dia ${Number(i.data.slice(8, 10))} · ${esc(nome(i.quem))}${i.renda === 'recorrente' ? ' · 🔁' : ''}</small>${statusConta(i)}</div>
      <b data-acao="abrir">${i.valor ? R(i.valor) : '—'}</b></li>`;
  }
  function renderContas(r) {
    const contas = r.itens.filter((i) => ehConta(i) && !i.cartao).sort((a, b) => (a.pago - b.pago) || a.data.localeCompare(b.data));
    const cart = r.itens.filter((i) => i.tipo === 'gasto' && i.cartao).sort((a, b) => a.desc.localeCompare(b.desc));
    $('#cAPagar').textContent = R(r.aPagar);
    $('#cPagas').textContent = R(r.pagas);
    $('#cCartao').textContent = R(r.noCartao) + '/mês';
    $('#listaContas').innerHTML = contas.map(contaLi).join('')
      || '<li><small class="ajuda">Nenhuma conta fixa neste mês. Cadastre aluguel, prestações e faturas em "＋ conta": elas se repetem sozinhas.</small></li>';
    $('#listaCartao').innerHTML = cart.map(contaLi).join('');
    $('#noCartao').classList.toggle('hidden', !cart.length);
  }
  function cliqueConta(e) {
    const li = e.target.closest('li[data-id]'); if (!li) return;
    const i = itens.find((x) => x.id === li.dataset.id); if (!i) return;
    if (e.target.closest('[data-acao=pagar]')) {
      if (!i.pago && !i.valor) { abrirFolha(i); toast('Informe o valor desta conta'); return; }
      itens = itens.map((x) => (x.id === i.id ? { ...x, pago: !x.pago, pend: true } : x));
      salvarLocal(); render(); toast(i.pago ? 'Marcada como não paga' : 'Conta paga ✅');
      if (navigator.vibrate) navigator.vibrate(15);
      sincronizar();
    } else abrirFolha(i);
  }

  const ordenar = (a, b) => (b.data + (b.criado || '')).localeCompare(a.data + (a.criado || ''));

  function itemHTML(i) {
    const c = CAT[i.cat] || { em: '📦', nome: 'Outros' };
    const d = new Date(i.data + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
    return `<li class="item" data-id="${esc(i.id)}">
      <div class="ic">${c.em}</div>
      <div class="meio"><p class="t">${esc(i.desc || c.nome)}</p>
        <p class="s"><span class="tag ${i.quem}">${esc(nome(i.quem))}</span> · ${d}${i.tipo === 'gasto' && i.divisao === 'individual' ? ' · individual' : ''}${i.tipo === 'receita' ? ` · <span class="tag ${i.renda === 'fixa' ? 'fixa' : 'variavel'}">${i.renda === 'fixa' ? '📌 fixa' : '🎲 variável'}</span>` : ''}${i.data > hojeISO() && i.renda === 'fixa' && i.tipo === 'receita' ? ' <span class="prev">a receber</span>' : ''}${ehConta(i) || i.cartao ? ' · <span class="tag conta">' + (i.cartao ? '💳 cartão' : i.pago ? '✅ paga' : '⏰ a pagar') + '</span>' : ''}${i.pend ? ' <span class="pend">● não sincronizado</span>' : ''}</p></div>
      <div class="v ${i.tipo}">${i.tipo === 'gasto' ? '−' : '+'} ${R(i.valor)}</div></li>`;
  }

  function renderLista(r) {
    const q = $('#busca').value.trim().toLowerCase();
    let lst = r.itens.filter((i) =>
      (filtro === 'todos' || i.tipo === filtro || i.quem === filtro ||
        (filtro === 'contas' && (ehConta(i) || i.cartao)) ||
        (i.tipo === 'receita' && (filtro === 'fixa' ? i.renda === 'fixa' : filtro === 'variavel' && i.renda !== 'fixa'))) &&
      (!q || (i.desc || '').toLowerCase().includes(q) || (CAT[i.cat]?.nome || '').toLowerCase().includes(q)));
    lst.sort(ordenar);
    if (!lst.length) { $('#listaCompleta').innerHTML = '<p class="vazio">Nada por aqui.</p>'; return; }
    const grupos = {};
    lst.forEach((i) => (grupos[i.data] ||= []).push(i));
    $('#listaCompleta').innerHTML = Object.entries(grupos).map(([dia, its]) => {
      const tot = its.reduce((s, i) => s + (i.tipo === 'gasto' ? -i.valor : i.valor), 0);
      const lab = new Date(dia + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });
      return `<div class="dia"><span>${lab}</span><span>${R(tot)}</span></div><ul class="lista">${its.map(itemHTML).join('')}</ul>`;
    }).join('');
  }

  function renderRelatorio(r) {
    $('#relFixa').textContent = R(r.rFixa);
    $('#relVar').textContent = R(r.rVar);
    const totR = r.rFixa + r.rVar;
    $('#relRendaTexto').textContent = !totR ? 'Sem entradas neste mês.'
      : `${Math.round((r.rFixa / totR) * 100)}% das entradas são fixas. ` +
        (r.rFixa >= r.gastos ? '✅ A renda fixa sozinha cobre os gastos do mês.' : `⚠️ A renda fixa cobre ${Math.round((r.rFixa / Math.max(r.gastos, 1)) * 100)}% dos gastos: o resto depende da renda variável.`);
    const ent = Object.entries(r.cats).sort((x, y) => y[1] - x[1]);
    const tot = r.gastos;
    $('#donutTotal').textContent = Rc(tot);
    let acc = 0;
    const raio = 15.9155; // circunferência = 100
    let svg = `<circle cx="21" cy="21" r="${raio}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="5"/>`;
    ent.forEach(([, v], k) => {
      const p = (v / tot) * 100;
      svg += `<circle cx="21" cy="21" r="${raio}" fill="none" stroke="${CORES[k % CORES.length]}" stroke-width="5" stroke-dasharray="${Math.max(p - 0.6, 0.1)} ${100 - p + 0.6}" stroke-dashoffset="${-acc}"/>`;
      acc += p;
    });
    $('#donut').innerHTML = svg;
    $('#legenda').innerHTML = ent.map(([c, v], k) =>
      `<li><span class="bol" style="background:${CORES[k % CORES.length]}"></span><span class="nm">${CAT[c]?.em || ''} ${esc(CAT[c]?.nome || c)}</span><b>${R(v)}</b><span class="pc">${Math.round((v / tot) * 100)}%</span></li>`).join('')
      || '<p class="vazio">Sem gastos neste mês.</p>';

    const meses = [...Array(6)].map((_, k) => somaMes(mesAtual, k - 5));
    const dados = meses.map((m) => resumo(m));
    const max = Math.max(1, ...dados.flatMap((d) => [d.receitas, d.gastos]));
    $('#barras6').innerHTML = dados.map((d, k) => `<div class="bgrupo"><div class="bpar">
      <span class="stk" style="height:${(d.receitas / max) * 100}%" title="Fixa ${R(d.rFixa)} · Variável ${R(d.rVar)}"><i class="var" style="flex:${d.rVar}"></i><i class="fix" style="flex:${d.rFixa}"></i></span>
      <i class="gas" style="height:${(d.gastos / max) * 100}%" title="${R(d.gastos)}"></i></div>
      <small>${nomeMes(meses[k], true)}</small></div>`).join('');
  }

  // ---------- Navegação ----------
  function ir(tela) {
    $$('.tela').forEach((t) => t.classList.toggle('ativa', t.id === 'tela-' + tela));
    $$('.tab').forEach((t) => t.classList.toggle('ativo', t.dataset.ir === tela));
    if (tela === 'ajustes') preencherCfg();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  document.addEventListener('click', (e) => {
    const n = e.target.closest('[data-ir]');
    if (n) ir(n.dataset.ir);
    const it = e.target.closest('.item');
    if (it) abrirFolha(itens.find((i) => i.id === it.dataset.id));
  });
  $('#mesAnt').onclick = () => { mesAtual = somaMes(mesAtual, -1); render(); };
  $('#mesProx').onclick = () => { mesAtual = somaMes(mesAtual, 1); render(); };
  $('#filtros').onclick = (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    filtro = c.dataset.f;
    $$('.chip').forEach((x) => x.classList.toggle('ativo', x === c));
    renderLista(resumo(mesAtual));
  };
  $('#busca').oninput = () => renderLista(resumo(mesAtual));

  // Deslizar para trocar de mês na tela inicial
  let toqueX = null;
  $('#tela-inicio').addEventListener('touchstart', (e) => (toqueX = e.touches[0].clientX), { passive: true });
  $('#tela-inicio').addEventListener('touchend', (e) => {
    if (toqueX == null) return;
    const dx = e.changedTouches[0].clientX - toqueX; toqueX = null;
    if (Math.abs(dx) > 80) { mesAtual = somaMes(mesAtual, dx < 0 ? 1 : -1); render(); }
  });

  // ---------- Folha de lançamento ----------
  function abrirFolha(item, tipo) {
    editando = item || null;
    novo = item ? { ...item } : { tipo: tipo || 'gasto', cat: '', quem: cfg.eu, divisao: 'casal', renda: 'variavel', rendaManual: false, data: mesAtual === hojeISO().slice(0, 7) ? hojeISO() : mesAtual + '-01' };
    if (item) novo.rendaManual = true;
    $('#inValor').value = item ? String(item.valor).replace('.', ',') : '';
    $('#inDesc').value = item?.desc || '';
    $('#inData').value = novo.data;
    $('#btnExcluir').classList.toggle('hidden', !item);
    setTipo(novo.tipo, true);
    marcarSeg('#segQuem', 'q', novo.quem);
    marcarSeg('#segDiv', 'd', novo.divisao);
    if (novo.tipo === 'receita') setRenda(novo.renda === 'fixa' ? 'fixa' : 'variavel'); else setConta(ehConta(novo) ? novo.renda : '');
    $('#inPago').checked = !!novo.pago;
    $('#inCartao').checked = !!novo.cartao;
    $('#inAte').value = novo.ate || '';
    $('#veu').classList.add('aberto'); $('#folha').classList.add('aberta');
    if (!item) setTimeout(() => $('#inValor').focus(), 250);
  }
  function fecharFolha() { $('#veu').classList.remove('aberto'); $('#folha').classList.remove('aberta'); document.activeElement?.blur(); }
  function setTipo(t, manterCat) {
    novo.tipo = t;
    if (!manterCat || !CATS[t].some((c) => c[0] === novo.cat)) novo.cat = CATS[t][0][0];
    $$('.tt').forEach((b) => b.classList.toggle('ativo', b.dataset.tipo === t));
    $('#segDiv').classList.toggle('hidden', t === 'receita');
    $('#segRenda').classList.toggle('hidden', t !== 'receita');
    $('#segConta').classList.toggle('hidden', t !== 'gasto');
    if (t === 'receita') {
      if (!novo.rendaManual) setRenda(RENDA_PADRAO[novo.cat] || 'variavel'); else setRenda(novo.renda === 'fixa' ? 'fixa' : 'variavel');
    } else setConta(ehConta(novo) ? novo.renda : '');
    $('#gradeCats').innerHTML = CATS[t].map(([id, em, n]) => `<button class="gc ${id === novo.cat ? 'ativo' : ''}" data-c="${id}"><span class="em">${em}</span>${n}</button>`).join('');
  }
  // salário e rendimentos costumam ser fixos; o resto, variável (dá para trocar)
  const RENDA_PADRAO = { salario: 'fixa', investimento: 'fixa' };
  function setRenda(r) {
    novo.renda = r;
    marcarSeg('#segRenda', 'r', r);
    $('#notaFixa').classList.toggle('hidden', !(novo.tipo === 'receita' && r === 'fixa'));
    $('#notaFixa').textContent = '📌 Repete sozinha todo mês. Se mudar o valor na entrada mais recente, ele passa a valer para os próximos meses.';
    $('#opcoesConta').classList.toggle('hidden', !(novo.tipo === 'receita' && r === 'fixa'));
    $('#inPago').parentElement.classList.add('hidden');
    $('#lblCartao').classList.add('hidden');
  }
  // gasto: '' avulso | 'fixa' (mesmo valor todo mês) | 'recorrente' (todo mês, valor muda)
  function setConta(c) {
    novo.renda = c;
    marcarSeg('#segConta', 'c', c);
    const rep = c === 'fixa' || c === 'recorrente';
    $('#opcoesConta').classList.toggle('hidden', !rep);
    $('#inPago').parentElement.classList.toggle('hidden', !rep);
    $('#lblCartao').classList.toggle('hidden', !rep);
    $('#notaFixa').classList.toggle('hidden', !rep);
    $('#notaFixa').textContent = c === 'recorrente'
      ? '🔁 Aparece todo mês como "a pagar" com o último valor; ajuste o valor quando a conta chegar.'
      : '📌 Aparece todo mês como "a pagar". Toque em ✓ na tela inicial quando pagar.';
  }
  function marcarSeg(sel, attr, v) { $$(sel + ' button').forEach((b) => b.classList.toggle('ativo', b.dataset[attr] === v)); }

  $('#fab').onclick = () => abrirFolha();
  $('#veu').onclick = fecharFolha;
  $$('.tt').forEach((b) => (b.onclick = () => setTipo(b.dataset.tipo)));
  $('#gradeCats').onclick = (e) => { const b = e.target.closest('.gc'); if (!b) return; novo.cat = b.dataset.c; $$('.gc').forEach((x) => x.classList.toggle('ativo', x === b));
    if (novo.tipo === 'receita' && !novo.rendaManual) setRenda(RENDA_PADRAO[novo.cat] || 'variavel'); };
  $('#segConta').onclick = (e) => { const b = e.target.closest('button'); if (b) setConta(b.dataset.c); };
  $('#addConta').onclick = () => { abrirFolha(null, 'gasto'); setConta('fixa'); };
  $('#listaContas').onclick = cliqueConta;
  $('#listaCartao').onclick = cliqueConta;
  $('#segRenda').onclick = (e) => { const b = e.target.closest('button'); if (b) { novo.rendaManual = true; setRenda(b.dataset.r); } };
  $('#addRenda').onclick = () => { abrirFolha(null, 'receita'); novo.rendaManual = true; setRenda('fixa'); };
  $('#listaFixas').onclick = (e) => { const li = e.target.closest('.li-fixa'); if (li) abrirFolha(itens.find((i) => i.id === li.dataset.id)); };
  $('#segQuem').onclick = (e) => { const b = e.target.closest('button'); if (b) { novo.quem = b.dataset.q; marcarSeg('#segQuem', 'q', novo.quem); } };
  $('#segDiv').onclick = (e) => { const b = e.target.closest('button'); if (b) { novo.divisao = b.dataset.d; marcarSeg('#segDiv', 'd', novo.divisao); } };
  $('#inValor').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#inDesc').focus(); });
  $('#inDesc').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btnSalvar').click(); });

  // fechar puxando a folha para baixo
  let puxY = null;
  $('#folha').addEventListener('touchstart', (e) => { if ($('#folha').scrollTop <= 0) puxY = e.touches[0].clientY; }, { passive: true });
  $('#folha').addEventListener('touchend', (e) => { if (puxY != null && e.changedTouches[0].clientY - puxY > 110) fecharFolha(); puxY = null; });

  $('#btnSalvar').onclick = () => {
    const valor = parseValor($('#inValor').value);
    const contaSemValor = novo.tipo === 'gasto' && novo.renda === 'recorrente' && !$('#inPago').checked;
    if (valor <= 0 && !contaSemValor) { toast('Informe um valor 💸'); $('#inValor').focus(); return; }
    const repete = novo.renda === 'fixa' || novo.renda === 'recorrente';
    const reg = {
      id: editando?.id || uid(),
      tipo: novo.tipo, valor, cat: novo.cat, quem: novo.quem,
      divisao: novo.tipo === 'receita' ? 'individual' : novo.divisao,
      data: $('#inData').value || hojeISO(),
      desc: $('#inDesc').value.trim(),
      criado: editando?.criado || new Date().toISOString(),
      renda: novo.tipo === 'receita' ? (novo.renda === 'fixa' ? 'fixa' : 'variavel') : (repete ? novo.renda : ''),
      serie: editando?.serie || '', fim: false, ign: false,
      pago: novo.tipo === 'gasto' && repete ? $('#inPago').checked : false,
      cartao: novo.tipo === 'gasto' && repete ? $('#inCartao').checked : false,
      ate: repete ? $('#inAte').value : '',
      pend: true,
    };
    if (repete && !reg.serie) reg.serie = reg.id; // começa uma nova série mensal
    if (editando) itens = itens.map((i) => (i.id === reg.id ? reg : i)); else itens.push(reg);
    salvarLocal();
    mesAtual = reg.data.slice(0, 7);
    fecharFolha(); render();
    toast(editando ? 'Atualizado ✅' : reg.tipo === 'gasto' ? 'Gasto anotado ✅' : 'Entrada anotada 🎉');
    if (navigator.vibrate) navigator.vibrate(15);
    gerarFixas(); render();
    sincronizar();
  };
  $('#btnExcluir').onclick = () => {
    if (!editando) return;
    if (editando.serie) {
      // renda fixa: o lançamento fica marcado como ignorado para não ser recriado
      if (!confirm('Excluir este lançamento deste mês?')) return;
      const parar = confirm('Parar de repetir nos próximos meses?\n\nOK = parar de repetir\nCancelar = excluir só deste mês');
      itens = itens.map((i) => (i.id === editando.id ? { ...i, ign: true, fim: parar, pend: true } : i));
      salvarLocal(); fecharFolha(); render(); toast(parar ? 'Não repete mais 📌' : 'Excluído deste mês 🗑️');
      sincronizar();
      return;
    }
    if (!confirm('Excluir este lançamento?')) return;
    itens = itens.filter((i) => i.id !== editando.id);
    dels.push(editando.id);
    salvarLocal(); fecharFolha(); render(); toast('Excluído 🗑️');
    sincronizar();
  };

  // ---------- Ajustes ----------
  function preencherCfg() {
    $('#cfgA').value = cfg.nomeA; $('#cfgB').value = cfg.nomeB;
    $('#cfgOrc').value = cfg.orcamento ? String(cfg.orcamento).replace('.', ',') : '';
    $('#cfgEu').options[0].text = cfg.nomeA; $('#cfgEu').options[1].text = cfg.nomeB; $('#cfgEu').value = cfg.eu;
    $('#cfgUrl').value = cfg.url; $('#cfgChave').value = cfg.chave;
    statusSync();
  }
  $('#salvarCfg').onclick = () => {
    cfg.nomeA = $('#cfgA').value.trim() || 'Pessoa 1';
    cfg.nomeB = $('#cfgB').value.trim() || 'Pessoa 2';
    cfg.orcamento = parseValor($('#cfgOrc').value);
    cfg.eu = $('#cfgEu').value;
    cfg.url = $('#cfgUrl').value.trim();
    cfg.chave = $('#cfgChave').value.trim();
    gravar(K.cfg, cfg);
    preencherCfg(); render(); toast('Ajustes salvos 💾');
    if (cfg.url) { itens.forEach((i) => (i.pend = true)); salvarLocal(); sincronizar(true); }
  };
  $('#exportar').onclick = () => {
    const blob = new Blob([JSON.stringify({ itens, cfg: { ...cfg, chave: '' } }, null, 1)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `financas-casal-${hojeISO()}.json` });
    a.click(); URL.revokeObjectURL(a.href);
  };
  $('#importar').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      const ids = new Set(itens.map((i) => i.id));
      let n = 0;
      (d.itens || []).forEach((i) => { if (!ids.has(String(i.id))) { itens.push({ ...normalizar(i), pend: true }); n++; } });
      salvarLocal(); gerarFixas(); render(); toast(`${n} lançamentos importados 📥`); sincronizar();
    } catch { toast('Arquivo inválido'); }
  };
  $('#apagarTudo').onclick = () => {
    if (!confirm('Apagar todos os dados DESTE celular? (A planilha sincronizada não é apagada.)')) return;
    itens = []; dels = []; salvarLocal(); render(); toast('Dados apagados');
  };

  // ---------- Sincronização (Google Planilhas via Apps Script) ----------
  let sincronizando = false, ultimaSync = null, erroSync = null, avisoPlanilha = false;
  function statusSync() {
    const el = $('#syncStatus'); if (!el) return;
    el.textContent = !cfg.url ? 'Sem sincronização: dados só neste celular.'
      : erroSync ? '⚠️ Erro ao sincronizar: ' + erroSync
      : avisoPlanilha ? '⚠️ Sincroniza, mas a planilha precisa ser atualizada para guardar rendas fixas/variáveis (veja o README).'
      : ultimaSync ? '✅ Sincronizado às ' + ultimaSync.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      : 'Aguardando sincronização…';
  }
  async function sincronizar(avisar) {
    if (!cfg.url || sincronizando || !navigator.onLine) return;
    sincronizando = true;
    const btn = $('#syncBtn'); btn.className = 'sync girando';
    try {
      const upserts = itens.filter((i) => i.pend).map(({ pend, ...i }) => ({ ...i, divisao: empacotar(i) }));
      const delsEnviados = [...dels];
      const res = await fetch(cfg.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita preflight CORS
        body: JSON.stringify({ op: 'sync', chave: cfg.chave, upserts, deletes: delsEnviados }),
      });
      const j = await res.json();
      if (!j.ok) throw new Error(j.erro || 'resposta inválida');
      // o servidor é a fonte da verdade; mantém só o que mudou localmente durante a chamada
      const enviados = new Set(upserts.map((i) => i.id));
      const pendentesNovos = itens.filter((i) => i.pend && !enviados.has(i.id));
      const locais = Object.fromEntries(itens.map((i) => [i.id, i]));
      const servidorAntigo = j.itens.length > 0 && !('cartao' in j.itens[0]);
      itens = j.itens.map((i) => normalizar(i, locais[i.id])).concat(pendentesNovos);
      avisoPlanilha = false; // os campos novos viajam dentro de "divisao": qualquer planilha serve
      void servidorAntigo;
      dels = dels.filter((id) => !delsEnviados.includes(id));
      itens = itens.filter((i) => !dels.includes(i.id));
      salvarLocal();
      if (gerarFixas()) setTimeout(() => sincronizar(), 500);
      ultimaSync = new Date(); erroSync = null; btn.className = 'sync ok';
      if (avisar) toast('Sincronizado 🔄');
      render();
    } catch (err) {
      erroSync = err.message; btn.className = 'sync erro';
      if (avisar) toast('Falha ao sincronizar');
    } finally { sincronizando = false; statusSync(); }
  }
  const bool = (v) => v === true || v === 'TRUE' || v === 'true' || v === '1' || v === 1;
  // Os campos novos (fixa/variável, série, paga, cartão, até…) também vão dentro da coluna
  // "divisao" (ex.: "casal|r=fixa|s=cf-aluguel|p=1"). Assim funcionam com qualquer versão
  // do Apps Script, sem precisar atualizar o código da planilha.
  const META = { r: 'renda', s: 'serie', p: 'pago', c: 'cartao', a: 'ate', f: 'fim', g: 'ign' };
  function empacotar(i) {
    const base = i.tipo === 'receita' ? 'individual' : i.divisao === 'individual' ? 'individual' : 'casal';
    const partes = [];
    if (i.renda) partes.push('r=' + i.renda);
    if (i.serie) partes.push('s=' + i.serie);
    if (i.pago) partes.push('p=1');
    if (i.cartao) partes.push('c=1');
    if (i.ate) partes.push('a=' + i.ate);
    if (i.fim) partes.push('f=1');
    if (i.ign) partes.push('g=1');
    return partes.length ? base + '|' + partes.join('|') : base;
  }
  function desempacotar(div) {
    const [base, ...partes] = String(div || '').split('|');
    const m = {};
    partes.forEach((pt) => { const k = pt.indexOf('='); if (k > 0 && META[pt.slice(0, k)]) m[META[pt.slice(0, k)]] = pt.slice(k + 1); });
    return { base, m, tem: partes.length > 0 };
  }
  function normalizar(bruto, local) {
    const d = desempacotar(bruto.divisao);
    // prioridade: o que veio dentro de "divisao" > colunas próprias > o que este celular sabe
    const i = d.tem ? { ...bruto, renda: '', serie: '', pago: false, cartao: false, ate: '', fim: false, ign: false, ...d.m, divisao: d.base } : { ...bruto, divisao: d.base };
    const tem = (k) => k in i && i[k] !== undefined && (d.tem || i[k] !== '');
    const tipo = i.tipo === 'receita' ? 'receita' : 'gasto';
    return {
      renda: (() => {
        const r = tem('renda') ? i.renda : local?.renda;
        if (tipo === 'receita') return r === 'fixa' ? 'fixa' : 'variavel';
        return r === 'fixa' || r === 'recorrente' ? r : '';
      })(),
      pago: bool(tem('pago') ? i.pago : local?.pago),
      cartao: bool(tem('cartao') ? i.cartao : local?.cartao),
      ate: String((tem('ate') ? i.ate : local?.ate) || '').slice(0, 7),
      serie: String((tem('serie') ? i.serie : local?.serie) || ''),
      fim: bool(tem('fim') ? i.fim : local?.fim),
      ign: bool(tem('ign') ? i.ign : local?.ign),
      id: String(i.id), tipo: i.tipo === 'receita' ? 'receita' : 'gasto', valor: Number(i.valor) || 0,
      cat: i.cat || 'outros', quem: i.quem === 'b' ? 'b' : 'a', divisao: i.divisao === 'individual' ? 'individual' : 'casal',
      data: String(i.data).slice(0, 10), desc: i.desc || '', criado: i.criado || '',
    };
  }
  $('#syncBtn').onclick = () => (cfg.url ? sincronizar(true) : (ir('ajustes'), toast('Configure a sincronização ⚙️')));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
  window.addEventListener('online', () => sincronizar());
  setInterval(() => { if (!document.hidden) sincronizar(); }, 60000);

  // ---------- Toast ----------
  let tt;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 1800); }

  // ---------- Atalhos (manifest shortcuts) ----------
  const qs = new URLSearchParams(location.search);
  // Link de conexão gerado pela planilha: index.html#conectar=<base64 de {url, chave}>
  const mh = location.hash.match(/conectar=([^&]+)/);
  if (mh) {
    try {
      const c = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(mh[1])))));
      if (c.url) { cfg.url = c.url; cfg.chave = c.chave || ''; gravar(K.cfg, cfg); setTimeout(() => toast('Celular conectado à planilha 🔗'), 300); }
    } catch { setTimeout(() => toast('Link de conexão inválido'), 300); }
    history.replaceState(null, '', location.pathname + location.search);
  }
  gerarFixas();
  render();
  if (qs.get('add')) setTimeout(() => abrirFolha(null, qs.get('add') === 'receita' ? 'receita' : 'gasto'), 150);
  if (qs.get('tela')) ir(qs.get('tela'));
  if (!ler(K.cfg, {}).nomeA) setTimeout(() => { ir('ajustes'); toast('Comece colocando os nomes de vocês 💜'); }, 400);
  sincronizar();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
