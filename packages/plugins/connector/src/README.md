# plugin-connector — Internals (`src/`)

Ce document décrit les **interactions entre modules** du plugin `@geoleaf-plugins/connector` :
l'ordre dans lequel `configure()` installe ses crochets, par quel canal chaque requête reçoit son
en-tête, et comment le pont MapLibre se raccroche à une carte qui n'existe pas encore.

**Ne pas importer ces modules directement** — utiliser l'API publique via `GeoLeaf.Connector` ou
`createConnector()`.

> ⚠️ **Ce document ne liste plus les exports, ni les interfaces, ni l'arbre des imports** — et
> l'omission est délibérée. Il l'a fait jusqu'au 14/08/2026, et **toutes ses erreurs étaient là** :
> un champ `auth.credentials` qui n'a jamais existé, `configure()` et `ConnectorInstance` attribués
> à `entry.ts` alors qu'ils vivent dans `connector-api.ts`, `TokenRecord` et `DataFormat` annoncés
> exportés sans l'être, trois modules sur onze absents de la table. Une signature recopiée à la main
> rediverge ; celle du fichier, non. **Pour un module : lire son fichier.** Ce qui reste ici est ce
> qu'aucun fichier ne porte seul.

---

## Modules

Rôle seulement — les exports se lisent dans le fichier.

| Fichier                 | Rôle                                                                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `entry.ts`              | Point d'entrée — boot, le compte dans les réglages, ré-exports ESM                                                                      |
| `connector-api.ts`      | **L'orchestrateur** — `configure()`, le singleton global, la fabrique                                                                   |
| `public-api.ts`         | Construction du namespace `GeoLeaf.Connector`                                                                                           |
| `config.ts`             | Types et validation de `ConnectorConfig`                                                                                                |
| `auth-client.ts`        | Échanges du contrat `"token"` — connexion et renouvellement, qui rend un verdict (renouvelé, refusé, indisponible) ; lecture d'un refus |
| `auth-pair-client.ts`   | Échanges du contrat `"pair"` — connexion, renouvellement, révocation, sonde                                                             |
| `pair-session.ts`       | Cycle de vie d'une session `"pair"` — verrou par appareil, marque avant l'envoi, canal entre onglets, déconnexion                       |
| `token-store.ts`        | Cache RAM et verdicts de session — déduplication, pause après une panne, suspension, refus retenu, comparer-et-échanger                 |
| `token-db.ts`           | Tout accès à la base IndexedDB `geoleaf-connector`, et rien de la mémoire                                                               |
| `session-aside.ts`      | `sharedSession: "notify"` — un onglet déconnecté tenu à l'écart de la session ouverte ailleurs                                          |
| `session-end.ts`        | La fin d'une session et son motif — l'événement `auth-error`                                                                            |
| `sign-in.ts`            | Étapes d'une connexion, partagées par la fenêtre et par `signIn()` / `confirmSecondFactor()`                                            |
| `second-factor.ts`      | Lecture du défi d'un second facteur et de ses réglages (`auth.secondFactor`)                                                            |
| `second-factor-step.ts` | L'étape du code dans le formulaire de connexion                                                                                         |
| `session-warning.ts`    | Le dialogue qui annonce la fin d'une session `"pair"`, cinq minutes avant                                                               |
| `session-sign-out.ts`   | La déconnexion, faite ici ou annoncée par un autre onglet                                                                               |
| `sign-out-channel.ts`   | L'annonce d'une déconnexion aux autres onglets sous le contrat `"token"`                                                                |
| `session-subject.ts`    | L'empreinte de qui tient la session, jamais l'identifiant                                                                               |
| `token-renewal.ts`      | Le renouvellement sous le contrat `"token"`                                                                                             |
| `token-shapes.ts`       | Types partagés de la session et du renouvellement                                                                                       |
| `session-reader.ts`     | Ce que vaut la session, dit au pré-vol du cœur et à `getSession()`                                                                      |
| `session-resume.ts`     | Reprise de la file d'écriture quand une session revient                                                                                 |
| `renewal-retry.ts`      | Relance du renouvellement après une panne : réseau, premier plan, saisie en file                                                        |
| `request-mark.ts`       | La marque d'une requête qui ne prend aucun jeton — écritures `write.auth: "none"`, échanges du plugin                                   |
| `fetch-interceptor.ts`  | Monkey-patch `window.fetch` — injection de l'en-tête `Authorization`, archives PMTiles comprises                                        |
| `maplibre-bridge.ts`    | `map.setTransformRequest()` pour les tuiles vectorielles (MVT)                                                                          |
| `host-token.ts`         | Le jeton de l'hôte (`getToken`) tiré pour l'ouvrier et les tuiles, sans jamais jeter                                                    |
| `account-pane.ts`       | Volet « Connexion » des réglages : formulaire, état de la session, déconnexion                                                          |
| `login-ui.ts`           | La fenêtre de connexion — modale, ou formulaire monté chez l'hôte ; une seule à la fois                                                 |
| `login-form.ts`         | Le formulaire que partagent les deux présentations — champs, liens, envoi, refus                                                        |
| `login-styles.ts`       | La feuille de style de la fenêtre, adoptée une fois                                                                                     |
| `lang/`                 | Dictionnaires i18n de la fenêtre                                                                                                        |

