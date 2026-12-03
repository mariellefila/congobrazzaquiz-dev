# Recette multijoueur DEV

Exécuter depuis la racine du dépôt DEV, sur la branche `feat/multijoueur`.

```sh
npm ci
npx playwright install chromium
npm test -- --workers=2
npx playwright test -c playwright.multiplayer-dev.config.js
```

Le scénario multijoueur vérifie la référence Supabase DEV avant tout appel. Il sonde `mp_projection` avec un identifiant nul avant toute connexion et exige une erreur métier d’accès. Le 2 décembre 2026, le précontrôle renvoie `404 PGRST202`. Les parties réseau et salle restent à recetter après mise à disposition de la migration sur DEV par l’opérateur autorisé.

Renseigner `CON6_TEST_CATEGORY_ID` et les paires `CON6_TEST_EMAIL_0` / `CON6_TEST_PASSWORD_0` à `CON6_TEST_EMAIL_4` / `CON6_TEST_PASSWORD_4` via l’environnement autorisé. Le compte 0 anime. Les autres comptes jouent dans des contextes séparés. Le scénario ferme uniquement la partie créée lors de son exécution. Le rapport JSON, le rapport HTML et les captures par rôle sont écrits sous `artifacts/dev-integration/multiplayer/`. Les captures de projection cadrent le contenu uniquement. Éviter de partager les URL de projection, dont le fragment contient le jeton.

Le scénario emploie une connexion Supabase par mot de passe pour les comptes dédiés. Recetter séparément le retour depuis Google et Facebook avec les comptes OAuth dédiés autorisés. Ouvrir un lien d’invitation en session déconnectée, terminer l’authentification puis contrôler le retour au même code et le formulaire pseudo/avatar. En salle, utiliser deux contextes indépendants pour le pad 320 px et la projection 1280 × 720, puis contrôler le plein écran. Vérifier également l’accès refusé avec un lien invalide, une tentative d’entrée au-delà de la capacité, la reprise après coupure et les limites en charge. Ces contrôles restent à consigner séparément.
