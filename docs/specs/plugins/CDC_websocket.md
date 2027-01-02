---
type: spec-plugin
title: websocket — le transport temps réel, et sa reconnexion
plugin_id: websocket
package: "@geoleaf-plugins/websocket"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: dbadcf493
date: 2 janvier 2027
---

# websocket — le transport temps réel, et sa reconnexion

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (5e5f5d25c).** 1.2.0 : Socket.IO et MQTT, authentification, sujet transmis, canal refusé (WS-23 à WS-33). Fiche relue contre le code.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Version 1.1.0 : `IWsTransport` exporté, `messagesReceived` et `lastPingMs` alimentés. Relu : WS-16 et le contrat de transport. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (e2983f2a6).** README du paquet remis d'accord avec le code, version en patch ; aucun code ne change. Fiche relue contre le code le même jour.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Corrigé ici aussi : quand `init()` se résout. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (09bdee2a5).** Imports regroupés par module et remontés en tête de fichier (règles `import-x`), sans changement de comportement. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (JSON reçu lu membre par membre).** websocket 1.0.5. `bc40286eb` : un message JSON qui n'est pas un objet (`null`, nombre, texte, liste) est ignoré comme un message sans canal ; `null` levait dans le gestionnaire. Relu et inchangé : le reste.

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/websocket` ·
**Code :** `packages/plugins/websocket/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Ce plugin ne dessine rien et ne touche à aucune couche.** C'est un **transport** : il tient
> une connexion, la reconnecte, y multiplexe des canaux nommés, et met en file ce qu'on lui donne
> pendant les coupures. Son consommateur cartographique est
> [`realtime-layer`](CDC_realtime-layer.md), qui s'abonne à un canal — mais rien n'oblige à
> l'utiliser pour de la carte.

> ⚠️ **Il ne se configure PAS par un profil.** Contrairement à toutes les capacités in-core et à
> plusieurs plugins, sa configuration est passée **à la main** par l'intégrateur, en JavaScript, à
> `GeoLeaf.Ws.init(config)`. Il n'y a aucun bloc `modules.websocket`, aucun schéma de profil.

---

## Périmètre

### Ce que le plugin fait

Il ouvre et maintient une connexion WebSocket ; il la **reconnecte** avec un retrait exponentiel ;
il multiplexe des **canaux nommés** sur cette connexion unique ; il **met en file** les messages
sortants pendant une coupure et les rejoue à la reconnexion ; il surveille la connexion par
battements de cœur ; et il publie des **métriques**.

### Ce qu'il ne fait pas

- **Il n'a aucune interface, aucune CSS, aucun i18n.** Il n'affiche rien.
- **Il n'obtient aucun jeton.** Il transmet celui que l'hôte lui donne, sur `socket.io` et `mqtt`, et en redemande un par
  `refreshCallback`. `native-ws` ne s'en sert pas : un navigateur ne pose aucun en-tête sur un WebSocket.
- **Il ne se démarre pas tout seul.** Aucun démarrage automatique sur un événement de boot :
  l'intégrateur appelle `init()`, et ce doit être **avant** `GeoLeaf.boot()` si une couche temps
  réel en dépend.
- **Il ne connaît ni couche, ni carte, ni entité.** Il transporte des charges utiles opaques.
- **Ni message binaire, ni accusé de réception ou salle Socket.IO, ni propriété propre à MQTT 5, ni session MQTT
  gardée entre deux visites.** Un message MQTT de qualité 1 ou 2 non confirmé est perdu si la page se ferme.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                       |
| ------------ | ---------------------------- |
| `name`       | `websocket`                  |
| `label`      | `WebSocket Transport`        |
| `requires`   | `[]`                         |
| `optional`   | `[]`                         |
| `namespace`  | `GeoLeaf.Ws`                 |
| `paquet npm` | `@geoleaf-plugins/websocket` |

⚠️ **`optional` n'est pas écrit dans `entry.ts` — le champ est absent, pas vide.** Le test-garde
traite l'absence comme `[]`, ce qui est le bon défaut ; mais la ligne ci-dessus documente donc un
**défaut du garde**, pas une déclaration du plugin. Trois des quatre plugins du palier S écrivent la
clé explicitement.

⚠️ **Son `healthCheck` est le plus exigeant du dépôt** : il ne vérifie pas la présence du namespace
mais **l'état de la connexion**. Un plugin monté mais non connecté se déclare donc en mauvaise santé
— ce qui est correct pour un transport, et n'aurait pas de sens pour un plugin sans état.

### Les étapes d'`entry.ts`

Trois gestes — le squelette minimal du contrat, sans rien de plus :

| Étape                | Ce qu'elle fait ici                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| Ré-export            | `registerTransport` — le **point d'extension**, en valeur ; plus `JwtAuth` / `CredentialsAuth`, en type |
| Montage du namespace | `GeoLeaf.Ws = buildPublicApi()`                                                                         |
| Auto-enregistrement  | Le manifeste ci-dessus, avec le `healthCheck` sur l'état de connexion                                   |

**Ni i18n, ni cycle de vie automatique, ni créneau de barre d'outils, ni action.**

🛑 **« Ni cycle de vie automatique » est une DÉCISION, et elle a une conséquence mesurée** : le
greffon n'inscrit aucun module au registre du core, donc le démontage de l'application ne ferme pas
la connexion. Voir §Décisions de conception.

---

## Fonctionnalités

