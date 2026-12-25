---
type: spec-capacite
title: labels — les étiquettes de texte par couche
capability_id: labels
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 449506409
date: 25 décembre 2026
---

# labels — les étiquettes de texte par couche

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/labels/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (d6fef117b).** Le bouton d'étiquettes d'une couche se touche sur 24 px, autour des 20 px dessinés. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (contre-recette des profils de démonstration).** `fc9fa171e` : le calque d'étiquettes attend le fond pour lire sa police quand un fond est enregistré (LB-13, LB-28) ; la nouvelle tentative suit `styledata` une fois l'image en cours terminée, jamais dans l'événement. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 14/12/2026 couvre (étiquettes et filtre au chemin GPU, core 3.28.0).** `d4b498ac8` : la couche d'étiquettes suit les filtres de sa couche par `adapter.followLayerFilter`, composés avec sa borne d'inclinaison (§Configuration). Le reste de la fiche, relu, reste vrai.

> ⚠️ **Ce que l'estampille du 13/12/2026 couvre (étiquettes selon l'inclinaison, core 3.28.0).** `f820e9edb` : `label.maxPitch`, porté par le filtre de construction de la couche d'étiquettes (§Configuration). Le reste de la fiche, relu, reste vrai.

> 🧭 **Contrat ici, mode d'emploi ailleurs.** Cette fiche dit ce que le sujet **doit**
> faire : périmètre, table de configuration gatée, contrat exposé, frontières. Les recettes
> et les exemples pas à pas sont dans [`packages/core/docs/labels/GeoLeaf_Labels_README.md`](../../../packages/core/docs/labels/GeoLeaf_Labels_README.md). **Les deux ne se recopient pas** — une
> divergence entre elles est un défaut, pas une nuance de point de vue.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Le mot « tooltip » est partout dans le code et il est trompeur.** Ce que la capacité appelle
> `tooltips` n'est **pas** un survol DOM : c'est une `Map` de **fermetures de retrait**, chacune
> appelant `removeLayer()` sur une couche `symbol` MapLibre native. Le rendu des étiquettes est
> entièrement dans le moteur WebGL, sans un seul nœud DOM par entité. Le nom est un vestige de
> l'implémentation Leaflet ; la structure, elle, est celle décrite ici.

---

> ⚠️ **MapLibre 6 — `zoomLevelsToOverscale` passe à `4` par défaut** (il était indéfini). Ce
> réglage change le **placement des étiquettes de polygone** et les résultats de
> `queryRenderedFeatures`. Aucune régression observée au passage en v6 (08/08/2026, sonde de
> boot : 16 couches peintes, 0 erreur) — mais c'est le premier endroit à regarder si des
> étiquettes de polygone se décalent ou disparaissent à certains zooms.

## Périmètre

### Ce que la capacité fait

Elle rend le **texte d'un attribut d'entité** au-dessus d'une couche GeoJSON ou en tuiles
vectorielles, sous forme d'une couche `symbol` **native MapLibre** posée sur la même source. Elle porte aussi le **bouton 🏷️ par
couche** dans le gestionnaire de couches, et le pilotage de la visibilité des étiquettes en fonction
du zoom ou de l'échelle.

### Ce qu'elle ne fait pas

- **Elle ne décide pas de ce qui est étiqueté** : la configuration réelle est **par couche** — la
  clé `label` du fichier de style, à défaut le bloc `labels` de la définition de couche —, pas
  dans le bloc `modules.labels` — voir §Configuration.
- **`Labels.init()` ne s'abonne à rien.** Contrairement à ce que son voisinage suggère, il **ne fait
  que journaliser**, et le pilotage des étiquettes passe par des appels directs venus du kernel.
  ⚠️ La capacité, elle, **s'abonne bien au montage** : `LabelsLifecycle.init()` pose l'écouteur du
  seam `geoleaf:layer-item:controls` (voir §Événements et abonnements), qui ne sert qu'au bouton 🏷️.
  C'est central pour son rang de boot — voir §Dépendances et frontières.
- **Elle ne crée aucun nœud DOM par entité.** Une étiquette est une entrée de couche `symbol` ;
  le seul DOM qu'elle produit est le bouton 🏷️, un par ligne de couche.
- **Elle ne gère pas les infobulles au survol** ni les popups d'entité — c'est `feature-info`.

---

## Fonctionnalités

