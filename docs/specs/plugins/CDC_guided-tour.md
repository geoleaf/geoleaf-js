---
type: spec-plugin
title: guided-tour — la prise en main de la carte, étape par étape
plugin_id: guided-tour
package: "@geoleaf-plugins/guided-tour"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 46e4487ac
date: 2 janvier 2027
---

# guided-tour — la prise en main de la carte, étape par étape

**Type :** plugin · **Paquet :** `@geoleaf-plugins/guided-tour` ·
**Code :** `packages/plugins/guided-tour/` · **Vérifié contre :** voir `verifie_contre` en tête.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (a75d12f9b).** Texte de l'étape du guidage, quatre langues. Relu : rien dans la fiche ne le cite.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (8ac30354f).** Action `open` d'une étape de profil ; texte de l'export du tableau et bouton « Suivre le tracé ». Relu : §Les étapes d'un profil.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (c5971d230).** typage de suites seulement

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (5e5f5d25c).** Une fiche plus haute que l'écran se montre depuis son début (§La goutte et la bulle) ; deux fonctions découpées, en-têtes des fichiers de textes. Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**.

---

## Périmètre

### Ce que le plugin fait

Il pose une question à la première visite, puis montre la carte ouverte par chapitres : une goutte se
pose contre chaque bouton, une bulle dit à quoi il sert. Il ne montre que ce que la carte a : les
fonctions que l'interface dessine, et les modules allumés qui n'ont pas de bouton.

### Ce qu'il ne fait pas

- **Ni voile, ni piège à focus.** Le bouton montré reste utilisable pendant l'étape.
- **Aucune adresse, aucun envoi.** La réponse et les chapitres vus restent sur l'appareil.
- **Aucune étape sur ce que l'interface ne dessine pas.** Une étape dont la cible manque s'en va, et le
  compte des étapes suit.
- **Il n'ouvre pas l'interface lui-même.** Trouver un bouton replié, le montrer et tout remettre est le
  travail du cœur : `GeoLeaf.UI.listFunctions()`, `revealFunction()` et `getOpenPanels()`.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                         |
| ------------ | ------------------------------ |
| `name`       | `guided-tour`                  |
| `label`      | `GeoLeaf Guided Tour`          |
| `requires`   | `[]`                           |
| `optional`   | `[]`                           |
| `namespace`  | `GeoLeaf.GuidedTour`           |
| `paquet npm` | `@geoleaf-plugins/guided-tour` |

---

## Chargement — l'entrée au démarrage, la visite à la demande

