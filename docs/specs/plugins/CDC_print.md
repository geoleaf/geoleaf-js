---
type: spec-plugin
title: print — la carte à l'échelle, composée puis exportée
plugin_id: print
package: "@geoleaf-plugins/print"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 38e71cdc6
date: 12 décembre 2026
---

# print — la carte à l'échelle, composée puis exportée

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/print` ·
**Code :** `packages/plugins/print/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre** — print 1.4.3. `5354098d3` : l'écoute de l'action de barre d'outils passe par `onToolbarAction` de `@geoleaf/host-runtime` (1.3.0) au lieu d'un `document.addEventListener` écrit dans le greffon ; même filtre, même effet, abonnement au chargement. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 10/12/2026 couvre** — print 1.4.2. `f59ffa03d` ne touche du paquet que sa version : il embarque `@geoleaf/host-runtime`, dont le piège de focus ne répond plus que pour la fenêtre du dessus — Échap, sur une fenêtre ouverte au-dessus d'une autre, ne ferme qu'elle. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (non-régression).** `471ed0ea6` : l'aperçu se compose quand les dernières tuiles du fond échouent (PR-20, `_waitForIdle`) ; le garde-fou de 180 s inchangé, le reste de la fiche relu, inchangé.
>
> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (O4, contre-recette).** `b5154e886` : la consigne d'emprise descend à 106 px jusqu'à 1079 px (1024 auparavant), la barre secondaire des thèmes passant sous la primaire sur cette plage ; le reste, relu, inchangé.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (A15, contre-recette).** `fba3cbd80` : la consigne d'emprise ajoute `--gl-map-search-band` à son `top` (56 px, et 106 px de 769 à 1024 px), la barre des thèmes descendant sous la rangée de la recherche d'adresse.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre.** `ed1ea0100` : consigne d'emprise sous les deux rangées de thèmes de 769 à 1024 px (`top: 106px`) ; l'aperçu entre dans la fenêtre avec sa première image (`showPreview`, une `<img>` sans `src` est invalide) ; le cadenas d'échelle verrouillée est en `aria-hidden`, dit par `print.aria.scaleLocked` ; le sélecteur de format porte un `title`.

> ⚠️ **Ce que l'estampille du 05/12/2026 couvre** — print 1.4.1. `22f02aebd` : le champ de titre et le sélecteur de format lisent `--gl-color-border-field` (1,59:1 avant). Relu et inchangé : le reste. `f75b69047` : la capacité simulée d'un test porte `startPointSession` ; aucun source touché. `077155e76` : « OK » du recouvrement d'emprise vient du dictionnaire, égalité des clés gardée. `d1ff6843f` : le pied de l'aperçu passe à la ligne (§Accessibilité).

> ⚠️ **Ce que l'estampille du 04/12/2026 couvrait** — print 1.4.1. `0bc198e17` ne touche du paquet
> que sa notice tierce : DOMPurify passe en 3.5.1 par le verrou (deux avis hauts) — aucun source.
> Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/10/2026 couvrait** — print 1.3.6. `b2d1c6cdf` ne touche du paquet
> que sa version et sa notice tierce : DOMPurify passe en 3.4.17 par le verrou (trois avis de
> sécurité) — aucun source. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 01/10/2026 couvrait** — print 1.3.3, trois commits. `817879f01` ne
> touche du paquet que sa notice tierce : le chunk PDF embarque DOMPurify 3.4.16 au lieu de
> 3.4.13, par le verrou — aucun source. `9a54be0cf` : le
> pied de page crédite le fond actif, et un fond crédité réserve la bande à lui seul (PR-17,
> écrite avec son commit). `e7695d10f` : un test, aucun source. Relu et inchangé : le reste.
> Non éprouvé en navigateur — aucun parcours ne lit le texte dessiné sur le canevas.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **C'est le seul plugin du dépôt qui re-rend la carte hors écran.** Il ne photographie pas le
> canevas visible : il construit un rendu **à la dimension du papier et à l'échelle demandée**, ce
> qui est la seule façon d'obtenir une planche dont l'échelle imprimée est exacte. C'est aussi ce
> qui rend le plugin sensible à la mémoire du navigateur — voir `maxCanvasPxMobile`.

---

## Périmètre

### Ce que le plugin fait

Il fait **verrouiller une échelle**, **tracer une emprise**, **composer une planche** (titre,
description, légende, échelle, flèche du nord, annotations) et **l'exporter** en PDF ou en image.

### Ce qu'il ne fait pas

- **Il n'imprime pas.** Il produit un fichier ; l'impression est le geste de l'utilisateur.
- **Il n'a aucun cycle de vie.** Pas d'abonnement à `geoleaf:map:ready`, aucun état monté au
  démarrage : il ne réagit qu'à son action de barre d'outils.
- **Il ne dessine pas les annotations.** Il les **récupère** auprès de `measure`, s'il est chargé.
- **Il ne garantit pas le rendu des fonds tiers.** Un fond dont le serveur ne renvoie pas
  d'autorisation d'origine croisée **souille** le canevas et rend l'export impossible — d'où un
  repli serveur, et un message d'erreur dédié.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.js`.

