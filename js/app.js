"use strict";
/* ================= données ================= */
const CAT = CATALOG;
const PROGS = CAT.programs, EXOS = CAT.exercises, REGLES = CAT.regles || [];
const PBY = Object.fromEntries(PROGS.map(p => [p.id, p]));
const EBY = Object.fromEntries(EXOS.map(e => [e.id, e]));
/* Historique partagé : un même exercice présent dans plusieurs séances porte `hist` = id de l'exercice de référence.
   Les dernières valeurs, les records et la progression se lisent alors toutes séances confondues. */
const HKEY = id => (EBY[id] && EBY[id].hist) || id;
const sameEx = (a, b) => HKEY(a) === HKEY(b);
const sharedHist = id => EXOS.some(e => e.id !== id && HKEY(e.id) === HKEY(id));
/* Exercices à variantes : on note laquelle a été faite (it.alt = 0 pour A, 1 pour B, 2 pour C…),
   et l'historique est suivi séparément pour chacune. Les séances d'avant ce choix (alt absent) ne comptent pour aucune.
   Deux sources, cumulables : le nom (« A   /   (B) B   /   (C) C », prescriptions séparées par « · » dans `rep`)
   et `variante` / `variantes` dans le catalogue, avec leurs propres consignes et muscles.
   Une variante du catalogue peut porter `retire: true` : elle n'est plus proposée, mais garde sa place (sa lettre)
   pour que l'historique reste juste ; et `pour: n` : elle remplace la variante n (le leg press fait office de A). */
const ALT_LETTERS = 'ABCDEF';
function variantsOf(e){
  if (!e) return null;
  let list = null;
  const parts = String(e.nom || '').split(/\s+\/\s+\([B-F]\)\s+/);
  if (parts.length > 1){
    const pr = String(e.rep || '').split(/\s+·\s+/);
    list = parts.map((nom, i) => ({ nom:nom.trim(), presc:(pr[i] || pr[0] || '').trim() || prescOf(e) }));
  }
  const extra = e.variantes || (e.variante ? [e.variante] : []);
  if (extra.length){
    list = list || [{ nom:e.nom, presc:prescOf(e) }];
    extra.forEach(v => list.push({ nom:v.nom, presc:v.rep || prescOf(e), desc:v.desc, mus:v.mus, cible:v.cible, retire:!!v.retire, pour:Number.isInteger(v.pour) ? v.pour : null }));
  }
  return list;
}
/* Variante d'une ligne de séance. `variante.avant` : variante des séances d'avant le choix
   (connue quand l'exercice n'avait qu'une forme, comme le développé haltères). */
const altOf = it => Number.isInteger(it.alt) ? it.alt : (EBY[it.exId] && EBY[it.exId].variante || {}).avant;
const sameItem = (it, exId, alt) => sameEx(it.exId, exId) && (alt == null || altOf(it) === alt);
/* Ce qu'on affiche pour la variante choisie : son nom, et ses consignes et muscles si le catalogue les décrit. */
const exView = (e, alt) => { const v = alt ? (variantsOf(e) || [])[alt] : null;
  return v ? Object.assign({}, e, { nom:v.nom, rep:v.presc, desc:v.desc || e.desc, mus:v.mus || e.mus, cible:v.cible || e.cible }) : e; };
const CAT_ORDER = ['Rééducation','Mobilité','Proprioception','Musculation'];
const CAT_CLS = { 'Mobilité':'c-mob', 'Rééducation':'c-reh', 'Musculation':'c-mus', 'Proprioception':'c-pro' };
const CAT_VAR = { 'Mobilité':'--cat-mob', 'Rééducation':'--cat-reh', 'Musculation':'--cat-mus', 'Proprioception':'--cat-pro' };
const catRank = c => { const i = CAT_ORDER.indexOf(c); return i < 0 ? 98 : i; };
function progRank(id){ const p = PBY[id]; return p ? [catRank(p.cat), PROGS.indexOf(p)] : [99, 99]; }
function bySeq(ga, gb){ const a = progRank(ga), b = progRank(gb); return a[0] - b[0] || a[1] - b[1]; }
const sortSlots = sl => sl.slice().sort((x, y) => bySeq(x.prog, y.prog));
const allCats = () => { const pr = [...new Set(PROGS.map(p => p.cat))]; return CAT_ORDER.filter(c => pr.includes(c)).concat(pr.filter(c => !CAT_ORDER.includes(c))); };
const exCount = pid => EXOS.filter(e => e.prog === pid).length;
const DAYS = [['mon','Lundi'],['tue','Mardi'],['wed','Mercredi'],['thu','Jeudi'],['fri','Vendredi'],['sat','Samedi'],['sun','Dimanche']];

/* ================= utilitaires ================= */
const $ = s => document.querySelector(s);
const el = (t, c, txt) => { const n = document.createElement(t); if (c) n.className = c; if (txt != null) n.textContent = txt; return n; };
const svgI = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  sess:'<path d="M3 12h3M18 12h3M6 8v8M18 8v8M9 10v4M15 10v4M9 12h6"/>',
  plan:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  lib:'<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10v16H5.5A1.5 1.5 0 0 1 4 18.5zM14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14z"/>',
  hist:'<path d="M4 20V11M10 20V5M16 20v-6M22 20H2"/>',
  rules:'<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chev:'<path d="M6 9l6 6 6-6"/>',
  warn:'<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.1"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.1"/>',
  play:'<path d="M7 5l12 7-12 7z"/>',
  timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2h4"/>',
  ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  left:'<path d="M15 6l-6 6 6 6"/>', right:'<path d="M9 6l6 6-6 6"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  star:'<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>',
};
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const parseISO = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const dayKey = d => DAYS[(d.getDay()+6)%7][0];
const fmtLong = d => d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
const fmtShort = s => parseISO(s).toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',year:'2-digit'});
const weekLbl = d => 'Semaine ' + Number(isoWeek(d).slice(-2));
const cap1 = s => s.replace(/^./, c => c.toUpperCase());
function isoWeek(d){ const t = new Date(d.getFullYear(),d.getMonth(),d.getDate());
  t.setDate(t.getDate()+3-((t.getDay()+6)%7)); const w1 = new Date(t.getFullYear(),0,4);
  return t.getFullYear()+'-S'+String(1+Math.round(((t-w1)/86400000-3+((w1.getDay()+6)%7))/7)).padStart(2,'0'); }
function weekStart(d){ const t = new Date(d.getFullYear(),d.getMonth(),d.getDate()); t.setDate(t.getDate()-((t.getDay()+6)%7)); return t; }
const thaw = o => (o == null ? null : JSON.parse(JSON.stringify(o)));
const lsGet = k => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch(e){ return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e){ return false; } };
const hasVal = s => !!(s && (s.r || s.c || s.t));
/* Séries réellement faites : celles d'un exercice coché. Les valeurs d'un exercice non coché ne sont qu'une proposition
   (reprise de la dernière fois) : elles ne comptent ni dans le volume, ni dans l'historique, ni comme « dernière fois ». */
const doneSets = it => it && it.done && Array.isArray(it.sets) ? it.sets.filter(hasVal) : [];
function toast(msg){ const t = el('div','toast',msg); document.body.append(t); setTimeout(() => t.remove(), 2600); }

/* ================= thèmes ================= */
const THEMES = [
  { id:'auto',       nom:'Automatique', m:'Porcelaine le jour, Graphite la nuit, selon l’appareil', sw:['#F4F5F3','#18191B'] },
  { id:'porcelaine', nom:'Porcelaine',  m:'Clair, gris froid, accent ardoise', sw:['#FFFFFF','#2E4A62'] },
  { id:'sable',      nom:'Sable',       m:'Clair, gris chaud, accent olive', sw:['#FBFAF7','#55603F'] },
  { id:'encre',      nom:'Encre',       m:'Noir et blanc, contraste maximal', sw:['#FFFFFF','#0A0A0A'] },
  { id:'graphite',   nom:'Graphite',    m:'Sombre neutre, accent bleu acier', sw:['#18191B','#AFC0D2'] },
  { id:'nuit',       nom:'Nuit',        m:'Bleu nuit, accent or pâle', sw:['#121925','#D2BC88'] },
  { id:'foret',      nom:'Forêt',       m:'Vert très sombre, accent sauge', sw:['#141B17','#A8C2AE'] },
];
/* `data-theme` appartient au lecteur claude.ai : le choix de l'utilisateur passe par `data-skin`. */
function currentTheme(){ let t = null; try { t = localStorage.getItem('pds_theme') || localStorage.getItem('cr_theme'); } catch(e){}
  t = ({ light:'porcelaine', dark:'graphite', clair:'porcelaine', sombre:'graphite', bleu:'nuit', rouge:'sable', retro:'graphite' })[t] || t; return THEMES.some(x => x.id === t) ? t : 'auto'; }
function applyTheme(id){
  if (id === 'auto') document.documentElement.removeAttribute('data-skin');
  else document.documentElement.setAttribute('data-skin', id);
  try { localStorage.setItem('pds_theme', id); } catch(e){}
}
applyTheme(currentTheme());

/* ================= stockage ================= */
/* Dans claude.ai : base partagée (téléphone et ordinateur voient les mêmes données).
   Ouvert hors de claude.ai : stockage local du navigateur. */
const store = {
  db:null, mode:'pending', pending:0,
  async init(){
    let db = null;
    try { if (window.claude && typeof window.claude.use === 'function') db = await window.claude.use('db'); } catch(e){ db = null; }
    this.db = db; this.mode = db ? 'cloud' : 'local'; syncUI();
  },
  async getPlanning(){
    if (this.db){ try { const s = await this.db.doc('config/planning').get(); return s.exists ? (thaw(s.data()) || {}).days || null : null; } catch(e){ return null; } }
    const v = lsGet('pds_planning'); return v && v.days || null;
  },
  async listSessions(){
    if (this.db){
      try { const snap = await this.db.collection('sessions').orderBy('date','desc').limit(1000).get();
        return snap.docs.map(d => thaw(d.data())).filter(s => s && s.id && s.date); }
      catch(e){ this.mode = 'err'; syncUI(); return null; }
    }
    return Object.values(lsGet('pds_sessions') || {});
  },
  q: Promise.resolve(),
  write(path, body){
    // Date de la semaine type : sert à savoir quelle version garder lors de la synchronisation.
    if (path === 'config/planning') lsSet('pds_planning_ts', body.ts != null ? body.ts : Date.now());
    if (!this.db){
      let ok;
      if (path === 'config/planning') ok = lsSet('pds_planning', body);
      else { const all = lsGet('pds_sessions') || {}; all[body.id] = body; ok = lsSet('pds_sessions', all); }
      saveFailBanner(!ok, body);
      return Promise.resolve(ok);
    }
    const copy = thaw(body);
    this.pending++; syncUI();
    this.q = this.q.then(() => this.db.doc(path).set(copy)).then(() => { this.pending--; if (this.mode === 'err') this.mode = 'cloud'; syncUI(); return true; },
      e => { this.pending--; this.mode = 'err'; syncUI(e); return false; });
    return this.q;
  },
};
/* Échec d'écriture (stockage plein, navigation privée…) : on le dit clairement, et on garde une copie de secours de la
   séance pour la durée de l'onglet, le temps de libérer de la place ou d'exporter. */
function saveFailBanner(failed, body){
  let b = document.getElementById('saveFail');
  if (!failed){ if (b){ b.remove(); store.mode = 'local'; syncUI(); } return; }
  try { sessionStorage.setItem('pds_rescue_' + ((body && body.id) || 'planning'), JSON.stringify(body)); } catch(e){}
  store.mode = 'err'; syncUI({ code:'quota' });
  if (b) return;
  b = el('div','banner crit'); b.id = 'saveFail'; b.setAttribute('role','alert');
  b.style.cssText = 'position:fixed;left:12px;right:12px;top:calc(8px + env(safe-area-inset-top,0px));z-index:130;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.18)';
  b.innerHTML = svgI(ICON.warn); b.append(el('span', null, 'Enregistrement impossible : le stockage du navigateur est plein ou bloqué. Ta séance est gardée tant que l’app reste ouverte : exporte une copie.'));
  const x = el('button','btn sm','Exporter'); x.type = 'button'; x.style.marginLeft = 'auto'; x.onclick = () => exportData(); b.append(x);
  document.body.append(b);
}
function syncUI(e){
  const s = store.pending ? 'busy' : store.mode;
  const txt = { pending:'Connexion…', cloud:'Synchronisé', busy:'Enregistrement…', local:(typeof ghCfg === 'function' && ghCfg()) ? 'Synchro GitHub' : 'Sur cet appareil', err:(e && e.code === 'invalid_argument') ? 'Lecture seule' : 'Non enregistré' }[s];
  document.querySelectorAll('.sync').forEach(n => { n.dataset.s = s; n.querySelector('.syncTxt').textContent = txt; });
  document.querySelectorAll('[data-save-state]').forEach(n => { n.textContent = s === 'busy' ? 'Enregistrement…' : s === 'err' ? txt : 'Enregistré'; });
}

/* ================= état ================= */
const DEFAULT_PLANNING = {
  mon:{progs:[{prog:'reeduc-e1',sem:null},{prog:'mob-hanches',sem:1}]},
  tue:{progs:[{prog:'reeduc-e1',sem:null},{prog:'mob-chevilles',sem:1}]},
  wed:{progs:[{prog:'reeduc-e1',sem:null},{prog:'mob-colonne',sem:1}]},
  thu:{progs:[{prog:'reeduc-e1',sem:null},{prog:'mob-genoux',sem:1}]},
  fri:{progs:[{prog:'reeduc-e1',sem:null},{prog:'mob-epaules',sem:1}]},
  sat:{progs:[{prog:'mob-poignets',sem:1}]},
  sun:{progs:[]}
};
let planning = thaw(DEFAULT_PLANNING);
let sessions = [];
let session = null;
let viewDate = new Date();
let tab = 'sess';
let loaded = false;
let COLLAPSED = new Set(lsGet('pds_collapsed') || []);
const saveCollapsed = () => lsSet('pds_collapsed', [...COLLAPSED]);

/* ================= construction des séances ================= */
function prescOf(e){ if (e.rep == null && e.serie == null) return '–'; if (e.serie == null) return String(e.rep); return `${e.serie} × ${e.rep}`; }
function nSets(e){
  const s = Number(e.serie); if (Number.isFinite(s) && s > 0 && s <= 10) return s;
  const m = /^\s*(\d+)\s*[×x]/.exec(String(e.rep == null ? '' : e.rep));
  if (m){ const n = Number(m[1]); if (n > 0 && n <= 10) return n; }
  return 3;
}
/* Temps de repos conseillé, lu dans la consigne de l'exercice puis dans celle du programme. */
/* Repos lancé par le bouton de l'exercice. En musculation, `restMus` vaut 'plan' (le repos prévu par l'exercice)
   ou une durée fixe choisie dans le minuteur. */
/* Suivi d'une étape de rééducation. La semaine se compte depuis la première séance terminée de l'étape :
   rien à régler, et c'est le même calcul sur tous les appareils. Les blocs (« S4-S8 ») et la durée
   (« Durée 10 à 14 semaines ») sont lus dans le catalogue. */
