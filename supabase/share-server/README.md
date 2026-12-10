# Contrat de partage solo DEV

GitHub Pages continue à servir le quiz. Le service Node 24 sert les résultats sur une origine HTTPS DEV dédiée, derrière un proxy TLS. Le domaine partagé de Supabase réécrit les réponses HTML des Edge Functions en texte brut. Un domaine Supabase personnalisé serait une autre option d’hébergement. [Limites Supabase](https://supabase.com/docs/guides/functions/limits)

## Création côté quiz

1. Conserver le `game_id` renvoyé par `record_solo_game` pour la partie terminée.
2. Après une action explicite du joueur, présenter le prénom ou pseudonyme choisi et expliquer que le lien donne un accès public au prénom, score, catégorie et temps moyen. Demander l’accord avant l’appel.
3. Appeler avec la session Supabase du joueur

   ```js
   const { data: token, error } = await supabase.rpc('create_solo_result_share', {
     p_game_id: gameId,
     p_first_name: firstName,
     p_consent: true,
   });
   ```

4. Sur succès, utiliser `${SHARE_ORIGIN}/r/${token}` pour Facebook, WhatsApp et la copie. Le PNG est à `${SHARE_ORIGIN}/r/${token}/score.png` (1200 × 630). Les deux URL acceptent GET et HEAD anonymes. Une relance avec le même jeu retourne le lien initial et conserve le prénom initial.

Le corps de création est un UUID JSON. Les erreurs sont 400 pour accord ou prénom invalide, 404 pour partie inconnue ou appartenant à un autre compte, 422 pour historique invérifiable et 429 au-delà de dix nouvelles publications par joueur et par heure. Le rôle anonyme ne possède pas le droit d’exécuter la création. Les deux routes publiques renvoient 404 sans résultat et 503 si la lecture DEV échoue.

Le score publié est recompté avec le corrigé DEV pour chaque réponse distincte et compatible avec la catégorie. Le temps est calculé à partir des durées déclarées par le client. Le flux solo existant soumet les réponses en fin de partie et expose le corrigé dans le client statique. Prouver le déroulement réel ou mesurer le temps côté serveur nécessiterait un flux solo à sessions et réponses validées au fil du jeu. Les parties issues du catalogue statique ne peuvent être publiées que si leurs identifiants, options et catégories correspondent au catalogue DEV.

Les UUID générés aléatoirement sont le seul accès public. La table reste privée et la lecture publique ne retourne que le prénom choisi, la catégorie, le score, le total et le temps moyen. Supprimer la ligne de partage retire les routes et laisse intacte la partie. Les plateformes sociales peuvent conserver leurs aperçus en cache. Les réponses HTTP portent `noindex` et les crawlers sociaux accèdent aux deux routes sans authentification.

## Mise en service et recette

Après autorisation, appliquer la migration uniquement sur le projet DEV confirmé `xbsequfhjqdcarsidxxa`. Héberger le service avec `CBQ_DEV_SUPABASE_URL=https://xbsequfhjqdcarsidxxa.supabase.co`, `CBQ_DEV_PUBLIC_KEY` (clé publiable DEV), `CBQ_SHARE_ORIGIN` (origine HTTPS exacte sans barre finale) et éventuellement `PORT`. Lancer `node supabase/share-server/server.mjs` derrière le proxy de cette origine. Configurer une limite de requêtes publiques par IP au proxy. Le quiz reste sur son origine actuelle.

Utiliser deux comptes dédiés et un parcours OAuth autorisé sur le vrai frontend DEV. Terminer une partie connue avec le premier compte. Fournir l'identifiant de cette nouvelle partie et les jetons de sessions dédiées au script via les variables d'environnement décrites dans celui-ci. Vérifier également l'aperçu à partir des URL brutes, avec les agents utilisateurs sociaux, puis supprimer uniquement la ligne créée pour le test et les fixtures préalablement inventoriées. Conserver le rapport HTTP expurgé séparément de la suite historique.
