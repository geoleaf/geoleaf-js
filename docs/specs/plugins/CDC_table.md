---
type: spec-plugin
title: table — la vue tabulaire des couches, et son pont vers la carte
plugin_id: table
package: "@geoleaf-plugins/table"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 84e65a749
date: 25 décembre 2026
---

# table — la vue tabulaire des couches, et son pont vers la carte

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/table` ·
**Code :** `packages/plugins/table/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (84e65a749).** Au téléphone, marges de la barre d'outils resserrées : une ligne entière tient à 320 px. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (2a5ceda1f, 5a90d0f36).** Une date s'affiche avec son heure quand elle en porte une (TB-13) ; le second commit ne touche qu'une suite. Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (c3d679085, c366c9f01).** Noms des entités en KML et GPX (TB-17), propriétés internes laissées de côté, phrase d'un tableau vide et ligne visible à 320 px (TB-19). Refactorisation interne : un seul parcours des géométries, un seul lecteur de la configuration d'une couche. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (3e5f5f34b, 40f196e21).** Le compte de la recherche (« Lignes : 1 / 1 ») et l'avertissement de coupe (« 1 sur 500 lignes affichées ») se lisent juste à zéro et à un, par une seule formulation chacun. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fde8053ad).** Un test seul : la date s'écrit en chiffres dans les six langues. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (4cd37af07, 8d6867231, 6dc5cc1a4, 216a8e673).** `4cd37af07` : la numérotation des lignes porte sur la couche entière — un filtre ne change plus l'entité qu'une sélection désigne ; la case « tout » ajoute et retire les lignes visibles ; un export vide se dit à l'écran. `20e277316` et `8d6867231` : traces de débogage en double et une assertion retirées. Relu et inchangé : le reste. `6dc5cc1a4` et `216a8e673` : traces en double retirées, découpage de fonctions internes, aucun comportement décrit ici ne change.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (d8f7db20d).** Tests seulement : l'absence de `pageSize` dans les défauts est maintenant gardée, comme celle de `virtualScrolling`. Relu : §Configuration, sur ces deux clés. Non relu : le reste, aucun fichier exécuté ne change.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (37c800de3).** `37c800de3` : les lignes sont les entités que le filtre a gardées (`GeoLeaf.Layers.getVisibleSubset`), plafond compris ; l'export de la couche entière reste la couche entière. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (09bdee2a5).** Imports regroupés par module et remontés en tête de fichier (règles `import-x`), sans changement de comportement. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (contre-recette des profils de démonstration).** `fc9fa171e` : zoom sur une sélection sans étendue arrêté au zoom 15 (TB-07) ; date sans heure au jour qu'elle nomme (TB-13). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (réunion de deux lignes de travail).** `0ded85168` réunit dans le sujet deux séries de changements menées à part, chacune décrite par son paragraphe ci-dessous ; aucune ne défait l'autre. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre** — table 1.2.10. `a17f4d268` : une colonne `type: "number"` trie en nombres des valeurs rangées en chaînes (TB-03, TB-04, §Configuration) ; sur écran étroit (768 px et moins), les en-têtes ne sont plus coupés et le tableau défile de côté (§Accessibilité, Défilement horizontal). Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre** — table 1.2.9. `c1ce873cd` : le panneau devient celui de `@geoleaf/host-runtime` ; hauteur publiée mesurée, un seul panneau bas à la fois, région nommée, focus, Échap, poignée au clavier (TB-12, §Accessibilité). Les hauteurs par défaut et les événements sont relus, inchangés. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre** — table 1.2.8. `5354098d3` : l'écoute de l'action de barre d'outils passe par `onToolbarAction` de `@geoleaf/host-runtime` (1.3.0) au lieu d'un `document.addEventListener` écrit dans le greffon ; même filtre, même effet, abonnement au chargement. §Abonnements : l'écoute de la barre d'outils sort du grep d'inventaire, et c'est dit. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 10/12/2026 couvre** — table 1.2.7. `7edcee0c0` : le `field` d'une colonne et celui du tri sont lus comme `searchFields`, tel qu'écrit puis sous `properties.` (`readField`, §Écarts au CDC source). `4f7e3d222` : tiroir ouvert, la barre d'outils de gauche garde au-dessus de lui les 80 px du core, et ne couvre plus l'échelle ni le crédit (§Accessibilité, Hauteur). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 08/12/2026 couvre (jointure, core 3.25.0).** `79af5bec5` ajoutait une suite (une colonne sur un champ joint : « — » pour une entité sans ligne, les valeurs absentes en dernier au tri), retirée par `a891a0b4c` : elle faisait diverger le tarball publié de 1.2.5, qui embarque `src/__tests__/`. ⚠️ « En dernier » n'était vrai qu'en **croissant** : en décroissant, les « — » passaient en tête (recette du 08/12). Corrigé en **1.2.6** : une valeur vide (`null`, absente, `""`) reste en fin de liste dans les deux sens, gardé par `table-modules.test.ts` et `table-branches-deep.test.ts`.

