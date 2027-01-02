---
type: spec-plugin
title: elevation-profile — le profil altimétrique d'une ligne
plugin_id: elevation-profile
package: "@geoleaf-plugins/elevation-profile"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 46e4487ac
date: 2 janvier 2027
---

# elevation-profile — le profil altimétrique d'une ligne

**Type :** plugin, publié sur npm · **Paquet :** `@geoleaf-plugins/elevation-profile` ·
**Code :** `packages/plugins/elevation-profile/` · **Vérifié contre :** voir `verifie_contre` en tête.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (e251eb57e).** `reverse` lit la ligne depuis sa fin ; le type des options vit dans `elevation-outcome.ts`. Relu : §API publique. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (7a692992c).** 2.1.0 : `climbed` et `climbs`, relus contre `climb-stats.ts`.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : le profil est un volet du bas que l'interface place, avec la fonction de menu `elevation-profile.panel` et un mode d'emploi quand aucune ligne n'est choisie (§Le panneau). Ce qui couvre la carte se mesure par `coveredInsets`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 27/12/2026 couvre (880749176).** La punaise du panneau et l'effacement de son choix (§Le panneau, §Hors ligne). Non relu : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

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

Une ligne en entrée, un profil en sortie : des points à pas régulier, leur altitude, leur pente et la
classe de cette pente, la montée, la descente et un temps de marche. Les altitudes que la ligne porte
sont prises telles quelles ; les autres se lisent dans des tuiles d'altitude publiques.

Un bouton de la fiche d'une ligne montre ce profil dans le volet du bas, avec un curseur qu'un point suit
sur la carte (§Le panneau).

### Ce qu'il ne fait pas

- **Il n'ajoute ni source ni couche à la carte** : le point est un marqueur, retiré à la fermeture.
- **`compute` ne trouve pas la ligne.** Il reçoit les coordonnées d'une `LineString` ; une ligne en
  plusieurs morceaux est refusée (`not-a-line`), comme une ligne en mètres projetés. Le panneau, lui,
  retrouve la ligne cliquée et coud ses morceaux.
- **Il n'appelle ni moteur d'itinéraire, ni service d'altitude** : seules partent des adresses de tuiles.
- **Il ne garde hors ligne que ce qu'une préparation a demandé** (§Hors ligne) : regarder un profil ne le
  garde pas.

### Pourquoi un greffon

La grille de placement de [`CDC_kernel.md`](../CDC_kernel.md) (§Dépendances et frontières) le désigne :
un tiers écrit ce calcul avec la seule API publique. Le cœur a reçu une seule chose, utile sans lui :
le crédit des tuiles d'altitude d'un fond, `terrain.demAttribution` et `hillshade.demAttribution`.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                               |
| ------------ | ------------------------------------ |
| `name`       | `elevation-profile`                  |
| `label`      | `GeoLeaf Elevation Profile`          |
| `requires`   | `[]`                                 |
| `optional`   | `[]`                                 |
| `namespace`  | `GeoLeaf.ElevationProfile`           |
| `paquet npm` | `@geoleaf-plugins/elevation-profile` |

**Chargé au démarrage, pour sa plus petite part.** Le bouton porte `requiresPlugin`, et le core teste si
le greffon est **chargé** : paresseux, le bouton ne paraîtrait jamais. L'application le pose donc par une
balise (`apps/geoleaf-app/index.html`). L'entrée ne porte que l'API, l'écoute du bouton, la fonction
de menu et les mots de la langue affichée ; le calcul (`line-profile.ts`), le panneau (`profile-panel.ts`) et les profils gardés
(`offline-preparation.ts`) sont des morceaux chargés au premier usage (`on-demand.ts`). Les deux parts ont chacune leur budget : `npm run size`.

La façade `geoleaf-elevation-profile.plugin.js` ne fait que réexporter l'entrée hachée : sans elle, les
morceaux l'importeraient sans le `?v=` de la page et le greffon s'exécuterait deux fois. Les morceaux
sont gardés hors ligne par les deux dérivations de `scripts/lib/` (`boot-assets.cjs`,
`lazy-plugin-assets.cjs`).

---

## API publique — `GeoLeaf.ElevationProfile`

