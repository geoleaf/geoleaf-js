# GeoLeaf — Flux d'initialisation

> **Annexe de référence du [Plugin Contract v1](PLUGIN_ARCHITECTURE_SPEC.md).** Document **descriptif et vivant** : il suit
> le code de démarrage. Les règles **normatives figées** vivent dans
> [`PLUGIN_ARCHITECTURE_SPEC.md`](PLUGIN_ARCHITECTURE_SPEC.md) ; en cas de divergence, la spécification prévaut.

📌 **Ancrage des chemins.** Un chemin cité sans racine se lit depuis `packages/core/src/`. Un
chemin qui commence par `packages/`, `scripts/`, `profiles/`, `apps/` ou `docs/` est relatif à la
**racine du dépôt**.

---

## Vue d'ensemble

Le démarrage a deux phases :

- **Phase A, à l'import.** Le bundle pose les façades `GeoLeaf.*` et enregistre les modules du noyau. Aucune requête de
  l'application ne part.
- **Phase B, à l'appel de `GeoLeaf.boot()`.** La configuration et le profil sont lus, puis le `ModuleRegistry` démarre les
  modules dans l'ordre de leurs dépendances (tri topologique).

Le moteur cartographique est MapLibre GL JS, atteint par l'adaptateur `adapters/maplibre/`. La raison de cet ordre est dans
[`CDC_kernel.md`](../CDC_kernel.md), §Séquence de boot.

---

## Diagramme de séquence — Initialisation complète

```mermaid
sequenceDiagram
    participant H as Page hôte
    participant G as globals/globals.ts
    participant I as app/boot-install.ts
    participant B as app/boot-core.ts
    participant C as kernel/config
    participant R as ModuleRegistry
    participant M as MapLibre (IMapAdapter)
    participant V as app/init-reveal.ts

    Note over H,I: PHASE A — à l'import, aucun réseau applicatif
    H->>G: import de geoleaf.esm.js
    G->>G: core, config, geojson, ui, storage, api (dans cet ordre)
    G->>I: app/boot.ts appelle installBoot(FULL)
    I->>R: register des 6 modules noyau
    I-->>H: GeoLeaf.boot, GeoLeaf.mount, GeoLeaf.registry

    Note over H,V: PHASE B — GeoLeaf.boot()
    H->>I: GeoLeaf.boot(options)
    I->>B: DOM prêt, bootWithPreset
    B->>B: watchdog armé (45 s), voile affiché
    B->>C: loadConfig
    C-->>B: geoleaf:config:loaded
    B->>R: Pass 1 déclarations, Pass 2 modules de capacité
    B->>C: loadActiveProfileResources
    C-->>B: geoleaf:profile:loaded
    B->>B: langue de l'interface
    B->>H: beforeBoot (watchdog suspendu)
    B->>B: langue, si le hook l'a changée
    B->>R: init(adapter, config effective)
    R->>M: core-map : vue de départ, création de la carte
    M-->>H: geoleaf:map:ready (load du moteur)
    R->>R: shared : i18n, pwa, puis offline (non attendu)
    R->>R: geojson : couches du profil
    R->>R: ui : interface, fonds, setupReveal (minuteur 5 s)
    R->>R: capacités, puis theme-engine : thème de départ
    R-->>V: geoleaf:theme:applied
    V->>V: voile retiré, resize, fitBounds
    V-->>H: geoleaf:app:ready
```

---

## Les étapes

### Phase A — à l'import

