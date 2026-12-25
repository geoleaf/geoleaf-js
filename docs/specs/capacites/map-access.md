---
type: spec-capacite
title: map-access — l'accès clavier à la carte
capability_id: map-access
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 104b3d39d
date: 24 décembre 2026
---

# map-access — l'accès clavier à la carte

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/map-access/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (104b3d39d).** Des entités superposées sans identifiant n'ont plus la même clé de ligne : une clé déjà prise reçoit son rang dans la liste triée, et chaque ligne ouvre la sienne. Les titres se trient dans la langue de l'interface. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (a17909381).** Une entité sans fiche se lit en texte, et `openFeature` rend `false` pour elle. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (37c800de3).** `13bdd7a6a` : l'entité d'une couche non interactive est lue en texte dans la liste, pas en bouton (§La liste des entités, Entité sans clic). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (contre-recette des profils de démonstration).** `fc9fa171e` : un calque sans définition ni libellé d'adaptateur n'est pas listé (`isListedLayer`). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (nom d'une couche ajoutée par code, core 3.32.0).** `3eac37c7b` : le titre d'un groupe vient du profil, sinon du libellé donné à l'ajout de la couche (`getLayerLabel` de l'adaptateur), sinon de l'identifiant (§Le libellé d'une entité, §Ce que la capacité demande à l'adaptateur). Le reste de la capacité est inchangé.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre (hauteur de la liste, core 3.29.1).** `5f2a18cb2` : la hauteur maximale de la liste retire le crédit de la carte (§La liste des entités, Hauteur). Le reste de la capacité est inchangé.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (non-régression, E2E entière).** `f0f04d0d3` : le démontage arrête la capacité avant de détacher le suivi de l'orientation, qui tolère une carte déjà détruite (un `destroy` depuis un écouteur d'`app:ready` laissait une erreur non rattrapée) ; `openFeature` centre aussi une entité visible mais trop près d'un bord pour que la bulle y tienne.
>
> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (A15, contre-recette).** `fba3cbd80` : la liste ouverte déclare sa colonne, `--gl-map-left-column` (§La liste des entités, Colonne déclarée).

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre.** `ba65b8439` : la description de la carte (§La description de la carte), `openFeature` rend `false` sur une couche non tenue (§Ouvrir une entité par son identifiant) ; au bureau, la liste démarre sous la recherche d'adresse (`top: 60px`, `left: 64px`) et s'arrête au-dessus de l'échelle : elle couvrait le plein écran, le champ d'adresse et l'échelle, focalisés sans se voir (WCAG 2.4.11).

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

---

## Périmètre

### Ce que la capacité fait

Un utilisateur au pointeur lit la carte en la regardant et désigne un lieu en cliquant. Cette
capacité donne les deux mêmes choses à un utilisateur au clavier ou au lecteur d'écran :

- **une liste des entités dessinées dans la vue**, groupées par couche ; chaque entrée ouvre la
  fiche de l'entité par la même voie qu'un clic, et la fermeture de la fiche rend le focus à
  l'entrée ;
- **l'ouverture d'une entité par son identifiant** (`GeoLeaf.MapAccess.openFeature`), que le
  tableau ou un intégrateur appelle sur une ligne activée ;
- **un pointeur clavier** qui désigne un point, une emprise ou une suite de points
  (`pickPoint`, `pickExtent`, `startPointSession`) : les outils (impression, édition, mesure,
  isochrones, proximité) l'appellent au lieu d'attendre un clic ;
- **une boussole** qui remet le nord en haut et la vue à plat, pour qui ne peut pas glisser.

Elle est **active par défaut** : un profil qui ne dit rien est accessible au clavier.

### Ce qu'elle ne fait pas

- **Elle ne liste pas les entités hors de la vue.** Ce qui est listé est ce que le moteur dessine :
  filtre actif, plage de zoom et visibilité des couches déjà appliqués. L'inventaire exhaustif d'une
  couche est le rôle du tableau.
- **Elle n'écrit aucun contenu.** Le libellé d'une entité est le champ titre que la couche déclare ;
  une couche qui n'en déclare aucun donne des entrées numérotées « sans nom ». Ce contenu reste à
  l'intégrateur.
- **Elle n'importe aucune capacité ni aucun plugin.** `feature-info`, le profil et le géocodage
  (`GeoLeaf.Geocoding`) se lisent sur le global, à l'appel.
- **Un greffon ne l'importe pas non plus** : il l'atteint par `getMapAccess()` de
  `@geoleaf/host-runtime` (`src/map-access-seam.ts`), qui rend `null` quand la capacité est
  absente ou éteinte — le greffon garde alors son geste au pointeur. Les noms de membres que ce
  seam redéclare sont tenus contre `MapAccessPublicApi` par la garde
  `map-access-seam-mirror.guard.test.ts`.

---

## Fonctionnalités

### La liste des entités

L'action de barre « Entités de la carte » (pilule mobile et bande d'onglets du bureau) ouvre une
**région nommée** posée sur la carte. Elle contient, dans l'ordre :

