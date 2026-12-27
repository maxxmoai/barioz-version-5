# Repères de l’équipe

La matrice active est consultable dans Équipe & droits. Les données de damage sont internes tant que le mode public utilise le bulletin du domaine.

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