⚠️ **L'orchestrateur est `connector-api.ts`, pas `entry.ts`.** C'est l'erreur que l'ancien arbre des
dépendances portait, et elle induit en erreur sur le point qui compte : `entry.ts` délègue ; c'est
`connector-api.ts` qui importe le reste et tient l'état. Le décompte se lit dans ses `import`, il ne
s'écrit pas ici.

---

## Flux — `configure()`

```mermaid
flowchart TD
    A["GeoLeaf.Connector.configure(config)"] --> B["validateConfig(config)\nconfig.ts"]
    B -->|ConfigError| ERR["throw ConfigError"]
    B -->|valide| T["_teardown()\nce que l'appel précédent a posé, quoi qu'il en soit advenu"]
    T --> D["délégué de renouvellement de la page\nposé — null sans auth.endpoint"]
    D --> C["sort de l'onglet (sharedSession)\n+ canal des onglets sous pair"]
    C --> W["reprise de la file armée\n+ lecteur de session du pré-vol"]
    W --> S{"auth.endpoint ?"}
    S -->|oui| S2["TokenStore.resolveSession()\nwarm du cache + ce qu'est la session"]
    S -->|non| G["installFetchInterceptor(config)\n+ hook worker-headers"]
    S2 --> G
    G --> H["installMapLibreBridge(config)\nmaplibre-bridge.ts"]
    H --> K["offerAccount(config)"]
    K --> X["session refusée au démarrage :\neffacée, auth-error"]
    X --> RG["reconnexion guidée armée"]
    RG --> I{"la session ?"}
    I -->|jeton, ou getToken| L["createConnector(config)\n→ ConnectorInstance"]
    I -->|renouvellement injoignable| RR["armRenewalRetry()\nni fenêtre ni ConfigError"]
    I -->|absente ou refusée, requireSession: false| L
    I -->|absente ou refusée, auth.ui| J["showLoginModal()\nlogin-ui.ts"]
    I -->|absente ou refusée, sans ui| ERR2["throw ConfigError"]
    RR --> L
    J -->|connexion| L
    J -->|fenêtre fermée| ERR3["rejet : Modal closed by user"]
```

Quatre étapes sont faciles à manquer en lisant le code de haut en bas :

- **`configure()` est ré-entrant.** Chaque appel démonte d'abord ce que le précédent a posé, qu'il
  ait abouti, jeté ou vu sa fenêtre fermée (`_teardown`) — relance, reconnexion guidée, reprise,
  volet du compte, interception `fetch`, fenêtre encore à l'écran (sans `onDismiss`), instance. Sans quoi
  deux monkey-patches se superposeraient sur `window.fetch`, et une connexion tapée dans l'ancienne
  fenêtre partirait vers l'ancien serveur. Puis il pose le délégué de renouvellement de la page, `null`
  sans `auth.endpoint` : c'est `configure()` seul qui le pose et le retire, jamais le `destroy()`
  d'une instance — qui renouvelle ses propres lectures par sa propre fonction.
- **Le hook worker.** L'interception pose aussi `__GEOLEAF_WORKER_HEADERS_HOOK__` sur le global :
  un Worker n'hérite pas du `window.fetch` patché, il doit demander ses en-têtes. En `getToken`, il
  rend le jeton de l'hôte — une promesse seulement à un cœur qui l'annonce (`acceptsPromise`).
