"use strict";
/* ================= moteur de reporting =================
   Seul endroit où l'app calcule des statistiques : historique, muscles, bilan kiné et écran de séance l'utilisent tous,
   pour qu'un même chiffre soit identique partout. Fonctions pures : elles ne lisent ni le DOM ni le stockage, et
   reçoivent le catalogue par un contexte (`ctx`), ce qui permet de les tester sans navigateur (tests/stats.test.js).

   Règles de comptage, appliquées partout :
   - une série compte seulement si l'exercice est coché (« fait »), ou si la série elle-même a été validée en mode salle
     (`ok`) : un exercice arrêté après 2 séries sur 4 compte 2. Des valeurs pré-remplies sans validation comptent 0 ;
   - exercice coché avec des valeurs : une série par ligne renseignée ou validée ;
   - exercice coché sans aucune valeur : le nombre de séries prévu par la prescription (« 4 × 8 » → 4), 1 si elle n'en donne pas ;
   - muscles : principal = 1 par série, en soutien = ½ ;
   - « les N derniers jours » = aujourd'hui et les N − 1 jours précédents ;
   - semaine = semaine ISO de la date de la séance. */
const Stats = (() => {
  const pad = n => String(n).padStart(2, '0');
  const isoDate = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return isoDate(d); };
  function isoWeekOf(s){ const t = parse(s); t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7)); const w1 = new Date(t.getFullYear(), 0, 4);
    return t.getFullYear() + '-S' + pad(1 + Math.round(((t - w1) / 86400000 - 3 + ((w1.getDay() + 6) % 7)) / 7)); }
  const num = x => { const v = parseFloat(String(x == null ? '' : x).replace(',', '.')); return Number.isFinite(v) ? v : null; };
  const filled = s => !!(s && (num(s.r) || num(s.c) || num(s.t)));

  /* Contexte par défaut : le catalogue chargé par l'app. */
  const appCtx = () => ({
    ex: id => EBY[id],
    view: (e, alt) => exView(e, alt),
    alt: it => altOf(it),
    cat: e => (e && PBY[e.prog] || {}).cat || null,
    mus: e => musOf(e),
    key: it => HKEY(it.exId) + (variantsOf(EBY[it.exId]) && altOf(it) != null ? '#' + altOf(it) : ''),
    inv: e => !!(e && e.inverse),
  });

  /* Nombre de séries prévu par une prescription : « 4 × 8 », « 3 × 40 s /côté · 3 × 10 » → premier nombre avant « × ». */
  function plannedSets(e){ if (!e) return 1; if (num(e.serie)) return num(e.serie);
    const m = /(\d+)\s*[×x]/.exec(String(e.rep || '')); return m ? Number(m[1]) : 1; }

  /* Séries réellement faites d'un exercice de séance. */
  function setsDone(it, ctx = appCtx()){
    const sets = it && Array.isArray(it.sets) ? it.sets : [];
    if (!it || !it.done) return sets.filter(s => s && s.ok).length;
    const n = sets.filter(s => filled(s) || (s && s.ok)).length;
    if (n) return n;
    const e = ctx.ex(it.exId); return e ? plannedSets(ctx.view(e, ctx.alt(it))) : 0;
  }
  const known = (s, ctx) => (Array.isArray(s.items) ? s.items : []).filter(i => ctx.ex(i.exId));
  function session(s, ctx = appCtx()){
    const items = known(s, ctx), pains = items.map(i => i.douleur).filter(v => v != null);
    return { total:items.length, done:items.filter(i => i.done).length, series:items.reduce((a, i) => a + setsDone(i, ctx), 0),
      maxPain:pains.length ? Math.max(...pains) : null };
  }
  const finished = list => list.filter(s => s && s.done && Array.isArray(s.items));
  /* Séances terminées entre deux dates incluses (AAAA-MM-JJ). */
  const between = (list, from, to) => finished(list).filter(s => s.date >= from && s.date <= to);
  /* Les N derniers jours, aujourd'hui compris. */
  const lastDays = (list, today, n) => between(list, addDays(today, -(n - 1)), today);

  /* Séances et séries par semaine ISO, pour les `n` semaines qui finissent avec celle de `today` (la plus ancienne en premier). */
  function weekly(list, today, n, ctx = appCtx()){
    const out = [], d0 = parse(today); d0.setDate(d0.getDate() - ((d0.getDay() + 6) % 7));
    for (let i = n - 1; i >= 0; i--){ const d = new Date(d0); d.setDate(d.getDate() - i * 7); out.push({ week:isoWeekOf(isoDate(d)), sessions:0, series:0 }); }
    const by = Object.fromEntries(out.map(w => [w.week, w]));
    finished(list).forEach(s => { const w = by[isoWeekOf(s.date)]; if (w){ w.sessions++; w.series += session(s, ctx).series; } });
    return out;
  }

  /* Séries par muscle sur une liste de séances : total, réparti par catégorie de programme (byCat) et par exercice (ex, clé d'historique). */
  function muscles(list, ctx = appCtx()){
    const out = {};
    finished(list).forEach(s => known(s, ctx).forEach(it => { const n = setsDone(it, ctx); if (!n) return;
      const e0 = ctx.ex(it.exId), e = ctx.view(e0, ctx.alt(it)), m = ctx.mus(e) || { p:[], s:[] }, c = ctx.cat(e0) || 'Autre';
      const x = ctx.key(it), add = (k, v) => { const o = out[k] = out[k] || { total:0, byCat:{}, ex:{} }; o.total += v; o.byCat[c] = (o.byCat[c] || 0) + v; o.ex[x] = (o.ex[x] || 0) + v; };
      (m.p || []).forEach(k => add(k, n)); (m.s || []).forEach(k => add(k, n / 2)); }));
    return out;
  }

  /* Meilleure valeur d'une séance pour un exercice : charge (la plus faible si c'est une assistance), tenue ou reps. */
  function bestOf(sets, metric, inv){
    const v = (sets || []).map(x => num(x && x[metric])).filter(x => x != null && x > 0);
    if (!v.length) return null; return inv && metric === 'c' ? Math.min(...v) : Math.max(...v);
  }
  /* Progression : { clé d'historique → [{ date, v }] } pour une mesure ('c' charge, 't' tenue, 'r' reps), séances terminées, ordre chronologique. */
  function progression(list, metric, ctx = appCtx()){
    const out = {};
    finished(list).slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).forEach(s => known(s, ctx).forEach(it => {
      if (!it.done) return; const b = bestOf(it.sets, metric, ctx.inv(ctx.ex(it.exId))); if (b == null) return;
      (out[ctx.key(it)] = out[ctx.key(it)] || []).push({ date:s.date, v:b }); }));
    return out;
  }

  /* Douleur à 24 h : relevés, moyenne, maximum, nombre de relevés ≥ seuil. */
  function pain24(list, threshold = 4){
    const vals = finished(list).filter(s => s.douleur24 != null).sort((a, b) => a.date < b.date ? -1 : 1).map(s => ({ date:s.date, v:Number(s.douleur24) }));
    const v = vals.map(x => x.v);
    return { points:vals, n:v.length, avg:v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, max:v.length ? Math.max(...v) : null, high:v.filter(x => x >= threshold).length };
  }

  /* Exercices faits par catégorie de programme. */
  function byCategory(list, ctx = appCtx()){
    const out = {}; finished(list).forEach(s => known(s, ctx).forEach(it => { if (!it.done) return; const c = ctx.cat(ctx.ex(it.exId)); if (c) out[c] = (out[c] || 0) + 1; }));
    return out;
  }

  return { plannedSets, setsDone, session, between, lastDays, weekly, muscles, bestOf, progression, pain24, byCategory, isoWeekOf, addDays, isoDate, filled };
})();
