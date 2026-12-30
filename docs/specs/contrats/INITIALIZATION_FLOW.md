# GeoLeaf — Flux d'initialisation (v2.0.0)

> ⚠️ **Relu contre le code le 27/07/2026** (refonte documentaire V3). Annexe **vivante** du
> [`PLUGIN_ARCHITECTURE_SPEC.md`](PLUGIN_ARCHITECTURE_SPEC.md).
>
> **La « PHASE 7 — Modules secondaires (lazy loading) » de ce document N'EXISTE PLUS.**
> `bundle-esm-entry.ts:20` acte « BREAKING (S5) — `GeoLeaf._loadModule` and
> `GeoLeaf._loadAllSecondaryModules` are gone », et `packages/core/src/lazy/` n'existe pas.
> Les modules qu'elle listait (`poi-core`, `poi-renderers`, `route`, `layer-manager`,
> `legend`, `labels`, `themes`, `table`) sont devenus soit des **capacités in-core**
> (`capabilities/<id>/`), soit des **plugins**, soit ont été dissous — `poi` notamment.
>
> ⚠️ **Ne pas en conclure que tout le lazy a disparu** : `PluginRegistry.registerLazy()` et
> `.load()` sont **vivants** (`kernel/api/plugin-registry.ts`). C'est le lazy au niveau
> **bundle** ; ce qui a été retiré, c'est la **façade** `GeoLeaf._loadModule` et le
> répertoire `src/lazy/`.
>
> **La séquence réelle est en deux phases** — les façades à l'import (phase A, ordre ESM de
> `globals/globals.ts`), puis le runtime au `ModuleRegistry` (phase B, tri topologique). Elle
> est décrite à jour dans [`../CDC_kernel.md`](../CDC_kernel.md) §Séquence de boot ; ce
> document en garde le **détail des points de synchronisation**, qui reste utile.
>
> Chemins corrigés dans la passe : `built-in/config/` → `kernel/config/`,
> `modules/built-in/api/` → `kernel/api/`, `packages/plugins/storage/` → `offline-ui`.
> ⚠️ `app/init.ts` et `api/geoleaf.poi.ts`, cités en repères de debug, **n'existent plus** —
> les points d'arrêt correspondants sont à re-situer dans `app/boot-core.ts`.
>
> 🛑 **Passe du 08/08/2026 — `_app.initApp()` N'EXISTE PAS, et ce document le mettait en
> PHASE 6 de son diagramme.** La façade a été supprimée au S3/A-1 ; le point d'entrée réel est
> **`_app.startApp`**, lié à **`bootWithPreset(preset, ctx)`** (`app/boot-install.ts:142`,
> `app/boot-core.ts:159`). Corrigé ici aux quatre sites où il était décrit comme un APPEL.
>
> ⚠️ **Les marques de performance `geoleaf:initApp:start` / `:ready` gardent leur nom, et ce n'est
> pas un résidu** : `app/boot-core.ts:188` dit explicitement qu'elles doivent rester — la marque et
> le `measure("geoleaf:startup-total", …)` qui les relie en dépendent. Ne pas les « harmoniser ».

> 📌 **Passe du 10/10/2026 — l'emprise recadrée à la révélation s'appelle `startBounds`.** C'est
> l'emprise sur laquelle la carte a DÉMARRÉ : la vue du thème de départ quand il déclare
> `view.bounds`, l'emprise du profil sinon (`app/boot-modules/core-map-lifecycle.ts`,
> `resolveStartView`). Elle s'appelait `profileBounds` tant que seul le profil pouvait la
> déclarer. Rien d'autre ne change dans la séquence : même recadrage, au même instant, sauté de la
> même façon quand l'adresse porte une vue.

**Version produit :** GeoLeaf Platform V2

📌 **Ancrage des chemins.** Un chemin cité sans racine se lit depuis `packages/core/src/`. Un
chemin qui commence par `packages/`, `scripts/`, `profiles/`, `apps/` ou `docs/` est relatif à la
**racine du dépôt**.

> **Annexe de référence du [Plugin Contract v1](PLUGIN_ARCHITECTURE_SPEC.md).** Document **descriptif et vivant** (il suit le code de boot). Les règles **normatives figées** vivent dans [`PLUGIN_ARCHITECTURE_SPEC.md`](PLUGIN_ARCHITECTURE_SPEC.md) — en cas de divergence, la spec prévaut.

---

## Vue d'ensemble

