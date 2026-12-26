# Programme de sport

Application web installable sur téléphone et sur ordinateur, pour suivre un programme de rééducation, de mobilité et de musculation. Elle sert à noter les séances, suivre la progression, chronométrer les repos et préparer un bilan pour le kiné.

**Adresse : https://zephear99.github.io/Rehab/**

Le site n'a ni serveur ni compte. Il est fait de fichiers statiques publiés par GitHub Pages, et les données restent sur l'appareil. Une synchronisation facultative passe par un dépôt GitHub privé.

## Ce que fait l'app

- **Séance du jour** : les exercices des programmes prévus ce jour-là, avec les séries (répétitions, charge, tenue), une coche par exercice, la douleur pendant l'effort, puis un bilan de séance (douleur à 24 h, RPE, notes).
- **Reprise des valeurs** : chaque exercice reprend les valeurs de la dernière fois où il a été fait (« repris du… »), et la mention « Record » apparaît quand une valeur est battue.
- **Variantes** : un exercice peut avoir plusieurs formes (A, B, C…). On touche celle qu'on fait vraiment, et chaque variante garde son propre historique. La séance suivante propose la variante faite la dernière fois.
- **Rééducation par étapes** : l'app affiche la semaine de l'étape, le bloc en cours et sa prescription (par exemple « Semaine 5 / 14 · bloc B · 4 × 8 »). Elle signale aussi un changement de bloc et la durée minimale atteinte.
- **Rappel de la douleur à 24 h** : le lendemain d'une séance de rééducation, l'écran du jour demande la douleur en un appui.
- **Minuteur** : repos par exercice, préavis par vibration à 5 s puis à 3, 2 et 1 s, quatre sonneries au choix, vibration de fin, notification téléphone verrouillé. La sortie du son se règle sur « Multimédia » (audible en mode Vibreur) ou « Notification » (ne coupe jamais la musique).
- **Mode salle** : une série à la fois. Les valeurs proposées s'affichent en grand ; « Série faite » valide la série en un geste, lance le repos prévu en plein écran et prépare la suivante. Une valeur se corrige avec − / +. Une série vide ne se valide pas. Onglets par entraînement, barre d'exercices et glissement du doigt restent là ; le mode salle rouvre au même endroit après un rechargement.
- **Repos** : la sonnerie de fin est programmée dès le lancement sur l'horloge audio, elle tombe à l'heure même si le téléphone ralentit l'app. +30 s et Passer la reprogramment ou l'annulent. L'écran reste allumé pendant tout le mode salle.
- **Planning** : une semaine type, avec la possibilité d'ajuster une journée sans toucher au reste.
- **Bibliothèque** : tous les exercices, leurs consignes et les muscles sollicités.
- **Historique** : statistiques, courbes de progression par exercice, séances commencées mais pas clôturées (avec une clôture groupée).
- **Bilan pour le kiné** : un résumé des 6 dernières semaines (étapes, douleur à 24 h, séries des exercices de traitement, variantes, notes), à imprimer ou à enregistrer en PDF.
- **Diagnostic** : ce qui fonctionne sur l'appareil (vibreur, notifications, son, stockage, synchronisation).
- **Hors ligne** : l'app fonctionne sans réseau une fois ouverte une première fois.

## Installer l'app

- **Android (Chrome)** : ouvrir l'adresse ci-dessus, puis menu ⋮ → *Installer l'application*.
- **Ordinateur (Chrome, Edge)** : icône d'installation à droite de la barre d'adresse.
- **Après une mise à jour du site** : sur le téléphone, fermer complètement l'app puis la rouvrir deux fois. Sur ordinateur, faire Ctrl + F5. La nouvelle version peut mettre jusqu'à une quinzaine de minutes à arriver.

## Où sont les données

- Les séances et le planning sont enregistrés **dans le navigateur de chaque appareil**. Ils ne sont pas dans ce dépôt.
- **Sauvegarder** (la disquette) : avec la synchronisation activée, la sauvegarde part sur GitHub. Sinon, elle est écrite dans un fichier sur l'appareil.
- **Exporter / Importer** : une copie JSON datée, à garder en sécurité ou à importer sur un autre appareil.

### Synchronisation entre appareils (facultative)

Les données partent dans un **dépôt GitHub privé, distinct de celui-ci**, sous la forme d'un fichier `sauvegarde.json`. Chaque appareil récupère la dernière version à l'ouverture. La fusion garde, pour chaque séance et pour le planning, la version modifiée le plus récemment.

Pour la mettre en place :
1. Créer un dépôt **privé** sur GitHub. L'app refuse un dépôt public.
2. Créer une clé d'accès *fine-grained* : *Settings → Developer settings → Personal access tokens → Fine-grained tokens*. Lui donner accès **uniquement à ce dépôt privé**, avec la permission *Contents : Read and write*, et une date d'expiration.
3. Dans l'app : *Synchronisation GitHub*, puis le nom du dépôt (`pseudo/nom-du-depot`) et la clé, et enfin *Connecter*. À faire sur chaque appareil.