| ID    | Fonctionnalité                                                     | Entrée                                                                                             | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                  | Code                                              |
| ----- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| WS-01 | Initialisation explicite                                           | `GeoLeaf.Ws.init(config)`                                                                          | Se connecte immédiatement ; la promesse se résout **à la connexion**, pas à l'appel — ou à l'échec de la première tentative, **sans rejeter** : la reconnexion prend alors le relais. Seule la validation jette                                                                                                                                                                                                    | `ws-lifecycle.ts` → `wsInit`                      |
| WS-02 | TLS imposé en production et sous https                             | URL en clair (`ws:`, `http:`, `mqtt:`) avec `NODE_ENV=production`, ou sur une page servie en https | La validation **jette** avant toute connexion ; le message donne la forme attendue par le transport nommé . De même hors production dès que la connexion porte un identifiant — bloc `auth`, nom ou mot de passe dans l'URL, paramètre `token`, `api_key`, `password`… —, sauf vers la machine elle-même (`localhost`, `127.0.0.1`, `::1`)                                                                         | `config.ts` → `validateConfig`                    |
| WS-03 | Cohérence du battement de cœur validée                             | `timeoutMs >= intervalMs`                                                                          | **Jette** — un délai d'attente plus long que l'intervalle déclarerait la connexion perdue en permanence                                                                                                                                                                                                                                                                                                            | `config.ts` → `validateConfig`                    |
| WS-04 | Machine à cinq états                                               | Cycle de vie de la connexion                                                                       | `disconnected` → `connecting` → `connected` ; à la perte, `disconnected` → `reconnecting` → `connecting` → `connected`. `failed` sur un refus d'authentification (sans réessai) ou au-delà de `maxRetries`                                                                                                                                                                                                         | `connection-manager.ts`                           |
| WS-05 | Retrait exponentiel plafonné                                       | Coupure                                                                                            | Délai = `initialDelayMs × 2^(tentative-1)`, plafonné à `maxDelayMs` ; l'attente est tirée au hasard entre la moitié et la totalité de ce délai. Le compteur de tentatives ne revient à zéro qu'après trente secondes de connexion tenue, par `reconnect()`, ou au retour du réseau (`online`) une fois les tentatives épuisées ; jamais ce dernier après un refus d'authentification                               | `connection-manager.ts`                           |
| WS-06 | Réessais infinis possibles                                         | `maxRetries: 0`                                                                                    | Le plugin ne renonce **jamais** — la posture voulue pour une application hors-ligne d'abord                                                                                                                                                                                                                                                                                                                        | `connection-manager.ts`                           |
| WS-07 | Ré-abonnement automatique                                          | Reconnexion réussie                                                                                | **Tous** les canaux actifs sont ré-abonnés avant que quoi que ce soit d'autre ne parte                                                                                                                                                                                                                                                                                                                             | `channel-manager.ts` → `resubscribeAll`           |
| WS-08 | Vidage de la file **après** le ré-abonnement                       | Reconnexion réussie                                                                                | Les messages en attente partent **dans l'ordre**, une fois les canaux rétablis                                                                                                                                                                                                                                                                                                                                     | `connection-manager.ts`, `send-queue.ts`          |
| WS-09 | Un canal, plusieurs gestionnaires                                  | Deuxième `subscribe` sur le même canal                                                             | Chacun reçoit chaque message. ⚠️ Jusqu'en 1.2.0 le second **remplaçait** le premier : un flux déclaré par un profil pouvait détourner celui de l'application. Qui comptait dessus appelle d'abord la fonction de désabonnement                                                                                                                                                                                     | `channel-manager.ts` → `subscribe`                |
| WS-10 | Désabonnement idempotent                                           | `subscribe()` rend une fonction                                                                    | L'appeler deux fois est sans effet ; `unsubscribe(canal)` sur un canal inconnu aussi ; il ne retire que les gestionnaires de l'application, jamais ceux d'une couche de profil                                                                                                                                                                                                                                     | `channel-manager.ts`                              |
| WS-11 | File d'envoi pendant la coupure                                    | `send()` alors que la connexion est perdue                                                         | Le message est mis en file quand `queueOnDisconnect` le permet (file pleine : le plus ancien part, `geoleaf:ws:send-queued-overflow`), sinon il est **abandonné** avec `geoleaf:ws:send-dropped`. Avant `init()` ou après `destroy()`, il n'y a pas de file : le message est abandonné et `geoleaf:ws:send-dropped` est émis (1.0.4). La file se vide à la reconnexion — en `failed`, elle attend un `reconnect()` | `send-queue.ts`                                   |
| WS-12 | Débordement de file : le plus **ancien** part                      | File pleine                                                                                        | Le plus ancien message est jeté et un événement de débordement est émis — le plus récent est le plus pertinent                                                                                                                                                                                                                                                                                                     | `send-queue.ts`                                   |
| WS-13 | Taille de file plancher                                            | `maxQueueSize: 0`                                                                                  | Ramené à `1` — une file de taille nulle serait indiscernable d'une file désactivée                                                                                                                                                                                                                                                                                                                                 | `send-queue.ts`                                   |
| WS-14 | Battements de cœur                                                 | `heartbeat.enabled: true`                                                                          | Un message applicatif `{ type: "ping" }` par intervalle, une fois connecté ; sans `{ type: "pong" }` dans le délai, `geoleaf:ws:heartbeat-timeout` est émis et le socket fermé — la reconnexion s'enclenche à sa fermeture                                                                                                                                                                                         | `heartbeat-manager.ts`                            |
| WS-15 | Le transport est nommé dans l'événement de timeout                 | Transport personnalisé                                                                             | L'événement porte la **clé configurée**, pas le nom du transport intégré — sinon un transport tiers serait mal étiqueté                                                                                                                                                                                                                                                                                            | `heartbeat-manager.ts`                            |
| WS-16 | Métriques instantanées                                             | `getMetrics()`                                                                                     | Instantané **immuable**. `messagesReceived` compte chaque message remis à un canal, réabonnement compris ; `lastPingMs` est l'aller-retour du dernier ping répondu, mesuré seulement transport connecté                                                                                                                                                                                                            | `metrics-collector.ts`                            |
| WS-17 | Métriques lisibles **avant** l'initialisation                      | `getMetrics()` avant `init()`                                                                      | Rend un instantané neutre au lieu de jeter                                                                                                                                                                                                                                                                                                                                                                         | `public-api.ts`, `metrics-collector.ts`           |
| WS-18 | Reconnexion forcée                                                 | `reconnect()`                                                                                      | Réinitialise le compteur de tentatives ; **sans effet** si la connexion est déjà établie                                                                                                                                                                                                                                                                                                                           | `ws-lifecycle.ts`                                 |
| WS-19 | Démontage idempotent                                               | `destroy()`                                                                                        | Déconnecte, vide les abonnements, remet les métriques à zéro — appelable plusieurs fois                                                                                                                                                                                                                                                                                                                            | `ws-lifecycle.ts` → `wsDestroy`                   |
| WS-20 | L'objet d'API survit aux cycles                                    | `init()` → `destroy()` → `init()`                                                                  | Les collaborateurs sont **remplacés**, pas mutés : la référence rendue par `buildPublicApi()` reste valable. Seul le gestionnaire de canaux est gardé (1.0.4), vidé par `destroy()` : un `subscribe()` fait avant `init()` y survit                                                                                                                                                                                | `ws-lifecycle.ts`                                 |
| WS-21 | Transport personnalisé                                             | `registerTransport(clé, fabrique)`                                                                 | La clé devient utilisable dans `config.transport`                                                                                                                                                                                                                                                                                                                                                                  | `transports/transport-registry.ts`                |
| WS-22 | Treize événements de diagnostic                                    | Cycle de vie de la connexion et des canaux                                                         | Émis sur le document — connexion, coupure, reconnexion, échec, abonnements, refus d'un canal, file, battement, métriques                                                                                                                                                                                                                                                                                           | `event-bus-bridge.ts`                             |
| WS-23 | Une bibliothèque se charge quand la configuration la nomme (1.2.0) | `transport: "socket.io"` ou `"mqtt"`                                                               | Un `import()`. `native-ws` a le sien aussi, sans bibliothèque, demandé par `init()` : l'état est `connecting` dès l'appel, les abonnements et les envois faits pendant le chargement sont gardés. Les morceaux des deux bibliothèques sont écartés de la préparation hors ligne (`onlineOnlyChunks` du `package.json`)                                                                                             | `transports/transport-registry.ts`                |
| WS-24 | Fabrique asynchrone (1.2.0)                                        | `registerTransport(clé, () => Promise)`                                                            | Un transport d'attente tient les abonnements jusqu'à l'arrivée du code. Code introuvable : tentative échouée, puis nouvel essai. `destroy()` pendant l'attente : rien ne s'ouvre                                                                                                                                                                                                                                   | `transports/deferred-transport.ts`                |
| WS-25 | Jeton renouvelé une fois par refus (1.2.0)                         | Refus `AUTH_FAILED` ou `AUTH_EXPIRED`, `refreshCallback` fourni                                    | Nouvel essai avec le jeton rendu ; refusé encore, `auth-required` puis `failed`. Le droit à un renouvellement revient après 30 s de connexion tenue                                                                                                                                                                                                                                                                | `connection-manager.ts`                           |
| WS-26 | Aucun secret ne sort (1.2.0)                                       | Message d'un serveur qui répète ce qu'il a reçu                                                    | Jeton, nom et mot de passe remplacés par `***` ; la trace de `mqtt` est coupée                                                                                                                                                                                                                                                                                                                                     | `transports/library-transport.ts`                 |
| WS-27 | `native-ws` dit qu'il n'emploie pas `auth` (1.2.0)                 | `auth` donné à un transport qui ne le lit pas (`usesAuth`)                                         | Avertissement en console, sans le contenu                                                                                                                                                                                                                                                                                                                                                                          | `ws-lifecycle.ts`                                 |
| WS-28 | Transport Socket.IO (1.2.0)                                        | `socketIo.namespace`, `.path`, `.polling`                                                          | Un canal est un nom d'événement ; WebSocket seul par défaut ; premier argument seul remis                                                                                                                                                                                                                                                                                                                          | `transports/socket-io.transport.ts`               |
| WS-29 | Transport MQTT (1.2.0)                                             | `mqtt.qos`, `.qosByTopic`, `.clientId`, `.username`, `.protocolVersion`                            | Un canal est un sujet, `+` et `#` admis, sujets en `$` hors des jokers de tête. JSON décodé, le reste en texte. Identifiant tiré au hasard à chaque connexion                                                                                                                                                                                                                                                      | `transports/mqtt.transport.ts`, `topic-filter.ts` |
| WS-30 | Le sujet reçu accompagne le message (1.2.0)                        | `subscribe("capteurs/+", (charge, sujet) => …)`                                                    | Second argument du récepteur, sur `mqtt` seulement                                                                                                                                                                                                                                                                                                                                                                 | `channel-manager.ts`                              |
| WS-31 | Un message, une remise par récepteur (1.2.0)                       | Plusieurs abonnements couvrent le même sujet                                                       | Un serveur peut envoyer une copie par abonnement : deux messages identiques en moins de 50 ms n'en font qu'un, dans ce seul cas                                                                                                                                                                                                                                                                                    | `transports/mqtt.transport.ts`                    |
| WS-32 | Un canal refusé est dit (1.2.0)                                    | Le serveur refuse un abonnement, ou le nom est réservé par Socket.IO                               | `geoleaf:ws:channel-refused` avec le nom ; la connexion et les autres canaux continuent                                                                                                                                                                                                                                                                                                                            | `connection-manager.ts`                           |
| WS-33 | Un serveur muet n'est pas attendu au-delà de 10 s (1.2.0)          | Connexion Socket.IO ou MQTT sans réponse                                                           | Tentative échouée, la reconnexion suit                                                                                                                                                                                                                                                                                                                                                                             | `transports/library-transport.ts`                 |
| WS-34 | Un canal écrit dans un profil ne porte pas de joker                | `subscribe(canal, gestionnaire, { fromProfile: true })`, le geste de `realtime-layer`              | `+`, `#` et `$share/` sont refusés (`geoleaf:ws:channel-refused`), sauf si le code de l'hôte pose `allowProfileWildcards: true` : un profil lirait sinon tous les sujets que la session peut lire                                                                                                                                                                                                                  | `channel-manager.ts`                              |
| WS-35 | Un message trop gros est écarté                                    | Message au-delà de `maxMessageBytes`                                                               | Il n'est ni décodé ni remis, et la connexion continue. `geoleaf:ws:message-dropped` nomme le canal qui l'a manqué ; en `native-ws`, le canal se lit aux deux bouts du message, et tous sont nommés quand il ne s'y trouve pas. Sans effet avec `socket.io`, qui remet des valeurs déjà décodées                                                                                                                    | `message-ceiling.ts`                              |