| Méthode                              | Rôle                                                                                                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compute(line, { signal, reverse })` | Le profil de la ligne, ou le motif de son absence. Ne rejette jamais ; `signal` abandonne ; `reverse` lit la ligne de sa fin à son début, sous la même clé hors ligne |

La surface publiée fait foi dans `docs/reference/API_SURFACE.txt`, générée. Un échec ne porte **aucune**
altitude, pas même vide : un appelant ne peut pas dessiner un plat à partir d'une erreur.

---

## Le panneau

L'action `elevation-profile.open` d'un widget `action` l'ouvre (`open-button.ts`) ; le bloc JSON est au
README. `entry.ts` déclare le volet par `registerPane` et `profile-panel.ts` le remplit ; le titre, la poignée, la
fermeture et l'empilement sont ceux de l'interface.

| Fonction                  | Genre        | Onglet sans fichier de menu | Proposée si                                            |
| ------------------------- | ------------ | --------------------------- | ------------------------------------------------------ |
| `elevation-profile.panel` | Volet du bas | Rangée du bas (`bottom`)    | `enabled`, et une couche dont la fiche porte le bouton |

Ouvert par le menu, sans ligne, le volet dit d'où vient un profil : la fiche d'un itinéraire.

| Module                               | Rôle                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------- |
| `panel-content.ts`                   | Nom de la ligne, chiffres, légende des pentes, crédit, message d'un refus         |
| `profile-chart.ts`, `chart-scale.ts` | Courbe en SVG, une aire par suite de points de même classe ; échelles, calcul pur |
| `profile-cursor.ts`                  | Curseur : souris, doigt, clavier ; glissière dont la valeur est parlée            |
| `line-marker.ts`                     | Le point sur la carte, interpolé. Sans `globalThis.maplibregl`, la courbe seule   |
| `frame-line.ts`                      | Cadrage de la carte                                                               |
| `tilted-fit.ts`                      | Caméra qui montre une ligne en relief, calcul pur                                 |
| `figure-text.ts`, `lang/`            | Nombres par `Intl`, six langues                                                   |

- **La fiche.** Une popup se ferme : elle désigne un lieu que la carte va quitter. Le panneau latéral
  reste sur ordinateur ; sur un téléphone, debout ou couché, il est rangé, puis rouvert quand
  le profil se ferme — pas quand un autre panneau ou un outil a pris sa place.
- **La ligne** vient de `findLine` et `sewLine` (`host-runtime`) : des morceaux en désordre sont
  remis bout à bout ; un trou de plus de 50 m ou un embranchement n'a pas de profil, et le panneau le dit.
- **Les couleurs** vont du vert au violet : la ligne porte celle de la pente, le sol une teinte pâle de la même.
  La pente se lit aussi en chiffres, sous le curseur.
- **Chaque refus a sa phrase**, annoncée. Seule une panne de réseau propose de réessayer ; sans réseau du
  tout, la phrase dit que le profil n'a pas été gardé.

🛑 **Le cadrage se calcule avec les altitudes de la ligne** (`tilted-fit.ts`), l'inclinaison et
l'orientation de la carte restant les mêmes. Le cadrage du moteur, `fitBounds`, juge la ligne à plat et vue
d'en haut : inclinée, avec le relief, elle sortait de l'écran de plusieurs centaines de pixels. Corriger après
coup d'après la projection ne suffit pas : elle n'est juste qu'une fois les tuiles d'altitude chargées. La
carte bouge donc une fois, puis se corrige deux fois au plus quand le relief dessiné place le sol ailleurs.
Tout autre mouvement y met fin : la carte reste où l'utilisateur la met.

Ce qui couvre la carte (volets, champs, boutons, crédits) est mesuré par `coveredInsets` de `host-runtime`.

Le focus suit la règle de l'interface : il entre dans le volet ouvert par un bouton, et revient à ce bouton à la
fermeture. « Réessayer » le garde dans le volet.

---

## Le calcul, dans l'ordre

`line-profile.ts` enchaîne les étapes ; chaque étape est un module pur, sauf la lecture des tuiles.

1. **Altitudes des sommets** (`geometry-elevation.ts`). Hors de −500 à 9 000 m, une altitude est un trou.
   Une ligne **toute à zéro** est tenue pour sans altitude : c'est la valeur que beaucoup d'exports
   écrivent par défaut.
2. **Rééchantillonnage** (`resample-line.ts`) : pas égal, les deux bouts exacts. Au-delà de `maxPoints`,
   le pas s'allonge. Une somme faite sur les sommets dépendrait de qui a dessiné la ligne.
3. **Trous remplis** : par les altitudes gardées pour cette ligne, s'il y en a (§Hors ligne) ; sinon par les
   sources, dans l'ordre. Chacune ne reçoit que les points encore sans altitude.
4. **Trou restant** : jusqu'à 200 m, une pente droite ; au-delà, `tile`. Jamais de `NaN` dans un profil.
5. **Montée, pentes, temps de marche** (`climb-stats.ts`, `walking-time.ts`). La même boucle rend le
   total, le cumul en chaque point (`climbed`) et la liste des montées (`climbs`, 2.1.0) : `navigation`
   en tire ce qu'il reste à monter, qui vaut au départ la montée du panneau.

### Quelle source répond

`elevation-sources.ts` : `dem` déclaré, **sinon** le fond actif (`terrain`, puis `hillshade`) ; puis
`fallbackDem`.

| Cas                                      | Suite                                             |
| ---------------------------------------- | ------------------------------------------------- |
| Une source ne couvre pas un point        | La suivante le reçoit ; les deux sont créditées   |
| `network`, `timeout`, `too-long`         | Le calcul s'arrête là, sans repli                 |
| Adresse, encodage ou crédit inacceptable | `refused`, **avant toute requête**, repli compris |
| Fond actif sans `demAttribution`         | Sauté, avec un avertissement en console           |

🛑 **Le repli n'est pas pris sur une panne.** Le profil changerait d'un essai à l'autre, avec un autre
crédit, et la panne ne se verrait pas. **Ni sur un refus** : celui qui a écrit l'adresse la croit lue.

🛑 **Un fond sans crédit est sauté, pas refusé** : le profil peut être antérieur à la clé, et le repli,
lui, est crédité.

### La lecture des tuiles

`dem-tiles.ts` demande, `dem-decode.ts` décode et interpole.

- **Zoom** : le plus fin qui tient dans le plafond de tuiles, sans dépasser celui que l'hôte sert ni le
  zoom 13. Plus fin, l'altitude ne change pas — mesuré sur le corpus, moins d'un mètre du zoom 13 au
  zoom 15 — et le nombre de tuiles quadruple à chaque niveau. Sous le zoom plancher, la ligne est
  `too-long`. Les bornes se lisent en tête du module (`MAX_TILES`, `MIN_ZOOM`, `DEEPEST_ZOOM`).
- **Une tuile est jugée avant d'être décodée.** Son corps est lu sous un plafond d'octets
  (`MAX_TILE_BYTES`, en tête de `dem-tiles.ts`) : au-delà, la lecture est coupée et la tuile compte
  comme un échec réseau. Sa taille en pixels est lue dans ses premiers octets (`tile-image-size.ts` :
  PNG, WebP, JPEG) : une image qui annonce plus que `MAX_TILE_SIZE`, ou dont le format ne dit pas sa
  taille, n'atteint jamais le décodeur du navigateur et se lit comme un trou. ⚠️ Conséquence : une
  tuile AVIF n'est plus lue. Gardé par `src/__tests__/hostile-tiles.test.ts`.
- **Interpolation bilinéaire entre les centres des pixels**, y compris à cheval sur deux tuiles. La taille
  (256, 512) se lit sur l'image. Le pixel touché est un trou : pas d'altitude ; un voisin seulement : les
  autres répondent.
- **`createImageBitmap` avec `colorSpaceConversion` et `premultiplyAlpha` à `"none"`** : sans eux, le
  navigateur peut corriger les couleurs, et une couleur est ici une altitude.
- **Une réponse 4xx est un trou** (« pas de tuile ici »), sauf 429 ; celle-ci, un 5xx ou l'absence de
  réponse est `network`. Une tuile en échec arrête les autres.
- **Cache borné**, en mémoire ; `credentials: "omit"`.

### Montée : pourquoi un seuil de 10 m

Sommer chaque hausse compte le bruit du modèle. Une montée n'est donc retenue qu'au **retournement** :
quand l'altitude redescend d'au moins `REVERSAL_M` sous le dernier sommet. La montée entière compte alors,
sans être rabotée du seuil. Sur le corpus, un seuil de 10 m ramène l'écart entre les trois modèles
d'environ 5 % à 2 % ; plus haut, il effacerait de vrais ressauts.

La pente se mesure sur 60 m, soit quelques pixels du zoom lu : plus court, elle montrerait la grille du
modèle.

---

## Hors ligne

À la fin d'une préparation hors ligne du core (`geoleaf:cache:completed`), le greffon garde les altitudes des
circuits préparés, puis une notification dit combien : « Profils altimétriques gardés : 12 », ou « 10 sur 12 ».

| Module                   | Rôle                                                              |
| ------------------------ | ----------------------------------------------------------------- |
| `offline-preparation.ts` | Quelles couches, quelles lignes, jusqu'où ; le bilan              |
| `kept-elevations.ts`     | La base IndexedDB du greffon, la clé d'une ligne, la validation   |
| `open-action.ts`         | Le nom de l'action, et les couches du profil actif qui la portent |

- **Quelles couches** : celles que la préparation vient de stocker, et dont la fiche porte le bouton
  « Profil ». Aucune clé de configuration. Une couche que la carte ne tient pas est lue dans son fichier.
- **Ce qui est gardé** : les altitudes échantillonnées et leurs crédits. Points, pentes, montée et durée se
  recalculent depuis la ligne : changer `slopeClasses` s'applique sans rien invalider.
- **La clé** est l'empreinte SHA-256 de la ligne, de `sampling`, de `dem` et de `fallbackDem`. Un circuit
  modifié ne retrouve jamais l'ancien profil. Le fond actif n'y entre pas : un profil gardé sur un fond
  vaut sur les autres, avec le crédit de l'altitude qui a servi.
- **Une entrée gardée passe avant les tuiles, en ligne aussi** : le même profil à chaque ouverture, sans
  requête.
- **Une entrée est validée à la lecture** : autant d'altitudes que de points, toutes plausibles, des crédits
  en texte. Sinon elle est jetée et le profil recalculé.
- **Vidage** : `geoleaf:cache:cleared` retire les entrées du profil concerné, et arrête une préparation en
  cours.
- **Oubli de l'appareil** (1.0.2) : le greffon inscrit une étape auprès de
  `GeoLeaf.Storage.registerForgetStep` ; `forgetDevice()` vide alors la base, tous profils confondus

    (`forgetAllKept`). Une base qui refuse rejette, et l'hôte le lit dans `failed`. Un core qui n'a pas ce membre n'inscrit rien.

- **Bornes**, en tête des deux modules : profils gardés (les plus anciens partent), tuiles lues par
  préparation, échecs de suite avant d'abandonner un hôte muet. Au-delà, les circuits restants sont comptés
  manquants.

Une ligne qui porte toutes ses altitudes n'a rien à garder ; elle n'est pas comptée.

**Limites.** Une couche rapatriée d'un serveur (`offline.source`) et absente de la carte n'a pas de lecture
publique : ses circuits sont comptés manquants. Hors contexte sécurisé (page en `http://`), le navigateur ne
calcule pas d'empreinte : rien n'est gardé. Base refusée : le profil se calcule en ligne comme avant.

