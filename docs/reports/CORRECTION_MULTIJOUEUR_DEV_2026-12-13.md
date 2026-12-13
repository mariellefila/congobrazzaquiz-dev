# Correction et classement multijoueur • CBQ DEV

**Le podium est visible en entier dès l’ouverture de la correction aux cinq formats testés.** Sur téléphone, la zone de correction occupe 142,3 px pour « Brazzaville ». La hauteur maximale des barres est de 42 px.

## Comparaison du premier écran

La colonne de gauche montre la branche DEV au commit `4e99478`. La colonne de droite montre le correctif proposé. Les deux utilisent les mêmes dix joueurs fictifs, la même réponse et les mêmes votes. Les captures Chromium sont prises sans défilement, avec réduction des animations. Cliquer sur une capture pour l’ouvrir à sa taille réelle.

### Mobile · 375 × 667

| Avant | Après |
|---|---|
| [![Mobile 375 avant](correction-2026-12-13/375-avant.png)](correction-2026-12-13/375-avant.png) | [![Mobile 375 apres](correction-2026-12-13/375-apres.png)](correction-2026-12-13/375-apres.png) |

### Mobile · 390 × 844

| Avant | Après |
|---|---|
| [![Mobile 390 avant](correction-2026-12-13/390-avant.png)](correction-2026-12-13/390-avant.png) | [![Mobile 390 apres](correction-2026-12-13/390-apres.png)](correction-2026-12-13/390-apres.png) |

### Tablette · 768 × 1024

| Avant | Après |
|---|---|
| [![Tablette 768 avant](correction-2026-12-13/768-avant.png)](correction-2026-12-13/768-avant.png) | [![Tablette 768 apres](correction-2026-12-13/768-apres.png)](correction-2026-12-13/768-apres.png) |

### Projection · 1280 × 720

| Avant | Après |
|---|---|
| [![Projection 1280 avant](correction-2026-12-13/1280-avant.png)](correction-2026-12-13/1280-avant.png) | [![Projection 1280 apres](correction-2026-12-13/1280-apres.png)](correction-2026-12-13/1280-apres.png) |

### Projection · 1920 × 1080

| Avant | Après |
|---|---|
| [![Projection 1920 avant](correction-2026-12-13/1920-avant.png)](correction-2026-12-13/1920-avant.png) | [![Projection 1920 apres](correction-2026-12-13/1920-apres.png)](correction-2026-12-13/1920-apres.png) |

## Mesures

La hauteur est mesurée en pixels CSS du bord supérieur du titre « Correction · Question 7 » au début du bloc de classement, espaces compris. La position du bas du podium est mesurée depuis le haut de la fenêtre, navigation incluse.

| Fenêtre | Correction avant | Correction après | Réduction | Bas du podium après | Marge sous le podium à l’écran |
|---|---:|---:|---:|---:|---:|
| 375 × 667 | 652,5 px | 142,3 px | 78,2 % | 587,6 px | 79,4 px |
| 390 × 844 | 694,9 px | 142,3 px | 79,5 % | 573,1 px | 270,9 px |
| 768 × 1024 | 711,9 px | 145,9 px | 79,5 % | 646,5 px | 377,5 px |
| 1280 × 720 | 690,9 px | 168,3 px | 75,6 % | 652,7 px | 67,3 px |
| 1920 × 1080 | 855,2 px | 202,9 px | 76,3 % | 921,2 px | 158,8 px |

## Cas particuliers

- [Mobile avant, page entière](correction-2026-12-13/375-avant-complet.png) et [mobile après, page entière](correction-2026-12-13/375-apres-complet.png). La ligne personnelle reste identifiée dans le tableau complet.
- [Réponse longue sur mobile](correction-2026-12-13/longue.png). La correction atteint 187,6 px sur trois lignes. Le podium se termine à 615,2 px sur 667.
- [Égalité et zéro vote](correction-2026-12-13/egalite.png). Les deux premiers ont la même hauteur de marche. Les remplissages sont nuls, la lettre et le pourcentage du choix correct restent verts.
- [Ordinateur en mode joueur, 1280 × 720](correction-2026-12-13/ordinateur.png). L’écran conserve la navigation et la position personnelle.

## Périmètre

Les pourcentages utilisent les votes exprimés A à D. Les votes absents sont exclus du dénominateur de ce graphique. Les hauteurs utilisent les proportions non arrondies. Les valeurs affichées sont arrondies à une décimale au maximum. Le bilan final conserve son calcul historique, absences incluses.

Les contrôles de rendu utilisent des états de partie simulés localement. Les six effectifs de 1, 2, 3, 10, 20 et 50 joueurs sont vérifiés sur les cinq résolutions, sans modifier la capacité réelle des modes. Les scénarios couvrent aussi les noms longs, les initiales de secours, les réponses longues, le classement partagé, les proportions et les votes nuls. Aucun parcours OAuth réel ni test de charge dans cette recette.
