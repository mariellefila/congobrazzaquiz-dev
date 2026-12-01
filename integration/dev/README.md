# Recette publique sur Supabase DEV

Dans le runner SSH isolé, installer les dépendances verrouillées du dépôt et disposer de Chromium Playwright avec ses bibliothèques système. Une fois la référence confirmée indépendamment par CON-2, l’exporter dans `CON2_APPROVED_DEV_REF` et vérifier que `supabase-config.js` contient l’origine correspondante et la clé publiable DEV. La suite sert ce frontend sur `http://127.0.0.1:4174` et refuse de démarrer si l’origine diffère.

```sh
npm ci
npx playwright test -c playwright.dev.config.js
```

Le rapport est écrit dans `test-results/dev-integration.json`. Chaque scénario exige un HTTP 200 sur la configuration publique d’Auth DEV et l’initialisation du vrai client sur la page d’accueil. Le quiz invité utilise les questions embarquées dans le frontend. Ces scénarios couvrent la navigation et le rendu sur deux formats mobiles ainsi que l’accès invité à la page de contribution.

Pour les parcours avec compte, utiliser le protocole CON-2 et l’origine de retour OAuth autorisée. Avec les comptes dédiés, vérifier chaque fournisseur autorisé, la déconnexion, le profil, l’enregistrement d’une partie et la contribution (consentement, envoi et historique). Pour les parties et propositions écrites, relever les identifiants créés puis appliquer le nettoyage ciblé CON-2. Consigner séparément les résultats, le SHA, les éventuels blocages et le nettoyage, avec des preuves expurgées.

La suite de non-régression utilise `playwright.config.js`. Pour produire son rapport séparé une fois le runner prêt et le projet DEV confirmé :

```sh
PLAYWRIGHT_JSON_OUTPUT_FILE=test-results/regression.json npx playwright test --reporter=list,json
```