> ⚠️ **L'estampille du 30/11/2026 est collatérale.** `13bfe26b1` met en anglais les messages d'erreur et de journal de quatre modules (table 1.2.4). Relu : inchangé.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (verdict de l'audit).** `d1d84af7f` : le focus d'une ligne survit à la reconstruction de la fenêtre virtuelle et au rendu complet (`rowFocusIn`, `restoreRowFocus`), la fenêtre étant tracée là où se tient le défilement (§Accessibilité) ; le reste, relu, inchangé.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre.** `ed1ea0100` : le sélecteur de couche, la recherche et les cases portent un `title` (traduit ; la case « tout sélectionner » portait un libellé anglais en dur) ; `scroll-padding-top` garde une ligne focalisée hors de l'en-tête collant ; tiroir ouvert, les toasts montent à sa hauteur + 70 px et les deux coins du bas au-dessus de lui — le gauche par `transform`, `branding.css` épinglant son `bottom` en `!important` de couche (WCAG 2.4.11).

> ⚠️ **Ce que l'estampille du 05/12/2026 couvre** — table 1.2.5, deux commits. `22f02aebd` : le sélecteur de couche et la recherche lisent `--gl-color-border-field` (1,17:1 avant). `97c51a1a1` : le coin de MapLibre que le tableau soulève ne bouge plus sous le mouvement réduit. Relu et inchangé : le reste. `f75b69047` : la capacité simulée d'un test porte `startPointSession` ; aucun source touché. `077155e76` : égalité des clés gardée par `lang-parity.test.ts`. `d1ff6843f` : hauteur minimale du panneau (§Accessibilité).

> ⚠️ **Ce que l'estampille du 23/10/2026 couvrait** — table 1.2.2. `44f8574bb` : les deux libellés
> de tête du sélecteur passent par le dictionnaire (TB-02), et le panneau se range sous les modales
> de l'hôte par jeton (§Décisions de conception). Relu et inchangé : le reste.

> 🧭 **Contrat ici, mode d'emploi ailleurs.** Cette fiche dit ce que le sujet **doit**
> faire : périmètre, table de configuration gatée, contrat exposé, frontières. Les recettes
> et les exemples pas à pas sont dans [`packages/core/docs/table/GeoLeaf_Table_README.md`](../../../packages/core/docs/table/GeoLeaf_Table_README.md). **Les deux ne se recopient pas** — une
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

### Ce que le plugin fait

Il affiche les entités d'une couche dans un **tiroir bas redimensionnable**, trié et défilable, et
tient une **sélection qui part de la table** : cocher des lignes permet de zoomer sur leurs entités,
de les mettre en surbrillance par le bouton « Surbrillance », et de les exporter. ⚠️ **Elle ne va pas
de la carte vers la table** — un clic sur une entité ne coche aucune ligne — **et la surbrillance ne
s'allume pas d'elle-même** : ce sont les boutons qui agissent (décidé le 01/12/2026, après la recette finale).
Il remplace un onglet qui était autrefois interne au core.

### Ce qu'il ne fait pas

- **Il ne pagine pas.** Toutes les lignes retenues sont dans le modèle. **Au-delà de
  `VIRTUAL_THRESHOLD`** (`table-renderer-virtual-scroll.ts`, lu par `renderer.ts`) le rendu bascule
  en **défilement virtuel** et seules les lignes visibles sont dans le DOM ; **en deçà, elles y sont
  toutes**. C'est un seuil, pas un régime permanent — et la clé `virtualScrolling` ne le commande
  pas : elle est **dépréciée**, sortie des défauts et des profils livrés. Voir
  l'avertissement sur `pageSize`, qui est son jumeau exact.
- **Il ne modifie pas les données.** Lecture seule ; l'édition est le domaine du plugin `editor`.
- **Il ne se construit pas au démarrage**, sauf demande explicite — voir §Cycle de vie.
- **Il n'embarque pas son moteur de classeur.** Le format tableur est chargé **à la demande**, au
  premier export qui le réclame.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                              |
| ------------ | ----------------------------------- |
| `name`       | `table`                             |
| `label`      | `Table (vue tabulaire des couches)` |
| `requires`   | `[]`                                |
| `optional`   | `[]`                                |
| `namespace`  | `GeoLeaf.Table`                     |
| `paquet npm` | `@geoleaf-plugins/table`            |

✅ **Le `label` valait `table` — l'identifiant recopié.** Corrigé le 29/07/2026, en même
temps que celui de [`geocoding`](CDC_geocoding.md), l'autre des deux seuls dans ce cas. Le `label`
est ce qui s'affiche dans les rapports d'état du registre : recopier `name` n'y apportait rien.

⚠️ **`requires` et `optional` sont vides, et c'est exact** : le plugin ne dépend d'aucun autre
plugin. Sa seule dépendance est le **core**, qu'aucun de ces deux champs ne sait exprimer — ils
désignent des plugins.

Son `healthCheck` interroge `GeoLeaf.Table`, c'est-à-dire **la surface qu'il a lui-même montée** :
c'est le cas nominal, contrairement à celui de `offline-ui`, qui interroge une façade du core.

---

## Les six étapes de `src/entry.ts`

C'est le plugin le plus complet du lot : il exerce les **six** étapes numérotées, là où le squelette
figé par [`PLUGIN_ARCHITECTURE_SPEC.md`](../contrats/PLUGIN_ARCHITECTURE_SPEC.md) §4 n'en impose que
trois.

| Étape | Ce qu'elle fait                                                                                                                                                                               |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Enregistre les six dictionnaires sous l'espace `table` — **en premier**, pour que les libellés résolvent pendant le démarrage                                                                 |
| 2     | Monte `GeoLeaf.Table`                                                                                                                                                                         |
| 3     | Abonne le cycle de vie à `geoleaf:map:ready`                                                                                                                                                  |
| 4     | S'enregistre au registre de plugins (le manifeste ci-dessus)                                                                                                                                  |
| 5     | Inscrit son module au registre du core : le **démontage** sur les deux chemins, les **deux** créneaux de barre — pastille mobile **et** onglet de bureau — **uniquement sur le chemin EAGER** |
| 6     | Câble l'action : construction paresseuse, puis bascule                                                                                                                                        |

⚠️ **Le CRÉNEAU de l'étape 5 est conditionnel depuis le 21/08/2026** — il n'est joint que tant que
`registry.isInitialized() !== true`. Avant `boot()`, cet appel est la **seule** déclaration du
créneau : un intégrateur n'a pas d'`init.js` pour la poser à sa place, donc la retirer coûterait le
bouton. Après `init()`, la barre d'outils est déjà construite : un créneau inscrit alors serait
mémorisé, non dessiné avant le montage suivant, et produirait un avertissement dont le lecteur visé
a déjà fait ailleurs ce qu'il recommande. ⚠️ Le test est `!== true` et non `=== false` : un hôte
sans `isInitialized` rend `undefined`, et le créneau **est** déclaré — échouer en ouvrant est le bon
sens, un avertissement parasite coûte une ligne de console, une déclaration manquante coûte le
bouton. Le tri des deux chemins est fait par `registerPluginModule` (`@geoleaf/host-runtime`).

### La police — le panneau est hors de la racine de l'application

Le panneau est un enfant de `<body>` : il n'hérite pas de la police que la racine de l'application
porte. Mesuré le 07/10/2026 en l'ouvrant dans Chromium : boutons, champ de recherche et listes en
Arial — un contrôle de formulaire n'hérite pas de sa police —, et le texte dans la police par
défaut de la page hôte. Sa racine lit `--gl-font-family`, le jeton que le cœur déclare sur `:root`,
et ses contrôles en héritent. Le focus du champ de recherche et de la liste de couches, qui
retirent leur contour, se marque par une bordure qui lit `--gl-color-focus-ring`.

### Le démontage — le tableau part avec l'application (1.1.3)

`GeoLeaf.mount()` démonte l'application en détruisant le registre de modules du core. Jusqu'à
1.1.2, rien de cela n'atteignait le tableau : son panneau est un enfant de `<body>`, hors de tout
ce que le core retire avec la carte, et l'entrée n'inscrivait qu'un créneau, sans démontage — et
rien du tout, chargée à la demande. Mesuré dans un navigateur : après `unmount()` le panneau
restait **ouvert** dans la page, `gl-table-open` sur `<body>`, `isOpen()` vrai ; l'application
suivante le retrouvait lié à la carte disparue.

Le module inscrit à l'étape 5 porte désormais un `destroy()` sur les deux chemins de chargement,
qui appelle `TableLifecycle.destroy()` :

| Ce qui est défait         | Par                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| Le panneau ouvert         | `hide()` — la surbrillance quitte la carte encore vivante, `geoleaf:table:closed` est émis       |
| Les écouteurs de la carte | le nettoyeur que rend `attachMapEvents` : deux sur l'adaptateur, trois sur `document`, minuteurs |
| Les écouteurs du panneau  | `TablePanel.destroy()` — dont celui de `document` qui ferme les menus d'export                   |
| Le panneau lui-même       | retiré de `<body>`                                                                               |
| L'état                    | `resetTableState()` : carte, configuration, sélection, cache, tri                                |

Le relâchement est dans un `finally` : un hôte qui a détruit la carte avant le démontage fait jeter
`hide()`, et un démontage qui s'arrête à mi-chemin laisserait un tableau qui ne se remonte plus.
**Rien n'est à réarmer** : la construction est paresseuse, la prochaine action de barre rebâtit le
panneau sur la carte alors vivante ; l'abonnement à `geoleaf:map:ready` reste, pour un tableau
ouvert au démarrage (`defaultVisible`). `GeoLeaf.Table` ne gagne aucun membre.

Gardé par `src/__tests__/remount.test.ts` et, dans un navigateur, `e2e/75-remount-plugins.spec.ts`.

⚠️ **Aucune entrée `al` dans le dictionnaire, et c'est délibéré** : le core aliase `al` vers `de`, et
la reconstruction du dictionnaire à plat résout le code actif vers `de` pour les deux.

⚠️ **Le créneau de bureau porte `variant: "tab"`** — un onglet à texte vertical, pas une icône en
bas. Le motif est écrit sur place : la table **remplace un onglet autrefois interne au core**, elle
doit donc en garder l'apparence. C'est le seul créneau du lot à porter cette variante.

---

## Fonctionnalités

| ID    | Fonctionnalité                                                          | Entrée                                                                                                    | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Code                                                                                     |
| ----- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| TB-01 | Construction **paresseuse** du panneau                                  | Premier clic sur l'action                                                                                 | Rien n'est construit avant. Avec `defaultVisible`, la construction se fait au démarrage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `lifecycle.ts` → `ensureInitialized`                                                     |
| TB-02 | Sélecteur de couche                                                     | Couches déclarant un binding                                                                              | Seules les couches dont le binding porte `enabled` **vrai** apparaissent — une couche sans bloc `table`, ou avec `table: {}`, est **exclue**. Les deux libellés de tête du sélecteur — invite et « aucune couche visible » — viennent du dictionnaire du greffon (`ui.table.layer_placeholder`, `ui.table.no_visible_layer`). ⚠️ Le sélecteur ne liste que les couches **visibles** à l'ouverture : une couche éteinte n'y figure pas tant qu'elle n'est pas rallumée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `table-layer.ts`, `panel.ts`                                                             |
| TB-03 | Colonnes déclarées ou déduites                                          | `columns` du binding de couche                                                                            | Libellé, largeur, triabilité et type par colonne. ⚠️ **Sans `columns`, la table ne rend RIEN** — `renderer.ts` journalise l'absence puis vide le conteneur. La déduction depuis les propriétés n'existe que sur le chemin d'**export** Une colonne `number` est alignée à droite, son en-tête compris (1.2.6), et triée en nombres même quand la source range ses valeurs en chaînes (1.2.10, TB-04)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `renderer.ts`, `table-layer.ts`                                                          |
| TB-04 | Tri initial déclaré                                                     | `defaultSort`                                                                                             | Champ et sens appliqués à l'ouverture ; une valeur vide (`null`, absente, `""`) reste en fin de liste dans les deux sens (1.2.6). Deux nombres se comparent en nombres ; dans une colonne déclarée `type: "number"`, deux chaînes numériques aussi — « 15 » avant « 118 » (1.2.10) ; toute autre paire se compare en texte. Vaut pour tout tri, initial ou demandé à l'en-tête                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `sort.ts`                                                                                |
| TB-05 | Défilement **virtuel**                                                  | Couche volumineuse                                                                                        | Seules les lignes visibles sont dans le DOM — et la fenêtre est une **vue du modèle** : sa hauteur et ses intercalaires suivent l'ensemble que la recherche laisse visible, pas l'effectif de la couche. Le nombre de lignes retenues est borné — voir §Configuration                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `table-renderer-virtual-scroll.ts`, `view-model.ts`                                      |
| TB-06 | Sélection tenue par la table                                            | Clic sur une ligne, ou appel programmatique                                                               | La sélection est un état de la table, qu'elle reflète ; la carte la surligne quand la surbrillance est allumée (TB-08). Un clic sur la carte ne coche aucune ligne. **Tout se décide sur le MODÈLE, jamais sur les lignes rendues** — « tout sélectionner » prend l'ensemble visible entier (sous recherche : son résultat), la sélection par plage part d'une **ancre**, le dernier clic unitaire, et la case d'en-tête compte les lignes **visibles** sélectionnées. Une entité sélectionnée que le filtre ou la recherche masque reste sélectionnée : la case d'en-tête ne la compte pas et ne la retire pas                                                                                                                                                                                                                                                                                                                                                                                 | `selection-actions.ts`, `table-selection.ts`, `view-model.ts`                            |
| TB-07 | Zoom sur la sélection                                                   | Action de sélection                                                                                       | La carte se cadre sur les entités sélectionnées. Une sélection **sans étendue** (un seul point, ou plusieurs au même endroit) est centrée et s'arrête au zoom 15 (`maxZoom` passé à `fitBounds`) : une boîte réduite à un point n'a pas de zoom propre, et le moteur irait à son maximum, au-delà de ce que sert un fond. Une sélection qui a une étendue est cadrée sur elle, sans ce plafond                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `table-selection.ts` (calcul), `panel.ts` (bouton)                                       |
| TB-08 | Surbrillance commutable                                                 | Action de surbrillance                                                                                    | Un état, pas un geste : elle s'active et se désactive                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `table-highlight.ts`                                                                     |
| TB-09 | Export de la sélection **ou** de la couche                              | Deux actions distinctes                                                                                   | Deux chemins séparés, deux événements distincts. La sélection s'exporte entière, entités masquées par un filtre comprises ; quand il n'y a rien à exporter, un message le dit à l'écran                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `export.ts`                                                                              |
| TB-10 | Format tableur chargé **à la demande**                                  | Export au format classeur                                                                                 | Le module d'écriture est importé à ce moment-là, jamais au démarrage. Depuis 1.2.3, c'est un morceau à part, livré dans `dist/` à côté de l'entrée : il était replié dans l'entrée jusque-là                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `lazy/export-excel.ts`, `lazy/xlsx-writer.ts`                                            |
| TB-11 | Résolveur d'identifiant **unique**                                      | Nom de repère, attribut DOM, table de correspondance                                                      | Les trois passent par le même résolveur — sinon la sélection et l'export désigneraient des entités différentes. ⚠️ L'identité est celle de la couche **entière** : `refresh()` la numérote et la reporte sur les lignes qu'un filtre garde, si bien que filtrer ne change pas l'entité que la sélection désigne ; elle est fixée **une fois, au chargement**, par `view-model.rebuild` ; le rendu la reçoit et n'en frappe aucune. Un tri réordonne les lignes, il ne les renumérote pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `feature-id.ts`, `view-model.ts`                                                         |
| TB-12 | Redimensionnement à la poignée                                          | Glissement du bord haut, **souris ou doigt**, ou flèches, Page haut et bas, Origine et Fin sur la poignée | Hauteur bornée par un minimum et un maximum — voir §Configuration. La poignée est celle de `@geoleaf/host-runtime` (`createPanelResizeHandle`), que `panel-resize.ts` adapte à la configuration. Le geste passe par des **Pointer Events**, donc un seul chemin pour les deux entrées ; il était souris-seul jusqu'au 14/08/2026. ⚠️ La poignée porte `touch-action: none` — **sans cette règle CSS le portage serait purement cosmétique** : au doigt le navigateur revendique le glissement vertical comme un défilement et n'émet aucun `pointermove`. Un geste confisqué (`pointercancel`) relâche le curseur et la sélection posés sur le document entier                                                                                                                                                                                                                                                                                                                                  | `panel-resize.ts`                                                                        |
| TB-13 | Formatage localisé des valeurs                                          | Nombres, dates                                                                                            | Suit la langue active ; une date s'écrit en chiffres dans les six langues, **avec son heure quand la valeur en porte une** — la règle des fiches du noyau (`formatDate`) : un minuit sans fuseau est un jour dont l'heure n'est pas connue, `AAAA-MM` s'affiche comme un mois et `AAAA` comme une année, et les exports gardent la valeur brute. Une date **sans heure** (`AAAA-MM-JJ`) s'affiche comme le jour qu'elle nomme, quel que soit le fuseau du lecteur : le moteur la lit comme minuit UTC, elle est donc formatée en UTC — en heure locale, elle se lisait la veille à l'ouest de Greenwich. Une valeur qui porte une heure reste formatée dans le fuseau du lecteur                                                                                                                                                                                                                                                                                                                | `format-value.ts`                                                                        |
| TB-14 | Dix événements de cycle                                                 | Chaque geste                                                                                              | Émis sur le document **et**, si la carte sait le faire, répliqués sur la carte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `table-state.ts` → `fireEvent`                                                           |
| TB-15 | Membrane pour les appelants                                             | Autres plugins                                                                                            | Un seam typé plutôt qu'un accès direct au namespace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `table-seam.ts`                                                                          |
| TB-16 | Recherche plein texte **sur le modèle**                                 | Saisie dans le champ de la barre d'outils                                                                 | Filtre débouncé (300 ms) sur les **valeurs du modèle**, formatées comme la cellule les affiche — donc ce que l'utilisateur lit est ce que la recherche compare. Il restreint l'ensemble visible, que le rendu projette : il survit au défilement, et un compteur « n / total » dit que la vue est un sous-ensemble. Quand la couche déclare `searchFields`, seules ces propriétés sont interrogées                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `panel.ts` → `createSearchInput`, `view-model.ts`                                        |
| TB-17 | Un export KML ou GPX nomme l'entité **pour qui la lit**                 | Export de la sélection ou de la couche, formats `kml` et `gpx`                                            | Le `<name>` de chaque entité est, dans cet ordre : la valeur du champ de titre de la couche (`attributes.titleField`, à défaut `capabilities["feature-info"].titleField`), l'identifiant que la source donne à l'entité, puis « libellé de la couche + rang ». Jamais l'identifiant synthétique du tableau (`__gl_row_12`), qui y sortait jusqu'au 24/12/2026. Le rang est celui de l'entité dans sa couche, sélection comprise. Une seule fonction numérote une couche (`mintFeatureIds`, au compte de synthétiques déjà distribués) pour le modèle et pour l'export de couche ; une sélection, qui est un sous-ensemble, voyage avec les identifiants que ses entités portent déjà. 🛑 **Jusqu'au 01/10/2026, l'export passait l'index du tableau exporté** : sur une couche mixte, ou sur toute sélection, la même entité portait deux rangs. ⚠️ L'export de couche contourne le plafond de lignes : au-delà du plafond, la numérotation continue celle du tableau, elle ne la contredit pas | `feature-id.ts` (`mintFeatureIds`), `export.ts`, `table-state.ts` (`getSelectedEntries`) |
| TB-18 | Alternative textuelle de la carte, au clavier et au lecteur d'écran     | Tabulation, Entrée, Espace, flèches, Échap                                                                | Le tableau porte un `caption` (le nom de la couche, masqué à l'écran puisque le sélecteur l'affiche). Chaque en-tête triable contient un **vrai bouton** ; seul l'en-tête de la colonne triée porte `aria-sort`, et le tri rend le focus au bouton de la même colonne (l'en-tête est reconstruit). Chaque case de ligne est nommée d'après sa ligne (première cellule non vide), la case d'en-tête et le champ de recherche ont leur nom traduit. Au-delà du seuil du défilement virtuel, la table porte `aria-rowcount` et chaque ligne rendue son rang (`aria-rowindex`, l'en-tête étant le rang 1), les intercalaires sont `aria-hidden`. Les menus Export sont des boutons de menu : `aria-haspopup`, `aria-expanded`, focus au premier format, flèches, Origine et Fin, Échap qui rend le focus au déclencheur, Tab qui ferme                                                                                                                                                              | `renderer.ts`, `table-renderer-virtual-scroll.ts`, `export-menu.ts`, `panel.ts`          |
| TB-19 | Un tableau sans ligne **le dit**, et une ligne tient à l'écran à 320 px | Aucune entité, ou une recherche sans résultat ; écran de 480 px ou moins                                  | Une phrase dans un `tfoot`, sous toutes les colonnes (`ui.table.empty`, six langues) : le `tbody` reste celui des lignes. À 320 × 640, la barre d'outils se resserre et le bouton de repli se place à côté du choix de la couche, au lieu d'une rangée à lui : une ligne entière reste visible                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `renderer.ts` (`_emptyNote`), `css/geoleaf-table.css`                                    |

Les tests qui couvrent ces lignes : `packages/plugins/table/src/__tests__/`, plus un scénario
navigateur dédié sous `e2e/`.

---

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Le détail de chaque comportement est dans la ligne de `## Fonctionnalités` citée.

- **Le tableau, alternative textuelle de la carte.** Une ligne activée — Entrée sur la ligne, ou
  double-clic — ouvre la fiche de l'entité par l'accès clavier du core, et le focus revient à la
  ligne à la fermeture (`rowActivated`, §Événements). Chaque ligne de données est une étape de
  tabulation ; le tableau n'a pas de navigation aux flèches. Au-delà du seuil virtuel, la
  reconstruction de la fenêtre rend le focus à la ligne qui l'avait, ou à la même case dans cette
  ligne, sans faire défiler (`table-renderer-virtual-scroll.ts`) : elle le faisait tomber sur la page
  toutes les dix lignes environ, et Tab repartait de la première.
- **Noms et rôles.** Le tableau porte un `caption` ; chaque en-tête triable contient un vrai bouton,
  seul l'en-tête trié porte `aria-sort`, et le tri rend le focus au bouton de sa colonne. Cases à
  cocher nommées d'après leur ligne, recherche nommée ; au-delà du seuil virtuel, `aria-rowcount`
  et `aria-rowindex`. Les menus Export sont des boutons de menu, aux flèches, Échap rendant le focus
  (TB-18).
- **Le panneau.** Région nommée (« Tableau de données »). Ouvert par un bouton, il reçoit le focus, et
  le rend à ce bouton à la fermeture ; ouvert au démarrage (`defaultVisible`), il ne prend le focus à
  personne. Échap le ferme quand le focus est dedans, sauf si un menu Export l'a déjà pris. Fermé, il
  sort de l'ordre de tabulation. Ce comportement vient de `createBottomPanel`
  (`@geoleaf/host-runtime`), qui ferme aussi le tableau quand un autre panneau bas s'ouvre, et
  l'inverse : `hide()` est alors joué en entier, `geoleaf:table:closed` compris.
- **Focus visible.** Le champ de recherche et la liste de couches marquent leur focus par une
  bordure au jeton `--gl-color-focus-ring` (§La police).
- **Langue.** Chaque libellé vient du dictionnaire du paquet (six langues, égalité des clés gardée
  par `src/__tests__/lang-parity.test.ts`) ; les valeurs sont formatées dans la langue de la carte.
- **Défilement horizontal.** Un tableau de données peut défiler de côté à 320 px : c'est un
  contenu à deux dimensions, hors du critère de redistribution. À 768 px et moins, les colonnes
  prennent la place que demande leur en-tête — jamais moins que son mot le plus long, ni que 6rem
  (`table-layout: auto`) — et le tableau défile de côté dans son enveloppe ; les largeurs déclarées
  deviennent des indications (1.2.10 : en disposition fixe, une colonne à 15 % était plus étroite
  qu'un mot, et « Classement » se lisait « Classemen / t »). Les cellules se coupent n'importe où,
  pour que seuls les en-têtes fixent les largeurs : sous le défilement virtuel les lignes vont et
  viennent, et des colonnes dimensionnées sur leur contenu bougeraient en défilant.
- **Hauteur.** Le panneau garde une hauteur minimale (12rem, bornée à la fenêtre) : à une hauteur
  de 40 %, la barre d'outils restait hors de l'écran. Ouvert, le tiroir
  relève l'échelle et le crédit au-dessus de lui, et la barre d'outils de gauche garde sur lui les
  80 px que le core garde sur le bas de la carte : à 12 px, ses derniers boutons les couvraient.
  Ces règles vivent dans la feuille de `@geoleaf/host-runtime` (`bottom-panel.lazy.css`) et lisent la
  hauteur **dessinée**, mesurée ; `--gl-table-panel-height` reste publiée, à la même valeur
  (`bottom-drawer.ts`).
- **Gardes.** `e2e/115-form-plugins-keyboard.spec.ts` (trier et ouvrir une fiche au clavier seul),
  `e2e/112-a11y-surfaces.spec.ts`, `e2e/118-reflow-and-spacing.spec.ts` ;
  `src/__tests__/table-a11y.test.ts`, `row-activation.test.ts`.

---

## Configuration

Bloc `modules.table` d'un profil, lu par `coreConfigGet("modules.table", {})` et fusionné sur les
défauts. Sa colonne « Défaut » est confrontée à la table `DEFAULTS` de `config.ts` par
`doc-capability-config.guard.test.ts` ; la couverture des clés relève de
`scripts/check-config-coverage.cjs` et de l'inventaire.

| Clé                  | Type           | Défaut                                      | Rôle                                                                                                                                            |
| -------------------- | -------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`            | `boolean`      | `true`                                      | Éteint le plugin — ni créneau (garde `gateOnModuleEnabled`, `isAvailable()` du créneau eager), ni panneau, ni construction, même à l'activation |
| `showButton`         | `boolean`      | `true`                                      | La `profileKey` des deux créneaux de barre d'outils                                                                                             |
| `defaultVisible`     | `boolean`      | `false`                                     | `true` → construction **et** ouverture au démarrage ; `false` → construction paresseuse                                                         |
| `pageSize`           | `number`       | —                                           | ⚠️ **Déprécié, sans défaut, lu nulle part** — voir ci-dessous                                                                                   |
| `maxRowsPerLayer`    | `number`       | `30000`                                     | Borne le nombre de lignes retenues par couche. La coupe **avertit l'utilisateur**, une fois par couche et par session ; `0` signifie zéro       |
| `enableExportButton` | `boolean`      | `true`                                      | Affiche les boutons d'export                                                                                                                    |
| `virtualScrolling`   | `boolean`      | —                                           | ⚠️ **Déprécié, sans défaut, lu nulle part** — jumeau de `pageSize`, voir ci-dessous                                                             |
| `defaultHeight`      | `string`       | `"40%"`                                     | Hauteur initiale du tiroir                                                                                                                      |
| `minHeight`          | `string`       | `"20%"`                                     | Borne basse du redimensionnement                                                                                                                |
| `maxHeight`          | `string`       | `"60%"`                                     | Borne haute du redimensionnement                                                                                                                |
| `resizable`          | `boolean`      | `true`                                      | Autorise la poignée                                                                                                                             |
| `exportFormats`      | `string[]`     | `["geojson", "csv", "kml", "gpx", "excel"]` | Formats proposés par les menus d'export, dans cet ordre                                                                                         |
| `csvSeparator`       | `","` ou `";"` | `","`                                       | Séparateur de colonnes de l'export CSV                                                                                                          |
| `csvIncludeGeometry` | `boolean`      | `false`                                     | Ajoute une colonne `__geometry` à l'export CSV                                                                                                  |

Les trois dernières lignes étaient des replis `??` au point de lecture ; elles sont entrées à la
table `DEFAULTS` de `config.ts`. ⚠️ Elles gardent le sens de ces replis : écrites `null` au profil,
elles conservent leur défaut, là où un `null` sur l'une des neuf premières le remplace.
`buildCSV()` appelé sans options et une surcharge passée à `init()` retombent sur la même table.

🛑 **Un export ne porte que de la donnée (1.2.10)** — les cellules et les coordonnées viennent
d'une source, et le fichier s'ouvre ailleurs (`export.ts`) :

- **Tous les formats** : les propriétés que le produit pose pour lui-même (`symbolId`,
  `_syncStatus`, `_topoObjectName`, `_realtime…`) ne sortent pas : personne ne les a saisies.
  ⚠️ Une source qui porterait elle-même une propriété de ce nom la verrait écartée aussi.
- **CSV** : une cellule, ou un nom de colonne, qui commence par `=`, `+`, `-`, `@`, une tabulation
  ou un retour chariot est écrite derrière une apostrophe, qu'un tableur lit comme « ceci est du
  texte ». ⚠️ Un **nombre** garde son signe intact (`-5`, `+3.2`, `-0,75`, `-1.5e-3`) : le préfixer
  en ferait du texte. Un numéro de téléphone `+33 6 12…` n'est pas un nombre, il est préfixé. Une
  cellule qui contient un retour chariot est mise entre guillemets.
- **KML** : les attributs vont dans la description en section CDATA ; un `]]>` qui la fermerait
  est découpé sur deux sections. Un polygone, seul ou dans un `MultiPolygon`, garde ses trous.
- **KML et GPX** : seule une position dont la longitude et la latitude sont des nombres finis est
  écrite (une chaîne qui écrit un nombre est acceptée). Une position qui n'en est pas une est
  omise ; un point sans position valide n'écrit ni géométrie en KML ni `wpt` en GPX ; une altitude
  non numérique est omise, la position gardée.
- **Excel** : rien à changer — chaque cellule de texte est une chaîne en ligne, jamais une formule.

⚠️ **`pageSize` n'a plus de défaut, il est `@deprecated`, et il n'est toujours lu nulle part.**

```bash
grep -rn "pageSize" packages/plugins/table/src/ | grep -v __tests__
```

**Les occurrences restantes sont toutes dans `types.ts`** : la déclaration du champ, et la prose
de son propre `@deprecated`. Aucun site de lecture, et plus une ligne dans `config.ts` — le défaut
a été retiré le 28/07/2026 parce qu'il matérialisait une valeur que rien ne consomme. Le champ,
lui, est **conservé et marqué** plutôt que supprimé : le type est publié, le retirer casserait la
compilation d'un intégrateur qui l'a écrit, tandis que le déprécier le lui **dit** — ce que son
silence d'avant ne faisait pas. ⚠️ **Cette fiche a écrit « aucun effet et aucun avertissement »
jusqu'au 01/09/2026** : la première moitié reste vraie, la seconde a cessé de l'être le jour même
où la fiche a été écrite. Rien n'en subsiste au registre, la ligne y étant soldée puis purgée.

🛑 **`virtualScrolling` était dans le même cas, et il est clos de la même façon depuis la tâche
2.7 (ANO-039).** La bascule en rendu virtuel se décide sur le seuil `VIRTUAL_THRESHOLD`
(`table-renderer-virtual-scroll.ts`), lu par `renderer.ts` — **jamais sur la clé de profil**.
L'éteindre n'éteint rien.

Il a donc quitté `DEFAULTS` **et les profils livrés** — `profiles/_reference` le déclarait à
`false` pendant que la virtualisation tournait, ce qui était un profil qui ment — mais il **reste
dans le type publié, marqué `@deprecated`**, pour le motif déjà écrit sur son jumeau : supprimer un
membre d'un type publié casse la compilation d'un intégrateur qui l'a écrit, tandis que le
déprécier le lui dit. Il n'a pas sa place dans `DEPRECATIONS.json` — une clé sans effet n'a aucun
remplaçant, donc ce n'est pas une dépréciation au sens de la politique ; il est exempté **nommément**
dans `CC-10` (`scripts/verify-consumer-contract.cjs`), avec son motif.

```bash
grep -rn "virtualScrolling" packages/plugins/table/src/ | grep -v __tests__
```

⚠️ **Fermé par la PAROLE, pas par le câblage**, et c'est délibéré : rendre la clé effective
imposerait, pour la tenir, un second plafond contre le cas `false` sur 30 000 lignes — c'est-à-dire
réintroduire ce que le seuil règle déjà.

### Binding par couche — `layer.config.table.*`

Lu par le seam `GeoLeaf.GeoJSON`. Le schéma de référence est `profiles/schemas/layer-config.schema.json`, et il **ne recouvre pas ce que le plugin lit** — il ferme le bloc (`additionalProperties: false`) dans les deux sens :

- `columns[].type` est **lu par `renderer.ts`** (il pilote `formatValue` et l'alignement des nombres), **par le tri** depuis 1.2.10 (`view-model.ts` → `sort.ts` : une colonne `number` trie ses chaînes numériques en nombres), et **admis par le schéma depuis le 02/12/2026** (`string`, `number`, `date`) : il le refusait, et aucun profil ne pouvait demander un nombre ou une date formatés ;
- `searchFields` **est lu** — il était admis par le schéma et lu par personne, pendant que le guide d'intégration promettait que « seules ces propriétés sont interrogées ». Deux formes circulent dans les docs publiées de ce dépôt, `["properties.nom"]` et `["nom"]` ; **les deux sont acceptées**, un chemin non résolu étant réessayé sous `properties.` — sans quoi il aurait fallu rendre l'une des deux docs fausse ; depuis 1.2.7, le `field` d'une colonne et celui du tri sont lus de la même façon (une colonne `"nom"` affichait « — » sur toutes les lignes) ;
- le libellé du sélecteur ne vient pas d'ici mais de `layer.label`, puis de `layer.config.title` — **hors du bloc `table`**.

L'écart se re-mesure, il ne se recopie pas :

```bash
grep -rn "col\." packages/plugins/table/src/renderer.ts
node -e "const s=require('./profiles/schemas/layer-config.schema.json'); console.log(JSON.stringify(s.properties.table,null,1))"
```

| Clé            | Type      | Rôle                                                                                                                   |
| -------------- | --------- | ---------------------------------------------------------------------------------------------------------------------- |
| `enabled`      | `boolean` | La couche apparaît dans le sélecteur **si et seulement si la valeur est vraie** — absente, la couche est exclue        |
| `searchFields` | `array`   | Propriétés interrogées par la recherche. Absent ou vide → toutes les colonnes. Les deux formes publiées sont acceptées |
| `columns`      | `array`   | Colonnes : champ, libellé, largeur, triabilité, type                                                                   |
| `defaultSort`  | `object`  | Champ et sens du tri initial                                                                                           |

---

## Contrat exposé

### API publique — `GeoLeaf.Table`

Construite par `public-api.ts` → `buildPublicApi()`. Chaque membre délègue au module d'API ; la
façade ne porte aucune logique, ce que la gate de pureté des façades vérifie.

| Groupe        | Membres                                                                 |
| ------------- | ----------------------------------------------------------------------- |
| Visibilité    | `show()` · `hide()` · `toggle()` · `open()` · `isOpen()`                |
| Contenu       | `setLayer(layerId)` · `refresh()` · `sortByField(field)`                |
| Sélection     | `setSelection(ids, add?)` · `getSelectedIds()` · `clearSelection()`     |
| Actions carte | `zoomToSelection()` · `highlightSelection(active)`                      |
| Export        | `exportSelection(format?, options?)` · `exportLayer(format?, options?)` |

⚠️ **`open()` appelle `toggle()`.** Son nom promet une ouverture ; il bascule. Sur un panneau déjà
ouvert, il **ferme**. C'est le membre que câble l'action de barre d'outils, donc le comportement
attendu au clic — mais un intégrateur qui appelle `GeoLeaf.Table.open()` pour garantir un état
ouvert n'obtient pas ce qu'il demande.

✅ **`isOpen()` rend ce défaut CONTOURNABLE** (13/08/2026) :
`if (!GeoLeaf.Table.isOpen()) GeoLeaf.Table.open()`. Avant elle, l'intégrateur ne pouvait pas
tester l'état avant d'appeler, donc pas contourner du tout — c'est ce trou-là qui se ferme, et
non le comportement d'`open()`, qu'on ne corrige pas silencieusement.

🛑 **Rien de mécanique ne garde cette table, ni le membre qu'elle décrit.** Le garde de cette
fiche ne lit que `## Manifeste d'enregistrement` ; `Table` n'est pas dans `EXPECTED_FACADE_KEYS`,
donc le golden master post-boot ne le voit pas ; et `CC-03` dérive son périmètre d'un manifeste
hors dépôt, absent d'un clone. Le seul filet réel est `src/__tests__/entry.test.ts`, dont la
liste des 15 membres est écrite à la main — pas un instantané, pour que `vitest -u` ne puisse
pas tamponner une régression de surface.

