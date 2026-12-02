# Contrat RPC multijoueur v1

Toutes les fonctions renvoient un objet JSON. Utiliser les catégories du catalogue existant. Les identifiants de manche commencent à 1. Les paramètres ci-dessous sont les clés de l'objet passé à `supabase.rpc`.

| RPC | Paramètres | Appelant |
| --- | --- | --- |
| `mp_create` | `p_mode` (`network` / `room`), `p_category_id`, `p_question_count`, `p_seconds`, `p_max_players` | Compte connecté |
| `mp_join` | `p_code`, `p_name`, `p_avatar` (texte optionnel) | Compte connecté |
| `mp_state` | `p_game_id` | Animateur ou joueur membre |
| `mp_projection` | `p_game_id`, `p_token` | Lecteur du lien salle |
| `mp_projection_link` | `p_game_id` | Animateur salle |
| `mp_start` | `p_game_id` | Animateur |
| `mp_next` | `p_game_id`, `p_round` (manche affichée) | Animateur |
| `mp_answer` | `p_game_id`, `p_round`, `p_choice` (`A`–`D`) | Joueur membre |
| `mp_close` | `p_game_id` | Animateur |

Création et adhésion renvoient `game_id` et `code`. Le front encode dans le QR son URL de participation avec le code et préserve ce code au retour de connexion. Conserver `game_id` localement pour reprendre via `mp_state` avec le même compte. Une nouvelle adhésion du même membre récupère la partie même après démarrage. Le pseudo initial est conservé. L'animateur pilote sans participer au score.

`mp_projection_link` renvoie `game_id` et `token`. Chaque appel remplace le lien précédent. Placer le token dans le fragment de l'URL de projection et le passer uniquement à `mp_projection`. Le token a une durée de vie limitée par celle de la partie. Il ne donne aucun droit de mutation.

`mp_state` et `mp_projection` renvoient `game_id`, `mode`, `phase` (`lobby`, `question`, `results`, `finished`), `round` (0 au salon), `question_count`, `server_now` et `deadline` (horodatages ISO, échéance nulle au salon). Sondage recommandé chaque seconde. Le front recale le compte à rebours sur l'horloge serveur à chaque lecture. L’animateur reçoit `code` et `players`. Pendant `lobby`, les joueurs membres des deux modes reçoivent aussi `players`. Ce tableau contient uniquement des objets `{name: string, avatar: string | null}`, est vide en l’absence de joueurs et est réservé aux appels `mp_state` autorisés pour la partie. Le joueur reçoit `answered` et `choice_ids` pour la manche courante. L'animateur, la projection et le joueur réseau reçoivent `question` (objet `text`, `image`, `choices` associant A–D aux libellés) en cours de manche et pendant les résultats. Le pad salle conserve uniquement l'état et les identifiants nécessaires.

À l'échéance, le dashboard reçoit `result` avec `correct_choice`, `distribution` (A–D), `unanswered` et `ranking` (objets `name`, `avatar`, `score`, `rank`). Après le dernier `mp_next`, en phase `finished`, `result.ranking` contient le classement final et `result.question_stats` contient un tableau trié par numéro de manche (à partir de 1). Chaque élément a la forme `{round: number, correct_choice: 'A' | 'B' | 'C' | 'D', distribution: {A: number, B: number, C: number, D: number}, unanswered: number}`. Seuls l’animateur, les joueurs membres en mode réseau et la projection salle munie d’un jeton valide reçoivent ce récapitulatif. Les statistiques contiennent des compteurs agrégés par manche. Rang de compétition partagé (1, 1, 3). Les téléphones salle suivent la phase et la projection porte le dashboard.

Les mutations simples renvoient `ok: true`, la réponse renvoie `accepted: true`. Une réponse enregistrée est immuable et un doublon renvoie `MP_ALREADY_ANSWERED`. Après une perte réseau, relire `answered`. Les autres erreurs métier portent un message `MP_AUTH_REQUIRED`, `MP_FORBIDDEN`, `MP_NOT_FOUND`, `MP_INVALID_INPUT`, `MP_NOT_ENOUGH_QUESTIONS`, `MP_NOT_ENOUGH_PLAYERS`, `MP_FULL`, `MP_INVALID_PHASE`, `MP_STALE_ROUND` ou `MP_DEADLINE`.

Bornes de départ à valider en charge: 2–10 joueurs réseau, 4–200 en salle, 1–30 questions, 5–120 secondes par question. Une partie expire après 24 h. L'animateur peut fermer sa partie via `mp_close`; l'exploitation peut purger les parties expirées via la fonction réservée au rôle de service.

Le catalogue solo existant accorde aux rôles clients la lecture directe de `questions.answer`. Le contrat multijoueur filtre son propre résultat jusqu'à l'échéance. Le catalogue reste une source indépendante de corrigés et empêche de garantir une étanchéité globale.