Ce document trace le **flux d'initialisation complet** de GeoLeaf V2, depuis le chargement des modules jusqu'à l'affichage final de la carte avec toutes ses couches. La V2 introduit deux évolutions majeures par rapport à la V1 :

1. **MapLibre GL JS ^6.0.0** comme moteur cartographique (a remplacé Leaflet en v2.0.0)
2. **ModuleRegistry** : gestion du cycle de vie des modules via un graphe de dépendances (tri topologique)

---

## Diagramme de séquence — Initialisation complète

```mermaid
sequenceDiagram
    participant App as Application/CDN
    participant Entry as bundle-esm-entry.js
    participant Globals as globals.js (B1→B11)
    participant Boot as app/boot.ts
    participant Registry as ModuleRegistry
    participant Config as GeoLeaf.loadConfig()
    participant Profile as Config.loadActiveProfileResources()
    participant Core as GeoLeaf.init()
    participant Map as MapLibre GL JS
    participant Modules as Modules secondaires
    participant Storage as Plugin Storage
    participant UI as GeoLeaf.UI
    participant SW as Service Worker

    %% Phase 1: Chargement du bundle core
    Note over App,Globals: PHASE 1 — Chargement bundle core
    App->>Entry: Charge geoleaf.esm.js
    activate Entry
    Entry->>Globals: imports séquentiels (Rollup)
    Note over Globals: B1+B2: Log, Errors, CONSTANTS, Security, Utils<br/>B3+B4: Config (loader, profil)<br/>B5: GeoJSON, Route<br/>B6+B7+B9: Labels, Legend, LayerManager, Themes, UI<br/>B8: Storage (namespace plugin)<br/>B11: API + PluginRegistry (DOIT ÊTRE EN DERNIER)
    Entry->>Boot: import app/boot.ts (side-effect)
    Boot->>Registry: new ModuleRegistry()
    Note over Registry: register(CoreMapModule, ConfigModule,<br/>SharedModule, GeoJSONModule, UIModule,<br/>ThemeEngineModule)
    Boot->>Entry: GeoLeaf.boot() exposé sur window
    Entry-->>App: Bundle core chargé
    deactivate Entry

    %% Phase 1.5: Chargement des plugins (optionnel)
    Note over App,Storage: PHASE 1.5 — Plugins (optionnel, avant boot)
    App->>Storage: Charge geoleaf-storage.plugin.js (optionnel)
    activate Storage
    Storage->>Storage: Object.assign(GeoLeaf, ~45 modules)
    Storage->>Storage: PluginRegistry.register('storage')
    Storage-->>App: Plugin Storage chargé
    deactivate Storage

    %% Phase 2: Démarrage via GeoLeaf.boot()
    Note over App,Boot: PHASE 2 — GeoLeaf.boot()
    App->>Boot: GeoLeaf.boot()
    activate Boot
    Boot->>Boot: plugins.reportPlugins()
    Boot->>Boot: startApp() (attend DOMContentLoaded si nécessaire)

    %% Phase 3: Chargement de la configuration
    Note over Boot,Config: PHASE 3 — Chargement configuration
    Boot->>Config: GeoLeaf.loadConfig({ url, profileId })
    activate Config
    Config->>Config: Fetch geoleaf.config.json
    Note over Config: Validation + Content-Type strict
    Config-->>Boot: cfg (configuration de base)
    deactivate Config

    %% Phase 4: ModuleRegistry.init()
    Note over Boot,Registry: PHASE 4 — ModuleRegistry.init()
    Boot->>Registry: applyPreset — register(gatedModule(...)) pour chaque capacité du manifeste
    Note over Registry: le gate est LU DANS init(), pas au register :<br/>un module gaté OFF est enregistré et reste inerte
    Boot->>Registry: init(null, cfgAdapter)
    Note over Registry: Tri topologique (Kahn BFS)<br/>Détection dépendances circulaires<br/>init() de chaque module dans l'ordre résolu

    %% Phase 5: Chargement du profil actif
    Note over Boot,Profile: PHASE 5 — Profil actif
    Boot->>Profile: Config.loadActiveProfileResources()
    activate Profile
    Profile->>Profile: Fetch profile.json
    Profile->>Profile: Fetch mapping.json (si normalized=false)
    Profile->>Profile: Normalisation taxonomie
    Profile-->>Profile: Événement: geoleaf:profile:loaded
    Profile-->>Boot: profileCfg
    deactivate Profile

    %% Phase 6: _app.startApp() → bootWithPreset()
    Note over Boot,Core: PHASE 6 — startApp()
    Boot->>Boot: _app.startApp() → bootWithPreset(preset, ctx)
    deactivate Boot

    Note over Boot,Core: PHASE 6.1 — Permalink (pré-carte)
    Boot->>Boot: Permalink.readAndStore() sauf modules.permalink.enabled = false

    Note over Boot,Core: PHASE 6.2 — Création carte MapLibre
    Boot->>Core: GeoLeaf.init({ map: { target, center, zoom, mapOptions }, ui: { theme } })
    activate Core
    Core->>Map: new MaplibreAdapter() → maplibregl.Map(element, options)
    activate Map
    Note over Map: MapLibre GL JS — moteur WebGL
    Map-->>Core: Instance MapLibreAdapter (IMapAdapter)
    Core-->>Boot: adapter (IMapAdapter)
    deactivate Core

    %% Phase 7: Modules secondaires (code splitting)
    Note over Boot,Modules: PHASE 7 — SUPPRIMÉE au S5 (voir bandeau en tête)

    %% Phase 7.5: Storage
    Note over Boot,Storage: PHASE 7.5 — Storage (si plugin chargé)
    alt Plugin Storage chargé
        Boot->>Storage: GeoLeaf.Storage.init({ indexedDB, cache, offline })
        activate Storage
        Storage->>Storage: IndexedDB.init() + CacheManager.init()
        Storage->>Storage: OfflineDetector.init()
        Storage-->>Boot: Storage initialisé
        deactivate Storage
    end

    %% Phase 8: UI
    Note over Boot,UI: PHASE 8 — UI
    Boot->>UI: GeoLeaf.UI.init({ map, mapContainer, config }) — thème clair ou sombre
    Boot->>UI: initUIPanels() — fautes du menu dites en console, puis GeoLeaf.UI.initShell()
    Note over UI: le gestionnaire de couches, l'échelle, les coordonnées, le filtre<br/>et la légende se montent sur geoleaf:app:ready

    %% Phase 9: un seul orchestrateur — le registre de modules
    Note over Boot,Registry: PHASE 9 — registry.init(adapter, config), ordre topologique
    Boot->>Registry: modules du preset, puis les capacités enregistrées (legend, labels, coordinates, route…)
    Note over Registry: Aucun appel direct à un init() de capacité depuis le boot

    %% Phase 10: Permalink (post-modules)
    Boot->>Boot: Permalink.applyStoredState(map) + startSync(map)

    %% Phase 11: Reveal
    Note over Boot,Map: PHASE 11 — Révélation
    Map-->>Boot: Événement: geoleaf:theme:applied
    Boot->>Boot: revealApp() — supprime #gl-loader
    Boot->>Map: nativeMap.resize() (recalcul conteneur)
    Boot->>Map: map.fitBounds(startBounds)
    Boot->>Boot: dispatchEvent(geoleaf:map:ready)
    Boot->>Boot: dispatchEvent(geoleaf:app:ready)
    Note over Boot: Application prête
    Note over Boot: Toutes les couches visibles
    deactivate Map
```