### Événements

Dix, tous préfixés `geoleaf:table:`, émis sur le document **et** répliqués sur la carte quand
celle-ci expose de quoi le faire.

| Événement                         | Émis par                              |
| --------------------------------- | ------------------------------------- |
| `opened` · `closed`               | `show` / `hide` / `toggle`            |
| `layerChanged`                    | `setLayer`, et le sélecteur de couche |
| `sortChanged`                     | `sortByField`                         |
| `selectionChanged`                | Chaque modification de la sélection   |
| `zoomToSelection`                 | L'action de cadrage                   |
| `highlightSelection`              | La bascule de surbrillance            |
| `exportSelection` · `exportLayer` | Les deux chemins d'export             |
| `rowActivated`                    | Double-clic sur une ligne, ou Entrée  |

**`rowActivated` nomme une intention, pas un geste** (`src/row-activation.ts`) : la ligne a été
activée. **Le tableau ouvre la fiche de l'entité** par l'accès clavier à la carte du cœur
(`getMapAccess().openFeature`, seam de `@geoleaf/host-runtime`), le focus revenant à la ligne à la
fermeture de la fiche, **puis émet l'événement** dans tous les cas : c'est ce qui fait du tableau
une alternative à la carte. Sans la capacité `map-access` (absente du bundle ou éteinte par le
profil), rien ne s'ouvre, l'événement seul part, et la console le dit une fois. Charge :
`{ layerId, featureId, properties }`, sans nœud DOM. `featureId` est l'identifiant de ligne, celui
de `selectedIds` — donc une chaîne, **synthétique quand l'entité n'a pas d'identifiant** ;
`properties` est la copie superficielle des propriétés **complètes** de l'entité, pas des seules
colonnes affichées.