1. un titre de niveau 2 et un bouton de fermeture ;
2. un champ de recherche étiqueté, qui filtre les entrées sans tenir compte de la casse ni des
   accents ;
3. une ligne d'état qui dit combien d'entités la vue contient (un groupement pèse ses membres) ;
   sous une recherche, elle compte les correspondances à part des groupements gardés ;
4. un groupe par couche, nommé par son titre, dont chaque entrée est un bouton — sauf les
   entités d'une couche qui ne répond à aucun clic (`interactiveShape: false`), lues en texte.

| Geste                    | Effet                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| Entrée sur une entité    | Ouvre sa fiche comme un clic ; la fermeture de la fiche rend le focus à l'entrée          |
| Entrée sur un groupement | Zoome jusqu'à ce que le groupement éclate ; le focus va à la première entrée de la couche |
| Échap dans la liste      | Ferme la liste ; le focus revient au bouton de barre                                      |
| Focus sur une entité     | Survole l'entité sur la carte : son infobulle s'affiche, comme au pointeur                |

**Entité sans clic.** Une couche déclarée non interactive ne pose aucun écouteur sur la carte, et
une couche dont ni le popup ni le panneau n'ont rien à montrer pour une entité n'ouvre rien non
plus (`FeatureInfo.canOpen`, 3.33.0) : au pointeur, ces entités n'ouvrent rien. La liste suit la carte (`opensOnActivation`,
`profile-seam.ts`) : l'entité reste lue dans son groupe et comptée dans la ligne d'état, mais
c'est un texte, pas un bouton — elle ne prend pas le focus et n'émet pas de survol. Un groupement
de la même couche reste un bouton : l'éclater déplace la carte, il n'ouvre pas de fiche. Tenu par
`__tests__/capabilities/map-access/feature-list.test.ts`, `entity-groups.test.ts` et
`profile-seam.test.ts`.

**Survol au focus.** Une entrée d'entité qui prend le focus émet `geoleaf:feature:hover`
(`move`), et `leave` quand le focus la quitte (`panel/entry-hover.ts`). L'infobulle de
`feature-info` s'affiche donc pour l'utilisateur au clavier, à l'emplacement de l'entité, sans
second chemin. Un groupement n'émet rien.

**Mise à jour.** La liste se reconstruit peu après la fin de chaque déplacement (`moveend` plus
un délai de 400 ms, le temps que les groupements du nouveau zoom soient dessinés), et chaque fois
que la carte est au repos (`idle` : dessinée, rien en chargement), ce qui couvre aussi un filtre ou
une couche allumée. `idle` seul ne suffit pas : une source ou une tuile qui ne finit pas de charger
l'empêche de venir.
**Une liste inchangée n'est pas reconstruite** : remplacer les boutons détacherait celui auquel une
fiche ouverte doit rendre le focus. Après un déplacement, le nombre d'entités est **annoncé une
fois** par la région polie partagée (`announce`, clé `map-access:count`).

**Empilement.** La liste est une fenêtre (`--gl-z-window`), au-dessus des contrôles et de la
recherche d'adresse. Tant qu'une fiche d'entité est ouverte (popup ou panneau latéral), elle passe
juste sous les popups de la carte : la fiche qu'elle a ouverte n'est jamais cachée par elle.

**Colonne déclarée (3.23.0).** Ouverte, au-delà de 768 px, la liste est une colonne pleine hauteur à
gauche (64 px + 320 px). De 769 à 1439 px, une barre centrée en tête de carte la croisait, et la
liste couvrait un thème focalisé (WCAG 2.4.11). Elle déclare sa largeur, `--gl-map-left-column`
(392 px, écart compris) : une barre centrée se centre dans ce qui reste. Gardé par
`e2e/119-focus-not-obscured.spec.ts` (liste ouverte à 1440, 1024, 900 et 800 px).

