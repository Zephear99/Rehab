"use strict";
/* ================= minuteur ================= */
/* musicSafe : voir « Sortie du son » plus bas.
   prewarn : vibration (et tic si le son est permis) à 5 s de la fin, puis à 3, 2, 1. */
const settings = Object.assign({ autoRest:false, signal:'both', restMus:90, melody:'fanfare', prewarn:true, musicSafe:false }, lsGet('pds_settings') || {});
/* Écran verrouillé : 'notif' (notification, ne touche pas à la musique), 'media' (lecteur avec décompte en direct,
   met la musique en pause), 'off'. L'ancien réglage oui/non passe en 'notif' : le lecteur coupait la musique. */
if (!['notif','media','off'].includes(settings.lockMode)) settings.lockMode = settings.lockScreen === false ? 'off' : 'notif';
delete settings.lockScreen;
/* Repos en musculation : 1:30 pour tous par défaut (choix de l'utilisateur, après un essai du repos selon le plan,
   jugé trop court). Le réglage « Plan » reste proposé. On repasse une fois à 1:30 ceux qui étaient sur « Plan ». */
if (!settings.restV3){ if (settings.restMus === 'plan') settings.restMus = 90; settings.restV3 = true; lsSet('pds_settings', settings); }
/* Sortie du son : `musicSafe` faux = sonnerie jouée par l'app sur le volume MULTIMÉDIA (s'entend en mode Vibreur) ;
   vrai = son de notification d'Android (ne coupe jamais la musique, mais muet en mode Vibreur ou Silencieux).
   On passe une fois en multimédia : la notification restait muette téléphone en mode Vibreur. */
if (!settings.soundV2){ settings.musicSafe = false; settings.soundV2 = true; lsSet('pds_settings', settings); }
// Durée du bouton « Lancer » du minuteur : la durée fixe choisie, sinon (réglage « Plan ») le dernier repos lancé.
const restDefault = () => Number(settings.restMus) || settings.lastRest || 60;
if (settings.sound === false && !(lsGet('pds_settings') || {}).signal) settings.signal = 'none';
delete settings.sound;
const canVibrate = typeof navigator.vibrate === 'function';
const saveSettings = () => lsSet('pds_settings', settings);
const T = { mode:'down', total:0, end:0, start:0, label:'', running:false, iv:null, rang:false, pausedLeft:null, last:0, tick:null };
const AUTO_STOP = 120;   // secondes de dépassement avant arrêt automatique
const fmtDur = s => { s = Math.max(0, Math.round(s)); return s >= 60 ? Math.floor(s/60) + ':' + String(s%60).padStart(2,'0') : s + ' s'; };
const fmtClock = s => { const neg = s < 0; s = Math.abs(Math.round(s)); return (neg ? '+' : '') + Math.floor(s/60) + ':' + String(s%60).padStart(2,'0'); };
let audioCtx = null, wakeLock = null, hapLabel = null, vibState = null;   // vibState : null (pas testé), 'ok', 'blocked'

/* Retour haptique de secours pour iPhone (iOS 18 et plus) : basculer un interrupteur
   natif fait vibrer le téléphone, alors que Safari ne fournit pas navigator.vibrate. */
function iosHaptic(n){
  try {
    if (!hapLabel){
      const inp = document.createElement('input'); inp.type = 'checkbox'; inp.setAttribute('switch', ''); inp.id = 'hapSwitch'; inp.tabIndex = -1;
      inp.setAttribute('aria-hidden', 'true'); inp.style.cssText = 'position:fixed;left:-200px;top:0;opacity:0;pointer-events:none';
      hapLabel = document.createElement('label'); hapLabel.htmlFor = 'hapSwitch'; hapLabel.setAttribute('aria-hidden', 'true'); hapLabel.style.cssText = 'position:fixed;left:-200px;top:0';
      document.body.append(inp, hapLabel);
    }
    for (let i = 0; i < n; i++) setTimeout(() => hapLabel.click(), i * 220);
  } catch(e){}
}
/* Renvoie true si le navigateur a accepté de vibrer. Un navigateur qui bloque
   le vibreur (cadre claude.ai, économie d'énergie…) renvoie false sans erreur. */