| Champ        | Valeur                                  |
| ------------ | --------------------------------------- |
| `name`       | `print`                                 |
| `label`      | `Print (carte à l'échelle → PDF / JPG)` |
| `requires`   | `[]`                                    |
| `optional`   | `["offline-ui"]`                        |
| `namespace`  | `GeoLeaf.Print`                         |
| `paquet npm` | `@geoleaf-plugins/print`                |

✅ **`optional` portait DEUX entrées fausses, corrigées le 29/07/2026.** `"storage"` avait
été renommé **`offline-ui`** ; et `"legend"` **n'a jamais été un plugin** — c'est une capacité
in-core, qu'aucun `isLoaded()` ne verra jamais. `print` était le seul des cinq manifestes fautifs à
porter les deux défauts, et le second était une **erreur de catégorie**, pas un renommage manqué :
`legend` a donc été **retiré**, pas re-pointé.

⚠️ **La dépendance réelle à la légende n'était de toute façon pas dans ce champ**, et c'est ce qui
rend le retrait sûr : `includeLegend` lit `GeoLeaf.Legend` **par le namespace, au moment de
composer**. Ce que `optional` prétendait exprimer, le code l'exprimait déjà ailleurs et
correctement.

✅ **La classe est fermée** : le garde de cette fiche vérifie désormais que tout identifiant cité
dans `requires` / `optional` désigne un plugin **réellement enregistré**, liste dérivée des
`entry.ts` et non écrite.

---

## Les étapes de `src/entry.ts`

Cinq étapes, dont deux fusionnées sous un même commentaire — un écart au squelette qui est ici
**porteur de sens**.

| Étape  | Ce qu'elle fait                                                                                                                                                                   |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Enregistre les six dictionnaires sous l'espace `print`, **en premier**                                                                                                            |
| 2      | Monte `GeoLeaf.Print`, **seulement si le core est présent**                                                                                                                       |
| 3      | S'enregistre au registre de plugins                                                                                                                                               |
| 4 et 5 | Inscrit son module au registre du core — le **démontage** sur les deux chemins, les deux créneaux **sur le chemin EAGER seulement** — **et** câble l'action, sur les DEUX chemins |

⚠️ **Les étapes 4 et 5 sont dans un `if (getPrintConfig().enabled !== false)`.** Conséquence
observable, et elle diffère de celle de `table` : éteindre `print` par la configuration ne cache pas
seulement le bouton — **le créneau n'est jamais déclaré et l'écouteur jamais posé**. Le plugin est
alors chargé, monté sur le namespace, et **muet**. L'API programmatique, elle, reste appelable :
`GeoLeaf.Print.openPrintFlow()` fonctionne sur un plugin « éteint ». C'est délibéré — le gate
commande la **surface d'interface**, pas la capacité.

### Le démontage — un flux ouvert se ferme avec l'application (1.3.4)

Un flux d'impression est un calque posé dans le conteneur de carte, avec des écouteurs sur
`document`, puis une fenêtre dans `<body>`. `GeoLeaf.mount()` démonte l'application en détruisant
le registre de modules du core, et rien de cela n'atteignait un flux laissé ouvert : mesuré dans un
navigateur, le sélecteur d'emprise restait **affiché** au-dessus de l'emplacement de la carte,
captait encore les clics, et était toujours là après le montage suivant.

Le module inscrit au registre porte `closePrintFlows()`, sur les deux chemins de chargement : tout
flux encore ouvert est fermé — fenêtre d'aperçu comprise, par `closeOpenModal()` — et sa promesse
rend `null`, comme à une annulation. Le plugin ne tient rien d'autre d'une application : la carte
est relue à chaque ouverture, et le flux s'ouvre normalement sur la carte suivante.

⚠️ **Un flux terminé retire désormais son calque.** `deactivate()` ne faisait que le masquer :
chaque flux en laissait un dans le conteneur de carte, pour la vie de la page. Le sélecteur gagne
`destroy()`, appelé quand le flux se résout — annulation, export, ou démontage ; « Redéfinir
l'emprise » le garde, puisqu'il le réactive. Gardé par `src/__tests__/flow.test.ts` et
`e2e/75-remount-plugins.spec.js`.

`measure` applique exactement le même patron ; `table`, non.

---

## Fonctionnalités