Les tests qui couvrent ces lignes : `packages/plugins/websocket/src/__tests__/` — l'emplacement
canonique imposé par le contrat de plugin.

---

## Configuration

**Elle est passée à l'appel, jamais lue dans un profil.** C'est la différence la plus visible avec
tous les autres sujets fichés jusqu'ici : aucun bloc `modules.*`, aucun schéma, aucune gate de
couverture de configuration.

| Clé                        | Type                   | Défaut     | Rôle                                                                                                      |
| -------------------------- | ---------------------- | ---------- | --------------------------------------------------------------------------------------------------------- |
| `transport`                | `string` — obligatoire | —          | `"native-ws"`, `"socket.io"`, `"mqtt"`, ou une clé enregistrée à la main                                  |
| `url`                      | `string` — obligatoire | —          | Point d'accès. `wss://` en production et sous une page https ; `https://` est admis aussi par `socket.io` |
| `auth`                     | `object`               | —          | `jwt` ou `credentials`. Lu par `socket.io` et `mqtt`, pas par `native-ws`                                 |
| `socketIo`                 | `object`               | —          | `namespace`, `path`, `polling` (`false`)                                                                  |
| `mqtt`                     | `object`               | —          | `qos` (`0`), `qosByTopic`, `clientId` (au hasard), `username` (`"jwt"`), `protocolVersion` (`4`)          |
| `reconnect.initialDelayMs` | `number`               | `1000`     | Délai avant la première tentative                                                                         |
| `reconnect.maxDelayMs`     | `number`               | `30000`    | Plafond du retrait exponentiel                                                                            |
| `reconnect.maxRetries`     | `number`               | `10`       | **`0` signifie infini**, pas « aucun essai »                                                              |
| `heartbeat.enabled`        | `boolean`              | `false`    | Active la surveillance par ping                                                                           |
| `heartbeat.intervalMs`     | `number`               | `25000`    | Période entre deux pings                                                                                  |
| `heartbeat.timeoutMs`      | `number`               | `5000`     | Attente d'une réponse — **doit être strictement inférieur à l'intervalle**                                |
| `queueOnDisconnect`        | `boolean`              | `true`     | Met en file les envois pendant une coupure                                                                |
| `maxQueueSize`             | `number`               | `100`      | Taille de la file — ramenée à `1` au minimum                                                              |
| `maxMessageBytes`          | `number`               | `33554432` | Taille au-delà de laquelle un message reçu est écarté (WS-35)                                             |
| `allowProfileWildcards`    | `boolean`              | `false`    | Admet les jokers dans un canal écrit par un profil (WS-34)                                                |

