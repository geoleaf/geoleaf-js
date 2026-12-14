---
type: spec-capacite
title: legend — la légende cartographique, déduite des fichiers de style
capability_id: legend
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: ca64c6d15
date: 13 décembre 2026
---

# legend — la légende cartographique, déduite des fichiers de style

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/legend/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 13/12/2026 couvre (coins arrondis, core 3.28.0).** `ca64c6d15` : la vignette arrondie d'un style qui déclare `cornerRadius` — LG-25. Le reste de la fiche, relu, reste vrai.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre (couche raster, core 3.27.0).** `d4b01c210` : l'entrée image d'une couche raster — LG-24. Le reste de la fiche, relu, reste vrai.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre (symboles proportionnels, core 3.27.0).** `d548ee2e6` : la section de cercles emboîtés d'un style `proportional` — LG-23 ; `b37e497d6` lui donne la marge haute où s'écrit la valeur du plus grand cercle. Le reste de la fiche, relu, reste vrai.

> ⚠️ **Ce que l'estampille du 08/12/2026 couvre (jointure, core 3.25.0).** `79af5bec5` : la légende d'un style par classes — LG-22. Le reste de la fiche, relu, reste vrai : un style à `styleRules` est rendu comme avant.

> ⚠️ **L'estampille du 30/11/2026 est collatérale.** `13bfe26b1` met en anglais les messages d'erreur et de journal de `legend.ts` ; rien de ce que la fiche décrit n'en dépend. Relu : inchangé.

> 🧭 **Contrat ici, mode d'emploi ailleurs.** Cette fiche dit ce que le sujet **doit**
> faire : périmètre, table de configuration gatée, contrat exposé, frontières. Les recettes
> et les exemples pas à pas sont dans [`packages/core/docs/legend/GeoLeaf_Legend_README.md`](../../../packages/core/docs/legend/GeoLeaf_Legend_README.md). **Les deux ne se recopient pas** — une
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

---

## Périmètre

### Ce que la capacité fait

Elle construit un panneau d'accordéons — **un par couche visible** — dont les entrées sont
**générées** à partir du fichier de style JSON de la couche, croisé avec la taxonomie pour les
catégories, les couleurs et les icônes. Elle **reflète** la visibilité ; elle ne la pilote pas.

### Ce qu'elle ne fait pas

- **Elle ne décide pas de la visibilité.** L'autorité est le `VisibilityManager` du kernel : la
  légende lit `getVisibilityState(layerId)` et exclut du rendu ce qui est hors échelle. Une couche
  masquée par le zoom disparaît de la légende sans que la légende l'ait su autrement.
