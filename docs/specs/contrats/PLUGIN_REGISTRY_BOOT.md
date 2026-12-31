# Schéma d'architecture — Core, Plugins, Registry, Boot Sequence

> Annexe **vivante** du [`PLUGIN_ARCHITECTURE_SPEC.md`](PLUGIN_ARCHITECTURE_SPEC.md) : elle suit le
> code, elle n'est pas gelée. Le chargement paresseux d'un plugin passe par
> `PluginRegistry.registerLazy(name, resolver)` et `.load()` (`kernel/api/plugin-registry.ts`).

**Produit :** `@geoleaf/core` — la version est celle de `packages/core/package.json`

📌 **Ancrage des chemins.** Un chemin cité sans racine se lit depuis `packages/core/src/`. Un
chemin qui commence par `packages/`, `scripts/`, `profiles/`, `apps/` ou `docs/` est relatif à la
**racine du dépôt**.

> **Annexe de référence du [Plugin Contract v1](PLUGIN_ARCHITECTURE_SPEC.md).** Document **descriptif et vivant** (il suit le code). Les règles **normatives figées** vivent dans [`PLUGIN_ARCHITECTURE_SPEC.md`](PLUGIN_ARCHITECTURE_SPEC.md) — en cas de divergence, la spec prévaut.

---

## 1. Vue d'ensemble

GeoLeaf est structuré autour d'un **core MIT** et de **plugins MIT optionnels**. Le core initialise l'application via deux registres complémentaires :

- **PluginRegistry** (`kernel/api/plugin-registry.ts`) — registre léger de plugins et modules lazy chargés à runtime. Surface publique via `GeoLeaf.plugins.*`.
- **ModuleRegistry** (`app/module-registry.ts`) — orchestrateur de cycle de vie des modules internes via graphe de dépendances (tri topologique). Surface publique via `GeoLeaf.registry`.

Un plugin monte lui-même son namespace (`GeoLeaf.Connector`, `GeoLeaf.Editor`, etc.) ou enrichit un namespace du core (`offline-ui` branche son interface sur la façade `GeoLeaf.Storage`), et se déclare au PluginRegistry par `register()`.

---

## 2. Schéma logique

```mermaid
flowchart TD
    A[GeoLeaf Core MIT<br/>geoleaf.esm.js] --> B[globals/<br/>APIController]
    B --> C[GeoLeaf.plugins<br/>PluginRegistry]
    B --> M[GeoLeaf.registry<br/>ModuleRegistry]
    C --> D[Plugin Connector]
    C --> E[Plugin Editor]
    M --> MB[CoreMapModule]
    M --> MC[ConfigModule]
    M --> MD[SharedModule]
    M --> ME[GeoJSONModule]
    M --> MF[UIModule]
    M --> MG[ThemeEngineModule]
    M --> MI[modules de CAPACITÉ — gatés par le preset]
    B --> F[GeoLeaf.boot]
    D --> G[GeoLeaf.Connector]
    E --> H[GeoLeaf.Editor.AddForm]
    F --> I[startApp + ModuleRegistry.init]
    I --> J[MapLibre GL JS via IMapAdapter]
    K[Plugins] -->|"s'abonnent eux-mêmes aux événements"| F
```

> Les modules noyau sont enregistrés par `app/boot-install.ts`, ceux des capacités par le preset
> (`presets/apply-preset.ts`), gatés par la config.

---

## 3. Boot sequence (runtime)

```mermaid
sequenceDiagram
    participant U as User Agent
    participant C as Core Bundle
    participant S as Connector Plugin
    participant P as Editor Plugin
    participant PR as PluginRegistry
    participant MR as ModuleRegistry
    participant B as GeoLeaf.boot()

    U->>C: Load geoleaf.esm.js
    C->>PR: register('core')
    C->>MR: register(CoreMapModule, ConfigModule, SharedModule,<br/>GeoJSONModule, UIModule, ThemeEngineModule)
    U->>S: Load geoleaf-connector.plugin.js (optionnel)
    S->>PR: register('connector')
    U->>P: Load geoleaf-editor.plugin.js (optionnel)
    P->>PR: register('editor')
    U->>B: call GeoLeaf.boot()
    B->>B: plugins.reportPlugins()
    B->>C: _app.startApp() → bootWithPreset(preset, ctx)
    B->>C: GeoLeaf.loadConfig(geoleaf.config.json)
    B->>MR: Pass 1 + Pass 2 — déclarations et modules de capacité du preset
    B->>C: Config.loadActiveProfileResources()
    B->>C: langue de l'interface
    B->>B: hook beforeBoot de l'hôte (s'il en passe un)
    B->>C: langue de l'interface, si le hook l'a changée
    B->>MR: init(adapter, effectiveCfg, options) — tri topologique
    MR->>C: CoreMapModule.init() → GeoLeaf.init() → MaplibreAdapter → MapLibre GL JS
    MR->>C: SharedModule.init() → capacités pwa puis offline (si modules.pwa ET modules.offline)
    B->>B: révélation → dispatch geoleaf:app:ready
    Note over S,P: les plugins s'abonnent eux-mêmes aux événements du boot<br/>(geoleaf:map:ready, geoleaf:app:ready) — le boot ne les appelle pas
```

