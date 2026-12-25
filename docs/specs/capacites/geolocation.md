---
type: spec-capacite
title: geolocation — le suivi GPS de la position de l'utilisateur
capability_id: geolocation
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 07172654e
date: 23 décembre 2026
---

# geolocation — le suivi GPS de la position de l'utilisateur

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/geolocation/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 02/12/2026 (lot L5) couvre** — `3412fbc66` (core 3.23.0) : un second clic avant le premier point arrête la veille au lieu d'en ouvrir une seconde (GE-11).

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Son contrôle est invisible, et ce n'est pas un défaut.** `.geoleaf-ctrl-geolocation` est en
> `display: none !important` : rien ne l'atteint au doigt. Son lien est cliqué **par programme**,
> et par trois appelants — la **pastille de la barre d'outils mobile**
> (`kernel/ui/mobile/mobile-toolbar.ts`), l'outil GPS de `measure`
> (`packages/plugins/measure/src/tools/tool-gps.ts`) et `position-share`
> (`packages/plugins/position-share/src/gps-watch.ts`), qui écrit le motif du détour là où il se
> lit : un navigateur n'accorde la géolocalisation **qu'au geste de l'utilisateur**, et ce geste
> est câblé ici. Le contrôle est donc un **mécanisme** — et le seul chemin de demande de
> permission du dépôt —, pas une surface visible. Voir §Dépendances.

---

## Périmètre

### Ce que la capacité fait

Elle démarre et arrête une **veille GPS**, centre la carte sur la position obtenue, y dessine un
**marqueur d'utilisateur** et un **cercle de précision**, propose un **bouton de recentrage** quand
la carte a dérivé, et publie l'état GPS comme **seam** lisible par les autres capacités et par les
plugins.

### Ce qu'elle ne fait pas

- **Elle ne géocode pas** : convertir une adresse en coordonnées est le plugin `geocoding`.
- **Elle ne mesure rien** : les distances relèvent du plugin `measure` (qui, lui, **écoute** l'état
  publié ici).
- **Elle ne filtre pas par proximité** : c'est la capacité [`filter`](filter.md) qui lit l'état GPS
  pour son mode de proximité.
- **Elle n'affiche pas ses propres messages.** Les notifications passent par la capacité
  `toast-renderer`, atteinte **au runtime** : absente, chaque appel est un non-événement.
- **Elle ne mémorise rien.** Aucune persistance : l'état vit le temps de la page.

---

## Fonctionnalités