- **Deux déclencheurs** : le double-clic, et Entrée quand la ligne **elle-même** a le focus. Chaque
  ligne de données porte `tabindex="0"`. Ni la cellule de la case à cocher, ni l'en-tête de tri
  n'activent. 🛑 **L'Entrée qui active est consommée** (`preventDefault`) : la fiche prend le focus
  pendant le `keydown` — le panneau latéral sur sa croix de fermeture —, et l'action par défaut de
  la touche pressait ensuite ce bouton. Le panneau se refermait en s'ouvrant (vu au 05/12/2026 sur
  une entité hors des limites de la carte, que `openFeature` ouvre dans le panneau).
- 🛑 **Le double-clic rend la sélection telle qu'il l'a trouvée.** Un double-clic est deux clics, et
  un clic de ligne bascule la sélection : laissé à lui-même, le geste **détruisait une sélection
  multiple** (le premier clic la remplace par la ligne, le second la vide). Retarder chaque clic
  pour savoir s'il en vient un second aurait ralenti tout le tableau ; le premier clic agit donc
  aussitôt, le second est ignoré (`event.detail > 1`), et l'activation rétablit la sélection **et
  l'ancre de plage** d'avant le premier clic. ⚠️ Conséquence visible : **deux `selectionChanged`**
  encadrent un double-clic — la bascule, puis la restauration, qui porte la sélection initiale.
  Entrée n'en émet aucun.