---

## Tableau des étapes critiques

| #         | Étape                       | Fichier source                                                                                             | Point de synchronisation                                                          | Erreurs courantes                                   |
| --------- | --------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------- |
| **1**     | Chargement bundle core      | `bundle-esm-entry.ts` → `geoleaf.esm.js`                                                                   | Imports Rollup (B1→B11)                                                           | Script 404, ordre incorrect                         |
| **1.5**   | Plugins + enregistrement    | `geoleaf-*.plugin.js`                                                                                      | `PluginRegistry.register()`                                                       | Plugin 404, namespace conflit                       |
| **2**     | `GeoLeaf.boot()`            | `app/boot-install.ts` → `app/boot-core.ts`                                                                 | `_app.startApp()` → `bootWithPreset()`                                            | GeoLeaf non défini                                  |
| **3**     | Config globale              | `kernel/config/geoleaf-config/`                                                                            | `GeoLeaf.loadConfig()` Promise                                                    | JSON invalide, CORS                                 |
| **4**     | Profil actif                | `kernel/config/profile.ts`                                                                                 | `loadActiveProfileResources()`                                                    | profile.json 404, mapping manquant                  |
| **4.5**   | Hook `beforeBoot` de l'hôte | `app/boot-core.ts`                                                                                         | hook awaité, watchdog suspendu                                                    | un rejet abandonne le boot (`geoleaf:boot:aborted`) |
| **4.6**   | Langue de l'interface       | `app/boot-core.ts`                                                                                         | la seule langue à afficher est chargée, avant le hook et après lui                | fichier de langue 404                               |
| **5**     | ModuleRegistry.init()       | `app/module-registry.ts`                                                                                   | Tri topologique, chaque `init()` awaité                                           | Dépendance circulaire, module manquant              |
| **6.2**   | Carte MapLibre              | `app/boot-modules/core-map-lifecycle.ts` + `MaplibreAdapter`                                               | `GeoLeaf.init()`, appelé par `CoreMapModule.init()`                               | mapId invalide, MapLibre non chargé                 |
| ~~**7**~~ | ~~Modules secondaires~~     | —                                                                                                          | **PHASE SUPPRIMÉE (S5)** — voir le bandeau en tête                                | —                                                   |
| **7.5**   | Storage + SW                | façade in-core (`globals/globals.storage.ts`) ; capacités `offline` et `pwa`, conduites par `SharedModule` | `Storage.init()` → `geoleaf:storage:initialized`                                  | IndexedDB indisponible, SW 404                      |
| **8**     | Couches GeoJSON             | `app/boot-modules/geojson.module.ts`                                                                       | `GeoJSONModule.init()` → `GeoJSON.loadFromActiveProfile()`                        | GeoJSON malformé, coords invalides                  |
| **9**     | UI                          | `app/boot-modules/ui.module.ts`                                                                            | `UIModule.init()`, qui monte l'interface autour de la carte et arme la révélation | Conteneurs DOM absents                              |
| **11**    | Reveal + events             | `app/init-reveal.ts`                                                                                       | `geoleaf:theme:applied` ; sans thème par défaut, la fin de `registry.init()`      | Bounds vides, timeout 5s de secours                 |

