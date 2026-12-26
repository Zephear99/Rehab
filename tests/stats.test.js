/* Tests du moteur de reporting (js/stats.js), sans navigateur : node tests/stats.test.js
   Historique fictif dont chaque résultat attendu est calculé à la main dans les commentaires. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const box = {}; vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'stats.js'), 'utf8') + '\nthis.Stats = Stats;', box);
const S = box.Stats;

/* Catalogue fictif. */
const EX = {
  ext: { id:'ext', prog:'reeduc', rep:'4 × 8', mus:{ p:['quads'], s:[] } },
  cop: { id:'cop', prog:'reeduc', rep:'3 × 10 /côté', mus:{ p:['adductors'], s:['abs'] } },
  mob: { id:'mob', prog:'mobi', rep:'10', mus:{ p:['hipflex'], s:[] } },
  dev: { id:'dev', prog:'muscu', rep:'4 × 15', mus:{ p:['chest'], s:['triceps'] }, variantes:[{ nom:'A' }, { nom:'Écarté', rep:'3 × 15', mus:{ p:['chest'], s:[] } }] },
  trac:{ id:'trac', prog:'muscu', rep:'4 × 10', mus:{ p:['lats'], s:['biceps'] }, inverse:true },
};
const CAT = { reeduc:'Rééducation', mobi:'Mobilité', muscu:'Musculation' };
const ctx = {
  ex: id => EX[id],
  view: (e, alt) => e && e.variantes && alt ? Object.assign({}, e, e.variantes[alt]) : e,
  alt: it => Number.isInteger(it.alt) ? it.alt : null,
  cat: e => e ? CAT[e.prog] : null,
  mus: e => e.mus,
  key: it => it.exId + (EX[it.exId] && EX[it.exId].variantes && Number.isInteger(it.alt) ? '#' + it.alt : ''),
  inv: e => !!(e && e.inverse),
};
const set = (r, c) => ({ r:String(r), c:c == null ? '' : String(c), t:'' });
const H = [
  // Lundi 14/12 (semaine 51) : ext 4 séries saisies ; cop coché sans valeurs → 3 prévues ; mob NON coché avec valeurs → 0.
  { date:'2026-12-14', done:true, douleur24:2, items:[
    { exId:'ext', done:true, sets:[set(8, 30), set(8, 30), set(8, 30), set(7, 30)] },
    { exId:'cop', done:true, sets:[set('', ''), set('', '')] },
    { exId:'mob', done:false, sets:[set(10)] } ] },                                   // séance : 4 + 3 + 0 = 7 séries
  // Mercredi 16/12 : dev variante B (écarté, 3 séries saisies) ; trac assistance, meilleure = la plus faible (27,5).
  { date:'2026-12-16', done:true, douleur24:5, items:[
    { exId:'dev', done:true, alt:1, sets:[set(15, 12), set(15, 12), set(14, 12)] },
    { exId:'trac', done:true, sets:[set(10, 30), set(10, 27.5), set(8, 27.5), set('', '')] } ] },   // 3 + 3 = 6
  // Lundi 21/12 (semaine 52) : ext 4 séries à 32,5 ; mob coché sans valeurs, rep « 10 » sans « × » → 1.
  { date:'2026-12-21', done:true, douleur24:3, items:[
    { exId:'ext', done:true, sets:[set(8, 32.5), set(8, 32.5), set(8, 32.5), set(8, 32.5)] },
    { exId:'mob', done:true, sets:[] } ] },                                              // 4 + 1 = 5
  // Mardi 22/12 : séance NON terminée → ne compte nulle part.
  { date:'2026-12-22', done:false, douleur24:9, items:[ { exId:'ext', done:true, sets:[set(8, 40)] } ] },
  // Exercice inconnu du catalogue → ignoré.
  { date:'2026-12-23', done:true, items:[ { exId:'zzz', done:true, sets:[set(5, 5)] } ] },
];
const TODAY = '2026-12-23';   // mercredi, semaine 52