- **Deux écouteurs délégués sur le `tbody`, aucun sur les lignes** : la fenêtre virtuelle recrée ses
  lignes à chaque défilement, un écouteur délégué les suit sans le savoir. Ils partent par le
  registre commun (`event-cleanups.ts`), avant un re-rendu et à la destruction.
- 🛑 **La sélection passe par le même chemin, et ce n'est pas un choix de style** : le clic de ligne
  et le `change` de la case sont deux écouteurs délégués de plus sur le `tbody` (`renderer.ts`). Tant
  qu'ils étaient posés par ligne, chaque ligne recréée poussait deux fonctions de retrait dans le
  registre, qui n'est vidé qu'au rendu suivant : toute ligne défilée restait vivante, détachée,
  retenue par son propre retrait. Mesuré dans Chromium sur 30 000 lignes, après 2 000 événements de
  défilement : 98 122 lignes vivantes pour 52 au document, aucun écouteur retiré, un tas passé de 31
  à 58 Mo. **Une ligne ne porte plus aucun écouteur** ; le registre ne reçoit qu'un nombre fixe
  d'entrées par rendu.
- ⚠️ **Le focus ne survit pas au défilement virtuel** : la ligne focalisée est recréée. Le tableau
  n'a pas de navigation aux flèches.

✅ **Les dix sont TYPÉS** dans `contracts/event-bus.contract.ts` du core (seam `table`) — neuf depuis
le Contrat inverse du 13/08/2026, `rowActivated` dès sa naissance. L'émission est vérifiée contre la map : `fireEvent`
(`src/table-state.ts`) est générique sur `GeoLeafEventMap`, et son union de noms se **dérive** de
la map au lieu d'en être une seconde copie.