**Hauteur (3.29.1).** La liste s'arrête au-dessus de l'échelle, et l'échelle monte avec le crédit de
la carte : sa hauteur maximale retire donc aussi `--gl-attrib-clearance`. Sans cela, un crédit sur
deux lignes remontait l'échelle sous la liste.

**Plafond.** Au-delà de `maxListed` entrées, la liste montre les premières et dit combien elle en
tait ; la ligne d'état invite à zoomer.

### La description de la carte

La carte est une image complexe dont la description détaillée est cette liste (RGAA 1.6). Un
texte masqué visuellement (`gl-sr-only`), posé à côté du `<canvas>` du moteur, dit où elle est et
quel bouton l'ouvre ; le canvas le référence par `aria-describedby`, ajouté à ce qu'il référence
déjà (`map-description.ts`, clé `map_access.map.description`). Posé à l'`init` quand la capacité
est active, retiré à sa destruction.

### Le libellé d'une entité

Le premier champ qui porte un texte non vide ou un nombre, dans cet ordre — ce que l'intégrateur a
déjà choisi de montrer :

1. `attributes.titleField`, à défaut l'ancien `capabilities.feature-info.titleField` ;
2. les champs de recherche déclarés (`searchable.fields`) ;
3. les colonnes du tableau (`table.columns[].field`) ;
4. une propriété `name` ou `title`.

Un champ se lit **comme la recherche le lit** : depuis la racine de l'entité (`properties.place`),
puis sous ses propriétés (`place`) — les profils écrivent les deux formes. Sans aucun des quatre,
l'entrée se nomme « Entité sans nom N », N étant son rang dans sa couche.

Le nom d'une couche, titre de son groupe, se lit dans cet ordre (`layerLabel`, `profile-seam.ts`) :

1. le `label` que le profil déclare pour elle ;
2. pour une couche qu'aucun profil ne déclare (une zone calculée par un greffon, un fichier
   importé), le libellé donné à son ajout — option `label` d'`addGeoJSONLayer`, relue par
   `IMapAdapter.getLayerLabel` (3.32.0) ;
3. son identifiant.

Le libellé donné à l'ajout est un texte brut, dans la langue de l'interface au moment de l'ajout :
il n'est pas retraduit ensuite. Tenu par `__tests__/capabilities/map-access/profile-seam.test.ts`.

**Un calque sans définition ni libellé n'est pas listé** (`isListedLayer`, `profile-seam.ts`, appelé
par `panel/feature-list.ts`). Une couche de la carte est une couche dont GeoLeaf tient une
définition (celle d'un profil, ou d'une création par `GeoLeaf.Layers`), ou une couche que du code a
dessinée sous un libellé (`IMapAdapter.getLayerLabel` non nul). Ce qui est dessiné directement sur la
carte sans l'un ni l'autre est une aide au dessin d'une autre couche — les marqueurs aux extrémités
d'un itinéraire — et ses objets ne sont pas des entités : listés, ils formaient un groupe titré par
un identifiant brut, rempli d'« Entité sans nom ». Quand la question ne peut pas être posée — pas de
`GeoLeaf.GeoJSON.getLayerConfig`, ou un adaptateur sans `getLayerLabel` —, tout est listé. Tenu par
`__tests__/capabilities/map-access/feature-list.test.ts` et le même `profile-seam.test.ts`.

### Ouvrir une entité par son identifiant

`openFeature(layerId, featureId, options?)` retrouve l'entité dans sa couche
(`GeoLeaf.Layers.getFeatureById`), construit le même `detail` qu'un clic et le confie à
`GeoLeaf.FeatureInfo.openPopup`. La fiche, ses champs et son lien « voir plus » sont donc ceux d'un
clic. `options.returnFocusTo` nomme l'élément auquel le focus revient à la fermeture ; la fiche
prend alors le focus à l'ouverture.

La couche ne connaît une entité que par `feature.id` ou `properties.id`. `options.feature` porte
l'entité elle-même, prise **quand la couche n'en tient aucune sous cet identifiant** : un appelant
dont l'identité n'est pas celle de la couche — le tableau nomme une ligne par `fid`, `OBJECTID`…
ou par son rang — ouvre ainsi toute ligne. L'entité de la couche passe toujours avant celle qui
est fournie. Tenu par `__tests__/capabilities/map-access/open-feature.test.ts`.

