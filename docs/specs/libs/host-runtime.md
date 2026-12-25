---
type: spec-lib
title: host-runtime — l'accès typé au namespace, et les seams que les plugins partagent
lib_id: host-runtime
package: "@geoleaf/host-runtime"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: cff12675d
date: 25 décembre 2026
---

# host-runtime — l'accès typé au namespace, et les seams que les plugins partagent

**Type :** bibliothèque partagée **interne** · **Paquet :** `@geoleaf/host-runtime` ·
**Code :** `packages/libs/host-runtime/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (97de900f1).** Fusion de deux branches : elle réunit, sans rien y ajouter, les changements décrits aux deux notes suivantes.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (372b41359).** `followTooltip()` replace l'infobulle affichée quand son menu bouge. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (a468e01be).** Commentaire seulement : l'adresse citée en exemple nomme un profil livré. Aucun comportement ne change. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (b2c46b8ef).** `2b0512171` : TSDoc de `createShapesIcon` — les noms d'attributs n'y sont pas vérifiés, à la différence du core. `02ff9f39f` : `GeoLeafHost.Sync` nomme `isWriteOriginAllowed`, type seul. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (f8d520e55).** `f8d520e55` : la bibliothèque sort un fichier par module ; la carte `exports` ne change pas, aucun sous-chemin ne s'ouvre. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fusion de main).** `9a94909a1` est une fusion : elle réunit, sans rien y ajouter, les commits des deux branches, chacun déjà couvert par une estampille ci-dessous. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (cbdee049d).** La couture utilitaire exporte `createShapesIcon` et le type `SvgShape` ; `createSVGIcon` accepte une taille `null`. Copie du cœur ré-épinglée. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Un export de plus : `errorMessage`, copie du lecteur du core tenue égale par un test de parité. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre — host-runtime 1.4.0.** `db9ec16f4` : deux gardes exportés, `isUnknownArray` et `isUnknownRecord` (§ surface, ligne « Gardes d'inconnu »). `8c2c00c91` : `coreConfigGet` rend son repli pour une clé posée à `null`, comme pour une clé absente, et se déclare en deux surcharges — `T` avec repli, `T | undefined` sans, jamais `null` ; la copie du core (`capabilities/offline/config-seam.ts`) porte le même changement, couture ré-épinglée. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (chargeur de couche) — host-runtime 1.4.0.** `ceac57040`, ramené par la fusion `6ca054037` : le type de `registerLayerLoader` accepte un chargeur qui rend ses entités (`{ data }`) en plus de l'identifiant d'une couche qu'il a dessinée. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre — host-runtime 1.4.0.** `6a3dabb82` : `findLine` retrouve une ligne dont la Feature porte un `id` à la racine, sans `properties.id` (§ La ligne derrière une entité cliquée). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre** — `5fac634b7` ne touche du sujet que des commentaires : les citations de suites de test passées de `.js` à `.ts`, dans une suite du paquet. Le code ne change pas.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (recette finale, host-runtime 1.4.0).** `f7cc3010f` : `sewLine` remet bout à bout des morceaux en désordre, `findLine` lit une collection. `89103ff66` : `target.properties` départage deux lignes sans identifiant (§ La ligne derrière une entité cliquée). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (revue, host-runtime 1.4.0).** `bee811ca0` : un panneau ouvert à la place d'un autre rend le focus à ce qui avait ouvert ce dernier ; l'échelle et la barre d'outils gardent le dégagement du crédit au-dessus du panneau.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre — host-runtime 1.4.0.** `4b857246f` : la ligne derrière une entité cliquée (§ du même nom). `483f98b4d` : la raison d'une fermeture demandée et le mode immersif (§Le panneau du bas de l'écran). `3e29f5e56` : une assertion de type retirée, comportement inchangé. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre** — host-runtime 1.4.0. `c1ce873cd` : `createBottomPanel` et `createPanelResizeHandle`, extraits du tableau, et leur feuille (§Le panneau du bas de l'écran). `4833de117` : le panneau s'arrête sous le mouvement réduit. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre** — host-runtime 1.3.0. `5354098d3` : `onToolbarAction` et le type `ToolbarActionDetail` (§`onToolbarAction`), adoptés par les dix greffons à créneau et le modèle. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 10/12/2026 couvre** — host-runtime 1.2.0. `f59ffa03d` : un registre partagé sur `document` (`Symbol.for("geoleaf.host-runtime.focus-traps")`) empile les pièges actifs ; seul celui du dessus répond à Tab et à Échap, et un événement déjà pris est ignoré par les autres copies inlinées (§Seul le piège du dessus répond). `e7a4c6bce` : ce registre se lit par une garde de type au lieu d'un transtypage, sans changement de comportement. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre.** `ed1ea0100` : `createSVGIcon` pose `aria-hidden="true"` et `focusable="false"`, comme celui du core (RGAA 1.2.4) ; TSDoc mise à jour.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Cette fiche n'a PAS de CDC source.** C'est la seule fiche du §2.4 écrite **entièrement depuis
> le code**, parce que ce paquet est né d'une consolidation et non d'une spécification. (Le corpus se
> dénombre à la commande — `ls docs/specs/plugins/` et ses voisins —, jamais en prose : le nombre qui
> était écrit ici avait déjà divergé.)
>
> 🛑 **« Aucune gate documentaire ne la lit » est FAUX depuis le 11/08/2026.** Les deux gardes de
> CONTENU du §2.4 visent bien les seules capacités et les plugins, mais **deux gates de FORME lisent
> cette fiche** : `SPECS-PATHS` (`npm run check:specs-paths`, moteur
> `scripts/audit-report-freshness.cjs`) juge que chaque chemin qu'elle cite résout, et `SPECS-FRESH`
> (`scripts/check-specs-verified-against.cjs`) juge son `verifie_contre` — et elle n'y est **pas**
> gelée : ce gel est vide, donc tout commit sur `packages/libs/host-runtime/` qui ne relève pas
> `verifie_contre` fait rougir la fiche (la phrase qui la disait gelée était fausse, corrigée le
> 03/12/2026). ⚠️ Aucune des deux ne juge la VÉRACITÉ d'une phrase, et `SPECS-PATHS` ne voit
> même pas un nom de fichier cité **sans `/`** : la véracité repose donc toujours sur la relecture.

> ⚠️ **`private: true` — ce paquet n'est JAMAIS publié sur npm.** Il n'a pas de `publishConfig`. Il
> est **regroupé à la construction** dans chacun des paquets qui l'utilisent, et se déclare donc en
> dépendance de **développement**, jamais d'exécution.

---

## Périmètre

### Ce que la bibliothèque fait

Elle donne aux plugins **un** accesseur typé vers le namespace global que le core assemble au
démarrage, **une** forme partagée de ce namespace, et les utilitaires qu'ils avaient tous
réimplémentés chacun de son côté : journalisation, notifications, libellés, accès à la carte native,
fabrication d'éléments, **la plomberie d'interface partagée** (adoption de feuille, glissement
souris et tactile, infobulles, ancrage de sous-menu flottant, coquille de modale, boîte de
confirmation, piège de focus, panneau du bas de l'écran), **le socle d'accessibilité** que chaque surface partage (annonceur,
bouton occupé, liste réordonnable, panneau d'outils au clavier) et des primitives HTTP.

### Ce qu'elle ne fait pas

- **Elle n'importe RIEN de `@geoleaf/core` — pas même un type.** C'est un **contrat de paquet**,
  écrit comme tel dans son en-tête, et il est porteur : importer le core y tirerait le core entier —
  effets de bord de démarrage compris, non élaguables — dans **chaque** paquet de plugin.
- **Elle ne remplace pas le namespace.** Elle le **lit**. Si le core n'est pas là, l'accesseur rend
  `undefined` plutôt que d'échouer.
- **Elle n'est pas un plugin** : ni `entry.ts`, ni enregistrement, ni montage.
- **Elle ne prétend pas typer le namespace complètement.** La forme est **délibérément permissive**.

---

## Surface publique

Exportée par `src/index.ts`. Trois familles, plus les primitives HTTP.

| Famille                   | Exports                                                                                                                                                                                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Accès à l'hôte**        | `getGeoLeaf()` · `ensureGeoLeaf()` · `coreConfigGet(...)` · types `GeoLeafHost`, `HostMapAdapter`, `HostDeclaredStyleIds`, `PluginRegisterOptions`                                                                                                                                                                                             |
| **Seam notifications**    | `getUINotifications()` · type `UINotificationsSeam`                                                                                                                                                                                                                                                                                            |
| **Seam GPS**              | `isGeolocationEnabled()` · `isGeolocationActive()` · `isGeolocationWatching()` · `readUserPosition()` · `requestUserPosition(...)` · types `UserPosition`, `GeolocationSeam`                                                                                                                                                                   |
| **Seam capacités**        | `capabilityAvailability(id)` · `isCapabilityOn(id)` · `warnCapabilityMissing(plugin, capability)` · type `CapabilityAvailability` — lit `GeoLeaf.Introspection.getCapabilityStatus()` (embarquée ET allumée, dépendances comprises) ; avant le boot, ou sans introspection, la réponse est `"unknown"` et `isCapabilityOn` répond vrai (1.2.0) |
| **Seam journalisation**   | `Log`                                                                                                                                                                                                                                                                                                                                          |
| **Seam i18n**             | `tLabel(...)` · `getActiveLang()`                                                                                                                                                                                                                                                                                                              |
| **Seam utilitaires core** | `getNestedValue(...)` · `createSVGIcon(...)` · `createShapesIcon(...)` · `clearElementFast(...)` · types `IconOptions`, `SvgShape`                                                                                                                                                                                                             |
| **Gardes d'inconnu**      | `errorMessage(error)` (le texte de ce qu'un `catch` a reçu, quelle qu'en soit la forme) · `isUnknownArray(value)` · `isUnknownRecord(value)` — rétrécissent un `unknown` vers `unknown[]` et `Record<string, unknown>`, là où `Array.isArray` rend `any[]` ; chaque entrée reste à vérifier                                                    |
| **Seam carte**            | `getNativeMap()` · `warnNoCore(...)` · `declareOwnedStyleIds(...)` · `enterExclusiveMode(...)` · `exitExclusiveMode(...)` · `isExclusiveMode(...)`                                                                                                                                                                                             |
| **Seam cycle de vie**     | `registerPluginModule(...)` · type `PluginModule`                                                                                                                                                                                                                                                                                              |
| **Seam barre d'outils**   | `onToolbarAction(actions, handler)` · type `ToolbarActionDetail` — l'écoute de l'action de barre d'outils d'un greffon, désabonnement rendu (1.3.0)                                                                                                                                                                                            |
| **Seam DOM**              | `createEl(...)` · `applyStyleText(...)`                                                                                                                                                                                                                                                                                                        |
| **Téléchargement**        | `downloadBlob(...)`                                                                                                                                                                                                                                                                                                                            |
| **Adresses du profil**    | `readProfilesBasePath()` · `resolveProfileDataPath(...)` · `isAbsoluteHttpUrl(...)` — la copie des greffons de la règle du core (`utils/general/profiles-base-path.ts`, non publié par le core) : base lue sans slash final, URL absolue laissée telle quelle ; tenue égale à l'original par `profile-urls.parity.test.ts`                     |
| **Interface partagée**    | `adoptStylesheet(...)` · `wireDrag(...)` · `wireTouchDrag(...)` · `wireTooltips(...)` · `showTooltip(...)` · `hideTooltip(...)` · `refreshTooltip(...)` · `positionMenuNear(...)` + type `MenuPositionOptions` · `coveredInsets(...)` · `paddingClearOf(...)` + type `Insets`                                                                  |
| **Surfaces modales**      | `createModalShell(...)` · `chooseDialog(...)` · `confirmDialog(...)` · `createFocusTrap(...)` + types `ModalShell`, `ModalShellOptions`, `ModalParts`, `ChooseDialogOptions`, `DialogChoice`, `ConfirmDialogOptions`                                                                                                                           |
| **Panneau bas**           | `createBottomPanel(...)` · `createPanelResizeHandle(...)` + types `BottomPanel`, `BottomPanelOptions`, `PanelResizeHandle`, `PanelResizeOptions` (1.4.0)                                                                                                                                                                                       |
| **Accessibilité**         | `announce(...)` · `ensureLiveRegions()` · `LIVE_REGION_IDS` · `setBusy(...)` · `holdButton(...)` · `createReorderableList(...)` · `wireFloatingPanel(...)` · `resolveRovingIndex(...)` + types `AnnounceOptions`, `Politeness`, `ReorderableList`, `ReorderableListOptions`, `ReorderableRow`, `FloatingPanel`, `FloatingPanelOptions`         |
| **HTTP**                  | `jsonHeaders(...)` · `bearer(...)` · `fetchWithTimeout(...)` · `parseJsonBody(...)` · `isSameOrigin(...)` · `HttpFetchError` + deux types                                                                                                                                                                                                      |

⚠️ **Deux fonctions de glissement ne sont PAS ré-exportées** par l'entrée, bien qu'exportées par leur
module : la lecture et l'application du décalage. ⚠️ **Elles ne sont PAS « atteignables par
sous-chemin »**, ce que cette ligne a affirmé : la carte `exports` du `package.json` ne déclare que
`.` et `./package.json`, la résolution `Bundler` de `packages/build-config/tsconfig.base.json`
l'honore. `rollup.config.mjs` émet un fichier par module (`preserveModules`), pour que le bundler d'un greffon place chaque module où il sert — ce qui n'ouvre aucun sous-chemin : seule la carte `exports` en décide. Ce ne sont donc pas des exports
en demi-état mais des helpers **internes au paquet** — leur seul consommateur est `src/ui/touch-drag.ts`,
qui partage la géométrie avec le chemin souris pour qu'ils ne divergent pas.

### Le seam GPS — une seule déclaration de l'état de la capacité `geolocation` (15/10/2026)

`src/geolocation-seam.ts`. Le cœur tient la permission, la veille et la dernière position ; un
greffon les **lit**, il n'appelle jamais `navigator.geolocation`. Trois greffons redéclaraient la
forme de cet état à côté du cœur, et l'un d'eux — `routing` — lisait trois noms qui n'y ont jamais
existé : « partir de ma position » y répondait `no-fix` quelle que soit la veille, sans que rien ne
rougisse. Ce module est la déclaration qu'un greffon importe à la place, comme le demandait la fiche
de la capacité ([`docs/specs/capacites/geolocation.md`](../capacites/geolocation.md)).

- `readUserPosition()` ne rend une position que **veille allumée** : le cœur oublie la dernière
  position dès que la veille s'arrête.
- `requestUserPosition()` rend la position tenue, sinon **clique le contrôle du cœur** — seul
  chemin de demande de permission du dépôt — et attend sa première position, 20 s par défaut. 🛑 Ce
  clic **bascule** la veille : il n'est fait que si `isGeolocationWatching()` répond `false`, pour ne
  pas éteindre le GPS de l'utilisateur. Une veille lancée qui attend encore sa première position
  est laissée en marche : jusqu'en décembre 2026 l'appel lisait `isGeolocationActive()`, faux à ce
  moment, et son clic l'arrêtait.
- Un refus, une absence d'appareil et une attente trop longue rendent tous `null` : le cœur émet
  `active: false` dans les deux premiers cas, et ne les distingue pour personne.
- ⚠️ La forme est **redéclarée**, pas importée : ce paquet n'importe rien de `@geoleaf/core`, pas
  même un type. Elle suit `GeolocationPublicApi` et `GeolocationStateSnapshot`
  (`packages/core/src/capabilities/geolocation/public-api.ts`).

- `isGeolocationActive()` lit `getState().active`, que le cœur ne passe à `true` qu'à la
  **première position** : une veille qui cherche encore répond `false`. Ce n'est PAS la question à
  poser avant de cliquer le contrôle : c'est `isGeolocationWatching()`, vrai dès que la veille
  tourne (`active`, ou `getState().watchId` non nul) — les deux champs que le contrôle du cœur
  teste avant de basculer.

Lecteurs : `isochrone` ; `routing` et `measure`, dont les copies fautives sont ainsi corrigées —
`measure` lisait `UI._geolocationActive`, un champ inexistant, et éteignait un GPS allumé.
`position-share` et `editor` gardent la leur, juste ; les migrer ne change rien pour l'utilisateur
et coûterait une publication chacun.

### Le seam de l'accès clavier à la carte — `map-access` vue d'un greffon (05/12/2026)

`src/map-access-seam.ts`. La capacité `map-access` du cœur ouvre la fiche d'une entité par son
identifiant (`openFeature`) et demande un point, une suite de points ou une emprise au clavier
comme au pointeur (`pickPoint`, `startPointSession`, `pickExtent`). Jusqu'ici aucun greffon ne pouvait l'atteindre : la fiche de
spécification la disait « exposée par un seam », et ce seam n'existait pas. `getMapAccess()` rend
l'objet monté sur `GeoLeaf.MapAccess` quand il peut servir, `null` sinon :

- `null` quand le cœur dit la capacité **absente** du bundle ou **éteinte** par le profil
  (`isCapabilityOn`), quand la façade se dit désactivée (`isEnabled()`), ou quand elle n'est pas
  encore montée ou qu'il lui manque un membre lu ici. Un « inconnu » avant le boot ne ferme rien :
  la façade montée suffit.
- Un greffon qui reçoit `null` **garde son geste au pointeur** et le dit une fois en console
  (`warnCapabilityMissing(<greffon>, MAP_ACCESS_CAPABILITY)`). La capacité n'est montée que par le
  manifeste complet.
- ⚠️ Forme **redéclarée**, pas importée, comme le seam GPS : `MapAccessSeam` suit
  `MapAccessPublicApi` (`packages/core/src/capabilities/map-access/public-api.ts`). Les noms de
  membres sont tenus par la garde `MAS` du cœur
  (`packages/core/__tests__/guards/map-access-seam-mirror.guard.test.ts`) : chaque membre du seam
  doit exister dans l'interface du cœur **et** dans l'objet que `buildPublicApi()` construit. Le
  seam ne redéclare pas `openList` ni `closeList` : il les ajoutera quand un greffon les appellera.
- `startPointSession` (ajouté le 05/12/2026, pour les tracés au clavier) rend un handle
  `{ points(), stop() }` ; `stop()` ne rappelle ni `onFinish` ni `onCancel`. Un greffon qui veut
  un nombre fixe de points (deux coins) arrête lui-même la session au dernier `onPoint`.

Tenu par `src/__tests__/map-access-seam.test.ts`, vu rougir. Lecteurs : `table` (ouvrir la fiche
depuis une ligne), `print` (emprise au clavier), `isochrone` (origine), `measure` (sommets des
outils de pointage) et `editor` (tracé, placement et déplacement au clavier).

### Le seam de sécurité — les analyses des greffons sous la policy Trusted Types du cœur (12/12/2026)

`src/security-seam.ts`. Une page qui impose Trusted Types refuse une chaîne brute au puits
`DOMParser parseFromString` ; le cœur analyse sous sa propre policy, `geoleaf-core`. Deux
accesseurs, lus à l'appel, y conduisent les greffons :

- `parseXmlDocument(text, type?)` passe par `GeoLeaf.Security.parseXml` (`application/xml` par
  défaut, ou `text/xml`) ;
- `stripMarkup(html)` passe par `GeoLeaf.Security.stripHtml` (entités décodées, corps des
  `<script>` et `<style>` retirés).

Sans le cœur, ou avec un cœur antérieur à `parseXml` (core 3.28.0), chacun retombe sur l'analyse
d'avant — `DOMParser` sur la chaîne brute, et, sans DOM, le retrait des balises : un greffon
fonctionne sur tout cœur de sa plage de pairs, et seule une page sous Trusted Types voit la
différence. Ces deux replis portent les seules exemptions de la garde de lint
`no-restricted-syntax` (`new DOMParser()` interdit dans les sources des greffons et des libs).

Tenu par `src/__tests__/security-seam.test.ts`, vu rougir. Lecteurs : `print` (crédit du fond),
`file-import` (GPX, KML et descriptions KML) et `studio` (styles QGIS, documents GetCapabilities).

### `registerPluginModule` — le démontage d'un greffon, sur ses deux chemins de chargement (04/10/2026)

`GeoLeaf.mount()` démonte l'application en détruisant le registre de modules du core
(`GeoLeaf.registry`), et la remet par un nouveau boot. Un greffon qui ne se câble qu'au chargement
de son script n'est atteint par aucune des deux moitiés : ce qu'il a bâti reste dans la page après
`unmount()`. Le module inscrit par cette fonction est ce que le démontage appelle.

Un greffon ne sait pas qui l'a chargé, et les deux chemins ne veulent pas la même inscription :

| Chemin                                                             | Ce qui est inscrit                                                                                                                 |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Avant le boot** — balise `<script>`, préchargement               | `{ id, dependencies: [], init, destroy, ui }` — le créneau y est : c'est sa SEULE déclaration                                      |
| **Après le boot** — `plugins.load()`, clic sur un bouton paresseux | `{ id, dependencies: [], init, destroy }` — sans créneau : la barre est bâtie, et le bouton appartient à `registerLazyForAction()` |
| Après le boot d'un core **sans `GeoLeaf.mount()`** (< 3.13.0)      | Rien — rien n'y démonte une application                                                                                            |

`init` est un no-op partout : un greffon démarre sur les évènements du boot (`geoleaf:map:ready`,
`geoleaf:app:ready`), qu'il écoute pour la vie de la page. Le registre porte le démontage, et lui
seul. `ui` est typé `object` : ce paquet n'importe rien du core, pas même un type.

⚠️ **Les entrées des greffons recopiaient la même garde** (`registry.isInitialized?.() !== true`), et la
recopier portait le défaut : elle enveloppait l'inscription ENTIÈRE, donc un greffon chargé à la
demande n'inscrivait ni créneau ni démontage. Écrite une fois ici, la règle sépare ce qui dépend du
chemin — le créneau — de ce qui n'en dépend pas.

⚠️ **Ce que le core doit être pour que le chemin tardif fonctionne.** Un module inscrit après
`init()` est démonté par `@geoleaf/core` ≥ 3.14.2. De 3.13.0 à 3.14.1 le registre le stocke,
n'appelle jamais son `destroy()` et journalise un avertissement : c'est l'état d'avant, avec une
ligne de console en plus. Les greffons gardent leur pair `^3.0.0`.

`mount` se lit par la traîne de `GeoLeafHost`, délibérément : le nommer aurait rouvert l'épingle de
`verify-seam-drift.cjs` sur `host.ts` pour un membre dont seule la PRÉSENCE est testée.

`plugins.load`, `plugins.isLazyAvailable` et `Security.sanitizeSvgContent` existent à l'exécution
mais ne sont **pas** nommés ici : le type publié du core ne les déclare pas, et `GeoLeafHost` ne
nomme que ce que le core déclare (HOST-03, `typecheck:consumer`). Un plugin qui les appelle les lit
par la traîne et les type localement, pour son seul fichier (`routing`, `studio`).

📌 **`HostMapAdapter` nomme ce qu'un plugin APPELLE sur l'adaptateur, et rien de plus** : la carte
native (`getNativeMap`), la déclaration des couches posées hors de lui (`declareOwnedStyleIds`,
core 3.10.0), le changement de rang d'une couche (`setLayerZIndex`, core 3.15.0) et le mode
exclusif (`enterExclusiveMode`, `exitExclusiveMode`, `isExclusiveMode`, core 3.17.0). Tous sont
optionnels — un cœur plus ancien ne les porte pas. Les trois membres du mode exclusif ont leur
seam, décrit ci-dessous : `measure` et `editor` ne tiennent que la carte native. `setLayerZIndex` est nommé, à la différence de
`mount`, parce qu'un plugin en lit la RÉPONSE : sous la traîne `[key: string]: unknown` le membre
typait `unknown`, donc ni l'appel ni son booléen n'étaient typés. L'appel s'écrit
`adapter.setLayerZIndex?.(id, zIndex) === true` : `false` et l'absence du membre se lisent pareil,
« rien n'a bougé, reconstruis la couche ». Ce paquet n'ajoute aucune fonction pour lui — le plugin
tient déjà l'adaptateur par `Core.getMap()`.

### `onToolbarAction` — l'écoute de la barre d'outils, écrite une fois (11/12/2026)

`src/toolbar-seam.ts`. Un clic sur un bouton de la barre d'outils fait émettre au core
`geoleaf:toolbar:action` sur `document`, avec l'action du créneau (`data-gl-toolbar-action`) et le
bouton. Chaque greffon qui déclare un créneau écoutait cet évènement lui-même, et le modèle de
greffon propageait la recopie : une garde d'absence de `document`, un transtypage du détail, un test
sur `detail.action`. Les copies avaient déjà divergé — l'une typait le détail à la main, les autres
par la carte d'évènements du core.

- `onToolbarAction(actions, handler)` accepte **une action ou une liste** : l'éditeur sert trois
  actions dans un seul écouteur, et `detail.action` dit laquelle a été déclenchée.
- Le gestionnaire ne reçoit que les évènements de **ses** actions ; un détail absent, ou sans
  `action` en chaîne, est ignoré.
- La fonction **rend le désabonnement** ; l'appeler deux fois ne fait rien. Les greffons s'abonnent
  pour la vie de la page et ne s'en servent pas aujourd'hui.
- **Sans `document`** (Node, rendu serveur), rien n'est abonné et le désabonnement rendu ne fait
  rien : la garde que chaque greffon écrivait vit ici.
- S'abonner **au chargement du module**, pas sur un signal de boot : un greffon chargé à la demande
  s'abonnerait après le signal.
- ⚠️ La forme du détail (`ToolbarActionDetail`) est **redéclarée** : ce paquet n'importe rien de
  `@geoleaf/core`, pas même un type. Le core déclare `element` toujours présent
  (`GeoLeafRawEventMap`, `packages/core/src/contracts/event-bus.contract.ts`) ; il reste optionnel
  ici, parce qu'un émetteur programmatique peut l'omettre — les tests des greffons dispatchent
  sans élément.
- Le nom de l'évènement reste un **littéral** dans ce module : la gate de la carte des évènements
  (`check:event-map`) recense les littéraux du code livré.

Tenu par `src/__tests__/toolbar-seam.test.ts`. Qu'aucune source d'un greffon ni du modèle, tests
exceptés, ne nomme plus l'évènement est tenu par
`packages/core/__tests__/guards/toolbar-action-direct-listener.guard.test.ts` — le nom et non la
forme d'appel, qu'un nom rangé dans une constante contournerait ; vue rougir sur les sources
d'avant la migration, sur un greffon muté et sur un commentaire resté.

### Le mode exclusif — par l'adaptateur trouvé, sans repli natif (18/10/2026)

`enterExclusiveMode(nativeMap, cursor?)`, `exitExclusiveMode(nativeMap)` et
`isExclusiveMode(nativeMap)` mènent aux trois membres du même nom (`IMapAdapter`, core 3.17.0) :
tant qu'un outil tient le mode, le cœur n'ouvre aucune fiche au clic et ses gestionnaires de survol
ne touchent pas au curseur. L'adaptateur se trouve comme pour `declareOwnedStyleIds`, ci-dessous.

🛑 **Sans membre, rien n'est écrit à sa place.** Entrée et sortie rendent `false` sans cœur, sans
carte pilotée ou avec un cœur plus ancien, et la lecture rend `false` : un drapeau resté sur le
moteur n'est pas une réponse, le seam interroge l'adaptateur ou personne. Le repli d'un greffon est
l'outil sans mode exclusif — tranché par Mattieu le 18/10/2026. Appelants : les outils de `measure`
(entrée sans curseur, l'outil garde le sien), l'éditeur et son sélecteur de couche. `isochrone`
n'en a pas besoin : il tient l'adaptateur et appelle ses membres directement.

### `declareOwnedStyleIds` — l'adaptateur se TROUVE, il ne se suppose pas (24/09/2026)

Un plugin qui pose ses propres sources et couches sur le moteur — `measure`, `cog`, le Terra Draw
de `editor` — les perd à tout basculement de fond qui remplace le style : la transformation n'y
porte que ce que l'adaptateur possède. Le core 3.10.0 lui laisse les **déclarer**
(`IMapAdapter.declareOwnedStyleIds`) ; ce seam est le chemin des plugins jusqu'à ce membre.

🛑 **Il cherche l'adaptateur dont la carte native EST celle qu'on lui passe**, parmi
`Core.listMaps()` — il ne prend pas `Core.getMap()`. `cog` reçoit la carte de l'intégrateur, qui
peut être la deuxième d'une page, ou une carte qu'aucun adaptateur GeoLeaf ne pilote ; déclarer à
la première carte venue y porterait des ids qui n'y sont pas. Un cœur sans `listMaps` n'offre que
sa carte unique, prise seulement si c'est bien elle.

Il rend `false`, sans lever, sans cœur, sans carte GeoLeaf qui pilote ce moteur, ou avec un cœur
antérieur au membre : les couches ne traversent alors pas un basculement, comme avant — c'est la
dégradation voulue, et la raison pour laquelle les plugins n'ont pas relevé leur `peerDependencies`.

### `chooseDialog` — pourquoi deux issues ne suffisaient pas (04/09/2026)

`confirmDialog` rend un booléen, et il reste la forme courante : sur une question fermée,
« je n'ai pas répondu » et « non » veulent dire la même chose, donc l'abandon peut sans dommage
se replier sur l'annulation.

🛑 **Le garde-fou de doublon de l'éditeur a cassé cette hypothèse.** Il doit offrir « modifier
l'existant », « créer quand même » **et** une sortie. Replier la troisième sur un booléen oblige à
faire d'Échap et du clic hors cadre une **action** — et la seule candidate est « créer ». Un geste
de renoncement aurait donc produit exactement le doublon que le garde existe pour empêcher.
**Un dialogue dont la sortie sûre exécute quelque chose n'est pas un dialogue.**

`chooseDialog` prend N actions et rend l'identifiant de celle qui a été prise, ou `dismissValue`
(`null` par défaut) sur tout abandon. `confirmDialog` en est devenu le cas à deux actions — même
DOM, mêmes classes, mêmes tests —, si bien que ses quatre appelants n'ont pas bougé. La **première**
action prend le focus initial : l'appelant doit donc la garder sûre.

### Le piège de focus laisse à l'hôte les touches qui visent l'hôte (25/11/2026)

`createFocusTrap` écoute `keydown` sur `document` et entend donc toutes les touches de la page.
Quand un hôte ouvre sa propre fenêtre au-dessus d'un formulaire GeoLeaf (« Rechercher plus » depuis
un champ, une confirmation), le focus est dans cette fenêtre, et la touche Échap appartient à
l'hôte. Le piège l'entendait aussi : il fermait le formulaire placé dessous, ou demandait d'en
abandonner la saisie. Placer les fenêtres sous celles de l'hôte (core 3.20.0, `--gl-z-window` à 1049) n'y changeait rien.

Désormais, une touche dont la cible est un élément **hors du conteneur, hors de ce que GeoLeaf
dessine** (classe ou id en `gl-`, élément `.maplibregl-map`) et **autre que le `body`** est laissée
à l'hôte. Échap ferme toujours la fenêtre quand il vient du formulaire, de la carte, ou de la page
quand rien n'a le focus.

🛑 **La remontée s'arrête sous le `body`.** Le core écrit sa classe de thème (`gl-theme-dark`) sur
le `body` de l'hôte, et un `closest()` aurait donc trouvé un ancêtre « GeoLeaf » pour tout élément
de la page, la fenêtre de l'hôte comprise. Le premier correctif avait ce défaut : il était vert en
test unitaire, sur un `body` sans classe, et rouge sur le bundle livré.

⚠️ **Limite :** le critère de propriété est lexical. Un élément de l'hôte qui porterait une classe
en `gl-` serait lu comme un élément GeoLeaf.

**Preuve.** `field-renderer/src/__tests__/modal.test.ts` (cible dans une fenêtre d'hôte : rouge sur
le piège d'avant ; cibles dans le conteneur, dans le `body` et sur la carte : toujours fermées). Côté
navigateur, `e2e/60-host-page-coexistence.spec.ts`, sur le bundle livré : rouge sur le déployé
d'avant, avec un formulaire fermé par un Échap pressé dans la sonde d'hôte.

### Seul le piège du dessus répond (10/12/2026)

Deux fenêtres GeoLeaf empilées — une confirmation ouverte par-dessus la fenêtre du studio, le
dialogue d'ouverture d'un fichier — avaient chacune leur piège, chacun à l'écoute de `document` :
un Échap pressé dans celle du dessus fermait aussi celle du dessous, et la cible, dessinée par
GeoLeaf, ne relevait pas de la règle précédente. Désormais, **seul le piège activé en dernier
répond** ; celui du dessous répond de nouveau dès que l'autre est désactivé.

🛑 **Le registre des pièges vit sur `document`, sous `Symbol.for`, pas dans ce module.** Cette
bibliothèque est inlinée dans chaque greffon : chaque bundle a sa copie de `focus-trap.ts`. Une
pile tenue par le module ne verrait que les pièges de son propre bundle, et une fenêtre d'un
greffon ouverte au-dessus de celle d'un autre retomberait dans le défaut. Le registre retient aussi
les événements déjà pris, pour qu'un piège ne réponde jamais à une touche qu'un autre a traitée.

**Preuve.** `src/__tests__/focus-trap.test.ts`, « a dialog opened over another » : deux pièges
empilés, puis deux copies du module (`vi.resetModules`) ; rouge sur le piège d'avant. Paquets
rebâtis : field-renderer, connector, editor, measure, offline-ui, print et realtime-layer, chacun
en patch.

### Le panneau du bas de l'écran — un seul code, un seul ouvert (19/12/2026)

Le tableau portait seul son panneau. `createBottomPanel(container, options)` en fait un comportement
commun : le greffon apporte le conteneur **déjà rempli** et le place dans le `body` ; la bibliothèque
le montre, publie sa hauteur, écarte les contrôles de la carte et tient le clavier. Ce que le panneau
contient, ses classes et son niveau d'empilement restent au greffon — la feuille n'en donne un par
défaut qu'en `:where`, sans spécificité.

- **Un seul panneau ouvert à la fois.** Ouvrir demande au panneau tenu de se fermer, par
  `onRequestClose` : le propriétaire joue sa propre fermeture, avec ses événements. 🛑 Le registre vit
  sur `document`, sous `Symbol.for`, pour la raison dite au piège de focus : chaque greffon embarque
  sa copie de ce module.
- **`onRequestClose(reason)` dit qui demande** : `escape`, l'utilisateur ; `replaced`, un autre panneau
  ou le mode immersif. Un greffon qui rouvre quelque chose derrière lui ne le fait pas dans le second
  cas : il couvrirait ce qui vient de prendre la place.
- **Il laisse l'écran au guidage.** À l'ENTRÉE en mode immersif (`gl-immersive` sur le `body`), le
  panneau ouvert est prié de se fermer : il couvrait les commandes du guidage. Ouvert pendant le mode,
  il reste.
- **La hauteur publiée est la hauteur dessinée.** `--gl-bottom-panel-height`, sur le `body`, se
  **mesure** sur le conteneur, à l'ouverture puis par un `ResizeObserver`. Le tableau publiait la
  hauteur **demandée** : la feuille la borne, et les crédits passaient sous le panneau, poignée au
  minimum ; une fenêtre réduite laissait l'ancienne valeur.
- **Le crédit déplié garde son dégagement au-dessus du panneau.** La règle qui soulève le coin gauche
  remplace celle du core : elle reprend `--gl-attrib-clearance`, sans quoi le crédit d'un téléphone, large
  comme l'écran, couvrait l'échelle. La barre d'outils fait de même (`e2e/148-credit-above-bottom-panel.spec.ts`).
- **Le marquage est en attributs**, `data-gl-bottom-panel` sur le conteneur et
  `data-gl-bottom-panel-open` sur le `body` : les classes du conteneur sont celles du greffon.
- **Au clavier.** Région nommée (`label`). Le focus entre sur la **région**, pas sur son premier champ,
  qui ouvrirait le clavier d'un téléphone ; il n'est pris que si un élément de la page l'avait — un
  panneau ouvert au chargement ne le prend à personne. Il revient à la fermeture, s'il était dedans ;
  quand ce panneau en a remplacé un autre qui le tenait, il revient à ce qui avait ouvert cet autre, encore à l'écran.
  Échap demande la fermeture et s'arrête là : une pression ferme une surface, pas aussi la popup du
  core. Un Échap déjà pris par un menu du panneau est ignoré. Fermé, le panneau est `visibility: hidden`
  et sort de l'ordre de tabulation.
- **La poignée** (`createPanelResizeHandle`) est un `separator` focalisable : pointeur, flèches, Page
  haut et bas, Origine (minimum) et Fin (maximum). 🛑 Elle porte `touch-action: none` : sans cette
  règle, le navigateur prend le glissement vertical pour un défilement et n'émet aucun `pointermove`.

**Preuve.** `src/__tests__/bottom-panel.test.ts`, dont deux copies du module (`vi.resetModules`) ;
`e2e/21-table.spec.ts`, hauteur publiée, clavier et exclusion sur le bundle livré. Consommé par `table` et `elevation-profile`.

### La ligne derrière une entité cliquée (20/12/2026)

Un bouton de fiche dit quelle entité il concerne et où elle a été cliquée, jamais sa géométrie.
`findLine(target)` la retrouve dans la couche tenue par la carte, sans requête : par identifiant, sinon
la ligne la plus proche du clic parmi les entités sans propriété `id` qui portent les valeurs simples de
`target.properties` (ce que le bouton envoie : départage deux circuits sur un même sentier). « Sans identifiant »
se juge comme le clic le transmet : la carte ne promeut que `properties.id`, et un `id` posé à la racine de la
Feature n'atteint jamais le clic — une ligne qui ne porte que celui-là reste candidate, elle était écartée et dite
introuvable. Elle rend l'entité et ses parties,
**altitudes comprises** ; une couche qui mêle lignes et points sans propriété `id` est refusée. Une
`GeometryCollection` qui contient une ligne est cette ligne : des jeux publics y rangent le tracé et son point de
départ, et la refuser privait de fiche toutes les autres lignes de la couche.

`sewLine` (`line-chain.ts`) garde l'ordre et le sens de la donnée s'ils font déjà une seule ligne. Sinon elle remet les
parties bout à bout, en les retournant au besoin, chacune parcourue une fois (algorithme de Hierholzer, rencontre à
1, 15 puis 50 m). Le premier morceau de la donnée donne le sens, et le départ sur une boucle. Un trou ou un
embranchement rend `null` : aucun trait inventé. ⚠️ Là où le tracé se croise, l'ordre de passage est un choix du
calcul. Motif : sur 122 circuits publics de Lannion-Trégor, un seul est écrit dans l'ordre, 99 se cousent ainsi.
`metresBetween` mesure entre deux positions. Consommé par `routing`, qui laisse les altitudes, et `elevation-profile`.

`linePartsOf(feature)` rend les morceaux d'une entité déjà en main, sans recherche : c'est ce que lit la préparation
hors ligne des profils altimétriques.

**Preuve.** `src/__tests__/line-lookup.test.ts`, `src/__tests__/line-chain.test.ts`.

### Le socle d'accessibilité — chaque motif commun, une seule fois (03/12/2026)

La mise en conformité d'accessibilité a posé ici ce que huit motifs répétaient, paquet
par paquet, chacun avec sa règle. Ce qu'une surface **montre** reste chez elle ; ce que le clavier et
le lecteur d'écran en attendent est ici.

- **La coque des modales porte un nom, obligatoire par le type** (`ui/modal-shell.ts`). Le
  remplisseur rend le `title` qu'il a créé — et, au choix, une `description` et un `initialFocus` —,
  ou l'appelant donne un `label` à une modale sans titre : une modale anonyme ne compile plus. La
  coque attribue les ids elle-même, avec un suffixe aléatoire par bundle, puisque chaque greffon
  embarque sa copie. `returnFocusTo` rend le focus ailleurs qu'à l'ouvreur. ⚠️ `onDismiss` est
  appelé AVANT la fermeture que la coque fait d'elle-même sur Échap : un appelant qui attend une
  réponse doit la régler là — la résolution de conflit de l'éditeur laissait sa promesse pendante.
- **Le piège de focus tient quand le contrôle focalisé se désactive** (`ui/focus-trap.ts`). Un
  contrôle focalisé qui passe `disabled` fait tomber le focus sur le `body` ; le Tab suivant n'était
  ni le premier ni le dernier élément, et sortait de la modale. Un Tab venu de hors du conteneur
  revient au premier élément (au dernier sous Maj). C'est le seul piège côté greffons : celui du
  connector a été retiré.
- **Un bouton occupé garde le focus** (`ui/busy.ts`). `holdButton` pose `aria-disabled` et une garde
  de clic en capture, qui avale aussi la soumission implicite d'un formulaire ; `setBusy` y ajoute
  `aria-busy`. Jamais `disabled` sur un bouton qui peut avoir le focus.
- **Deux régions live persistantes, polie et assertive** (`ui/announce.ts`, `#gl-live-polite` et
  `#gl-live-assertive`). Une région n'est entendue que si elle était là, VIDE, quand son texte arrive
  ; le core crée la paire au démarrage, et `announce` la retrouve **par identifiant** — une région
  tenue par une copie de ce module en ferait une seconde paire. Chaque message entre vide puis se
  remplit, sort après quelques secondes ; une même clé en rafale est fusionnée ; la région garde
  trois messages au plus.
