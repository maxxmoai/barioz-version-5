## Repères du 26 décembre 2026

Les tarifs 2026–2027 sont relevés sur les pages du foyer, du refuge et des animations. Seules les anciennes grilles identiques aux données initiales sont remplacées. Après une modification manuelle, actualiser la date du relevé. L’accueil officiel est contrôlé avec le bulletin pour détecter le numéro provisoire vérifié. Une suppression de cette annonce rétablit le numéro habituel.

Les fiches reprennent les deux plans PDF. Les points sont des repères graphiques, pas des traces GPS. Les alertes utilisent le stockage de session et nécessitent un onglet actif. Les favoris et le thème sont locaux. La fiche anglaise est accessible à /en. Pour un futur domaine, définir SITE_URL et configurer la redirection chez Vercel après vérification de propriété.

## Guide indépendant du Barioz

Installer Node 22 ou plus récent et lancer `npm ci`, puis `npm test` et `npm run dev`. Le serveur local génère des comptes de démonstration. Ne jamais exposer ce serveur en production.
### Suivi et espace coach

La date du bulletin vient du foyer. L’heure de vérification correspond à la lecture par le serveur. Le changement détecté correspond à la première lecture où les données extraites diffèrent de la lecture réussie précédente. Le premier relevé établit la référence. Une erreur conserve la date du changement précédent et masque les ouvertures. Les créneaux commencent à 00 et 30 minutes. Une visite peut donc rafraîchir la source avant le passage programmé.

Dans Équipe & droits, choisir le rôle Coach pour un compte dédié. Ce rôle peut préparer sa propre séance dans /admin#coach. Un administrateur dispose aussi de sa propre fiche. Une fiche par compte, sans liste nominative. L’enregistrement remplace la fiche du compte. Le bouton Copier ne transmet aucun message. Les parcours restent à confirmer le jour de la séance.


Par défaut, le site public lit https://espacenordiquedubarioz.fr/enneigement via le serveur. Le workflow Bulletin appelle l’API aux minutes 04 et 34 de chaque heure UTC. Le premier visiteur de chaque créneau peut aussi déclencher la lecture. Redis garde un bulletin séparé des données de l’équipe. Après erreur, un nouvel essai est possible après dix minutes. Le site masque les ouvertures si la lecture échoue ou si la date diffère du jour à Paris. Les cases vides ne confirment aucune ouverture. La date de damage concerne le domaine.

Si le contrôle GitHub échoue, comparer les colonnes, les noms et la date du bulletin avec `lib/bulletin.js`, puis tester via `npm test`. En cas de changement de domaine, adapter le workflow et SITE_URL. Surveiller les exécutions programmées, notamment en période d’inactivité du dépôt.

Avant toute reprise par le foyer, vérifier les comptes, tarifs, événements, horaires, autorisations de diffusion et données internes. Pour réactiver les saisies de conditions de l’équipe, définir BARIOZ_MODE=team puis redéployer et adapter la mention de guide indépendant. Les tarifs et événements restent gérés localement dans les deux modes.

## Utiliser le guide

- `/conditions` affiche les ouvertures confirmées du jour. `/pistes` conserve le catalogue, les filtres et les deux PDF. Le bouton d’agrandissement du plan donne accès à trois niveaux de zoom.
- `/foyer#budget` estime une sortie pour plusieurs personnes, avec ou sans location. Les montants viennent des tableaux de l’équipe, hors offres groupe et support magnétique. Si un intitulé change, vérifier la correspondance dans `src/assets/js/guide.js`. Une valeur manquante ou ambiguë suspend le calcul.
- `/evenements` filtre les rendez-vous par activité. Les dates, les prix et les horaires restent à confirmer par le foyer. Les huit tracés simplifiés de la page Accès sont issus d’OSRM et OpenStreetMap, vers le parking du foyer (45.3251063, 6.0474712). Les durées sont arrondies à cinq minutes hors trafic et neige. Si le parking change, recalculer les tracés et mettre à jour le contrôle de destination de guide.js. Les liens de trajet de la page Accès utilisent les coordonnées configurées dans l’espace équipe.
- `/admin` conserve les rôles existants. Les liens des trois plans locaux restent valides lors de la sauvegarde des réglages.

### Vérifier une modification

Lancer `npm ci`, `npm test` puis `npm run build` avec Node 22. Pour les parcours Chromium, installer Playwright dans un environnement de développement, installer son navigateur Chromium puis lancer `node tests/e2e.mjs`. La variable CHROMIUM permet d’indiquer un autre exécutable. Ces parcours utilisent le mode équipe, des comptes locaux et une base temporaire. Les tests de bulletin couvrent le mode indépendant. Les scénarios d’agenda utilisent les dates de la saison 2026–2027 et devront être actualisés quand elles seront passées.