---

## 4. PluginRegistry — API détaillée

Source : `packages/core/src/kernel/api/plugin-registry.ts`

### Structure interne

```typescript
// _registry : Map<name, PluginEntry>
interface PluginEntry {
    name: string;
    version: string | null;
    loaded: boolean;
    loadedAt: number; // timestamp ms
    requires: string[]; // dépendances obligatoires
    optional: string[]; // dépendances optionnelles
    label: string;
    healthCheck: (() => boolean) | null;
}

// _lazyResolvers : Map<name, () => Promise<void>>
// Peuplé par l'hôte (apps/geoleaf-app/init.js, par exemple) via registerLazy(), avant GeoLeaf.boot()
```

### Méthodes publiques

```typescript
// Enregistrement (appelé par les plugins et globals.js)
PluginRegistry.register(name: string, metadata?: {
    version?: string;
    requires?: string[];
    optional?: string[];
    label?: string;
    healthCheck?: () => boolean;
}): void;

// Enregistrement lazy (appelé par l'hôte, avant GeoLeaf.boot())
PluginRegistry.registerLazy(name: string, resolver: () => Promise<void>): void;

// Fonctions du menu offertes avant le bundle ; le premier clic sur l'une d'elles le charge
PluginRegistry.registerLazyForAction(action: string, pluginName: string, ui?: PluginLazyUI): void;

// Requête d'état
PluginRegistry.isLoaded(name: string): boolean;
PluginRegistry.canActivate(name: string): boolean;  // vérifie requires[]
PluginRegistry.getLoadedPlugins(): string[];
PluginRegistry.getAvailableModules(): string[];     // chargés + lazy disponibles
PluginRegistry.getInfo(name: string): PluginEntry | null;
PluginRegistry.isLazyAvailable(name: string): boolean;
PluginRegistry.isLazyAction(action: string): boolean;
PluginRegistry.ensureLoadedForAction(action: string): Promise<void>;

// Capacités et chargeurs de couche
PluginRegistry.registerCapability(decl: ICapabilityDeclaration): void;
PluginRegistry.registerLayerLoader(pluginId: string, loader: PluginLayerLoader): void;
PluginRegistry.getLayerLoader(pluginId: string): PluginLayerLoader | undefined;

// Chargement lazy
PluginRegistry.load(name: string): Promise<void>;   // rejette si inconnu

// Rapport console (appelé par GeoLeaf.boot)
PluginRegistry.reportPlugins(): void;                // silencieux si core-only
```

### Événements émis

| Événement                    | Quand                              |
| ---------------------------- | ---------------------------------- |
| `geoleaf:plugin:loaded`      | Plugin enregistré via `register()` |
| `geoleaf:plugin:lazy-loaded` | Module lazy chargé avec succès     |
| `geoleaf:plugin:failed`      | Échec du chargement lazy           |

---

## 5. ModuleRegistry — cycle de vie

Source : `packages/core/src/app/module-registry.ts`

### Algorithme d'initialisation

```
register(module) [0..N fois]
    ↓
init(adapter, config)
    ├── _topoSort()  ← Kahn's BFS
    │     ├── Validation : toutes les dépendances déclarées sont enregistrées
    │     ├── Calcul in-degree et adjacence inverse
    │     ├── Queue BFS depuis les modules sans dépendances
    │     └── Si cycle → DFS pour trouver le chemin → GeoLeafError "A → B → A"
    │
    └── Pour chaque module dans l'ordre résolu :
            ├── arrêt si options.shouldContinue() rend false
            ├── saut si un module dont il dépend a échoué
            └── await module.init(adapter, config)
                  └── s'il jette : options.onModuleError décide — "continue" isole
                      le module et saute ses dépendants, sinon init() rejette
```

### Teardown

```
destroy()
    └── Pour chaque module dans l'ordre INVERSE d'initialisation :
            module.destroy()  ← erreurs loguées mais n'interrompent pas le teardown
```

### Accès public via `GeoLeaf.registry`

