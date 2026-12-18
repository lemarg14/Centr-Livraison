# Centr Livraison

| Interface | Adresse | Pour qui |
|---|---|---|
| Bureau | `/` | Toi : colis, étiquettes, réception, tournées, réglages |
| Suivi | `/suivi` | Tes clients : numéro de suivi ou QR code de l'étiquette |
| Chauffeur | `/chauffeur#…` | Le chauffeur : lien personnel, à copier dans Réglages |

Tant que `config.js` est vide, tout tourne en **mode démo** (colis fictifs, données dans ton navigateur).

## Mise en ligne

**1. La base Google Sheets (15 min)**
1. Crée une Google Sheet vide, nommée « Centr Livraison » (une nouvelle, pas celle de Centr Supply Ops).
2. Extensions > Apps Script. Efface tout, colle le contenu de `Code.gs`, enregistre.
3. Choisis la fonction `installer`, clique Exécuter, accepte les autorisations (Sheets, Drive pour les preuves, email).
4. Copie la **clé d'accès** affichée dans le journal. Garde-la pour toi.
5. Déployer > Nouveau déploiement > Application Web. Exécuter en tant que : **Moi**. Accès : **Tout le monde**. Copie l'URL qui finit par `/exec`.

**2. Le site (10 min)**
1. Dans `config.js`, colle l'URL entre les guillemets.
2. Mets le dossier sur GitHub, puis importe-le dans Vercel (aucun réglage à changer).
3. Si tu veux une belle adresse : Vercel > Settings > Domains, par exemple `livraison.centrsupply.com`.

**3. Les réglages (5 min)**
1. Ouvre le site, saisis la clé d'accès.
2. Réglages : entreprise, adresse du dépôt, **adresse du site** (elle est dans le QR code des étiquettes, remplis-la avant d'imprimer), format d'imprimante.
3. Ajoute un chauffeur et envoie-lui son lien.

## Imprimer sur la Munbyn
Papier 100 × 150 mm (4 × 6"), échelle 100 %, marges « Aucune », en-têtes et pieds de page décochés. Utilise Chrome.

## Une journée type
1. **Colis** : crée-les un par un ou importe un CSV (export de commandes Shopify accepté), imprime les étiquettes.
2. **Réception** : scanne ce qui arrive au dépôt. Pour un colis à aller chercher, ajoute plutôt un enlèvement dans la tournée.
3. **Tournées** : ajoute les colis, « Optimiser le trajet », « Enregistrer », « Envoyer au chauffeur ».
4. **Chauffeur** : scanne au chargement, démarre, livre avec photo ou signature. Sans réseau, tout s'enregistre sur le téléphone et part dès que la connexion revient.
5. Les échecs reviennent dans « À planifier ».

## Bon à savoir
- La page de suivi n'affiche ni nom, ni adresse, ni téléphone : seulement l'expéditeur, le code postal et la ville.
- Les consignes (code portail…) ne sont pas imprimées sur l'étiquette, seul le chauffeur les voit.
- Adresses, trajets et carte : services gratuits de l'IGN. Les adresses leur sont envoyées pour être localisées. Les heures ne tiennent pas compte des bouchons.
- Les photos et signatures sont dans ton Google Drive, dossier « Centr Livraison — Preuves ».
- Téléphone de chauffeur perdu : Réglages > Modifier > Créer un nouveau lien.