L'entrée est chargée au démarrage : la question se pose avant que quiconque ait pu cliquer. Elle ne
contient que la lecture de la réponse, la fonction du menu et l'oubli de l'appareil (un effacement que
le navigateur refuse est levé, l'autre stockage est vidé quand même). La visite, sa feuille
de style et ses textes sont des morceaux à part, demandés quand quelqu'un la suit : un par langue pour les
fenêtres et la bulle, un par langue et par sous-tutoriel.

Hors ligne, ces morceaux sont là après la préparation d'une zone, dans la langue affichée. Un morceau
introuvable est annoncé si quelqu'un a demandé la visite, et reste muet au démarrage.

## Les étapes d'`entry.ts`

| Étape                      | Ce qu'elle fait ici                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Dictionnaire               | Le nom de la fonction dans les réglages, et le message d'échec                       |
| Montage du namespace       | `GeoLeaf.GuidedTour = buildPublicApi()`                                              |
| Auto-enregistrement        | Le manifeste ci-dessus, `healthCheck` sur la présence du namespace                   |
| Oubli de l'appareil        | `GeoLeaf.Storage.registerForgetStep` : la réponse, les chapitres vus, la reprise     |
| Module au registre du cœur | La fonction `guided-tour.summary`, zone des réglages, et le **démontage**            |
| Démarrage                  | `watchStart()` : sur `geoleaf:app:ready`, la reprise d'une visite, sinon la question |

---

## Configuration

| Clé       | Type     | Défaut | Effet                                                                                       |
| --------- | -------- | ------ | ------------------------------------------------------------------------------------------- |
| `enabled` | boolean  | `true` | `false` : ni question, ni fonction dans les réglages ; l'API rend `false` ou une liste vide |
| `steps`   | object[] | —      | Les étapes que le profil remplace, ajoute ou retire (§Les étapes d'un profil)               |

Un profil qui écrit son menu y cite lui-même `guided-tour.summary`.

## L'accueil

La fenêtre a trois boutons : Démarrer (le chapitre court), Passer, Tous les chapitres. Échap vaut Passer.
Elle ne s'ouvre pas :

- **sur un lien partagé**, dont l'adresse porte la position de la carte. L'adresse est lue au chargement du
  module, jamais après : la carte y écrit elle-même sa position, et toute visite aurait l'air partagée
  (`arrival.ts`). Une page ouverte sans position le reste quand on la recharge ;
- **dans un cadre** ;
- **quand la réponse est connue.**

### Les étapes d'un profil

Chaque entrée de `steps` nomme une fonction de l'interface, celle d'une application hôte comprise, et dit
quoi faire de ses étapes (`tour/profile-steps.ts`). Le README du paquet donne les clés et leurs bornes.

| `action`  | Effet                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------- |
| `replace` | L'étape écrite prend la place de celles qui parlent de la fonction ; sans étape connue, elle s'ajoute |
| `add`     | Elle vient après celles-ci, ou au chapitre `chapter` si aucune n'en parle                             |
| `open`    | L'étape passe en tête du court chapitre : le sujet de la carte, avant son usage                       |
| `remove`  | Ces étapes disparaissent de la visite                                                                 |

Les textes sont ceux du profil, dans sa langue, et leur balisage est retiré ; un texte trop long est coupé. Une entrée illisible est ignorée
et dite dans la console : le reste de la visite se joue.

## Le déroulé

| Sujet              | Comportement                                                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Choix des étapes   | Relu à chaque départ et à chaque ouverture du sommaire (`tour/plan.ts`, `tour/scene.ts`)                                                  |
| Cible              | Un bouton, un repère dans un panneau ouvert (`tour/marks.ts`), ou la part visible de la carte                                             |
| Cible perdue       | L'interface redessinée sous la bulle : l'étape est rejouée, trois fois au plus                                                            |
| Exemple            | Joué par l'étape, gardé tant que les suivantes en parlent, retiré ensuite et à la sortie ; un changement de thème ne montre aucun message |
| Changement de page | Langue ou profil : la visite reprend à la même étape. Sur un autre profil, l'état d'avant est oublié                                      |
| Fin                | L'état d'avant revient, puis le sommaire s'ouvre si le chapitre a été suivi jusqu'au bout                                                 |

**L'état d'avant** : thème, fond, couches, filtre, panneaux ouverts et vue (`tour/before.ts`). La vue est
notée au dernier moment, au premier geste ou au premier exemple : plus tôt, elle serait celle d'un profil
qui n'a pas fini de s'installer, car un relief incline la carte une fois ses tuiles reçues.

## La goutte et la bulle

La goutte touche ce qu'elle montre, la bulle se pose au-delà d'elle : elle ne couvre donc jamais ce qu'elle
explique. Le côté retenu est celui qui cache le moins les panneaux ouverts. Sur un téléphone, la bulle se
pose sur les barres du bas, sauf si elle cachait le panneau dont elle parle (`tour/placement.ts`, pur). Une
fiche plus haute que l'écran se montre depuis son début.

La bulle est un dialogue non modal ; elle prend le focus à chaque étape, et ce qu'elle montre la désigne par
`aria-details`. Échap est écouté avant toute autre touche de l'application, sauf si une fenêtre modale est
ouverte. Le mouvement réduit fige l'onde de la goutte.

---

## API publique — `GeoLeaf.GuidedTour`

La façade (`src/public-api.ts`) ne fait que déléguer.

| Méthode            | Rôle                                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `start(chapters?)` | Suit un chapitre, plusieurs ou tous. `false` : éteinte, introuvable, ou rien à montrer             |
| `openSummary()`    | Ouvre la liste des chapitres                                                                       |
| `listChapters()`   | Les chapitres qui ont quelque chose à montrer sur la carte ouverte : identifiant, titre, vu ou non |
| `stop()`           | Termine la visite en cours ; se résout une fois la carte remise                                    |
| `isRunning()`      | Une visite est en cours                                                                            |

Trois événements sur `document`, typés dans `packages/core/src/contracts/event-bus.contract.ts` :
`geoleaf:guided-tour:started`, `:step` et `:ended`, ce dernier avec son motif (`finished`, `quit`,
`stopped`). La surface publiée fait foi dans `docs/reference/API_SURFACE.txt`, générée.

## Écrire un sous-tutoriel

Un dossier sous `parts/` : ses étapes dans `steps.ts`, ses textes dans un fichier par langue, et une ligne au
registre `parts/index.ts`. Le moteur n'en connaît aucun. Une étape cite une fonction, un repère ou la carte,
et joue un exemple seulement quand l'écran serait vide sans lui. Un repère dans un panneau d'un autre module
s'écrit dans `tour/marks.ts` et nulle part ailleurs.

**Ce qui est couvert.** Chaque fonction des menus, chaque bouton du noyau, chaque capacité et chaque plugin a une
étape, ou une exemption motivée dans `scripts/lib/tour-coverage.cjs` : la règle SLOT-07 refuse le reste.
Une étape dont l'exemple n'a pas abouti est sautée, et un chapitre vide laisse place au suivant.

La suite du paquet refuse un texte manquant, en trop ou trop long (`src/__tests__/texts.test.ts`).

## Décisions de conception

| Décision                                              | Motif                                                                                                                                                                                         | Écarté                                                   |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Goutte qui pointe et bulle à côté                     | L'interface reste visible et utilisable                                                                                                                                                       | Voile sombre avec découpe ; diaporama dans une fenêtre   |
| Goutte à halo, immobile, dont seule l'onde bouge      | Visible sans bouger, même avec l'accent gris ardoise par défaut                                                                                                                               | Goutte qui rebondit, ou qui glisse d'un bouton à l'autre |
| Un plugin, pas une capacité du cœur                   | Un hôte qui n'en veut pas n'en paie rien                                                                                                                                                      | Capacité in-core                                         |
| Actif dès qu'il est installé                          | Même règle que les autres plugins ; une clé du profil l'éteint                                                                                                                                | Éteint par défaut                                        |
| Contenu dérivé du menu dessiné et des modules allumés | Une liste écrite à la main expliquerait des boutons absents. Aucune des deux lectures ne suffit seule : le tableau a son bouton avant d'être chargé, `spatial-join` est chargé sans bouton    | Une visite écrite pour chaque carte                      |
| Les sous-tutoriels vivent ici                         | Aucun autre plugin ne grossit ; textes et traductions au même endroit                                                                                                                         | Un sous-tutoriel livré dans chaque plugin                |
| « Démarrer » lance le chapitre court                  | Montrer avant de demander un choix                                                                                                                                                            | Le sommaire d'abord                                      |
| Réponse gardée pour tout le site                      | Changer de profil ne repose pas la question                                                                                                                                                   | Une réponse par profil                                   |
| La visite agit pour montrer, jamais pour engager      | Un tableau ou un itinéraire ne s'explique pas sur un écran vide. Elle ne change pas de profil, ne demande pas la position, ne se connecte pas, ne partage, ne télécharge et n'enregistre rien | Une visite qui ne touche à rien                          |
| Aucune bibliothèque de visite guidée                  | Celles du marché gèrent mal les volets et les onglets fermés, et doublent la gestion du focus déjà présente                                                                                   | Une dépendance de plus                                   |

**Hors périmètre** : vidéos, visite rejouée à chaque nouveauté, statistiques de suivi envoyées à un
serveur, éditeur visuel de visites.