---

## Points de synchronisation (Promises & Événements)

### Promises critiques

```javascript
// Chaîne principale
GeoLeaf.boot();
// → _app.startApp()  →  bootWithPreset(preset, ctx)
// → GeoLeaf.loadConfig()
// → Config.loadActiveProfileResources()
// → langue de l'interface
// → hook beforeBoot (de l'hôte, s'il en passe un), puis la langue s'il l'a changée
// → _registry.init()
```

### Événements DOM

| Événement                     | Émetteur           | Quand                                                         | Utilisation                                |
| ----------------------------- | ------------------ | ------------------------------------------------------------- | ------------------------------------------ |
| `geoleaf:plugin:loaded`       | PluginRegistry     | Plugin enregistré via `register()`                            | Détection plugins                          |
| `geoleaf:config:loaded`       | Config             | Config de base chargée, AVANT le profil                       | Init carte                                 |
| `geoleaf:profile:loaded`      | Profile            | Profil actif chargé                                           | Toast notification                         |
| `geoleaf:theme:applying`      | ThemeApplier       | Début chargement thème                                        | Toast loading                              |
| `geoleaf:theme:applied`       | ThemeApplier       | Toutes les couches visibles chargées                          | Reveal, gestionnaire de couches, permalien |
| `geoleaf:map:ready`           | MaplibreAdapter    | `load` du moteur, avant le thème ; repli muet à la révélation | Analytics, hooks                           |
| `geoleaf:app:ready`           | app/init-reveal.ts | Application entièrement initialisée                           | Boot toast, metrics                        |
| `geoleaf:poi:click`           | —                  | 🛑 Déclaré, **jamais émis**                                   | S'y abonner ne déclenche rien              |
| `geoleaf:basemap:change`      | Baselayers         | Changement fond de plan                                       | Analytics                                  |
| `geoleaf:storage:initialized` | Storage            | Storage initialisé                                            | Cache ready                                |
| `geoleaf:offline`             | OfflineDetector    | Connexion perdue                                              | Mode offline                               |
| `geoleaf:online`              | OfflineDetector    | Connexion rétablie                                            | Synchronisation                            |
| `geoleaf:sw:updated`          | sw-register        | Un worker neuf s'est activé                                   | Journal, métriques                         |
| `geoleaf:sw:update-waiting`   | sw-register        | Une version neuve est installée et attend                     | Bandeau « Recharger »                      |
| `geoleaf:map:move`            | MaplibreAdapter    | Fin de déplacement carte                                      | Permalink sync                             |
| `geoleaf:map:zoom`            | MaplibreAdapter    | Fin de zoom carte                                             | Permalink sync                             |

---

## ModuleRegistry — cycle de vie

Le `ModuleRegistry` (défini dans `app/module-registry.ts`) orchestre l'initialisation en respectant les dépendances déclarées :