⚠️ Un profil regardé en ligne peut se redessiner sans réseau : le service worker de l'application garde des
tuiles. Rien ne le garantit ; seule la préparation engage.

## Configuration

Le plugin lit **une seule branche** du profil, `modules.elevation-profile`, par `src/config.ts`. Le schéma
de profil nomme ce bloc, ouvert (`profiles/schemas/profile.schema.json`).

| Clé            | Type             | Défaut                                                                                                                                                                      | Règle                                                                                      |
| -------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `enabled`      | booléen          | `true`                                                                                                                                                                      | `false` : tout appel rend `disabled`                                                       |
| `dem`          | objet            | `null`                                                                                                                                                                      | `{ url, encoding, maxZoom, attribution }`. `url` en `https://` ; `attribution` obligatoire |
| `fallbackDem`  | objet ou `false` | `{"url":"https://tiles.mapterhorn.com/{z}/{x}/{y}.webp","encoding":"terrarium","maxZoom":12,"attribution":"<a href='https://mapterhorn.com/attribution'>© Mapterhorn</a>"}` | Même forme. `false` : pas de repli                                                         |
| `slopeClasses` | liste            | `[5, 10, 15, 20]`                                                                                                                                                           | Quatre bornes croissantes, en pour cent ; sinon le défaut                                  |
| `sampling`     | objet            | `{"stepMetres":10,"maxPoints":2000}`                                                                                                                                        | Pas de 1 à 1 000 m, 10 000 points au plus ; hors bornes, ramené à la borne                 |