const PAUSE_DAYS = 8;   // à partir de 8 jours sans séance de l'étape, on parle de reprise après une pause
function stageInfo(pid, dateStr){
  const p = PBY[pid]; if (!p || p.cat !== 'Rééducation') return null;
  const ref = dateStr || iso(new Date());
  // Semaines ENTRAÎNÉES (au moins une séance terminée de l'étape), pas semaines du calendrier : une pause ne fait pas
  // avancer les blocs. Après une pause, on reprend dans le même bloc (consigne : intensité plus faible).
  const dates = sessions.filter(s => s && s.done && s.date <= ref && Array.isArray(s.slots) && s.slots.some(sl => sl.prog === pid)).map(s => s.date).sort();
  const first = dates[0] || null, before = dates.filter(d => d < ref), last = before[before.length - 1] || null;
  const weeks = new Set(dates.map(d => isoWeek(parseISO(d)))); weeks.add(isoWeek(parseISO(ref)));
  const week = first ? weeks.size : 1;
  const gap = last ? Math.round((parseISO(ref) - parseISO(last)) / 86400000) : 0, pause = gap >= PAUSE_DAYS;
  const blocs = (p.blocs || []).map(b => { const m = /S(\d+)\s*[-–]\s*S?(\d+)/.exec(b.sems || ''); return m ? Object.assign({ from:+m[1], to:+m[2] }, b) : null; }).filter(Boolean);
  const bloc = blocs.find(b => week >= b.from && week <= b.to) || (blocs.length && week > blocs[blocs.length - 1].to ? blocs[blocs.length - 1] : null);
  const dur = /Durée\s*(\d+)\s*à\s*(\d+)\s*semaines/i.exec((p.meta || []).join(' '));
  return { first, week, bloc, min:dur ? +dur[1] : null, max:dur ? +dur[2] : null, pause, gap };
}
/* Prescription du bloc en cours pour les exercices marqués « voir bloc A/B/C ». */
const blocPresc = (e, dateStr) => { if (!/voir bloc/i.test(String(e.rep || ''))) return null; const st = stageInfo(e.prog, dateStr); return st && st.bloc ? st.bloc.presc : null; };
function stageLine(pid, dateStr){
  const st = stageInfo(pid, dateStr); if (!st) return null;
  const box = el('div','banner info'); box.style.cssText = 'margin:0 0 12px;align-items:flex-start'; box.innerHTML = svgI(ICON.info);
  const t = el('div'); t.style.minWidth = '0';
  let head = 'Semaine ' + st.week + (st.max ? ' / ' + st.max : '') + (st.first ? '' : ' (début de l’étape)');
  if (st.bloc) head += ' · bloc ' + st.bloc.bloc + ' (' + st.bloc.sems + ') · ' + st.bloc.presc;
  t.append(el('b', null, head));
  // Changement de bloc depuis la dernière séance de l'étape : la charge change, on le signale.
  const prev = sessions.filter(s => s && s.done && s.date < (dateStr || iso(new Date())) && Array.isArray(s.slots) && s.slots.some(sl => sl.prog === pid)).map(s => s.date).sort().pop();
  const prevBloc = prev ? (stageInfo(pid, prev) || {}).bloc : null;
  const notes = [];
  if (st.pause) notes.push('Reprise après ' + st.gap + ' jours de pause : même bloc, mais allège l’intensité aujourd’hui (les valeurs proposées sont celles d’avant la pause).');
  if (st.bloc && st.bloc.obj) notes.push(st.bloc.obj + '.');
  if (prevBloc && st.bloc && prevBloc.bloc !== st.bloc.bloc) notes.push('Nouveau bloc depuis ta dernière séance : adapte la charge.');
  if (st.max && st.week > st.max) notes.push('Durée prévue dépassée (' + st.max + ' semaines) : fais le point avec ton kiné.');
  else if (st.min && st.week >= st.min) notes.push('Durée minimale atteinte (' + st.min + ' semaines) : parle à ton kiné du passage à l’étape suivante.');
  if (notes.length){ const n = el('div', null, notes.join(' ')); n.style.cssText = 'font-size:13px;margin-top:4px'; t.append(n); }
  box.append(t); return box;
}
function restOf(e){
  const mus = (PBY[e.prog] || {}).cat === 'Musculation';
  if (mus && settings.restMus !== 'plan') return Number(settings.restMus) || 90;
  const pick = (txt, re) => { const m = re.exec(txt || ''); if (!m) return null; const v = Number(m[1]); return /min/.test(m[2]) ? v * 60 : v; };
  let r = pick(e.desc, /Repos\s*:\s*(\d+)(?:\s*[-–]\s*\d+)?\s*(s|min|')/i);
  if (r == null){ const p = PBY[e.prog]; (p && p.meta || []).some(t => (r = pick(t, /Repos\s*(\d+)(?:\s*[-–]\s*\d+)?\s*(s|min)/i)) != null); }
  if (r == null){ const p = PBY[e.prog]; r = mus ? 90 : p && p.cat === 'Mobilité' ? 30 : 60; }
  return r;
}
function lastValuesFor(exId, dateStr, alt){
  const past = sessions.filter(s => s && s.done && s.date < dateStr && Array.isArray(s.items)).sort((a, b) => a.date < b.date ? 1 : -1);
  for (const s of past){ const it = s.items.find(i => sameItem(i, exId, alt) && doneSets(i).length); if (it) return { date:s.date, sets:it.sets }; }
  return null;
}
function exosFor(slots){
  const out = [];
  sortSlots(slots).forEach(sl => {
    const p = PBY[sl.prog]; if (!p) return;
    let list = EXOS.filter(e => e.prog === sl.prog);
    if (p.cat === 'Mobilité' && sl.sem != null && sl.sem !== '') list = list.filter(e => String(e.sem) === String(sl.sem));
    out.push(...list);
  });
  return out;
}
/* Variante proposée par défaut : celle de la dernière séance où l'exercice a été fait, sinon A. */
function defaultAlt(e, dateStr){
  const past = sessions.filter(s => s && s.date < dateStr && Array.isArray(s.items)).sort((a, b) => a.date < b.date ? 1 : -1);
  // Rééducation : le plan alterne la variante A et la variante B d'une séance à l'autre (items « alternance A/B »).
  const alternate = (PBY[e.prog] || {}).cat === 'Rééducation' && /altern/i.test(e.groupe || '');
  const va = variantsOf(e) || [], ok = a => va[a] && !va[a].retire, base = a => va[a] && va[a].pour != null ? va[a].pour : a;
  const done = past.map(s => s.items.find(i => sameEx(i.exId, e.id) && altOf(i) != null)).filter(Boolean).map(altOf);
  if (!done.length) return 0;
  if (!alternate) return ok(done[0]) ? done[0] : 0;
  // Jour A ou B selon la dernière fois ; parmi les variantes de ce jour (A et ce qui la remplace), la dernière faite.
  const day = base(done[0]) === 0 ? 1 : 0, mine = done.find(a => ok(a) && base(a) === day);
  return mine != null ? mine : day;
}
function setsFrom(prev, n){
  return Array.from({ length: prev ? Math.max(1, prev.sets.length) : n }, (_, i) => {
    const p = prev && prev.sets[i]; return p ? { r:p.r || '', c:p.c || '', t:p.t || '' } : { r:'', c:'', t:'' }; });
}
function blankItem(e, dateStr){
  const v = variantsOf(e), alt = v ? defaultAlt(e, dateStr) : undefined;
  const prev = lastValuesFor(e.id, dateStr, alt);
  const bp = !v && blocPresc(e, dateStr);
  let sets = setsFrom(prev, v ? nSets({ rep:v[alt].presc }) : bp ? nSets({ rep:bp }) : nSets(e));
  // Exercice qui suit les blocs : le nombre de séries est celui du bloc en cours, valeurs reprises série par série.
  if (bp){ const n = nSets({ rep:bp }); sets = Array.from({ length:n }, (_, i) => Object.assign({}, sets[Math.min(i, sets.length - 1)] || { r:'', c:'', t:'' }));
    // Nouveau bloc depuis la dernière fois : on garde la charge, et les répétitions deviennent celles du bloc.
    const reps = (/×\s*(\d+)/.exec(bp) || [])[1], was = prev && (stageInfo(e.prog, prev.date) || {}).bloc;
    if (reps && prev && (!was || was.presc !== bp)) sets.forEach(x => { x.r = reps; }); }
  const it = { exId:e.id, sets, douleur:null, done:false, from: prev ? prev.date : null };
  if (v) it.alt = alt;
  return it;
}
function newSession(date, slots){
  const d = iso(date);
  return { id:'s_'+d, date:d, week:isoWeek(date), slots:slots.map(s => ({...s})), items:exosFor(slots).map(e => blankItem(e, d)),
           douleur24:null, rpe:null, note:'', done:false, ts:Date.now() };
}
function syncItems(){
  const want = exosFor(session.slots), keep = new Map(session.items.map(i => [i.exId, i]));
  session.items = want.map(e => keep.get(e.id) || blankItem(e, session.date));
}
const isStored = s => sessions.some(x => x.id === s.id);
let saveTimer = null;
function saveSessionSoon(){
  document.querySelectorAll('[data-save-state]').forEach(n => n.textContent = 'Modifié…');
  clearTimeout(saveTimer);
  const s = session;
  saveTimer = setTimeout(() => commitSession(s), 650);
}
function commitSession(s){
  if (!s) return; s.ts = Date.now();
  const i = sessions.findIndex(x => x.id === s.id); if (i >= 0) sessions[i] = s; else sessions.push(s);
  store.write('sessions/' + s.id, s);
}
function flushSave(){ if (saveTimer){ clearTimeout(saveTimer); saveTimer = null; commitSession(session); } }
function loadSession(){
  flushSave();
  const id = 's_' + iso(viewDate);
  const stored = sessions.find(s => s.id === id);
  if (stored) session = stored;
  else session = newSession(viewDate, ((planning[dayKey(viewDate)] || {}).progs || []).map(s => ({...s})));
  if (tab === 'sess') renderSess();
}

/* ================= navigation ================= */
const TABS = [['sess','Séance'],['plan','Planning'],['lib','Bibliothèque'],['hist','Historique'],['rules','Règles']];
function buildNav(){
  const side = $('#sideNav'), bot = $('#tabNav');
  TABS.forEach(([k, l], i) => {
    const a = el('button','navb'); a.type = 'button'; a.dataset.tab = k; a.setAttribute('aria-selected','false');
    a.innerHTML = svgI(ICON[k]); a.append(el('span', null, l), el('span','k', String(i+1))); a.onclick = () => go(k); side.append(a);
    const b = el('button'); b.type = 'button'; b.dataset.tab = k; b.setAttribute('aria-selected','false');
    b.innerHTML = svgI(ICON[k]); b.append(el('span', null, l)); b.onclick = () => go(k); bot.append(b);
  });
}
const RENDER = { sess:() => renderSess(), plan:() => renderPlan(), lib:() => renderLib(), hist:() => renderHist(), rules:() => renderRules() };
function go(t, keepScroll){
  if (!RENDER[t]) t = 'sess';
  if (tab === 'sess' && t !== 'sess') flushSave();
  tab = t;
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  TABS.forEach(([k]) => { $('#p-'+k).hidden = k !== t; });
  RENDER[t]();
  lsSet('pds_tab', t);
  if (!keepScroll) window.scrollTo({ top:0, behavior:'instant' });
}
document.addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  const i = Number(e.key); if (i >= 1 && i <= TABS.length && !document.querySelector('.sheet')) go(TABS[i-1][0]);
  if (e.key === 'Escape'){ const s = document.querySelectorAll('.sheet'); if (s.length) s[s.length-1].remove(); }
});

/* ================= composants ================= */
function catChip(p, extra){
  const c = el('span','chip ' + (CAT_CLS[p.cat] || 'c-pro')); c.append(el('span','dot'), document.createTextNode(p.label + (extra || ''))); return c;
}
const slotLabel = sl => (sl.sem != null && sl.sem !== '' ? ' · S' + sl.sem : '');
function painColor(v){ return v == null ? '' : v <= 3 ? 'var(--ok)' : v <= 5 ? 'var(--warn)' : 'var(--crit)'; }
function paintPain(row, val, neutral){
  [...row.children].forEach((b, i) => { const on = val === i; b.setAttribute('aria-pressed', String(on)); b.style.background = on ? (neutral ? 'var(--accent)' : painColor(i)) : ''; });
}
function painScale(get, set, opts){
  opts = opts || {};
  const row = el('div','pain' + (opts.big ? ' big' : ''));
  for (let i = 0; i <= 10; i++){
    const b = el('button', null, String(i)); b.type = 'button';
    b.setAttribute('aria-label', (opts.label || 'Douleur') + ' ' + i + ' sur 10');
    b.onclick = () => { set(get() === i ? null : i); paintPain(row, get(), opts.neutral); if (opts.after) opts.after(); };
    row.append(b);
  }
  paintPain(row, get(), opts.neutral);
  return row;
}
function ringSVG(frac, size, stroke, color){
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--surface-3)" stroke-width="${stroke}"/>`
    + `<circle class="arc" cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color || 'var(--accent)'}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.max(0, Math.min(1, frac)))}" style="transition:stroke-dashoffset .3s ease"/></svg>`;
}
function sheet(eyebrow, title){
  const ov = el('div','sheet'); const box = el('div','sheet-in'); box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true');
  if (eyebrow) box.append(el('div','eyebrow', eyebrow));
  if (title) box.append(el('h2', null, title));
  ov.append(box); ov.onclick = e => { if (e.target === ov) ov.remove(); };
  document.body.append(ov); return { ov, box, close:() => ov.remove() };
}

/* Sélecteur de programmes, partagé par la semaine type et l'ajustement d'une journée. */
function programPicker({ eyebrow, title, note, current, okLabel, onOk }){
  const cur = new Map((current || []).map(s => [s.prog, s]));
  const { box, close } = sheet(eyebrow, title);
  if (note){ const n = el('p', null, note); n.style.cssText = 'margin:-6px 0 14px;font-size:13px;color:var(--ink-3)'; box.append(n); }
  const inputs = [];
  allCats().forEach(cat => {
    const h = el('div','eyebrow', cat); h.style.margin = '6px 0 8px'; box.append(h);
    PROGS.filter(p => p.cat === cat).forEach(p => {
      const lab = el('label','opt');
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = cur.has(p.id); cb.id = 'pk_' + p.id;
      const b2 = el('div'); b2.style.minWidth = '0';
      b2.append(el('div','t', p.label));
      b2.append(el('div','m', exCount(p.id) + ' exercices' + (p.blocs && p.blocs.length ? ' · blocs A/B/C' : '')));
      let sel = null;
      if (p.sems && p.sems.length > 1){
        sel = el('select'); sel.id = 'pks_' + p.id; sel.setAttribute('aria-label','Semaine pour ' + p.label);
        const o0 = el('option', null, 'Toutes les semaines'); o0.value = ''; sel.append(o0);
        p.sems.forEach(s => { const o = el('option', null, 'Semaine ' + s); o.value = s; sel.append(o); });
        const ex = cur.get(p.id); if (ex && ex.sem != null) sel.value = String(ex.sem);
        sel.onclick = e => e.preventDefault();
        sel.onchange = () => { cb.checked = true; };
        b2.append(sel);
      }
      lab.append(cb, b2); box.append(lab); inputs.push({ p, cb, sel });
    });
  });
  const foot = el('div','sheet-foot');
  const cancel = el('button','btn ghost','Annuler'); cancel.type = 'button'; cancel.onclick = close;
  const ok = el('button','btn', okLabel || 'Enregistrer'); ok.type = 'button';
  ok.onclick = () => {
    const out = inputs.filter(x => x.cb.checked).map(x => ({ prog:x.p.id, sem: x.sel && x.sel.value !== '' ? Number(x.sel.value) : null }));
    close(); onOk(sortSlots(out));
  };
  foot.append(cancel, ok); box.append(foot);
}

/* ================= SÉANCE ================= */
const sessionStats = s => Stats.session(s);   // calcul unique : js/stats.js
/* Rappel de la douleur à 24 h : c'est l'indicateur qui règle la charge en rééducation, mais il se note dans la séance
   de la veille. On le demande sur l'écran du jour, pour la dernière séance de rééducation terminée hier ou avant-hier. */