function vibrate(pattern){
  let ok = false;
  if (canVibrate){ try { ok = navigator.vibrate(pattern) === true; } catch(e){ ok = false; } }
  else iosHaptic(Array.isArray(pattern) ? Math.ceil(pattern.length / 2) : 1);
  if (canVibrate) vibState = ok ? 'ok' : 'blocked';
  return ok;
}
/* Sonneries de fin, jouées par l'app : [départ (s), fréquence (Hz), durée (s), forme d'onde]. */
const MELODIES = {
  fanfare:{ nom:'Fanfare', notes:[[0,523,.14,'triangle'],[.15,659,.14,'triangle'],[.30,784,.14,'triangle'],[.45,1047,.45,'triangle'],[.45,784,.45,'triangle'],
                                  [1.0,784,.12,'triangle'],[1.14,1047,1,'triangle'],[1.14,1319,1,'triangle']] },
  arcade: { nom:'Arcade', notes:[0, .55].flatMap(o => [523,659,784,1047,1319].map((f, i) => [o + i * .08, f, .09, 'square'])).concat([[1.15,1568,.7,'square']]) },
  gong:   { nom:'Gong', notes:[[0,196,2.6,'sine'],[0,392,1.8,'sine'],[0,588,1.2,'sine'],[1.4,196,2,'sine'],[1.4,294,1.5,'sine']] },
  bips:   { nom:'Bips', notes:[[0,880,.18,'sine'],[.22,880,.18,'sine'],[.44,880,.18,'sine']] },
};
/* `delay` : secondes avant de jouer, sur l'horloge audio. Renvoie les oscillateurs créés (pour pouvoir les annuler). */
function playNotes(notes, delay){
  const out = [];
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.resume) audioCtx.resume();
    notes.forEach(([t, f, d, type]) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = type; o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination);
      const peak = type === 'square' ? .07 : .25, t0 = audioCtx.currentTime + (delay || 0) + t;
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + .015); g.gain.exponentialRampToValueAtTime(.0001, t0 + d); o.start(t0); o.stop(t0 + d + .02); out.push(o); });
  } catch(e){}
  return out;
}
/* Sonnerie de fin programmée à l'avance sur l'horloge audio, au moment du geste qui lance le repos : elle tombe à la
   seconde même si Chrome ralentit les minuteries de la page (écran éteint, autre app). Annulée et reprogrammée à chaque
   changement (+30 s, pause, arrêt). Si l'audio était suspendu à l'heure de fin, la sonnerie classique prend le relais. */
let endSched = [], endAt = 0;
function cancelEnd(){ endSched.forEach(o => { try { o.stop(); } catch(e){} }); endSched = []; endAt = 0; }
function scheduleEnd(){
  cancelEnd();
  if (!T.running || T.mode !== 'down' || T.pausedLeft != null || !soundOn() || settings.musicSafe) return;
  const left = (T.end - Date.now()) / 1000; if (left <= .3) return;
  endSched = playNotes((MELODIES[settings.melody] || MELODIES.fanfare).notes, left);
  endAt = audioCtx ? audioCtx.currentTime + left : 0;
}
const endPlayed = () => endSched.length && audioCtx && audioCtx.state === 'running' && audioCtx.currentTime >= endAt - .5;
const playBeep = () => playNotes((MELODIES[settings.melody] || MELODIES.fanfare).notes);
const soundOn = () => settings.signal === 'both' || settings.signal === 'sound';
const vibeOn = () => settings.signal === 'both' || settings.signal === 'vibrate';
/* Préavis : vibration plus marquée à 5 s, puis courte à 3, 2, 1. Le tic sonore n'est joué que si l'app a le droit
   de jouer le son lui-même (sortie du son « Multimédia »). */