| ID     | Fonctionnalité                                                                          | Entrée                                                                                                                                                                                              | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Code                                                   |
| ------ | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| PR-01  | Verrouillage de l'échelle                                                               | Échelle courante de la carte                                                                                                                                                                        | L'échelle est figée pour toute la suite du parcours, et affichée dans la fenêtre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `modal-open.ts`, `scale-format.ts`                     |
| PR-02  | Tracé d'emprise au glissement                                                           | Geste sur la carte, **souris ou doigt**                                                                                                                                                             | Un rectangle géographique ; il peut être retracé sans quitter le parcours                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `emprise-selector.ts`                                  |
| PR-02b | **L'emprise tracée se RETOUCHE, au doigt aussi**                                        | Poignée de coin, ou glissement de l'intérieur ; un bouton ✕ quitte la sélection au doigt, dès l'ouverture — seul Échap le faisait (1.4.1)                                                           | Redimensionnement et déplacement. ⚠️ Le tactile ne couvrait que le TRACÉ jusqu'au 14/08/2026 : deux conditions de phase rendaient ses handlers **inertes** dès que le rectangle existait, si bien qu'on pouvait dessiner une emprise et plus jamais la retoucher — seul le bouton de validation répondait. Les poignées s'élargissent sur pointeur grossier, sans quoi le doigt touche l'intérieur et **déplace au lieu de redimensionner**, ce qui se perçoit comme cassé et non comme absent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `emprise-selector.ts`                                  |
| PR-03  | Formats de page déclarés **et extensibles**                                             | `defaultFormat`, `availableFormats`                                                                                                                                                                 | A4 et A3 livrés ; un intégrateur en ajoute par `registerPageFormat`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `page-format.ts`, `format-registry.ts`                 |
| PR-04  | Orientation portrait / paysage, **suivant l'emprise**                                   | Rectangle tracé à l'étape de l'emprise                                                                                                                                                              | L'orientation se déduit du rectangle tracé (`emprise-selector.ts`, plus large que haut → paysage) et les zones de la planche sont recalculées en conséquence. **La fenêtre n'offre pas de choix** : la fiche le promettait, et douze clés `print.orientation.*` n'avaient aucun lecteur — elles sont retirées (1.4.0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `page-format.ts`                                       |
| PR-05  | Re-rendu **hors écran** à la dimension du papier                                        | Emprise + format + résolution                                                                                                                                                                       | Un canevas au nombre de points du papier, pas à celui de l'écran — c'est ce qui rend l'échelle imprimée exacte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `offscreen-render.ts`                                  |
| PR-06  | Plafond de surface de canevas sur mobile                                                | Grand format à haute résolution                                                                                                                                                                     | Au-delà du plafond, la résolution est abaissée sous la limite plutôt que de faire échouer l'onglet. Depuis 1.4.0, le plafond borne la **planche composée entière**, pas seulement sa zone de carte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `offscreen-render.ts`, `modal-compose.ts`              |
| PR-07  | Composition de la planche en zones                                                      | Options cochées                                                                                                                                                                                     | Titre, description, carte, légende, échelle, flèche du nord, annotations, assemblés selon les marges                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `layout-composer.ts`                                   |
| PR-08  | Légende **en ligne**, reconstruite pour le papier                                       | `includeLegend`                                                                                                                                                                                     | La légende est lue depuis la capacité in-core et re-rendue à la taille de la planche, pas capturée à l'écran. La visibilité d'une couche se lit à sa SOURCE, `GeoLeaf.Layers.isVisible(id)` (1.4.0) : `Legend` part de `visible: false` pour toute couche, et la légende de la planche sortait vide sur une carte dont toutes les couches s'affichaient. Le drapeau de `Legend` reste le repli d'un hôte sans `isVisible`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `overlays/legend-inline.ts`                            |
| PR-09  | Échelle graphique et flèche du nord                                                     | `includeScale`, `includeNorthArrow`                                                                                                                                                                 | Deux surimpressions vectorielles, dessinées à la dimension du papier                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `overlays/scale-overlay.ts`, `overlays/north-arrow.ts` |
| PR-10  | Annotations de `measure`                                                                | `includeAnnotations`                                                                                                                                                                                | Récupérées par le namespace **si** le plugin est chargé à l'ouverture de la fenêtre ; sinon la case n'est **pas offerte** (`modal-dom.ts`, `hasMeasure`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `overlays/annotations-overlay.ts`                      |
| PR-11  | Deux exportateurs livrés, **et extensibles**                                            | `exportFormats`                                                                                                                                                                                     | PDF et image ; un intégrateur en ajoute par `registerExporter`, avec l'extension du fichier et le libellé du bouton (1.4.0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `exporters/`, `format-registry.ts`                     |
| PR-12  | Créneaux de composition ouverts                                                         | `registerSlot`                                                                                                                                                                                      | Un tiers insère son propre bloc dans la planche, dessiné après toutes les zones intégrées ; ré-enregistrer le même `id` remplace le créneau précédent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `layout-composer.ts`, `print-api.ts`                   |
| PR-13  | Repli serveur                                                                           | Canevas souillé, avec un `serverEndpoint` déclaré                                                                                                                                                   | Le rendu est délégué à un point d'accès HTTP, avec ses en-têtes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `server-fallback.ts`                                   |
| PR-14  | ⛔ `forceServer` est DÉCLARÉ, il n'a AUCUN LECTEUR                                      | `forceServer`                                                                                                                                                                                       | **Aucune sortie observable.** La clé vit dans `PRINT_CONFIG_DEFAULTS` et dans l'interface `PrintConfig`, et rien ne la lit : le seul autre endroit qui la nomme est l'en-tête de `server-fallback.ts`, qui l'annonce comme un déclencheur qu'il n'implémente pas. Le repli ne part donc que sur canevas souillé (PR-13). Contre-épreuve : `grep -rn forceServer packages/ apps/ profiles/ scripts/ e2e/ --include='*.ts' --include='*.js'` — les seules occurrences hors dépôt de test sont la déclaration et ce commentaire                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `config.ts` (déclaration seule)                        |
| PR-15  | Un export qui ne produit rien le **dit dans la fenêtre**, et elle reste ouverte (1.4.0) | Export qui échoue — canevas souillé, serveur en échec, erreur de rendu                                                                                                                              | La fenêtre porte une ligne `role=status` (`.gl-print-status`) : un export qui ne rend aucun fichier y écrit son motif traduit — `print.error.tainted` (canevas souillé, pas de serveur de rendu), `print.error.serverFailed` (le serveur a échoué), `print.error.render` sinon — et la fenêtre **ne se ferme pas** : on peut changer de format ou réessayer. Elle se fermait en rendant `null`, l'échec seulement en console, et l'utilisateur voyait la fenêtre disparaître sans fichier                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `lang/`, `modal-export.ts`                             |
| PR-16  | **Le rendu hors écran demande ses ressources à la carte VIVANTE**                       | Transformation de requête de la carte affichée (celle d'un connecteur, ou le `transformRequest` de l'intégrateur)                                                                                   | Chaque requête du rendu hors écran passe par la transformation de la carte affichée, lue AU MOMENT de la requête : une tuile protégée s'imprime avec les en-têtes de l'écran. 🛑 **Jusqu'au 18/09/2026, elle partait sans aucune transformation** : le plugin lisait, derrière un transtypage écrit à la main, un champ que MapLibre n'écrit pas — il nomme le sien `_transformRequestFn` (`grep -n '_transformRequestFn' node_modules/maplibre-gl/dist/maplibre-gl.d.ts`). Une couche protégée s'imprimait vide                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `internal.ts` (`_liveTransformRequest`)                |
| PR-17  | **Le crédit du fond s'imprime au pied de page**                                         | Fond actif crédité (`attribution`, ou l'ancien `options.attribution`)                                                                                                                               | Le crédit du fond affiché est écrit au pied de page, en texte (le HTML d'un crédit — entité, lien — est réduit à son texte par `GeoLeaf.Security.stripHtml` du cœur, sous sa policy Trusted Types, via `stripMarkup` de host-runtime — 1.4.4), avant la description. **Un fond crédité réserve le pied de page à lui seul**, description vide comprise : la zone de carte perd alors la hauteur de la bande. Lu par l'accès public `GeoLeaf.Baselayers.getActiveLayer()` — la carte hors écran n'a pas de contrôle d'attribution, et une planche est un canevas : ce qui n'y est pas dessiné ne s'imprime pas. 🛑 **Jusqu'au 01/10/2026, aucune planche ne créditait son fond** : le pied de page interrogeait une méthode de la carte qui n'existe nulle part. ⚠️ Seul le crédit du FOND ACTIF est lu : aucune autre source de la carte n'est interrogée                                                                                                                                                    | `basemap-credit.ts` (`readBasemapCredit`)              |
| PR-18  | **L'emprise se choisit au clavier** (1.4.1)                                             | Bouton « Choisir la zone au clavier » du recouvrement d'emprise, focalisé à son ouverture — offert seulement quand la capacité `map-access` du core est là (`getMapAccess()`, seam de host-runtime) | Le choix passe à `MapAccess.pickExtent` : la vue courante d'abord, ou deux coins désignés au clavier ; l'emprise rendue ouvre l'aperçu comme une emprise tracée (`empriseFromBounds` : orientation lue en projetant deux coins, échelle de la carte ; les quatre coins projetés, rognés au cadre de la carte, donnent l'orientation et, par leur milieu, le centre — non la moyenne des degrés : sous une carte inclinée la vue courante court jusqu'à l'horizon et prend chaque bord au coin le plus lointain, la moyenne imprimait une région loin au nord, le milieu des coins non rognés tombait en mer ; le tracé au pointeur prend de même le milieu du rectangle à l'écran). Un choix annulé rend le recouvrement, d'où Échap quitte le parcours. Sans la capacité, rien ne change au pointeur et la console le dit une fois (`warnCapabilityMissing`). Le tracé au glissement reste pour le pointeur ; ses poignées offrent une cible de 24 px au pointeur fin aussi, le carré dessiné gardant 14 px | `flow.ts`, `emprise-selector.ts`, `emprise-result.ts`  |
| PR-19  | **La fenêtre d'aperçu est un dialogue modal** (1.4.1)                                   | Ouverture de la fenêtre                                                                                                                                                                             | Coque partagée de host-runtime (`createModalShell`) : rôle `dialog`, `aria-modal`, nom tiré du titre, focus piégé (Échap ferme), focus rendu à la commande qui a ouvert le parcours. Bouton de fermeture nommé dans la langue active (`print.modal.close`, il disait « Fermer » partout) ; les éléments de page groupés sous une légende (`fieldset`) ; l'aperçu décrit par son `alt` (format et échelle) ; « Redéfinir l'emprise » est un vrai bouton. L'id `#gl-print-modal` est désormais celui du recouvrement de la coque                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `modal-open.ts`, `modal-dom.ts`, `modal-export.ts`     |
| PR-20  | **L'aperçu se compose quand les dernières tuiles du fond échouent** (1.4.1)             | Composition hors écran pendant que des tuiles du fond échouent (hors ligne, serveur de tuiles qui refuse)                                                                                           | Une tuile en échec est marquée en erreur sans que la carte repeigne, et `idle` n'est émis qu'en fin de rendu : la carte chargée n'émettait plus rien et la composition attendait le garde-fou. Sur une `error` qui laisse la carte chargée, un rendu est demandé (`triggerRepaint`), et c'est l'`idle` qui le clôt que la composition attend — la toile est peinte avant d'être copiée. Mesuré avant : à la suite E2E entière, l'aperçu n'était pas prêt en 240 s                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `offscreen-render.ts` (`_waitForIdle`)                 |

Les tests qui couvrent ces lignes : `packages/plugins/print/src/__tests__/`, plus les parcours
navigateur `e2e/14-print.spec.js` et, pour PR-16, `e2e/50-print-authenticated-tiles.spec.js`.

---

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Le détail de chaque comportement est dans la ligne de `## Fonctionnalités` citée.

- **Clavier — l'emprise.** Le recouvrement d'emprise offre « Choisir la zone au clavier », focalisé
  à son ouverture quand la capacité `map-access` du core est là : la vue courante d'abord, ou deux
  coins désignés au clavier (PR-18). Échap quitte le parcours. Sans la capacité, le tracé au
  pointeur reste seul et la console le dit une fois.
- **Noms et rôles.** La fenêtre d'aperçu est un dialogue modal de la coque commune : rôle `dialog`,
  `aria-modal`, nom tiré du titre, focus piégé, rendu à la commande qui a ouvert le parcours
  (PR-19). Les éléments de page sont groupés sous une légende ; l'aperçu est décrit par son `alt`.
- **Cible.** Les poignées du tracé offrent 24 px au pointeur fin aussi, le carré dessiné gardant
  14 px (PR-18).
- **Langue.** Chaque libellé, bouton de fermeture compris, vient du dictionnaire du paquet (six
  langues, égalité des clés gardée par `src/__tests__/lang-parity.test.ts`).
- **Ce que le socle porte.** `createModalShell` (`@geoleaf/host-runtime`) ; `pickExtent` de la
  capacité `map-access` du core.
- **Reflow.** À 320 px et sous l'espacement du texte, le pied de l'aperçu passe à la ligne : aucun
  bouton d'export n'y est coupé (`geoleaf-print.css`).
- **Gardes.** `e2e/115-form-plugins-keyboard.spec.js` (imprimer la vue au clavier seul),
  `e2e/112-a11y-surfaces.spec.js` (fenêtre ouverte, scannée par axe),
  `e2e/118-reflow-and-spacing.spec.js` ; `src/__tests__/modal-a11y.test.ts`,
  `flow-keyboard.test.ts`, `emprise-selector.test.ts`.

---

## Configuration

Bloc `modules.print` d'un profil. ⚠️ **Cette table n'est PAS gatée** — le garde de cette fiche ne lit
que le manifeste.

| Clé                  | Type      | Défaut                                                 | Rôle                                                                                                                                                                                                                                                                                                                        |
| -------------------- | --------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`            | `boolean` | `true`                                                 | Commande la **surface d'interface** — voir §Les étapes                                                                                                                                                                                                                                                                      |
| `showButton`         | `boolean` | `true`                                                 | Affiche le bouton. Clé canonique `modules.print.showButton` depuis le 20/08/2026 (INV-CONFIG) ; `ui.showPrint` est conservé en **repli** (`legacyProfileKey`, `kernel/ui/ui-slot-builder.ts`) et n'est consulté que lorsque la canonique est **absente** — un profil déjà migré n'est jamais gouverné par l'ancienne valeur |
| `position`           | `string`  | `"left"`                                               | ⛔ **Déclarée, jamais lue.** Aucun lecteur dans le dépôt — le core ancre le bouton par le créneau de barre d'outils, pas par cette clé. Le README du paquet la donne d'ailleurs pour « future use »                                                                                                                         |
| `defaultFormat`      | `string`  | `"A4"`                                                 | Format proposé à l'ouverture                                                                                                                                                                                                                                                                                                |
| `availableFormats`   | `array`   | `["A4", "A3"]`                                         | Formats offerts au choix                                                                                                                                                                                                                                                                                                    |
| `dpi`                | `number`  | `300`                                                  | Résolution du rendu hors écran                                                                                                                                                                                                                                                                                              |
| `availableDpi`       | `array`   | `[300]`                                                | ⛔ **Déclarée, jamais lue.** `modal-dom.ts` ne construit aucun sélecteur de résolution : seule `dpi` est appliquée, et le pilotage par option (`ExportOptions.dpi`) la contourne. Le README qui annonce « une seule valeur masque le sélecteur » décrit un sélecteur qui n'existe pas                                       |
| `margins`            | `object`  | `{ "top": 10, "right": 10, "bottom": 10, "left": 10 }` | Marges de la planche                                                                                                                                                                                                                                                                                                        |
| `includeLegend`      | `boolean` | `false`                                                | Case « légende » — **décochée** par défaut                                                                                                                                                                                                                                                                                  |
| `includeScale`       | `boolean` | `true`                                                 | Case « échelle »                                                                                                                                                                                                                                                                                                            |
| `includeNorthArrow`  | `boolean` | `true`                                                 | Case « flèche du nord »                                                                                                                                                                                                                                                                                                     |
| `includeAnnotations` | `boolean` | `true`                                                 | Case « annotations »                                                                                                                                                                                                                                                                                                        |
| `title`              | `string`  | `""`                                                   | Titre pré-rempli                                                                                                                                                                                                                                                                                                            |
| `exportFormats`      | `array`   | `["pdf", "jpg"]`                                       | Boutons d'export proposés                                                                                                                                                                                                                                                                                                   |
| `jpgQuality`         | `number`  | `0.92`                                                 | Qualité de l'image                                                                                                                                                                                                                                                                                                          |
| `serverEndpoint`     | `string`  | —                                                      | Point d'accès du repli serveur. **Sans défaut**                                                                                                                                                                                                                                                                             |
| `serverHeaders`      | `object`  | `{}`                                                   | En-têtes joints à l'appel serveur                                                                                                                                                                                                                                                                                           |
| `forceServer`        | `boolean` | `false`                                                | Déclarée, **sans lecteur** : ne court-circuite rien (PR-14)                                                                                                                                                                                                                                                                 |
| `maxCanvasPxMobile`  | `number`  | `16_000_000` — seize millions de points                | Plafond de surface de la planche composée sur mobile                                                                                                                                                                                                                                                                        |

⚠️ **`includeLegend` est le seul des quatre à valoir `false`.** Ce n'est pas une asymétrie fortuite :
la légende est la seule surimpression qui dépend d'une **autre** brique — la capacité in-core — et
dont l'absence produirait une planche incomplète sans erreur. Le défaut décoché évite de promettre
ce qui n'est pas garanti.

⚠️ **`serverEndpoint` n'a pas de défaut, et c'est structurant** : sans lui, le repli serveur est
indisponible et un canevas souillé devient un échec définitif, pas une dégradation.

⚠️ **La clé racine `printConfig` n'est PLUS acceptée.** L'ancienne forme a été retirée sans repli :
`applyModulesCompat`, `LEGACY_ROOT_KEYS` et la retombée de résolution ont **zéro occurrence** dans
`packages/core/src/`. Un profil resté sur `printConfig` est ignoré **en silence**. Le fait est déjà
consigné à l'inventaire.

---

## Contrat exposé

### API publique — `GeoLeaf.Print`

| Membre                                        | Rend / fait                                                     |
| --------------------------------------------- | --------------------------------------------------------------- |
| `openPrintFlow(options?)`                     | Ouvre le parcours complet — c'est ce que câble l'action         |
| `captureExtent(...)` · `captureViewport(...)` | Rend hors écran une emprise, ou la vue courante                 |
| `exportPDF(...)` · `exportImage(...)`         | Les deux exportateurs livrés                                    |
| `registerExporter(format, fn, meta?)`         | Ajoute un format d'export ; `meta` porte `{ extension, label }` |
| `registerPageFormat(...)`                     | Ajoute un format de page                                        |
| `registerSlot(...)`                           | Insère un bloc dans la composition                              |
| `_getExporter(...)` · `_getExporterMeta(...)` | ⚠️ **Membres à préfixe interne sur une façade publique**        |

⚠️ **`_getExporter` et `_getExporterMeta` sont publiés.** Le préfixe `_` signale l'usage interne, et la
façade les monte quand même sur le namespace : la convention du dépôt et la surface réelle se
contredisent ici. Le premier est consommé par les tests ; le second, par la fenêtre, qui y lit
l'extension et le libellé d'un exportateur (1.4.0). Versé au registre.

**Les trois `register*` sont la vraie surface d'extension du plugin** — c'est ce qui le distingue de
`table` et `measure`, et ce qui permet à un intégrateur d'ajouter un gabarit de planche maison sans
modifier le paquet.

### Événements

**Trois émis, sur `document`** — et cette ligne a dit « aucun » jusqu'au 01/09/2026, alors que la
suite E2E s'en sert déjà d'oracle. `offscreen-render.ts` encadre chaque rendu hors écran de
`geoleaf:print:render:start` / `geoleaf:print:render:end` (fonction `_emit`) ; ils pilotent le spinner
de la fenêtre (`modal-open.ts`, qui les pose AVANT de créer la session). `modal-open.ts` émet le
troisième, `geoleaf:print:preview:ready`. Les sites d'émission se relèvent à la commande :
`grep -rn 'dispatchEvent(new CustomEvent("geoleaf:print' packages/plugins/print/src/`.

⚠️ **Ils portaient le préfixe nu `print:render:*` jusqu'au 16/08/2026** (la gate `EVENT-MAP` rend impossible un
événement de domaine hors préfixe `geoleaf:`) : toute recette d'intégrateur restée sur l'ancien nom
n'entend plus rien, sans erreur.

🛑 **`…:end` est émis depuis un `finally`**, donc il n'arrive qu'APRÈS l'épuisement du garde-fou
d'attente `idle` : une attente E2E calée sur la même valeur que ce garde-fou ne peut jamais l'observer
— les deux budgets sont EN SÉRIE, pas en parallèle (motif écrit dans `offscreen-render.ts`).

🛑 **`…:render:end` NE VEUT PAS DIRE « l'aperçu est prêt », et cette fiche l'a laissé croire.** Elle
décrivait le `finally` et la mise en série, mais pas ce qui reste À FAIRE quand l'événement part :
la copie de la capture, `createComposedCanvas` et le `toDataURL` — environ 17 Mpx **synchrones** en
A3@300 dpi. Une attente calée sur `…:render:end` reprend donc la main AU MILIEU du bloc le plus
lourd, sur un fil principal qui ne rend plus aucun accusé d'événement. Mesuré sur trois crons
nocturnes consécutifs du dépôt public (dernier : run 34327527370) : un `uncheck()` qui suivait cette
attente s'est bloqué à `performing click action` pendant les 30 s d'`actionTimeout`, trois tentatives
sur trois. **`geoleaf:print:preview:ready` est l'oracle de la fin de composition** — il part quand
`previewImg.src` porte une image — et c'est lui qu'attend `withRenderSettled`. ⚠️ Il n'est PAS émis
depuis un `finally` : une composition qui échoue ne l'émet pas, et le plugin journalise alors l'échec
au lieu de le taire.

⚠️ **Les recompositions sont amorties (`DEBOUNCE_MS`, 150 ms) sur les quatre cases, le titre et la
description**, et plus seulement sur le sélecteur de format. Motif : recomposer depuis le gestionnaire
lui-même exécutait ces ~17 Mpx **dans la distribution de l'événement**. Et `input` se déclenche à
chaque frappe — un titre de trente caractères coûtait trente compositions pleine page.

Écouté : `geoleaf:toolbar:action`, filtré sur `print`.

---

## Décisions de conception

| Décision                                                                                                              | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Alternative écartée                                                                        |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Re-rendu hors écran, pas capture d'écran**                                                                          | Une capture du canevas visible a la résolution de l'écran : à l'impression, l'échelle est fausse et le rendu crénelé. Rendre à la dimension du papier est la seule façon d'obtenir une échelle exacte                                                                                                                                                                                                                                                                                                                                                   | Photographier le canevas                                                                   |
| **L'échelle se verrouille AVANT l'emprise**                                                                           | L'emprise se trace à échelle constante, sinon le cadre et l'échelle se poursuivent l'un l'autre                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Choisir l'échelle en fin de parcours                                                       |
| **Plafond de surface sur mobile**                                                                                     | Un canevas trop grand ne lève pas d'erreur exploitable : il rend un canevas **vide**, ou l'onglet meurt. Le plafond dégrade au lieu de perdre le travail                                                                                                                                                                                                                                                                                                                                                                                                | Laisser le navigateur arbitrer                                                             |
| **La légende est reconstruite, pas capturée**                                                                         | Capturer le panneau écran donnerait une image à la résolution de l'écran dans une planche à 300 points par pouce                                                                                                                                                                                                                                                                                                                                                                                                                                        | Photographier le panneau                                                                   |
| **Les annotations viennent de `measure`, par le namespace**                                                           | Le plugin ne doit ni dépendre de `measure`, ni le dupliquer. La lecture au namespace rend la case sans effet quand il est absent, plutôt qu'en erreur                                                                                                                                                                                                                                                                                                                                                                                                   | Un `requires: ["measure"]`                                                                 |
| **Un repli serveur explicite**                                                                                        | Un fond tiers sans autorisation d'origine croisée souille le canevas et rend l'export **impossible** côté navigateur. Le repli est la seule issue                                                                                                                                                                                                                                                                                                                                                                                                       | Échouer                                                                                    |
| **Le gate ne commande que la surface d'interface**                                                                    | Un intégrateur qui pilote l'export par programme n'a pas besoin du bouton. Éteindre l'un ne doit pas éteindre l'autre                                                                                                                                                                                                                                                                                                                                                                                                                                   | Un gate qui coupe tout                                                                     |
| **Registres ouverts pour formats, exportateurs et blocs**                                                             | Une planche est un objet métier : les besoins réels sont trop variés pour être livrés. Trois points d'extension valent mieux qu'un paquet à modifier                                                                                                                                                                                                                                                                                                                                                                                                    | Un jeu figé                                                                                |
| **Aucun cycle de vie**                                                                                                | Le plugin n'a rien à faire tant que l'utilisateur ne demande rien. S'abonner au démarrage aurait coûté sans servir                                                                                                                                                                                                                                                                                                                                                                                                                                      | Un abonnement à `geoleaf:map:ready`                                                        |
| **Le tampon de dessin se demande dans `canvasContextAttributes`**                                                     | MapLibre 6 ne lit les attributs du contexte que là : une clé `preserveDrawingBuffer` posée au premier niveau est ignorée sans un mot, et le contexte naît avec `false`. Mesuré le 07/10/2026 dans Chromium : la carte hors écran demandait `false` et la capture ne tenait que parce que le canevas était lu avant d'être effacé                                                                                                                                                                                                                        |
| **Le garde-fou d'attente `idle` est LARGE, pas serré**                                                                | Il existe pour un fond de plan qui ne répond jamais, **pas** pour du matériel lent — son rejet ne dégrade pas l'export, il le **supprime**. Mesuré le 01/08/2026 sur un hôte à 2 cœurs, et **la première bascule domine** : A4→A3 à froid **109 280 ms**, A3→A4 28 062 ms, A4→A3 à chaud 34 819 ms. Le budget de 30 s tombait donc dans la durée réelle, pas au-dessus. ⚠️ Un premier relèvement à 90 s, calé sur un unique échantillon **tiède** (~36 s), s'est révélé marginal à son tour. Porté à **180 s**, calé sur le cas FROID plus marge        | Serrer le budget pour « échouer vite » ; caler sur une moyenne plutôt que sur le cas froid |
| **Le rendu hors écran DÉLÈGUE à la transformation de la carte vivante, il ne la copie pas**                           | Une copie prise à la capture fige la transformation du moment : une transformation remplacée pendant que la fenêtre d'impression reste ouverte — un connecteur reconfiguré, par exemple — ne l'atteindrait plus. Déléguer au gestionnaire de requêtes de la carte (`Map._requestManager`, déclaré par MapLibre) la lit à chaque requête, par des déclarations que le compilateur vérifie : renommer le membre casse la compilation du dépôt dès qu'il passe à cette version, au lieu de vider la planche                                                | Copier le champ privé de la transformation                                                 |
| **Un exportateur tiers déclare son extension et son libellé ; la planche reste sous le plafond du téléphone** (1.4.0) | `registerExporter(format, fn, { extension, label })` : tout ce qui n'était pas PDF se téléchargeait en `.jpg`, et le bouton affichait `print.btn.<format>` ; sans libellé déclaré, il affiche le format en capitales. Au téléphone, `maxCanvasPxMobile` borne désormais la COMPOSITION entière, pas seulement sa zone de carte (une A3 du Pixel 7 sortait à 17,4 Mpx). La consigne de l'emprise se dit au doigt sur un écran tactile, passe à « ajustez les poignées » une fois la zone tracée (clé jamais posée), et se place sous la barre des thèmes | Documenter `.jpg` pour tout format tiers : un PNG nommé `.jpg` ne s'ouvre pas partout      |

---

## Dépendances et frontières

| Dépendance              | Nature        | Note                                                                                                                                                                                                                                                          |
| ----------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@geoleaf/core`         | **pair**      | Passé de `dependencies` à `peerDependencies` le 25/08/2026 (les plugins alignés d'un coup) ; doublé en `devDependencies` pour la compilation et les tests. Un intégrateur l'installe donc lui-même — il n'arrive plus par transitivité                        |
| `jspdf`                 | développement | Embarquée dans un morceau chargé à la demande (`geoleaf-print.jspdf-*.js`), jamais installée chez l'intégrateur ; sa licence part dans `THIRD_PARTY_LICENSES.txt`. Déclarée en production jusqu'à 1.4.4, ce qui tirait `core-js` et son script d'installation |
| `maplibre-gl`           | **pair**      | Hors paquet, fournie par l'hôte                                                                                                                                                                                                                               |
| `@geoleaf/host-runtime` | développement | Regroupée à la construction, jamais installée chez l'intégrateur                                                                                                                                                                                              |

**Frontière avec `legend` et `measure` : le namespace, jamais l'import.** Aucun import statique vers
une capacité du core ni vers un autre plugin — ce qui est ce qui rend les deux surimpressions
optionnelles pour de bon.

`README.md` **est** dans `files[]` : il part dans l'archive npm, contrairement à celui de `table`.
⚠️ Cette ligne citait aussi `addpoi`, **fusionné dans `editor`** — le paquet n'existe plus,
la comparaison ne désigne rien. Et `print` n'est plus un cas isolé : le partage se relève à la
commande, jamais ici —
`node -e "const r=require('./scripts/lib/packages.cjs'); for (const p of r.plugins()) console.log(p.name, JSON.stringify(p.manifest.files))"`.

---

## Écarts au CDC source

Le CDC `CDC_plugin-print.md` (v1.6.0, 21/06/2026) a été **consommé** en écrivant cette fiche, puis
**supprimé** du dossier de tri — ligne au §Journal des décisions de
la refonte documentaire V3.

⚠️ **C'est le plus ancien CDC du lot — un mois de plus que les trois autres — et son §1.6 documente
la configuration sous le nom `printConfig`.** C'est précisément la clé racine que le core
**n'accepte plus**, et sans repli ni avertissement. Le CDC enseigne donc une forme qui échoue en
silence.

| Énoncé du CDC                              | Ce que dit le code                                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| §1.6 — configuration sous `printConfig`    | **Le bloc est `modules.print`.** La clé racine n'est plus lue, et son abandon est **silencieux**                  |
| §1.8 / §Hors périmètre V1 — cadrage « V1 » | **Le cadrage par version n'a plus d'objet** : le plugin est publié tel qu'il est décrit ici                       |
| §2.3 — l'API publique                      | ✅ **Les neuf membres vérifiés exacts**, `_getExporter` compris — que le CDC documente donc bien, préfixe et tout |
| §1.2 — le parcours en sept étapes          | ✅ **Vérifié exact** dans son enchaînement : échelle, activation, emprise, fenêtre, format, composition, export   |
| §2.2 — le montage du namespace             | ✅ **Vérifié exact**, y compris la garde de présence du core                                                      |

⚠️ **Ce que le CDC ne dit pas, et que la fiche ajoute** : les deux entrées d'`optional` sont fausses
— et le gate ne commande que la surface d'interface — l'API programmatique reste vivante
sur un plugin « éteint ».

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le positionnement (pourquoi un plugin
d'impression dédié plutôt que l'impression du navigateur), les trois scénarios d'usage, les limites
connues du canevas souillé, et les alternatives écartées de la table §Décisions.
