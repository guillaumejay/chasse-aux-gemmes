# Chasse aux Gemmes

Un jeu de puzzle HTML5 en vue isométrique proposant deux modes :
- **Mode Original** : 62 niveaux créés sur mesure, rangés par difficulté.
- **Mode Classique** : les **80 niveaux officiels de Rich Diamond (1999)** avec toutes leurs mécaniques d'origine.

On ramasse toutes les gemmes d'un niveau, puis on rejoint la sortie, en poussant rochers et caisses au bon endroit.

**Jouer :** https://guillaumejay.github.io/chasse-aux-gemmes/

## Règles

Le personnage avance d'une case à la fois. Rien ne presse : tout se joue au tour par tour, et chaque coup peut être annulé.

| Élément | Règle |
|---|---|
| Gemmes et sortie | La sortie s'illumine quand toutes les gemmes sont ramassées. |
| Rocher | Comble la lave et les trous, coule dans l'eau. En mode Classique, un rocher s'amorce quand on passe dessous puis descend d'une case par tour. |
| Caisse | Flotte sur l'eau (fait un pont) et comble les trous, brûle dans la lave. En mode Classique, certaines caisses cachent une clé dessous. |
| Statues / Flèches | En mode Original, les statues tirent en ligne droite (un objet protège). En mode Classique, les flèches (`<` `>`) sont poussables et se lancent quand on passe devant elles, puis avancent d'une case par tour : on peut les distancer (règle vérifiée sur les démos enregistrées du CD d'origine). |
| Pentes & bascules | En mode Classique, `/` et `\` dévient rochers et flèches à 90° ; les bascules (`l`/`r`) dévient puis pivotent. |
| Bombes & murs cassables | Les bombes explosent en 3×3 (réaction en chaîne) et détruisent les murs fissurés (`b`). Les murs temporisés (`d`/`e`) s'effondrent au bout de 3 ou 10 tours. |
| Pilules de force | Donnent 15 tours de super-force : pousser plusieurs objets d'un coup, casser les murs fissurés en 1 coup et écraser les monstres. |
| Herbe, treillis & rebondisseurs | L'herbe est mangée en marchant dessus mais bloque les objets. Le treillis laisse passer le personnage mais bloque objets et monstres. Les rebondisseurs stoppent les glissades. |
| Clés et portes | Jusqu'à 4 couleurs (rouge, bleue, verte, jaune), plus des portes libres et des portes à sens unique. |
| Plaques et grilles | En mode Original, toutes les plaques ouvrent la grille. En mode Classique, 8 canaux colorés indépendants activables par le joueur, un objet ou un monstre. |
| Glace, glace fine & dalles fragiles | On glisse jusqu'au premier obstacle. La glace fine se fissure puis casse en eau ; les dalles fragiles s'effondrent derrière toi. |
| Cases cachées | Les cases `?` (sol, mur, gemme, glace, rebondisseur) se révèlent dès qu'on s'en approche. |
| Téléporteurs | On ressort sur le jumeau, objets compris, sauf s'il est occupé. |
| Monstres | Patrouilleurs, longeurs de murs, aliens, araignées (poursuivent et glissent sur la glace) et robots (endormis hors de portée, ils se réveillent à 3 cases, poursuivent le joueur et le foudroient s'il reste collé à eux). |

## Commandes

| Action | Clavier | Tactile |
|---|---|---|
| Se déplacer | Flèches ou ZQSD (← ↖, ↑ ↗, → ↘, ↓ ↙) | Glisser le doigt en diagonale, ou les quatre boutons |
| Annuler un coup | Retour arrière ou U | Bouton Annuler |
| Attendre un tour (mode Classique) | Espace ou P | Bouton Attendre |
| Recommencer | R | Bouton Recommencer |
| Zoom / Caméra | V | Bouton Zoom (Auto / Vue / Proche) |
| Menu | Échap | Bouton Menu |

## Niveaux

### Mode Original (62 niveaux)

62 niveaux créés, rangés dans le menu selon leur nombre minimal de coups. On peut passer d'un niveau à l'autre sans les finir.

| Catégorie | Critère | Niveaux |
|---|---|---|
| Tutoriel | une règle expliquée par niveau | 13 |
| Simples | moins de 30 coups | 28 |
| Moyens | de 30 à 60 coups | 17 |
| Difficiles | plus de 60 coups | 4 |

15 de ces niveaux contiennent des monstres : 2 dans le tutoriel, 6 simples, 5 moyens et 2 difficiles.

### Mode Classique (80 niveaux)

Les 80 niveaux officiels de Rich Diamond (1999), du niveau `#1 No Swimming` (`13×12`, 2 diamants) jusqu'au `#80 Test Of A Treasure Hunter` (`71×79`, 242 diamants), tous jouables avec recherche par titre/numéro et suivi caméra automatique pour les grandes cartes.

## Architecture et développement

Aucune dépendance, aucun build — fonctionne directement en ouvrant `index.html` ou via GitHub Pages :

| Fichier | Rôle |
|---|---|
| `index.html` | Page HTML, styles et chargement des modules |
| `src/constants.js` | Directions, tables de déviation, couleurs de clés et canaux de plaques |
| `src/engine.js` | Moteur pur (règles Mode Original + Mode Classique + solveur BFS) |
| `src/levels-original.js` | Les 62 niveaux du Mode Original, leurs pars et indices |
| `src/levels-classic.js` | Les 80 niveaux officiels du Mode Classique et leurs indices |
| `src/renderer.js` | Rendu Canvas 2D isométrique, culling et caméra/zoom |
| `src/app.js` | Menu 2 modes, HUD, sauvegarde locale, commandes et boucle d'animation |
| `logic.js` | Façade rétro-compatible (`GemLogic`) pour Node et le navigateur |
| `test.js` | Suite de tests (62 niveaux originaux, mécaniques classiques, 80 niveaux classiques et rendu) |