Le repli est lu au zoom 12 : c'est le plus fin que Mapterhorn serve **sur le monde entier**. Au-delà, il ne
couvre que certains pays, et une ligne reviendrait trouée.

---

## Le corpus de concordance

`fixtures/`, capturé à la main par `scripts/capture-elevation-fixtures.cjs` : le sentier de la Flégère au Lac
Blanc vu par trois modèles indépendants — les altitudes d'un moteur d'itinéraire, une tuile de 256 px et une
de 512 px. `__tests__/source-concordance.test.ts` exige qu'ils s'accordent deux à deux :

| Mesure                     | Borne | Pourquoi                                                                                                                                      |
| -------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Écart médian des altitudes | 10 m  | Au-dessus du désaccord propre des modèles ; une grille lue une rangée à côté le dépasse. Le demi-pixel, lui, est tenu par `dem-tiles.test.ts` |
| Plus grand écart           | 25 m  | Le sentier est taillé dans une pente : quelques mètres de côté y font une dizaine de mètres de haut                                           |
| Écart de montée            | 5 %   | Plus du double de l'écart mesuré                                                                                                              |

Les bornes disent que la lecture est juste, pas que les modèles sont exacts.

## Tests

`npm test -w @geoleaf-plugins/elevation-profile` ; couverture : `npm run test:coverage -w
@geoleaf-plugins/elevation-profile`.

