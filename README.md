# Guide indépendant du Barioz

Le site [barioz-version-5.vercel.app](https://barioz-version-5.vercel.app/) utilise par défaut le bulletin du domaine. Vérifier le champ `mode` de [/api/public](https://barioz-version-5.vercel.app/api/public) après chaque mise en ligne. En mode `official-source`, les saisies de pistes et de neige de l’équipe restent internes. Les tarifs, événements et réglages généraux sont éditables.

## Développement

Utiliser Node 22 et npm. Exécuter depuis la racine du dépôt.

```sh
npm ci
npx playwright install --with-deps chromium
npm run verify
npm run dev
```

Le serveur démarre sur http://localhost:3000. Le script de vérification lance les tests API et métier, le build et les deux suites Chromium. Les services tiers y sont simulés. Pour la suite transactionnelle installer aussi redis-server et redis-cli, puis lancer `npm run test:redis`. Ce test utilise un socket Unix temporaire sans port TCP. Le workflow Tests du guide exécute les deux commandes sur les branches poussées.

Pour une démonstration isolée sans variables de stockage distant, lancer `npm run demo`, puis `BARIOZ_MODE=team npm run dev`. Les identifiants fictifs proviennent de `seedDemoUsers`. Les scripts de démonstration refusent une base distante. Les données locales résident dans data/db.json, ignoré par Git. Ne jamais copier d’identifiants réels en démonstration.

## Avant la saison

1. Contrôler le [bulletin](https://espacenordiquedubarioz.fr/enneigement), les horaires de Paris, les exceptions dans `src/assets/js/access.js`, les ouvertures et la ligne téléphonique sur la page du domaine. Tester le jour précédent, le jour même et le lendemain. Renouveler les avis sans JavaScript dans le modèle et la traduction du build.
2. Relire les prix du foyer et du refuge, les tranches d’âge, la carte magnétique, les conditions d’achat et le calendrier Epok. L’éditeur utilise des identifiants de prix. Pour modifier la catégorie d’une ligne, mettre à jour le modèle de calcul et ses tests. Renouveler les archives HTML datées dans le build. Les tarifs de concert antérieurs restent internes.
3. Vérifier les coordonnées, le départ des parcours et les règles avec le foyer. Confirmer l’éditeur, le contact privé et les autorisations relatives au logo, aux PDF, à la webcam et aux photos. Les repères graphiques du plan ne sont pas des traces GPS.
4. Si le domaine reprend le service, vérifier les permissions, les horaires, le message et les saisies avant de définir `BARIOZ_MODE=team`. Confirmer les pistes quotidiennement. Une ancienne ouverture ne suffit pas. Revenir au bulletin en retirant cette variable puis redéployer.

## Surveillance et incidents

- Le workflow Bulletin vise les minutes 04 et 34 en UTC. Une visite déclenche également la mise à jour si nécessaire. Un réveil quotidien Vercel à 09 h UTC est indépendant des exécutions GitHub. Ces horaires ne garantissent pas la ponctualité des plateformes.
- [/api/monitor](https://barioz-version-5.vercel.app/api/monitor) indique la date du contenu, la tentative, le dernier succès et le dernier lancement planifié visible sur GitHub. Le moniteur signale une erreur de source, un jour attendu, une lecture expirée ou ambiguë et un retard du planificateur au-delà de 90 minutes. Si GitHub est inaccessible, le diagnostic est indéterminé. De décembre à mars entre 10 h et 17 h à Paris, une anomalie déclenche un échec de workflow et un avertissement dans les logs Vercel. Ajuster ces seuils avec le foyer et vérifier les abonnements aux notifications de workflow.
- Sur les pages pratiques, après 1,2 s d’attente, une seconde requête permet de lire la grille, l’agenda et les réglages indépendamment du bulletin. Elle ne confirme aucune ouverture en mode indépendant.
- Comparer le HTML du domaine avec les tests de `lib/bulletin.js` avant tout changement du lecteur. Une collecte en erreur ne valide aucune ouverture. Une copie navigateur affiche son âge, masque le téléphone et expire les tarifs au bout de sept jours. La liste d’événements exclut les dates passées.
- En cas de poste perdu, utiliser Équipe & droits puis Fermer les sessions, désactiver le compte si besoin et révoquer séparément les accès automatiques. Une déconnexion vise la session courante. Une modification de rôle ou de mot de passe coupe toutes les sessions du compte. Les sessions durent 12 h. Après cette migration, les anciennes sessions exigent une nouvelle connexion.
- Les comptes administrateurs habilités consultent le journal des 90 derniers jours. Il est limité à 500 entrées et les anciennes entrées sont supprimées à la prochaine écriture. Le compte visiteur reçoit une liste fictive, aucun journal ni jeton ni brouillon. Une fiche coach appartient à un seul identifiant. Ne pas saisir de noms de participants ni de données de santé. Pour les accès automatisés, consulter [les repères équipe](docs/equipe.md).

## Publication et restauration

La branche main est publiée par Vercel. Vérifier la prévisualisation, la CI, le commit déployé, les pages et le stockage de [/api/health](https://barioz-version-5.vercel.app/api/health). La production nécessite Redis REST via les variables UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN ou KV_REST_API_URL et KV_REST_API_TOKEN, et SESSION_SECRET. Réserver SETUP_TOKEN à l’amorçage d’une base vide puis le retirer. Pour changer de domaine, définir SITE_URL, rediriger l’ancienne adresse et vérifier les canoniques et les 11 URL du sitemap.

1. En cas de régression applicative, sélectionner le dernier déploiement sain sur Vercel, puis rétablir sa version dans Git avec un commit de retour. Le code et la base ont des cycles de restauration distincts.
2. Pour une restauration de contenu, suspendre les saisies. Exporter un instantané cohérent du stockage avec les fonctions du fournisseur. Conserver la sauvegarde chiffrée hors dépôt, accès limité aux responsables. Relever le commit, la date et les clés. Ne jamais exposer cet export dans une prévisualisation publique.
3. Restaurer dans une base de test isolée. Pour un exercice, utiliser uniquement les blocs fictifs settings, tarifs, events, conditions et trails. Écarter comptes, accès, journal, compteurs, fiches individuelles et cache bulletin. Comparer les cinq blocs et leurs révisions au contenu sauvegardé. Le test Redis reproduit cette relecture sur des clés distinctes.
4. Pour une reprise réelle, conserver la base précédente, valider le contenu et les droits dans un environnement privé avant bascule, vérifier les accès avec un responsable et relire le bulletin du jour. Ne jamais réactiver des sessions ou jetons anciens. Vérifier le retour au service puis rouvrir les saisies.

## Structure

Les pages et composants partagés sont dans src/pages et src/partials. Le build assemble dist et versionne le cache hors connexion. Le serveur local et api/index.js appellent lib/api.js. Le lecteur de bulletin utilise node-html-parser. Les règles de disponibilité et de prix sont dans src/assets/js/access.js, prices.js et lib/pricing.js. Les documents et les photos se trouvent dans src/assets/docs et src/assets/img/photos. Voir [l’historique](docs/historique.md).
