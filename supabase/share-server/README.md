# Service de partage solo DEV

GitHub Pages sert le quiz sur `https://dev.congobrazza-quiz.com`. Le sous-domaine
`https://share-dev.congobrazza-quiz.com` pointe vers Traefik sur `konektag-core`.
Le manifeste `k8s-dev.yaml` installe le service dans `cbq-share-dev`, avec
un PVC SQLite et une politique qui interdit les connexions sortantes du pod.

Après consentement, le quiz envoie à `POST /r` le prénom ou pseudo public,
la catégorie, le score, le total et le temps moyen calculés dans le jeu.
La réponse HTTP 201 contient le token. Le service autorise les requêtes
de création depuis l’origine DEV du quiz et Traefik limite leur débit par IP.
Les scores sont déclarés par le jeu. Le pod ne contacte ni Supabase ni un
autre service externe.

`GET` et `HEAD` sur `/r/{token}` et `/r/{token}/score.png` sont publics.
Le HTML renvoie les métadonnées Open Graph et le PNG affiche le score en
1200 × 630. Le navigateur peut aussi télécharger la carte locale du jeu.
Les réponses ne sont pas indexables. La page affiche une version portrait 900 × 1200 par défaut et le PNG
Open Graph 1200 × 630 à partir de 768 px. Le partage natif et le téléchargement
utilisent les mêmes variantes PNG. Incrémenter `imageVersion` à chaque
changement visuel pour renouveler la clé de cache des plateformes sociales.

Construire l’image depuis la racine du dépôt avec `docker build -f supabase/share-server/Dockerfile .`. Le manifeste utilise une image locale
`cbq-share-dev:sqlite-graphics-v5` importée dans le containerd de `konektag-core`.
Pour une mise à jour, importer une image avec un nouveau tag et mettre à jour
le manifeste en conservant le PVC existant. Le front DEV doit publier
`CBQ_SHARE_ORIGIN=https://share-dev.congobrazza-quiz.com`.
