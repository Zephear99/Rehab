/* Tests du lot de corrections rapides (phase 2 de l'audit).
   Lancement : node tests/rapide.test.js   (Node 18+ et Playwright avec Chromium installés)
   L'app est servie depuis le disque par Playwright : aucun serveur à lancer. Données fictives uniquement. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), BASE = 'http://app.test/';
// Programme fictif (aucune donnée de santé) : le vrai programme est dans le dépôt privé, pas dans ce dépôt public.
const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixture-programme.json'), 'utf8');
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json' };

async function open(browser, init){
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true });
  await ctx.route(BASE + '**', route => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/$/, '/index.html');
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) return route.fulfill({ status:404, body:'' });
    route.fulfill({ status:200, body:fs.readFileSync(file), contentType:TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status:200, body:'' }));
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  await page.addInitScript(`localStorage.setItem('pds_catalog', ${JSON.stringify(FIXTURE)})`);
  if (init) await page.addInitScript(init);
  await page.goto(BASE); await page.waitForTimeout(800);
  return page;
}
// Aide commune, injectée dans la page : séance fictive datée de n jours avant aujourd'hui.
const H = `window.__day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d; };`;

const tests = {
  'C1 · seuls les exercices cochés comptent comme séries faites': async b => {
    const p = await open(b); return p.evaluate(H + `
      const a = newSession(__day(10), [{ prog:'musc-pec-stat', sem:null }]); a.done = true; a.items.forEach(i => { i.done = true; i.sets = i.sets.map(() => ({ r:'12', c:'20', t:'' })); }); commitSession(a);
      const s = newSession(__day(3), [{ prog:'musc-pec-stat', sem:null }]); s.items[0].done = true; s.done = true; commitSession(s);
      const expected = s.items[0].sets.filter(hasVal).length;
      [nSeries(s) === expected, 'séries ' + nSeries(s) + ' (attendu ' + expected + ')'];`);
  },
  'C10 · exercice coché sans valeurs : même nombre de séries partout': async b => {
    const p = await open(b); return p.evaluate(H + `
      const s = newSession(__day(2), [{ prog:'musc-pec-stat', sem:null }]); s.done = true;
      const it = s.items.find(i => i.exId === 'x230'); it.done = true; it.sets = it.sets.map(() => ({ r:'', c:'', t:'' })); commitSession(s);
      renderHist(); const row = [...document.querySelectorAll('#p-hist .mus-row')].find(r => r.querySelector('.mus-n').textContent === musLabel('chest'));
      const chest = row ? row.querySelector('.mus-v b').textContent : 'absent';
      [nSeries(s) === 3 && chest === '3', 'séance ' + nSeries(s) + ' séries · muscles : ' + chest + ' (attendu 3 et 3)'];`);
  },
  'C11 · « 7 jours » couvre 7 jours, pas 8': async b => {
    const p = await open(b); return p.evaluate(H + `
      const s = newSession(__day(7), [{ prog:'musc-pec-stat', sem:null }]); s.done = true;
      s.items.forEach(i => { i.done = true; i.sets = i.sets.map(() => ({ r:'12', c:'20', t:'' })); }); commitSession(s);
      renderHist(); const v = [...document.querySelectorAll('#p-hist .mus-row .mus-v b')].map(b => b.textContent);
      [v.length > 0 && v.every(x => x === '0'), 'valeurs des 7 derniers jours : ' + (v.join(', ') || 'aucune ligne') + ' (attendu 0, la séance passe dans « 7 jours d’avant »)'];`);
  },
  'C1 · un exercice non coché ne sert pas de « dernière fois »': async b => {
    const p = await open(b); return p.evaluate(H + `
      const a = newSession(__day(10), [{ prog:'musc-pec-stat', sem:null }]); a.done = true; a.items[1].done = false; a.items[1].sets = [{ r:'99', c:'99', t:'' }]; commitSession(a);
      const prev = lastValuesFor(a.items[1].exId, iso(new Date()));
      [prev === null, 'reprise : ' + (prev ? JSON.stringify(prev.sets[0]) : 'aucune')];`);
  },
  'C2 · un enregistrement refusé est signalé': async b => {
    const p = await open(b); return p.evaluate(H + `(async () => {
      const orig = Storage.prototype.setItem; Storage.prototype.setItem = function(k){ if (k === 'pds_sessions') throw new DOMException('plein', 'QuotaExceededError'); return orig.apply(this, arguments); };
      const ok = await store.write('sessions/s_test', { id:'s_test', date:'2026-01-01', items:[] }); Storage.prototype.setItem = orig;
      const shown = !!document.getElementById('saveFail');
      return [ok === false && shown, 'résultat ' + ok + ', bandeau ' + shown]; })()`);
  },
  'C3 · après une longue pause, la semaine d’étape ne saute pas au bloc C': async b => {
    const p = await open(b); return p.evaluate(H + `
      const s = newSession(__day(77), [{ prog:'reeduc-e2', sem:null }]); s.done = true; commitSession(s);
      const st = stageInfo('reeduc-e2');
      [st.week === 2 && st.bloc.bloc === 'A' && st.pause, 'semaine ' + st.week + ', bloc ' + st.bloc.bloc + ', pause ' + st.pause];`);
  },
  'C4 · alternance A/B en rééducation, dernière variante en musculation': async b => {
    const p = await open(b); return p.evaluate(H + `
      const seq = []; [9, 6, 2].forEach(n => { const s = newSession(__day(n), [{ prog:'reeduc-e2', sem:null }]); seq.push(ALT_LETTERS[s.items.find(i => i.exId === 'x217').alt]); s.done = true; commitSession(s); });
      const m = newSession(__day(5), [{ prog:'musc-pec-stat', sem:null }]); const f = m.items.find(i => i.exId === 'x229'); f.alt = 1; f.done = true; m.done = true; commitSession(m);
      const next = newSession(new Date(), [{ prog:'musc-pec-stat', sem:null }]).items.find(i => i.exId === 'x229').alt;
      [seq.join('') === 'ABA' && next === 1, 'rééducation ' + seq.join(',') + ' · musculation ' + ALT_LETTERS[next]];`);
  },
  'C12 · variante retirée masquée, remplaçante comptée comme jour A, historique intact': async b => {
    const p = await open(b); return p.evaluate(H + `
      const old = newSession(__day(12), [{ prog:'reeduc-e2', sem:null }]); const o = old.items.find(i => i.exId === 'x217'); o.alt = 2; o.done = true; old.done = true; commitSession(old);
      const a = newSession(__day(9), [{ prog:'reeduc-e2', sem:null }]); const ai = a.items.find(i => i.exId === 'x217'); ai.alt = 3; ai.done = true; a.done = true; commitSession(a);
      const after3 = newSession(__day(6), [{ prog:'reeduc-e2', sem:null }]).items.find(i => i.exId === 'x217').alt;
      const bS = newSession(__day(6), [{ prog:'reeduc-e2', sem:null }]); bS.items.find(i => i.exId === 'x217').alt = 1; bS.items.find(i => i.exId === 'x217').done = true; bS.done = true; commitSession(bS);
      const afterB = newSession(__day(2), [{ prog:'reeduc-e2', sem:null }]).items.find(i => i.exId === 'x217').alt;
      viewDate = new Date(); session = newSession(new Date(), [{ prog:'reeduc-e2', sem:null }]); renderSess();
      const labels = [...document.querySelectorAll('#p-sess .altpick button')].map(x => x.textContent).filter(x => /test|Planche|Rotation/.test(x));
      const oldName = exView(EBY.x217, 2).nom;
      [after3 === 1 && afterB === 3 && !labels.some(l => /retirée/.test(l)) && labels.some(l => /Remplaçante/.test(l)) && oldName === 'Variante retirée test',
       'après la remplaçante : ' + ALT_LETTERS[after3] + ' (attendu B) · après B : ' + ALT_LETTERS[afterB] + ' (attendu D, dernière variante du jour A) · choix : ' + labels.join(' | ') + ' · ancienne séance : ' + oldName];`);
  },
  'C6 · en mode salle, le minuteur ne recouvre jamais l’échelle de douleur': async b => {
    const p = await open(b);
    await p.evaluate(`viewDate = new Date(); session = newSession(new Date(), [{ prog:'musc-pec-stat', sem:null }]); session.items.forEach(i => i.sets.forEach(s => { s.r = '10'; s.c = '20'; })); renderSess();`);
    await p.getByRole('button', { name:'Mode salle' }).click(); await p.waitForTimeout(200);
    await p.getByRole('button', { name:'Série faite' }).click();
    return p.evaluate(`(async () => { await new Promise(r => setTimeout(r, 300));
      const ov = document.querySelector('.gym'); let cov = []; const pill = document.querySelector('#timerPill');
      const box = pill && getComputedStyle(pill).display !== 'none' ? pill.getBoundingClientRect() : null;
      for (let y = 0; box && y <= ov.scrollHeight; y += 20){ ov.scrollTop = y; await new Promise(r => requestAnimationFrame(r)); const pb = pill.getBoundingClientRect();
        document.querySelectorAll('.gym .pain button').forEach(bt => { const r = bt.getBoundingClientRect(), x = r.left + r.width / 2, yy = r.top + r.height / 2; if (x > pb.left && x < pb.right && yy > pb.top && yy < pb.bottom) cov.push(bt.textContent); }); }
      const pillOn = !!box; const sh = document.querySelector('.gr-c b, #gymClock span'); const shown = sh && /\\d:\\d\\d/.test(sh.textContent);
      return [!cov.length && !pillOn && shown, 'recouverts : ' + ([...new Set(cov)].join(',') || 'aucun') + ' · pastille flottante ' + pillOn + ' · décompte à l’écran : ' + !!shown]; })()`);
  },
  'C7 · le minuteur survit à un rechargement': async b => {
    const p = await open(b);
    await p.evaluate(`startTimer(90, 'Repos test')`); await p.reload(); await p.waitForTimeout(800);
    return p.evaluate(`[T.running && T.label === 'Repos test' && timerLeft() > 80, 'en cours ' + T.running + ', reste ' + Math.round(timerLeft()) + ' s']`);
  },
  'C8 · un exercice retiré n’est plus proposé mais reste dans l’historique': async b => {
    const p = await open(b); return p.evaluate(`
      const bad = ['x071','x121'];   // exercices marqués « retirés » dans le programme fictif
      const found = PROGS.flatMap(pr => exosFor([{ prog:pr.id, sem:null }]).concat((pr.sems || []).flatMap(w => exosFor([{ prog:pr.id, sem:w }])))).filter(e => bad.includes(e.id)).map(e => e.id);
      const kept = bad.every(id => EBY[id]);
      [!found.length && kept, 'encore proposés : ' + ([...new Set(found)].join(',') || 'aucun') + ' · gardés pour l’historique : ' + kept];`);
  },
  'C9 · la page déclare le français': async b => {
    const p = await open(b); return p.evaluate(`[document.documentElement.lang === 'fr', 'lang="' + document.documentElement.lang + '"']`);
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