Une couche **que la carte ne tient pas** (non chargée, chargée à la demande et jamais affichée)
ne s'ouvre pas sur l'entité fournie : `openFeature` rend `false`, rien ne s'ouvre. Il rendait
`true` en ouvrant une fiche que la carte ne pouvait pas montrer. Même réponse, sans déplacer la
carte, quand l'entité n'a rien à montrer (3.33.0).

Une entité **hors de la vue**, ou trop près de son bord pour que le popup y tienne, y est d'abord
ramenée : la carte se centre sur son ancre, au zoom courant et sans animation, avant que la fiche
s'ouvre. « Trop près » se mesure en pixels : 160 px de chaque côté (la moitié des 320 px du popup
le plus large) et 120 px en haut et en bas, ramenés à la moitié de la largeur et au quart de la
hauteur sur une carte étroite. Mesuré à 320 px, une entité à 49 px du bord gauche, visible, ouvrait
un popup qui commençait à -59 px, son titre coupé par la carte. Un clic vise toujours un point visible ;
une ouverture par identifiant non — le tableau ouvre une entité n'importe où dans sa couche, et
le popup s'ancrait hors de l'écran, emportant le focus du clavier avec lui. La vue qui franchit
l'antiméridien est lue comme telle. Quand les limites de la carte (`maxBounds`) l'empêchent
d'atteindre l'entité, la vue est remise où elle était et la fiche s'ouvre dans le **panneau
latéral**, qui ne dépend d'aucune ancre (décision de Mattieu du 05/12/2026) : un popup s'y serait
ouvert hors de l'écran. Même fichier de test.

### Le pointeur clavier

`pickPoint`, `pickExtent` et `startPointSession` ouvrent le même pointeur (`pointer/`) :

- un **réticule** au centre de la carte (décoratif, `aria-hidden`), qui ne capte aucun clic ;
- un **dialogue nommé** par la consigne de l'appelant, décrit par l'aide des touches, le focus sur
  son bouton principal ; Tab y reste piégé.

| Geste                            | Effet                                                              |
| -------------------------------- | ------------------------------------------------------------------ |
| Flèches                          | Déplacent la carte de `panStepPx` ; Maj : quatre fois plus         |
| `+` et `-`                       | Zoom avant, zoom arrière                                           |
| Entrée sur « Valider ce point »  | Prend le centre                                                    |
| Clic sur la carte                | Prend le point cliqué : l'utilisateur au pointeur n'est pas exclu  |
| Retour arrière (suite de points) | Défait le dernier point, et le dit                                 |
| Échap ou « Annuler »             | Annule ; le focus revient à l'élément qui avait le focus à l'appel |
| Boutons de déplacement           | Les quatre directions, à un seul pointeur (WCAG 2.5.7)             |

Le **centre** est écrit dans le dialogue et dit par la région polie après chaque déplacement
(clé `map-access:position`), avec cinq décimales : ce qui est dit peut être ressaisi.

Le champ **« Coordonnées ou adresse »** essaie d'abord des coordonnées `latitude, longitude`
(`coordinate-parser.ts`), puis, si le greffon de géocodage est chargé, une adresse
(`address-search.ts`, lu à l'appel). Un résultat **déplace le centre** sans valider : la
validation reste un seul geste, quel que soit le moyen d'y arriver. Sans géocodage, une adresse
reçoit une phrase qui dit de saisir des coordonnées ; une recherche en échec se dit autrement
qu'une recherche vide.

Pendant le pointeur, la carte est en **mode exclusif** (`enterExclusiveMode`) : les clics de
couche et les infobulles s'effacent. Un seul pointeur à la fois : en ouvrir un annule le
précédent.

`pickExtent` propose d'abord **« La vue courante »**, puis « Désigner deux coins », qui enchaîne
deux `pickPoint`.

L'analyseur de coordonnées est publié par le sous-chemin `capabilities/map-access/coordinate-parser.js`
(entrée de build déclarée), que le greffon de calcul d'itinéraire embarque : le core et lui lisent
une saisie de la même façon.

### La boussole

Le premier tour ou la première inclinaison de la vue charge `compass/view-compass.ts`, qui pose un
bouton en haut à droite. Il n'est **visible que si la vue est tournée ou inclinée** (au-delà d'un
demi-degré) ; son nom dit l'orientation et l'inclinaison. L'activer remet le nord en haut et la
vue à plat (`resetNorthPitch`, sans animation sous `prefers-reduced-motion`), après avoir mis le
focus sur la carte, puisque le bouton disparaît. L'aiguille est un losange dont la moitié nord
est pleine : en couleurs forcées, où un dégradé est retiré, elle est repeinte aux couleurs du
système (texte au nord, grisé au sud) plutôt que de laisser un bouton vide (3.23.0).