| ID    | Fonctionnalité                           | Entrée                                                                                                                                                                                                        | Sortie observable                                                                                                                                                                                                                                                                                                                                                             | Code                                                                   |
| ----- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| GE-01 | Contrôle monté sur la carte              | `GeolocationModule.init(adapter)`, capacité activée                                                                                                                                                           | `.geoleaf-ctrl-geolocation.geoleaf-ctrl-group.geoleaf-ctrl` ajouté à `position` — **masqué par la CSS**                                                                                                                                                                                                                                                                       | `geolocation.ts` → `initGeolocationControl`                            |
| GE-02 | Refus quand l'API n'existe pas           | Navigateur sans `navigator.geolocation`                                                                                                                                                                       | Avertissement journalisé, **aucun contrôle** — pas de throw                                                                                                                                                                                                                                                                                                                   | `geolocation.ts` → garde d'entrée                                      |
| GE-03 | Démarrage de la veille                   | Clic, ou `Enter` / `Espace` sur le lien                                                                                                                                                                       | `watchPosition` en haute précision, sans position mise en cache ; classe `gl-is-locating` posée, `aria-pressed="true"` dès la demande ; repasse à `"false"` à l'arrêt comme à l'erreur. Le lien reste un `<a role="button">` (le sélecteur `.geoleaf-ctrl-geolocation a` est lu par d'autres paquets), icône en `aria-hidden` (3.23.0 — l'état n'était dit que par la classe) | `geolocation.ts` → `_makeToggleGeolocation`                            |
| GE-04 | Notification d'attente persistante       | idem                                                                                                                                                                                                          | Un message « localisation en cours », **persistant et non congédiable**, mémorisé pour être refermé                                                                                                                                                                                                                                                                           | `geolocation.ts` → `_makeToggleGeolocation`                            |
| GE-05 | Premier point GPS                        | Première position reçue                                                                                                                                                                                       | Carte centrée à un zoom dédié, marqueur posé, message d'attente refermé, message de succès affiché                                                                                                                                                                                                                                                                            | `geolocation.ts` → `_onGeoPositionSuccess`                             |
| GE-06 | Marqueur d'utilisateur                   | Position reçue                                                                                                                                                                                                | Marqueur DOM `gl-user-location-dot`, ancré en son centre ; l'icône est un **cercle SVG** porteur de `.gl-user-location-dot` — les icônes de marqueur passent une liste blanche SVG, qui retirait le `<div>` d'avant : jusqu'en 3.20.5 le marqueur était vide et seul le cercle de précision se voyait                                                                         | `geolocation.ts` → `_updateGeoMarkers`                                 |
| GE-07 | Cercle de précision                      | Précision **inférieure au seuil**                                                                                                                                                                             | Couche GeoJSON `gl-geoloc-accuracy` en bleu, dont le rayon porte la précision en mètres                                                                                                                                                                                                                                                                                       | `geolocation.ts` → `_updateGeoMarkers`                                 |
| GE-08 | Précision trop grossière ⇒ pas de cercle | Précision au-delà du seuil                                                                                                                                                                                    | Marqueur seul — un cercle d'un kilomètre n'informe personne                                                                                                                                                                                                                                                                                                                   | `geolocation.ts` → `_updateGeoMarkers`                                 |
| GE-09 | Bouton de recentrage                     | Carte déplacée au-delà d'un seuil de distance                                                                                                                                                                 | `#gl-recenter-btn` reçoit `gl-is-visible` ; un clic recentre au zoom courant                                                                                                                                                                                                                                                                                                  | `geolocation.ts` → `_checkRecenterVisibility`, `_createRecenterButton` |
| GE-10 | Positions suivantes                      | Nouvelles positions de la veille                                                                                                                                                                              | Marqueur et cercle remplacés, **sans re-centrer** la carte ; la visibilité du recentrage est réévaluée                                                                                                                                                                                                                                                                        | `geolocation.ts` → `_onGeoPositionSuccess`                             |
| GE-11 | Arrêt de la veille                       | Second clic — y compris AVANT le premier point (3.23.0 : la bascule ne lisait que `active`, posé au premier point, et un second clic en attente ouvrait une seconde veille par-dessus la première, orpheline) | `clearWatch`, marqueur et cercle retirés, bouton de recentrage retiré, `moveend` détaché, état remis à zéro                                                                                                                                                                                                                                                                   | `geolocation.ts` → `_stopGeolocation`                                  |
| GE-12 | **Erreur ⇒ démontage COMPLET**           | Permission refusée, position indisponible, délai dépassé                                                                                                                                                      | Le **même** nettoyage qu'un arrêt volontaire, puis un message traduit selon le code d'erreur                                                                                                                                                                                                                                                                                  | `geolocation.ts` → `_onGeoPositionError`                               |
| GE-13 | Annonce de changement d'état             | Première position de la veille, ou veille arrêtée (geste, erreur) — pas au démarrage : une veille qui cherche sa position n'annonce rien                                                                      | `geoleaf:geolocation:statechange` (`{ active }`) émis **sur le conteneur de carte**, remontant ; `active: true` part au premier point, comme `getState().active`                                                                                                                                                                                                              | `geolocation.ts` → `_stopGeolocation`, `_onGeoPositionSuccess`         |
| GE-14 | Seam d'état GPS                          | —                                                                                                                                                                                                             | `GeoLeaf.Geolocation.getState()` rend la position, la précision, l'horodatage et les drapeaux de veille                                                                                                                                                                                                                                                                       | `public-api.ts`, `state.ts`                                            |
| GE-15 | Interactivité du cercle configurable     | `ui.interactiveShapes`                                                                                                                                                                                        | Le cercle de précision est cliquable ou non, selon ce réglage **global**, pas un réglage propre                                                                                                                                                                                                                                                                               | `geolocation.ts` → `_updateGeoMarkers`                                 |
| GE-16 | Neutralisation de la propagation         | Interaction sur le contrôle                                                                                                                                                                                   | Ni pan ni zoom parasite de la carte dessous                                                                                                                                                                                                                                                                                                                                   | `geolocation.ts` → `blockMapPropagation`                               |
| GE-17 | Démontage complet                        | `GeolocationModule.destroy()` / `_reset()`                                                                                                                                                                    | Veille arrêtée, écouteurs détachés, marqueur, cercle et contrôle retirés ; **`Core.destroy()` désarme aussi** (couture de démontage) : la veille s'arrête et `getState().active` repasse à faux, sans toucher la carte déjà détruite (3.20.6 ; jusque-là la veille survivait à la carte)                                                                                      | `geolocation.ts` → `fullDestroy` ; `lifecycle.ts` → `_reset`           |
| GE-18 | Déclaration introspectable               | —                                                                                                                                                                                                             | `getAllCapabilities()` la liste, `getCapabilitySchema("geolocation")` rend son schéma sans `loader`                                                                                                                                                                                                                                                                           | `geolocation-capability.ts`                                            |

⚠️ **GE-12 est une correction, pas une commodité, et c'est la ligne à ne jamais « simplifier ».**
Le gestionnaire d'erreur ne faisait qu'un nettoyage **partiel** : il retirait les classes, remettait
l'état à inactif et fermait le message — mais laissait courir la veille, gardait l'identifiant de
veille renseigné, laissait le bouton de recentrage dans le DOM et `moveend` attaché. Comme l'état
repassait à « inactif », **un second clic repartait dans la branche de démarrage et écrasait
l'identifiant de veille sans l'annuler** : une souscription GPS fuyait à chaque cycle
erreur → re-clic. Et après une erreur survenue en cours de veille, `moveend` recentrait encore sur
une position morte. Le correctif a été d'**emprunter** la fonction d'arrêt existante, qui faisait
déjà exactement le bon nettoyage.

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/geolocation/` —
déclaration, contrôle, et l'état en propre.

---

## Configuration

Bloc `modules.geolocation` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre  | Type      | Défaut      | Où c'est lu                                                                                         |
| ---------- | --------- | ----------- | --------------------------------------------------------------------------------------------------- |
| `enabled`  | `boolean` | `true`      | `config.ts` → `getGeolocationConfig()` ; gate **opt-out**, revérifié tardivement par `lifecycle.ts` |
| `position` | `string`  | `"topleft"` | `lifecycle.ts` puis `geolocation.ts` → `addControl`                                                 |

⚠️ **`position` n'a presque aucun effet visible**, puisque le contrôle est masqué (voir l'encadré de
tête). Elle détermine le conteneur MapLibre dans lequel le nœud est inséré — ce qui reste observable
dans le DOM, et compte pour la CSS qui cible `.maplibregl-ctrl-top-left .geoleaf-ctrl-geolocation`.

Gate **opt-out** (`enableWhenAbsent: true`), comme [`coordinates`](coordinates.md) : les deux étages
disent la même chose, le gate tardif du cycle de vie revérifiant `enabled !== false` sur la
configuration fusionnée. Migré de l'ancien drapeau `ui.showGeolocation`.

### Les réglages qui ne sont PAS configurables

La capacité porte une dizaine de constantes nommées dans `geolocation.ts` — seuil de distance du
bouton de recentrage, zoom du premier point, seuil de précision au-delà duquel le cercle n'est pas
dessiné, durées et délais, tailles d'icônes, peinture du cercle. Aucune n'est exposée à la
configuration.

C'est délibéré : ce sont des réglages d'ergonomie, pas des paramètres d'intégration. Les valeurs
sont **nommées** dans le code plutôt que dispersées en littéraux, ce qui les rend lisibles sans les
publier. La couleur du cercle est notamment **non thématisée** de façon assumée : c'est la teinte que
les utilisateurs associent à « ma position ».

---

## Contrat exposé

### API publique

`GeoLeaf.Geolocation`, construit par `public-api.ts` → `buildPublicApi()`, monté par `install.ts` →
`registerGlobals(gl)`, re-exporté par la façade ESM `src/api/geoleaf.geolocation.ts`.

| Membre        | Rend                                                                     |
| ------------- | ------------------------------------------------------------------------ |
| `isEnabled()` | `true` quand `modules.geolocation.enabled !== false` (gate **opt-out**)  |
| `getConfig()` | Le bloc `modules.geolocation` fusionné sur les défauts                   |
| `getState()`  | **Le singleton d'état GPS vivant** : `active`, `watchId`, `userPosition` |

⚠️ **`getState()` rend le singleton lui-même, pas une copie.** Le type est présenté comme un
« instantané », mais l'objet est la référence vivante : un consommateur qui le garde voit les
positions suivantes changer sous lui. ⚠️ **Cette ligne a nommé `filter` et `measure` comme les
exploitants de cette référence vivante jusqu'au 01/09/2026, et ni l'un ni l'autre ne passe par ce
membre** : le mode de proximité de `filter` importe le module d'état **directement** (voir §Le seul
lien capacité → capacité). `measure`, lui, monte sa propre veille pour ses sommets, et ne lisait
l'état que pour savoir si la veille tournait — sous un nom inexistant, `UI._geolocationActive` :
il cliquait toujours le contrôle, et éteignait le GPS d'un utilisateur qui l'avait allumé. Corrigé
le 15/10/2026 par `isGeolocationActive()` de `@geoleaf/host-runtime`, puis par `isGeolocationWatching()`
(décembre 2026), qui compte aussi une veille qui cherche encore sa première position (`watchId`). Les lecteurs du seam sont
hors du core, et ils le rappellent à chaque usage plutôt que de retenir la référence :
`packages/libs/host-runtime/src/geolocation-seam.ts` — lu par `isochrone`, `routing` et `measure`
—, `packages/plugins/editor/src/add-form/placement-form.ts` et
`packages/plugins/position-share/src/emitter.ts`. Ne pas le muter depuis l'extérieur.

Typage publié : `src/global.d.ts`, section des capacités (`Geolocation?:` →
`GeolocationPublicApi`). Ne pas citer de numéro de ligne pour ce fichier.

### Événements

| Événement                         | Sens       | Émis où                                            | Détail                               |
| --------------------------------- | ---------- | -------------------------------------------------- | ------------------------------------ |
| `geoleaf:geolocation:statechange` | **émis**   | Sur le **conteneur de carte**, en remontant        | `{ active: boolean }`                |
| `moveend`                         | **écouté** | Sur l'adaptateur, **seulement pendant une veille** | Réévalue la visibilité du recentrage |

⚠️ **Émis sur un élément du DOM et non par le bus** — sur le conteneur de carte, avec
`bubbles: true`, donc il remonte jusqu'à `document` et s'écoute des deux façons. Il est
**typé** dans `contracts/event-bus.contract.ts` (`GeoLeafGeolocationStateChangeDetail`).

🛑 **Il s'appelait `gl:geoloc:statechange` jusqu'au 16/08/2026, et ce paragraphe disait alors
l'exact contraire :**

> ~~Il échappe donc au dispositif de typage des événements […]. **Ce n'est pas une omission de
> la baseline : il n'entre pas dans son périmètre.**~~

**Ces deux phrases étaient exactes et c'est précisément ce qui les rendait coûteuses.** Elles
décrivaient une cécité — `EVENT_LITERAL_RE` est ancré sur `^geoleaf:`, donc un nom hors préfixe
n'apparaît dans **aucune** mesure, ni comme dette ni comme manque — et la présentaient comme une
propriété de périmètre plutôt que comme un défaut. Un fait juste peut documenter un angle mort
sans jamais le refermer ; c'est ce qui a fait vivre le défaut après que la ligne l'eut nommé.
Renommé au S2 de R9, il est entré dans le domaine, et **EM-01 l'a réclamé aussitôt** — la
preuve de la cécité, pas son démenti. La classe est désormais fermée par **EM-03**
(`scripts/lib/event-gates.cjs`) : un littéral d'événement contenant un `:` doit commencer par
`geoleaf:`.

Deux consommateurs connus, et ils ne sont pas dans cette capacité :
`kernel/ui/mobile/mobile-toolbar.ts` (pour teinter la pastille) et
`packages/plugins/measure/src/tools/tool-gps.ts` — **il franchit donc la frontière core →
plugin**, ce qui en fait un contrat public quel que soit le nom qu'il portait.

---

## Décisions de conception

| Décision                                                     | Pourquoi                                                                                                                                                                                                                                                                                                                                                | Alternative écartée                                                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Le contrôle est masqué, la pastille mobile le pilote**     | Une seule implémentation du comportement GPS, atteinte depuis la surface visible du moment. Le contrôle joue le rôle de **mécanisme** ; le clic par programme évite de dupliquer la logique dans la barre d'outils                                                                                                                                      | Deux implémentations, ou un contrôle visible en plus de la pastille — deux surfaces à garder en phase                   |
| **L'état GPS est un singleton ESM, publié comme seam**       | Les lecteurs sont hors du core — `editor`, `routing`, `position-share` — et aucun ne doit importer statiquement la capacité : le seam rend l'absence de capacité indolore. En interne c'est autre chose : la proximité de `filter` lit le même singleton par import direct, et la barre d'outils mobile ne le lit pas du tout — elle écoute l'événement | Un état privé plus des événements — chaque consommateur devrait reconstruire la position courante à partir des annonces |
| **L'erreur emprunte le démontage de l'arrêt volontaire**     | Un nettoyage partiel laissait fuir une souscription GPS à chaque cycle erreur → re-clic, et laissait `moveend` recentrer sur une position morte. La fonction d'arrêt faisait déjà le bon travail                                                                                                                                                        | Réécrire une moitié du nettoyage dans le gestionnaire d'erreur — c'est l'état d'avant, et il fuyait                     |
| **Ne re-centrer qu'au premier point**                        | Recentrer à chaque position rendrait la carte impossible à explorer pendant une veille. Le bouton de recentrage rend le geste **explicite** quand l'utilisateur le veut                                                                                                                                                                                 | Recentrer en continu                                                                                                    |
| **Le bouton de recentrage n'apparaît qu'au-delà d'un seuil** | Il serait du bruit visuel quand la carte est déjà sur l'utilisateur                                                                                                                                                                                                                                                                                     | L'afficher en permanence pendant la veille                                                                              |
| **Pas de cercle au-delà d'un seuil de précision**            | Un cercle de plusieurs centaines de mètres n'informe pas, il masque la carte                                                                                                                                                                                                                                                                            | Toujours dessiner le cercle                                                                                             |
| **Notifications atteintes au runtime, pas importées**        | La capacité de notification est optionnelle : un import statique la rendrait obligatoire. Absente, chaque appel est un non-événement — dégradation gracieuse, pas panne                                                                                                                                                                                 | Un import statique de `toast-renderer`                                                                                  |
| **Notification d'attente persistante et non congédiable**    | Obtenir un premier point peut prendre plusieurs secondes ; un message qui s'efface laisserait l'utilisateur sans retour. Elle est mémorisée pour être refermée à coup sûr — succès **comme** erreur                                                                                                                                                     | Un message éphémère                                                                                                     |
| **Haute précision, jamais de position mise en cache**        | Une position en cache placerait l'utilisateur là où il était, ce qui est pire que pas de position du tout pour un usage cartographique                                                                                                                                                                                                                  | Autoriser une position récente                                                                                          |
| **Couleur du cercle non thématisée**                         | C'est la teinte conventionnelle de « ma position » ; la faire varier avec la palette la rendrait méconnaissable                                                                                                                                                                                                                                         | La brancher sur les jetons de thème                                                                                     |
| **Réglages d'ergonomie non exposés à la configuration**      | Ce sont des choix d'interface, pas des paramètres d'intégration. Ils sont **nommés** dans le code pour rester lisibles, sans devenir des promesses publiques                                                                                                                                                                                            | Les publier dans le `configSchema` — chacun deviendrait une surface à maintenir                                         |
| **Icônes construites par le helper de sécurité**             | Les tracés sont statiques, mais le dépôt interdit `innerHTML` hors des helpers : la règle ne se négocie pas au cas par cas                                                                                                                                                                                                                              | `innerHTML`                                                                                                             |
| Pas de `loader`                                              | Inline avec le bundle UI ; le gate de configuration décide                                                                                                                                                                                                                                                                                              | Un `import()` paresseux                                                                                                 |

---

## Dépendances et frontières

### Dépendance de cycle de vie

`module.ts` → `GeolocationModule` : `id = "geolocation"`, `dependencies = ["geojson"]` — monte après
la carte et les couches, la barre d'outils lui déléguant les clics. Le montage est **synchrone** à
l'`init()` du module, qui tourne après la fusion de la configuration : le gate tardif y lit donc la
bonne valeur, sans attendre d'événement.

Sa position dans `presets/manifest.full.ts` est celle du lot des contrôles de carte simples.

### ⚠️ Le seul lien capacité → capacité de ce palier

`capabilities/filter/panel/proximity/proximity-gps-mode.ts` importe **`packages/core/src/capabilities/geolocation/state.js`**
directement. La règle R.8 encadre `capabilities/` → `kernel/`, pas `capabilities/` →
`capabilities/` : cet import n'est donc interdit par rien, et il est assumé sur place dans l'en-tête
de `state.ts`.

Le coût est faible **et mesurable** : `state.ts` n'importe qu'un **type** (effacé à la compilation),
donc `filter` tire un singleton de quelques lignes, **pas** les centaines de lignes du contrôle. Tous
les autres consommateurs évitent l'import statique par deux voies, et **la barre d'outils mobile
n'emprunte pas celle que cette ligne lui prêtait** : elle n'appelle jamais `getState()`, elle
écoute `geoleaf:geolocation:statechange` sur le conteneur de carte et clique le lien du contrôle.
Le seam `GeoLeaf.Geolocation.getState()`, lui, sert les lecteurs hors du core.

### Ce que le seam ne rend PAS — et deux consommateurs l'ont contourné plutôt que de l'élargir

> 📌 **Versé le 26/08/2026**, à l'archivage des documents de run qui le portaient. Deux chantiers
> indépendants ont découvert ce fait séparément : c'est la signature d'un fait qu'on redécouvrira
> une troisième fois s'il n'a pas de domicile.

Le seam rend **position, précision, horodatage et drapeaux d'état — et rien de plus**. `heading`
et `speed` en sont **délibérément absents**, alors que la plateforme les expose.

⚠️ **La conséquence n'est pas théorique** : deux consommateurs ont monté leur propre veille de
position plutôt que d'élargir le seam, et pour **deux manques distincts** — `navigation` pour le
cap (`packages/plugins/navigation/src/platform/geo.ts`), `measure` pour un flux de points bruts à
sa cadence, filtré par saut de vitesse (`packages/plugins/measure/src/tools/tool-gps.ts`). ⚠️ Cette
ligne a écrit « tous deux ont eu besoin du cap » jusqu'au 01/09/2026 : `measure` ne lit jamais
`coords.heading`, et confondre les deux manques ferait chercher UN élargissement là où il en
faudrait deux. Le contrat
de guidage du plugin `navigation` en porte la trace, jusqu'au détail qui compte : il déclare son
cap `number | null`, `null` et non `0` quand il est inconnu, _« parce que la plateforme le retient
précisément quand elle ne sait pas »_ — une distinction que le seam n'aurait pas eu à réinventer.

🛑 **Élargir le seam est le geste que cette absence DÉSIGNE, pas un contournement** — mais il est
explicite, et il se motive sur place : deux contournements valent un besoin, trois valent une
frontière mal placée.

🛑 **Et un troisième cas ne contourne pas : il se trompe, sans que rien ne le dise.**
`packages/plugins/routing/src/origin.ts` lit `permission`, `position` et `coordinates` sur ce que
rend `getState()`. Le seam rend `active`, `watchId` et `userPosition` — **aucun de ces trois noms
n'a jamais existé ici**. Le plugin déclare sa propre forme locale, tous les membres optionnels :
rien ne rougit, ni au typage ni au test, et « partir de votre position » y répond `no-fix` quelle
que soit la veille en cours. C'est le coût exact d'un seam décrit ailleurs que dans son type : un
lecteur hors du core ne peut pas se tromper **contre** `GeolocationPublicApi`, il ne peut se
tromper que contre une copie de mémoire. Un quatrième lecteur qui redéclare la forme à côté vaut
donc moins un élargissement du seam qu'une **surface de type que les plugins puissent importer**.

✅ **Elle existe depuis le 15/10/2026** : `packages/libs/host-runtime/src/geolocation-seam.ts`
déclare la forme une fois, lit la position et allume la veille par le contrôle — sans le basculer
quand elle tourne déjà. Le quatrième lecteur, `isochrone`, l'importe au lieu de redéclarer, et
`routing` y est passé le même jour : son « partir de votre position » fonctionne depuis.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                     | Statut vis-à-vis de R.8           |
| ------------------------------------------ | --------------------------------- |
| `kernel/config/config-primitives.js`       | **Exception** nommée par la règle |
| `kernel/security/index.js` (`DOMSecurity`) | **Baril** — conforme              |

Le reste passe par `utils/` : `utils/log`, `utils/i18n`, `utils/general/dom-helpers`,
`utils/controls/propagation-blocker`, et `utils/geo/haversine` pour la distance de dérive.

⚠️ **La capacité lit `ui.interactiveShapes` directement dans `geolocation.ts`**, par son propre
accès à la configuration — et non par `config.ts`, qui ne connaît que le bloc `modules.geolocation`.
C'est un réglage **global d'interface**, pas un paramètre de cette capacité : le mettre dans son
`configSchema` en ferait une seconde source de vérité.

### Contrats

`contracts/map-adapter.contract.js` (`IMapAdapter`, `GeoLeafControl`, `GeoLeafControlPosition`) et
`contracts/ui-controls.contract.js` (`IGeoLocationState`, `UserPositionState`). Contrairement à
[`branding`](branding.md) et [`coordinates`](coordinates.md), cette capacité consomme
**directement** `IMapAdapter` — elle a besoin d'une large part de sa surface : `addControl`,
`createMarker`, `removeMarker`, `addGeoJSONLayer`, `removeLayer`, `setView`, `getCenter`,
`getZoom`, `getContainer`, `on`, `off`. Un type structurel local n'aurait rien resserré.

Elle ne touche jamais MapLibre directement — une règle ESLint interdit à `capabilities/**`
d'importer `adapters/maplibre/*`. **Aucune référence à un plugin** — règle `no-plugin-in-core`,
même si deux plugins consomment son seam : la dépendance va dans l'autre sens.

### Frontière côté CSS

`css/geolocation.css`, sous `@layer gl.capabilities`, tirée par `install.ts` — donc elle se
tree-shake avec le code. Son en-tête documente une histoire utile : cette feuille a été **sortie**
des feuilles kernel au S6, où des sélecteurs groupés la nommaient explicitement
(`.geoleaf-ctrl-zoom, …, .geoleaf-ctrl-geolocation { … }`) — et c'est exactement ce qui rendait la
capacité indétachable du bundle. Le kernel possède désormais le **rôle** `.geoleaf-ctrl` ; cette
feuille ne possède que ce qui est propre à la géolocalisation, en commençant par son propre
masquage.