```typescript
// Avant GeoLeaf.boot() — enregistrement de modules tiers
GeoLeaf.registry.register(new MyCustomModule());

// Après init() — accès aux modules
const geojson = GeoLeaf.registry.get<GeoJSONModule>("geojson");
GeoLeaf.registry.has("legend"); // → boolean
GeoLeaf.registry.getAll(); // → readonly ICoreModule[]
GeoLeaf.registry.getUISlots(); // → IModuleUISlot[] : ce que les modules offrent au menu
```

---

## 6. APIController

Source : `packages/core/src/kernel/api/controller.ts`

Orchestrateur principal des opérations API GeoLeaf. Gère trois managers spécialisés :

| Manager          | Classe                     | Rôle                                   |
| ---------------- | -------------------------- | -------------------------------------- |
| `module`         | `APIModuleManager`         | Accès aux modules par nom              |
| `initialization` | `APIInitializationManager` | `init()`, `loadConfig()`, `setTheme()` |
| `factory`        | `APIFactoryManager`        | `createMap()` (multi-cartes)           |

Instanciation lazy : le contrôleur n'est créé qu'au premier accès via `GeoLeaf._APIController` (getter).

```typescript
// Méthodes publiques
GeoLeaf.init(options); // → IMapAdapter
GeoLeaf.loadConfig(input); // → Promise<config>
GeoLeaf.setTheme(theme); // → boolean
GeoLeaf.createMap(targetId, options); // → IMapAdapter (multi-carte)
```

---

## 7. Contrats de responsabilité

### Core

- Cycle de vie global (`boot`, `loadConfig`, `init`, `setTheme`)
- API publique et PluginRegistry
- ModuleRegistry (orchestration modules internes)
- Guards de compatibilité (`checkPlugins`)
- Adaptateur MapLibre via `IMapAdapter`
- Sécurité (XSS)

### Offline UI

- L'interface du hors-ligne (fenêtre de cache, alertes de quota et d'éviction), branchée sur la
  façade `GeoLeaf.Storage`
- IndexedDB, cache offline et synchronisation ne sont pas à elle : c'est la capacité in-core
  `offline` ; le Service Worker est la capacité `pwa`

### Editor

- Formulaire de saisie, placement, upload image, validation
- Namespace principal : `GeoLeaf.Editor` (le formulaire : `GeoLeaf.Editor.AddForm`)

---

## 8. Règles d'intégration

1. **Toujours charger le core en premier** (`geoleaf.esm.js`).
2. **Charger les plugins eager avant `GeoLeaf.boot()`, et déclarer les paresseux (`registerLazy`) avant lui** — un plugin qui s'abonne à un événement du boot à son import doit être chargé avant cet événement (`beforeBoot` est le dernier point pour le faire selon le profil).
3. **Enregistrer les modules tiers avant `GeoLeaf.boot()`** via `GeoLeaf.registry.register()`.
4. **Activer les options côté profil** (`modules.offline.enabled` et `modules.pwa.enabled` pour le hors-ligne, `modules.editor.enabled` pour la saisie).
5. **Ne jamais supposer la présence d'un plugin** sans vérification runtime via `GeoLeaf.plugins.isLoaded()`.
6. **Ne jamais importer `@geoleaf-plugins/*` depuis `packages/core/src/`** (règle no-plugin-in-core — frontière d'architecture ; vérifiée en CI, en pre-commit et dans `ci:local`).

---

## 9. Bundle allégé

GeoLeaf livre un seul bundle. Une entrée qui n'a pas besoin d'une capacité (`pwa`, `offline`…) la
laisse hors de son manifeste, et elle sort du bundle par tree-shaking : la recette est
`packages/core/examples/minimal/entry.ts`, les modules restants sont gatés par `presets/apply-preset.ts`.

---

## 10. Références

- [INITIALIZATION_FLOW.md](INITIALIZATION_FLOW.md) — séquence d'initialisation complète
- [MODULE_CONTRACT.md](MODULE_CONTRACT.md) — contrats de modules et frontières lazy
- `packages/core/src/kernel/api/plugin-registry.ts` — implémentation `PluginRegistry`
- `packages/core/src/app/module-registry.ts` — implémentation `ModuleRegistry` (source de vérité de l'ordre d'init)
- `packages/core/src/contracts/core-module.contract.ts` — `ILifecycleModule` / `IUISlotModule` / `ICoreModule`
- `packages/core/src/contracts/map-adapter.contract.ts` — `IMapAdapter`
- `packages/plugins/offline-ui/docs/` — documentation du plugin

⚠️ _Ces chemins sont cités en **code inline**, pas en liens : un lien relatif depuis
`docs/specs/contrats/` vers `packages/core/src/` traverse trois niveaux et casse au
premier déplacement de l'un ou de l'autre. Les six liens de la version précédente étaient
tous morts — ils avaient été écrits pour un emplacement antérieur du document._

---

**Version GeoLeaf :** celle de `packages/core/package.json`
