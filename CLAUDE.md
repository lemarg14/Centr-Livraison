# Centr Livraison : contexte pour Claude Code
Plateforme de livraison (étiquettes, suivi public, tournées, app chauffeur). En français, utilisateur non développeur. HTML/JS sans build, GitHub + Vercel, base Google Sheets via Apps Script. Séparé de `centr-supply-ops`.

- `moteur.js` : TOUTES les règles métier et le schéma (`TABLES`). Tourne dans le navigateur (démo) et dans Apps Script. `Code.gs` est **généré** : après modif de `moteur.js` ou `outils/serveur-sheets.gs`, lancer `node outils/assembler.mjs` puis `node outils/tests.mjs`, et prévenir qu'il faut redéployer Apps Script (Nouvelle version).
- `commun.js` : `api()`, mode démo (`config.js` vide), Code 128, QR. `trajet.js` : géocodage, itinéraire IGN (1 requête/s, 15 étapes max par appel), optimisation. `etiquettes.js` : impression. `bureau.*`, `suivi.html`, `chauffeur.*` : les 3 interfaces. `sw.js` : hors ligne chauffeur, changer `V` à chaque livraison.
- Arrêts d'une tournée = JSON `tournees.arrets` `[{t:'L'|'E', id, eta, f:'ok'|'echec'|'absent', h}]` (L livraison, E enlèvement ; E toujours avant L pour un même colis).
- Statuts : cree → recu → en_livraison → livre | echec (replanifiable) | retour | annule.
- `suivi` est public : ne jamais y renvoyer de donnée personnelle. Les actions chauffeur doivent rester rejouables sans doublon (file hors ligne).
- Écritures Sheets en texte (apostrophe) et en bloc à la fin : une erreur n'écrit rien.
- Test visuel : `python3 -m http.server` dans le dossier, lien démo `/chauffeur.html#demochauffeurdemochauffeur`.