⚠️ **Cette ligne disait « Aucun de ces neuf n'est typé […] C'est le régime normal des événements de
plugin »**, et les deux moitiés méritent d'être corrigées ensemble. Le typage n'était pas l'enjeu :
`fireEvent` composait son nom à l'exécution (`"geoleaf:" + eventName`), donc **aucun littéral
complet n'existait en source** et les gates d'événements du dépôt — qui relèvent des littéraux sur
l'AST — étaient structurellement aveugles aux neuf. Ce n'était donc pas un « régime normal » mais un
angle mort, et il a coûté : `geoleaf:table:opened` et `:closed` ont été classés « cassés » dans le
manifeste du consommateur aval jusqu'à sa v1.4.0, **alors qu'ils étaient émis ET écoutés**. Le
précédent inverse existait déjà — les neuf `geoleaf:editor:*` sont typés.

### Écoutés

**Les abonnements tiennent sur DEUX bus distincts** — et c'est la distinction qui compte : un abonnement
posé sur le mauvais bus est indiscernable d'un abonnement absent. La liste se re-dérive :

```bash
grep -rn 'addEventListener("geoleaf:\|\.on("geoleaf:' packages/plugins/table/src/ | grep -v __tests__
```

Ce grep ne voit pas `geoleaf:toolbar:action` : le greffon l'écoute par `onToolbarAction` de
`@geoleaf/host-runtime`, sur `document`, et ne nomme plus l'évènement.