- **La reprise est armée AVANT la lecture de la session** : un renouvellement au démarrage émet
  `token-refreshed`, que la reprise de la file doit entendre. Et si ce démarrage précède le boot,
  le moteur hors ligne n'est pas encore câblé : la reprise attend alors `Storage.whenReady()`,
  laisse finir la première passe du cœur, puis rejoue (CN-38).
- **La décision vient APRÈS l'installation** : une fenêtre fermée par l'utilisateur rejette
  `configure()`, et un jeton obtenu ensuite par `openLoginModal()` doit trouver l'intercepteur en
  place.

---

## Routage des requêtes

| Ce qui émet la requête                                  | Canal d'injection                                    |
| ------------------------------------------------------- | ---------------------------------------------------- |
| Le `fetch` de la page — tout format, sous `baseUrl`     | monkey-patch de `window.fetch`                       |
| L'ouvrier de MapLibre — les tuiles que la carte affiche | `map.setTransformRequest()` via `maplibre-bridge.ts` |

Le partage ne tient plus au FORMAT, mais à qui émet. Aucun format n'est écarté de l'intercepteur :
toute requête sous `baseUrl` qui passe par le `fetch` de la page reçoit le jeton. Deux exclusions
(`fetch-interceptor.ts`) : les routes d'authentification de la configuration (`_shouldIntercept`),
et toute requête qui porte la marque de `request-mark.ts` — les échanges du plugin lui-même et les
écritures d'une couche déclarée `write.auth: "none"`. Le pont reste
**nécessaire** pour la carte : MapLibre charge ses tuiles vectorielles dans son propre ouvrier, qui
n'utilise pas le `window.fetch` patché. Les mêmes tuiles, téléchargées par la préparation hors ligne
sur le fil principal, passent par l'intercepteur et portent donc la même identité.

⚠️ **Les archives PMTiles restent sur `window.fetch`, et c'est ce qui les authentifie.** La
bibliothèque `pmtiles` lit l'archive par le `fetch` global, sur le fil principal ; le pont ne voit que
l'URL `pmtiles://…`, dont l'origine est `"null"`, et le protocole ignore les en-têtes d'une requête.
Longtemps exclues « parce que le pont s'en charge », elles ne recevaient le jeton dans aucun mode.
Leur `Range` voyage dans un objet `Headers` : l'injection construit donc ses en-têtes avec la
sémantique de `fetch`, jamais en les étalant comme un objet.

⚠️ **En mode `auth.endpoint`, le pont lit le token par `getTokenSync()`** — le cache RAM seul.
Conséquence à connaître avant de s'étonner : **si la RAM est froide, la requête de tuile part SANS
en-tête.** Le pont déclenche au passage un `getTokenAsync()` non bloquant, qui réchauffe le cache
pour les requêtes suivantes ; le warm IDB au début de `configure()` réduit la fenêtre, il ne la
ferme pas.

⚠️ **En mode `getToken`, le pont tire le jeton de l'hôte à chaque tuile** (`host-token.ts`), sans
lire le magasin, que l'hôte ne remplit jamais. Un fournisseur synchrone répond synchrone ; un
fournisseur asynchrone donne une promesse de la requête — que MapLibre attend depuis la 5.21 —, qui
se résout toujours en une requête (`{ url }` sans jeton). Sur un moteur plus ancien, la valeur rendue
ÉTAIT la requête : la tuile part alors sans jeton, et un avertissement le dit une fois.

---

## Pont MapLibre — stratégie de résolution

Le pont s'installe en **trois temps**, parce que la carte peut naître avant ou après le plugin :

1. **Immédiat** — si la carte est disponible au moment de `configure()`.
2. **À chaque carte prête** — un écouteur `geoleaf:map:ready`, posé à chaque appel et gardé pour la
   vie de la page : la carte qui naît après `configure()`, et la carte NEUVE d'une application
   remontée (`GeoLeaf.mount()`).
3. **Défensif** — ré-installation sur `geoleaf:basemap:change`, un `setStyle()` pouvant emporter le
   hook.

L'accès à la carte passe par `globalThis.GeoLeaf.Core.getMap().getNativeMap()` — **aucun import de
`@geoleaf/core`**. Ce n'est pas une commodité : le plugin doit rester chargeable sans que le core
soit un module de son graphe.
