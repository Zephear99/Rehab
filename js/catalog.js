/* Catalogue des programmes et exercices (données, sans logique).
   Le programme vit dans le dépôt PRIVÉ de synchronisation (programme.json) : l'app en garde une copie sur l'appareil
   (pds_catalog) et l'utilise en priorité. CATALOG_BUILTIN est vide : aucun contenu de santé sur le site public. */
const CATALOG_BUILTIN = {"programs":[],"exercises":[],"regles":[],"muscles":{}};
const CATALOG = (() => {
  try { const c = JSON.parse(localStorage.getItem('pds_catalog')); if (c && Array.isArray(c.programs) && Array.isArray(c.exercises) && c.exercises.length) return c; } catch(e){}
  return CATALOG_BUILTIN;
})();