- **Elle ne charge pas les légendes du thème actif** — elle charge celles de **toutes** les couches
  configurées. Le filtrage par thème a existé, il était **mort** (`ThemeSelector` n'a jamais exposé
  le `getActiveTheme()` qu'il lisait, la lecture valait toujours `undefined`), et la branche a été
  retirée. Le comportement n'a pas changé : il est seulement devenu lisible.
- **`toggleAccordion()` ne fait rien.** La méthode est publiée par la façade et son corps est vide —
  le pliage est géré visuellement par le rendu. Elle est conservée parce qu'elle est dans la surface
  gelée par le golden-master des façades, pas parce qu'elle agit.
- **Elle ne peint pas la carte.** Aucune écriture de style, aucune couche MapLibre ; son seul effet
  sur le moteur est nul, et son seul effet sur le DOM est son propre contrôle.

---

## Fonctionnalités

| ID     | Fonctionnalité                                                 | Entrée                                                                                                                      | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Code                                                                                                                                                  |
| ------ | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| LG-01  | Montage différé au démarrage complet                           | `geoleaf:app:ready`                                                                                                         | Le contrôle est construit et ajouté à la carte. Abonnement par `whenAppReady()` : écouteur `{ once: true }` avant le dévoilement, montage **immédiat** si l'`init()` arrive après — un seul montage par cycle de vie                                                                                                                                                                                                                                                                                                                                                                                                                   | `lifecycle.ts` → `init`                                                                                                                               |
| LG-02  | Gate tardif sur la configuration **fusionnée**                 | `modules.legend.enabled` d'un profil                                                                                        | Le contrôle n'est monté que si la clé ne vaut pas `false`. Le gate de la capacité lit déjà la configuration fusionnée, à l'`init()` du module : ce gate-ci répète la même décision — voir §Configuration                                                                                                                                                                                                                                                                                                                                                                                                                               | `lifecycle.ts` → `_onAppReady`                                                                                                                        |
| LG-03  | Registre des couches issu du profil                            | Profil actif                                                                                                                | Une entrée par couche déclarée, **dans l'ordre du profil** — c'est cet ordre qui ordonne les accordéons                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `legend.ts` → `_initializeAllLayers`                                                                                                                  |
| LG-04  | Génération d'une légende depuis un style                       | `loadLayerLegend(layerId, styleId, layerConfig)`                                                                            | Le document de style est **d'abord cherché dans le magasin semé par le bundle de profil** (`styleDocumentStore`, clé `profileId:layerId:styleId`) et servi sans requête s'il y est ; **à défaut seulement** il est `fetch` — puis converti en sections / items, et le panneau est reconstruit                                                                                                                                                                                                                                                                                                                                          | `legend.ts`, `legend-generator.ts`                                                                                                                    |
| LG-05  | Reconstruction **anti-rebond**                                 | Rafale d'appels de visibilité ou de chargement                                                                              | Une seule reconstruction, différée. Sans quoi un changement de thème en déclencherait une par couche                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `legend.ts` → `_scheduleRebuild`                                                                                                                      |
| LG-06  | Exclusion des couches hors échelle                             | Zoom                                                                                                                        | L'accordéon disparaît. L'état vient du `VisibilityManager`, avec repli sur l'état local si le gestionnaire est absent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `legend.ts` → `_updateLegendContent`                                                                                                                  |
| LG-07  | Retrait du contrôle quand il n'y a plus rien                   | Registre vidé                                                                                                               | Le contrôle est retiré de la carte plutôt que laissé vide                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `legend.ts` → `_rebuildDisplay`                                                                                                                       |
| LG-08  | Icônes de taxonomie par sprite SVG                             | Style dont les règles sont indexées par catégorie                                                                           | Symboles rendus par `<use href="#…">` sur le sprite du profil, injecté par le chargeur neutre — **jamais** par l'adaptateur MapLibre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `legend-generator.ts`, `legend-control.ts`                                                                                                            |
| LG-09  | Nouvelle tentative si le sprite manque                         | Icônes détectées, sprite pas encore prêt                                                                                    | Un seul essai en vol à la fois, et il ne re-rend que si le sprite est **effectivement** arrivé ; un rendu plus récent l'annule, le retrait du contrôle aussi (3.23.0 : il rejouait l'ancien contenu par-dessus le nouveau, et rendait dans un contrôle retiré)                                                                                                                                                                                                                                                                                                                                                                         | `legend.ts` → `_updateLegendContent`                                                                                                                  |
| LG-10  | Correspondance de catégorie insensible à la casse              | Table de taxonomie                                                                                                          | Le rapprochement passe par le résolveur de `taxonomy` — la légende portait sa propre correspondance, qui pouvait diverger                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `legend-generator.ts`, `packages/core/src/capabilities/taxonomy/resolver.ts`                                                                          |
| LG-11  | Deux balayages inter-catégories **non interchangeables**       | Sous-catégorie sans parent connu                                                                                            | L'un s'arrête à la première clé qui correspond (il **nomme** un parent), l'autre continue jusqu'à en trouver une qui porte une icône (il **rend** une icône)                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `legend-generator.ts`                                                                                                                                 |
| LG-11b | Résolution d'icône par **deux canaux complémentaires**         | `styleRules[].when.field` désignant une catégorie                                                                           | **12 graphies** résolvent, et c'est leur UNION qui les couvre : canal 1 (`_FIELD_CATEGORY_MAP`) prend les formes `properties.*` et nues, canal 2 (`_ATTRIBUTE_FIELD_KIND`) la famille `attributes.*` ; le canal 2 ne s'exécute que si le canal 1 a échoué. ⚠️ Aucun canal n'est « le bon » — les éprouver séparément avait laissé `attributes.category` et `attributes.subCategory` déclarées par **aucun des deux**                                                                                                                                                                                                                   | `legend-generator.ts` → `_applyPointIcon`                                                                                                             |
| LG-12  | Voile d'attente avec échéance propre                           | `showLoadingOverlay()`                                                                                                      | Le voile se retire de lui-même passé son délai, **quoi que fasse l'appelant**. Le conteneur est résolu **au moment du retrait**, pas capturé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `legend-overlay.ts`                                                                                                                                   |
| LG-13  | Signal de montage du contrôle                                  | Premier montage réussi                                                                                                      | `geoleaf:legend:ready` — **une seule fois par cycle de vie** : un drapeau remis à zéro par `_reset()` seul, car `removeLegend()` retire le contrôle et la reconstruction suivante en monte un autre (3.23.0 : elle l'annonçait de nouveau)                                                                                                                                                                                                                                                                                                                                                                                             | `legend.ts` → `_ensureLegendControl`                                                                                                                  |
| LG-14  | Titre localisé, résolu à l'appel                               | `ui.language`                                                                                                               | Le titre suit la langue active. Résolu **par appel**, jamais figé à l'import — voir §Configuration                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `config.ts` → `getLegendConfig`                                                                                                                       |
| LG-15  | Démarrage autonome, hors configuration du core                 | Aucun `Config` sur le namespace                                                                                             | Les défauts sont dupliqués sur ce chemin, **sauf le titre**, qui interroge le dictionnaire comme l'autre chemin                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `legend.ts` → `init`                                                                                                                                  |
| LG-16  | Démontage complet                                              | `Core.destroy()` de la dernière carte (seam de cycle de vie, inscrit par `LegendLifecycle.init`) · `LegendModule.destroy()` | 🛑 **Le seam est le chemin de l'intégrateur** : `LegendModule.destroy()` n'est atteint que par `ModuleRegistry.destroy()`, que `Core.destroy()` n'appelle pas — seul le démontage de `GeoLeaf.mount()` y passe (3.13.0) — sans l'inscription, un `Core.destroy()` tombé dans la reconstruction différée montait le contrôle sur la carte détruite (« map is not ready », non capturée ; mesuré le 24/09/2026). **Quatre** objets sont annulés — les trois échéances en attente **et le contrôleur des requêtes de style en vol** —, puis le contrôle est retiré, le registre vidé, les références carte / profil / taxonomie relâchées | `legend.ts` → `_reset`, `legend-overlay.ts`                                                                                                           |
| LG-17  | Pastille de barre d'outils mobile                              | Barre mobile                                                                                                                | Icône de bascule, visible par défaut, gouvernée par la **même** clé que la capacité                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `module.ts` → `ui.mobileIcon`                                                                                                                         |
| LG-18  | Membrane pour les appelants du kernel                          | Sélecteur de style, synchro d'interface du thème                                                                            | Ils appellent au travers d'un contrat gardé, sans dépendre du cycle de vie de la légende ni toucher au namespace global. La garde teste l'**init réelle**, pas la présence d'une méthode                                                                                                                                                                                                                                                                                                                                                                                                                                               | `legend-seam.ts` → `LegendContract.isAvailable`, `legend.ts` → `isLegendInitialized`                                                                  |
| LG-19  | Silence quand la capacité est éteinte                          | `loadLayerLegend` sur une légende non initialisée                                                                           | Aucun avertissement — le module **est** délibérément non initialisé. L'avertissement ne sort que si la capacité est censée être active. Le sélecteur de style et la synchro d'interface du thème sont arrêtés en amont par LG-18 ; l'affichage d'une couche par le gestionnaire de couches n'y passe pas — il ne teste que la présence de `GeoLeaf.Legend.loadLayerLegend` — et peut donc encore le produire, comme un appel direct d'intégrateur                                                                                                                                                                                      | `legend.ts` → `loadLayerLegend`, `kernel/geojson/layers/integration.ts` → `_loadLayerLegend`                                                          |
| LG-20  | Un seul titre, et dépliée, dans la feuille mobile              | Feuille Légende (barre mobile, sous 1 440 px)                                                                               | La feuille porte le titre : l'en-tête de la légende (titre et bouton de repli) y est masqué, et le corps est forcé ouvert même avec `collapsedByDefault` — le traitement que le panneau de droite applique déjà au-delà de 1 440 px (3.20.6 ; jusqu'en 3.20.5, « Légende » puis « LÉGENDE », et une légende repliée qu'un second toucher dépliait)                                                                                                                                                                                                                                                                                     | `css/legend.css`                                                                                                                                      |
| LG-21  | Symboles muets, chargement annoncé (3.23.0)                    | Légende rendue, puis rechargée                                                                                              | Chaque symbole (`gl-legend__symbol`) est `aria-hidden` : le libellé seul nomme l'entrée ; le corps d'une section d'accordéon porte un `id` que son en-tête vise par `aria-controls`, et il est `inert` tant que la section est repliée — seulement rogné par la grille, il restait lu ; le voile de chargement est `aria-hidden` et le chargement est dit une fois par la région polie de la page (`aria.legend.loading`), au lieu d'un `aria-live` posé sur le conteneur                                                                                                                                                              | `legend-renderer.ts`, `legend-overlay.ts`, `kernel/ui/widgets.ts`                                                                                     |
| LG-22  | Style par classes : règles résolues, méthode en titre (3.25.0) | Style qui déclare `classes` au lieu de `styleRules`                                                                         | Le fichier ne porte pas de règles : la légende lit celles que la capacité `join` a résolues au chargement de la couche, dans le registre de l'emplacement `kernel/shared/style-classes-slot.ts` (clé : couche et bloc `classes`). Une entrée par classe, « a – b » aux bornes formatées dans la langue active, l'entrée « Sans donnée » en dernier, et la section titrée par la méthode (« Quantiles, 5 classes », clés `legend.classes.*`, six langues). Sans résolution (capacité absente ou bloc invalide), le style est passé tel quel au générateur                                                                               | `legend.ts` → `_withResolvedClasses` ; `legend-generator.ts` (titre de section) ; `types.ts` → `StyleData.legendSectionTitle`                         |
| LG-23  | Symboles proportionnels : cercles emboîtés (3.27.0)            | Style qui déclare `proportional`, sur une couche de points ou de contours                                                   | Une section de plus, après celles du remplissage et des classes, titrée par le champ (« Cercles proportionnels : population », clé `legend.proportional.title`, six langues). Trois cercles emboîtés, alignés en bas, aux valeurs rondes (1, 2 ou 5 × 10ⁿ) tirées du maximum résolu, de rayon ∝ √valeur comme sur la carte ; valeurs formatées dans la langue active, le dessin `aria-hidden` et les valeurs dites en texte au lecteur d'écran. Le maximum se lit dans `kernel/shared/proportional-slot.ts` (clé : couche et bloc) ; sans résolution, pas de section. Aucune section pour une couche de lignes                         | `legend.ts` → `_withResolvedProportional` ; `legend-proportional.ts` ; `legend-generator.ts` ; `kernel/ui/legend-symbols.ts` (symbole `proportional`) |
| LG-24  | Couche raster : son image (3.27.0)                             | Couche qui déclare `data.raster` avec `legendUrl`                                                                           | Une entrée image (symbole `image`) sous le nom de la couche, sans section de style. `legendUrl` explicite, ou `"auto"` sur une source WMS, qui demande `GetLegendGraphic` (version 1.3.0 par défaut, première couche WMS, paramètres de l'URL gardés). L'URL passe la validation de sécurité avant le DOM ; l'image est posée en propriété, `alt` vide. Une image en échec retire son seul item. Sans `legendUrl`, aucune entrée. ⚠️ La projection des configurations lue au boot doit porter `data.raster` : sans elle, la légende avertissait « Style configuration missing »                                                        | `legend-raster.ts` → `rasterLegendData` ; `legend.ts` → `loadLayerLegend` ; `kernel/ui/legend-symbols.ts` (symbole `image`)                           |
| LG-25  | Polygones arrondis : symbole arrondi (3.28.0)                  | Style de polygones qui déclare `cornerRadius` > 0                                                                           | Le symbole porte `rounded` et sa vignette est dessinée aux coins arrondis, d'un rayon visuel fixe de 4 px — le rayon du style, en mètres, n'a pas de sens à l'échelle d'une vignette ; les deux rendus (vignette pleine et SVG des hachures) l'appliquent. La carte ne prend qu'un rayon par couche, celui du style par défaut : une entrée de règle reçoit ce rayon-là, et le rayon propre d'une règle n'est dessiné nulle part                                                                                                                                                                                                       | `legend-generator.ts` → `generateLegendItem`, `_applyPolygonDecorations` ; `kernel/ui/legend-symbols.ts` (symbole `polygon`)                          |

Les tests qui couvrent ces lignes vivent dans **deux** répertoires — `__tests__/capabilities/legend/`
et `__tests__/legend/`, hérité. C'est la seule capacité du dépôt dans ce cas ; le décompte se
mesure, il ne se recopie pas.

---

## Configuration

Bloc `modules.legend` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.js`.

| Paramètre            | Type      | Défaut         | Où c'est lu                                                                                              |
| -------------------- | --------- | -------------- | -------------------------------------------------------------------------------------------------------- |
| `enabled`            | `boolean` | `true`         | `config.ts` → `getLegendConfig()`, appliqué par le **gate tardif** de `lifecycle.ts`. Opt-out            |
| `title`              | `string`  | `"Légende"`    | `config.ts` → `getLegendConfig()`, puis `legend.ts` → `init`. **Résolu par appel** — voir ci-dessous     |
| `position`           | `string`  | `"bottomleft"` | `legend.ts` → `init` → options du contrôle. Valeurs : `bottomleft`, `bottomright`, `topleft`, `topright` |
| `collapsedByDefault` | `boolean` | `false`        | `legend.ts` → `init` → option `collapsed` du contrôle                                                    |

### Le titre est le seul défaut que le lecteur ne porte pas en dur

`DEFAULTS` ne contient **pas** `title` : il est ajouté à chaque appel de `getLegendConfig()` en
interrogeant le dictionnaire sur `ui.legend.title`. Le motif est un piège d'ordre de démarrage : un
`getLabel()` au niveau du module s'exécuterait **à l'import**, avant que l'initialisation i18n n'ait
lu `ui.language`, et **figerait la langue de repli pour tout le processus**. Le défaut annoncé par le
schéma (`"Légende"`) est donc la **référence française**, pas une constante — c'est la valeur servie
tant qu'aucun profil ni aucune autre langue n'intervient, et un profil qui pose la clé gagne toujours.

⚠️ **Ce champ a servi la chaîne anglaise `"Legend"` aux six langues** jusqu'à ce que B.24/B.38 le
mette au jour : le schéma n'annonçait alors **aucun** défaut, donc rien ne rougissait. Les deux
chemins d'initialisation — avec et sans `Config` sur le namespace — passent désormais par le
dictionnaire.

### `collapsible` n'est pas configurable, et c'est délibéré

Le contrôle reçoit `collapsible: true` en constante. Le CDC source l'avait déjà noté ; la fiche le
répète parce que la clé **existe dans les options du contrôle** et qu'un lecteur du code pourrait la
croire exposée. Elle ne l'est pas : elle n'est ni dans le `configSchema`, ni dans `DEFAULTS`.

### Deux étages de gate, une seule clé

| Étage               | Ce qu'il commande                                                              | Sur quelle configuration                                   |
| ------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Gate de la capacité | Le passage de `LegendModule.init()` (`gatedModule`, `presets/apply-preset.ts`) | La configuration **fusionnée**, lue à l'`init()` du module |
| **Gate tardif**     | Le montage réel du contrôle, sur `geoleaf:app:ready`                           | La configuration **fusionnée**                             |

⚠️ **`enableWhenAbsent: true` est ici un VRAI opt-out**, comme pour
[`permalink`](permalink.md) et contrairement à [`theme-toggle`](theme-toggle.md) et
[`theme-selector`](theme-selector.md) : les deux étages lisent la même clé avec le même défaut. Le
motif : un profil qui ne dit rien garde sa légende. Le gate de la capacité lisait autrefois la
configuration d'avant la fusion du profil, d'où le gate tardif ; il la lit désormais fusionnée, et
le gate tardif ne fait plus que répéter la même décision.

✅ **Deux `description` de ce `configSchema` citaient une ligne de `config.ts`, et les deux visaient
à côté** — elles sont **publiées** par `getCapabilitySchema("legend")`. Corrigées le 29/07/2026
— avec les 22 autres du même gisement, en citant le **symbole** plutôt que la ligne.

✅ **Et la classe est fermée** : `__tests__/guards/no-line-citations-in-published.guard.test.js`
interdit désormais toute citation `fichier:ligne` dans un `configSchema` ou une façade ESM — les
deux surfaces que l'intégrateur reçoit, et où il ne peut pas constater la dérive.

---

## Contrat exposé

### API publique — `GeoLeaf.Legend`

⚠️ **Ce n'est pas une façade en lecture seule** : `public-api.ts` ré-exporte le **singleton runtime
complet**, celui qui porte l'état du module, l'anti-rebond et les appels réseau. Le fichier est mince
par construction depuis B.28 — il a **été** ce runtime, sous un nom qui promettait le contraire, ce
qui obligeait `lifecycle.ts` à importer sa propre API publique. Il importe désormais
l'implémentation, comme toutes les autres capacités.

| Membre                                           | Rend / fait                                                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `init(map, options?)`                            | Lit le bloc du profil, résout le profil actif et la taxonomie, bâtit le registre                            |
| `loadLayerLegend(layerId, styleId, layerConfig)` | Récupère le style de la couche et en génère la légende                                                      |
| `setLayerVisibility(layerId, visible)`           | Met à jour l'état local et programme une reconstruction                                                     |
| `getAllLayers()`                                 | Le registre, **en accès direct** — la carte interne, pas une copie                                          |
| `hideLegend()` · `removeLegend()`                | Masque le contrôle, panneau de droite compris (3.23.0) · retire le contrôle et vide les légendes générées   |
| `isLegendVisible()`                              | Contrôle monté **et** registre non vide                                                                     |
| `showLoadingOverlay()` · `hideLoadingOverlay()`  | Le voile d'attente                                                                                          |
| `toggleAccordion(layerId)`                       | **Ne fait rien** — voir §Périmètre                                                                          |
| `_loadTaxonomy()` · `_reset()`                   | Interne — un profil sans bloc `modules.taxonomy` est toléré · démontage complet, appelé par le cycle de vie |

### Trois montages, pas un

`install.ts` → `registerGlobals(gl)` pose `Legend` (la façade), plus **deux** constructeurs de rendu :
`_LegendControl` et `_LegendGenerator`. Ils sont lus **par le namespace** depuis le runtime de la
capacité, ce qui est le contraire d'une importation — c'est ce qui permet au contrôle et au
générateur de rester substituables. `_LegendRenderer` a été monté jusqu'à ce qu'on mesure qu'il
n'était **jamais lu** par le global (le contrôle importe le rendu statiquement) : il a été retiré.

### Le seam, et ses deux appelants

`legend-seam.ts` expose `LegendContract` — `isAvailable()`, `loadLayerLegend()`,
`setLayerVisibility()`. Il existe pour que le kernel n'ait à connaître **ni** le cycle de vie de la
légende, **ni** le namespace global. Ses deux appelants sont `kernel/layer-manager/style-selector`
et `kernel/themes/theme-applier/ui-sync`.

🛑 **Ils ne l'importent plus (core 3.13.0).** Deux imports statiques kernel → capacité épinglaient
la légende dans la fermeture eager de tout bundle, quel que soit son manifeste. La dépendance est
inversée : le kernel possède un emplacement (`kernel/shared/legend-slot.ts`), `install.ts` y dépose
`LegendContract` à `registerGlobals` — passe 1, avant tout module —, et les deux appelants lisent
`availableLegend()`, qui ne rend le contrat qu'une fois la légende initialisée. Un bundle sans
légende laisse l'emplacement vide. La règle ESLint `KERNEL_CAPABILITY_BOUNDARY` refuse une arête
neuve (`CDC_kernel.md`, §Dépendances et frontières).

⚠️ Le seam importe la légende **par la façade ESM** (`api/geoleaf.legend.js`), pas par
`public-api.ts`. `install.ts` fait de même. Ce n'est pas une irrégularité, c'est **le patron général** des installeurs de capacité : la quasi-totalité
d'entre eux importent leur propre façade `api/geoleaf.*.js`, les rares exceptions étant les capacités
qui n'en publient pas. La proportion se mesure, elle ne se recopie pas :

```bash
grep -l 'api/geoleaf\.' packages/core/src/capabilities/*/install.ts | wc -l
ls -d packages/core/src/capabilities/*/install.ts | wc -l
```

🛑 **`isAvailable()` teste l'INIT RÉELLE, et une garde qui testait la présence d'une méthode a
coûté un avertissement par couche de thème à chaque boot, de S10/F1 au 26/08/2026.** Le fait qui
gouverne : `Legend.init` est montée sur `geoleaf:app:ready`, or cet événement est **causé** par la
fin de l'application du thème — et c'est cette même application qui appelle le seam, une fois par
couche. L'init est donc **structurellement garantie d'arriver après** les appels du kernel ; aucun
réordonnancement ne pouvait les faire coïncider. Une garde présentielle était vraie dès
`registerGlobals`, donc vraie exactement quand il fallait qu'elle soit fausse.

⚠️ **Ce que la garde ne fait PAS perdre** : les appels arrêtés ne sont pas des légendes manquantes.
`LegendLifecycle` charge, juste après `init`, la légende de **toutes** les couches configurées — un
sur-ensemble de celles du thème actif. Le seam n'est utile qu'**après** le montage : changement de
style, changement de thème. C'est précisément ce que dit LG-18, et ce que la garde rend vrai.

📌 Le prédicat vit dans `legend.ts` (`isLegendInitialized`), pas sur `GeoLeaf.Legend` : c'est un
besoin **interne** au seam, et la surface publique d'un paquet publié ne s'élargit pas pour ça.
Le seam l'importe depuis l'implémentation, comme `lifecycle.ts` depuis B.28 — les **méthodes**, elles,
continuent de passer par la façade, d'où les deux imports.

### Événements

| Signal                 | Sens       | Rôle                                                                                                                               |
| ---------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf:app:ready`    | **écouté** | Déclenche le montage, par `whenAppReady()` : `{ once: true }` avant le dévoilement, montage immédiat après. Détaché par `_reset()` |
| `geoleaf:legend:ready` | **émis**   | Le contrôle est monté. Charge utile `{ position, layerCount }`. **Une fois par cycle**                                             |

`geoleaf:legend:ready` est **typé** dans `contracts/event-bus.contract.ts` — ce qui n'est pas le cas
de tous les signaux du dépôt, et vaut d'être noté ici plutôt que supposé.

### Stockage écrit

Aucun. Ni `localStorage`, ni `sessionStorage`, ni IndexedDB. Le seul état survivant à un rendu est le
registre en mémoire, que `_reset()` vide.

---

## Décisions de conception

| Décision                                                    | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Alternative écartée                                                                                       |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Capacité in-core, pas plugin**                            | Extraire la légende ne gagnait rien au bundle, et le kernel devait de toute façon l'appeler. La frontière est le gate de configuration, pas la frontière de paquet                                                                                                                                                                                                                                                                                                                                  | Un plugin publié                                                                                          |
| **Montage sur `app:ready`, dans un cycle de vie unique**    | L'initialisation réelle était amorcée depuis **deux** endroits extérieurs à la légende. Les réunir a rendu la capacité autonome — et c'est un changement boot-sensible, assumé comme tel                                                                                                                                                                                                                                                                                                            | Garder les deux amorces                                                                                   |
| **`dependencies = ["geojson"]`, et surtout pas `"ui"`**     | Le module est dépilé **avant** le moteur de thème, qui est ce qui émet `app:ready` sur le chemin thémé. Ajouter `ui` le ferait dépiler après. ⚠️ Ce rang **ne porte plus seul** le montage : sur un profil **sans thème par défaut**, l'événement partait de l'`init()` de `ui` — dépilé AVANT ce module — et la légende restait vide, sans un mot (signalé sur 3.10.3). Le dévoilement attend désormais la fin du registre, et `whenAppReady()` monte à l'`init()` si l'application est déjà prête | `["geojson", "ui"]`                                                                                       |
| **Gate opt-out, et un second gate tardif**                  | Le gate de boot lit une configuration d'avant la fusion du profil. Un opt-in y serait indiscernable d'une absence — la légende disparaîtrait sans trace                                                                                                                                                                                                                                                                                                                                             | Un gate unique, opt-in                                                                                    |
| **Le titre est résolu à chaque appel**                      | Le résoudre à l'import figerait la langue de repli avant que l'i18n n'ait lu `ui.language`. Le danger est réel, pas théorique : l'ordre de démarrage le produit                                                                                                                                                                                                                                                                                                                                     | Le hisser dans `DEFAULTS`                                                                                 |
| **Le runtime a quitté `public-api.ts`**                     | Un fichier nommé « API publique » portant l'état, trois échéances, `fetch()` et des écritures DOM forçait le cycle de vie à importer sa propre façade — la seule capacité dans ce cas                                                                                                                                                                                                                                                                                                               | Laisser le runtime sous le nom de la façade                                                               |
| **Le rendu de symbole reste dans le kernel**                | `_UIComponents` est de l'infrastructure d'interface partagée, lue par seam. La migrer dans la capacité aurait déplacé du code partagé pour un seul appelant                                                                                                                                                                                                                                                                                                                                         | Absorber le rendu dans la capacité                                                                        |
| **La visibilité-zoom reste au kernel**                      | Le `VisibilityManager` est l'autorité unique et la légende s'y abonne déjà. Recalculer ici aurait créé une seconde vérité                                                                                                                                                                                                                                                                                                                                                                           | Recalculer l'échelle dans la légende                                                                      |
| **Le conteneur du voile est un RÉSOLVEUR, pas un élément**  | L'échéance se déclenche longtemps après ; d'ici là le contrôle peut avoir été remplacé ou détruit. Capturer l'élément retirait `aria-busy` d'un nœud détaché en laissant le panneau courant occupé                                                                                                                                                                                                                                                                                                  | Capturer le conteneur à l'ouverture                                                                       |
| **Une seule nouvelle tentative de sprite en vol**           | Une rafale de mises à jour de contenu aurait empilé une tentative par mise à jour — et la référence unique est ce que `_reset()` sait annuler                                                                                                                                                                                                                                                                                                                                                       | Une tentative par mise à jour                                                                             |
| **Les deux balayages inter-catégories restent distincts**   | Ils ont la même forme et une règle d'arrêt différente : nommer un parent, ou rendre une icône. Sur une table où deux catégories partagent une clé de sous-catégorie, ils répondent différemment                                                                                                                                                                                                                                                                                                     | Les fusionner en un seul                                                                                  |
| **Les deux canaux d'icône se mesurent par leur UNION**      | Chacun ne couvre qu'une part des graphies de `when.field`, et c'est voulu. Les éprouver un par un est ce qui a laissé une famille entière tomber entre les deux sans faire rougir un seul test                                                                                                                                                                                                                                                                                                      | N'ajouter qu'un test par canal : la garde `(c)` énumère les **12** graphies, une graphie neuve s'y ajoute |
| **`LEGEND_TAXONOMY_REF` est une constante partagée**        | Elle est **codée en dur** — voir l'avertissement ci-dessous. La centraliser garantit au moins que les deux sites de lecture ne divergent pas, et que lever la limite est une seule modification                                                                                                                                                                                                                                                                                                     | Une copie par site de lecture                                                                             |
| **Le résolveur de taxonomie ne sert QUE de correspondance** | La légende applique l'identifiant **brut** du sprite ; le résolveur d'icône de POI rend l'identifiant **teinté** de l'atlas, que `<use href="#…">` ne sait pas résoudre                                                                                                                                                                                                                                                                                                                             | Réutiliser le résolveur d'icône de POI                                                                    |
| **Pas de `loader`**                                         | La légende est dans le bundle chargé au démarrage ; un chargement paresseux arriverait après le besoin. Le gate suffit à ne pas la monter                                                                                                                                                                                                                                                                                                                                                           | Un `import()` paresseux                                                                                   |

⚠️ **La taxonomie lue est codée en dur, et c'est une limitation connue.** La bonne source est
`modules.taxonomy.layers.<layerId>.use`, et la capacité `taxonomy` expose déjà le seam qui la résout.
La légende ne peut pas s'en servir pour deux raisons écrites dans le code : le point d'entrée
documenté du générateur ne transporte **aucun identifiant de couche**, et le seam n'a pas de
contrepartie par couche pour les correspondances de champ. **L'impact mesuré aujourd'hui est nul** —
tous les liens des profils livrés nomment la même taxonomie —, et le défaut est **latent** : il mord
le premier profil qui nomme la sienne autrement. C'est **B.36d**, et la mesure vit dans le TSDoc de
la constante.

---

## Dépendances et frontières

### Le module, et pourquoi son rang est porteur

`LegendModule` déclare `id = "legend"`, `dependencies = ["geojson"]`, et porte un créneau
`ui.mobileIcon` dont la `profileKey` est **la clé de la capacité elle-même** — le bouton et la
capacité s'éteignent donc ensemble, ce qui n'est pas le cas partout (voir
[`theme-palette`](theme-palette.md), où le gate ne commande que le bouton).

🛑 **Cette phrase disait « Sa position dans `presets/manifest.full.ts` est porteuse : la barre
d'outils mobile rend ses pastilles dans l'ordre d'enregistrement » — et ce n'est plus vrai depuis
le 07/08/2026** (socle-init 7.5). `ui.mobileIcon` porte désormais un `order` explicite — `legend`
déclare **10**, `share` **20** — et `_appendRegistryIcons` trie dessus, avec un tri **stable** qui
laisse les modules sans `order` à leur rang d'enregistrement, derrière les ordonnés. La position au
manifeste reste porteuse pour ses **autres** raisons (départage du tri topologique, séquence des
`sharedLifecycle`), mais **plus pour la barre d'outils** : c'était le quatrième sens qui voyageait
en silence sur une même liste, et il en est sorti. Reste vrai : **seules `legend` et `share`
déclarent une icône mobile côté core** (mesuré). Le numéro d'ordre ne se recopie pas ici ; la garde
est `__tests__/ui/mobile-toolbar-pill-order.test.ts`.

⚠️ **La question de rang des dépendances se pose bien ici** :
`dependencies = ["geojson"]` n'exprime pas un besoin de données, il exprime un besoin **d'ordre** —
être dépilé avant le moteur de thème. Le motif est écrit dans l'en-tête du module, ce qui le
distingue d'une astuce silencieuse, mais c'est la même astuce.

🛑 **Et l'astuce ne tenait que sur le chemin thémé.** Le rang place ce module avant `theme-engine`,
mais APRÈS `ui` — or, sur un profil sans `defaultTheme`, c'est l'`init()` de `ui` qui dévoilait
l'application et émettait `app:ready`, avant que l'écouteur de la légende existe. Deux corrections,
indépendantes : le dévoilement « sans thème » est **armé** par `setupReveal()` et **libéré** par le
boot une fois `registry.init()` revenu (`app/init-reveal.ts`, `app/boot-core.ts`) ; et le cycle de
vie s'abonne par `whenAppReady()` (`kernel/shared/app-ready.ts`), qui monte aussitôt si
l'événement est déjà passé. Garde : `__tests__/app/boot-themeless-reveal.test.ts`, qui boote par le
vrai registre les trois cas (sans `themes`, `themes` sans défaut, défaut déclaré).

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                                                                       | Statut vis-à-vis de R.8                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kernel/shared/index.js` (`getAllLayerConfigs`, `registerLifecycleTeardown`, `whenAppReady`) | **Baril de médiation** — la légende est l'unique lecteur traversant de `getAllLayerConfigs`                                                                                                                                                                                                                                                                   |
| `kernel/security/index.js` (`DOMSecurity`)                                                   | **Baril**                                                                                                                                                                                                                                                                                                                                                     |
| `kernel/ui/index.js` (bascule repliable, composants)                                         | **Baril**                                                                                                                                                                                                                                                                                                                                                     |
| `kernel/events/index.js`                                                                     | **Baril**                                                                                                                                                                                                                                                                                                                                                     |
| `kernel/config/index.js` (`geometryFamily`)                                                  | **Baril** — depuis le 06/10/2026 le symbole d'une couche se lit sur la table de familles du kernel : la légende ne connaissait que `line`, `polyline` et `polygon`, et dessinait en point `multipolygon`, `multiline` et `fill-extrusion`, que le schéma admet. Un genre qui ne nomme pas UNE famille — `mixed`, un jeton inconnu — garde le symbole de point |
| `kernel/config/index.js` (`layerGeometry`)                                                   | **Baril** — arête née le 07/08/2026, quand la résolution de l'alias `geometry` / `geometryType` a quitté la légende pour un résolveur unique (le baril a été élargi après avoir VU l'import profond rougir)                                                                                                                                                   |
| `kernel/config/config-primitives.js` (`Config`)                                              | **Import profond, explicitement toléré** — le message de la règle nomme `config-primitives.js` parmi les formes qui restent directement importables, avec les hubs de types et les seams                                                                                                                                                                      |

Deux lectures échappent au typage et passent par le namespace global :
`_GeoJSONLayerManager._loadLayerLegend` et `_LayerVisibilityManager.getVisibilityState`. Ce sont des
seams runtime assumés — la légende n'a pas de dépendance de module vers le gestionnaire de couches.

### Frontière avec `taxonomy`

**Deux voies, et elles ne sont pas du même ordre.** Les **types** viennent d'un import statique de
`capabilities/taxonomy/types.js` (ré-exportés par ceux de la légende) ; les **valeurs** viennent du
namespace `GeoLeaf.Taxonomy`, jamais d'un import. La correspondance de clé, elle, est **importée**
depuis le résolveur de `taxonomy` — c'est la seule arête de valeur, et elle existe précisément pour
qu'il n'y ait pas deux correspondances pour une taxonomie.

⚠️ **Les trois capacités qui lisent la taxonomie le font de trois façons différentes** : `legend`
code la référence en dur, [`filter`](filter.md) passe une référence configurable par champ, et
[`feature-info`](feature-info.md) canardise le seam avec une interface déclarée localement. Ce n'est
consigné nulle part ailleurs, et c'est visible seulement en lisant les trois.

### Frontière avec le moteur cartographique

**Aucune.** L'injection du sprite passe par le chargeur neutre `utils/loaders/`, jamais par
l'adaptateur MapLibre, et la frontière est gardée par ESLint. `DEFAULT_FEATURE_COLOR` vient des
constantes partagées.

### Frontière côté CSS

`install.ts` importe `./css/legend.css`. La feuille entre dans le graphe **depuis l'installeur** —
sauter l'installeur, c'est aussi ne pas embarquer la CSS : elle s'élague avec le code.

---

## Écarts au CDC source

Le CDC `CDC_capacite-legend.md` (v1.0.4, 11/07/2026) a été **consommé** en écrivant cette fiche, puis
**supprimé** du dossier de tri — ligne au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                                                                 | Ce que dit le code                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| §3 — `title` a pour défaut `"Legend"`                                                         | **Faux, et le document se contredit** : son propre exemple JSON, huit lignes plus haut, écrit `"Légende"`. Le schéma annonce `"Légende"` et la vraie source est le dictionnaire (B.24/B.38)      |
| §5 — `public-api.ts` → `buildPublicApi()` + `isEnabled`/`getConfig`                           | **Faux** : c'est un pur ré-export du singleton runtime. Il n'y a **ni** `buildPublicApi()`, **ni** `isEnabled`, **ni** `getConfig`. La façade n'est pas en lecture seule                         |
| §5, §6, §7 — toutes les citations `legend-api.ts:NNN`                                         | Le fichier **n'existe plus** : renommé `legend.ts` par B.28, et le mince `public-api.ts` a pris sa place. Aucune de ces plages ne désigne plus rien                                              |
| §5 — `LegendModule.dependencies` `["geojson","ui"]` « inchangé »                              | **Faux** : `["geojson"]` seul, et l'en-tête du module écrit **pourquoi** — avec `ui`, le module serait dépilé après le moteur de thème et manquerait `app:ready`                                 |
| §5 — CSS `css/geoleaf-legend.css`, « `@import` via `packages/core/src/css/geoleaf-main.css` » | Le fichier est `css/legend.css` et il est importé **par l'installeur**, ce qui le rend élaguable avec la capacité                                                                                |
| §6 — `_LegendRenderer` « inchangé (re-pointé) »                                               | **Supprimé** — mesuré en écriture seule, jamais lu par le global                                                                                                                                 |
| §6 — charge utile `{ layerCount }`, émis par `_rebuildDisplay`                                | Charge utile réelle `{ position, layerCount }`, et l'émetteur est `_ensureLegendControl` **seul**, qui sort tôt si le contrôle existe — donc **une fois par cycle**, pas à chaque reconstruction |
| §1 — « charge les légendes des couches actives dans le **thème** »                            | Le filtrage par thème était **mort** (`getActiveTheme()` n'a jamais existé) et la branche a été retirée. Ce sont **toutes** les couches configurées                                              |
| §2, §9 — « présente en Full **et** Lite », `boot-lite.ts`, `globals.ui-lite.ts`               | **Le build Lite n'existe plus.** Gisement documentaire connu                                                                                                                                     |
| §8 — l'écart `fieldMappings` reste « à trancher (A/B/C) »                                     | **Tranché et exécuté** : option A, `TaxonomyDef.fieldMappings?`, la façade expose `getFieldMappings(ref)`. Ce qui **reste** ouvert est ailleurs — la référence de taxonomie codée en dur (B.36d) |
| §2 — « la légende n'émet rien (`grep` = 0) »                                                  | ✅ **Vrai à sa date**, et l'événement promis existe — typé au contrat, ce que le CDC ne demandait pas                                                                                            |
| §11 — risque « fuite d'état sur recreate »                                                    | ✅ **Traité** pour les trois échéances, les références **et la requête réseau** (`AbortController` + garde micro-tâche, 17/08/2026) — voir ci-dessous                                            |

✅ **Le risque du §11 est traité sur les quatre objets, réseau compris — et il ne l'était pas quand
cette fiche a été écrite.** Le scénario qu'elle décrivait alors était réel : une réponse arrivant
après un démontage **repeuplait** le registre qui venait d'être vidé, et comme la ré-initialisation
**préserve** les entrées déjà présentes, l'instance suivante démarrait avec une légende produite par
la précédente — exactement ce que le TSDoc de la tentative de sprite nomme et se garde de
(« reconstruire l'instance SUIVANTE depuis la fermeture de la précédente »), laissé ouvert sur le
seul chemin qui sortait du processus. Il a été fermé le 17/08/2026.

**Ce que le code fait maintenant, et pourquoi chaque décision est portée** : `_reset()` annule les
trois `setTimeout` **et** avorte les requêtes de style en vol. Le contrôleur est **unique pour le
module** — un par appel annulerait la requête de la couche précédente au démarrage de la suivante,
or deux couches veulent chacune leur style ; ce qu'on annule est « tout ce qui est en vol quand le
module s'en va ». Il est créé **paresseusement**, et **remis à `null` après `abort()`** : un
`AbortController` avorté l'est à vie, le garder ferait échouer d'emblée toute requête d'une instance
ultérieure, c'est-à-dire précisément sur le chemin de recréation que les trois créneaux existent pour
protéger. Le `.catch()` ignore `AbortError`, sinon chaque démontage normal journaliserait un échec de
chargement.

🛑 **Deux fenêtres, deux gardes, et le signal seul n'aurait fermé que la première.** Le `signal`
ferme la fenêtre **réseau** (la réponse n'est pas arrivée) ; le `if (signal?.aborted) return;` en
tête de continuation ferme la fenêtre **micro-tâche** (la réponse EST arrivée, sa continuation est
déjà planifiée, `abort()` n'y peut plus rien, et elle écrirait dans un DOM disparu). Les deux ont été
**vues rouges par deux mutations indépendantes**, chacune n'atteignant que le test qui la concerne :
`packages/core/__tests__/capabilities/legend/legend-style-abort.guard.test.ts`, dont l'en-tête porte
aussi le récit de l'oracle qu'il a fallu changer pour que le fichier cesse d'être vert sans rien
éprouver.

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le motif du choix in-core, la raison de
la migration cassante depuis `ui.showLegend` et `legendConfig`, le fait que les trois clés d'affichage
étaient **mortes** avant d'être réveillées (écrasées par des options codées en dur, ce qui a changé le
rendu du contrôle), le motif du maintien de `_UIComponents` au kernel, et les alternatives écartées de
la table §Décisions.
