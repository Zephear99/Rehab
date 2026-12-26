/* Tests de C5 : le programme vit dans le dépôt privé, plus sur le site public.
   Lancement : node tests/confidentialite.test.js   (Node 18+ et Playwright avec Chromium)
   L'API GitHub est simulée : aucune requête réseau, aucune donnée réelle. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), BASE = 'http://app.test/';
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json' };
// Programme fictif (aucune donnée de santé), qui joue le rôle de ton vrai programme.
const FIXTURE = fs.readFileSync(path.join(__dirname, 'fixture-programme.json'), 'utf8');

async function open(browser, { repo, cache = true, sync = true } = {}){
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 } });
  await ctx.route(BASE + '**', route => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/$/, '/index.html');
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) return route.fulfill({ status:404, body:'' });
    route.fulfill({ status:200, body:fs.readFileSync(file), contentType:TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status:200, body:'' }));
  // Dépôt privé simulé : fichiers en base64, sha incrémental.
  await ctx.route('https://api.github.com/**', async route => {
    const r = route.request(), u = new URL(r.url()), j = (s, b) => route.fulfill({ status:s, contentType:'application/json', headers:{ 'access-control-allow-origin':'*' }, body:JSON.stringify(b) });
    if (r.method() === 'OPTIONS') return route.fulfill({ status:204, headers:{ 'access-control-allow-origin':'*', 'access-control-allow-headers':'*', 'access-control-allow-methods':'*' } });
    const m = /^\/repos\/Moi\/donnees(?:\/contents\/(.+))?$/.exec(u.pathname); if (!m) return j(404, {});
    if (!m[1]) return j(200, { private:true, permissions:{ push:true } });
    const f = repo.files[m[1]];
    if (r.method() === 'GET') return f ? j(200, { sha:f.sha, encoding:'base64', content:f.content }) : j(404, {});
    const body = JSON.parse(r.postData()); const sha = 'sha' + (++repo.n); repo.files[m[1]] = { sha, content:body.content }; return j(200, { content:{ sha } });
  });
  const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  // Copie locale du programme (appareil déjà synchronisé) et/ou synchro configurée, selon le scénario.
  await page.addInitScript(`if (!sessionStorage.x){ sessionStorage.x = 1;
    ${cache ? `localStorage.setItem('pds_catalog', ${JSON.stringify(FIXTURE)});` : ''}
    ${sync ? `localStorage.setItem('pds_github', JSON.stringify({ repo:'Moi/donnees', token:'t' }));` : ''} }`);
  await page.goto(BASE); await page.waitForTimeout(1500);
  return page;
}
const decode = b64 => JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));

const tests = {
  'C5 · appareil déjà synchronisé, dépôt sans programme : le programme y est déposé': async b => {
    const repo = { files:{}, n:0 }; const p = await open(b, { repo });
    const f = repo.files['programme.json']; const n = f ? decode(f.content).exercises.length : 0;
    const local = await p.evaluate(() => CATALOG.exercises.length);
    return [!!f && n === local && n > 0, 'programme.json ' + (f ? 'créé, ' + n + ' exercices' : 'absent') + ' · app ' + local];
  },
  'C5 · le programme privé fait foi : une modification dans le dépôt est adoptée': async b => {
    const cat = JSON.parse(FIXTURE); cat.exercises.find(e => e.id === 'x245').nom = 'Curl (version privée)';
    const repo = { files:{ 'programme.json':{ sha:'shaP', content:Buffer.from(JSON.stringify(cat)).toString('base64') } }, n:0 };
    const p = await open(b, { repo }); await p.waitForTimeout(1800);
    const nom = await p.evaluate(() => EBY.x245 && EBY.x245.nom);
    return [nom === 'Curl (version privée)', 'nom affiché : ' + nom];
  },
  'C5 · nouvel appareil : le programme est récupéré depuis le dépôt privé': async b => {
    const repo = { files:{ 'programme.json':{ sha:'shaP', content:Buffer.from(FIXTURE).toString('base64') } }, n:0 };
    const p = await open(b, { repo, cache:false }); await p.waitForTimeout(1800);
    const n = await p.evaluate(() => CATALOG.exercises.length);
    return [n > 0, 'exercices après récupération : ' + n];
  },
  'C5 · copie locale, sans réseau ni synchro : l’app fonctionne': async b => {
    const p = await open(b, { repo:{ files:{}, n:0 }, sync:false });
    const n = await p.evaluate(() => CATALOG.exercises.length);
    return [n > 0, 'exercices disponibles hors ligne : ' + n];
  },
  'C5 · ni copie ni synchro : message clair': async b => {
    const p = await open(b, { repo:{ files:{}, n:0 }, cache:false, sync:false });
    const txt = await p.evaluate(() => document.querySelector('#p-sess').innerText);
    return [/Programme non chargé/.test(txt) && !p.errors.length, (txt.split('\n')[0] || '') + (p.errors.length ? ' · erreurs : ' + p.errors.join(' | ') : '')];
  },
  'C5 · aucun détail médical dans les fichiers publics': async () => {
    // Empreintes SHA-256 (16 premiers caractères) des mots et paires de mots médicaux recherchés : les écrire en clair
    // ici suffirait à révéler, dans ce dépôt public, ce que le test vérifie justement qu'il ne contient pas.
    const HASHES = new Set(["12e8151c7800e8d5", "5ac1f435b5b21056", "f79ec773bff7ee5a", "4172167d57065f55", "b6548f7da951e355", "8366ddf4b7e856ef", "ddc80d55a91b4e3d", "6bb3c2bdcc418537", "2ad880e465188632", "35309462ffc6e68a", "2ba7fce1afc0e974", "94d7c6231f59363c"]);
    const crypto = require('crypto'), h = w => crypto.createHash('sha256').update(w).digest('hex').slice(0, 16);
    const files = [];
    (function walk(d){ for (const f of fs.readdirSync(d)){ const p = path.join(d, f); if (f === '.git' || f === 'node_modules') continue;
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.(js|html|json|webmanifest|md|css)$/.test(f)){
        const w = fs.readFileSync(p, 'utf8').toLowerCase().split(/[^a-zàâçéèêëîïôûùüÿœ]+/).filter(Boolean);
        if (w.some((x, i) => HASHES.has(h(x)) || (w[i + 1] && HASHES.has(h(x + ' ' + w[i + 1]))))) files.push(path.relative(ROOT, p)); } } })(ROOT);
    return [!files.length, files.length ? 'mentions dans : ' + files.join(', ') : 'aucune mention'];
  },
};

(async () => {
  const b = await chromium.launch(); let fail = 0;
  for (const [name, fn] of Object.entries(tests)){
    let ok, info;
    try { [ok, info] = await fn(b); } catch(e){ ok = false; info = 'erreur : ' + e.message.split('\n')[0]; }
    if (!ok) fail++; console.log((ok ? '✓ ' : '✗ ') + name + '\n    ' + info);
  }
  await b.close(); console.log('\n' + (Object.keys(tests).length - fail) + ' / ' + Object.keys(tests).length + ' réussis'); process.exit(fail ? 1 : 0);
})();
