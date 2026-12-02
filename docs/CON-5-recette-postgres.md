# CON-5 — Recette PostgreSQL isolée

## Reproduction

Utiliser un cluster PostgreSQL neuf, réservé au test, démarré sans écoute TCP.
Les rôles, la fonction de lecture du sujet JWT et les utilisateurs de test sont
créés dans ce cluster. Les migrations SQL du dépôt s'appliquent dans l'ordre
historique (schéma initial avant correctif du même jour). La migration Storage
est exclue car elle exige l'infrastructure Supabase Storage.

Depuis la racine du dépôt, avec Node et PostgreSQL installés :

```bash
con5_test_dir=$(mktemp -d /tmp/con5-db.XXXXXX)
mkdir "$con5_test_dir/socket"
initdb -D "$con5_test_dir/data" -U postgres -A trust --no-locale
pg_ctl -D "$con5_test_dir/data" -l "$con5_test_dir/postgres.log" \
  -o "-h '' -k $con5_test_dir/socket" -w start
trap 'pg_ctl -D "$con5_test_dir/data" -m fast -w stop' EXIT
npm install --prefix "$con5_test_dir/deps" pg@8
NODE_PATH="$con5_test_dir/deps/node_modules" MP_TEST_SOCKET="$con5_test_dir/socket" \
  node supabase/tests/multiplayer-postgres.cjs
```

Le script exige une base vierge et vérifie que la connexion passe par un socket
Unix. Le répertoire affiché par `con5_test_dir` peut être supprimé après l'arrêt
du cluster.

## Résultats

Exécution réussie le 2 décembre 2026 avec PostgreSQL 19 bêta fourni par
`embedded-postgres`. Les cas concurrents utilisent des connexions PostgreSQL
distinctes.

| Rôle ou scénario | Vérification |
| --- | --- |
| Animateur | Création, banque insuffisante, minimum au démarrage, démarrage, passage en fin de chrono, progression périmée rejetée, fin, fermeture |
| Joueur réseau | Liste au salon, question et choix visibles, statistiques finales, accès interdit à une autre partie |
| Joueur salle | Liste au salon avec seulement pseudo et avatar, pad limité à A–D, reprise par le même compte, confirmation, résultat absent du pad |
| Projection anonyme | Lecture avec le jeton valide, rotation, question, expiration intégrale malgré toutes les réponses, distribution et classement, statistiques ordonnées à la fin, liste du salon absente, invalidation après fermeture |
| Écritures concurrentes | Deux adhésions pour une dernière place donnent un succès et un quota atteint, deux réponses simultanées du même joueur donnent un succès et un doublon |
| Score et délais | Réponse tardive ou sur ancienne manche refusée, un point par bonne réponse, rang 1/1/3/3, joueurs sans réponse à la dernière manche |
| Maintenance | Suppression en cascade, partie expirée inaccessible et purge réservée au rôle de service |
| Exposition préexistante | `anon` et `authenticated` lisent le corrigé du catalogue solo de test. L'accès direct aux manches multijoueur est refusé pour ces rôles. |

La confidentialité du résultat avant échéance est vérifiée dans les RPC. La
lecture préexistante des réponses du catalogue empêche de conclure à une
protection globale contre la recherche du corrigé. Les libellés mélangés changent
le mappage A–D, et la question réseau ou projetée peut toujours être rapprochée du
catalogue.

## Recette fonctionnelle DEV

En attente d'un mécanisme approuvé pour appliquer la migration dans une instance
Supabase DEV autorisée, de l'identification de cette instance et de comptes
dédiés aux flux Auth/OAuth. La vérification PostgREST et navigateur par rôle, la
non-régression solo avec le backend réel et la recette de capacité jusqu'à 200
joueurs restent à réaliser. La suite PostgreSQL emploie les rôles SQL et des
sujets JWT de test, sans service Auth/OAuth ni frontend.