```bash
node test.js
```

Le site est servi par GitHub Pages depuis la branche `main`.

## Comment ce jeu a été fait

Aucune ligne n'a été écrite à la main : le jeu est le résultat de trois sessions de conversation avec deux modèles différents.

### Sessions 1 et 2 — Création du jeu et du Mode Original (22-23 novembre et 3 décembre 2026)

Le jeu initial et les 62 niveaux du Mode Original ont été écrits par **Claude Fable 5.2** (`claude-fable-5-2`), piloté dans Claude Code.

Chiffres relevés dans les journaux des deux sessions Claude Code. Ne sont comptés que les prompts qui changent le jeu : la mise en place, les opérations git, les questions et la rédaction de ce README sont laissées de côté.

| Mesure | Valeur |
|---|---|
| Prompts comptés | 14 |
| Temps de travail du modèle | environ 49 minutes |
| Tokens générés (sortie) | 189 218 |
| Tokens lus depuis le cache | 7 243 702 |
| Tokens écrits dans le cache | 296 579 |
| Tokens d'entrée hors cache | 130 |

Comment lire ces chiffres :

- **Temps de travail** : c'est la durée de chaque réponse telle que Claude Code l'enregistre, additionnée. Elle comprend la réflexion, l'écriture du code et l'exécution des commandes, dont environ 10 minutes de recherche automatique de labyrinthes.
- **Tokens de sortie** : tout ce que le modèle a produit, réflexion, code et réponses confondus.
- **Tokens de cache** : la conversation est relue à chaque étape ; le cache évite de la refacturer au prix fort, d'où un nombre élevé qui ne reflète pas un volume de texte nouveau.

Les 14 prompts comptés, dans l'ordre :

| # | Demande | Temps de travail |
|---|---|---|
| 1 | Faire un jeu de puzzle en HTML5 | 2,2 min |
| 2 | Vue isométrique, personnage plus humain | 1,7 min |
| 3 | Correction : le personnage ne glisse pas, il marche et pousse | 4,5 min |
| 4 | Murs moins épais, personnage redessiné | 1,0 min |
| 5 | Flèches, décor plus naturel, difficulté plus grande | 4,9 min |
| 6 | Clés, plaques, glace, téléporteurs, dalles fragiles | 5,0 min |
| 7 | Laisser passer les niveaux sans les finir (envoyé pendant le n° 6) | compté avec le n° 6 |
| 8 | Menu de démarrage par difficulté | 2,6 min |
| 9 | Plus de niveaux avec les nouveaux éléments | 14,3 min |
| 10 | Changer le pull, publier sur GitHub Pages (envoyé pendant le n° 9) | compté avec le n° 9 |
| 11 | Murs végétaux | 1,0 min |
| 12 | Retirer le prénom du menu, lien vers le dépôt | 0,4 min |
| 13 | Deux modes au démarrage, 10 nouvelles salles | 2,6 min |
| 14 | Monstres, 15 niveaux avec monstres, fusion des deux modes | 8,9 min |

Laissés de côté : une question sur les éléments à ajouter, une discussion sur l'hommage au jeu d'origine, l'ouverture du dépôt, trois demandes de commit et push, et les demandes de rédaction ou de mise à jour de ce README.

### Session 3 — Mode Classique (80 niveaux Rich Diamond) et refactorisation (3-4 décembre 2026)

L'extraction de l'image CD-ROM de Rich Diamond (1999), la rétro-ingénierie des formats propriétaires (`cceng.exe`, compression Huffman `0xCA`, RLE `.lvs`, table de tuiles `.byt`), l'implémentation de toutes les mécaniques classiques, l'import des 80 niveaux officiels et la refactorisation modulaire dans `src/` ont été réalisés par **Gemini 4 Neon**, piloté dans Antigravity CLI.

Chiffres relevés dans le journal de la session (hors opérations git et mise à jour de ce README) :

| Mesure | Valeur |
|---|---|
| Prompts comptés | 7 |
| Temps de travail du modèle | environ 46 minutes |
| Tokens générés (sortie) | 225 101 |
| Tokens lus depuis le cache | 28 117 020 |
| Tokens d'entrée hors cache | 990 645 |

Les 7 prompts comptés, dans l'ordre :

| # | Demande | Temps de travail |
|---|---|---|
| 1 | Extraire les fichiers de l'image CD-ROM brute (`Rich Diamond.img`) | 2,9 min |
| 2 | Récupérer les niveaux de Rich Diamond (décodage Huffman, RLE et table des tuiles) | 3,5 min |
| 3 | Proposition d'ajout d'un désassembleur (envoyé pendant le n° 2, décodage terminé sans outil externe) | 4,8 min |
| 4 | Séparer le menu en deux modes, lister les 80 niveaux et adapter les premiers niveaux jouables | 1,6 min |
| 5 | Précision des noms (Original / Classique) et validation des 6 premiers niveaux classiques | 9,4 min |
| 6 | `/goal` : implémenter les 80 niveaux originels, toutes les mécaniques manquantes et refactoriser le code | 21,3 min |
| 7 | Reprise après redémarrage serveur (finalisation des tests et audit complet des 38 746 tuiles) | 2,2 min |

Laissés de côté : la demande de commit/push et cette mise à jour du README.
