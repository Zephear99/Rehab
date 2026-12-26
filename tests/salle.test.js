/* Tests du mode salle série par série et du repos (lots 3 et 4).
   Lancement : node tests/salle.test.js   (Node 18+ et Playwright avec Chromium installés). Données fictives uniquement. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), BASE = 'http://app.test/';
const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixture-programme.json'), 'utf8');
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json' };
async function open(browser, opts){
  const ctx = await browser.newContext(Object.assign({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true }, opts || {}));
  await ctx.route(BASE + '**', route => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/$/, '/index.html');
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) return route.fulfill({ status:404, body:'' });
    route.fulfill({ status:200, body:fs.readFileSync(file), contentType:TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status:200, body:'' }));
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  await page.addInitScript(`if (!localStorage.getItem('pds_catalog')) localStorage.setItem('pds_catalog', ${JSON.stringify(FIXTURE)})`);
  await page.goto(BASE); await page.waitForTimeout(800);
  return page;
}
/* Séance du jour en musculation, avec une séance passée pour que les valeurs soient proposées (12 × 20 kg). */
async function gym(page){
  await page.evaluate(`
    const d = new Date(); d.setDate(d.getDate() - 4);
    const a = newSession(d, [{ prog:'musc-pec-stat', sem:null }]); a.done = true; a.items.forEach(i => { i.done = true; i.sets = i.sets.map(() => ({ r:'12', c:'20', t:'' })); }); commitSession(a);
    viewDate = new Date(); session = newSession(new Date(), [{ prog:'musc-pec-stat', sem:null }]); commitSession(session); renderSess();`);
  await page.getByRole('button', { name:'Mode salle' }).click(); await page.waitForTimeout(250);
}
const cur = `(() => { const it = session.items.filter(i => EBY[i.exId]).sort((a, b) => bySeq(EBY[a.exId].prog, EBY[b.exId].prog))[0]; return it; })()`;
const endRest = p => p.evaluate(`T.end = Date.now() - 1000; T.rang = true;`).then(() => p.waitForTimeout(400));