Vérifier après publication le chemin `/api/public`, la date du bulletin, la date de lecture et les ouvertures, puis comparer avec la source officielle. Contrôler les exécutions dont l’événement est `schedule` dans GitHub Actions. Un lancement manuel réussi ne valide pas les échéances automatiques.

---

Documentation historique du projet initial

# Espace Nordique du Barioz — site + espace équipe

Refonte complète de espacenordiquedubarioz.fr : site public (10 pages) et **espace équipe** (`/admin`) où le dameur, l'équipe du foyer et les bénévoles mettent à jour l'état des pistes, la neige, les événements, etc., chacun selon ses droits.

Aucune dépendance npm (Node ≥ 22). Hébergement prévu : Vercel (pages statiques + 1 fonction `/api`).

## Lancer en local
```bash
npm run dev          # build + http://localhost:3000
npm run demo         # (autre terminal) données d'hiver fictives
npm test             # tests API (19 groupes)
SHOTS=./shots node tests/e2e.mjs   # tests navigateur (nécessite Playwright)
```
Comptes démo (local uniquement) : `admin@`, `foyer@`, `dameur@`, `benevole@`, `visiteur@barioz.local` — mot de passe `barioz-demo-2026`.

## Structure
- `src/pages/*.html` : pages ; `src/partials/` : en-tête, pied de page ; `src/assets/` : CSS/JS/images
- `build.mjs` : assemble `src/` → `dist/` (sitemap, robots inclus)
- `lib/api.js` : toute l'API ; `lib/perms.js` : **table des autorisations** ; `lib/store.js` : stockage
- `api/index.js` : fonction Vercel ; `server.mjs` : serveur local

## Photos et documents
Les photos du site sont dans `src/assets/img/photos/` (`hero`, `foyer`, `refuge`, `pistes`, `soirees`, `association`, `plan-acces`, `plan-pistes`) ; remplacez un fichier du même nom (.jpg/.webp/.png) pour changer l'image, sans toucher au code. Sans fichier, une illustration vectorielle prend la place (c'est le cas de la photo « scolaires », à ajouter si vous en avez une). Le cadrage de chaque photo se règle dans `build.mjs` (`FOCUS`). L'image de partage (réseaux, messageries) est `src/assets/img/og.jpg` (1200×630).
Les PDF (plan des pistes, parcours raquette) sont dans `src/assets/docs/` ; leurs adresses se changent dans l'admin > Infos du site.

## Déploiement Vercel
1. Importer le dépôt GitHub dans Vercel (build/output déjà définis dans `vercel.json`).
2. **Base de données** : Vercel → Storage → Marketplace → *Upstash Redis* (gratuit), connecter au projet (variables `KV_REST_API_URL` / `KV_REST_API_TOKEN` ajoutées automatiquement). Sans cela, les données ne sont PAS conservées (`/api/health` → `"persistent": false`).
3. Variables d'environnement : `SESSION_SECRET` (longue chaîne aléatoire), `SETUP_TOKEN` (jeton temporaire).
4. Créer le premier administrateur (une seule fois) :
```bash
curl -X POST https://VOTRE-SITE/api/setup -H "Content-Type: application/json" \
  -d '{"setupToken":"<SETUP_TOKEN>","name":"Prénom Nom","email":"vous@exemple.fr","password":"10 caractères minimum"}'
```
Puis supprimer `SETUP_TOKEN`. Les autres comptes se créent dans `/admin` → Équipe & droits.

## Damage automatique
`/admin` → Équipe & droits → *Accès automatiques* : crée un jeton aux droits limités (ex. « damage seulement »). Un raccourci téléphone, un script ou un capteur envoie ensuite :
```bash
curl -X POST https://VOTRE-SITE/api/ingest/grooming -H "Authorization: Bearer bzd_..." \
  -H "Content-Type: application/json" -d '{"all":true}'      # ou {"ids":["s1","s2"]}
```
`/api/ingest/conditions` accepte températures / neige selon les droits du jeton.

## Autorisations par défaut (modifiables dans l'admin)
| Droit | Admin | Équipe foyer | Dameur | Bénévole refuge |
|---|:-:|:-:|:-:|:-:|
| Ouvrir/fermer la saison | ✓ | ✓ | | |
| Neige au foyer | ✓ | ✓ | ✓ | |
| Neige au refuge | ✓ | ✓ | ✓ | ✓ |
| Températures, humidité, état neige | ✓ | ✓ | ✓ | |
| Risque d'avalanche | ✓ | ✓ | | |
| Message d'information | ✓ | ✓ | | |
| Ouvrir/fermer une piste | ✓ | ✓ | ✓ | |
| Déclarer un damage | ✓ | ✓ | ✓ | |
| Événements et soirées | ✓ | ✓ | | ✓ |
| Horaires, téléphone, liens | ✓ | ✓ | | |
| Tarifs | ✓ | | | |
| Comptes, autorisations, accès auto, journal | ✓ | | | |