```typescript
// Enregistrement (dans app/boot-install.ts, avant startApp())
const _registry = new ModuleRegistry();
_registry.register(new CoreMapModule()); // id: 'core-map',     dependencies: ['config']
_registry.register(new ConfigModule()); // id: 'config',       dependencies: []
_registry.register(new SharedModule(preset.capabilities)); // id: 'shared',   dependencies: ['config']
_registry.register(new GeoJSONModule()); // id: 'geojson',      dependencies: ['config', 'core-map']
_registry.register(new UIModule()); // id: 'ui',           dependencies: ['config', 'core-map', 'shared', 'geojson']
_registry.register(new ThemeEngineModule()); // id: 'theme-engine', dependencies: ['geojson', 'ui']

// Modules de CAPACITÉ — enregistrés par le preset, gatés par la config
// (`presets/apply-preset.ts`, `moduleRegistry.register(gatedModule(...))`)

// Initialisation — tri topologique (Kahn BFS)
await _registry.init(adapter, effectiveCfg, { onModuleError, shouldContinue });

// Accès après init
const geojson = _registry.get<GeoJSONModule>("geojson");
_registry.has("ui"); // → true
_registry.getUISlots(); // → IModuleUISlot[] : ce que les modules offrent au menu
_registry.destroy(); // teardown en ordre inverse
```

> ⚠️ **Ce bloc décrivait l'état d'AVANT le S6, et il le décrivait au présent — corrigé le
> 11/08/2026.** Il annonçait **huit** modules noyau ; il y en a **six**, et `boot-install.ts:110`
> le dit sur place : _« 6 kernel modules, not 8. `SecurityModule` and `APIModule` were
> wrappers whose init()/destroy() had become empty »_. Aux deux retirés s'ajoutaient trois
> classes qui **n'existent pas** (`POIModule`, dissous au S9 ; `TableModule` ; `SearchModule`)
> et une qui existe mais **manquait** (`ThemeEngineModule`). Les six identifiants et leurs
> `dependencies` ci-dessus sont relevés dans `app/boot-modules/*.module.ts`, un fichier à la fois.
>
> 🛑 **Aucune gate ne pouvait le voir**, et c'est le point : `SPECS-PATHS` garde les CHEMINS
> cités, pas les noms de classes ; les trois guards gardent des TABLES nommées ;
> `validate-docs-examples` ne connaît que sa deny-list, où ces noms ne figurent pas. Un nom de
> classe cité dans une fiche n'a **aucun vérificateur** — c'est la classe de défaut que la
> relecture du 11/08 a mesurée sur les nombres, et qui vaut aussi pour les symboles.

### Enregistrement public (modules tiers)

```javascript
// Avant GeoLeaf.boot()
GeoLeaf.registry.register(new MyCustomModule());
```

⚠️ **« Avant » n'est pas indicatif, et depuis le 07/08/2026 le kernel le DIT** (socle-init 7.2).
Un `register()` postérieur à `init()` est toujours accepté et le module est bien stocké — mais,
pour l'application en cours, **deux choses n'auront pas lieu**, et elles étaient l'une et
l'autre silencieuses :

1. son `init()` n'est pas appelé — la boucle d'init a tourné une fois, sur un ordre topologique
   calculé avant que ce module n'existe ; il l'est à partir du montage suivant. Son `destroy()`,
   lui, est bien appelé au démontage ;
2. **son créneau UI n'est pas rendu avant le montage suivant.** Le menu est composé **une fois par
   boot**, depuis `registry.getAll()`, et rien ne le rejoue entre deux. Une fonction déclarée là est
   stockée, et dessinée au prochain boot seulement.

C'est le point 2 qui faisait chercher un problème d'ORDRE là où il n'y en avait pas : le module
**est** enregistré, l'introspection le confirme, et rien n'apparaît. `ModuleRegistry.register()`
émet désormais, pour un module qui porte un créneau UI, un `Log.warn` nommant le module, les
deux conséquences, et la voie supportée —
`GeoLeaf.plugins.registerLazyForAction()`, qui déclare le créneau **avant** le boot et charge le
bundle à la demande.

⚠️ **Le diagramme ci-dessous ne cite plus `GeoLeaf._loadAllSecondaryModules()`**, supprimé au S5
avec toute la machinerie `src/lazy/`, comme l'écrit `bundle-esm-entry.ts:20-25` : la ligne a été
retirée le 11/10/2026. Le reste du diagramme n'a pas été re-mesuré à cette occasion — sa séquence
entière reste à relire contre le code.