La clé reste dans le navigateur de l'appareil. Elle ne doit **jamais** être écrite dans ce dépôt, ni envoyée à qui que ce soit. Quand elle expire, il suffit d'en créer une nouvelle et de la coller dans l'app. L'écran *Diagnostic* permet de tester la connexion.

## Organisation du code

Pas de framework ni d'étape de compilation : du HTML, du CSS et du JavaScript chargés directement par le navigateur.

| Fichier | Rôle |
|---|---|
| `index.html` | La page et la structure de l'interface |
| `css/app.css` | Les styles et les thèmes |
| `js/stats.js` | **Tous les calculs du reporting** (séries faites, muscles, progression, douleur, semaines). Règles de comptage en tête du fichier |
| `js/catalog.js` | Charge le programme : la copie gardée sur l'appareil, sinon rien. **Aucun contenu ici** : le programme est dans le dépôt privé |
| `js/app.js` | Le cœur de l'app : séance, variantes, historique, records, planning, bibliothèque, mode salle |
| `js/timer.js` | Le minuteur : sonneries, vibrations, préavis, notifications, écran verrouillé |
| `js/backup.js` | Sauvegarde, export, import et menu des réglages |
| `js/sync.js` | La synchronisation avec le dépôt GitHub privé |
| `js/report.js` | Le bilan pour le kiné et l'écran Diagnostic |
| `js/main.js` | Le démarrage et l'enregistrement du service worker |
| `sw.js` | Le service worker : fonctionnement hors ligne et mises à jour |
| `manifest.webmanifest`, `icon*.png`, `icon.svg` | L'installation comme application et les icônes |
| `fonts/` | Des polices hébergées localement (non utilisées pour l'instant : l'app charge ses polices depuis Google Fonts) |

## Modifier le programme

Le programme (exercices, règles, étapes) est un fichier **`programme.json` dans le dépôt privé de synchronisation**, pas dans ce dépôt public. L'app le récupère à chaque synchronisation et en garde une copie sur l'appareil pour le hors ligne. Pour le modifier, on édite ce fichier dans le dépôt privé ; l'app adopte la nouvelle version à l'ouverture suivante.

Chaque exercice ressemble à ceci :

```js
{
  "id": "x245",            // identifiant unique : ne jamais le réutiliser
  "prog": "musc-dos-stat", // programme auquel il appartient
  "ord": 5,                // ordre d'affichage dans le programme
  "nom": "Waiter curl",
  "rep": "3 × 15",         // prescription
  "desc": "Explication. · Tempo : lent · Repos : 45-60s",
  "cible": "Biceps",
  "mus": { "p": ["biceps"], "s": ["forearms"] }   // muscles principaux et en soutien
}
```

- **Consignes** (`desc`) : les parties sont séparées par ` · `. Les parties qui commencent par `Tempo :`, `Repos :` ou `Alternative :` sont reconnues et rangées à part. Une phrase qui contient `PAS`, `JAMAIS`, `STOP`, `SEULEMENT` ou `ATTENTION` (en majuscules) est affichée en *Vigilance*.
- **Variantes** : deux façons de faire, cumulables.
  - Dans le nom : `"A   /   (B) B   /   (C) C"`, avec les prescriptions séparées par ` · ` dans `rep`. Les variantes partagent alors les consignes et les muscles.
  - Avec un objet `variante` (ou une liste `variantes`), qui a son propre `nom`, `rep`, `desc`, `mus` et `cible`. `"avant": 0` indique que les anciennes séances, faites avant l'ajout de la variante, comptent comme variante A.
- **Historique partagé** : `"hist": "x243"` relie un exercice à un autre présent dans une autre séance. Les dernières valeurs, les records et les courbes sont alors communs.
- **Record inversé** : `"inverse": true` pour un exercice où une charge plus faible est un progrès (tractions assistées).
- **Retirer un exercice** : ne pas le supprimer, mais remplacer son `prog` par un programme qui n'existe pas (par exemple `"retire-musc-dos-dyn"`). Il disparaît des nouvelles séances et reste visible dans l'historique, sous « Exercices retirés du programme ».
- **Rééducation par étapes** : les `blocs` d'un programme (`"sems": "S4-S8"`, `"presc": "4 × 8"`) et la mention `Durée X à Y semaines` dans `meta` alimentent le suivi d'étape. Un exercice dont `rep` vaut « voir bloc A/B/C » prend la prescription du bloc en cours.

## Publier une nouvelle version

1. Modifier les fichiers.
2. Dans `sw.js`, **augmenter `VERSION`** (par exemple de `v32` à `v33`). C'est ce qui force les téléphones à télécharger la nouvelle version.
3. Pour **un nouveau fichier**, l'ajouter aussi à la liste `CORE` de `sw.js`. Sinon, il ne fonctionnera pas hors ligne.
4. Envoyer sur la branche `main`. GitHub Pages republie automatiquement le site (suivre l'onglet *Actions*).

## Tests

`node tests/stats.test.js` (moteur de calcul, sans navigateur), `node tests/rapide.test.js`, `node tests/salle.test.js` (mode salle et repos) et `node tests/confidentialite.test.js` (Node 18 ou plus, Playwright avec Chromium). Ils utilisent un programme fictif (`tests/fixture-programme.json`) : aucune donnée réelle dans ce dépôt.
