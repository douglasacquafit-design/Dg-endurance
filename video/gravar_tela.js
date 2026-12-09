// Regrava a tela do celular usada no vídeo, a partir do app relatorios-ima rodando localmente.
// Uso: node gravar_tela.js <pasta_do_app_relatorios-ima> <pasta_saida>
// O login do Supabase é simulado (nada é enviado ao banco real).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [APP, OUT] = process.argv.slice(2).map((p) => path.resolve(p));
const FPS = 30;
const SEG = [4.0, 4.35, 4.15, 4.85]; // duração de cada passo no vídeo

const FAKE_SB = `window.supabase={createClient(){const ok=()=>Promise.resolve({data:null,error:null});
 const q=()=>{const b={select:()=>b,eq:()=>b,order:()=>ok(),maybeSingle:ok,upsert:ok,then:(r)=>ok().then(r)};return b};
 return {from:q,auth:{onAuthStateChange(cb){setTimeout(()=>cb('SIGNED_IN',{user:{id:'demo',email:''}}),0);return {data:{subscription:{unsubscribe(){}}}}},
 signOut:ok,getUser:ok,signInWithPassword:ok,signUp:ok,resetPasswordForEmail:ok,updateUser:ok}}}};`;

// Notas fiscais fictícias de novembro/2026
function notas() {
  const prods = [['101', 'LINGUICA TOSCANA'], ['102', 'LINGUICA DE FRANGO'], ['103', 'HAMBURGUER BOVINO'],
    ['104', 'ALMONDEGA DE FRANGO'], ['105', 'CARNE MOIDA TEMPERADA']];
  const clis = [['ACOUGUE BOA CARNE', 'Belo Horizonte'], ['SUPERMERCADO SERRA VERDE', 'Contagem'], ['MERCEARIA DO ZE', 'Betim'],
    ['RESTAURANTE SABOR DE MINAS', 'Nova Lima'], ['EMPORIO CENTRAL', 'Sabara']];
  const qtds = [36, 28.8, 48, 12, 19.2, 60, 24, 40.8, 30, 64.8, 18, 57.6];
  const out = []; let item = 0;
  for (let i = 0; i < 14; i++) {
    const dia = String(28 - i * 2 < 3 ? 3 : 28 - i * 2).padStart(2, '0');
    const [cli, mun] = clis[i % 5]; const nf = 2413 - i;
    const nItens = i < 12 ? 3 : 2;
    let dets = '';
    for (let k = 0; k < nItens; k++) {
      const [cod, nome] = prods[(i + k) % 5]; const q = qtds[item++ % qtds.length].toFixed(4);
      dets += `<det nItem="${k + 1}"><prod><cProd>${cod}</cProd><xProd>${nome}</xProd><uCom>KG</uCom><qCom>${q}</qCom><uTrib>KG</uTrib><qTrib>${q}</qTrib></prod></det>`;
    }
    out.push({ name: `NFe${nf}.xml`, mimeType: 'text/xml', buffer: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?><nfeProc><NFe><infNFe Id="NFe3126110000000000015555001000${nf}1000${nf}"><ide><nNF>${nf}</nNF><dhEmi>2026-11-${dia}T10:00:00-03:00</dhEmi><tpNF>1</tpNF></ide><dest><xNome>${cli}</xNome><enderDest><xMun>${mun}</xMun><UF>MG</UF></enderDest></dest>${dets}</infNFe></NFe></nfeProc>`) });
  }
  return out;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--lang=pt-BR'], env: { ...process.env, LANG: 'pt_BR.UTF-8', LANGUAGE: 'pt_BR' } });
  const page = await browser.newPage({ viewport: { width: 406, height: 674 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await page.route('**/supabase.js', (r) => r.fulfill({ contentType: 'application/javascript', body: FAKE_SB }));
  await page.addInitScript(() => {
    localStorage.setItem('imaRel.v1:demo', JSON.stringify({ fab: { nome: 'Alimentos Exemplo Ltda', cnpj: '00.000.000/0001-00', reg: '0000', mun: 'Belo Horizonte', rt: 'Responsável Exemplo' }, produtos: [], vendas: [], controles: [], lim: {}, upd: 1 }));
    // A data do vídeo: 8/12/2026 (faltam 2 dias para o prazo)
    const D = Date, fixo = new D('2026-12-08T10:00:00-03:00').getTime();
    window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [fixo])) } static now() { return fixo } };
  });
  await page.goto('file://' + path.join(APP, 'index.html'));
  await page.waitForSelector('#app:not([hidden])');
  await page.addStyleTag({ content: '#toque{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.55);box-shadow:0 0 0 2px rgba(0,0,0,.15);pointer-events:none;z-index:99;opacity:0}' });
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'toque'; document.body.append(d); });
  await page.waitForTimeout(500);

  let n = 0;
  const shot = async () => page.screenshot({ path: path.join(OUT, `t${String(n++).padStart(5, '0')}.png`) });
  const rolar = (y) => page.evaluate((y) => window.scrollTo(0, y), y);
  const ease = (x) => (x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  const toque = (sel, vis) => page.evaluate(([sel, vis]) => {
    const r = document.querySelector(sel).getBoundingClientRect(), t = document.getElementById('toque');
    t.style.left = r.left + r.width / 2 + 'px'; t.style.top = r.top + r.height / 2 + 'px'; t.style.opacity = vis;
  }, [sel, vis]);
  const aba = (t) => page.evaluate((t) => { document.querySelector(`[data-t="${t}"]`).click(); window.scrollTo(0, 0) }, t);

  // Passo 1: importar notas
  const f1 = Math.round(SEG[0] * FPS);
  for (let i = 0; i < f1; i++) {
    if (i === 18) await toque('label.btn', .9);
    if (i === 30) { await toque('label.btn', 0); await page.setInputFiles('#fileNF', notas()); await page.waitForTimeout(150); }
    await shot();
  }
  // Passo 2: lista de vendas rolando
  const topoLista = await page.evaluate(() => { const e = document.querySelector('#mesV'); return e.getBoundingClientRect().top + scrollY - 40 });
  const f2 = Math.round(SEG[1] * FPS);
  for (let i = 0; i < f2; i++) { await rolar(topoLista + 1500 * ease(i / (f2 - 1))); await shot(); }
  // Passo 3: relatório do mês, trocando para toneladas
  await aba('rel'); await page.waitForTimeout(200);
  const f3 = Math.round(SEG[2] * FPS);
  for (let i = 0; i < f3; i++) {
    if (i === 30) await toque('#unRel', .9);
    if (i === 45) { await toque('#unRel', 0); await page.selectOption('#unRel', 't'); await page.waitForTimeout(100); }
    await shot();
  }
  // Passo 4: modelo da Portaria rolando (tabela reduzida para caber na largura, como uma página)
  await page.evaluate(() => { const s = document.querySelector('.scroll'), t = s.querySelector('table'); t.style.zoom = Math.min(1, s.clientWidth / t.scrollWidth); });
  const topoDoc = await page.evaluate(() => { const e = document.querySelector('.scroll table'); return e.getBoundingClientRect().top + scrollY - 10 });
  const fimDoc = await page.evaluate(() => { const r = document.querySelector('.scroll table').getBoundingClientRect(); return r.bottom + scrollY - innerHeight + 24 });
  const f4 = Math.round(SEG[3] * FPS);
  for (let i = 0; i < f4; i++) { await rolar(Math.min(fimDoc, topoDoc + (fimDoc - topoDoc) * ease(Math.max(0, i - 10) / (f4 - 11)))); await shot(); }
  await browser.close();
  console.log(n + ' quadros');
})();