function pain24Card(r){
  const today = parseISO(iso(new Date())), daysAgo = s => Math.round((today - parseISO(s.date)) / 86400000);
  const s = sessions.filter(x => x && x.done && x.douleur24 == null && Array.isArray(x.slots) && x.slots.some(sl => (PBY[sl.prog] || {}).cat === 'Rééducation')
    && daysAgo(x) >= 1 && daysAgo(x) <= 2).sort((a, b) => a.date < b.date ? 1 : -1)[0];
  if (!s) return;
  const progs = sortSlots(s.slots).map(sl => PBY[sl.prog]).filter(p => p && p.cat === 'Rééducation').map(p => p.label).join(', ');
  const c = el('div','card'); c.style.cssText = 'margin-bottom:14px;padding:14px 16px';
  c.append(el('div','eyebrow','Douleur à 24 h'));
  const q = el('p', null, 'Après ta séance ' + (daysAgo(s) === 1 ? 'd’hier' : 'd’avant-hier') + ' (' + progs + ') : quelle douleur ce matin, sur 10 ?');
  q.style.cssText = 'margin:6px 0 10px;font-size:14px;color:var(--ink-2)'; c.append(q);
  c.append(painScale(() => s.douleur24, v => {
    if (v == null) return;
    s.douleur24 = v; commitSession(s);
    toast(v >= 4 ? 'Encore élevée : reviens au palier précédent, pas à zéro.' : 'Noté : charge bien dosée, tu peux progresser.');
    renderSess();
    if (typeof ghCfg === 'function' && ghCfg()) ghPush();
  }, { big:true, label:'Douleur à 24 h' }));
  r.append(c);
}
function renderSess(){
  const r = $('#p-sess'); r.innerHTML = '';
  if (!PROGS.length){
    const c = el('div','card'); c.style.marginTop = '20px'; const e = el('div','empty');
    e.append(el('strong', null, 'Programme non chargé'), document.createTextNode('Ton programme est gardé dans ton dépôt privé. Connecte la synchronisation GitHub pour le récupérer sur cet appareil.'));
    const b = el('button','btn'); b.type = 'button'; b.style.marginTop = '12px'; b.textContent = 'Synchronisation GitHub'; b.onclick = () => openGithub(); e.append(b);
    c.append(e); r.append(c); return;
  }
  if (!session || !loaded){
    const c = el('div','card'); c.style.marginTop = '20px';
    const e = el('div','empty'); e.append(el('strong', null, 'Chargement de ta séance'));
    e.append(document.createTextNode('Récupération de tes données enregistrées.')); c.append(e); r.append(c); return;
  }
  const isToday = iso(viewDate) === iso(new Date());
  const ph = el('div','ph');
  const tt = el('div'); tt.append(el('span','eyebrow', isToday ? "Aujourd'hui · " + weekLbl(viewDate) : weekLbl(viewDate)));
  tt.append(el('h1', null, cap1(fmtLong(viewDate)))); ph.append(tt);
  const nav = el('div','tools daynav');
  const prev = el('button','btn ghost sm'); prev.type = 'button'; prev.innerHTML = svgI(ICON.left); prev.title = 'Jour précédent'; prev.setAttribute('aria-label','Jour précédent');
  prev.onclick = () => { viewDate.setDate(viewDate.getDate()-1); loadSession(); };
  const tdy = el('button','btn ghost sm',"Aujourd'hui"); tdy.type = 'button'; tdy.disabled = isToday;
  tdy.onclick = () => { viewDate = new Date(); loadSession(); };
  const next = el('button','btn ghost sm'); next.type = 'button'; next.innerHTML = svgI(ICON.right); next.title = 'Jour suivant'; next.setAttribute('aria-label','Jour suivant');
  next.onclick = () => { viewDate.setDate(viewDate.getDate()+1); loadSession(); };
  nav.append(prev, tdy, next); ph.append(nav); r.append(ph);

  if (isToday) pain24Card(r);

  // Version installée, encore vide : on propose de reprendre l'historique exporté depuis claude.ai.
  if (store.mode === 'local' && !sessions.length && !(typeof ghCfg === 'function' && ghCfg())){
    const b = el('div','banner info'); b.style.cssText = 'margin-bottom:14px;border:1px solid var(--line);padding:12px 14px;align-items:center;flex-wrap:wrap';
    b.innerHTML = svgI(ICON.info);
    const t = el('span', null, 'Première ouverture sur cet appareil. Pour retrouver tes séances, connecte la synchronisation GitHub (menu Réglages) ou importe une sauvegarde.'); t.style.flex = '1 1 220px';
    const ib = el('button','btn sm','Importer une sauvegarde'); ib.type = 'button'; ib.onclick = importData;
    b.append(t, ib); r.append(b);
  }

  /* --- synthèse --- */
  const st = sessionStats(session);
  const hero = el('div','card hero');
  const ring = el('div','ring'); ring.id = 'heroRing';
  ring.innerHTML = ringSVG(st.total ? st.done / st.total : 0, 108, 3) + `<div class="in"><b>${st.done}</b><span>sur ${st.total}</span></div>`;
  const right = el('div'); right.style.minWidth = '0';
  const status = el('span', 'status ' + (session.done ? 'done' : st.total ? 'run' : 'rest'));
  if (session.done){ status.innerHTML = svgI(ICON.check); status.querySelector('svg').style.cssText = 'width:13px;height:13px'; }
  status.append(session.done ? 'Séance terminée' : st.total ? (st.done ? 'En cours' : 'À faire') : 'Repos');
  right.append(status);
  const facts = el('div','facts'); facts.style.marginTop = '10px'; facts.id = 'heroFacts';
  const fact = (k, v) => { const f = el('div','fact'); f.append(el('div','k',k), el('div','v',v)); return f; };
  facts.append(fact('Exercices', st.total), fact('Séries faites', st.series), fact('Douleur max', st.maxPain == null ? '–' : st.maxPain + '/10'));
  right.append(facts);
  const progs = el('div','progs');
  if (!session.slots.length) progs.append(el('span','chip','Aucun programme'));
  sortSlots(session.slots).forEach(sl => { const p = PBY[sl.prog]; if (p) progs.append(catChip(p, slotLabel(sl))); });
  const acts = el('div','acts');
  const adj = el('button','btn ghost sm'); adj.type = 'button'; adj.innerHTML = svgI(ICON.edit); adj.append('Ajuster la journée');
  adj.onclick = () => programPicker({ eyebrow:'Séance du ' + fmtShort(session.date), title:'Ajuster la journée', note:'Ne modifie que cette journée. La semaine type reste inchangée.',
    current:session.slots, okLabel:'Appliquer', onOk:slots => { session.slots = slots; syncItems(); saveSessionSoon(); renderSess(); } });
  const tm = el('button','btn ghost sm'); tm.type = 'button'; tm.innerHTML = svgI(ICON.timer); tm.append('Minuteur'); tm.onclick = () => openTimer();
  const gm = el('button','btn sm'); gm.type = 'button'; gm.innerHTML = svgI(ICON.play); gm.append('Mode salle'); gm.onclick = () => openGym(); gm.disabled = !st.total;
  acts.append(gm, adj, tm);
  hero.append(ring, right, progs, acts);
  r.append(hero);
  if (st.total){
    // Intensité par muscle : nombre d'exercices qui le sollicitent (principal = 1, en soutien = ½).
    const W = {}, N = {};
    session.items.forEach(i => { const e = EBY[i.exId]; if (!e) return; const mu = musOf(e);
      mu.p.forEach(k => { W[k] = (W[k] || 0) + 1; N[k] = (N[k] || 0) + 1; }); mu.s.forEach(k => { W[k] = (W[k] || 0) + .5; N[k] = (N[k] || 0) + 1; }); });
    const wmax = Math.max(1, ...Object.values(W)), nw = {}; for (const k in W) nw[k] = W[k] / wmax;
    const mc = el('details','card muscard'); const pref = lsGet('pds_mus_open'); mc.open = pref == null ? true : pref;
    let ready = false; setTimeout(() => { ready = true; }, 300); mc.ontoggle = () => { if (ready) lsSet('pds_mus_open', mc.open); };
    const sm = el('summary'); sm.append(el('span', null, 'Muscles sollicités'), el('span','hint', Object.keys(W).length + ' groupes musculaires')); mc.append(sm);
    const body = el('div','mc-body'); const fig = el('div','mc-fig'); fig.innerHTML = bodyMap([], [], { weights:nw, aria:'Muscles sollicités par la séance' });
    const lst = el('div','mc-list');
    const ranked = Object.keys(W).sort((x, y) => W[y] - W[x]);
    const grp = (t, keys, c) => { if (!keys.length) return; const hh = el('div','lg-h'); hh.append(el('i', c), document.createTextNode(t)); const l = el('div','lg-l');
      keys.forEach(k => l.append(el('span','chip', musLabel(k) + ' · ' + N[k]))); lst.append(hh, l); };
    grp('Les plus travaillés', ranked.filter(k => nw[k] >= .5), 'p'); grp('Aussi sollicités', ranked.filter(k => nw[k] < .5), 's');
    const nt = el('p','vres', 'Le chiffre indique le nombre d’exercices de la séance qui sollicitent ce muscle.'); lst.append(nt);
    body.append(fig, lst); mc.append(body); r.append(mc);
  }

  if (session.done && session.douleur24 != null && session.douleur24 >= 4){
    const b = el('div','banner crit'); b.style.marginTop = '12px'; b.innerHTML = svgI(ICON.warn);
    b.append(el('span', null, 'Douleur encore élevée à 24-48 h : la charge était trop forte. Reviens au palier précédent, pas à zéro.')); r.append(b);
  }

  if (!st.total){
    const c = el('div','card'); c.style.marginTop = '14px';
    const e = el('div','empty'); e.append(el('strong', null, 'Journée de repos'));
    e.append(document.createTextNode('Rien de prévu dans ta semaine type. Ajuste la journée si tu veux quand même bouger.'));
    c.append(e); r.append(c);
  } else {
    const ordered = session.items.filter(i => EBY[i.exId]).sort((a, b) => bySeq(EBY[a.exId].prog, EBY[b.exId].prog));
    const groups = [];
    ordered.forEach(it => { const pid = EBY[it.exId].prog; let g = groups[groups.length-1]; if (!g || g.pid !== pid){ g = { pid, items:[] }; groups.push(g); } g.items.push(it); });
    let idx = 0;
    groups.forEach(g => {
      const p = PBY[g.pid] || { label:'Exercices retirés du programme', cat:'' };
      const wrap = el('div','grp');
      const h = el('div','grp-h');
      const btn = el('button','grp-btn'); btn.type = 'button';
      btn.innerHTML = `<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON.chev}</svg>`;
      const tx = el('span'); const ct = el('span','cat', p.cat || ''); ct.style.color = CAT_VAR[p.cat] ? `var(${CAT_VAR[p.cat]})` : 'var(--ink-3)';
      tx.append(ct, el('h2', null, p.label)); btn.append(tx);
      const cnt = el('span','cnt'); cnt.dataset.progCount = g.pid;
      h.append(btn, cnt); wrap.append(h);
      const bar = el('div','bar'); bar.dataset.progBar = g.pid; bar.append(el('i')); wrap.append(bar);
      const body = el('div','card');
      const sl = stageLine(g.pid, session.date); if (sl) body.append(sl);
      if ((p.meta && p.meta.length) || (p.blocs && p.blocs.length)) body.append(consignes(p));
      g.items.forEach(it => body.append(exBlock(it, EBY[it.exId], idx++)));
      wrap.append(body);
      const paint = () => { const open = !COLLAPSED.has(g.pid); btn.setAttribute('aria-expanded', String(open)); body.hidden = !open; };
      btn.onclick = () => { if (COLLAPSED.has(g.pid)) COLLAPSED.delete(g.pid); else COLLAPSED.add(g.pid); saveCollapsed(); paint(); };
      paint(); r.append(wrap);
    });
    updateCounts();

    const fin = el('div','card bilan');
    const t = el('div'); t.append(el('div','eyebrow','Bilan de la séance')); const h3 = el('h3', null, 'Comment ça s’est passé ?'); h3.style.cssText = 'font-size:18px;font-stretch:108%;margin-top:4px'; t.append(h3); fin.append(t);
    const row2 = el('div','row2');
    const p24 = el('div'); p24.append(el('div','eyebrow','Douleur à 24 h (/10)'));
    const h24 = el('div','phint'); h24.hidden = true;
    const s24 = painScale(() => session.douleur24, v => { session.douleur24 = v; saveSessionSoon(); }, { big:true, label:'Douleur à 24 h', after:() => hint24() });
    s24.style.marginTop = '8px'; p24.append(s24, h24);
    const hint24 = () => { const v = session.douleur24; h24.hidden = v == null; h24.className = 'phint' + (v >= 4 ? ' crit' : '');
      h24.style.color = v != null && v <= 3 ? 'var(--ok)' : ''; h24.style.marginTop = '8px';
      h24.innerHTML = svgI(v >= 4 ? ICON.warn : ICON.info);
      h24.append(el('span', null, v == null ? '' : v <= 3 ? 'Revenue à la normale : charge bien dosée, tu peux progresser.' : 'Encore élevée : reviens au palier précédent, pas à zéro.')); };
    hint24();
    const rpe = el('div'); rpe.append(el('div','eyebrow','RPE de la séance (/10)'));
    const sr = painScale(() => session.rpe, v => { session.rpe = v; saveSessionSoon(); }, { big:true, neutral:true, label:'RPE' }); sr.style.marginTop = '8px'; rpe.append(sr);
    row2.append(p24, rpe); fin.append(row2);
    const ta = el('textarea','notes'); ta.id = 'sessNote'; ta.placeholder = 'Ressenti, adaptation, matériel…'; ta.value = session.note || '';
    ta.setAttribute('aria-label','Notes de séance'); ta.oninput = () => { session.note = ta.value; saveSessionSoon(); };
    fin.append(ta);
    const bar = el('div','save-bar');
    const done = el('button', session.done ? 'btn ghost' : 'btn'); done.type = 'button';
    done.innerHTML = svgI(ICON.check); done.append(session.done ? 'Séance terminée · rouvrir' : 'Terminer la séance');
    done.onclick = () => {
      session.done = !session.done; flushSave(); commitSession(session); renderSess();
      if (!session.done) return;
      // Avec la synchro GitHub, la séance terminée part tout de suite : plus besoin de penser à la disquette.
      if (typeof ghCfg === 'function' && ghCfg()) ghPush(); else toast('Séance enregistrée dans l’historique');
    };
    const ss = el('span','save-state'); ss.dataset.saveState = ''; ss.textContent = isStored(session) ? 'Enregistré' : 'Pas encore modifiée';
    bar.append(done, ss); fin.append(bar); r.append(fin);
  }

  if (REGLES.length){
    const d = el('details'); d.className = 'card'; d.style.cssText = 'margin-top:14px;padding:4px 16px';
    const sm = el('summary', null, 'Règles du plan · ' + REGLES.length); sm.style.cssText = 'cursor:pointer;padding:10px 0;font-size:13.5px;font-weight:600;color:var(--ink-2)';
    d.append(sm);
    const ul = el('ul'); ul.style.cssText = 'margin:0 0 12px;padding-left:18px;display:grid;gap:7px';
    REGLES.forEach(x => { const li = el('li'); li.style.cssText = 'font-size:13px;color:var(--ink-2)'; const b = el('b', null, x.r); b.style.color = 'var(--ink)'; li.append(b, document.createTextNode(' : ' + x.d)); ul.append(li); });
    d.append(ul); r.append(d);
  }
}
function consignes(p){
  const box = el('div','consignes');
  const d = el('details'); const pref = lsGet('pds_cons_' + p.id + '_closed'); d.open = pref == null ? window.innerWidth >= 640 : !pref;
  // L'ouverture initiale déclenche aussi `toggle` : on n'enregistre que les gestes de l'utilisateur.
  let ready = false; setTimeout(() => { ready = true; }, 300);
  d.ontoggle = () => { if (ready) lsSet('pds_cons_' + p.id + '_closed', !d.open); };
  d.append(el('summary', null, 'Consignes du programme'));
  const body = el('div','body');
  (p.meta || []).forEach(txt => {
    const warn = /^À ÉVITER|ATTENTION/i.test(txt);
    const b = el('div','banner ' + (warn ? 'warn' : 'info')); b.innerHTML = svgI(warn ? ICON.warn : ICON.info); b.append(el('span', null, txt)); body.append(b);
  });
  if (p.blocs && p.blocs.length) body.append(blocList(p.blocs));
  d.append(body); box.append(d); return box;
}
function blocList(blocs){
  const g = el('div','blocs');
  blocs.forEach(bl => { const row = el('div','blocrow');
    row.append(el('span','bl', bl.bloc), el('span','num', bl.sems || ''), el('b', null, bl.presc || ''));
    const o = el('span','o', bl.obj || ''); row.append(o); g.append(row); });
  return g;
}
function updateCounts(){
  document.querySelectorAll('[data-prog-count]').forEach(n => {
    const pid = n.dataset.progCount; const its = session.items.filter(i => EBY[i.exId] && EBY[i.exId].prog === pid);
    const d = its.filter(i => i.done).length; n.textContent = d + ' / ' + its.length; n.classList.toggle('all', d === its.length && d > 0);
    const b = document.querySelector(`[data-prog-bar="${pid}"] i`); if (b) b.style.width = (its.length ? d / its.length * 100 : 0) + '%';
  });
  const st = sessionStats(session);
  const ring = $('#heroRing'); if (ring){ ring.innerHTML = ringSVG(st.total ? st.done / st.total : 0, 108, 3) + `<div class="in"><b>${st.done}</b><span>sur ${st.total}</span></div>`; }
  const f = $('#heroFacts'); if (f){ const v = f.querySelectorAll('.v'); v[1].textContent = st.series; v[2].textContent = st.maxPain == null ? '–' : st.maxPain + '/10'; }
}