| Événement                            | Bus        | Où               | Effet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------ | ---------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf:map:ready`                  | `document` | `lifecycle.ts`   | Construit **seulement** si `defaultVisible`                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `geoleaf:toolbar:action`             | `document` | `entry.ts`       | Filtré sur `table` — construit puis bascule                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `geoleaf:filters:applied`            | `document` | `table-layer.ts` | Recharge les lignes de la couche active : celles que le filtre a gardées (`GeoLeaf.Layers.getVisibleSubset`), toutes quand rien n'est filtré ou sur un core sans ce lecteur ; l'export de la couche entière reste la couche entière                                                                                                                                                                                                                                                                                       |
| `geoleaf:layer:updated`              | `document` | `table-layer.ts` | Recharge les lignes si c'est la couche affichée, après 150 ms de silence **et au plus tard 500 ms après la première écriture d'une rafale** — un flux écrivant plus vite que la temporisation laissait le tableau figé tant qu'il durait (1.1.1 ; core 3.12.0) — une création, une édition ou une suppression n'atteignait pas le tableau ouvert. Depuis le core 3.15.0 l'événement part aussi d'une collection réécrite hors de `GeoLeaf.Layers` (tic temps réel, rafraîchissement OGC), sans changement dans ce greffon |
| `geoleaf:theme:applied`              | `document` | `table-layer.ts` | Rafraîchit le sélecteur (débouncé)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `geoleaf:geojson:layers-loaded`      | carte      | `table-layer.ts` | Rafraîchit le sélecteur (débouncé)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `geoleaf:geojson:visibility-changed` | carte      | `table-layer.ts` | Recharge, ou retombe sur une autre couche visible                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

🛑 **Le troisième était mort DEUX FOIS jusqu'au 25/08/2026, et une seule des deux corrections
n'aurait rien réparé.** Il s'abonnait à `geoleaf:filters:changed` — un nom qu'aucun émetteur ne
porte — **et** sur le bus de la carte, alors que le vrai `geoleaf:filters:applied` sort par
`dispatchGeoLeafEvent()`, donc sur `document`. Conséquence utilisateur : la table ne se
rafraîchissait **jamais** à l'application d'un filtre, et les lignes affichées contredisaient la
carte.

---

## Décisions de conception

| Décision                                                                                 | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Alternative écartée                                                      |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **Construction paresseuse par défaut**                                                   | Le panneau est coûteux et minoritairement ouvert. Le construire au démarrage aurait pesé sur le chemin le plus sensible pour une surface souvent jamais vue                                                                                                                                                                                                                                                                                                                                                                   | Construire au démarrage                                                  |
| **Défilement virtuel plutôt que pagination**                                             | Une table cartographique se parcourt en continu, pas page par page — et la sélection doit pouvoir traverser tout le jeu                                                                                                                                                                                                                                                                                                                                                                                                       | Une pagination classique                                                 |
| **Un seul résolveur d'identifiant d'entité**                                             | Le nom du repère exporté, l'attribut DOM et la table de correspondance de sélection doivent désigner la **même** entité. Trois résolutions auraient divergé                                                                                                                                                                                                                                                                                                                                                                   | Une résolution par site                                                  |
| **Le moteur de classeur est chargé à la demande**                                        | La majorité des exports sont textuels. Embarquer l'écriture de classeur aurait pesé sur tous pour servir une minorité                                                                                                                                                                                                                                                                                                                                                                                                         | L'inclure au paquet                                                      |
| **Onglet de bureau en variante « onglet »**                                              | La table **remplace** un onglet autrefois interne au core ; une icône en bas aurait déplacé un repère visuel acquis                                                                                                                                                                                                                                                                                                                                                                                                           | Le créneau d'icône standard                                              |
| **Deux chemins d'export distincts**                                                      | Exporter la sélection et exporter la couche ne se replient pas l'un sur l'autre — et leurs deux événements portent des charges utiles différentes                                                                                                                                                                                                                                                                                                                                                                             | Un export unique paramétré                                               |
| **Un seam plutôt qu'un accès au namespace**                                              | Les appelants n'ont pas à connaître le cycle de vie du panneau ni à toucher au global                                                                                                                                                                                                                                                                                                                                                                                                                                         | Lire `GeoLeaf.Table` directement                                         |
| **Aucune entrée `al` au dictionnaire**                                                   | Le core aliase déjà `al` vers `de` ; une septième entrée aurait été une copie à maintenir                                                                                                                                                                                                                                                                                                                                                                                                                                     | Une entrée dédiée                                                        |
| **Niveau d'empilement par jeton, sous les modales**                                      | Le panneau est `position: fixed` et vit dans la page de l'hôte : à 1100, il passait au-dessus des fenêtres modales courantes (1050) et cachait le bas d'une fiche ouverte depuis une ligne. Il lit `--gl-z-table-panel`, par défaut `--gl-z-panel` (1040) du core ; son menu d'export, `--gl-z-table-panel-overlay` (1045)                                                                                                                                                                                                    | Un niveau fixe, à négocier par `!important` côté hôte                    |
| **L'écrivain de classeur est un morceau à part, et la barre tient au téléphone** (1.2.3) | `inlineDynamicImports` repliait l'`import()` de l'export Excel dans l'entrée : toute page qui chargeait le tableau payait un écrivain de classeur que peu demandent, alors que TB-10 le disait chargé à la demande. La sortie est découpée comme celle d'`editor`. Au téléphone, la barre d'outils passe à la ligne (la règle de base, en `!important`, la faisait défiler sans indice et poussait la fermeture hors écran) ; les cases font 24 px sous un pointeur grossier ; le bouton de surbrillance porte `aria-pressed` | Corriger la fiche plutôt que le build : TB-10 décrit le bon comportement |

---

## Dépendances et frontières

**Aucune dépendance de production : le paquet n'a plus de bloc `dependencies`.** `@geoleaf/core`
l'a quitté pour rejoindre `maplibre-gl` en dépendance **pair** — les deux sont hors paquet, et
c'est l'hôte qui fournit le core, ce qui interdit qu'un intégrateur en installe deux copies.
`@geoleaf/host-runtime` est une dépendance de **développement** — elle est regroupée à la
construction, jamais installée chez l'intégrateur. Les trois blocs se lisent au fichier :

```bash
node -e "const p=require('./packages/plugins/table/package.json'); console.log({dependencies: p.dependencies, peerDependencies: p.peerDependencies, devDependencies: Object.keys(p.devDependencies)})"
```

**Aucune dépendance vers un autre plugin**, ce que le manifeste dit correctement.

**Ce que le plugin lit sur le namespace** — `GeoLeaf.Table` (le sien), `GeoLeaf.GeoJSON`,
`GeoLeaf.Config`, `GeoLeaf.Log`, `GeoLeaf.I18n`, et `GeoLeaf.Layers` pour savoir quelles couches
sont peintes (`isVisible`). 🔻 **Ce dernier était `GeoLeaf._LayerVisibilityManager` jusqu'au
04/09/2026** : un paquet publié atteignait une clé `_`-préfixée du core, c'est-à-dire une surface
sans promesse de stabilité dans un sens comme dans l'autre — le core pouvait la remanier sans le
savoir, et le plugin en dépendait sans que rien ne le dise. La lecture passe désormais par la
couture publique. Deux sites de source, `panel.ts` et `table-layer.ts` ; les deux gardent leur
repli distinct sur `_visibility` — `panel.ts` conclut « visible » quand rien ne répond,
`table-layer.ts` conclut « masquée », et cette asymétrie est délibérée, pas un oubli.

```bash
grep -rn "_g.GeoLeaf\.\|globalThis.GeoLeaf\." packages/plugins/table/src --include=*.ts | grep -v __tests__
```

⚠️ **`README.md` n'est PAS dans `files[]`** — il n'est donc pas dans l'archive npm. ⚠️ Cette ligne
citait `addpoi` comme compagnon d'infortune : **ce paquet n'existe plus**, il a fusionné dans
`editor` le 05/08/2026. Et le cas n'est pas la minorité qu'elle laissait entendre — il est
**majoritaire** parmi les plugins. La liste se mesure, elle ne se recopie pas :

```bash
grep -L '"README.md"' packages/plugins/*/package.json
```

L'écart n'est toujours pas tranché ; il est relevé ici pour qu'il le soit une fois, et pour tous.

---

## Écarts au CDC source

Le CDC `CDC_plugin-table.md` (v1.5.0, 23/07/2026) a été **consommé** en écrivant cette fiche, puis
**supprimé** du dossier de tri — ligne au §Journal des décisions de
la refonte documentaire V3.

**C'est le CDC le mieux tenu des quatre de ce lot** : sa table de configuration est exacte clé par
clé, défaut par défaut ; sa table d'événements liste les neuf, correctement attribués ; et sa section
licence dit **MIT sur le registre public**, ce qui est vrai depuis la bascule.

| Énoncé du CDC                                                        | Ce que dit le code                                                                                                                                                                      |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §2.6 — le rendu vit dans `table-renderer-utils.ts`                   | **Le fichier n'existe pas.** Le rendu est réparti entre `renderer.ts` et `table-renderer-virtual-scroll.ts`                                                                             |
| §2.5 — `pageSize` « ⚠️ orphelin runtime (ANO-038) »                  | ✅ **L'orphelin subsiste** (aucun site de lecture) mais la ligne est **soldée** : défaut retiré de `config.ts`, champ `@deprecated` dans `types.ts` (28/07/2026). Plus rien au registre |
| §2.5 — `virtualScrolling` « ne pagine pas par `pageSize` » (ANO-039) | ✅ **Vrai**, et c'est le corollaire du précédent : il n'y a pas de pagination du tout                                                                                                   |
| §2.5, §2.9 — configuration, binding de couche, neuf événements       | ✅ **Vérifiés exacts**, clé par clé et ligne par ligne                                                                                                                                  |

⚠️ **Ce que le CDC ne dit pas, et que la fiche ajoute** : le `label` du manifeste vaut `table`, et
`open()` bascule au lieu d'ouvrir. Les deux sont au même registre.

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le motif du passage du core au plugin
(migration cassante), le parcours utilisateur, et les alternatives écartées de la table §Décisions.
