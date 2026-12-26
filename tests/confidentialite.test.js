/* Tests de C5 : le programme vit dans le dépôt privé, plus sur le site public.
   Lancement : node tests/confidentialite.test.js   (Node 18+ et Playwright avec Chromium)
   L'API GitHub est simulée : aucune requête réseau, aucune donnée réelle. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), BASE = 'http://app.test/';
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json' };
const REAL_CATALOG = fs.readFileSync(path.join(ROOT, 'js/catalog.js'), 'utf8');
// Même fichier, mais catalogue intégré vide : l'état visé après la deuxième étape.
const EMPTY_CATALOG = REAL_CATALOG.replace(/const CATALOG_BUILTIN = [\s\S]*?;\nconst CATALOG = /, 'const CATALOG_BUILTIN = {"programs":[],"exercises":[],"regles":[],"muscles":{}};\nconst CATALOG = ');

async function open(browser, { repo, emptyBuiltin, init } = {}){
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 } });
  await ctx.route(BASE + '**', route => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/$/, '/index.html');
    if (rel === '/js/catalog.js' && emptyBuiltin) return route.fulfill({ status:200, body:EMPTY_CATALOG, contentType:'text/javascript' });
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
  await page.addInitScript(init || (() => { if (!sessionStorage.x){ sessionStorage.x = 1; localStorage.setItem('pds_github', JSON.stringify({ repo:'Moi/donnees', token:'t' })); } }));
  await page.goto(BASE); await page.waitForTimeout(1500);
  return page;
}
const decode = b64 => JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));

const tests = {
  'C5 · premier passage : le programme est déposé dans le dépôt privé': async b => {
    const repo = { files:{}, n:0 }; const p = await open(b, { repo });
    const f = repo.files['programme.json']; const n = f ? decode(f.content).exercises.length : 0;
    const local = await p.evaluate(() => CATALOG.exercises.length);
    return [!!f && n === local && n > 0, 'programme.json ' + (f ? 'créé, ' + n + ' exercices' : 'absent') + ' · app ' + local];
  },
  'C5 · le programme privé fait foi : une modification dans le dépôt est adoptée': async b => {
    const cat = JSON.parse(REAL_CATALOG.match(/const CATALOG_BUILTIN = ([\s\S]*?);\nconst CATALOG = /)[1]);
    cat.exercises.find(e => e.id === 'x245').nom = 'Waiter curl (version privée)';
    const repo = { files:{ 'programme.json':{ sha:'shaP', content:Buffer.from(JSON.stringify(cat)).toString('base64') } }, n:0 };
    const p = await open(b, { repo }); await p.waitForTimeout(1800);
    const nom = await p.evaluate(() => EBY.x245 && EBY.x245.nom);
    return [nom === 'Waiter curl (version privée)', 'nom affiché : ' + nom];
  },
  'C5 · catalogue public vidé + copie locale : l’app fonctionne hors ligne': async b => {
    const repo = { files:{}, n:0 }; const p1 = await open(b, { repo });   // première visite : copie locale créée
    const cached = await p1.evaluate(() => localStorage.getItem('pds_catalog'));
    const p2 = await open(b, { repo:{ files:{}, n:0 }, emptyBuiltin:true, init:`localStorage.setItem('pds_catalog', ${JSON.stringify(cached)})` });
    const n = await p2.evaluate(() => CATALOG.exercises.length);
    return [n > 0, 'exercices disponibles sans catalogue public : ' + n];
  },
  'C5 · catalogue public vidé, sans copie ni synchro : message clair': async b => {
    const p = await open(b, { repo:{ files:{}, n:0 }, emptyBuiltin:true, init:() => {} });
    const txt = await p.evaluate(() => document.querySelector('#p-sess').innerText);
    return [/Programme non chargé/.test(txt) && !p.errors.length, (txt.split('\n')[0] || '') + (p.errors.length ? ' · erreurs : ' + p.errors.join(' | ') : '')];
  },
  'C5 · aucun détail médical dans les fichiers publics (attendu en échec avant la 2e étape)': async () => {
    const words = /tendinopath|pubien|pubis|pubalgie|rétracté|côté D\b|jambe D\b|SI droite|épaule D\b/i;
    const files = [];
    (function walk(d){ for (const f of fs.readdirSync(d)){ const p = path.join(d, f); if (f === '.git' || f === 'tests' || f === 'node_modules') continue; if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(js|html|json|webmanifest|md|css)$/.test(f) && words.test(fs.readFileSync(p, 'utf8'))) files.push(path.relative(ROOT, p)); } })(ROOT);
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