/* Les consignes arrivent en une ligne (« explication · Tempo : … · Repos : … »).
   On les range par rubrique pour lire d'un coup d'œil le tempo, puis le geste. */
function instrOf(e){
  let tempo = null, repos = null, alt = null, src = null; const expl = [], vig = [];
  String(e.desc || '').split(/\s+·\s+/).filter(Boolean).forEach(sg => {
    let m;
    if ((m = /^Tempo\s*:\s*(.+)$/i.exec(sg))) tempo = m[1];
    else if ((m = /^Repos\s*:\s*(.+)$/i.exec(sg))) repos = m[1];
    else if ((m = /^Alternative[^:]*:\s*(.+)$/i.exec(sg))) alt = m[1];
    else {
      const t = sg.replace(/^Adapté de «\s*([^»]+?)\s*»\.?\s*/i, (_, x) => { src = x; return ''; });
      t.split(/(?<=[.!])\s+(?=[A-ZÀ-ÖØ-Þ«])/).forEach(x => { x = x.trim(); if (x) (/\b(PAS|JAMAIS|STOP|SEULEMENT|ATTENTION)\b/.test(x) ? vig : expl).push(x); });
    }
  });
  if (!tempo){ const m = /tempo\s+(\d+-\d+-\d+)/i.exec(e.nom || ''); if (m) tempo = m[1] + ' (descente, pause, montée en secondes)'; }
  const rows = [];
  const mu = musOf(e);
  if (mu.p.length) rows.push(['Muscles', mu.p.map(musLabel).join(', ') + (mu.s.length ? ' · en soutien : ' + mu.s.map(musLabel).join(', ').toLowerCase() : ''), 'strong']);
  if (tempo) rows.push(['Tempo', cap1(tempo), 'strong']);
  if (expl.length) rows.push(['Explication', expl.join(' ')]);
  if (vig.length) rows.push(['Vigilance', vig.join(' '), 'vig']);
  const fmtRep = x => x.replace(/(\d)s\b/g, '$1 s');
  if ((PBY[e.prog] || {}).cat === 'Musculation' && settings.restMus !== 'plan') rows.push(['Repos', fmtDur(restOf(e)) + ' au minuteur' + (repos ? ' · plan : ' + fmtRep(repos) : '')]);
  else if ((PBY[e.prog] || {}).cat === 'Musculation') rows.push(['Repos', fmtDur(restOf(e)) + ' au minuteur' + (repos ? ' (plan : ' + fmtRep(repos) + ')' : '')]);
  else if (repos) rows.push(['Repos', fmtRep(repos)]);
  if (alt) rows.push(['Alternative', cap1(alt.replace(/\.$/, ''))]);
  if (src) rows.push(['Origine', 'Adapté de « ' + src + ' »']);
  return rows;
}
function instrList(e){
  const rows = instrOf(e); if (!rows.length) return null;
  const dl = el('dl','instr');
  rows.forEach(([k, v, c]) => { dl.append(el('dt', c === 'vig' ? 'vig' : '', k), el('dd', c || '', v)); });
  return dl;
}
const numv = x => { const v = parseFloat(String(x == null ? '' : x).replace(',', '.')); return Number.isFinite(v) ? v : null; };
const fmtN = v => String(v).replace('.', ',');
/* Séances terminées où l'exercice a été renseigné, de la plus ancienne à la plus récente. */
function histOf(exId, beforeDate, alt){
  return sessions.filter(x => x.done && Array.isArray(x.items) && (!beforeDate || x.date < beforeDate)).sort((a, b) => a.date < b.date ? -1 : 1)
    .map(x => { const it = x.items.find(i => sameItem(i, exId, alt) && i.done); return doneSets(it).length ? { date:x.date, sets:it.sets, douleur:it.douleur, alt:altOf(it) } : null; }).filter(Boolean);
}
/* Meilleures valeurs ; 1RM estimé par la formule d'Epley (charge × (1 + reps / 30)).
   `inv` : la « charge » est une assistance (tractions assistées) : la meilleure est la plus FAIBLE, et le 1RM n'a pas de sens. */
const isInv = e => !!(e && e.inverse);
function bestsOf(list, inv){
  const b = { c:0, t:0, r:0, orm:0 };
  list.forEach(h => h.sets.forEach(x => { const c = numv(x.c), t = numv(x.t), r = numv(x.r);
    if (c) b.c = inv ? (b.c ? Math.min(b.c, c) : c) : Math.max(b.c, c); if (t) b.t = Math.max(b.t, t); if (r) b.r = Math.max(b.r, r);
    if (!inv && c && r && r <= 30) b.orm = Math.max(b.orm, c * (1 + r / 30)); }));
  return b;
}
/* Meilleure charge d'une séance : la plus lourde, ou la plus faible assistance. */
const bestLoad = (sets, k, inv) => { const v = sets.map(x => numv(x[k])).filter(x => x > 0); return v.length ? (inv && k === 'c' ? Math.min(...v) : Math.max(...v)) : 0; };
function isRecord(it, e, date){
  const v = variantsOf(e), a = altOf(it); if (v && a == null) return false;
  const prev = histOf(e.id, date, v ? a : null); if (!prev.length) return false;
  const inv = isInv(e), b = bestsOf(prev, inv), cur = bestsOf([{ sets:it.sets }], inv);
  if (b.c) return inv ? cur.c > 0 && cur.c < b.c : cur.c > b.c;
  if (b.t) return cur.t > b.t;
  return b.r > 0 && cur.r > b.r;
}
const setTxt = x => { const out = []; if (x.r) out.push(x.r + (x.c ? ' × ' + x.c + ' kg' : ' reps')); else if (x.c) out.push(x.c + ' kg'); if (x.t) out.push(x.t + ' s'); return out.join(' · '); };
function openExercise(e, alt){
  const va = variantsOf(e), one = va && alt != null ? va[alt] : null, ev = exView(e, alt);
  const p = PBY[e.prog] || {}, mu = musOf(ev);
  const { box } = sheet(p.label || 'Exercice', one ? one.nom : e.nom); box.classList.add('exsheet');
  const meta = el('div','meta'); meta.append(el('span','presc', one ? one.presc : prescOf(e)));
  if (one) meta.append(el('span', null, 'Variante ' + ALT_LETTERS[alt]));
  if (e.sem != null) meta.append(el('span', null, 'Semaine ' + e.sem));
  if (ev.cible) meta.append(el('span', null, ev.cible));
  if (e.url){ const a = el('a','vid'); a.href = e.url; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = svgI(ICON.play); a.append('Voir la vidéo'); meta.append(a); }
  box.append(meta);
  const fig = el('div','bigbody'); fig.innerHTML = bodyMap(mu.p, mu.s, { aria:'Muscles sollicités : ' + mu.p.map(musLabel).join(', ') }); box.append(fig);
  const leg = el('div','muslegend');
  [['Principaux', mu.p, 'p'], ['En soutien', mu.s, 's']].forEach(([t, list, c]) => { if (!list.length) return;
    const g = el('div'); const hh = el('div','lg-h'); hh.append(el('i', c), document.createTextNode(t)); g.append(hh);
    const l = el('div','lg-l'); list.forEach(k => l.append(el('span','chip', musLabel(k)))); g.append(l); leg.append(g); });
  box.append(leg);
  const ins = instrList(ev); if (ins){ const hh = el('div','eyebrow','Consignes'); hh.style.marginTop = '22px'; box.append(hh, ins); }
  const inv = isInv(e), hist = histOf(e.id, null, one ? alt : null), b = bestsOf(hist, inv);
  const rh = el('div','eyebrow', 'Records' + (one ? ' · variante ' + ALT_LETTERS[alt] : '')); rh.style.marginTop = '24px'; box.append(rh);
  const rec = el('div','recs');
  const rc = (k, v) => { const c = el('div','rec'); c.append(el('div','k', k), el('div','v', v)); rec.append(c); };
  rc('Séances', String(hist.length)); rc(inv ? 'Assistance min' : 'Charge max', b.c ? fmtN(b.c) + ' kg' : '–'); rc('Tenue max', b.t ? fmtN(b.t) + ' s' : '–');
  rc(b.orm ? '1RM estimé' : 'Reps max', b.orm ? fmtN(Math.round(b.orm * 10) / 10) + ' kg' : b.r ? fmtN(b.r) : '–');
  box.append(rec);
  if (hist.length >= 2){
    const k = b.c ? 'c' : b.t ? 't' : 'r', unit = { c:' kg', t:' s', r:'' }[k];
    const card = chartCard('Progression · ' + { c:inv ? 'assistance' : 'charge', t:'tenue', r:'répétitions' }[k], inv && k === 'c' ? 'Assistance la plus faible de chaque séance : plus la courbe descend, plus tu progresses.' : 'Meilleure valeur de chaque séance.'); card.style.marginTop = '12px';
    const pts = hist.map(hh => ({ d:hh.date, v:bestLoad(hh.sets, k, inv) })).filter(x => x.v > 0).slice(-15)
      .map(x => ({ l:fmtShort(x.d), s:fmtShort(x.d).slice(0,5), v:x.v }));
    if (pts.length >= 2){ lineChart(card, pts, { unit }); box.append(card); }
  }
  const hh = el('div','eyebrow','Historique'); hh.style.marginTop = '24px'; box.append(hh);
  if (!hist.length){ const n = el('p','vres','Pas encore de séance terminée avec cet exercice.'); n.style.marginTop = '8px'; box.append(n); }
  else { const l = el('div','exhist');
    hist.slice().reverse().slice(0, 10).forEach(x => { const row = el('div','eh'); row.append(el('div','d', fmtShort(x.date) + (va && !one ? ' · ' + (x.alt != null ? ALT_LETTERS[x.alt] : '?') : '')));
      const v = el('div','s'); x.sets.filter(hasVal).forEach(st => v.append(el('span', null, setTxt(st)))); row.append(v); l.append(row); });
    box.append(l); }
  const foot = el('div','sheet-foot'); const cl = el('button','btn ghost','Fermer'); cl.type = 'button'; cl.onclick = () => box.parentNode.remove(); foot.append(cl); box.append(foot);
}
/* Mode salle : une SÉRIE à la fois, pour le téléphone tenu d'une main.
   « Série faite » valide la série en cours (un seul geste si les valeurs proposées sont les bonnes), lance le repos prévu
   et prépare la série suivante avec les mêmes valeurs. Pendant le repos, l'écran montre le décompte, la suite, et à la fin
   d'un exercice de rééducation la douleur pendant l'exercice : rien ne recouvre une saisie. Le tableau complet des séries
   reste accessible. Navigation libre : onglets d'entraînement, puces d'exercices, flèches, glissement du doigt.
   Le bouton retour d'Android ferme le mode salle. Après un rechargement, le mode salle rouvre sur le même exercice. */