| Suite                        | Ce qu'elle tient                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| `line-arithmetic.test.ts`    | Altitudes des sommets, pas égal, antiméridien, montée, pentes, la norme de marche                   |
| `dem-tiles.test.ts`          | Les deux encodages, tuile de bruit, interpolation, plan de tuiles, cache, et le nom de chaque échec |
| `compute-profile.test.ts`    | Quelle source répond, les refus sans requête, les trous, les réglages                               |
| `source-concordance.test.ts` | Le corpus                                                                                           |
| `chart-scale.test.ts`        | Échelles, graduations, suites de pentes, point à une distance                                       |
| `profile-panel.test.ts`      | Bouton, panneau, curseur, refus, fiche rangée et rouverte, focus, nom et crédit hostiles            |
| `frame-line.test.ts`         | Ce qui couvre la carte, second mouvement, abandon                                                   |
| `kept-profiles.test.ts`      | Clé, validation, bornes, vidage, base refusée ; choix des couches et bilan d'une préparation        |
| `menu-function.test.ts`      | La fonction de menu, et quand elle est proposée                                                     |
| `hostile-tiles.test.ts`      | Une tuile trop lourde ou trop grande n'est pas décodée                                              |
| `forget-step.test.ts`        | L'étape inscrite à l'oubli de l'appareil                                                            |
| `tilted-fit.test.ts`         | La caméra d'une ligne en relief                                                                     |

Le décodage de l'image par le navigateur ne s'éprouve que dans un navigateur : happy-dom n'a ni
`createImageBitmap` ni `OffscreenCanvas`. Les suites y substituent un décodeur (`createTileReader({ readPixels })`).

Dans un navigateur : `e2e/146-elevation-profile.spec.ts` (popup, panneau latéral, téléphone, curseur et point,
tableau, adresses envoyées) et `e2e/147-circuit-offline-journey.spec.ts` (préparation, coupure, rechargement,
profil, guidage). Le second ne prouve pas le fond de carte : aucun de ceux de la démonstration n'est
préparable hors ligne.

## Sécurité et données

- **`https://` seulement**, jugé sur l'adresse résolue ; ni identifiants dans l'adresse, ni jeton non rempli.
- **Ce qui part** : l'adresse des tuiles que la ligne traverse. L'hôte apprend la zone, jamais la ligne.
- **Un crédit vient du profil et peut porter du HTML** : `compute` le rend tel quel, à l'appelant de le
  nettoyer. Le panneau n'en garde que le texte et, si l'adresse est en `https://`, un lien qu'il
  reconstruit. Le nom de la ligne est posé en texte.
- **Une image démesurée est refusée** avant d'être lue.
- **Ce qui reste sur l'appareil** : des altitudes, des crédits et une empreinte. Ni coordonnée, ni nom de
  circuit, ni adresse de tuile. Les entrées sont lues comme une donnée non fiable.
