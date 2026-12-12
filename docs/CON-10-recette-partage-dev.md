# CON-10 — Partage solo et SEO DEV

Le site statique utilise l’origine HTTPS DEV de `CNAME` pour les canoniques, les balises sociales et les données structurées. Les huit pages publiques sont explorables avec `noindex, follow`. Les trois pages d’administration portent `noindex, nofollow`. Le sitemap DEV reste vide puisque ces pages sont volontairement exclues de l’index.

| Pages publiques | Pages d’administration |
| --- | --- |
| `/`, `/pages/mode.html`, `/pages/categorie.html`, `/pages/leaderboard.html`, `/pages/multijoueur.html`, `/pages/politique-confidentialite.html`, `/pages/proposer-publicite.html`, `/pages/proposer-question.html` | `/pages/admin/dashboard.html`, `/pages/admin/question-edit.html`, `/pages/admin/questions.html` |

La carte locale 1200 × 630 reprend le logo officiel et une image du pont extraite de la vidéo d’accueil. La carte accompagnant le partage natif reprend les valeurs publiques recalculées par CON-9. Facebook et WhatsApp reçoivent la même URL individuelle. L’image de leur aperçu provient de la route `score.png` de CON-9. Son rendu doit encore être harmonisé avec la référence graphique. L’interface Facebook ouvre le dialogue de partage du lien et laisse le joueur rédiger son message.

## Rapports

```bash
npm ci --prefix supabase/share-server
npx playwright test -c playwright.share-dev.config.js
CBQ_DEV_PROJECT_REF=xbsequfhjqdcarsidxxa npx playwright test -c playwright.dev.config.js public-dev.spec.js
PLAYWRIGHT_JSON_OUTPUT_FILE=artifacts/dev-integration/con-10/regression.json npx playwright test --reporter=list,json
```

La première commande produit un rapport HTML et JSON dédié au SEO brut et au rendu PNG sur ordinateur et mobile. La seconde compare le projet autorisé à l’origine du frontend et exerce les parcours publics. La troisième conserve le rapport des tests historiques séparément.

## Parcours de partage réel

1. Vérifier la référence du projet Supabase DEV `xbsequfhjqdcarsidxxa`, l’origine HTTPS CON-9 autorisée, la disponibilité des RPC et les comptes de test dédiés. Renseigner `CBQ_SHARE_ORIGIN` dans la génération du fichier de configuration DEV.
2. Sur le vrai frontend et via OAuth autorisé, terminer une nouvelle partie dédiée. Dans chaque écran de résultat, ouvrir le partage, essayer d’annuler et de soumettre sans consentement, puis saisir un pseudonyme de test et consentir. Vérifier l’absence de création avant consentement et qu’une seule URL est réutilisée par les trois boutons.
3. Enregistrer séparément les résultats sur ordinateur et mobile. Contrôler le fichier natif sur un appareil compatible, puis le partage du lien, la copie et le téléchargement sur un navigateur dépourvu de partage de fichiers. Vérifier le HTML de la page et le PNG via `supabase/share-server/check-dev.mjs`, sur une nouvelle partie dédiée à ce script.
4. Vérifier les aperçus dans Facebook et WhatsApp avec les comptes dédiés autorisés. Comparer les cartes à la référence validée et expurger les preuves des identifiants, liens individuels et secrets. Nettoyer uniquement les lignes et parties créées et inventoriées pour cette recette.