function preTick(s){
  if (document.hidden) return;
  if (vibeOn()) vibrate(s === 5 ? [180] : [70]);
  if (soundOn() && !settings.musicSafe) playNotes([[0, s === 1 ? 1320 : 990, .07, 'sine']]);
}
function flashScreen(){
  const f = el('div','tflash'); document.body.append(f); setTimeout(() => f.remove(), 1700);
}
function signalEnd(){
  const snd = soundOn(), vib = vibeOn();
  // Chrome refuse de faire vibrer une page qui n'est pas à l'écran (téléphone verrouillé, autre app) :
  // dans ce cas, ou si le vibreur a été refusé, c'est une notification système qui fait vibrer.
  // Avec la sortie « Notification », c'est aussi la notification qui fait le son : Android baisse
  // la musique un instant puis la remet, alors qu'un son joué par l'app peut la mettre en pause.
  const vOk = vib && vibrate([600, 150, 600, 150, 1200]);
  if (settings.signal !== 'none' && (document.hidden || (vib && !vOk) || (snd && settings.musicSafe))) notifyEnd();
  if (snd && !settings.musicSafe && !endPlayed()) playBeep();
  endSched = [];
  if (settings.signal !== 'none') flashScreen();
}

/* ---- Notification de fin (Android) ---- */
const canNotify = 'Notification' in window && 'serviceWorker' in navigator;
function askNotify(){
  if (canNotify && Notification.permission === 'default'){ try { Notification.requestPermission(); } catch(e){} }
}
async function notifyEnd(){
  if (!canNotify || Notification.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return false;
    await reg.showNotification(T.mode === 'down' ? 'Repos terminé' : 'Chrono', { body:T.label + ' · touche pour revenir à la séance', tag:'pds-timer', renotify:true,
      requireInteraction:true, vibrate:[500, 200, 500, 200, 500], icon:'icon-192.png', badge:'icon-192.png' });
    return true;
  } catch(e){ return false; }
}
/* Mode « notification » : en quittant l'app pendant un repos, une notification silencieuse indique l'heure de fin,
   visible sur l'écran verrouillé. Elle ne fait pas de décompte (une notification web ne peut pas en afficher),
   mais elle ne coupe pas la musique, contrairement au lecteur multimédia. */
async function notifyRunning(){
  if (settings.lockMode !== 'notif' || !T.running || T.pausedLeft != null || isOver()) return;
  if (!canNotify || Notification.permission !== 'granted') return;
  const hhmm = t => new Date(t).toLocaleTimeString('fr-FR', { hour:'2-digit', minute:'2-digit' });
  try {
    const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return;
    await reg.showNotification(T.mode === 'down' ? 'Repos · fin à ' + hhmm(T.end) : 'Chrono lancé à ' + hhmm(T.start),
      { body:T.label + ' · touche pour revenir à la séance', tag:'pds-timer', silent:true, timestamp:T.mode === 'down' ? T.end : T.start, icon:'icon-192.png', badge:'icon-192.png' });
  } catch(e){}
}
async function clearNotify(){
  if (!canNotify) return;
  try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) (await reg.getNotifications({ tag:'pds-timer' })).forEach(n => n.close()); } catch(e){}
}

/* ---- Minuteur sur l'écran verrouillé (Android) ----
   Une page web ne peut pas créer de widget d'écran verrouillé. On passe donc par le lecteur multimédia
   d'Android : l'app « joue » un son inaudible en boucle, et Android affiche le lecteur sur l'écran verrouillé
   et dans le volet de notifications, avec le temps restant en titre et une barre de progression.
   Effet secondaire utile : tant que ce son joue, Chrome ne met pas l'app en pause, donc le signal de fin
   (son, notification qui vibre) part même téléphone verrouillé.
   Revers : comme tout lecteur, il met en pause la musique d'une autre app (Spotify…) pendant le minuteur. */