const tests = {
  'S1 · une série conforme = un seul geste': async b => {
    const p = await open(b); await gym(p);
    let taps = 0; const n = await p.evaluate(`${cur}.sets.length`);
    for (let i = 0; i < n; i++){ await p.getByRole('button', { name:'Série faite' }).click(); taps++; await endRest(p); }
    const r = await p.evaluate(`const it = session.items.find(i => i.exId === ${cur}.exId); [it.done, it.sets.filter(s => s.ok).length, it.sets.map(s => s.r + '×' + s.c).join(' ')]`);
    return [r[0] && r[1] === n && taps === n && !p.errors.length, taps + ' gestes pour ' + n + ' séries · exercice fait ' + r[0] + ' · valeurs ' + r[2] + (p.errors.length ? ' · erreurs ' + p.errors : '')];
  },
  'S2 · « Série faite » lance le repos prévu, en plein écran': async b => {
    const p = await open(b); await gym(p);
    const want = await p.evaluate(`const it = ${cur}; restOf(exView(EBY[it.exId], altOf(it)))`);
    await p.getByRole('button', { name:'Série faite' }).click(); await p.waitForTimeout(300);
    const r = await p.evaluate(`[T.running, T.total, !!document.querySelector('.gr-ring'), document.querySelectorAll('.gym input').length, !!document.querySelector('.gym-go')]`);
    return [r[0] && r[1] === want && r[2] && r[3] === 0 && !r[4], 'repos ' + r[1] + ' s (prévu ' + want + ') · écran de repos ' + r[2] + ' · saisies visibles ' + r[3] + ' · bouton série visible ' + r[4]];
  },
  'S3 · fin du repos : retour automatique à la série suivante, valeurs prêtes': async b => {
    const p = await open(b); await gym(p);
    await p.getByRole('button', { name:'Série faite' }).click(); await endRest(p);
    const r = await p.evaluate(`[!!document.querySelector('.gym-go'), document.querySelector('.gs-set').textContent, [...document.querySelectorAll('.gs-tile b')].map(b => b.textContent).join(' / ')]`);
    return [r[0] && /Série 2/.test(r[1]) && r[2] === '12 / 20', r[1] + ' · ' + r[2]];
  },
  'S4 · corriger une valeur : la série suivante reprend la correction': async b => {
    const p = await open(b); await gym(p);
    await p.getByRole('button', { name:/^kg 20/ }).click(); await p.getByRole('button', { name:'Plus' }).click();
    await p.getByRole('button', { name:'Série faite' }).click(); await endRest(p);
    const r = await p.evaluate(`const it = session.items.find(i => i.exId === ${cur}.exId); [it.sets[0].c, it.sets[1].c]`);
    return [r[0] === '22,5' || r[0] === '22.5', 'série 1 : ' + r[0] + ' kg · série 2 proposée : ' + r[1] + ' kg'].map((x, i) => i === 0 ? x && (r[1] === r[0]) : x);
  },
  'S5 · le repos et le mode salle survivent à un rechargement': async b => {
    const p = await open(b); await gym(p);
    await p.getByRole('button', { name:'Série faite' }).click(); await p.waitForTimeout(300);
    await p.reload(); await p.waitForTimeout(900);
    const r = await p.evaluate(`[!!document.querySelector('.gym'), !!document.querySelector('.gr-ring'), Math.round(timerLeft()), session.items.find(i => i.exId === ${cur}.exId).sets[0].ok === true]`);
    return [r[0] && r[1] && r[2] > 60 && r[3], 'mode salle ' + r[0] + ' · repos affiché ' + r[1] + ' · reste ' + r[2] + ' s · série 1 gardée ' + r[3]];
  },
  'S6 · sonnerie programmée à l’avance, reprogrammée sur +30 s, annulée sur Passer': async b => {
    const p = await open(b); await gym(p);
    await p.getByRole('button', { name:'Série faite' }).click(); await p.waitForTimeout(200);
    const a = await p.evaluate(`[endSched.length, endAt - audioCtx.currentTime]`);
    await p.getByRole('button', { name:'+30 s' }).click();
    const c = await p.evaluate(`[endSched.length, endAt - audioCtx.currentTime]`);
    await p.getByRole('button', { name:'Passer' }).click(); await p.waitForTimeout(200);
    const d = await p.evaluate(`[endSched.length, T.running, !!document.querySelector('.gym-go')]`);
    return [a[0] > 0 && Math.abs(a[1] - 90) < 2 && Math.abs(c[1] - 120) < 2 && d[0] === 0 && !d[1] && d[2],
      'programmée à ' + a[1].toFixed(1) + ' s · après +30 s : ' + c[1].toFixed(1) + ' s · après Passer : ' + d[0] + ' note, minuteur ' + d[1]];
  },
  'S7 · exercice arrêté en cours : seules les séries validées comptent': async b => {
    const p = await open(b); await gym(p);
    await p.getByRole('button', { name:'Série faite' }).click(); await endRest(p);
    await p.getByRole('button', { name:'Série faite' }).click(); await endRest(p);
    const r = await p.evaluate(`[Stats.session(session).series, session.items.find(i => i.exId === ${cur}.exId).done]`);
    return [r[0] === 2 && r[1] === false, r[0] + ' séries comptées (attendu 2), exercice fini ' + r[1]];
  },
  'S11 · pas de série fantôme : une série vide ne se valide pas': async b => {
    const p = await open(b);
    await p.evaluate(`viewDate = new Date(); session = newSession(new Date(), [{ prog:'musc-pec-stat', sem:null }]); session.items.forEach(i => i.sets.forEach(s => { s.r = ''; s.c = ''; s.t = ''; })); commitSession(session); renderSess();`);
    await p.getByRole('button', { name:'Mode salle' }).click(); await p.waitForTimeout(250);
    await p.getByRole('button', { name:'Série faite' }).click(); await p.waitForTimeout(200);
    const r = await p.evaluate(`[Stats.session(session).series, T.running, !!document.getElementById('gymEdit')]`);
    return [r[0] === 0 && !r[1] && r[2], 'séries comptées ' + r[0] + ' · repos lancé ' + r[1] + ' · correction ouverte ' + r[2]];
  },
  'S8 · écran de série épuré : moins de 30 commandes': async b => {
    const p = await open(b); await gym(p);
    const n = await p.evaluate(`[...document.querySelectorAll('.gym button, .gym input, .gym a, .gym summary')].filter(x => x.offsetParent).length`);
    return [n < 30, n + ' commandes visibles'];
  },
  'S9 · retour Android ferme le mode salle et garde la séance': async b => {
    const p = await open(b); await gym(p);
    await p.getByRole('button', { name:'Série faite' }).click(); await p.waitForTimeout(200);
    await p.goBack(); await p.waitForTimeout(300);
    const r = await p.evaluate(`[!!document.querySelector('.gym'), localStorage.getItem('pds_gym'), JSON.parse(localStorage.getItem('pds_sessions'))[session.id].items.some(i => (i.sets || []).some(s => s.ok))]`);
    return [!r[0] && r[1] === 'null' && r[2], 'mode salle ouvert ' + r[0] + ' · reprise ' + r[1] + ' · série enregistrée ' + r[2]];
  },
  'S10 · écran sombre et clair, 390 px : rien ne déborde': async b => {
    const out = [];
    for (const scheme of ['light', 'dark']){
      const p = await open(b, { colorScheme:scheme }); await gym(p);
      const a = await p.evaluate(`document.querySelector('.gym').scrollWidth`);
      await p.getByRole('button', { name:'Série faite' }).click(); await p.waitForTimeout(250);
      const c = await p.evaluate(`document.querySelector('.gym').scrollWidth`);
      out.push([scheme, a, c, p.errors.length]);
    }
    return [out.every(x => x[1] <= 390 && x[2] <= 390 && !x[3]), out.map(x => x[0] + ' : série ' + x[1] + ' px, repos ' + x[2] + ' px, erreurs ' + x[3]).join(' · ')];
  },
};
(async () => {
  const b = await chromium.launch(); let fail = 0;
  for (const [name, fn] of Object.entries(tests)){
    let ok, info;
    try { [ok, info] = await fn(b); } catch(e){ ok = false; info = 'erreur : ' + e.message.split('\n')[0]; }
    if (!ok) fail++;
    console.log((ok ? '✓ ' : '✗ ') + name + '\n    ' + info);
  }
  await b.close();
  console.log('\n' + (Object.keys(tests).length - fail) + ' / ' + Object.keys(tests).length + ' réussis');
  process.exit(fail ? 1 : 0);
})();