---

## Mécanisme de reveal

L'application est révélée (`#gl-loader` masqué) quand le thème de départ est appliqué ; un profil
sans thème par défaut l'est quand `registry.init()` a rendu la main, et un minuteur de 5 s révèle
dans tous les cas où rien de cela n'est arrivé :

```
GeoLeaf.boot()
    └── _app.startApp() → bootWithPreset()
            ├── loadConfig → loadActiveProfileResources → hook beforeBoot
            └── _registry.init()
                    ├── CoreMapModule.init() → GeoLeaf.init() → carte MapLibre créée
                    │       └── (load du moteur) → dispatch geoleaf:map:ready
                    ├── GeoJSONModule.init() → couches du profil chargées
                    ├── UIModule.init() → setupReveal() arme la révélation + minuteur 5 s
                    ├── ThemeEngineModule.init() → thème par défaut appliqué
                    │       └── → dispatch geoleaf:theme:applying, puis geoleaf:theme:applied
                    └── [revealApp() sur theme:applied ; sans thème, à la sortie de registry.init()]
                            ├── #gl-loader → gl-loader--fade → display:none
                            ├── nativeMap.resize() (recalcul container)
                            ├── map.fitBounds(startBounds)
                            ├── geoleaf:map:ready — muet, déjà émis pour cette carte
                            └── dispatch geoleaf:app:ready
```

---

## Modes d'initialisation profil

### Mode layers-only (V2, recommandé)

```json
// profile.json — couches déclarées dans `layers`
{
    "layers": [
        {
            "id": "poi-restaurants",
            "type": "geojson",
            "url": "data/restaurants.geojson",
            "normalized": true,
            "clustering": true
        }
    ]
}
```

**Flux :** Config → Profile → `GeoJSONModule.init()` → `GeoJSON.loadFromActiveProfile()` → MapLibre

### Le mode « legacy » n'existe plus

`config.data.useLegacyProfileData`, qui chargeait `poi.json` et `routes.json` séparément puis
appelait `POI.init()` et `Route.draw()`, n'a plus aucun lecteur : un point est une entité d'une
couche GeoJSON ordinaire, et un itinéraire relève de la capacité `route`.

---

## Mesures de performance

GeoLeaf émet des marques `performance.mark()` utilisables via les DevTools :

```javascript
// Marques émises automatiquement
performance.mark("geoleaf:initApp:start"); // début de bootWithPreset()
performance.mark("geoleaf:initApp:ready"); // application révélée
performance.measure("geoleaf:startup-total", "geoleaf:initApp:start", "geoleaf:initApp:ready");

// Callback optionnel (passé à GeoLeaf.boot)
GeoLeaf.boot({
    onPerformanceMetrics: (metrics) => {
        console.log(metrics.startupTotalMs); // durée totale démarrage
        console.log(metrics.timeToMapReadyMs); // temps jusqu'à la marque geoleaf:initApp:ready (la révélation)
        console.log(metrics.timeToAppReadyMs); // temps jusqu'à geoleaf:app:ready
    },
});
```

🛑 **La marque `geoleaf:initApp:ready` et la mesure `geoleaf:startup-total` sont posées AVANT
`geoleaf:app:ready`** (`app/init-reveal.ts`), et avant l'émission de repli de `geoleaf:map:ready`
— que l'adaptateur a d'ordinaire déjà émis au `load` du moteur. Le lecteur des métriques
(`utils/performance/runtime-metrics.ts`) répond à `geoleaf:app:ready` de façon synchrone et lit la
DERNIÈRE mesure présente : posées après les événements, elles rendaient `null` au premier démarrage
de la page, puis les chiffres du démarrage précédent à chaque remontage (corrigé en core 3.19.1,
gardé par `__tests__/app/mount-remount.test.ts`).

---

## Gestion d'erreurs

Un démarrage qui ne peut pas aboutir **le dit** : `geoleaf:boot:failed`, et l'écran d'échec
dessiné dans le voile `#gl-loader` (`app/boot-failure.ts`, `app/boot-failure-screen.ts`). Avant,
chacun des cas ci-dessous finissait par une ligne de console et un `return` : le spinner tournait
indéfiniment.

L'événement est **annulable** : un hôte qui appelle `preventDefault()` dessine sa propre
interface, et une page sans voile ne reçoit aucun DOM. S'abonner **avant** `GeoLeaf.boot()`.