const canLockScreen = 'mediaSession' in navigator && typeof MediaMetadata === 'function';
let bgAudio = null, bgLast = '';
function quietWavURL(){
  // 6 s, mono, 8 kHz, 16 bits, à ±1 sur 32 768 : inaudible, mais pas un silence parfait (que certains
  // navigateurs ignorent). Android n'affiche le lecteur que pour un média d'au moins 5 s.
  const n = 8000 * 6, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, i & 1 ? 1 : -1, true);
  return URL.createObjectURL(new Blob([buf], { type:'audio/wav' }));
}
function bgStart(){
  if (settings.lockMode !== 'media' || !canLockScreen) return;
  try {
    if (!bgAudio){
      bgAudio = new Audio(quietWavURL()); bgAudio.loop = true;
      const ms = navigator.mediaSession, on = (a, fn) => { try { ms.setActionHandler(a, fn); } catch(e){} };
      on('play', () => { if (T.running && T.pausedLeft != null) togglePause(); });
      on('pause', () => { if (T.running && T.pausedLeft == null && !isOver()) togglePause(); else if (isOver()) stopTimer(); });
      on('stop', stopTimer);
      on('seekforward', () => addTime(15));
    }
    bgLast = '';
    const pr = bgAudio.play(); if (pr && pr.catch) pr.catch(() => {});
  } catch(e){}
}
function bgStop(){
  if (!bgAudio) return;
  try { bgAudio.pause(); const ms = navigator.mediaSession; ms.metadata = null; ms.playbackState = 'none'; if (ms.setPositionState) ms.setPositionState(); } catch(e){}
}
function bgPaint(){
  if (!bgAudio || !T.running) return;
  const left = timerLeft(), over = isOver(), paused = T.pausedLeft != null;
  const title = over ? 'Repos terminé' : fmtClock(left) + (paused ? ' · en pause' : T.mode === 'down' ? ' · repos' : ' · chrono');
  if (title === bgLast) return; bgLast = title;
  try {
    const ms = navigator.mediaSession;
    ms.metadata = new MediaMetadata({ title, artist:T.label, album:'Programme de sport',
      artwork:[{ src:'icon-192.png', sizes:'192x192', type:'image/png' }, { src:'icon-512.png', sizes:'512x512', type:'image/png' }] });
    ms.playbackState = paused ? 'paused' : 'playing';
    if (ms.setPositionState){
      if (T.mode === 'down' && !over){ const d = Math.max(1, T.total); ms.setPositionState({ duration:d, position:Math.min(d, Math.max(0, d - left)), playbackRate:1 }); }
      else if (T.mode === 'up'){ const d = Math.max(60, Math.ceil((left + 1) / 60) * 60); ms.setPositionState({ duration:d, position:Math.min(d, Math.max(0, left)), playbackRate:1 }); }
      else ms.setPositionState();
    }
  } catch(e){}
  if (paused){ if (!bgAudio.paused) bgAudio.pause(); }
  else if (bgAudio.paused){ const pr = bgAudio.play(); if (pr && pr.catch) pr.catch(() => {}); }
}
async function keepAwake(on){
  try { if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
        if (!on && wakeLock){ await wakeLock.release(); wakeLock = null; } } catch(e){ wakeLock = null; }
}
function timerLeft(){ if (T.pausedLeft != null) return T.pausedLeft; return T.mode === 'down' ? (T.end - Date.now()) / 1000 : (Date.now() - T.start) / 1000; }
const isOver = () => T.running && T.mode === 'down' && timerLeft() <= 0;
function startTimer(sec, label){
  if (soundOn() && !settings.musicSafe){ try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume && audioCtx.resume(); } catch(e){} }
  if (settings.lastRest !== sec){ settings.lastRest = sec; saveSettings(); }
  T.mode = 'down'; T.total = sec; T.last = sec; T.end = Date.now() + sec * 1000; T.label = label || 'Repos'; T.running = true; T.rang = false; T.pausedLeft = null; T.tick = null; T.gym = false;
  timerStarted(); scheduleEnd();
}
function startChrono(){ T.mode = 'up'; T.start = Date.now(); T.label = 'Chrono'; T.running = true; T.pausedLeft = null; T.rang = false; timerStarted(); }
// Appelé dans le geste de l'utilisateur : c'est le seul moment où Chrome autorise à lancer le son et à demander les notifications.
function timerStarted(){ clearNotify(); if (settings.lockMode !== 'off') askNotify(); bgStart(); tickLoop(); keepAwake(true); saveT(); }
function stopTimer(){ T.running = false; T.pausedLeft = null; T.gym = false; clearInterval(T.iv); T.iv = null; cancelEnd(); if (!document.body.classList.contains('gyming')) keepAwake(false); bgStop(); clearNotify(); paintTimer(); saveT(); }
/* Le minuteur survit à un rechargement de la page (Android recharge parfois une app restée en arrière-plan) :
   son état est gardé dans localStorage et restauré au démarrage. Les dates sont absolues, le temps restant reste juste. */