⚠️ **`maxRetries: 0` est un piège de lecture.** Zéro veut dire **infini**, pas « ne réessaie pas ».
C'est délibéré, et motivé : une application hors-ligne d'abord ne doit jamais renoncer à se
reconnecter.

⚠️ **Aucune de ces clés n'est gatée**, contrairement à la table du manifeste. Elles se relisent
contre `config.ts` à chaque modification — c'est la part humaine de la règle documentaire du dépôt.

⚠️ **La validation ne vérifie PAS que le transport est enregistré.** C'est délibéré et documenté sur
place : cette responsabilité appartient au registre de transports, au moment de la création. Une
clé inconnue échoue donc plus tard, pas à la validation.

---

## Contrat exposé

### API publique — `GeoLeaf.Ws`

Construit par `public-api.ts` → `buildPublicApi()`, monté par `entry.ts`. La façade **ne fait que
déléguer** : tous les collaborateurs et la séquence de cycle de vie vivent dans `ws-lifecycle.ts`.

| Membre                                     | Rend / fait                                                                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `init(config)`                             | Valide, applique les défauts, connecte — la promesse se résout quand la première tentative a fini, connectée ou non (WS-01) |
| `destroy()`                                | Déconnecte, vide les abonnements, remet les métriques à zéro. Idempotent                                                    |
| `reconnect()`                              | Force une reconnexion et réinitialise le compteur de tentatives                                                             |
| `state`                                    | **Accesseur en lecture** — l'état courant, jamais une copie figée                                                           |
| `subscribe(canal, gestionnaire, options?)` | Rend une fonction de désabonnement **idempotente**                                                                          |
| `unsubscribe(canal)`                       | Retire les gestionnaires de l'application. Sans effet si le canal n'est pas abonné                                          |
| `send(canal, charge)`                      | Envoie, ou met en file si la connexion est perdue                                                                           |
| `getSubscriptions()`                       | Les noms des canaux actifs                                                                                                  |
| `getMetrics()`                             | Instantané — **sûr avant `init()`**                                                                                         |