Quand l'échec est une requête **refusée par le serveur** — la configuration ou `profile.json` —, la
charge porte `status`, le statut HTTP (core 3.22.0) : c'est ce qui distingue « accès refusé » de
« serveur en panne ». La clé est **absente**, jamais `undefined`, sans réponse HTTP. `mount()` le rend
sur `GeoLeafMountError.status`, et chaque entrée de `failures[]` de `geoleaf:profile:failed` le porte
aussi. Le message, lui, est en anglais et destiné au journal.

| Échec                                                                              | `reason`                        | Écran                | Ensuite                                                               |
| ---------------------------------------------------------------------------------- | ------------------------------- | -------------------- | --------------------------------------------------------------------- |
| `geoleaf.config.json` introuvable ou invalide, ou promesse de `loadConfig` rejetée | `config`                        | Recharger            | le boot s'arrête                                                      |
| `profile.json` introuvable, JSON invalide ou structure refusée                     | `profile`                       | Recharger            | `geoleaf:profile:failed` (`fatal: true`) ; le boot s'arrête           |
| Ressource **déclarée** du profil en échec — cascade, ou absente du bundle          | —                               | Continuer quand même | `geoleaf:profile:failed` (`fatal: false`) ; la révélation est retenue |
| Aucun moteur MapLibre GL JS (ni `globalThis.maplibregl`, ni l'option `maplibregl`) | `engine`                        | Recharger            | aucune carte                                                          |
| WebGL2 indisponible (`GPUInitializationError`)                                     | `webgl`                         | Recharger            | aucune carte                                                          |
| Étendue absente, ou construction de la carte en échec                              | `map`                           | Recharger            | aucune carte                                                          |
| Un module de la chaîne d'interface jette (`ui`, ou un module dont `ui` dépend)     | `module` (`module` le nomme)    | Recharger            | les modules suivants ne démarrent pas                                 |
| Le registre refuse le graphe (dépendance circulaire, dépendance non enregistrée)   | `module`                        | Recharger            | aucun module ne démarre                                               |
| Tout autre module jette pendant `registry.init()`                                  | —                               | Continuer quand même | `geoleaf:module:failed` ; ses dépendants sautés, les autres démarrent |
| Aucune révélation après `watchdogMs` (45 s par défaut)                             | `timeout` (`provisional: true`) | Recharger            | une révélation tardive retire l'écran                                 |
| Exception hors de toute étape                                                      | `internal`                      | Recharger            | —                                                                     |

- **Le watchdog est suspendu pendant `beforeBoot`**, qui peut attendre un humain (passerelle
  d'authentification) ; il repart pour une période complète ensuite.
- **« Continuer » n'existe que si une carte peut s'afficher** : l'écran d'attention apparaît au
  moment où l'application serait révélée, donc une fois la carte construite.
- **Une ressource que le profil ne déclare pas n'est jamais signalée** ; un bundle en échec que
  la cascade rattrape non plus.
- **Un module qui jette est jugé par ce qui dépend de lui** (`ModuleRegistry.init(…, { onModuleError })`).
  Isolé, il n'apparaît plus dans `getActiveModules()`, pas plus que ses dépendants, et `destroy()`
  n'appelle pas ceux qui n'ont pas démarré. Une fois l'application révélée, l'écran cède la place à
  un avertissement qui nomme le module.
- **Le diagnostic** (Copier, Télécharger) porte les dernières entrées du journal — `GeoLeaf.Log`,
  le logger du boot et, depuis `GeoLeaf.boot()`, les erreurs non capturées — **rédigées** : identifiants
  d'URL, paramètres secrets, `Bearer` et `Basic`, JWT, membres JSON sensibles, adresses e-mail.
- **`beforeBoot` qui lève n'est pas un échec** : `geoleaf:boot:aborted`, le voile est masqué, et
  aucun écran n'est dessiné — l'hôte possède cette interface.
- **`Core.destroy()` pendant le boot n'est pas un échec non plus** (24/09/2026) : quand un module
  échoue sur une carte que l'hôte a détruite, le boot s'interrompt par la même sortie —
  `geoleaf:boot:aborted` avec `reason: "destroyed"`, voile masqué, aucun écran. Le registre des
  cartes s'en souvient (`wasDestroyed`, interne) : l'adaptateur, réinitialisable, ne le peut pas.
  Mesuré avant : le module `ui` levait « map is not ready », le boot échouait, et l'écran d'échec
  restait par-dessus la carte que l'hôte venait de recréer.
- **Démonter pendant le boot n'est pas un échec** (3.13.0) : `unmount()` sur la poignée de
  `GeoLeaf.mount()`, ou un `mount()` qui prend la main, rejette `ready` (`"unmounted"`), émet
  `geoleaf:boot:aborted` avec `reason: "unmounted"` et masque le voile. Le boot s'arrête à son
  point d'arrêt suivant — après la configuration, après le profil, après `beforeBoot`, entre deux
  modules — sans rien signaler de plus. Le démontage attend cet arrêt avant de détruire le
  registre puis la carte (`CDC_kernel.md`, §Cycle de vie de l'application).

### ModuleRegistry — dépendance circulaire

```javascript
// Exemple : ModuleA dépend de ModuleB qui dépend de ModuleA
// GeoLeafError: ModuleRegistry: circular dependency detected: A → B → A
// Solution: revoir les déclarations `dependencies` dans les modules concernés
```

### Reveal non déclenché

```javascript
// geoleaf:theme:applied non émis → timeout de sécurité 5s
// Vérifier :
// 1. BaseLayers.init() appelé avec config valide
// 2. Pas d'erreur dans ThemeApplier
// 3. Aucune exception bloquante dans bootWithPreset()
```

---

## Debugging

### Ordre des requêtes réseau attendu

1. `profiles/geoleaf.config.json`
2. `profiles/{profileId}/profile.json`
3. `profiles/{profileId}/mapping.json` (si `normalized: false`)
4. `profiles/{profileId}/data/*.geojson` (parallèle)
5. Tuiles de basemap MapLibre (vecteur ou raster)
6. Chunks statiques ESM `dist/chunks/*.js` — produits par le code-splitting Rollup, PAS par un chargement à la demande

### Breakpoints recommandés

> ⚠️ **Re-situés le 11/08/2026.** Les cinq points portaient des numéros de ligne
> dans `app/boot.ts` et `app/init.ts` : `packages/core/src/app/boot.ts` **fait 35 lignes** depuis que la séquence en
> est sortie (c'est « une liaison, pas un boot », dit son propre en-tête), et `app/init.ts`
> **n'existe plus** — ce que l'encart de tête de ce document annonçait déjà, en demandant de
> les re-situer. Ils sont désormais ancrés sur des **fonctions**, pas sur des lignes : un
> débogueur s'y arrête aussi bien, et une fonction renommée se voit, là où une ligne décalée
> ne se voit pas.

1. `app/boot-install.ts` → `installBoot(preset)` — enregistrements des modules kernel, ancrages
   `GeoLeaf._registry`, pose de la façade `GeoLeaf.boot()`
2. `app/boot-core.ts` → `bootWithPreset(preset, ctx)` — **entrée réelle de la séquence**, liée à
   `_app.startApp`
3. `app/boot-core.ts` → juste après `_registry.init()` — l'orchestrateur unique ;
   c'est lui qui appelle les `init()` de modules dans l'ordre topologique
4. `app/boot-modules/core-map-lifecycle.ts` → `CoreMapLifecycle.init()` — **création de la
   carte** (le module `CoreMapModule.init()` n'y délègue qu'en une ligne)
5. `app/init-reveal.ts` → `revealApp(reason)` — masquage du loader, fin de boot perçue
6. `kernel/api/plugin-registry.ts` → `register()` — plugin enregistré

---

## Références

- **Sources** : `packages/core/src/bundle-esm-entry.ts`, `packages/core/src/app/boot.ts`, `packages/core/src/app/module-registry.ts`
- **Contrats** : `packages/core/src/contracts/map-adapter.contract.ts`, `packages/core/src/contracts/core-module.contract.ts`
- **Adaptateur** : `packages/core/src/adapters/maplibre/`
- **Kernel** : `packages/core/src/kernel/` · **Capacités** : `packages/core/src/capabilities/`
- **Plugins** : `packages/plugins/offline-ui/`, `packages/plugins/editor/`
- **Tests** : `packages/core/__tests__/`, `e2e/`

> ⚠️ _Relu contre le disque le 10/08/2026, avant publication : cette liste citait
> `packages/core/src/app/init.ts` et `packages/plugins/addpoi/`, **qui n'existent ni l'un ni
> l'autre**. Le premier est déjà donné pour disparu par l'encart de tête de ce document, à
> quatre cents lignes d'ici — une liste de références n'est pas relue quand on corrige le
> corps, et c'est exactement ainsi qu'un document reste faux par un bout. `addpoi` a fusionné
> dans `editor` le 05/08/2026._

---

**Dernière mise à jour :** mars 2026

**Version GeoLeaf :** 2.0.0 — Platform V2