const T_KEYS = ['mode','total','end','start','label','pausedLeft','last','rang','gym'];
function saveT(){ lsSet('pds_timer', T.running ? Object.fromEntries(T_KEYS.map(k => [k, T[k]])) : null); }
// Retour dans l'app : l'écran a pu se verrouiller, ce qui libère le maintien de l'écran allumé.
document.addEventListener('visibilitychange', () => {
  if (document.hidden){ notifyRunning(); return; }
  if (T.running){ keepAwake(true); clearNotify(); paintTimer(); }
});
function restartTimer(){ startTimer(T.last || restDefault(), T.label); }
function togglePause(){
  if (!T.running || isOver()) return;
  if (T.pausedLeft == null){ T.pausedLeft = timerLeft(); clearInterval(T.iv); T.iv = null; }
  else { if (T.mode === 'down') T.end = Date.now() + T.pausedLeft * 1000; else T.start = Date.now() - T.pausedLeft * 1000; T.pausedLeft = null; tickLoop(); }
  scheduleEnd(); paintTimer(); saveT();
}
function addTime(s){ if (!T.running || T.mode !== 'down') return; if (T.pausedLeft != null) T.pausedLeft += s; else { if (isOver()) T.end = Date.now(); T.end += s * 1000; } T.total += s; T.rang = false; T.tick = null; scheduleEnd(); paintTimer(); saveT(); }
function tickLoop(){
  clearInterval(T.iv);
  T.iv = setInterval(() => {
    const left = timerLeft();
    if (T.mode === 'down' && !T.rang && left > 0 && settings.prewarn && settings.signal !== 'none'){
      const s = Math.ceil(left); if (s <= 5 && s !== 4 && s !== T.tick){ T.tick = s; preTick(s); }
    }
    if (T.mode === 'down' && !T.rang && left <= 0){ T.rang = true; signalEnd(); saveT(); }
    if (T.mode === 'down' && left <= -AUTO_STOP){ stopTimer(); return; }
    paintTimer();
  }, 250);
  paintTimer();
}
const ICON_STOP = '<rect x="7" y="7" width="10" height="10" rx="1.5"/>';
/* En mode salle, le décompte s'affiche dans le bouton Repos du pied (place réservée) : la pastille flottante y est masquée
   par le CSS, pour ne jamais recouvrir la saisie. */
