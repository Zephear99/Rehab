"use strict";
/* ================= bilan pour le kiné =================
   Une page à montrer en consultation, ou à enregistrer en PDF (Imprimer → Enregistrer en PDF) :
   où en est chaque étape, la douleur à 24 h, les charges des exercices de traitement,
   les variantes faites et les notes. Période : les N dernières semaines. */
const REPORT_WEEKS = 6;
function openReport(){
  flushSave();
  const until = iso(new Date()), since = (() => { const d = new Date(); d.setDate(d.getDate() - REPORT_WEEKS * 7); return iso(d); })();
  const inPeriod = sessions.filter(s => s && s.done && s.date >= since && s.date <= until && Array.isArray(s.items)).sort((a, b) => a.date < b.date ? -1 : 1);
  const rehab = inPeriod.filter(s => (s.slots || []).some(sl => (PBY[sl.prog] || {}).cat === 'Rééducation'));
  const root = el('div','report'); root.id = 'reportRoot';
  const bar = el('div','report-bar');
  const pr = el('button','btn','Imprimer / PDF'); pr.type = 'button'; pr.onclick = () => window.print();
  const cl = el('button','btn ghost','Fermer'); cl.type = 'button'; cl.onclick = () => { root.remove(); document.body.classList.remove('reporting'); };
  bar.append(pr, cl); root.append(bar);
  const page = el('div','report-page'); root.append(page);
  const h = (tag, txt) => { const n = el(tag, null, txt); page.append(n); return n; };
  const fmtD = d => parseISO(d).toLocaleDateString('fr-FR', { day:'2-digit', month:'2-digit' });
  h('h1', 'Bilan de rééducation');
  h('p', 'Du ' + fmtShort(since) + ' au ' + fmtShort(until) + ' · ' + inPeriod.length + ' séance(s) terminée(s), dont ' + rehab.length + ' de rééducation.').className = 'muted';

  // 1. Où en est chaque étape
  const stages = PROGS.filter(p => p.cat === 'Rééducation' && rehab.some(s => s.slots.some(sl => sl.prog === p.id)));
  h('h2', 'Étapes');
  if (!stages.length) h('p', 'Aucune séance de rééducation sur la période.');
  stages.forEach(p => { const st = stageInfo(p.id); const n = rehab.filter(s => s.slots.some(sl => sl.prog === p.id)).length;
    h('p', p.label + ' : semaine ' + st.week + (st.max ? ' / ' + st.max : '') + (st.bloc ? ' · bloc ' + st.bloc.bloc + ' (' + st.bloc.presc + ')' : '') + ' · débutée le ' + (st.first ? fmtShort(st.first) : '–') + ' · ' + n + ' séance(s) sur la période.'); });

  // 2. Douleur à 24 h
  h('h2', 'Douleur à 24 h (/10)');
  const p24 = rehab.filter(s => s.douleur24 != null);
  if (!p24.length) h('p', 'Non renseignée sur la période.');
  else {
    const vals = p24.map(s => s.douleur24), avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    h('p', 'Moyenne ' + fmtN(Math.round(avg * 10) / 10) + ' · max ' + Math.max(...vals) + ' · ' + vals.filter(v => v >= 4).length + ' fois ≥ 4/10 sur ' + vals.length + ' relevés.');
    h('p', p24.map(s => fmtD(s.date) + ' : ' + s.douleur24).join('   ·   ')).className = 'mono';
  }

  // 3. Exercices de traitement : meilleure série et douleur pendant, séance par séance
  h('h2', 'Exercices de traitement');
  const thera = EXOS.filter(e => e.groupe === 'Thérapeutique' && stages.some(p => p.id === e.prog));
  if (!thera.length) h('p', '–');
  thera.forEach(e => {
    const rows = rehab.map(s => ({ s, it:s.items.find(i => sameEx(i.exId, e.id)) })).filter(x => x.it && x.it.sets.some(hasVal));
    h('h3', e.nom + ' · ' + (PBY[e.prog] || {}).label);
    if (!rows.length){ h('p', 'Pas de valeurs saisies.').className = 'muted'; return; }
    const tb = el('table'); tb.innerHTML = '<thead><tr><th>Date</th><th>Séries</th><th>Douleur pendant</th></tr></thead>';
    const body = el('tbody');
    rows.forEach(({ s, it }) => { const tr = el('tr'); tr.append(el('td', null, fmtD(s.date)), el('td', null, it.sets.filter(hasVal).map(setTxt).join(' / ')), el('td', null, it.douleur == null ? '–' : it.douleur + '/10')); body.append(tr); });
    tb.append(body); page.append(tb);
  });

  // 4. Variantes faites (ce qui a été adapté par rapport au plan)
  const used = {};
  inPeriod.forEach(s => s.items.forEach(it => { const e = EBY[it.exId], va = variantsOf(e), a = altOf(it);
    if (!e || !va || a == null || !it.done) return; const k = HKEY(e.id); used[k] = used[k] || { e, va, n:{} }; used[k].n[a] = (used[k].n[a] || 0) + 1; }));
  h('h2', 'Variantes faites');
  const uk = Object.values(used);
  if (!uk.length) h('p', 'Aucune variante notée sur la période.');
  uk.forEach(({ va, n }) => h('p', va.map((v, i) => n[i] ? ALT_LETTERS[i] + ' · ' + v.nom + ' : ' + n[i] + ' fois' : null).filter(Boolean).join('   ·   ')));

  // 5. Notes
  const notes = inPeriod.filter(s => (s.note || '').trim());
  h('h2', 'Notes de séance');
  if (!notes.length) h('p', 'Aucune note.');
  notes.forEach(s => h('p', fmtD(s.date) + ' : ' + s.note.trim()));

  document.body.classList.add('reporting'); document.body.append(root); window.scrollTo(0, 0);
}