Sécurité : mots de passe hachés (scrypt), session HttpOnly, droits revérifiés côté serveur, journal de toutes les modifications, limitation des tentatives de connexion, en-têtes CSP.

## Points à vérifier avant ouverture publique
- Tarifs et dates repris de l'ancien site (relevé le 20/11/2026) : les relire dans `/admin` → Tarifs. Les cellules « 62 / 80 » du tableau forfaits (prévente / tarif normal) sont une interprétation de l'ancien tableau.
- PDF des plans de pistes : liens encore vers l'ancien site ; à copier dans le projet avant de couper l'ancien site.


## Nouveautés v2

- **Boutons ouvrir/fermer/damée instantanés** : l'écran change tout de suite, l'envoi part en arrière-plan (file d'attente, un seul changement à la fois par piste, retour arrière + message en cas d'échec). L'admin lit `/api/public?fresh=1` (jamais mis en cache) ; le public garde un cache CDN de 10 s.
- **Météo de secours** (Open-Meteo, gratuit, sans clé) : un champ neige/température/humidité laissé vide, ou saisi il y a plus de 30 h, est complété par une estimation de modèle, affichée « estimation météo ». Coordonnées modifiables dans Infos du site ; `WEATHER_DISABLED=1` désactive. Estimation grossière : la saisie du dameur reste la référence.
- **Webcam intégrée** (accueil + conditions) : rafraîchie chaque minute, clic = agrandir, lien conservé (`webcamPageUrl`), message clair si indisponible.
- **Plan des pistes** intégré sur /pistes (clic = agrandir), boutons PDF conservés. L'image pointe encore vers l'ancien hébergement : avant de couper l'ancien site, déposez `plan-pistes.jpg`/PDF dans ce dépôt et changez les URL dans Infos du site.
- **Carte OpenStreetMap** intégrée sur /acces (repère au col du Barioz, coordonnées modifiables).
- **Compte « Visiteur (démo)»** : voit tous les écrans comme un admin, e-mails masqués, aucune écriture possible (refus serveur 403). Créez-le dans Équipe & droits > Comptes avec le rôle « Visiteur (démo) ».


## Nouveautés v6 (refonte visuelle et technique)

- **Direction artistique** : photo pleine page à l'accueil, « tableau d'affichage » des conditions (neige, pistes ouvertes, dernier damage) en bas du premier écran, tuiles de tailles différentes, événements en lignes à filets, motif « traces de damage » (deux filets parallèles). Thème clair/sombre automatique.
- **Polices libres (OFL), auto-hébergées** dans `src/assets/fonts/` : Bitter (titres) et DM Sans (texte), 62 Ko au total. Pour en changer : remplacer les `.woff` et ajuster `--serif` / `--sans` dans `site.css`.
- **Images** : chaque photo existe en `.jpg` (repli) et en `.webp` de plusieurs largeurs (`nom-480.webp`…). Si vous remplacez une photo, régénérez les `.webp` (ou supprimez-les : le site utilisera alors le `.jpg` seul). Le plan des pistes passe de 1,5 Mo à 180–880 Ko selon l'écran.
- **Réseau faible** : `/api/public` limité à 6 s puis dernière version connue (localStorage), service worker (`src/sw.js`) qui garde pages, styles, polices et dernières conditions en cache. Désactivé automatiquement sous Playwright (`navigator.webdriver`).
- **Application installable** : `manifest.webmanifest` + icônes (le dameur peut « ajouter à l'écran d'accueil »).
- **SEO** : titre d'accueil avec le nom du lieu, JSON-LD `SportsActivityLocation` (généré au build depuis `lib/seed.js`) et `Event` (généré côté navigateur depuis l'API), `og:image:alt`.
- **CSP stricte** : plus aucun `style=""` ni `'unsafe-inline'`. Le serveur local envoie la même CSP que Vercel (`vercel.json`), donc les tests la vérifient.
- **Cache Vercel** : CSS/JS versionnés (`?v=empreinte`) et polices en `immutable` 1 an ; images 1 jour.
- **Espace équipe** : bug « null » corrigé, boutons ≥ 52 px, thème sombre (travail de nuit), champs non autorisés masqués, remarques repliées, onglets accessibles (flèches), bandeau « pas de connexion », bouton Enregistrer toujours visible, liste des pistes avant les mesures.
- Le README ci-dessus mentionnant l'ancien hébergement du plan est obsolète : plan et PDF sont maintenant dans `src/assets`.
