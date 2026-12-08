// Renderiza cada quadro de cenas.html em PNG/JPG: node render.js <pasta_saida> [fps] [duracao] [passo]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const out = process.argv[2];
  const fps = +(process.argv[3] || 30), dur = +(process.argv[4] || 41), step = +(process.argv[5] || 1);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.resolve(__dirname, 'cenas.html'));
  await page.evaluate(() => document.fonts.ready);
  const n = Math.round(fps * dur);
  for (let i = 0; i < n; i += step) {
    await page.evaluate((t) => window.render(t), i / fps);
    await page.screenshot({ path: path.join(out, `q${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 95 });
  }
  await browser.close();
})();