- **La liste réordonnable** (`ui/reorderable-list.ts`), extraite d'isochrone : monter et descendre
  avant le glisser, focus qui suit la ligne, place annoncée, lignes déplacées en place. Le
  propriétaire garde l'ordre : `move` le lui demande, il répond par `arrange`. ⚠️ Le dépôt par
  glisser n'annonce encore rien.
- **Le panneau d'outils au clavier** (`ui/floating-panel.ts`) : `role="toolbar"`, focus itinérant
  sur les outils actifs et visibles, Échap, focus porté à l'ouverture et rendu à la fermeture
  (seulement s'il était dedans), poignée nommée que les flèches déplacent par la géométrie même du
  glisser. Consommé par les menus d'editor et de measure.
- **L'infobulle survolable et refermable** (`ui/tooltip.ts`, WCAG 1.4.13). Échap la cache sans
  déplacer pointeur ni focus — écouté en capture sur le document, pour qu'un menu qui arrête la
  touche ne la garde pas affichée ; quitter le bouton la cache après un court délai, annulé tant
  que le pointeur est sur l'infobulle, qui prend alors le pointeur ; quitter au clavier la cache
  aussitôt. Un `data-tooltip` changé pendant l'affichage est suivi par `refreshTooltip(btn)`, appelé par
  le code qui change le libellé (unité de mesure qui tourne, annulation qui nomme son opération) :
  aucun observateur ne survit au menu. Le menu qui se déplace appelle `followTooltip()` : l'infobulle
  affichée se replace sur son bouton. Consommé par les menus
  d'editor et de measure.

🛑 **Trois de ces modules sont des COPIES délibérées de modules du core**, qui n'importe pas cette
bibliothèque et qu'elle n'importe pas : `ui/busy.ts` (`packages/core/src/kernel/ui/button-hold.ts`),
`ui/announce.ts` (`packages/core/src/kernel/shared/live-announcer.ts`), `ui/roving.ts`
(`packages/core/src/kernel/ui/roving-tabindex.ts`). Chacune est tenue égale à son original par un
test de parité qui charge l'original et joue les deux sur le même scénario
(`button-hold.parity.test.ts`, `announce.parity.test.ts`, `roving.parity.test.ts`) : la première
entrée où elles diffèrent rougit. Ces copies ne sont **pas** épinglées par `verify-seam-drift.cjs`.

La feuille qui donne un contour de focus réel à tout élément GeoLeaf, le repli en couleurs forcées
et le mouvement réduit ne vivent **pas** ici mais dans le core (`packages/core/src/css/geoleaf-a11y.css`,
couche `gl.reset`) : une feuille adoptée par cette bibliothèque le serait une fois par greffon, et ne
couvrirait pas le core.

---

## Les trois raisons d'être — chacune est une consolidation

L'en-tête du paquet annonce **« deux parties »** et en liste **trois**. Petite scorie interne, mais
elle masque le fait le plus utile : les trois blocs ne viennent pas du même sprint ni du même
problème.

### 1. Un seul accesseur, une seule forme

Avant, **chaque** plugin écrivait sa propre conversion de `globalThis` — réintroduisant le type
permissif que le dépôt bannit — et redéclarait sa vue partielle du namespace. **Ces vues avaient
divergé** : les sept interfaces privées d'options d'enregistrement en sont l'exemple mesuré — deux
omettaient `requires`, deux omettaient la vérification de chargement, et cinq portaient encore un
champ que le contrat avait abandonné.

⚠️ **La forme reste volontairement permissive**, avec une queue ouverte. Les façades des plugins —
`Measure`, `Print`, `Editor`, … — y vivent, et sont resserrées **localement** par leurs
consommateurs. La précision progresse sprint par sprint, en miroir de la déclaration du core.

⚠️ **`getGeoLeaf` a un JUMEAU dans le core**, et le couple est **épinglé** par
`scripts/verify-seam-drift.cjs` sous le nom de seam `host-global`. C'est une copie **délibérée**,
inévitable puisque ce paquet ne peut rien importer du core — et elle est donc surveillée plutôt que
tolérée. La gate de fork d'utilitaires exempte les deux côtés **précisément parce que** l'autre les
tient.

### 2. Les seams que treize plugins réimplémentaient

Journalisation, notifications, libellés, carte native, fabrication d'éléments, valeur imbriquée,
icône SVG, vidage rapide. Chacun existait en autant d'exemplaires que de plugins.

### 3. Les primitives HTTP, absorbées d'un paquet dissous

En-têtes JSON, jeton porteur, requête à délai, lecture de corps, et un type d'erreur. Elles venaient
d'un paquet distinct, replié ici : deux consommateurs ne justifiaient pas un paquet.

---

## Onboarding — trois étapes, et la troisième casse la CONSTRUCTION

C'est le point le plus coûteux du paquet, et son en-tête l'écrit : la troisième étape est facile à
oublier, et **elle ne casse pas le typage — elle casse la construction**.

| Étape | Où                  | Quoi                                                                                                                     |
| ----- | ------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1     | `package.json`      | Une entrée en **`devDependencies`** — jamais en dépendance d'exécution                                                   |
| 2     | `tsconfig.json`     | Un `paths` vers les types construits de la bibliothèque                                                                  |
| 3     | `rollup.config.mjs` | **Neutraliser les `paths`** côté TypeScript, pour que le regroupement résolve le module construit par la résolution Node |

⚠️ **Sans la troisième, le typage passe et la construction échoue.** C'est exactement le genre
d'écart que la vérification et l'assemblage ne voient pas au même moment.

---

## 🛑 Les feuilles de style `.lazy.css` — et pourquoi la forme de l'import ne suffit pas

Quatre seams de ce paquet apportent leur propre feuille : `tooltip`, `modal-shell`,
`confirm-dialog`, `bottom-panel`. Elles sont nommées **`*.lazy.css`** et adoptées **au moment de l'appel**, par
`adoptStylesheet(css, key)`. Ce n'est pas un raffinement : c'est un correctif.

**Les deux feuilles de la modale sont la SEULE source de leurs règles (04/10/2026).**
`@geoleaf/field-renderer` en portait une copie, pour sa modale de formulaire qui écrit les mêmes
classes sans passer par `createModalShell`. Il les **adopte** désormais, par deux fonctions exportées
pour lui — `adoptModalShellSheet()` et `adoptConfirmDialogSheet()`, les mêmes que les seams appellent.
Le bloc tactile des boutons du dialogue (44 px sous `pointer: coarse`) vit dans `confirm-dialog.lazy.css` :
il était dans la bibliothèque du formulaire, donc absent de tout dialogue ouvert sans elle.
⚠️ Ces deux fonctions ne dérogent pas à la règle ci-dessous : elles n'adoptent rien à l'import de CE
paquet, et rollup les élague du bundle qui ne les appelle pas.

**Le défaut, mesuré le 27/08/2026.** Elles portaient un import d'effet de bord en tête de
module. Le build en fait une adoption **inconditionnelle** dans `document.adoptedStyleSheets` —
un effet de bord que rollup ne peut pas supprimer. Or ce paquet est **inliné dans chaque
plugin** : le JS des trois seams était bien élagué des bundles qui ne les appellent pas, la CSS
non. Résultat : **9 bundles de plugin portaient 5,05 Ko gz de feuilles pour des composants qui
n'y étaient pas**, adoptées à chaque chargement de page. `position-share` en payait 12 % de son
poids.

⚠️ **Changer la forme de l'import ne corrige RIEN**, et c'est le piège à connaître avant d'y
toucher : `rollup-plugin-postcss` émet `export default <css>` pour tout module CSS de toute
façon, et appose l'injecteur pareillement. Seul le suffixe agit — `packages/build-config/csp-style-inject.mjs` teste
l'identité du module et n'émet aucune injection pour `*.lazy.css`.

### Ce qui garde la propriété, et ce qui ne peut pas la garder

| Instrument                                                 | Ce qu'il voit                                                                                                                                                                                      |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checkOrphanStylesheets` (`scripts/check-bundle-size.cjs`) | **La moitié qui compte.** Une classe marqueur présente **exactement une fois** dans un bundle bâti = la feuille est là, son JS non. Vu rouge sur mutation : 8 plugins, exit 1                      |
| `src/__tests__/lazy-stylesheets.test.ts`                   | **L'autre moitié seulement** : que chaque seam adopte à l'appel, une seule fois                                                                                                                    |
| Tout le reste                                              | **Rien.** Le budget de bundle mesure ce qu'un bundle CONTIENT, pas ce qu'il devrait ; `verify-purgecss` compare des sources et ces feuilles y sont vivantes — juste pas chez ceux qui les payaient |

🛑 **Et la suite unitaire ne peut PAS garder la première moitié**, ce qui vaut d'être écrit
plutôt que supposé : sous vitest l'injecteur du build n'est jamais exécuté, donc remettre
l'import de portée module laisse la suite **verte**. Éprouvé par mutation, dans les deux sens.

⚠️ Le commentaire de `tooltip.ts` disait « les cinq plugins qui n'appellent jamais `wireTooltips`
sont inchangés octet pour octet, donc l'effet de bord ne fuit pas par le baril ». C'était **vrai
et plus étroit que ça n'en avait l'air** : il avait mesuré cinq paquets propres, jamais demandé
ce qu'il advenait d'un paquet qui tire ce module pour une AUTRE raison. Un effet de bord qui ne
fuit pas chez ceux qu'on a regardés n'est pas un effet de bord qui ne fuit pas.

---

## Décisions de conception

| Décision                                                    | Pourquoi                                                                                                                                                                                                                                             | Alternative écartée                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **N'importer RIEN du core, pas même un type**               | Un import de type se supprime à la compilation… mais rien ne garantit qu'il le reste au premier refactor. Interdire la **catégorie** est plus sûr qu'interdire les valeurs — et le coût d'une erreur est le core entier dans chaque paquet de plugin | Importer les types seuls            |
| **Redéclarer la forme du namespace plutôt que la partager** | C'est le corollaire du précédent : la copie est le **prix** du contrat de paquet. Elle est donc **épinglée** par une gate de dérive, pas laissée à la vigilance                                                                                      | Un paquet de types commun           |
| **Une forme permissive, resserrée par sprint**              | Un typage strict d'emblée aurait forcé à décrire un namespace qui s'assemble progressivement et varie selon le paquet. La queue ouverte laisse la précision croître sans bloquer                                                                     | Un typage strict immédiat           |
| **`private: true`, jamais publié**                          | C'est une consolidation **interne**. Le publier créerait une surface publique à maintenir pour un objet dont la forme suit celle du core                                                                                                             | Le publier comme `field-renderer`   |
| **Dépendance de DÉVELOPPEMENT, regroupée**                  | Une dépendance d'exécution obligerait l'intégrateur à l'installer, et ferait coexister plusieurs versions. Regroupée, chaque paquet embarque la sienne                                                                                               | Une dépendance d'exécution          |
| **`getGeoLeaf()` rend `undefined` plutôt que de jeter**     | Un plugin peut être évalué avant le core, ou sans lui. Rendre `undefined` laisse l'appelant dégrader ; jeter tuerait le chargement                                                                                                                   | Jeter quand le namespace est absent |
| **Les primitives HTTP repliées ici**                        | Deux consommateurs ne justifiaient pas un paquet séparé — et le paquet séparé, lui, devait être versionné et publié                                                                                                                                  | Garder un paquet dédié              |

---

## Dépendances et frontières

**Aucune dépendance de production. Aucune dépendance pair. Aucun import de `@geoleaf/core`.**

### Trois gardes surveillent ce paquet, et il faut savoir laquelle fait quoi

| Garde                                            | Ce qu'elle tient                                                                                                                                                                                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/verify-seam-drift.cjs`                  | Le couple `getGeoLeaf` core ↔ bibliothèque, sous le seam **`host-global`**                                                                                                                                                                                                           |
| `scripts/verify-plugin-shared-fork.cjs`          | Qu'un plugin ne **recopie** pas ce que ce paquet fournit — **en exemptant les deux côtés du couple ci-dessus**                                                                                                                                                                       |
| `scripts/check-shipped-specifiers.cjs`           | SHIP-SPEC-02 — qu'aucun fichier atteignable ne **nomme** ce workspace `private` ; il est scanné bien qu'il n'ait pas de tarball, parce qu'il part inliné dans les bundles publiés                                                                                                    |
| `scripts/verify-host-contract-sync.cjs`          | HOST-01/02/03 — `GeoLeafHost` ⊆ `GeoLeafGlobal`, et aucun des deux ne nomme un membre que le boot ne monte pas                                                                                                                                                                       |
| `examples/consumer/extension-contract.ts` (core) | La **forme** de chaque membre que `GeoLeafHost` nomme sous un namespace, comparée à celle de `GeoLeafGlobal` par le compilateur (`typecheck:consumer`). Traînes et sacs laissés de côté : un membre déclaré `Record<string, unknown>` ou `(...args: unknown[])` n'est comparé à rien |

⚠️ **L'exemption de la deuxième est ce qui rend la première indispensable.** Sans la gate de dérive,
le couple `getGeoLeaf` serait la seule copie du dépôt que **rien** ne surveille — exemptée d'un côté,
invisible de l'autre.

### Les consommateurs

Tous les plugins qui parlent au namespace, en dépendance de **développement** — et **`@geoleaf/field-renderer`
aussi**, qui n'est pas un plugin. Depuis le 06/08/2026 la plomberie d'interface a migré de lui vers
ce paquet, et `packages/libs/field-renderer/src/ui/responsive-modal.ts` importe désormais
`createFocusTrap` et `confirmDialog` d'ici : la dépendance va donc `field-renderer` → `host-runtime`,
jamais l'inverse. Ses deux primitives DOM, `_el` et `applyCssText`, sont depuis le 06/10/2026 des
enveloppes de `createEl` et `applyStyleText` : il n'y a plus de copie à tenir égale. La liste ne se recopie pas, elle se dérive — `npm run versions:check`, ou un grep
de `"@geoleaf/host-runtime"` dans les `package.json` des workspaces.
`addpoi` faisait exception (fusionné dans [`editor`](../plugins/CDC_editor.md)) : il le **déclarait** et son `entry.ts` **ne s'en
sert pas**, préférant une conversion de `globalThis` faite à la main — c'est-à-dire exactement la
forme que ce paquet existe pour supprimer, et le dernier site à ne pas l'avoir adoptée.

⚠️ **« Chaque paquet embarque la sienne » — UNE, et cela s'est mesuré faux.** L'éditeur importe ce
paquet directement **et** regroupe `field-renderer`, dont le fichier bâti l'embarque déjà
(`external: []`) : son bundle en portait deux exemplaires, donc deux portées de module pour un code
écrit comme unique — deux ensembles de dédoublonnage pour `adoptStylesheet`, deux fois le module de
dialogue. Depuis le 04/10/2026 l'éditeur prend `field-renderer` par ses **sources** (option
`fromSource` de `packages/build-config/rollup.mjs`), et les imports des deux côtés se résolvent sur
le même module. La gate de taille des greffons refuse le retour d'un module embarqué deux fois
(`checkTwiceBundled`, `scripts/check-bundle-size.cjs`) : elle lit les sourcemaps, sans nommer de
paquet.

---

## Ce qu'il n'y a pas à comparer

**Aucun CDC source n'existe pour ce paquet** — il n'y a donc pas de §Écarts. Il n'est pas né d'une
spécification mais de trois consolidations successives, et sa documentation d'origine est **l'en-tête
de son propre `index.ts`, qui est riche et à jour**. Cette fiche en est la mise au propre, augmentée
de ce que seule la mesure donne : les trois gardes qui le surveillent et la façon dont elles se
complètent, et le fait qu'un consommateur le déclare sans l'utiliser.

L'en-tête de `index.ts` annonçait « deux parties » et en listait **trois** : corrigé le 03/12/2026.
C'est le genre de compte qui dérive — et ce paquet est précisément celui qui n'a pas de gate pour le
rattraper.