| ID    | Fonctionnalité                                                | Entrée                                                                                                                                                                                                                   | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Code                                                                                                                      |
| ----- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| LB-01 | Rendu en couche `symbol` native                               | Couche visible, style portant `label.enabled: true`                                                                                                                                                                      | Couche MapLibre `gl-<layerId>-label-text` ajoutée sur la source de la couche — sur une couche en tuiles vectorielles, avec la _source-layer_ que l'adaptateur a enregistrée pour elle (LB-25)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `label-renderer.ts` → `createSymbolLayerForMapLibre`                                                                      |
| LB-02 | Initialisation au chargement d'une couche                     | Appel direct du chargeur GeoJSON ou du chargeur de tuiles vectorielles — **conditionné** : un style préchargé, ou une définition de couche portant `labels.enabled`                                                      | L'état d'étiquette de la couche est (re)construit ; l'ancien est purgé d'abord. ⚠️ Jusqu'à 3.7.0 le bloc `labels` ne faisait que DÉCLENCHER cet appel : personne n'en lisait le contenu (LB-03)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `labels.ts` → `initializeLayerLabels`, appelé par `kernel/geojson/loader/single-layer.ts`                                 |
| LB-03 | Précédence de la configuration **déclarée** sur celle d'appel | Le `label` OBJET du style courant ; à défaut — style sans étiquette, ou fichier de style absent (`currentStyle: null`) — le bloc `labels` de la définition de couche (3.7.0)                                             | La configuration déclarée gagne ; `enabled !== true` **désactive** franchement, sans repli sur la configuration d'appel. Un `label` CHAÎNE (nom d'affichage) n'est pas une configuration. Un seul résolveur pour tous les lecteurs : rendu, bascule, bouton, ré-affichage. De la configuration d'appel ne restent lus que `labelId`, si la déclaration ne nomme aucun `field`, et `minZoom`/`maxZoom` (les deux, ou aucun), si ni le style courant ni la configuration déclarée ne posent de `labelScale` — jusqu'au ré-affichage d'une couche déclarée `visibleByDefault: true`, ou masquée étiquettes allumées, que le cœur ré-étiquette avec une configuration d'appel vide (`kernel/geojson/layers/visibility.ts`)                                                                                                                                                                                                                          | `kernel/geojson/layer-labels.ts` → `resolveLayerLabelConfig` ; `labels.ts` → `_resolveLabelStyleConfig`                   |
| LB-04 | Repli sur une configuration d'appel                           | Aucune configuration déclarée — ni `label` objet du style, ni bloc `labels` de la définition —, mais `{ enabled: true, labelId }` fournis                                                                                | Style construit avec des valeurs par défaut (10 pt, noir, opaque, sans halo)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `labels.ts` → `_buildLabelStyleFromConfig`                                                                                |
| LB-05 | Affichage initial gouverné par `visibleByDefault`             | Configuration déclarée portant ou non `visibleByDefault`                                                                                                                                                                 | Quand la clé est présente elle **l'emporte** sur la demande de l'appelant. Absente d'un `label` de style, c'est l'appelant qui décide ; absente d'un bloc `labels` de définition, elle vaut `false` (`resolveLayerLabelConfig`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `labels.ts` → `_resolveLabelEffectiveShow`                                                                                |
| LB-06 | Couche masquée : préparé sans être rendu                      | Étiquettes configurées, couche invisible                                                                                                                                                                                 | L'état est enregistré, **aucune couche `symbol` n'est créée** — le rendu attend que la couche redevienne visible                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `labels.ts` → `_computeShouldShow`, `_createLabelsForLayer`                                                               |
| LB-07 | Bascule par couche                                            | `toggleLabels(layerId)`                                                                                                                                                                                                  | Rend le nouvel état. **Refuse** si la configuration déclarée de la couche — style ou définition — n'active pas les étiquettes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `labels.ts` → `toggleLabels`                                                                                              |
| LB-08 | Réaction au zoom                                              | `zoomend` sur la carte                                                                                                                                                                                                   | Chaque couche étiquetée est ré-évaluée : création si elle entre dans la plage, purge si elle en sort                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `labels.ts` → `_handleZoomChange`, `_processZoomLayerItem`                                                                |
| LB-09 | Plage par **échelle** ou par **zoom**                         | `labelScale: { minScale, maxScale }` ou `minZoom`/`maxZoom`                                                                                                                                                              | L'échelle prime quand elle est déclarée ; les deux bornes de zoom doivent être présentes pour s'appliquer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `labels.ts` → `_resolveShouldShowForZoom`, `_isOutOfRange`                                                                |
| LB-10 | Abonnement `zoomend` **paresseux**                            | Première couche réellement étiquetée                                                                                                                                                                                     | L'abonnement est armé à ce moment-là, pas au montage de la capacité                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `labels.ts` → `_ensureZoomListener`                                                                                       |
| LB-11 | Ré-armement sur changement d'adaptateur                       | Carte détruite puis recréée — `Core.destroy()` puis `Core.init()` —, sans `destroy()` de la capacité                                                                                                                     | L'abonnement est relâché puis reposé **sur la nouvelle carte** — la comparaison porte sur l'adaptateur, pas sur un drapeau. ⚠️ Cette ligne disait « changement de fond de carte ou de thème (échange en place) » : ni l'un ni l'autre ne crée d'adaptateur (il n'en naît qu'au boot et dans `Core.init`) ; un fond qui remplace le style relève de LB-24                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `labels.ts` → `_ensureZoomListener`                                                                                       |
| LB-12 | Suivi de la visibilité de couche                              | Couche montrée / masquée                                                                                                                                                                                                 | Étiquettes recréées ou purgées — le kernel appelle `refreshLabels` / `_hideLabelsForLayer` par le namespace. Réaffichée, une couche rend ses étiquettes comme l'utilisateur les avait laissées, allumées ou éteintes à la main ; `visibleByDefault` ne vaut que pour un premier affichage (3.23.0, `layers/visibility.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `kernel/geojson/visibility-manager.ts`                                                                                    |
| LB-13 | Pile de polices résolue sur le style chargé                   | Création d'une couche `symbol`                                                                                                                                                                                           | La police est celle du **fond** : la première `text-font` en tableau simple d'une couche `symbol` du style qui n'est pas une couche de GeoLeaf (identifiant sans le préfixe `gl-`) est reprise. Un fond présent qui ne nomme aucune police (un fond raster), ou un style illisible : repli `Noto Sans Regular`. Un style qui ne porte **aucun** fond : repli tout de suite si aucun fond n'est enregistré (`getBaseLayers` du baril `kernel/basemaps`), attente du fond sinon (LB-28). **Évite les 404 de glyphes PBF**                                                                                                                                                                                                                                                                                                                                                                                                                         | `label-renderer.ts` → `_resolveMapFontStack`                                                                              |
| LB-14 | Points → pixels                                               | `font.sizePt` d'un profil                                                                                                                                                                                                | `text-size` en pixels au ratio exact 96/72 ; `12` quand aucune taille n'est écrite                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `label-renderer.ts` → `_buildLabelSymbolLayout`                                                                           |
| LB-15 | Halo optionnel                                                | `buffer.enabled: true`                                                                                                                                                                                                   | `text-halo-color` / `-width` / `-blur` posés ; absent sinon                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `label-renderer.ts` → `_buildLabelSymbolPaint`                                                                            |
| LB-16 | Purge tolérante aux styles périmés                            | Retrait d'étiquettes après rechargement du style MapLibre                                                                                                                                                                | Chaque retrait qui jette est absorbé **individuellement**, et la table est vidée dans tous les cas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `labels.ts` → `_clearTooltips`                                                                                            |
| LB-17 | Bouton 🏷️ injecté par seam                                    | `geoleaf:layer-item:controls` émis par le gestionnaire                                                                                                                                                                   | Bouton inséré **avant** la bascule de visibilité de la ligne, ou appendu à défaut                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `lifecycle.ts`, `label-button-manager.ts` → `createButton`                                                                |
| LB-18 | Rattrapage des couches déjà rendues                           | Capacité montée après le rendu de la liste des couches                                                                                                                                                                   | Chaque `[data-layer-id]` du document est resynchronisé — filet de premier rendu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `lifecycle.ts` → `syncExistingLayers`                                                                                     |
| LB-19 | État visuel du bouton                                         | Configuration déclarée, visibilité de couche, état des étiquettes                                                                                                                                                        | Désactivé si la configuration déclarée de la couche — `label` objet du style, à défaut bloc `labels` de la définition — n'active pas les étiquettes, ou si la couche est masquée ; `aria-pressed` reflète l'état. Une couche étiquetée par la seule configuration d'appel garde donc un bouton désactivé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `label-button-manager.ts` → `_getState`, `_applyState`                                                                    |
| LB-20 | Bouton non dupliqué                                           | Seam ré-émis pour la même couche                                                                                                                                                                                         | Le bouton existant est rendu tel quel, aucun second bouton                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `label-button-manager.ts` → `createButton`                                                                                |
| LB-21 | Configuration obsolète refusée bruyamment                     | `styleFile` dans la configuration passée à `enableLabels()`                                                                                                                                                              | **Jette** une erreur nommant la couche. ⚠️ Rien n'est lu depuis le fichier de style — voir §Configuration                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `labels.ts` → `enableLabels`                                                                                              |
| LB-22 | Démontage complet                                             | `LabelsModule.destroy()` / `_reset()`                                                                                                                                                                                    | Seam détaché, **tous** les boutons 🏷️ retirés du document, étiquettes purgées, abonnements `zoomend` et `style.load` relâchés                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `lifecycle.ts` → `_reset`, `labels.ts` → `destroy`                                                                        |
| LB-23 | Déclaration introspectable                                    | —                                                                                                                                                                                                                        | `getAllCapabilities()` la liste, `getCapabilitySchema("labels")` rend son schéma                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `labels-capability.ts`                                                                                                    |
| LB-24 | Reconstruction quand le style est remplacé                    | `style.load` du moteur — tout basculement de fond qui remplace le style (vers ou depuis un fond vectoriel), et l'activation silencieuse d'un fond vectoriel par défaut au boot                                           | Chaque couche étiquetée est reconstruite par `refreshLabels`, dans la police que sert le style ENTRANT ; des étiquettes éteintes le restent. Sans elle, la couche d'étiquettes — posée hors du registre de l'adaptateur — était effacée par le diff et jamais reconstruite, `tooltips` lisant encore « affichées ». Abonnement armé avec `zoomend` (LB-10), relâché au démontage (LB-22)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `labels.ts` → `_ensureStyleListener`                                                                                      |
| LB-25 | Étiquettes d'une couche en tuiles vectorielles                | Couche MVT dont le style ou la définition déclare des étiquettes                                                                                                                                                         | La couche `symbol` nomme la _source-layer_ que dessinent les sous-couches de la couche, lue au registre de l'adaptateur. Sans elle, MapLibre refuse la couche sur une source `vector` et le signale par un événement `error`, jamais par une exception : jusqu'au 26/09/2026, le bouton restait allumé et rien n'était dessiné                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `label-renderer.ts` → `createSymbolLayerForMapLibre`                                                                      |
| LB-26 | Champ d'étiquette confronté à la donnée                       | Étiquette activée (`label` du style, à défaut `labels` de la définition), au chargement et à chaque changement de style                                                                                                  | Son `field`, jugé comme le rendu le lit : `["get", field]` sous `properties`, nom **nu** strictement — `"properties.name"` cherche une clé littéralement nommée ainsi. Le kernel nomme en `Log.warn` un champ qu'aucune entité échantillonnée ne porte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `declared-fields.ts` → `labelDeclaredFields`                                                                              |
| LB-27 | Bouton d'étiquettes nommé par sa couche (3.23.0)              | Ligne d'une couche du gestionnaire                                                                                                                                                                                       | Le bouton est nommé « Afficher les étiquettes de X » (`aria.labels.toggle_named`) quand le libellé de la ligne est trouvé, son icône en `aria-hidden` ; à défaut, le nom générique. Il reste `disabled` tant que la couche est masquée ou que ses étiquettes ne sont pas activées dans sa configuration                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `label-button-manager.ts` → `_buildLabelToggleButton`                                                                     |
| LB-28 | La couche d'étiquettes attend la police de son fond (3.32.0)  | Création d'une couche `symbol` alors que le style ne porte que des couches de GeoLeaf — la carte naît sur un style vide, et les couches de données d'un profil se chargent avant son fond — et qu'un fond est enregistré | La couche d'étiquettes **n'est pas créée** et rien n'entre dans `tooltips` (`createSymbolLayerForMapLibre` rend `false`). Créée à ce moment, elle ne pouvait nommer qu'une police de repli, demandée au serveur de glyphes du fond dès l'arrivée de son style : une 404 par chargement. La capacité retient la couche et écoute `styledata` du moteur — le seul événement qu'émettent un fond vectoriel (qui conclut aussi par `style.load`, LB-24) et un fond raster, dessiné en place : à chaque `styledata`, `refreshLabels` est rejoué pour chaque couche retenue encore active et sans couche d'étiquettes ; une couche éteinte ou construite entre-temps sort de l'attente. L'abonnement part avec la dernière couche en attente, et au démontage (LB-22). Sans fond enregistré, rien n'est attendu (LB-13). Tenu par `__tests__/capabilities/labels/label-renderer.test.ts` et `__tests__/capabilities/labels/labels-style-swap.test.ts` | `label-renderer.ts` → `_resolveMapFontStack`, `_expectsBasemap` ; `labels.ts` → `_awaitBasemap`, `_detachBasemapListener` |

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/labels/`.

---

## Configuration

Bloc `modules.labels` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre | Type      | Défaut | Où c'est lu                                                                                                                                                                    |
| --------- | --------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `enabled` | `boolean` | `true` | `config.ts` → `getLabelsConfig()` ; gate évalué à l'`init()` du module — `presets/apply-preset.ts` → `gatedModule` —, **pas** à son enregistrement. **Opt-out**, comme le gate |

### Deux étages de configuration, et le gate ne commande que le premier

C'est la nuance qui compte pour un intégrateur, et elle n'est pas dans la table ci-dessus :

| Étage                                     | Où il vit                                                                                                                     | Ce qu'il décide                                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Gate de capacité** (table ci-dessus)    | `modules.labels.enabled` d'un profil                                                                                          | Si le **cycle de vie** du module tourne — seam du bouton 🏷️ et rattrapage. Pas si le namespace existe |
| **Configuration d'étiquette, par couche** | Clé `label` du fichier de **style de couche** — à défaut, bloc `labels` de la **configuration de couche** (3.7.0), même objet | Si CETTE couche est étiquetée, et à quoi ça ressemble                                                 |

Un profil qui laisse `modules.labels` absent obtient la capacité, et **aucune étiquette** tant
qu'aucun style ni aucune configuration de couche ne porte `enabled: true`. **L'inverse éteint tout, depuis 3.20.6.** Avec `modules.labels.enabled: false`, le cycle de vie
du module est court-circuité (le seam du bouton 🏷️ et le rattrapage des couches déjà rendues), et
les deux entrées par lesquelles le noyau atteint la capacité refusent aussi :
`initializeLayerLabels` ne construit rien, `syncImmediate` ne crée aucun bouton. Le namespace,
lui, reste monté **sans condition** à la passe 1 des installeurs : c'est par lui que le chargeur
GeoJSON (dépendance injectée `getLabels()`) et celui des tuiles vectorielles atteignent
`initializeLayerLabels`, et c'est pourquoi l'interrupteur se tient à cette entrée-là. 🛑 Jusqu'en
3.20.5 il ne tenait qu'au cycle de vie : les étiquettes restaient peintes, et le bouton
réapparaissait au premier changement de visibilité, de style ou de thème.

Les clés lues dans le style de couche :

| Clé de style                     | Effet                                                                                                |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `label.enabled`                  | **Doit valoir exactement `true`** — toute autre valeur désactive                                     |
| `label.field`                    | Attribut d'entité affiché (`text-field`)                                                             |
| `label.visibleByDefault`         | Étiquettes montrées dès le chargement ; l'emporte sur la demande de l'appelant                       |
| `label.font.sizePt`              | Taille en **points**, convertie en pixels                                                            |
| `label.color` · `label.opacity`  | Couleur et opacité du texte                                                                          |
| `label.buffer.*`                 | Halo : `enabled`, `color`, `sizePx`                                                                  |
| `label.offset.placement`         | Côté où se pose l'étiquette — `center` (défaut) n'émet **aucune** propriété                          |
| `label.offset.distancePx`        | Écart en pixels jusqu'au bord de la boîte de texte (défaut `12`)                                     |
| `labelScale.{minScale,maxScale}` | Plage d'**échelle** — prime sur les bornes de zoom                                                   |
| `label.maxPitch`                 | Inclinaison, en degrés (0 à 85), au-delà de laquelle les étiquettes s'effacent (3.28.0, moteur 6.22) |

🛑 **`label.maxPitch` vit dans le filtre de CONSTRUCTION de la couche d'étiquettes, jamais dans un
propriétaire de filtre du registre.** La condition est `["<=", ["pitch"], maxPitch]`, et la
spécification n'accepte `["pitch"]` que dans le filtre d'une couche de symboles. Or la couche
`gl-<id>-label-text` est ajoutée directement au moteur, hors du registre des sous-couches ; un
propriétaire de ce registre filtrerait toutes les sous-couches de la couche — remplissage,
contour, cercle —, où le moteur refuse `["pitch"]`.

🛑 **La couche d'étiquettes suit pourtant les filtres de sa couche, COMPOSÉS avec la condition**
(3.28.0). Sur le chemin GPU du filtre (toutes les entités portent un `id` unique), les filtres du
panneau, du sous-ensemble visible et de `hideFeatures` s'écrivent dans les sous-couches ; la
couche d'étiquettes n'en étant pas, une entité filtrée gardait son étiquette. Après chaque
`addLayer`, `label-renderer.ts` appelle `adapter.followLayerFilter(layerId, labelLayerId)` :
l'adaptateur relit le filtre de construction de la couche recréée et y compose les filtres
actifs (`["all", construction, filtres]`), puis les suivants à chaque `setLayerFilter`. La
condition d'inclinaison n'est jamais remplacée. Gardé par l'E2E 140.
`_buildLabelFilter` (`label-renderer.ts`) construit le filtre ; sans valeur numérique positive ou
nulle, la couche est construite sans filtre, comme avant. Ce n'est pas `map.maxPitch`, qui borne
l'inclinaison de la caméra.

⚠️ **Le décalage se traduit en `text-anchor` + `text-radial-offset`, jamais en `text-offset`.**
Et `text-anchor` **est l'inverse** de ce que la clé publique nomme : il désigne le bord du TEXTE
posé sur le point, donc une étiquette placée `top` s'ancre par son `bottom`. La table de
conversion vit à un seul endroit — `_PLACEMENT_TO_ANCHOR` dans `label-renderer.ts` — et un test
en verrouille le sens. Le radial est retenu parce qu'il mesure la distance au **bord de la boîte
de texte** et applique lui-même la correction de ligne de base, ce qu'un `text-offset` brut
laisse à l'appelant.

🛑 **Le déclencheur est `distancePx > 0`, pas la présence de `label.offset`.** Le chemin
`enableLabels()` matérialise **toujours** un `offset: { distancePx: 0 }`, donc tester l'objet
décalerait toutes les couches qui passent par là :

```bash
grep -n "cfg.offset" packages/core/src/capabilities/labels/labels.ts
```

⚠️ **`styleFile` est refusé, pas ignoré — mais dans la configuration d'APPEL, pas dans le style.**
`enableLabels(layerId, { styleFile })` **jette** une erreur nommant la couche. C'est délibéré : la
forme obsolète pointait un second fichier de style, et l'ignorer aurait produit des couches muettes
sans explication.

🛑 **En revanche la clé n'est PAS lue dans le fichier de style.** Un `label.styleFile` écrit là est
recopié tel quel dans le style résolu et jamais relu — donc silencieusement inerte, exactement ce
que le refus voulait empêcher. Le contrôle porte sur le second argument d'`enableLabels()`, et tous
les appelants du dépôt lui passent un objet vide :

```bash
grep -rn "styleFile" packages/core/src/capabilities/labels/
grep -rn "enableLabels(" packages/core/src --include=*.ts | grep -v capabilities/labels/
```

---

## Contrat exposé

### API publique

`GeoLeaf.Labels`, construit par `public-api.ts` → `buildPublicApi()`, monté par `install.ts` →
`registerGlobals(gl)`, et re-exporté par la façade ESM `src/api/geoleaf.labels.ts`.

⚠️ **La façade expose le singleton COMPLET, pas une vue en lecture.** `buildPublicApi()` fait un
`Object.assign` sur `Labels` lui-même et lui ajoute deux aides. Ce n'est pas un relâchement : le
kernel et le gestionnaire de couches consomment `initializeLayerLabels` / `enableLabels` /
`refreshLabels` / `toggleLabels` **à travers cet objet** (voir §Frontière inverse). Une façade
restreinte les couperait de leur seul point d'accès.

| Membre                                              | Rend / fait                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `initializeLayerLabels(layerId)`                    | (Re)construit l'état d'étiquette d'une couche depuis sa configuration déclarée — `label` objet du style courant, à défaut bloc `labels` de la définition. Purge d'abord l'état existant : une couche qui ne déclare rien, ou `enabled: false`, en ressort sans état, y compris celui qu'un `enableLabels()` en ligne avait posé |
| `enableLabels(layerId, config?, showImmediately?)`  | Prépare les étiquettes ; **asynchrone**, et n'affiche que si la couche est visible                                                                                                                                                                                                                                              |
| `disableLabels(layerId)` · `_hideLabelsForLayer(…)` | Purge le rendu ; le premier éteint aussi l'état, le second non                                                                                                                                                                                                                                                                  |
| `toggleLabels(layerId)`                             | Bascule et rend le nouvel état — `false`, sans rien changer, si la configuration déclarée (style, à défaut définition) n'active pas les étiquettes : une couche étiquetée par configuration d'appel ne se bascule pas                                                                                                           |
| `refreshLabels(layerId)`                            | Purge puis recrée, si la couche est visible et les étiquettes actives — dans la police du style courant. La capacité l'appelle elle-même pour chaque couche étiquetée quand le style est remplacé (LB-24)                                                                                                                       |
| `hasLabelConfig` · `areLabelsEnabled`               | Lectures d'état, par couche                                                                                                                                                                                                                                                                                                     |
| `isEnabled()` · `getConfig()`                       | Le gate de capacité et le bloc `modules.labels` fusionné sur les défauts                                                                                                                                                                                                                                                        |
| `syncLayerControl(layerId)`                         | Repeint le **contrôle** 🏷️ de la ligne de couche — délègue à `_LabelButtonManager`                                                                                                                                                                                                                                              |
| `destroy()`                                         | Purge toutes les couches et relâche les abonnements `zoomend`, `style.load` et `styledata`                                                                                                                                                                                                                                      |

⚠️ **`syncLayerControl` est la seule entrée de cette table qui n'agit pas sur l'état des
étiquettes mais sur le CONTRÔLE qui l'affiche** — et c'est pourquoi elle existe. Les deux
divergent dès qu'un hôte change la visibilité ou le style d'une couche par sa propre voie :
l'état est juste, le bouton montre encore l'avant. Ajoutée le 04/09/2026, parce que la seule
route était jusque-là la clé interne `_LabelButtonManager`, que la page publiée
`packages/core/docs/labels/LABEL_BUTTON_MANAGER.md` enseignait nommément.

Deux autres clés sont montées par l'installeur : `_LabelButtonManager` et `_LabelRenderer`. Le
préfixe `_` marque l'usage interne, **mais les deux ne sont pas du même genre** :

- ⚠️ `_LabelButtonManager` a des **lecteurs vivants dans le kernel**, qui repeignent le bouton 🏷️
  en le lisant tardivement sur le namespace (`syncImmediate`) — retirer la clé casserait la
  synchronisation du bouton, ce n'est pas un vestige. Elle reste donc montée ; ce qui a changé le
  04/09/2026 est qu'un appelant hors du core n'a plus à passer par elle ;
- `_LabelRenderer` n'a aucun lecteur hors de la capacité, qui l'importe statiquement. Lui n'est là
  que parce qu'il était déjà dans la surface publiée avant la migration.

```bash
grep -rn "_LabelButtonManager\|_LabelRenderer" packages/core/src --include=*.ts \
  | grep -v "capabilities/labels/"
```

Typage publié : `src/global.d.ts`, section des capacités (`Labels?:` → `LabelsPublicApi`). Ne pas
citer de numéro de ligne pour ce fichier.

### Événements et abonnements

| Signal                        | Sens                               | Détail                                                                                                                                                                            |
| ----------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf:layer-item:controls` | **écouté** (seam kernel)           | Porte l'identifiant de couche et le conteneur de contrôles de la ligne                                                                                                            |
| `zoomend` (carte)             | **écouté**, paresseux              | Armé par `_ensureZoomListener`, pas au montage. Relâché au `destroy()`                                                                                                            |
| `style.load` (moteur)         | **écouté**, paresseux              | Armé avec `zoomend`, sur la carte native : reconstruit chaque couche étiquetée (LB-24). Relâché au `destroy()`                                                                    |
| `styledata` (moteur)          | **écouté**, le temps d'une attente | Armé quand une couche d'étiquettes attend son fond, sur la carte native : retente chaque couche en attente (LB-28). Relâché avec la dernière couche en attente, et au `destroy()` |

La capacité **n'émet aucun événement**.

⚠️ **Un seam a existé sans jamais avoir d'émetteur.** `Labels.init()` s'abonnait autrefois à
`geoleaf:layer-loaded` — un événement que **rien n'a jamais publié dans toute l'histoire du
dépôt**. C'est le motif du `init()` réduit à une journalisation aujourd'hui, et la raison pour
laquelle le chargeur pilote les étiquettes **par appel direct**.

### Stockage écrit

Aucun. Ni `localStorage`, ni paramètre d'URL : l'état d'étiquette d'une couche est en mémoire, et se
reconstruit au rechargement depuis sa configuration déclarée — style, à défaut définition.

---

## Décisions de conception

| Décision                                                       | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Alternative écartée                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Couche `symbol` native, pas de nœuds DOM**                   | Le placement, l'évitement de collision et le rendu sont faits par le moteur WebGL. Une surcouche DOM coûterait un nœud par entité et ne saurait pas éviter les chevauchements                                                                                                                                                                                                                                                                                                               | Des étiquettes DOM positionnées à la main — c'est ce que faisait Leaflet                   |
| **La pile de polices vient du style chargé**                   | Les noms de police CSS ne sont pas des glyphes PBF : demander « Lucida Sans » à un serveur de tuiles produit des 404 en série. Reprendre ce que le style sert déjà est la seule valeur garantie disponible                                                                                                                                                                                                                                                                                  | Écrire une police en dur, ou laisser le défaut de la spécification                         |
| **Le style intégré l'emporte, et `enabled !== true` coupe**    | Le style est la source la plus proche de la donnée. Un repli sur la configuration d'appel quand le style dit « non » ferait réapparaître des étiquettes qu'un profil a explicitement retirées                                                                                                                                                                                                                                                                                               | Fusionner les deux sources                                                                 |
| **`init()` ne s'abonne à rien**                                | Son unique abonnement historique visait un événement sans émetteur. Le garder aurait entretenu l'illusion d'un pilotage par événement là où le pilotage est un appel direct                                                                                                                                                                                                                                                                                                                 | Recréer un émetteur pour l'événement fantôme                                               |
| **Le kernel atteint la capacité par le NAMESPACE**             | `capabilities/` ne peut pas être importé depuis `kernel/`. La lecture tardive de `GeoLeaf.Labels` garde la capacité réellement élaguable et le kernel autonome                                                                                                                                                                                                                                                                                                                              | Un import statique du kernel vers la capacité                                              |
| **Abonnements `zoomend` et `style.load` armés paresseusement** | Une carte sans couche étiquetée ne doit payer ni gestionnaire de zoom ni reconstruction au changement de style                                                                                                                                                                                                                                                                                                                                                                              | S'abonner dans `init()`                                                                    |
| **Le ré-armement compare l'ADAPTATEUR, pas un drapeau**        | Une carte détruite puis recréée (`Core.destroy()` puis `Core.init()`) rend un NOUVEL adaptateur, sans `destroy()` de la capacité. Sur le drapeau seul, l'abonnement restait sur la carte jetée et les étiquettes cessaient de réagir au zoom. ⚠️ Motif longtemps écrit « un changement de fond ou de thème remplace l'adaptateur en place » : faux, aucun des deux n'en crée                                                                                                                | Un booléen « déjà abonné »                                                                 |
| **Reconstruire au `style.load`, ne pas porter la couche**      | La couche d'étiquettes lit sa police sur le style où elle naît. Déclarée à l'adaptateur pour qu'un basculement la porte telle quelle, elle garderait cette police chez un serveur de glyphes qui peut ne pas la servir (404, rendu local de repli) — LB-13 cesserait d'être vrai. `refreshLabels` relit la police du style entrant et garde l'état voulu par l'utilisateur. Le signal est le `style.load` du moteur : `geoleaf:basemap:change` n'est pas émis en `silent`, donc pas au boot | Déclarer la couche (`IMapAdapter.declareOwnedStyleIds`) ; écouter `geoleaf:basemap:change` |
| **Purge : `try` DANS la boucle, vidage EN DEHORS**             | Un style MapLibre rechargé fait jeter `removeLayer`. Envelopper toute la boucle laisserait la table non vide — or « table non vide » se lit ailleurs comme « les étiquettes sont affichées », et la couche ne se reconstruirait plus jamais                                                                                                                                                                                                                                                 | Un seul `try` autour du `forEach`                                                          |
| **Les boutons sont RETIRÉS au démontage**                      | Chaque bouton porte **deux** écouteurs posés par l'utilitaire d'attache, qui ne rend rien pour se désabonner. Laissés en place, ils restaient cliquables et appelaient un singleton détruit                                                                                                                                                                                                                                                                                                 | Ne retirer que les écouteurs                                                               |
| **Balayage du document, pas d'un conteneur**                   | Les boutons sont injectés un par ligne, depuis un seam dont la capacité ne conserve aucun conteneur                                                                                                                                                                                                                                                                                                                                                                                         | Mémoriser les conteneurs reçus par le seam                                                 |
| **`styleFile` jette au lieu d'être ignoré**                    | Une couche silencieusement muette est plus coûteuse à diagnostiquer qu'une erreur qui nomme la couche                                                                                                                                                                                                                                                                                                                                                                                       | Journaliser un avertissement et continuer                                                  |
| **Ratio points → pixels exact plutôt que `1.33`**              | Les deux ne divergent qu'à partir de 53 pt, soit une étiquette d'environ 71 px : la valeur arrondie ne gagnait rien et introduisait une constante inexplicable                                                                                                                                                                                                                                                                                                                              | Garder `1.33`                                                                              |
| **La façade expose le singleton complet**                      | Le kernel consomme les méthodes de pilotage **par cet objet** ; une vue en lecture le couperait de son seul accès                                                                                                                                                                                                                                                                                                                                                                           | Une façade restreinte aux lectures                                                         |
| Pas de `loader`                                                | Le rendu d'étiquette est tiré dès le premier chargement de couche : un `import()` paresseux arriverait après le besoin                                                                                                                                                                                                                                                                                                                                                                      | Un chargement paresseux                                                                    |

---

## Dépendances et frontières

### Dépendance de cycle de vie — et son pré-vol

`module.ts` → `LabelsModule` : `id = "labels"`, `dependencies = ["geojson"]`.

⚠️ **Ce que `init()` fait réellement, mesuré fichier par fichier** — c'est la question que pose le rang
de dépendance, et la réponse n'est pas celle que le nom de la capacité suggère :

| Étape de `LabelsLifecycle.init()`                 | Ce qu'elle lit                            | Besoin de l'état GeoJSON ? |
| ------------------------------------------------- | ----------------------------------------- | -------------------------- |
| `Labels.init()`                                   | rien — **une seule journalisation**       | **non**                    |
| `addEventListener("geoleaf:layer-item:controls")` | rien — pose un écouteur                   | **non**                    |
| `syncExistingLayers()`                            | le DOM (`[data-layer-id]`), pas la donnée | **non**                    |

**Verdict : `labels` opère sur des couches, mais son `init()` n'en lit aucune.** Le pilotage réel
arrive **plus tard**, par appels directs venus du kernel — et ces appels passent tous par le
namespace `GeoLeaf.Labels` ou par une dépendance injectée, jamais par le module de cycle de vie.
Or le namespace est monté par `registerGlobals`, à la passe 1 des installeurs, c'est-à-dire
**avant** l'initialisation de tout module. Le pipeline d'étiquettes ne dépend donc pas du rang de
`LabelsModule`.

Les sites d'appel du kernel se relèvent à la commande — ⚠️ elle rend aussi
`kernel/geojson/loader/loader-types.ts`, qui **déclare** le type de la dépendance injectée sans rien
appeler :

```bash
grep -rn "initializeLayerLabels\|refreshLabels\|enableLabels\|disableLabels\|_hideLabelsForLayer" \
  packages/core/src --include=*.ts | grep -v "src/capabilities/labels/"
```

⚠️ **Ce que le geste coûterait ici, et il n'est pas nul.** Ramener la dépendance à
`["config"]` ferait poser l'écouteur de seam **plus tôt** — donc il capterait davantage — et
laisserait `syncExistingLayers()` ne trouver aucune ligne de couche, puisque la liste n'est pas
encore rendue. Le filet de premier rendu deviendrait vide, mais il est **redondant** avec le seam
dans ce cas : il n'existe que pour le cas inverse, une capacité montée après le rendu de la liste.
Le geste paraît sûr ; il n'est pas exécuté ici, et **l'observable reste à construire** avant de le
faire — c'est un travail à part, pas celui de cette fiche.

Position dans `presets/manifest.full.ts` : **première du manifeste**, seule de son lot. La position
est porteuse — l'ordre d'enregistrement départage les égalités du tri topologique et l'ordre
d'insertion est observable par introspection.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                             | Statut vis-à-vis de R.8                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------ |
| `kernel/config/config-primitives.js`               | **Exception** nommée par la règle                                              |
| `kernel/geojson/index.js` (`GeoJSONCore`)          | **Baril** — accès par le point de médiation, pas en profondeur                 |
| `kernel/ui/index.js` (`_UIComponents`)             | **Baril**                                                                      |
| `kernel/layer-manager/item-controls-seam.js`       | **Seam** — type seul                                                           |
| `kernel/shared/index.js` — `provideDeclaredFields` | **Baril** — l'emplacement des champs déclarés, rempli par `install.ts` (LB-26) |

Le reste passe par `utils/` : `utils/log`, `utils/i18n`, `utils/general/dom-helpers`,
`utils/general/scale-utils`. L'accès à la carte se fait par la façade `api/geoleaf.core.js`
(`Core.getMap()`), jamais par un adaptateur importé. **Aucune référence à un plugin** — règle
`no-plugin-in-core`.

### Frontière inverse : le kernel appelle la capacité, sans l'importer

Cinq fichiers du kernel pilotent les étiquettes, et **aucun n'importe la capacité** :

- `kernel/geojson/loader/single-layer.ts` — par une **dépendance injectée** (`_deps.getLabels()`),
  au chargement d'une couche ;
- `kernel/geojson/layers/visibility.ts`, `kernel/geojson/visibility-manager.ts`,
  `kernel/themes/theme-applier/visibility.ts` et `kernel/layer-manager/style-selector.ts` — par
  lecture tardive de `GeoLeaf.Labels`.

C'est ce qui rend `labels` réellement élaguable : une entrée qui omet l'installeur n'a aucun
écrivain pour le namespace, et les quatre sites dégradent en no-op.

### 🛑 Ce dont la capacité DÉPEND sans pouvoir le garder : `currentStyle`

La configuration d'étiquette est lue sur `layerData.currentStyle.label` quand c'est un objet, à
défaut sur le bloc `labels` de la définition (`resolveLayerLabelConfig`, appelé par
`_resolveLabelStyleConfig`) : le style garde la priorité. La capacité n'écrit jamais
`currentStyle` — **deux chemins du kernel le font**, et ils doivent tous deux y reposer le
**document de style complet**, jamais la peinture aplatie qu'ils viennent de passer à
l'adaptateur :

| Écrivain                                    | Ce qu'il doit reposer      |
| ------------------------------------------- | -------------------------- |
| `kernel/themes/theme-applier/visibility.ts` | le `styleConfig` complet   |
| `kernel/layer-manager/style-selector.ts`    | le `res.styleData` complet |

⚠️ **Le second ne le faisait pas, et le symptôme était entièrement dans cette capacité** : au
premier changement de style, `setLayerStyle` réassignait `currentStyle` à la peinture — qui ne
porte ni `id` ni `label` —, donc `hasLabelConfig()` passait à `false` et le bouton 🏷️ se
grisait **définitivement**, y compris en revenant au style de départ. Le rattrapage
(`initializeLayerLabels` juste après) était bien appelé : il lisait un style déjà amputé.

🛑 **Et l'écriture qui aurait dû protéger visait un objet jetable.** `GeoJSONCore.getLayerData()`
reconstruit une **projection à cinq champs** ; seul `getLayerById()` rend l'entrée enregistrée.
Le type local du sélecteur déclarait pourtant `currentStyle`, ce qui faisait passer l'écriture au
typecheck. Vérification :

```bash
grep -n "currentStyle" packages/core/src/kernel/layer-manager/style-selector.ts
grep -n "getLayerData = function" -A 12 packages/core/src/kernel/geojson/layers/store.ts
```

Gardé par `packages/core/__tests__/layer-manager/style-selector-label-preservation.test.js`
(vu rouge sur les trois cas avant correctif).

### Frontière côté CSS

`install.ts` importe `./css/labels.css` — la feuille entre dans le graphe de modules par
l'installeur. Elle ne couvre que le bouton 🏷️ : le texte des étiquettes est peint par MapLibre et
n'a aucune règle CSS.

✅ **Les en-têtes qui annonçaient une exclusion du « build Lite » sont corrigés** le 19/08/2026.
Ce build n'existe plus — son retrait est motivé sur place dans la configuration de bundle, et le
site de montage alternatif que ces en-têtes citaient n'existe pas davantage.

🔻 **Il y en avait SIX dans les sources, pas deux.** Cette fiche en comptait deux parce qu'elle ne
regardait que sa propre capacité ; le recensement du 19/08 rend **trois** en-têtes annonçant une
EXCLUSION (`labels` ×2, `share`) et **trois** annonçant une PRÉSENCE « Full + Lite »
(`coordinates`, `scale`, `branding`) — alors qu'il n'y a qu'un seul build.

🛑 **Les phrases fautives ne sont pas effacées mais datées sur place** : une distinction de build
disparue ne se lit pas comme une erreur, elle se lit comme une **contrainte vivante** — un lecteur
s'organise autour, un relecteur cherche le graphe qu'elle nomme.

---

## Écarts au CDC source

**Aucun CDC source.** `labels` n'a jamais eu de cahier des charges dédié dans le dossier de tri :
cette fiche est écrite intégralement contre le code. C'est déjà le régime de sept des onze fiches du
palier S.