const GYM_KEY = 'pds_gym';
let gymSync = null;   // appelé par le minuteur (paintTimer) pour basculer entre l'écran de série et l'écran de repos
/* Valeur affichable d'une série : les champs utilisés par l'exercice. */
function gymFields(it, e){
  const used = ['r','c','t'].filter(k => it.sets.some(s => numv(s[k])));
  if (used.length) return used;
  return /\d+\s*s\b/.test(String(exView(e, altOf(it)).rep || '')) ? ['t','c'] : ['r','c'];
}
const GYM_LBL = { r:'répétitions', c:'kg', t:'secondes' };
function gymStep(k, v){ return k === 'r' ? 1 : k === 't' ? 5 : (v != null && v < 10 ? 1 : 2.5); }
function openGym(start){
  const items = session.items.filter(i => EBY[i.exId]).sort((a, b) => bySeq(EBY[a.exId].prog, EBY[b.exId].prog));
  if (!items.length) return;
  let k = start != null && start < items.length ? start : Math.max(0, items.findIndex(i => !i.done));
  const ov = el('div','gym'); ov.setAttribute('role','dialog'); ov.setAttribute('aria-modal','true');
  let open = true, edit = null, table = false, restHidden = false, lastDone = null, shown = null;
  const touched = new WeakSet();   // séries corrigées à la main pendant ce mode salle : on ne les écrase pas
  const shut = () => { if (!open) return; open = false; gymSync = null; lsSet(GYM_KEY, null); window.removeEventListener('popstate', onPop); flushSave(); ov.remove();
    document.body.classList.remove('gyming'); if (!T.running) keepAwake(false); renderSess(); };
  const onPop = () => shut();
  const close = () => { if (history.state && history.state.gym) history.back(); else shut(); };   // history.back() déclenche onPop
  const go = i => { if (i < 0 || i >= items.length || i === k) return; k = i; edit = null; table = false; restHidden = true; paint(); ov.scrollTop = 0; };
  const nextTodo = () => { for (let d = 1; d <= items.length; d++){ const i = (k + d) % items.length; if (!items[i].done) return i; } return -1; };
  const curSet = it => { const i = it.sets.findIndex(s => !s.ok); return i < 0 ? it.sets.length - 1 : i; };
  const resting = () => T.running && T.gym && !isOver() && !restHidden;
  const needPain = i => i != null && items[i] && items[i].douleur == null && (PBY[EBY[items[i].exId].prog] || {}).cat === 'Rééducation';
  gymSync = () => { if (open && shown !== (resting() ? 'rest' : 'set')) paint(); };

  function validate(){
    const it = items[k], e = EBY[it.exId], si = curSet(it), s = it.sets[si];
    if (it.done){ const n = nextTodo(); if (n < 0) finish(); else go(n); return; }
    // Pas de série fantôme : une série sans aucune valeur ne se valide pas, on ouvre la correction à la place.
    if (!['r','c','t'].some(f => numv(s[f]))){ edit = gymFields(it, e)[0]; paint(); const i = $('#gymEdit'); if (i) i.focus(); toast('Saisis au moins une valeur pour valider la série'); return; }
    s.ok = true; dropFrom(it);
    // Séries suivantes prêtes : elles reprennent les valeurs de celle-ci (une correction de charge suit), sauf celles déjà corrigées à la main.
    it.sets.slice(si + 1).forEach(x => { if (!x.ok && !touched.has(x)) ['r','c','t'].forEach(f => { x[f] = s[f] || ''; }); });
    let n = k;
    if (it.sets.every(x => x.ok)){ it.done = true; lastDone = k; n = nextTodo(); }
    saveSessionSoon(); updateCounts(); edit = null;
    if (n < 0){ finish(); return; }
    restHidden = false; T.gym = true; startTimer(restOf(exView(e, altOf(it))), exView(e, altOf(it)).nom); T.gym = true; saveT();
    if (n !== k){ k = n; }
    paint(); ov.scrollTop = 0;
    const d = ov.querySelector('.gs-dot.ok:last-of-type'); if (d) d.classList.add('pop');
  }
  const dropFrom = it => { it.from = null; };

  function header(e, p, inProg){
    const head = el('div','gym-h');
    const t = el('div'); t.style.minWidth = '0'; t.append(el('div','eyebrow', 'Exercice ' + (inProg.indexOf(k) + 1) + ' / ' + inProg.length + ' · ' + (p.label || '')));
    const right = el('div','gym-hr');
    if (T.running && T.gym && !resting()){ const c = el('button','gym-clock' + (isOver() ? ' over' : '')); c.type = 'button'; c.id = 'gymClock';
      c.innerHTML = svgI(ICON.timer); c.append(el('span', null, fmtClock(timerLeft()))); c.setAttribute('aria-label','Voir le repos');
      c.onclick = () => { if (isOver()) stopTimer(); else { restHidden = false; paint(); } }; right.append(c); }
    const x = el('button','ibtn'); x.type = 'button'; x.setAttribute('aria-label','Quitter le mode salle'); x.innerHTML = svgI('<path d="M6 6l12 12M18 6L6 18"/>'); x.onclick = close;
    right.append(x); head.append(t, right); return head;
  }
  function nav(e){
    const frag = document.createDocumentFragment();
    const pids = [...new Set(items.map(i => EBY[i.exId].prog))];
    if (pids.length > 1){
      const progs = el('div','gym-progs'); progs.setAttribute('role','tablist');
      pids.forEach(pid => { const idx = items.map((i, n) => n).filter(n => EBY[items[n].exId].prog === pid), nd = idx.filter(n => items[n].done).length;
        const b = el('button','gym-prog' + (pid === e.prog ? ' cur' : '') + (nd === idx.length ? ' done' : '')); b.type = 'button'; b.setAttribute('role','tab'); b.setAttribute('aria-selected', String(pid === e.prog));
        b.append(el('span', null, (PBY[pid] || {}).label || ''), el('small', null, nd + '/' + idx.length));
        b.onclick = () => go(idx.find(n => !items[n].done) ?? idx[0]); progs.append(b); });
      frag.append(progs);
    }
    const inProg = items.map((i, n) => n).filter(n => EBY[items[n].exId].prog === e.prog);
    const bar = el('div','gym-chips'); bar.setAttribute('role','tablist');
    inProg.forEach(i => { const x2 = items[i], ex = exView(EBY[x2.exId], altOf(x2)), part = !x2.done && x2.sets.some(s => s.ok);
      const c = el('button','gym-chip' + (i === k ? ' cur' : '') + (x2.done ? ' done' : part ? ' part' : '')); c.type = 'button'; c.setAttribute('role','tab'); c.setAttribute('aria-selected', String(i === k));
      c.append(el('b', null, x2.done ? '✓' : String(inProg.indexOf(i) + 1)), el('span', null, ex.nom)); c.onclick = () => go(i); bar.append(c); });
    frag.append(bar);
    return frag;
  }
  function setView(it, e){
    const ev = exView(e, altOf(it)), va = variantsOf(e), body = el('div','gs');
    const nm = el('button','gs-name', ev.nom); nm.type = 'button'; nm.onclick = () => openExercise(e, altOf(it)); body.append(nm);
    const meta = el('div','gs-meta'); meta.append(el('span', null, va && altOf(it) != null ? va[altOf(it)].presc : blocPresc(e, session.date) || prescOf(e)));
    meta.append(el('span', null, 'Repos ' + fmtDur(restOf(ev))));
    if (it.from) meta.append(el('span','chip carry', 'repris du ' + fmtShort(it.from)));
    if (isRecord(it, e, session.date)){ const pr = el('span','chip pr'); pr.innerHTML = svgI(ICON.star); pr.append('Record'); meta.append(pr); }
    body.append(meta);
    if (va){ const sg = el('div','seg altpick'); sg.setAttribute('role','group'); sg.setAttribute('aria-label','Variante faite');
      va.forEach((x, n) => { if (x.retire && altOf(it) !== n) return; const b = el('button', null, ALT_LETTERS[n] + ' · ' + x.nom); b.type = 'button'; b.setAttribute('aria-pressed', String(altOf(it) === n));
        b.onclick = () => { if (altOf(it) === n) return; it.alt = n;
          if (!it.sets.some(s => s.ok) && (it.from || !it.sets.some(hasVal))){ const prev = lastValuesFor(e.id, session.date, n); it.sets = setsFrom(prev, nSets({ rep:x.presc })); it.from = prev ? prev.date : null; }
          saveSessionSoon(); paint(); };
        sg.append(b); });
      body.append(sg); }
    if (table){ body.append(exBlock(it, e, 900 + k, () => paint())); const b = el('button','btn ghost sm gs-more','Revenir à la série'); b.type = 'button'; b.onclick = () => { table = false; paint(); }; body.append(b); return body; }
    const si = curSet(it), s = it.sets[si];
    const dots = el('div','gs-dots'); dots.setAttribute('role','group'); dots.setAttribute('aria-label','Séries');
    it.sets.forEach((x, n) => { const d = el('button','gs-dot' + (x.ok ? ' ok' : '') + (n === si && !it.done ? ' cur' : '')); d.type = 'button'; d.textContent = String(n + 1);
      d.setAttribute('aria-label', 'Série ' + (n + 1) + (x.ok ? ', faite' : '')); d.onclick = () => { if (x.ok && !confirm('Annuler la validation de la série ' + (n + 1) + ' ?')) return; x.ok = false; it.done = false; saveSessionSoon(); updateCounts(); paint(); }; dots.append(d); });
    body.append(dots);
    body.append(el('div','gs-set', it.done ? 'Exercice fait' : 'Série ' + (si + 1) + ' sur ' + it.sets.length));
    const fields = gymFields(it, e), tiles = el('div','gs-tiles' + (edit ? ' one' : fields.length === 3 ? ' three' : ''));
    const setVal = (f, v) => { s[f] = v; touched.add(s); saveSessionSoon(); };
    (edit ? [edit] : fields).forEach(f => {
      const lab = f === 'c' && isInv(e) ? 'kg d’assistance' : GYM_LBL[f];
      if (edit === f){
        const st = el('div','gs-step');
        const minus = el('button', null, '−'), plus = el('button', null, '+'); minus.type = plus.type = 'button'; minus.setAttribute('aria-label','Moins'); plus.setAttribute('aria-label','Plus');
        const inp = el('input'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.value = s[f] || ''; inp.id = 'gymEdit'; inp.setAttribute('aria-label', lab);
        const mid = el('div'); mid.append(inp, el('small', null, lab));
        const bump = d => { const v = numv(s[f]) || (f === 'r' ? numv((/×\s*(\d+)/.exec(ev.rep || '') || [])[1]) || 0 : 0); const nv = Math.max(0, Math.round((v + d * gymStep(f, v)) * 100) / 100); setVal(f, fmtN(nv)); inp.value = fmtN(nv); };
        minus.onclick = () => bump(-1); plus.onclick = () => bump(1); inp.oninput = () => setVal(f, inp.value.trim());
        st.append(minus, mid, plus); tiles.append(st);
        const ok = el('button','btn ghost sm gs-more','Valider la correction'); ok.type = 'button'; ok.onclick = () => { edit = null; paint(); }; tiles.append(ok);
      } else {
        const t = el('button','gs-tile'); t.type = 'button'; t.append(el('b', null, s[f] ? String(s[f]) : '–'), el('small', null, lab + ' · corriger'));
        t.setAttribute('aria-label', lab + ' ' + (s[f] || 'vide') + ', toucher pour corriger'); t.onclick = () => { edit = f; paint(); const i = $('#gymEdit'); if (i) i.select(); };
        tiles.append(t);
      }
    });
    body.append(tiles);
    const ins = instrList(ev); if (ins){ const d = el('details','gs-ins'); d.append(el('summary', null, 'Consignes')); d.append(ins); body.append(d); }
    const more = el('button','btn ghost sm gs-more','Tableau des séries'); more.type = 'button'; more.onclick = () => { table = true; edit = null; paint(); }; body.append(more);
    return body;
  }
  function restView(){
    const it = items[k], e = EBY[it.exId], ev = exView(e, altOf(it)), body = el('div','gr');
    body.append(el('div','eyebrow', 'Repos'));
    const ring = el('div','gr-ring'); ring.innerHTML = ringSVG(Math.max(0, timerLeft()) / (T.total || 1), 240, 12);
    const c = el('div','gr-c'); c.append(el('b', null, fmtClock(timerLeft())), el('small', null, T.label)); ring.append(c); body.append(ring);
    const row = el('div','gr-row');
    const add = el('button','btn ghost big','+30 s'); add.type = 'button'; add.onclick = () => addTime(30);
    const skip = el('button','btn ghost big','Passer'); skip.type = 'button'; skip.onclick = () => { stopTimer(); paint(); };
    row.append(add, skip); body.append(row);
    if (needPain(lastDone)){
      const pi = items[lastDone], pw = el('div','gr-pain');
      pw.append(el('div','t', 'Douleur pendant : ' + exView(EBY[pi.exId], altOf(pi)).nom), el('div','m', 'Jusqu’à 3/10, c’est acceptable.'));
      pw.append(painScale(() => pi.douleur, v => { pi.douleur = v; saveSessionSoon(); updateCounts(); }, { label:'Douleur pendant', big:true }));
      body.append(pw);
    }
    const si = curSet(it), s = it.sets[si], nx = el('div','gr-next');
    nx.append(el('div','eyebrow','Ensuite'), el('div','t', ev.nom), el('div','m', 'Série ' + (si + 1) + ' sur ' + it.sets.length + (s ? ' · ' + (setTxt(s) || 'valeurs à saisir') : '')));
    body.append(nx);
    const fix = el('button','btn ghost sm gs-more','Corriger avant la fin du repos'); fix.type = 'button'; fix.onclick = () => { restHidden = true; paint(); }; body.append(fix);
    return body;
  }
  function paint(){
    ov.innerHTML = '';
    const it = items[k], e = EBY[it.exId], p = PBY[e.prog] || {};
    const inProg = items.map((i, n) => n).filter(n => EBY[items[n].exId].prog === e.prog);
    lsSet(GYM_KEY, { date:session.date, k });
    ov.append(header(e, p, inProg));
    const rest = resting(); shown = rest ? 'rest' : 'set';
    if (!rest) ov.append(nav(e));
    const body = el('div','gym-b'); body.append(rest ? restView() : setView(it, e)); ov.append(body);
    if (!rest){
      const foot = el('div','gym-f');
      const prev = el('button','btn ghost big'); prev.type = 'button'; prev.innerHTML = svgI(ICON.left); prev.setAttribute('aria-label','Exercice précédent'); prev.disabled = k === 0; prev.onclick = () => go(k - 1);
      const done = el('button','btn big gym-go'); done.type = 'button'; done.innerHTML = svgI(ICON.check);
      done.append(it.done ? (nextTodo() < 0 ? 'Terminer' : 'Exercice suivant') : 'Série faite'); done.onclick = validate;
      const next = el('button','btn ghost big'); next.type = 'button'; next.innerHTML = svgI(ICON.right); next.setAttribute('aria-label','Exercice suivant'); next.disabled = k === items.length - 1; next.onclick = () => go(k + 1);
      foot.append(prev, done, next); ov.append(foot);
    }
    ov.querySelectorAll('.gym-prog.cur, .gym-chip.cur').forEach(n => n.scrollIntoView({ block:'nearest', inline:'center' }));
  }
  function finish(){
    stopTimer(); ov.innerHTML = ''; shown = 'end'; gymSync = null; lsSet(GYM_KEY, null);
    const box = el('div','gym-end');
    box.append(el('div','eyebrow','Mode salle'), el('h2', null, 'Tous les exercices sont faits'));
    const st = Stats.session(session); box.append(el('p', null, st.series + ' séries faites sur ' + st.total + ' exercices.'));
    if (needPain(lastDone)){ const pi = items[lastDone], pw = el('div','gr-pain');
      pw.append(el('div','t', 'Douleur pendant : ' + exView(EBY[pi.exId], altOf(pi)).nom));
      pw.append(painScale(() => pi.douleur, v => { pi.douleur = v; saveSessionSoon(); }, { label:'Douleur pendant', big:true })); box.append(pw); }
    const done = el('button','btn big gym-go'); done.type = 'button'; done.innerHTML = svgI(ICON.check); done.append('Terminer la séance');
    done.onclick = () => { session.done = true; flushSave(); commitSession(session); close(); if (typeof ghCfg === 'function' && ghCfg()) ghPush(); else toast('Séance enregistrée dans l’historique'); };
    const back = el('button','btn ghost big','Revoir un exercice'); back.type = 'button'; back.onclick = () => { gymSync = () => { if (open && shown !== (resting() ? 'rest' : 'set')) paint(); }; paint(); };
    const quit = el('button','btn ghost big','Revenir à la séance'); quit.type = 'button'; quit.onclick = close;
    box.append(done, back, quit); ov.append(box);
  }
  // Glisser le doigt à gauche / à droite pour changer d'exercice (écran de série seulement).
  let sx = null, sy = 0, card = null, horiz = false;
  ov.addEventListener('touchstart', ev => { const t = ev.touches[0];
    if (ev.touches.length > 1 || shown !== 'set' || ev.target.closest('.gym-chips,.gym-progs,.gym-f,.gs-step,input')){ sx = null; return; }
    sx = t.clientX; sy = t.clientY; horiz = false; card = ov.querySelector('.gym-b'); }, { passive:true });
  ov.addEventListener('touchmove', ev => { if (sx == null || !card) return; const t = ev.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (!horiz && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) horiz = true;
    if (horiz){ card.style.transition = 'none'; card.style.transform = 'translateX(' + Math.round(dx * .6) + 'px)'; card.style.opacity = String(1 - Math.min(.4, Math.abs(dx) / 600)); } }, { passive:true });
  ov.addEventListener('touchend', ev => { if (sx == null) return; const t = ev.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
    const step = horiz && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2 ? (dx < 0 ? 1 : -1) : 0;
    if (step && k + step >= 0 && k + step < items.length){ go(k + step); const nb = ov.querySelector('.gym-b'); if (nb){ nb.classList.add(step > 0 ? 'in-right' : 'in-left'); } return; }
    if (card){ card.style.transition = 'transform .2s ease, opacity .2s ease'; card.style.transform = ''; card.style.opacity = ''; } }, { passive:true });
  history.pushState({ gym:1 }, '');
  window.addEventListener('popstate', onPop);
  restHidden = !(T.running && T.gym);
  paint();
  document.body.classList.add('gyming'); document.body.append(ov);
  keepAwake(true);   // écran allumé pendant toute la séance en salle
}
/* `refresh` : comment réafficher après un changement de variante (la séance par défaut, l'écran du mode salle sinon). */
function exBlock(it, e, idx, refresh){
  const box = el('div','ex' + (it.done ? ' is-done' : ''));
  const h = el('div','ex-h'); const left = el('div','main');
  const va = variantsOf(e), cur = altOf(it), one = va && cur != null ? va[cur] || null : null, ev = exView(e, cur);
  const mu = musOf(ev);
  const th = el('button','thumb'); th.type = 'button'; th.innerHTML = bodyMap(mu.p, mu.s, { labels:false });
  th.setAttribute('aria-label', 'Fiche et muscles : ' + ev.nom); th.onclick = () => openExercise(e, cur);
  const nm = el('button','t tlink', one ? one.nom : e.nom); nm.type = 'button'; nm.onclick = () => openExercise(e, cur); left.append(nm);
  const m = el('div','meta');
  m.append(el('span','presc', one ? one.presc : blocPresc(e, session.date) || prescOf(e)));
  if (e.sem != null) m.append(el('span', null, 'Semaine ' + e.sem));
  if (ev.cible) m.append(el('span', null, ev.cible));
  if (e.groupe) m.append(el('span', null, e.groupe));
  if (e.seance && e.seance !== 'Toutes' && !va) m.append(el('span', null, 'Séance ' + e.seance));
  if (e.url){ const a = el('a','vid'); a.href = e.url; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = svgI(ICON.play); a.append('Vidéo'); m.append(a); }
  let carry = null;
  if (it.from){ carry = el('span','chip carry', 'repris du ' + fmtShort(it.from)); m.append(carry); }
  const dropCarry = () => { if (it.from){ it.from = null; if (carry){ carry.remove(); carry = null; } } };
  const pr = el('span','chip pr'); pr.innerHTML = svgI(ICON.star); pr.append('Record'); m.append(pr);
  const sDate = session.date; const checkPR = () => { pr.hidden = !isRecord(it, e, sDate); }; checkPR();
  left.append(m);
  if (va){
    // Choix de la variante réellement faite : reprend les valeurs de la dernière séance de CETTE variante.
    const sg = el('div','seg altpick'); sg.setAttribute('role','group'); sg.setAttribute('aria-label','Variante faite');
    va.forEach((x, k) => { if (x.retire && cur !== k) return; const b = el('button', null, ALT_LETTERS[k] + ' · ' + x.nom); b.type = 'button'; b.setAttribute('aria-pressed', String(cur === k));
      b.onclick = () => {
        if (cur === k) return;
        it.alt = k;
        // Valeurs reprises automatiquement (it.from) ou vides : on les remplace. Valeurs saisies à la main : on les garde.
        if (it.from || !it.sets.some(hasVal)){ const prev = lastValuesFor(e.id, sDate, k); it.sets = setsFrom(prev, nSets({ rep:x.presc })); it.from = prev ? prev.date : null; }
        saveSessionSoon(); if (refresh){ refresh(); return; } const y = window.scrollY; renderSess(); window.scrollTo(0, y);
      };
      sg.append(b); });
    left.append(sg);
    if (!one){ const n = el('p','vres','Choisis la variante que tu fais pour retrouver tes dernières valeurs.'); n.style.margin = '6px 0 0'; left.append(n); }
  }
  const ins = instrList(ev); if (ins) left.append(ins);
  const tick = el('button','tick'); tick.type = 'button'; tick.innerHTML = svgI(ICON.check);
  tick.setAttribute('aria-pressed', String(!!it.done)); tick.setAttribute('aria-label', 'Marquer fait : ' + e.nom); tick.title = 'Fait';
  tick.onclick = () => { it.done = !it.done; if (!it.done) it.sets.forEach(x => { delete x.ok; }); tick.setAttribute('aria-pressed', String(it.done)); box.classList.toggle('is-done', it.done); saveSessionSoon(); updateCounts();
    if (it.done && settings.autoRest) startTimer(restOf(e), e.nom); };
  h.append(th, left, tick); box.append(h);

  const sets = el('div','sets');
  function buildSets(){
    sets.innerHTML = '';
    const hd = el('div','setrow'); hd.append(el('div','sethead','#'), el('div','sethead','Reps'), el('div','sethead', isInv(e) ? 'Assist. kg' : 'Charge kg'), el('div','sethead','Tenue s'), el('div','sethead','')); sets.append(hd);
    it.sets.forEach((s, si) => {
      const row = el('div','setrow'); row.append(el('div','lbl', String(si+1)));
      ['r','c','t'].forEach(k => {
        const i2 = el('input'); i2.type = 'text'; i2.inputMode = 'decimal'; i2.autocomplete = 'off'; i2.value = s[k] || ''; i2.id = `set_${idx}_${si}_${k}`;
        i2.setAttribute('aria-label', `Série ${si+1} ${k==='r'?'répétitions':k==='c'?'charge':'tenue'} - ${e.nom}`);
        i2.oninput = () => { s[k] = i2.value; dropCarry(); saveSessionSoon(); updateCounts(); checkPR(); };
        row.append(i2);
      });
      const rm = el('button','rm','×'); rm.type = 'button'; rm.title = 'Retirer la série'; rm.setAttribute('aria-label','Retirer la série ' + (si+1));
      rm.onclick = () => { if (it.sets.length <= 1) return; it.sets.splice(si, 1); saveSessionSoon(); buildSets(); updateCounts(); };
      row.append(rm); sets.append(row);
    });
  }
  buildSets(); box.append(sets);

  const foot = el('div','ex-foot');
  const add = el('button','btn ghost sm','+ Série'); add.type = 'button';
  add.onclick = () => { const last = it.sets[it.sets.length-1]; it.sets.push(last ? { ...last } : { r:'', c:'', t:'' }); saveSessionSoon(); buildSets(); updateCounts();
    const rows = sets.querySelectorAll('.setrow'); const l = rows[rows.length-1]; if (l) l.querySelector('input').focus(); };
  const wipe = el('button','btn ghost sm','Vider'); wipe.type = 'button'; wipe.title = 'Effacer les valeurs de cet exercice';
  wipe.onclick = () => { it.sets.forEach(s => { s.r = ''; s.c = ''; s.t = ''; }); dropCarry(); saveSessionSoon(); buildSets(); updateCounts(); };
  const rs = restOf(e);
  const rest = el('button','btn ghost sm'); rest.type = 'button'; rest.innerHTML = svgI(ICON.timer); rest.append('Repos ' + fmtDur(rs));
  rest.title = 'Lancer le minuteur de repos'; rest.onclick = () => startTimer(rs, e.nom);
  foot.append(add, wipe, rest, el('span','sp'));
  const pw = el('div','painw'); pw.append(el('span','eyebrow','Douleur'));
  const hint = el('div','phint'); hint.hidden = true;
  const showHint = () => { const v = it.douleur; hint.hidden = !(v != null && v > 3); hint.className = 'phint' + (v >= 6 ? ' crit' : '');
    hint.innerHTML = svgI(ICON.warn); hint.append(el('span', null, 'Au-delà de 3/10 pendant l’exercice : allège la charge ou l’amplitude.')); };
  pw.append(painScale(() => it.douleur, v => { it.douleur = v; saveSessionSoon(); updateCounts(); }, { label:'Douleur ' + e.nom, after:showHint }));
  foot.append(pw, hint); showHint();
  box.append(foot);
  return box;
}

/* ================= carte musculaire ================= */
/* Silhouette stylisée vue de face et de dos (repère 200 × 400 par vue).
   Chaque muscle est décrit pour le côté gauche puis reflété. */
const BODY = {
  base:{
    front:['M100 12C87 12 79 22 79 35C79 48 88 57 100 57Z', 'M40 214C33 216 31 230 35 240C38 246 46 245 48 238C50 230 49 220 46 214Z',
           'M70 290C70 284 90 284 91 290C92 298 90 304 81 305C72 305 69 298 70 290Z', 'M68 378C66 386 70 392 80 392C88 392 90 386 87 378Z'],
    back:['M100 12C87 12 79 22 79 35C79 48 88 57 100 57Z', 'M40 214C33 216 31 230 35 240C38 246 46 245 48 238C50 230 49 220 46 214Z',
          'M70 292C70 286 90 286 91 292C92 300 90 304 81 305C72 305 69 299 70 292Z', 'M70 368C68 378 70 390 80 390C88 390 90 380 87 368Z'],
  },
  front:{
    neck:['M90 54L100 56L100 68L92 66Z'],
    traps:['M90 58C86 64 80 69 72 72L92 74L92 66Z'],
    delts_front:['M72 74C61 73 51 81 48 98L57 101C59 91 64 85 72 82Z'],
    chest:['M98 78L98 118C86 124 70 120 61 108C59 96 63 87 75 80Z'],
    biceps:['M49 104C45 117 45 132 49 147L58 147C60 132 61 117 59 104Z'],
    forearms:['M48 151C40 168 36 188 35 210L46 212C50 192 56 171 59 151Z'],
    abs:['M98 123L86 125C84 145 84 166 88 186L98 189Z'],
    obliques:['M83 125L65 115C64 138 68 160 75 178L86 186C82 166 82 145 83 125Z'],
    hipflex:['M98 193L88 190L76 182C78 195 84 205 93 212L98 214Z'],
    quads:['M74 194C65 219 64 251 68 284L91 285C94 258 94 231 92 215C85 209 79 202 74 194Z'],
    adductors:['M94 216C96 232 96 249 93 266L98 260L98 217Z'],
    tibialis:['M73 308C69 330 69 352 73 374L80 374C80 352 81 330 81 308Z'],
    calves:['M84 309C91 325 91 346 86 368L82 368C83 347 83 327 83 309Z'],
  },
  back:{
    neck:['M90 54L100 56L100 64L92 63Z'],
    traps:['M100 58L91 60C86 67 79 71 70 74C82 80 92 92 100 118Z'],
    delts_rear:['M69 75C58 74 50 82 47 98L57 101C59 91 63 85 71 81Z'],
    upperback:['M72 81C66 89 64 99 66 110C77 107 87 106 96 108C92 96 84 87 72 81Z'],
    lats:['M66 113C66 133 72 151 84 168L96 158C96 140 96 125 96 111C86 109 76 110 66 113Z'],
    lowerback:['M100 138L97 140L97 160L86 172C87 180 92 186 100 189Z'],
    triceps:['M49 104C45 117 45 132 49 147L58 147C60 132 61 117 59 104Z'],
    forearms:['M48 151C40 168 36 188 35 210L46 212C50 192 56 171 59 151Z'],
    abductors:['M85 184C75 181 68 187 66 199C71 194 77 191 86 190Z'],
    glutes:['M98 193L87 191C74 193 67 204 68 219C74 229 88 231 98 227Z'],
    hamstrings:['M70 224C66 248 68 269 72 290L91 290C94 268 94 247 94 230C86 233 76 231 70 224Z'],
    adductors:['M95 230C96 245 96 256 94 267L98 262L98 230Z'],
    calves:['M72 307C66 327 68 347 76 366L87 366C93 347 93 327 86 307Z'],
  },
};
/* p : muscles principaux, s : secondaires. Avec `weights` (muscle → 0..1),
   la carte devient une carte de fréquence : plus c'est foncé, plus c'est travaillé. */
function bodyMap(p, s, opts){
  opts = opts || {};
  const P = new Set(p || []), S = new Set(s || []), W = opts.weights || null;
  const fill = k => {
    if (W){ const w = W[k] || 0; return w ? `color-mix(in srgb,var(--mus-1) ${Math.round(25 + w * 75)}%,var(--body-m))` : 'var(--body-m)'; }
    return P.has(k) ? 'var(--mus-1)' : S.has(k) ? 'var(--mus-2)' : 'var(--body-m)';
  };
  const view = (name, dx) => {
    const half = side => {
      let out = BODY.base[name].map(d => `<path d="${d}" fill="var(--body-base)"/>`).join('');
      for (const k in BODY[name]) BODY[name][k].forEach(d => {
        out += `<path d="${d}" fill="${fill(k)}" data-m="${k}"><title>${(CAT.muscles || {})[k] || k}</title></path>`; });
      return out;
    };
    return `<g transform="translate(${dx} 0)"><g>${half()}</g><g transform="translate(200 0) scale(-1 1)">${half()}</g>`
      + (opts.labels === false ? '' : `<text x="100" y="412" text-anchor="middle" fill="var(--ink-3)" font-size="12" font-family="Instrument Sans, sans-serif" letter-spacing="1.5">${name === 'front' ? 'FACE' : 'DOS'}</text>`) + '</g>';
  };
  const h = opts.labels === false ? 400 : 420;
  return `<svg class="body" viewBox="0 0 410 ${h}" role="img" aria-label="${opts.aria || 'Carte des muscles sollicités'}" stroke="var(--surface)" stroke-width="1.6" stroke-linejoin="round">${view('front', 0)}${view('back', 210)}</svg>`;
}
const musLabel = k => (CAT.muscles || {})[k] || k;
const musOf = e => (e && e.mus) || { p:[], s:[] };



/* ================= PLANNING ================= */
function renderPlan(){
  const r = $('#p-plan'); r.innerHTML = '';
  const ph = el('div','ph'); const t = el('div'); t.append(el('span','eyebrow','Semaine type'), el('h1', null, 'Planning')); ph.append(t); r.append(ph);
  const intro = el('p', null, 'Associe un ou plusieurs programmes à chaque jour. Ils sont proposés automatiquement dans la séance du jour, dans l’ordre imposé : rééducation, mobilité, proprioception, puis musculation.');
  intro.style.cssText = 'margin:-4px 0 16px;color:var(--ink-2);font-size:14px;max-width:68ch'; r.append(intro);

  const ws = weekStart(new Date());
  const doneSet = new Set(sessions.filter(s => s.done).map(s => s.date));
  const active = DAYS.filter(([k]) => ((planning[k] || {}).progs || []).length).length;
  const reeducDays = DAYS.filter(([k]) => ((planning[k] || {}).progs || []).some(s => (PBY[s.prog] || {}).cat === 'Rééducation')).length;
  const doneWeek = DAYS.filter((_, i) => { const d = new Date(ws); d.setDate(d.getDate()+i); return doneSet.has(iso(d)); }).length;
  const sum = el('div','wsum');
  [['Jours d’entraînement', active, '/ 7'], ['Jours de rééducation', reeducDays, '/ 7'], ['Faites cette semaine', doneWeek, '/ ' + active]].forEach(([k, v, u]) => {
    const c = el('div','card stat'); c.append(el('div','k',k)); const vv = el('div','v', String(v)); vv.append(el('span','u',u)); c.append(vv); sum.append(c); });
  r.append(sum);

  const sh = el('div','sh'); sh.append(el('h2', null, 'Cette semaine')); sh.append(el('span','hint', weekLbl(new Date()))); r.append(sh);
  const wk = el('div','week'); const tk = iso(new Date());
  DAYS.forEach(([k, label], i) => {
    const date = new Date(ws); date.setDate(date.getDate()+i);
    const d = el('div','card day' + (iso(date) === tk ? ' today' : ''));
    const left = el('div'); left.append(el('div','dn', label));
    const dd = el('div','dd'); dd.append(document.createTextNode(date.toLocaleDateString('fr-FR',{ day:'numeric', month:'short' })));
    if (iso(date) === tk) dd.append(el('span', null, '· aujourd’hui'));
    if (doneSet.has(iso(date))){ const ok = el('span','ok','✓ fait'); dd.append(ok); }
    left.append(dd);
    const slots = el('div','slots'); const cur = (planning[k] && planning[k].progs) || [];
    if (!cur.length) slots.append(el('span','none','Repos'));
    sortSlots(cur).forEach(sl => { const p = PBY[sl.prog]; if (p) slots.append(catChip(p, slotLabel(sl))); });
    const b = el('button','btn ghost sm','Modifier'); b.type = 'button';
    b.onclick = () => programPicker({ eyebrow:label, title:'Programmes du jour', current:cur, onOk:progs => {
      planning[k] = { progs }; store.write('config/planning', { days:planning }); renderPlan(); toast(label + ' mis à jour');
      if (k === dayKey(new Date()) && session && !session.done && iso(viewDate) === iso(new Date()) && !session.items.some(i => i.sets.some(hasVal))){
        session.slots = progs.map(s => ({...s})); syncItems(); if (isStored(session)) saveSessionSoon(); }
    } });
    d.append(left, slots, b); wk.append(d);
  });
  r.append(wk);
}

/* ================= BIBLIOTHÈQUE ================= */
let libF = { prog:'', sem:'', q:'', cat:'' };
function renderLib(){
  const r = $('#p-lib'); r.innerHTML = '';
  const visible = PROGS;
  const ph = el('div','ph'); const t = el('div'); t.append(el('span','eyebrow', EXOS.filter(e => PBY[e.prog]).length + ' exercices · ' + PROGS.length + ' programmes'), el('h1', null, 'Bibliothèque')); ph.append(t); r.append(ph);

  const cs = el('div','catseg');
  [['', 'Tout']].concat(allCats().map(c => [c, c])).forEach(([v, l]) => {
    const b = el('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(libF.cat === v));
    if (v){ const d = el('span','dot'); d.style.background = `var(${CAT_VAR[v] || '--ink-3'})`; b.append(d); }
    b.append(l); b.onclick = () => { libF.cat = v; if (libF.prog && PBY[libF.prog].cat !== v && v) libF.prog = ''; libF.sem = ''; renderLib(); };
    cs.append(b);
  });
  r.append(cs);

  if (!libF.prog){
    const g = el('div','pgrid');
    visible.filter(p => !libF.cat || p.cat === libF.cat).forEach(p => {
      const c = el('button','card pcard'); c.type = 'button';
      const pz = el('div','pz'); const dt = el('i'); dt.style.background = `var(${CAT_VAR[p.cat] || '--ink-3'})`; pz.append(dt, document.createTextNode(p.cat + (p.zone ? ' · ' + p.zone : '')));
      c.append(pz, el('div','pn', p.label));
      c.append(el('div','pm', exCount(p.id) + ' exercices' + (p.sems && p.sems.length > 1 ? ' · ' + p.sems.length + ' semaines' : '') + (p.blocs && p.blocs.length ? ' · blocs A/B/C' : '')));
      c.onclick = () => { libF.prog = p.id; libF.sem = ''; renderLib(); };
      g.append(c);
    });
    r.append(g);
  }

  const f = el('div','filters');
  const sp = el('select','f'); sp.id = 'libProg'; sp.setAttribute('aria-label','Programme');
  const a0 = el('option', null, 'Tous les programmes'); a0.value = ''; sp.append(a0);
  PROGS.filter(p => !libF.cat || p.cat === libF.cat).forEach(p => { const o = el('option', null, p.label); o.value = p.id; sp.append(o); });
  sp.value = libF.prog; sp.onchange = () => { libF.prog = sp.value; libF.sem = ''; renderLib(); };
  const ss = el('select','f'); ss.id = 'libSem'; ss.setAttribute('aria-label','Semaine');
  const b0 = el('option', null, 'Toutes les semaines'); b0.value = ''; ss.append(b0);
  const sems = [...new Set(EXOS.filter(e => PBY[e.prog] && (!libF.prog || e.prog === libF.prog) && (!libF.cat || PBY[e.prog].cat === libF.cat)).map(e => e.sem).filter(s => s != null))].sort((a, b) => a - b);
  sems.forEach(s => { const o = el('option', null, 'Semaine ' + s); o.value = s; ss.append(o); });
  ss.value = libF.sem; ss.disabled = !sems.length; ss.onchange = () => { libF.sem = ss.value; renderList(); };
  const q = el('input','f'); q.type = 'search'; q.id = 'libQ'; q.placeholder = 'Rechercher un exercice, une cible…'; q.value = libF.q; q.setAttribute('aria-label','Rechercher');
  q.oninput = () => { libF.q = q.value; renderList(); };
  f.append(q, sp, ss); r.append(f);

  if (libF.prog){
    const p = PBY[libF.prog];
    const hd = el('div','sh'); hd.style.marginTop = '6px';
    const back = el('button','btn ghost sm'); back.type = 'button'; back.innerHTML = svgI(ICON.left); back.append('Tous les programmes'); back.onclick = () => { libF.prog = ''; libF.sem = ''; renderLib(); };
    const h2 = el('h2', null, p.label); hd.append(back, h2); r.append(hd);
    const info = el('div','stack'); info.style.marginBottom = '12px';
    (p.meta || []).forEach(txt => { const warn = /^À ÉVITER|ATTENTION/i.test(txt); const b = el('div','banner ' + (warn ? 'warn' : 'info')); b.innerHTML = svgI(warn ? ICON.warn : ICON.info); b.append(el('span', null, txt)); info.append(b); });
    if (p.blocs && p.blocs.length){ const c = el('div','card'); c.style.padding = '12px 14px'; c.append(el('div','eyebrow','Progression par blocs')); const bl = blocList(p.blocs); bl.style.marginTop = '8px'; c.append(bl); info.append(c); }
    if (info.children.length) r.append(info);
  }
  const count = el('div','eyebrow'); count.style.margin = '4px 2px 8px'; r.append(count);
  const list = el('div','card'); r.append(list);
  renderList();

  function renderList(){
    list.innerHTML = '';
    const needle = libF.q.trim().toLowerCase();
    const rows = EXOS.filter(e => PBY[e.prog] && (!libF.cat || PBY[e.prog].cat === libF.cat) && (!libF.prog || e.prog === libF.prog) && (!libF.sem || String(e.sem) === String(libF.sem)) &&
      (!needle || [e.nom, e.desc, e.cible, e.groupe, PBY[e.prog].label].some(x => (x || '').toLowerCase().includes(needle))))
      .sort((a, b) => bySeq(a.prog, b.prog) || (a.sem || 0) - (b.sem || 0) || (a.ord || 0) - (b.ord || 0));
    count.textContent = rows.length + ' exercice' + (rows.length > 1 ? 's' : '');
    if (!rows.length){ const e2 = el('div','empty'); e2.append(el('strong', null, 'Aucun résultat')); e2.append(document.createTextNode('Essaie un autre mot ou enlève un filtre.')); list.append(e2); return; }
    rows.forEach(e => {
      const p = PBY[e.prog]; const row = el('div','lib-row');
      const left = el('div'); left.style.minWidth = '0';
      const nm = el('button','t tlink', e.nom); nm.type = 'button'; nm.onclick = () => openExercise(e); left.append(nm); const ins = instrList(e); if (ins) left.append(ins);
      const m = el('div','m'); if (!libF.prog) m.append(catChip(p));
      if (e.sem != null) m.append(el('span','chip', 'Semaine ' + e.sem));
      if (e.ord != null && p.cat === 'Rééducation') m.append(el('span','chip', 'Item ' + e.ord));
      if (e.cible) m.append(el('span','chip line', e.cible));
      if (e.groupe) m.append(el('span','chip line', e.groupe));
      if (e.seance) m.append(el('span','chip', 'Séance ' + e.seance));
      left.append(m);
      const right = el('div','r'); right.append(el('div','presc', prescOf(e)));
      if (e.url){ const a = el('a','vid'); a.href = e.url; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = svgI(ICON.play); a.append('Vidéo'); a.style.fontSize = '12.5px'; right.append(a); }
      const th = el('button','thumb'); th.type = 'button'; th.innerHTML = bodyMap(musOf(e).p, musOf(e).s, { labels:false }); th.setAttribute('aria-label','Fiche et muscles : ' + e.nom); th.onclick = () => openExercise(e);
      row.append(th, left, right); list.append(row);
    });
  }
}

/* ================= graphiques ================= */
const NS = 'http://www.w3.org/2000/svg';
function svgEl(t, a){ const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; }
/* Sur téléphone, un repère plus étroit garde des libellés lisibles. */
const chartW = () => window.innerWidth < 560 ? 360 : 520;
/* ================= muscles travaillés =================
   Séries réellement faites (js/stats.js) sur les 7 derniers jours, comparées aux 7 jours d'avant.
   Échelle FIXE de 0 à MUS_SCALE séries : une barre ne grandit que si le volume grandit, quel que soit l'autre muscle.
   Repère de MUS_TARGET séries par semaine (Schoenfeld, Ogborn et Krieger, 2017, méta-analyse dose-réponse sur l'hypertrophie),
   jamais affiché sur les zones en rééducation : les muscles principaux des exercices thérapeutiques, où c'est le plan qui décide. */
const MUS_SCALE = 24, MUS_TARGET = 10, MUS_CATS = ['Rééducation', 'Mobilité', 'Musculation', 'Proprioception'];
let musOpen = null;
const rehabZones = () => new Set(EXOS.filter(e => (PBY[e.prog] || {}).cat === 'Rééducation' && e.groupe === 'Thérapeutique').flatMap(e => musOf(e).p));
function musclesCard(today){
  const c = chartCard('Muscles travaillés', 'Séries réellement faites ces 7 derniers jours. Muscle principal = 1 série, en soutien = ½. Touche un muscle pour voir les exercices.');
  c.classList.add('wide');
  const cur = Stats.muscles(Stats.lastDays(sessions, today, 7)), prev = Stats.muscles(Stats.between(sessions, Stats.addDays(today, -13), Stats.addDays(today, -7)));
  const order = Object.keys(CAT.muscles || {}), zones = rehabZones();
  const keys = order.filter(k => (cur[k] || prev[k])).concat(Object.keys(cur).filter(k => !order.includes(k)));
  if (!Object.keys(cur).length && !Object.keys(prev).length) return noData(c, 'Termine une séance pour voir les muscles travaillés.');
  const lg = el('div','mus-lg');
  MUS_CATS.filter(k => keys.some(m => cur[m] && cur[m].byCat[k])).forEach(k => { const s = el('span'); const i = el('i'); i.style.background = `var(${CAT_VAR[k]})`; s.append(i, k); lg.append(s); });
  const sp = el('span'); sp.append(el('i','mk-prev'), '7 jours d’avant'); lg.append(sp);
  const st = el('span'); st.append(el('i','mk-tgt'), 'repère ' + MUS_TARGET + ' séries'); lg.append(st);
  c.append(lg);
  const list = el('div','mus-list');
  const pct = v => Math.min(v, MUS_SCALE) / MUS_SCALE * 100, r1 = v => fmtN(Math.round(v * 10) / 10);
  keys.forEach(k => {
    const o = cur[k] || { total:0, byCat:{}, ex:{} }, p = prev[k] ? prev[k].total : 0, zone = zones.has(k), d = Math.round((o.total - p) * 10) / 10;
    const row = el('button','mus-row'); row.type = 'button'; row.setAttribute('aria-expanded', String(musOpen === k));
    const tr = el('span','mus-tr');
    MUS_CATS.concat(Object.keys(o.byCat).filter(x => !MUS_CATS.includes(x))).forEach(cat => { const v = o.byCat[cat]; if (!v) return; const i = el('i'); i.style.width = pct(v) + '%'; i.style.background = `var(${CAT_VAR[cat] || '--ink-3'})`; tr.append(i); });
    if (p){ const m = el('span','mk-prev'); m.style.left = pct(p) + '%'; tr.append(m); }
    if (!zone){ const t = el('span','mk-tgt'); t.style.left = pct(MUS_TARGET) + '%'; tr.append(t); }
    const val = el('span','mus-v'); val.append(el('b', null, r1(o.total)));
    if (p || o.total) val.append(el('small', null, d > 0 ? '+' + r1(d) : d < 0 ? '−' + r1(-d) : '='));
    row.append(el('span','mus-n', musLabel(k)), tr, val);
    row.onclick = () => { musOpen = musOpen === k ? null : k; renderHist(); };
    list.append(row);
    if (musOpen === k){
      const det = el('div','mus-det');
      const ex = Object.entries(o.ex).sort((a, b) => b[1] - a[1]);
      if (!ex.length) det.append(el('div', null, 'Rien ces 7 derniers jours (' + r1(p) + ' les 7 jours d’avant).'));
      ex.forEach(([key, v]) => { const [id, a] = key.split('#'), e = EBY[id]; const line = el('div'); line.append(el('span', null, e ? exView(e, a != null ? +a : null).nom : id), el('b', null, r1(v) + (v > 1 ? ' séries' : ' série'))); det.append(line); });
      if (zone) det.append(el('p', null, 'Zone en rééducation : pas de repère de volume, c’est ton plan qui le fixe.'));
      list.append(det);
    }
  });
  c.append(list);
  const scale = el('div','mus-scale'), ax = el('div'); ax.append(el('span', null, '0'), el('span', null, String(MUS_SCALE / 2)), el('span', null, String(MUS_SCALE))); scale.append(ax); c.append(scale);
  const rest = order.filter(k => !keys.includes(k));
  if (rest.length) c.append(el('p','mus-rest', 'Pas travaillés sur 14 jours : ' + rest.map(musLabel).join(', ') + '.'));
  return c;
}
function chartCard(title, cap){ const c = el('div','card chart'); c.append(el('h3', null, title), el('div','cap', cap)); return c; }
function noData(c, txt){ const e = el('div','empty'); e.style.padding = '26px 8px'; e.append(document.createTextNode(txt || 'Les données apparaîtront après ta première séance terminée.')); c.append(e); return c; }
/* Maximum d'axe divisible en 4 graduations rondes (1, 2, 5 × 10^n). */
function niceMax(v){ if (v <= 0) return 4; const raw = v / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p * 4; }
function barChart(card, data, opts){
  opts = opts || {};
  const W = chartW(), H = 200, ml = 34, mr = 8, mt = 12, mb = 26, iw = W - ml - mr, ih = H - mt - mb;
  const max = niceMax(Math.max(opts.min || 1, ...data.map(d => d.v)));
  const s = svgEl('svg', { viewBox:`0 0 ${W} ${H}`, role:'img', 'aria-label':card.querySelector('h3').textContent });
  for (let i = 0; i <= 4; i++){ const v = max * i / 4, y = mt + ih - ih * i / 4;
    s.append(svgEl('line', { x1:ml, x2:W-mr, y1:y, y2:y, stroke:'var(--line)', 'stroke-width':1, 'stroke-dasharray': i ? '2 3' : '' }));
    const tx = svgEl('text', { x:ml-7, y:y+3.5, 'text-anchor':'end', fill:'var(--ink-3)', 'font-size':10, 'font-family':'Instrument Sans, sans-serif' }); tx.textContent = Math.round(v * 10) / 10; s.append(tx); }
  const slot = iw / data.length, bw = Math.max(6, Math.min(30, slot - 8));
  data.forEach((d, i) => {
    const x = ml + slot * (i + .5) - bw / 2, bh = d.v / max * ih, last = i === data.length - 1;
    const g = svgEl('g', {});
    g.append(svgEl('rect', { x, y:mt+ih-bh, width:bw, height:Math.max(bh, d.v > 0 ? 2 : 0), rx:4, fill:'var(--accent)', opacity: last ? 1 : .55 }));
    g.append(svgEl('rect', { x:ml + slot * i, y:mt, width:slot, height:ih, fill:'transparent' }));
    g.addEventListener('pointerenter', ev => showTip(card, ev, `${d.l} · ${d.v}${opts.unit || ''}`)); g.addEventListener('pointerleave', () => hideTip(card));
    s.append(g);
    if (d.v > 0 && data.length <= 12){ const vt = svgEl('text', { x:x + bw/2, y:mt+ih-bh-5, 'text-anchor':'middle', fill:'var(--ink-2)', 'font-size':10, 'font-family':'Instrument Sans, sans-serif' }); vt.textContent = d.v; s.append(vt); }
    const t = svgEl('text', { x:ml + slot * (i + .5), y:H-8, 'text-anchor':'middle', fill: last ? 'var(--ink)' : 'var(--ink-3)', 'font-size':10, 'font-family':'Instrument Sans, sans-serif' }); t.textContent = d.s || d.l; s.append(t);
  });
  card.append(s); addTip(card); return card;
}
function lineChart(card, data, opts){
  opts = opts || {};
  const W = chartW(), H = 200, ml = 34, mr = 14, mt = 18, mb = 26, iw = W - ml - mr, ih = H - mt - mb;
  const vals = data.map(d => d.v);
  const max = opts.max != null ? opts.max : niceMax(Math.max(1, ...vals)), min = opts.min != null ? opts.min : 0;
  const X = i => data.length === 1 ? ml + iw / 2 : ml + iw * i / (data.length - 1);
  const Y = v => mt + ih - (v - min) / (max - min || 1) * ih;
  const s = svgEl('svg', { viewBox:`0 0 ${W} ${H}`, role:'img', 'aria-label':card.querySelector('h3').textContent });
  if (opts.band){ s.append(svgEl('rect', { x:ml, y:Y(opts.band[1]), width:iw, height:Y(opts.band[0]) - Y(opts.band[1]), fill:'var(--ok)', opacity:.08 }));
    const bt = svgEl('text', { x:W-mr, y:Y(opts.band[1]) - 4, 'text-anchor':'end', fill:'var(--ok)', 'font-size':9.5, 'font-family':'Instrument Sans, sans-serif' }); bt.textContent = opts.bandLabel || ''; s.append(bt); }
  for (let i = 0; i <= 4; i++){ const v = min + (max - min) * i / 4, y = Y(v);
    s.append(svgEl('line', { x1:ml, x2:W-mr, y1:y, y2:y, stroke:'var(--line)', 'stroke-width':1, 'stroke-dasharray': i ? '2 3' : '' }));
    const t = svgEl('text', { x:ml-7, y:y+3.5, 'text-anchor':'end', fill:'var(--ink-3)', 'font-size':10, 'font-family':'Instrument Sans, sans-serif' }); t.textContent = Math.round(v * 10) / 10; s.append(t); }
  const d = data.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  s.append(svgEl('path', { d: d + ` L${X(data.length-1).toFixed(1)},${mt+ih} L${X(0).toFixed(1)},${mt+ih} Z`, fill:'var(--accent)', opacity:.1 }));
  s.append(svgEl('path', { d, fill:'none', stroke:'var(--accent)', 'stroke-width':2.2, 'stroke-linejoin':'round', 'stroke-linecap':'round' }));
  const every = Math.ceil(data.length / 6);
  data.forEach((p, i) => {
    const last = i === data.length - 1;
    s.append(svgEl('circle', { cx:X(i), cy:Y(p.v), r:last ? 5 : 3, fill:last ? 'var(--accent)' : 'var(--surface)', stroke:'var(--accent)', 'stroke-width':2 }));
    const hw = data.length > 1 ? iw / (data.length - 1) / 2 : iw / 2;
    const hit = svgEl('rect', { x:X(i)-hw, y:mt, width:hw*2, height:ih, fill:'transparent' });
    hit.addEventListener('pointerenter', ev => showTip(card, ev, `${p.l} · ${p.v}${opts.unit || ''}`)); hit.addEventListener('pointerleave', () => hideTip(card)); s.append(hit);
    if (i % every === 0 || last){ const t = svgEl('text', { x:X(i), y:H-8, 'text-anchor': data.length === 1 ? 'middle' : i === 0 ? 'start' : last ? 'end' : 'middle', fill:'var(--ink-3)', 'font-size':10, 'font-family':'Instrument Sans, sans-serif' }); t.textContent = p.s || p.l; s.append(t); }
  });
  const lp = data[data.length-1];
  const lbl = svgEl('text', { x:X(data.length-1) - (data.length > 1 ? 0 : -8), y:Y(lp.v) - 11, 'text-anchor': data.length > 1 ? 'end' : 'start', fill:'var(--ink)', 'font-size':12, 'font-weight':600, 'font-family':'Instrument Sans, sans-serif' });
  lbl.textContent = lp.v + (opts.unit || ''); s.append(lbl);
  card.append(s); addTip(card); return card;
}
function addTip(card){ if (!card.querySelector('.tip')) card.append(el('div','tip')); }
function showTip(card, ev, text){ const t = card.querySelector('.tip'); if (!t) return; const r = card.getBoundingClientRect();
  t.textContent = text; t.style.opacity = '1'; t.style.left = Math.min(Math.max(8, ev.clientX - r.left - 50), r.width - 150) + 'px'; t.style.top = Math.max(4, ev.clientY - r.top - 36) + 'px'; }
function hideTip(card){ const t = card.querySelector('.tip'); if (t) t.style.opacity = '0'; }

/* ================= HISTORIQUE ================= */
let histEx = '', histMetric = 'c';
const nSeries = s => Stats.session(s).series;
/* Séances passées commencées (au moins un exercice coché) mais jamais clôturées avec « Terminer la séance ».
   Elles n'apparaissent ni dans l'historique ni dans les records : on les liste, et on peut toutes les clôturer d'un coup. */
const pendingSessions = () => { const today = iso(new Date());
  return sessions.filter(s => s && !s.done && s.date < today && Array.isArray(s.items) && s.items.some(i => i.done || (i.sets || []).some(x => x && x.ok))).sort((a, b) => a.date < b.date ? 1 : -1); };
function pendingCard(r){
  const list = pendingSessions(); if (!list.length) return;
  const c = el('div','card'); c.style.cssText = 'margin-bottom:14px;padding:14px 16px';
  const b = el('div','banner warn'); b.innerHTML = svgI(ICON.warn);
  b.append(el('span', null, list.length + (list.length > 1 ? ' séances commencées ne sont pas clôturées.' : ' séance commencée n’est pas clôturée.') + ' Elles ne comptent pas dans l’historique ni dans les records.'));
  c.append(b);
  const ul = el('div'); ul.style.cssText = 'display:grid;gap:6px;margin:12px 0';
  list.forEach(s => {
    const items = s.items.filter(i => EBY[i.exId]), n = items.filter(i => i.done).length;
    const progs = sortSlots(s.slots || []).map(sl => (PBY[sl.prog] || {}).label).filter(Boolean).join(', ');
    const row = el('button','opt'); row.type = 'button'; row.style.cssText = 'width:100%;text-align:left;background:var(--surface);font:inherit;color:inherit;margin:0';
    const d = el('div'); d.append(el('div','t', cap1(fmtLong(parseISO(s.date)))), el('div','m', n + ' / ' + items.length + ' exercices cochés' + (progs ? ' · ' + progs : '')));
    row.append(d); row.onclick = () => { viewDate = parseISO(s.date); go('sess'); loadSession(); };
    ul.append(row);
  });
  c.append(ul);
  const all = el('button','btn sm'); all.type = 'button'; all.innerHTML = svgI(ICON.check); all.append(list.length > 1 ? 'Clôturer les ' + list.length + ' séances' : 'Clôturer la séance');
  all.onclick = () => {
    if (list.length > 1 && !confirm('Clôturer ces ' + list.length + ' séances telles quelles ? Elles passeront dans l’historique et les records.')) return;
    flushSave();
    list.forEach(s => { s.done = true; commitSession(s); });
    toast(list.length + ' séance' + (list.length > 1 ? 's clôturées' : ' clôturée'));
    renderHist();
    if (typeof ghCfg === 'function' && ghCfg()) ghPush();   // garde les autres appareils à jour sans attendre la disquette
  };
  c.append(all);
  r.append(c);
}
function renderHist(){
  const r = $('#p-hist'); r.innerHTML = '';
  const done = sessions.filter(s => s.done).sort((a, b) => a.date < b.date ? 1 : -1);
  const ph = el('div','ph'); const t = el('div'); t.append(el('span','eyebrow', done.length + ' séance' + (done.length > 1 ? 's' : '') + ' terminée' + (done.length > 1 ? 's' : '')), el('h1', null, 'Historique')); ph.append(t); r.append(ph);

  pendingCard(r);
  const rb = el('button','btn ghost sm'); rb.type = 'button'; rb.innerHTML = svgI(ICON.info); rb.append('Bilan pour le kiné'); rb.style.marginBottom = '14px'; rb.onclick = () => openReport(); r.append(rb);

  const today = iso(new Date());
  const thisMonth = Stats.between(sessions, today.slice(0, 8) + '01', today);
  const last7 = Stats.lastDays(sessions, today, 7);
  const p7 = Stats.pain24(last7);
  const avgPain = p7.n ? p7.avg.toFixed(1).replace('.', ',') : '–';
  let streak = 0; { const set = new Set(done.map(s => s.date)); const d = new Date(); if (!set.has(iso(d))) d.setDate(d.getDate()-1); while (set.has(iso(d))){ streak++; d.setDate(d.getDate()-1); } }
  const st = el('div','stats');
  const mk = (k, v, u) => { const c = el('div','card stat'); c.append(el('div','k', k)); const vv = el('div','v', String(v)); if (u) vv.append(el('span','u', u)); c.append(vv); return c; };
  st.append(mk('Séances ce mois', thisMonth.length), mk('Séries ce mois', thisMonth.reduce((a, s) => a + nSeries(s), 0)), mk('Douleur 24 h · 7 j', avgPain, '/10'), mk('Série en cours', streak, streak > 1 ? 'jours' : 'jour'));
  r.append(st);

  const ch = el('div','charts');
  ch.append(musclesCard(today));
  const weeks = Stats.weekly(sessions, today, 10).map(w => ({ l:w.week.replace('-',' '), s:'S' + w.week.slice(-2), v:w.sessions, sets:w.series }));
  const c1 = chartCard('Séances par semaine', 'Régularité sur les 10 dernières semaines.'); done.length ? barChart(c1, weeks, { min:3, unit:' séance(s)' }) : noData(c1); ch.append(c1);
  const c2 = chartCard('Volume hebdomadaire', 'Séries renseignées par semaine.'); done.length ? barChart(c2, weeks.map(w => ({ l:w.l, s:w.s, v:w.sets })), { min:10, unit:' séries' }) : noData(c2); ch.append(c2);

  const c3 = chartCard('Douleur à 24 h', 'Échelle 0-10 relevée en fin de séance. La zone verte (0-3) est acceptable ; la tendance compte plus que le point.');
  const pd = done.slice().reverse().filter(s => s.douleur24 != null).slice(-15).map(s => ({ l:fmtShort(s.date), s:fmtShort(s.date).slice(0,5), v:s.douleur24 }));
  pd.length ? lineChart(c3, pd, { max:10, min:0, unit:'/10', band:[0,3], bandLabel:'zone acceptable' }) : noData(c3, 'Note ta douleur à 24 h dans le bilan de séance pour suivre sa tendance.'); ch.append(c3);

  const c4 = chartCard('Progression par exercice', 'Valeur maximale relevée, séance après séance : c’est la charge qui progresse, pas le mouvement.');
  const MET = { c:['Charge', ' kg'], t:['Tenue', ' s'], r:['Reps', ''] };
  const series = { c:Stats.progression(sessions, 'c'), t:Stats.progression(sessions, 't'), r:Stats.progression(sessions, 'r') };
  // Clé = id de l'exercice, suivie de « #0 » / « #1 » pour la variante A / B.
  const kEx = k => EBY[k.split('#')[0]], kName = k => { const e = kEx(k), a = k.split('#')[1], va = variantsOf(e); return va && a != null ? va[+a].nom : e.nom; };
  const avail = k => Object.keys(series[k]).filter(id => series[k][id].length >= 2 && kEx(id) && series[k][id].some(p => p.v > 0));
  if (!avail(histMetric).length) histMetric = ['c','t','r'].find(k => avail(k).length) || 'c';
  const ids = avail(histMetric).sort((a, b) => bySeq(kEx(a).prog, kEx(b).prog) || kName(a).localeCompare(kName(b)));
  if (ids.length){
    const ctl = el('div','ctl');
    const seg = el('div','seg');
    ['c','t','r'].forEach(k => { const b = el('button', null, MET[k][0]); b.type = 'button'; b.setAttribute('aria-pressed', String(k === histMetric)); b.disabled = !avail(k).length;
      if (b.disabled) b.style.opacity = '.4'; b.onclick = () => { histMetric = k; renderHist(); }; seg.append(b); });
    const sel = el('select'); sel.id = 'histEx'; sel.setAttribute('aria-label','Exercice');
    ids.forEach(k => { const id = k.split('#')[0]; const o = el('option', null, kName(k) + ' · ' + (sharedHist(id) ? 'toutes séances' : (PBY[kEx(k).prog] || {}).label)); o.value = k; sel.append(o); });
    if (!ids.includes(histEx)) histEx = ids[0]; sel.value = histEx; sel.onchange = () => { histEx = sel.value; renderHist(); };
    ctl.append(seg, sel); c4.append(ctl);
    const pts = series[histMetric][histEx].sort((a, b) => a.date < b.date ? -1 : 1).slice(-15).map(p => ({ l:fmtShort(p.date), s:fmtShort(p.date).slice(0,5), v:p.v }));
    lineChart(c4, pts, { unit:MET[histMetric][1] });
  } else noData(c4, 'Renseigne une charge, une tenue ou des répétitions sur au moins deux séances terminées pour voir leur progression.');
  ch.append(c4);

  const c5 = chartCard('Calendrier', 'Les 12 dernières semaines, une colonne par semaine.');
  const hw = el('div','heatw'); const lab = el('div','heat-l'); ['Lun','','Mer','','Ven','','Dim'].forEach(x => lab.append(el('span', null, x))); hw.append(lab);
  const heat = el('div','heat'); const doneD = new Set(done.map(s => s.date)), startD = new Set(sessions.filter(s => !s.done && s.items.some(i => i.done || i.sets.some(hasVal))).map(s => s.date));
  const h0 = weekStart(new Date()); h0.setDate(h0.getDate() - 77);
  for (let i = 0; i < 84; i++){ const d = new Date(h0); d.setDate(d.getDate()+i); const k = iso(d); const c = el('span', doneD.has(k) ? 'h2' : startD.has(k) ? 'h1' : '');
    if (k === iso(new Date())) c.classList.add('tdy'); c.title = fmtShort(k) + (doneD.has(k) ? ' · terminée' : startD.has(k) ? ' · commencée' : ''); if (d > new Date()) c.style.opacity = '.35'; heat.append(c); }
  hw.append(heat); c5.append(hw);
  const key = el('div','heat-k'); [['', 'Rien'], ['h1', 'Commencée'], ['h2', 'Terminée']].forEach(([c, l]) => { const s = el('span'); const i = el('i', c); if (c === 'h1') i.style.background = 'color-mix(in srgb,var(--accent) 45%,var(--surface-3))'; if (c === 'h2') i.style.background = 'var(--accent)'; s.append(i, l); key.append(s); }); c5.append(key);
  ch.append(c5);

  const c6 = chartCard('Répartition', 'Exercices faits par catégorie, sur toutes les séances terminées.');
  const byCat = Stats.byCategory(sessions);
  const tot = Object.values(byCat).reduce((a, b) => a + b, 0);
  if (tot){ const g = el('div'); g.style.cssText = 'display:grid;gap:12px;margin-top:6px';
    allCats().filter(c => byCat[c]).forEach(c => { const row = el('div'); const top = el('div'); top.style.cssText = 'display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px';
      top.append(el('span', null, c)); const n = el('span','num', byCat[c] + ' · ' + Math.round(byCat[c] / tot * 100) + ' %'); n.style.color = 'var(--ink-2)'; top.append(n);
      const b = el('div','bar'); b.style.cssText = 'height:8px;margin:0'; const i = el('i'); i.style.width = (byCat[c] / tot * 100) + '%'; i.style.background = `var(${CAT_VAR[c] || '--accent'})`; b.append(i);
      row.append(top, b); g.append(row); });
    c6.append(g); } else noData(c6);
  ch.append(c6);
  r.append(ch);

  const sh = el('div','sh'); sh.append(el('h2', null, 'Séances')); sh.append(el('span','hint','Touche une séance pour la rouvrir')); r.append(sh);
  const list = el('div','card');
  if (!done.length){ const e = el('div','empty'); e.append(el('strong', null, 'Rien encore')); e.append(document.createTextNode('Termine une séance dans l’onglet Séance et elle apparaîtra ici.')); list.append(e); }
  else done.slice(0, 120).forEach(s => {
    const row = el('button','sess'); row.type = 'button';
    const dt = el('div','dt'); const dd = parseISO(s.date); dt.append(el('b', null, String(dd.getDate()).padStart(2,'0')), document.createTextNode(dd.toLocaleDateString('fr-FR',{ month:'short', year:'2-digit' }))); row.append(dt);
    const mid = el('div'); mid.style.minWidth = '0';
    mid.append(el('div','ti', s.slots.map(x => (PBY[x.prog] || {}).label).filter(Boolean).join(' · ') || 'Séance libre'));
    const mi = el('div','mi'); const items = s.items.filter(i => EBY[i.exId]);
    mi.append(el('span', null, cap1(dd.toLocaleDateString('fr-FR',{ weekday:'long' }))), el('span', null, items.filter(i => i.done).length + '/' + items.length + ' exercices'), el('span', null, nSeries(s) + ' séries'));
    if (s.rpe != null) mi.append(el('span', null, 'RPE ' + s.rpe));
    if (s.note) mi.append(el('span', null, '« ' + (s.note.length > 40 ? s.note.slice(0, 40) + '…' : s.note) + ' »'));
    mid.append(mi); row.append(mid);
    const right = el('div');
    if (s.douleur24 != null){ const c = el('span','chip line'); const d = el('span','dot'); d.style.background = painColor(s.douleur24); c.append(d, document.createTextNode(s.douleur24 + '/10')); right.append(c); }
    row.append(right);
    row.onclick = () => { viewDate = parseISO(s.date); loadSession(); go('sess'); };
    list.append(row);
  });
  r.append(list);
}

/* ================= RÈGLES ================= */
function renderRules(){
  const r = $('#p-rules'); r.innerHTML = '';
  const ph = el('div','ph'); const t = el('div'); t.append(el('span','eyebrow','Le cadre du plan'), el('h1', null, 'Règles')); ph.append(t); r.append(ph);
  const painIdx = REGLES.findIndex(x => /^Douleur/i.test(x.r));
  const base = painIdx < 0 ? REGLES : REGLES.slice(0, painIdx), signals = painIdx < 0 ? [] : REGLES.slice(painIdx);
  let sh = el('div','sh'); sh.append(el('h2', null, 'Non négociables'), el('span','hint', base.length + ' règles')); r.append(sh);
  const list = el('div','rules');
  base.forEach((x, i) => { const c = el('div','card rule'); c.append(el('span','n', String(i+1)), el('b', null, x.r), el('p', null, x.d)); list.append(c); });
  r.append(list);
  if (signals.length){
    sh = el('div','sh'); sh.append(el('h2', null, 'Lire les signaux du corps'), el('span','hint','Que faire selon ce que tu ressens')); r.append(sh);
    const tr = el('div','traffic');
    signals.forEach(x => {
      const lvl = /≤\s*3|normale/i.test(x.r) ? ['var(--ok)','Feu vert'] : /élevée|AUGMENTE|Perte/i.test(x.r) ? ['var(--crit)','Stop / adapter'] : ['var(--warn)','Attention'];
      const c = el('div','card tl'); const lv = el('div','lv'); const i = el('i'); i.style.background = lvl[0]; lv.style.color = lvl[0]; lv.append(i, document.createTextNode(lvl[1]));
      c.append(lv, el('b', null, x.r), el('p', null, x.d)); tr.append(c); });
    r.append(tr);
  }
  sh = el('div','sh'); sh.append(el('h2', null, 'Étapes de rééducation'), el('span','hint','Durée, fréquence, progression')); r.append(sh);
  const et = el('div','etapes');
  PROGS.filter(p => p.cat === 'Rééducation').forEach(p => {
    const c = el('div','card etape'); c.append(el('h3', null, p.label));
    (p.meta || []).forEach((txt, i) => { if (i === 0){ const m = el('div','num', txt); m.style.cssText = 'font-size:12.5px;color:var(--ink-2)'; c.append(m); } else { const pp = el('p', null, txt); pp.style.cssText = 'margin:0;font-size:13.5px;color:var(--ink-2)'; c.append(pp); } });
    if (p.blocs && p.blocs.length) c.append(blocList(p.blocs));
    const items = EXOS.filter(e => e.prog === p.id).sort((a, b) => a.ord - b.ord);
    const d = el('details'); const sm = el('summary', null, 'Les ' + items.length + ' items de la séance'); sm.style.cssText = 'cursor:pointer;font-size:13px;font-weight:600;color:var(--accent-deep)'; d.append(sm);
    const ol = el('ol'); ol.style.cssText = 'margin:10px 0 0;padding-left:20px;display:grid;gap:5px;font-size:13px;color:var(--ink-2)';
    items.forEach(e => { const li = el('li'); const b = el('span', null, e.nom); b.style.color = 'var(--ink)'; li.append(b, document.createTextNode(' · ' + prescOf(e) + (e.cible ? ' · ' + e.cible : ''))); ol.append(li); });
    d.append(ol); c.append(d); et.append(c);
  });
  r.append(et);
}