---

## Configuration

Bloc `modules.map-access` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre   | Type      | Défaut | Où c'est lu                                                                                    |
| ----------- | --------- | ------ | ---------------------------------------------------------------------------------------------- |
| `enabled`   | `boolean` | `true` | `config.ts` → `getMapAccessConfig()` ; gate d'enregistrement (opt-out) et de l'action de barre |
| `maxListed` | `number`  | `200`  | `config.ts` → `getMapAccessConfig()`, lu par `panel/feature-list.ts` ; non positif → défaut    |
| `panStepPx` | `number`  | `100`  | `config.ts` → `getMapAccessConfig()`, lu par le pointeur clavier ; non positif → défaut        |

⚠️ **Éteindre la capacité retire l'accès clavier à la carte.** Un service qui le fait doit offrir
une autre voie d'accès aux entités, sans quoi il n'est plus conforme.

---

## Contrat exposé

### API publique

`GeoLeaf.MapAccess` (`api/geoleaf.map-access.ts`, type `MapAccessPublicApi`). Les signatures se
lisent dans TypeDoc ; les membres :

| Membre              | Rôle                                                                    |
| ------------------- | ----------------------------------------------------------------------- |
| `isEnabled`         | Vrai sauf `modules.map-access.enabled: false`                           |
| `getConfig`         | Le bloc résolu, fusionné sur les défauts                                |
| `openFeature`       | Ouvre la fiche d'une entité par son identifiant, comme un clic          |
| `openList`          | Ouvre la liste (ce que fait l'action de barre) ; se charge à la demande |
| `closeList`         | Ferme la liste                                                          |
| `pickPoint`         | Demande un point ; rend `{ lng, lat }` ou `null`                        |
| `pickExtent`        | Demande une emprise ; « La vue courante » en premier                    |
| `startPointSession` | Demande une suite de points ; rend la session (`points`, `stop`)        |

### Ce que la capacité demande à l'adaptateur

La lecture du rendu passe par `IMapAdapter` (ADR-01 de [`CDC_kernel.md`](../CDC_kernel.md)), jamais
par l'accès natif : `queryRenderedEntities`, `getClusterExpansionZoom`, `getBearing`, `getPitch`,
`resetNorthPitch`, `panBy`, `getLayerLabel`. Ces membres sont **optionnels** au contrat : sans les
deux premiers, la liste est vide ; sans `getBearing`, pas de boussole ; sans `panBy`, le pointeur
déplace la carte en projetant le centre ; sans `getLayerLabel`, une couche que le profil ne déclare
pas garde son identifiant pour titre, et aucun calque n'est écarté de la liste.

### Événements

Émet `geoleaf:feature:hover` quand une entrée d'entité prend ou perd le focus. Écoute
`geoleaf:toolbar:action` (action `map-access`) ; les événements `idle`, `movestart` et `moveend` de la
carte tant que la liste est ouverte ; `moveend` et `click` tant qu'un pointeur est ouvert ; `rotate` et
`pitch` jusqu'au premier tour de la vue, puis la boussole les écoute.

---

## Dépendances et frontières

- **Cycle de vie** : dépend de `geojson` (la liste lit les couches qu'il enregistre).
- **Frontière R.8** : la capacité n'importe le kernel que par son baril
  (`kernel/shared/index.ts` : `announce`, `registerLifecycleTeardown`, `whenAppReady`) et par
  `kernel/events/` pour émettre le survol.
- **Autres capacités** : `feature-info` est lue sur `GeoLeaf.FeatureInfo` à l'appel ; seul son
  **type** est importé.
- **Poids** : seuls la déclaration, le module, le cycle de vie et l'API publique sont au démarrage ;
  la liste, le pointeur et la boussole se chargent à leur premier usage (`import()`). Mesure :
  `npm run size`.