const tests = {
  'séries d’une séance : coché avec valeurs, coché sans valeurs, non coché': () => [S.session(H[0], ctx).series, 7],
  'mode salle : séries validées une à une, exercice non terminé': () => [S.setsDone({ exId:'ext', done:false, sets:[{ r:'8', c:'30', ok:true }, { r:'8', c:'30', ok:true }, { r:'8', c:'30' }, { r:'8', c:'30' }] }, ctx), 2],
  'variante : séries comptées sur la variante faite': () => [S.session(H[1], ctx).series, 6],
  'prescription sans « × » : 1 série': () => [S.session(H[2], ctx).series, 5],
  'séance non terminée exclue des fenêtres': () => [S.lastDays(H, TODAY, 7).map(s => s.date).join(','), '2026-12-21,2026-12-23'],
  '« 7 derniers jours » = 7 jours, pas 8': () => [S.lastDays(H, '2026-12-21', 7).map(s => s.date).join(','), '2026-12-16,2026-12-21'],
  'séances et séries par semaine ISO': () => [JSON.stringify(S.weekly(H, TODAY, 2, ctx)), JSON.stringify([{ week:'2026-S51', sessions:2, series:13 }, { week:'2026-S52', sessions:2, series:5 }])],
  'muscles : principal 1, soutien ½, par catégorie': () => { const m = S.muscles(H, ctx);
    // quads 4+4=8 ; adductors 3 ; abs 1,5 ; chest 3 (variante B, sans triceps) ; lats 3 ; biceps 1,5 ; hipflex 1 (21/12 seulement)
    return [JSON.stringify([m.quads.total, m.adductors.total, m.abs.total, m.chest.total, m.triceps, m.lats.total, m.biceps.total, m.hipflex.total, m.hipflex.byCat]),
      JSON.stringify([8, 3, 1.5, 3, undefined, 3, 1.5, 1, { 'Mobilité':1 }])]; },
  'muscles : détail par exercice, variante comprise': () => { const m = S.muscles(H, ctx);
    return [JSON.stringify([m.quads.ex, m.chest.ex, m.abs.ex]), JSON.stringify([{ ext:8 }, { 'dev#1':3 }, { cop:1.5 }])]; },
  'progression de charge, assistance = plus faible': () => { const p = S.progression(H, 'c', ctx);
    return [JSON.stringify([p.ext, p.trac, p['dev#1']]), JSON.stringify([[{ date:'2026-12-14', v:30 }, { date:'2026-12-21', v:32.5 }], [{ date:'2026-12-16', v:27.5 }], [{ date:'2026-12-16', v:12 }]])]; },
  'douleur à 24 h : moyenne, max, nombre ≥ 4': () => { const p = S.pain24(H); return [JSON.stringify([p.n, p.avg, p.max, p.high]), JSON.stringify([3, 10 / 3, 5, 1])]; },
  'exercices faits par catégorie': () => [JSON.stringify(S.byCategory(H, ctx)), JSON.stringify({ 'Rééducation':3, 'Musculation':2, 'Mobilité':1 })],
  'six semaines de bilan = 42 jours, aujourd’hui compris': () => [S.addDays('2026-12-23', -(6 * 7 - 1)), '2026-11-12'],
};
let fail = 0;
for (const [name, fn] of Object.entries(tests)){
  let got, want; try { [got, want] = fn(); } catch(e){ got = 'erreur : ' + e.message; want = '?'; }
  const ok = got === want; if (!ok) fail++;
  console.log((ok ? '✓ ' : '✗ ') + name + (ok ? '' : '\n    obtenu  : ' + got + '\n    attendu : ' + want));
}
console.log('\n' + (Object.keys(tests).length - fail) + ' / ' + Object.keys(tests).length + ' réussis'); process.exit(fail ? 1 : 0);