| Étape            | Ce qui se passe                                                                                                                 | Fichier                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Page             | `boot-guard.js` (écran de secours si le moteur n'arrive pas), MapLibre, le bundle, les plugins chargés d'emblée, puis `init.js` | `apps/geoleaf-app/index.html`        |
| Façades          | Core, configuration, GeoJSON, interface, stockage, puis API et `PluginRegistry` en dernier. Chaque `setup` est appelé une fois  | `globals/globals.ts`                 |
| Modules du noyau | `installBoot(FULL)` les enregistre, pose `GeoLeaf.registry`, `GeoLeaf.boot()` et `GeoLeaf.mount()`                              | `app/boot.ts`, `app/boot-install.ts` |

Un plugin chargé d'emblée s'enregistre ici, avant `boot()`. Un plugin paresseux est seulement déclaré, par
`GeoLeaf.plugins.registerLazy()`.

### Phase B — `GeoLeaf.boot()`

| #     | Étape                                                                                                                                         | Fichier                                   | Ce qui peut l'arrêter                                    |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------- |
| **1** | Attente du DOM, surveillance armée (45 s), voile affiché                                                                                      | `app/boot-install.ts`, `app/boot-core.ts` | —                                                        |
| **2** | Choix du profil : option `profile` ; `sessionStorage` `gl-selected-profile`, lu une fois ; `localStorage` `gl-profile` ; `data.activeProfile` | `app/boot-core.ts`                        | un identifiant refusé est ignoré, avec un avertissement  |
| **3** | Configuration : option `config` ; `configUrl` ; `geoleaf.config.json` du dossier des profils                                                  | `kernel/config/geoleaf-config/`           | fichier introuvable, JSON invalide                       |
| **4** | Déclaration des capacités (passe 1), puis enregistrement de leurs modules (passe 2). Aucune configuration n'est lue ici                       | `presets/apply-preset.ts`                 | —                                                        |
| **5** | Profil actif : `profile.json`, puis le bundle du profil, ou ses fichiers un à un                                                              | `kernel/config/profile.ts`                | `profile.json` introuvable ou refusé                     |
| **6** | Langue de l'interface                                                                                                                         | `app/boot-core.ts`                        | —                                                        |
| **7** | `beforeBoot` de l'hôte, attendu, surveillance suspendue ; puis la langue de nouveau, si le hook l'a changée                                   | `app/boot-core.ts`                        | un rejet abandonne le démarrage (`geoleaf:boot:aborted`) |
| **8** | `registry.init()` : chaque module dans l'ordre des dépendances                                                                                | `app/module-registry.ts`                  | dépendance circulaire ou absente                         |
| **9** | Révélation                                                                                                                                    | `app/init-reveal.ts`                      | —                                                        |

### Dans `registry.init()`

L'ordre est calculé, il ne se lit nulle part dans le code. Pour les modules du noyau, il donne :

| Module         | Ce qu'il fait                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `config`       | Rend la configuration effective : celle de l'application et celle du profil, fusionnées                                                                                                                            |
| `core-map`     | Lit la vue portée par l'adresse, choisit la vue de départ, crée la carte (`app/boot-modules/core-map-lifecycle.ts`)                                                                                                |
| `shared`       | Textes, contrôle des plugins, puis `pwa` et `offline`. Le moteur hors ligne ne démarre que si `modules.offline.enabled` et `modules.pwa.enabled` valent `true` ; il est chargé par `import()` et n'est pas attendu |
| `geojson`      | Charge les couches du profil ; les couches différées ne sont pas attendues                                                                                                                                         |
| `ui`           | Interface autour de la carte, fonds de carte, révélation armée, avec un minuteur de 5 s                                                                                                                            |
| `theme-engine` | Applique le thème de départ, en dernier                                                                                                                                                                            |

Les modules des capacités (`presets/manifest.full.ts`) s'intercalent selon leurs dépendances. La plupart se montent sur
`geoleaf:app:ready`. **Leur activation est jugée dans `init()`, sur la configuration effective** : un `enabled: false` posé
dans le profil est honoré, et le module reste enregistré, inerte.

---

## Points de synchronisation (Promises & Événements)

### Chaîne principale

```javascript
GeoLeaf.boot();
// → bootWithPreset(preset, ctx)
// → GeoLeaf.loadConfig()
// → Config.loadActiveProfileResources()
// → langue de l'interface
// → beforeBoot (de l'hôte, s'il en passe un), puis la langue s'il l'a changée
// → registry.init()
```

### Événements DOM

Émis sur `document`, sauf `geoleaf:geojson:layers-loaded`, émis sur la carte (sur `document`, le même moment s'appelle
`geoleaf:layers:initial-loaded`). Les charges typées sont dans `contracts/event-bus.contract.ts`, qui ne les porte pas toutes.

| Événement                                         | Émetteur                        | Quand                                                                                                      |
| ------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `geoleaf:plugin:loaded`                           | `PluginRegistry`                | Un plugin s'enregistre                                                                                     |
| `geoleaf:config:loaded`                           | Configuration                   | Configuration de l'application lue, avant le profil                                                        |
| `geoleaf:profile:loaded`                          | Profil                          | Profil actif chargé                                                                                        |
| `geoleaf:profile:failed`                          | Profil                          | Une ressource déclarée manque ; annulable                                                                  |
| `geoleaf:boot:aborted`                            | `app/boot-core.ts`              | Le démarrage s'interrompt sans être un échec : `beforeBoot` qui lève, carte détruite, application démontée |
| `geoleaf:boot:failed`                             | `app/boot-failure.ts`           | Le démarrage ne peut pas aboutir ; annulable                                                               |
| `geoleaf:module:failed`                           | `app/boot-core.ts`              | Un module isolé a levé                                                                                     |
| `geoleaf:map:ready`                               | Adaptateur MapLibre             | `load` du moteur, **avant** le thème. La révélation l'émet si l'adaptateur ne l'a pas fait                 |
| `geoleaf:geojson:layers-loaded`                   | GeoJSON                         | Couches du profil chargées                                                                                 |
| `geoleaf:theme:applying`, `geoleaf:theme:applied` | Moteur de thèmes                | Début et fin de l'application d'un thème                                                                   |
| `geoleaf:app:ready`                               | `app/init-reveal.ts`            | Application révélée                                                                                        |
| `geoleaf:storage:initialized`                     | `kernel/storage/facade.ts`      | Stockage hors ligne prêt                                                                                   |
| `geoleaf:offline`, `geoleaf:online`               | Détecteur de connexion          | Connexion perdue, rétablie                                                                                 |
| `geoleaf:sw:updated`, `geoleaf:sw:update-waiting` | `kernel/storage/sw-register.ts` | Un service worker neuf est actif, ou attend                                                                |
| `geoleaf:poi:click`                               | —                               | 🛑 Déclaré, **jamais émis** : s'y abonner ne déclenche rien                                                |

---

## ModuleRegistry — cycle de vie

Le `ModuleRegistry` (`app/module-registry.ts`) démarre les modules en respectant les dépendances qu'ils déclarent :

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

### Enregistrement public (modules tiers)

```javascript
// Avant GeoLeaf.boot()
GeoLeaf.registry.register(new MyCustomModule());
```

⚠️ **« Avant » n'est pas indicatif.** Un `register()` postérieur à `init()` est accepté et le module est stocké, mais pour
l'application en cours :

1. son `init()` n'est pas appelé : il l'est à partir du montage suivant. Son `destroy()`, lui, est appelé au démontage ;
2. **sa fonction de menu n'apparaît pas avant le montage suivant** : le menu est composé une fois par démarrage.

Pour un module qui offre une fonction de menu, `ModuleRegistry.register()` l'écrit en avertissement et nomme la voie prévue :
`GeoLeaf.plugins.registerLazyForAction()`, qui déclare la fonction **avant** le démarrage et charge le bundle à la demande.

---

## Mécanisme de reveal

Le voile `#gl-loader` est retiré quand le thème de départ est appliqué. Un profil sans thème par défaut est révélé quand
`registry.init()` a rendu la main, et un minuteur de 5 s révèle dans tous les autres cas :

```
revealApp()
    ├── voile #gl-loader retiré, en fondu
    ├── resize() de la carte
    ├── fitBounds(startBounds), sauf si l'adresse porte une vue
    ├── geoleaf:map:ready, s'il n'a pas déjà été émis pour cette carte
    └── geoleaf:app:ready
```

`startBounds` est l'étendue sur laquelle la carte a démarré : la vue du thème de départ quand il déclare `view.bounds`,
l'étendue du profil sinon (`resolveStartView`, `app/boot-modules/core-map-lifecycle.ts`). Un thème dont la vue est un centre
et un zoom n'en donne pas : la carte n'est alors pas recadrée.

---

## Où une couche se déclare

Le registre des couches, nommé par `Files.layersFile`, liste les couches :

```json
{
    "layers": [
        {
            "id": "aeroports",
            "configFile": "layers/aeroports/aeroports_config.json",
            "layerManagerId": "transports"
        }
    ]
}
```

Chaque `configFile` décrit une couche : ses données, ses styles, ses champs. Le moteur de thèmes choisit ensuite celles qui
sont affichées.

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
DERNIÈRE mesure présente : posées après les événements, elles lui échapperaient
(gardé par `__tests__/app/mount-remount.test.ts`).

---

## Gestion d'erreurs

Un démarrage qui ne peut pas aboutir **le dit** : `geoleaf:boot:failed`, et l'écran d'échec
dessiné dans le voile `#gl-loader` (`app/boot-failure.ts`, `app/boot-failure-screen.ts`).

L'événement est **annulable** : un hôte qui appelle `preventDefault()` dessine sa propre
interface, et une page sans voile ne reçoit aucun DOM. S'abonner **avant** `GeoLeaf.boot()`.

Quand l'échec est une requête **refusée par le serveur** — la configuration ou `profile.json` —, la
charge porte `status`, le statut HTTP : c'est ce qui distingue « accès refusé » de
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
- **`Core.destroy()` pendant le boot n'est pas un échec non plus** : quand un module
  échoue sur une carte que l'hôte a détruite, le boot s'interrompt par la même sortie —
  `geoleaf:boot:aborted` avec `reason: "destroyed"`, voile masqué, aucun écran. Le registre des
  cartes s'en souvient (`wasDestroyed`, interne) : l'adaptateur, réinitialisable, ne le peut pas.
- **Démonter pendant le boot n'est pas un échec** : `unmount()` sur la poignée de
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

### Révélation qui n'arrive pas

`geoleaf:theme:applied` non émis : le minuteur révèle au bout de 5 s. Chercher une erreur du moteur de thèmes, un module qui a
levé (`geoleaf:module:failed`), ou un `beforeBoot` qui ne rend pas la main.

---

## Debugging

### Ordre des requêtes réseau attendu

1. `profiles/geoleaf.config.json`
2. `profiles/{profileId}/profile.json`
3. Le bundle du profil (`bundleFile`), ou ses fichiers `config/core/` et `config/plugins/`. `debug: true` lit toujours les fichiers
4. Le fichier de la langue affichée
5. Les données des couches du thème
6. Le style et les tuiles du fond de carte
7. Les morceaux chargés par `import()` à la demande : moteur hors ligne, jointure, QR code…

### Breakpoints recommandés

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

- **Sources** : `packages/core/src/bundle-esm-entry.ts`, `packages/core/src/app/boot-core.ts`, `packages/core/src/app/module-registry.ts`
- **Contrats** : `packages/core/src/contracts/map-adapter.contract.ts`, `packages/core/src/contracts/core-module.contract.ts`
- **Adaptateur** : `packages/core/src/adapters/maplibre/`
- **Kernel** : `packages/core/src/kernel/` · **Capacités** : `packages/core/src/capabilities/`
- **Tests** : `packages/core/__tests__/app/`, `e2e/`