function paintGymRest(){
  if (typeof gymSync === 'function' && gymSync) gymSync();   // bascule série ↔ repos quand le repos commence ou finit
  const ring = document.querySelector('.gr-ring');
  if (ring && T.running){ const left = timerLeft(), b = ring.querySelector('.gr-c b'), arc = ring.querySelector('.arc');
    if (b) b.textContent = fmtClock(left);
    if (arc){ const c = Number(arc.getAttribute('stroke-dasharray')); arc.setAttribute('stroke-dashoffset', String(c * (1 - Math.max(0, Math.min(1, left / (T.total || 1)))))); arc.style.stroke = left <= 5 ? 'var(--warn)' : ''; } }
  const clock = document.getElementById('gymClock');
  if (clock && T.running){ const sp = clock.querySelector('span'); if (sp) sp.textContent = fmtClock(timerLeft()); clock.classList.toggle('over', isOver()); }
}
function paintTimer(){
  bgPaint(); paintGymRest();
  let pill = $('#timerPill');
  if (!T.running){ if (pill) pill.remove(); }
  else {
    if (!pill){
      pill = el('div','timer-pill'); pill.id = 'timerPill'; pill.setAttribute('role','group'); pill.setAttribute('aria-label','Minuteur');
      const open = el('button','tp-open'); open.type = 'button'; open.onclick = () => isOver() ? stopTimer() : openTimer();
      const stop = el('button','tp-stop'); stop.type = 'button'; stop.innerHTML = svgI(ICON_STOP); stop.append(el('span', null, 'Arrêter')); stop.onclick = stopTimer;
      stop.setAttribute('aria-label','Arrêter le minuteur');
      pill.append(open, stop); document.body.append(pill);
    }
    const left = timerLeft(), over = isOver();
    pill.classList.toggle('over', over);
    const open = pill.querySelector('.tp-open');
    open.innerHTML = svgI(ICON.timer);
    const tx = el('span','tp-txt'); tx.append(el('b', null, fmtClock(left)), el('small', null, over ? 'Repos terminé' : T.pausedLeft != null ? 'En pause' : T.mode === 'down' ? 'Repos' : 'Chrono'));
    open.append(tx);
    open.setAttribute('aria-label', over ? 'Repos terminé, toucher pour arrêter' : 'Minuteur ' + fmtClock(left) + ', ouvrir les réglages');
  }
  const big = $('#tBig');
  if (big){
    const left = T.running ? timerLeft() : 0, over = isOver();
    const frac = !T.running ? 0 : T.mode === 'down' ? Math.max(0, left) / (T.total || 1) : (left % 60) / 60;
    big.innerHTML = ringSVG(over ? 1 : frac, 210, 4, over ? 'var(--crit)' : 'var(--accent)') + `<div class="in"><b>${T.running ? fmtClock(left) : '0:00'}</b><span>${T.running ? (T.pausedLeft != null ? 'En pause' : T.mode === 'down' ? (over ? 'Repos terminé' : 'Repos') : 'Chrono') : 'Prêt'}</span></div>`;
    const ctl = $('#tMain');
    if (ctl){
      const key = !T.running ? 'idle' : over ? 'over' : T.pausedLeft != null ? 'paused' : 'run';
      if (ctl.dataset.k !== key){
        ctl.dataset.k = key; ctl.innerHTML = '';
        const mk = (cls, txt, fn, icon) => { const b = el('button', cls); b.type = 'button'; if (icon) b.innerHTML = svgI(icon); b.append(txt); b.onclick = fn; ctl.append(b); return b; };
        if (key === 'idle'){ mk('btn big', 'Lancer ' + fmtDur(restDefault()), () => startTimer(restDefault(), 'Repos ' + fmtDur(restDefault())), ICON.play); }
        else if (key === 'over'){ mk('btn big stop', 'Arrêter', stopTimer, ICON_STOP); mk('btn ghost big', 'Relancer ' + fmtDur(T.last), restartTimer); }
        else { mk('btn big stop', 'Arrêter', stopTimer, ICON_STOP); mk('btn ghost big', key === 'paused' ? 'Reprendre' : 'Pause', togglePause); }
      }
    }
    const lb = $('#tLabel'); if (lb) lb.textContent = T.running ? T.label : 'Choisis une durée';
  }
}
function openTimer(){
  const { box, close } = sheet('Minuteur', null);
  const lb = el('h2'); lb.id = 'tLabel'; lb.style.cssText = 'font-size:20px;margin:4px 0 0'; box.append(lb);
  const c = el('div','tclock'); const ring = el('div','ring'); ring.id = 'tBig'; c.append(ring); box.append(c);
  const main = el('div','tmain'); main.id = 'tMain'; box.append(main);
  const pr = el('div','presets'); pr.style.marginTop = '14px';
  [30, 45, 60, 90, 120, 180].forEach(s => { const b = el('button','btn ghost sm' + (s === restDefault() ? ' pick' : ''), fmtDur(s)); b.type = 'button'; b.onclick = () => startTimer(s, 'Repos ' + fmtDur(s)); pr.append(b); });
  box.append(pr);
  const row = el('div','presets'); row.style.marginTop = '8px';
  const plus = el('button','btn ghost sm','+15 s'); plus.type = 'button'; plus.onclick = () => addTime(15);
  const ch = el('button','btn ghost sm','Chrono (tenue)'); ch.type = 'button'; ch.onclick = startChrono;
  row.append(plus, ch); box.append(row);
  const opts = el('div','tset');
  const segRow = (title, sub, choices, key, after) => {
    const row = el('div','row'); const d = el('div'); d.append(el('div','t', title)); if (sub){ const m = el('div','m', sub); d.append(m); }
    const sg = el('div','seg'); sg.setAttribute('role','group'); sg.setAttribute('aria-label', title);
    choices.forEach(([v, l]) => { const b = el('button', null, l); b.type = 'button'; b.setAttribute('aria-pressed', String(settings[key] === v));
      b.onclick = () => { settings[key] = v; saveSettings(); [...sg.children].forEach(x => x.setAttribute('aria-pressed', String(x === b))); if (after) after(v); }; sg.append(b); });
    row.append(d, sg); return row;
  };
  const sigRow = segRow('Signal de fin', 'Joué à la fin du repos, avec un flash de l’écran.', [['both','Son + vibreur'],['vibrate','Vibreur seul'],['sound','Son seul'],['none','Aucun']], 'signal',
    v => { if (v === 'vibrate' || v === 'both') testVib(); });
  opts.append(sigRow);
  const vt = el('div','vibtest');
  const tb = el('button','btn ghost sm','Tester le vibreur'); tb.type = 'button'; tb.onclick = () => testVib();
  const res = el('p','vres'); vt.append(tb, res); opts.append(vt);
  function testVib(){
    const ok = vibrate([600, 150, 600, 150, 1200]);
    res.className = 'vres ' + (ok || !canVibrate ? '' : 'bad');
    res.textContent = !canVibrate
      ? 'Safari sur iPhone ne donne pas accès au vibreur. L’app tente un retour haptique (iOS 18 et plus, mode silencieux désactivé). Si rien ne vibre, choisis « Son seul » : le flash de l’écran reste actif.'
      : ok ? 'Chrome a transmis la vibration au téléphone. S’il n’a pas vibré, c’est un réglage d’Android qui la coupe : le plus souvent le mode Silencieux (haut-parleur barré en haut de l’écran), qui supprime toutes les vibrations. Passe en mode Vibreur, et vérifie Réglages → Sons et vibrations → Intensité des vibrations, ainsi que Ne pas déranger.'
           : 'Le vibreur est bloqué ici : le navigateur refuse de faire vibrer une page affichée à l’intérieur de claude.ai. Utilise « Son seul », ou la version installée de l’app, où le vibreur fonctionne sur Android.';
  }
  if (vibState === 'blocked'){ res.className = 'vres bad'; res.textContent = 'La dernière vibration a été refusée par le navigateur. Touche « Tester le vibreur » pour en savoir plus.'; }
  opts.append(segRow('Sortie du son',
    'Multimédia : la sonnerie choisie, au volume multimédia du téléphone, elle s’entend même en mode Vibreur. Selon le téléphone, elle peut mettre Spotify en pause : teste-le. Notification : le son de notification d’Android, qui ne coupe jamais la musique, mais reste muet en mode Vibreur.',
    [[false,'Multimédia'],[true,'Notification']], 'musicSafe', v => {
      if (!v) return;
      askNotify();
      if (settings.lockMode === 'media'){ settings.lockMode = 'notif'; saveSettings(); bgStop(); toast('Écran verrouillé repassé en « Notification » : « En direct » coupe la musique'); close(); openTimer(); }
    }));
  opts.append(segRow('Sonnerie', 'Utilisée avec la sortie « Multimédia ». Touche-en une pour l’écouter.',
    Object.entries(MELODIES).map(([k, m]) => [k, m.nom]), 'melody', () => playBeep()));
  opts.append(segRow('Préavis', 'Une vibration 5 s avant la fin, puis une petite à 3, 2 et 1 s, avec un tic sonore en sortie « Multimédia ».', [[true,'5 s avant'],[false,'Non']], 'prewarn'));
  opts.append(segRow('Repos en musculation', 'Durée lancée par le bouton Repos des exercices de musculation. « Plan » : le repos prévu pour chaque exercice (45 s, 60 s, 90 s…).', [['plan','Plan'],[60,'1:00'],[90,'1:30'],[120,'2:00']], 'restMus',
    () => { [...pr.children].forEach(b => b.classList.toggle('pick', b.textContent === fmtDur(restDefault()))); const m = $('#tMain'); if (m) m.dataset.k = ''; paintTimer(); if (tab === 'sess') renderSess(); }));
  if (canNotify || canLockScreen) opts.append(segRow('Écran verrouillé',
    'Notification : l’heure de fin du repos s’affiche quand tu quittes l’app, ta musique continue. En direct : le temps défile sur l’écran verrouillé, mais ta musique est mise en pause pendant le repos.',
    [['notif','Notification'], ...(canLockScreen ? [['media','En direct']] : []), ['off','Rien']], 'lockMode',
    v => { if (v !== 'off') askNotify(); if (v === 'media'){ if (T.running) bgStart(); } else bgStop(); }));
  opts.append(segRow('Repos automatique', 'Lance le minuteur dès qu’un exercice est coché.', [[true,'Oui'],[false,'Non']], 'autoRest'));
  const note = el('p','vres');
  note.textContent = settings.lockMode !== 'off'
    ? (canNotify && Notification.permission === 'denied' ? 'Notifications bloquées : téléphone verrouillé, la fin du repos ne vibrera pas. Réactive-les dans les réglages du site (cadenas dans la barre d’adresse) ou de l’app.' : 'Pour vibrer téléphone verrouillé, l’app envoie une notification : accepte-la quand Chrome la demande.')
    : 'Garde l’écran allumé pendant le repos : un téléphone verrouillé met la page en pause et aucun signal ne part.';
  opts.append(note);
  box.append(opts);
  const foot = el('div','sheet-foot'); const cl = el('button','btn ghost','Fermer'); cl.type = 'button'; cl.onclick = close; foot.append(cl); box.append(foot);
  paintTimer();
}

/* Restauration du minuteur après un rechargement. Un repos fini depuis plus de AUTO_STOP secondes est oublié,
   et un repos déjà sonné ne sonne pas une seconde fois. */
(function restoreTimer(){
  const st = lsGet('pds_timer'); if (!st) return;
  Object.assign(T, st, { running:true, iv:null, tick:null });
  if (T.mode === 'down' && T.pausedLeft == null && timerLeft() <= -AUTO_STOP){ T.running = false; saveT(); return; }
  if (T.mode === 'down' && timerLeft() <= 0) T.rang = true;
  if (T.pausedLeft == null) tickLoop(); else paintTimer();
})();