⚠️ **`state` est un accesseur, pas une valeur.** C'est ce qui permet à l'objet rendu par
`buildPublicApi()` de rester juste après un cycle démontage → remontage : il relit l'état à chaque
lecture au lieu d'en avoir capturé un.

### Point d'extension

`registerTransport` est ré-exporté **en valeur** depuis l'entrée — c'est le seul export de valeur du
paquet en dehors des effets de bord. Un tiers peut donc fournir son propre transport (un canal
d'entreprise, un test, un simulateur) et le désigner par `config.transport`.

⚠️ **`JwtAuth` et `CredentialsAuth` s'y sont ajoutés le 31/07/2026, et c'était un défaut de CODE
révélé par une gate DOCUMENTAIRE.** Le `README.md` du paquet enseignait
`import type { JwtAuth } from "@geoleaf-plugins/websocket"` depuis la v1.0 ; l'entrée ne les
ré-exportait pas, donc l'import rendait **TS2305** chez le consommateur. Le README avait raison
sur l'intention — `TransportConfig.auth` est typé `JwtAuth | CredentialsAuth`, ces formes sont la
moitié **config** du même contrat de transport personnalisé que `registerTransport` sert. Les deux
sont exportés ensemble : n'en publier qu'un aurait reconstruit le même piège pour qui type un
objet d'authentification. Invisible jusque-là parce que le corpus des gates d'exemples s'arrêtait
à `packages/core/docs/`.

### Événements — quatorze, dont deux typés

| Famille      | Événements                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Connexion    | `geoleaf:ws:connected` · `:disconnected` · `:reconnecting` · `:failed` · `:auth-required`           |
| Canaux       | `geoleaf:ws:channel-subscribed` · `:channel-unsubscribed` · `:channel-refused` · `:message-dropped` |
| File d'envoi | `geoleaf:ws:send-queued` · `:send-dropped` · `:send-queued-overflow`                                |
| Surveillance | `geoleaf:ws:heartbeat-timeout` · `:metrics-updated`                                                 |

⚠️ **`geoleaf:ws:channel-refused` (1.2.0) et `geoleaf:ws:message-dropped` sont typés au contrat du core** : une couche en direct les lit. **Les douze autres sont
dans la liste de référence des événements NON typés**
(`scripts/.baselines/event-map-coverage.json`) — le contrat d'événements du core ne les décrit pas.
C'est cohérent avec leur nature : ce sont des signaux de diagnostic d'un plugin, pas des points
d'extension du core. Le gisement complet des événements
non typés est dans ce même fichier.

⚠️ **L'émission passe par le document, jamais par la façade d'événements du core.** C'est le patron
du dépôt pour les plugins : `GeoLeaf.events` est une surface d'**abonnement** pour les
consommateurs, pas un canal d'émission pour les producteurs.

### Stockage écrit

Aucun.

---

## Décisions de conception

| Décision                                                                                  | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Alternative écartée                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Un registre de transports extensible, un seul paquet** (ADR-WS01)                       | Le plugin doit servir des dorsales variées sans se coupler à chacune. Le contrat `IWsTransport` est minimal et stable, le consommateur garde la main entière sur son transport (authentification, reconnexion interne, protocole), et **ajouter un transport ne modifie aucun code existant**. Le prix est explicite : le consommateur doit appeler `registerTransport()` **avant** `init()`                                                                                                                                                                                                                                                        | **Un paquet par dorsale** (`…-socketio`, `…-mqtt`) — prolifération de paquets pour chaque variante · **une classe abstraite et ses sous-classes** — impose l'héritage à qui n'en veut pas, et s'accommode mal de l'ESM pur |
| **Configuration à l'appel, pas dans un profil**                                           | Une URL de service temps réel et une politique de reconnexion sont des paramètres de **déploiement applicatif**, pas de contenu cartographique. Les mettre dans un profil les ferait voyager avec la donnée                                                                                                                                                                                                                                                                                                                                                                                                                                         | Un bloc `modules.websocket`                                                                                                                                                                                                |
| **Façade purement déléguante**                                                            | La séparation façade / implémentation est une règle du dépôt. Elle a une conséquence concrète ici : les collaborateurs peuvent être remplacés à chaque `init()` sans invalider l'objet public                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Tenir les singletons dans la façade                                                                                                                                                                                        |
| **`state` en accesseur**                                                                  | Corollaire du point précédent : une valeur capturée mentirait après un cycle de remontage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Une propriété simple                                                                                                                                                                                                       |
| **Les collaborateurs sont REMPLACÉS, pas remis à zéro**                                   | Un objet neuf ne peut pas porter un reste de l'état précédent ; une remise à zéro manuelle, si. Exception depuis 1.0.4 : le gestionnaire de canaux est gardé et vidé par `destroy()`, sans quoi un abonnement fait avant `init()` était perdu                                                                                                                                                                                                                                                                                                                                                                                                       | Réinitialiser les instances existantes                                                                                                                                                                                     |
| **Ré-abonnement AVANT le vidage de la file**                                              | Un message vidé avant que son canal ne soit rétabli partirait dans le vide, sans erreur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Vider la file d'abord                                                                                                                                                                                                      |
| **Un seul gestionnaire par canal**                                                        | La diffusion à plusieurs abonnés demande une politique de désabonnement et d'ordre que rien ici ne réclame. Le remplacement est prévisible                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Une liste de gestionnaires par canal                                                                                                                                                                                       |
| **La CSP des livrables admet `wss:`** (application, 26/11/2026)                           | La politique livrée posait `connect-src 'self' https:` : toute connexion WebSocket y était refusée, et le plugin attendait un `close` que Chromium n'envoie pas après un refus de CSP. `wss:` est le pendant exact de `https:` — toute origine, TLS seul — et n'ouvre rien que `https:` n'ouvre déjà. `ws:` n'est pas listé : sous `upgrade-insecure-requests`, une URL `ws:` est réécrite en `wss:` avant le contrôle (`e2e/18-security.spec.ts`). Un intégrateur qui pose sa propre CSP l'ajoute de même (`packages/core/docs/security/SECURITY_CONTRACT.md`)                                                                                     | Laisser chaque intégrateur l'ajouter : le plugin ne fonctionnait dans aucun livrable                                                                                                                                       |
| **Le débordement jette le plus ANCIEN**                                                   | Sur un flux temps réel, le message le plus récent est le plus pertinent. Jeter le nouveau conserverait un état périmé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Refuser le nouveau message                                                                                                                                                                                                 |
| **`maxRetries: 0` = infini**                                                              | Une application hors-ligne d'abord ne doit jamais renoncer. La valeur sentinelle évite un second drapeau qui pourrait contredire le compteur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Un drapeau `infiniteRetries` séparé                                                                                                                                                                                        |
| **Taille de file ramenée à 1 au minimum**                                                 | Une file de taille nulle serait indiscernable d'une file désactivée, alors que ce sont deux intentions différentes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Honorer `0` littéralement                                                                                                                                                                                                  |
| **TLS imposé en production et sous une page https**                                       | Un développement local sur `ws://` doit rester possible ; une mise en production sur du non chiffré, non. Le test de `NODE_ENV` seul est inerte dans un bundle navigateur : depuis 1.0.4, une page servie en https refuse aussi `ws://`, que le navigateur bloquerait ou réécrirait de toute façon                                                                                                                                                                                                                                                                                                                                                  | Imposer `wss://` partout                                                                                                                                                                                                   |
| **La validation n'inspecte pas le registre de transports**                                | La disponibilité d'un transport est une question de **moment**, pas de forme : il peut être enregistré après la validation et avant la création                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Valider la clé de transport à l'entrée                                                                                                                                                                                     |
| **Le nom du transport voyage dans l'événement de timeout**                                | Sans lui, un transport tiers défaillant serait rapporté sous le nom du transport intégré — et le diagnostic partirait sur le mauvais code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Rapporter le nom du transport par défaut                                                                                                                                                                                   |
| **Le `healthCheck` teste l'ÉTAT, pas la présence**                                        | Pour un transport, « monté » ne veut rien dire. « Connecté », si                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Vérifier l'existence du namespace, comme les autres plugins                                                                                                                                                                |
| **Émission par le document**                                                              | `GeoLeaf.events` est une façade d'abonnement en lecture seule pour les consommateurs ; un plugin qui émettrait par elle inverserait le sens du contrat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Émettre par la façade d'événements du core                                                                                                                                                                                 |
| **Aucun démarrage automatique**                                                           | Le plugin ne peut pas deviner l'URL ni la politique de reconnexion. Un démarrage automatique supposerait une configuration qu'il n'a pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Socket.IO et MQTT dans ce paquet, et non en transports tiers** (1.2.0, révise ADR-WS01) | Le registre reste le point d'extension ; mais ces deux protocoles sont ceux des dorsales courantes, et chacun demande une centaine de lignes de précautions (secrets, reconnexion, copies). Écrits une fois ici, ils le sont pour tous. Le prix est borné : le démarrage ne porte que leurs noms                                                                                                                                                                                                                                                                                                                                                    |
| **La reconnexion des bibliothèques est coupée**                                           | Deux politiques l'une dans l'autre donnent des tentatives doubles et un état qui ment. Celle du greffon vaut pour les trois                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Les deux bibliothèques hors de la préparation hors ligne** (Mattieu, 01/01/2027)        | Un flux en direct demande le réseau : les garder ferait télécharger plus de 120 Ko pour rien à chaque zone préparée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **`mqtt` tourne sur les horloges du navigateur** (`timerVariant: "native"`)               | Par défaut, la bibliothèque crée un worker depuis un `blob:`, qu'une politique de contenu stricte refuse                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Les dépendances de `mqtt` sont déclarées à la main au bilan des licences**              | Son fichier pour navigateur est déjà assemblé, sans carte de sources : rien n'y dit ce qu'il contient. `PREASSEMBLED`, dans `scripts/gen-third-party-licenses.cjs`, attribue toutes ses dépendances sauf celles que Node est seul à lire                                                                                                                                                                                                                                                                                                                                                                                                            |
| **La connexion traverse un démontage de l'application**                                   | `init()` est le geste de l'hôte, fait une fois pour la page — comme la session du connecteur, que `unmount()` laisse aussi. Mesuré le 04/10/2026 dans Chromium (`scripts/probe-remount-other-plugins.mjs`) : à travers `unmount()` → `mount()`, un seul socket, jamais rouvert, et un message arrive toujours à son abonné. La fermer avec l'application obligerait l'hôte à la rouvrir à chaque remontage, alors que le greffon ne connaît ni l'URL ni la politique de reconnexion. `destroy()` reste le geste qui la ferme. **Gardé comme une décision** par `e2e/75-remount-plugins.spec.ts` : un démontage inscrit par mégarde le ferait rougir |
| **Une erreur sans fermeture se règle, et rien ne se perd avant `init()`** (1.0.4)         | Refusée par la CSP de la page, une connexion reçoit `error` et jamais `close` dans Chromium : le transport restait « en connexion » et `init()` ne se résolvait pas. Une `error` attend sa `close` une seconde, puis le refus se règle (`CONNECTION_REFUSED`). Un `subscribe()` fait avant `init()` est gardé — le gestionnaire de canaux n'est plus remplacé à l'`init`, et la connexion réabonne tout ce qu'il tient ; un `send()` d'avant `init()` émet `geoleaf:ws:send-dropped` au lieu de disparaître. `ws://` est refusé sous une page https : la règle « production » lisait `process`, inerte dans un bundle navigateur                    | Attendre `close` sans borne : un refus de CSP ne la produit jamais                                                                                                                                                         |

---

## Dépendances et frontières

### Conformité au contrat gelé

```bash
node scripts/verify-plugin-contract.cjs --plugin=websocket
```

### Dépendances

**Aucune dépendance d'exécution déclarée.** `socket.io-client` et `mqtt` sont en `devDependencies`, à version exacte : elles
sont embarquées dans deux morceaux du paquet, et leurs licences dans `THIRD_PARTY_LICENSES.txt`. Le core est sorti de
`dependencies` pour `peerDependencies` le 25/08/2026, avec un doublon en `devDependencies` pour que
le workspace continue de résoudre et de tester : c'est désormais l'installateur du consommateur qui
fournit le core, pas le tarball. ⚠️ Le motif n'est pas cosmétique — en `dependencies`, deux bornes
qui ne se recoupent pas installent **deux copies** du core, or `ensureGeoLeaf()` leur fait partager
le **même** namespace global : la panne se déplace du runtime silencieux vers l'installation
bruyante. C'est le plugin le plus léger de ce palier, et l'écart avec
[`realtime-layer`](CDC_realtime-layer.md) tient entièrement à la bibliothèque protobuf de ce
dernier. Le manifeste se lit :

```bash
node -p "JSON.stringify(require('./packages/plugins/websocket/package.json').peerDependencies)"
```

### Frontières

- **Aucun import de `@geoleaf/core` en code** : le plugin lit `globalThis.GeoLeaf` à l'import, et
  ne monte rien si le namespace est absent.
- **Aucun accès à la carte, aucune notion de couche.** Un canal transporte une charge utile opaque ;
  c'est [`realtime-layer`](CDC_realtime-layer.md) qui lui donne un sens cartographique.
- **La relation avec ses consommateurs est à SENS UNIQUE et tardive** : ce sont les autres plugins
  qui lisent `GeoLeaf.Ws`, jamais l'inverse. Ce plugin n'en connaît aucun, et son manifeste n'en
  mentionne aucun — c'est **eux** qui le déclarent en `optional`. `realtime-layer` le lit au
  démarrage de sa source ; `position-share` s'y est ajouté depuis (`transports/ws-transport.ts`),
  et il pose une contrainte de plus qui ne se devine pas : il **n'appelle jamais `GeoLeaf.Ws.init()`**
  — la connexion appartient à l'intégrateur et peut déjà être ouverte —, donc il **jette** si le
  namespace est absent ou si l'état n'est pas `connected`. La liste des déclarants se dérive :

    ```bash
    grep -rn "optional:.*websocket" packages/plugins/*/src/entry.ts
    ```

### Ce que la fiche a re-mesuré

Le constat ouvrait sur `HeartbeatConfig`, alors déclaré **deux fois sous le même nom**
dans ce paquet. Le pré-vol d'alors confirmait la duplication et **requalifiait le risque** —
la table ci-dessous est ce relevé, et il a été soldé depuis (voir juste après) :

| Ce que la ligne énonçait                                                                                 | Ce que la mesure donne                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deux déclarations divergentes du même nom, dans le même paquet                                           | ✅ **Exact** — la publiée rend deux champs facultatifs, la locale les exige                                                                                           |
| « Un appelant qui suit la surface publiée satisfait le type exporté et pas celui qu'`attach()` utilise » | ❌ **Ce cas n'existe pas.** `HeartbeatManager` n'est ré-exporté ni par l'entrée ni par la carte d'exports du paquet : `attach()` est **inatteignable de l'extérieur** |
| Le risque porte sur un contrat public                                                                    | ❌ Son **unique** appelant est interne et lui passe toujours la configuration **résolue**, où les trois champs sont présents par construction                         |

**Ce qui reste vrai, et ce qui a été soldé depuis** : la forme résolue est toujours écrite deux fois à la main — le littéral de `ResolvedWsConfig["heartbeat"]` dans `config.ts`, l'interface `ResolvedHeartbeatConfig` dans `heartbeat-manager.ts`. Mais les deux moitiés du diagnostic sont tombées le 17/08/2026 : l'**homonymie** a disparu (le type local a été renommé, il ne s'appelle plus `HeartbeatConfig`), et le lien n'est plus absent — **le site d'appel EST la garde**. `ws-lifecycle.ts` passe `resolved.heartbeat` à `attach()` : si `applyDefaults()` cesse de fournir un champ que l'interface exige, `tsc` refuse de compiler. ⚠️ **Et la garde a été vue rougir**, par mutation, avec le `TS2345` recopié dans le commentaire sur place — ce n'est pas une garde supposée. Trois dispositifs plus lourds ont été essayés puis écartés **par la mesure**, et leurs motifs sont écrits au-dessus de l'interface : l'alias indexé fait inliner un `TypeLiteral` dans la signature publique par TypeDoc, l'`extends` sur type indexé ne compile pas (TS2499), et le garde de type explicite est soit TS6196 soit un export mort pour knip. Reste un défaut de **lisibilité**, gardé.

---

## Écarts au CDC source

Le CDC `CDC_plugin-websocket.md` a été **consommé** en écrivant cette fiche. ⚠️ **Il n'a PAS été
retiré du dossier de tri** — même motif que les CDC précédents, tracé au §Journal des décisions de
la refonte documentaire V3.

⚠️ **Comme celui de [`realtime-layer`](CDC_realtime-layer.md), ce CDC porte sa propre table de
vérifications croisées** — dix affirmations adossées à un fichier. Neuf tiennent. Voici l'écart, et
il est **livré aux intégrateurs**.

| Énoncé du CDC                                                                             | Ce que dit le code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Croisée n° 8 — « `MockTransport` exporté via `./test-utils` dans `package.json#exports` » | ❌ **La sous-voie n'existe plus.** La carte d'exports ne déclare que `.` et `./package.json` — et une carte d'exports **bloque** toute sous-voie non listée. `import … from "@geoleaf-plugins/websocket/test-utils"` échoue                                                                                                                                                                                                                                                                                                |
| §2.19 — le double simulé est offert aux consommateurs                                     | ❌ **Il ne l'est plus.** `files[]` a cessé de porter `test-utils/` le 17/08/2026 : le double ne voyage plus dans le tarball, et son en-tête **interdit** désormais d'y remettre un `@example` visant `@geoleaf-plugins/websocket/test-utils`. Le geste supporté est d'implémenter `IWsTransport` et de le passer à `registerTransport()`, l'interface étant exportée, avec les types de ses membres, par la racine du paquet. Le manifeste se lit : `node -p "require('./packages/plugins/websocket/package.json').files"` |
| Croisée n° 3 — « `init()` sur plugin initialisé → `public-api.ts` »                       | Le **comportement** tient (`wsInit` appelle `wsDestroy` avant de reconstruire) ; **le fichier a changé** : la logique est passée dans `ws-lifecycle.ts`, la façade ne fait plus que déléguer                                                                                                                                                                                                                                                                                                                               |
| §2.19 — « 9 suites Vitest »                                                               | ✅ **Vérifié exact** — mais le décompte de tests, lui, ne se recopie pas                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Croisées n° 1, 2, 4, 5, 6, 7, 9, 10                                                       | ✅ **Vérifiées exactes** — validation TLS et battement de cœur, cinq états, remplacement de gestionnaire, file d'envoi, ré-abonnement avant vidage, formule de retrait, et le code de fermeture 1008 traité en échec non réessayable                                                                                                                                                                                                                                                                                       |

⚠️ **Pourquoi rien ne rougit sur l'écart de sous-voie** : les tests du paquet importent le double par
un **chemin relatif** (`../../test-utils/…`), pas par le nom du paquet. Ils ne peuvent donc pas voir
que la porte d'entrée publique est fermée. C'est très exactement le motif « une garde qui ne regarde
pas le chemin réel ne garde rien ».

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le motif de la machine à cinq états
et de son ordre de reprise, la posture « hors-ligne d'abord » qui justifie les réessais infinis, les
quatre scénarios d'usage (positions de navires, coupure réseau transparente, file hors-ligne d'un
traceur, transport tiers), la décision d'architecture sur le registre de transports extensible, et
les alternatives écartées de la table §Décisions.

⚠️ **Le champ `auth` a été une fonctionnalité annoncée et non livrée jusqu'à la 1.1.0.** Il a un effet réel depuis la 1.2.0,
sur les deux transports qui peuvent le transmettre (WS-25 à WS-27).
