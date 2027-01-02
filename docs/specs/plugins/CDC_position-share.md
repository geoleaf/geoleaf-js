---
type: spec-plugin
title: position-share — la position du terrain qui remonte, et celle des autres qui s'affiche
plugin_id: position-share
package: "@geoleaf-plugins/position-share"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 386dcc701
date: 2 janvier 2027
---

# position-share — la position du terrain qui remonte, et celle des autres qui s'affiche

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/position-share` ·
**Code :** `packages/plugins/position-share/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (944015a25).** 2.0.2 : commentaires et README, l'authentification est celle de la connexion de l'hôte. Aucun code ne change. Relu : §Décisions, §Périmètre.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Version 2.0.1 : un commentaire de `lifecycle.ts`. Aucun comportement ne change.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (seconde série de retours).** `8aa1fbff5` : sur tablette aussi, la pastille se tient sous la recherche. Aucun comportement ne change.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : le partage se commande depuis un volet, `position-share.panel` (`src/share-panel.ts`) : un interrupteur et la phrase qui dit comment le reconnaître (PS-09). La section qui disait l'identifiant sans durée de vie est retirée : PS-24 la dément. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (réunion de deux lignes de travail).** `0ded85168` réunit dans le sujet deux séries de changements menées à part, chacune décrite par son paragraphe ci-dessous ; aucune ne défait l'autre. Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**.

> ⚠️ **Cette fiche a été écrite AVANT le code**, comme la Gate 1 du dépôt l'exige — la conception
> est fixée d'abord. À sa première rédaction elle était donc une **spécification** et non un compte
> rendu : ce qui y était écrit n'avait jamais tourné.
>
> ✅ **Elle a depuis été relue contre le livré**, et `verifie_contre` porte le commit
> auquel cette relecture s'est faite. Ce que la relecture a corrigé : l'ordre réel des étapes
> d'`entry.ts`, l'ajout du câblage de boot que la spécification ne prévoyait pas comme une étape
> distincte, et la surface publique (`public-api.ts`), bien plus large que le seul point
> d'extension que la spécification décrivait.

---

## Périmètre

### Ce que le plugin fait

Il **émet** la position GPS de l'utilisateur vers un backend, à cadence réglable, par un
**transport interchangeable** (HTTP ou WebSocket livrés, registre ouvert aux tiers). Et il
**affiche** optionnellement la position des autres utilisateurs, en déléguant entièrement ce
travail au plugin [`realtime-layer`](CDC_realtime-layer.md).

### Ce qu'il ne fait pas

- **Il n'acquiert pas la position lui-même, sauf demande** (`positionSource: "watch"`, qui ouvre sa
  propre veille `navigator.geolocation`). Par défaut, il lit un instantané par le seam public
  `GeoLeaf.Geolocation.getState()` — la veille GPS appartient à la capacité in-core, et
  `packages/core/src/capabilities/geolocation/public-api.ts` en est la seule porte.
- **Il n'ouvre aucune connexion WebSocket.** La connexion appartient à l'intégrateur, via le
  plugin [`websocket`](CDC_websocket.md). Le transport se contente d'un `send` sur un canal.
- **Il n'authentifie rien.** En HTTP c'est le plugin `connector` qui remplace `window.fetch` et
  injecte le porteur ; en WebSocket c'est la connexion de l'hôte, selon son transport (voir §Décisions).
- **Il ne met aucun point en file d'attente.** Un envoi rejeté **jette** le point. Une position
  est périssable : la rejouer plus tard, c'est publier une donnée fausse.
- **Il ne dessine pas les autres utilisateurs.** L'upsert, l'identité et la péremption sont le
  métier de `realtime-layer` ; ce plugin ne fait que le démarrer et l'arrêter.
- **Il n'écrit aucune donnée personnelle sur le serveur de son propre chef** — l'émission est en
  opt-in dur, deux fois (voir §Configuration).

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                            |
| ------------ | --------------------------------- |
| `name`       | `position-share`                  |
| `label`      | `GeoLeaf Position Share`          |
| `requires`   | `[]`                              |
| `optional`   | `["realtime-layer", "websocket"]` |
| `namespace`  | `GeoLeaf.PositionShare`           |
| `paquet npm` | `@geoleaf-plugins/position-share` |

⚠️ **`requires` est vide, et c'est un choix.** Le plugin fonctionne seul dans sa configuration par
défaut : `transport: "http"` ne dépend d'aucun autre plugin, et `receive.enabled: false` n'appelle
jamais `realtime-layer`. Déclarer l'un des deux en `requires` bloquerait un démarrage qui n'a
aucune raison d'échouer.

⚠️ **`optional` déclare les deux dépendances CONDITIONNELLES**, chacune attachée à une clé de
configuration : `websocket` n'est nécessaire que si `transport: "websocket"`, et `realtime-layer`
que si `receive.enabled: true`. Comme ailleurs dans ce dépôt, `optional` n'a **aucun effet à
l'exécution** — il est stocké et jamais lu. La vérification réelle est faite sur place, au moment
de l'usage, et rend une erreur qui **nomme le plugin manquant** sans interrompre le reste.

---

## Les étapes d'`entry.ts`

| Étape                      | Ce qu'elle fait ici                                                                                                                                                                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dictionnaires i18n         | `registerLang("position-share", …)`, un fichier par langue, dont la page ne télécharge que celle qu'elle affiche — **en premier**, pour que le boot l'attende ; six langues — fr, en, es, de, it, pt (1.0.5)                                                          |
| Montage du namespace       | `GeoLeaf.PositionShare = buildPublicApi()`                                                                                                                                                                                                                            |
| Auto-enregistrement        | Le manifeste ci-dessus, `healthCheck` sur la présence du namespace                                                                                                                                                                                                    |
| Ré-exports de types        | `PositionTransportFactory`, `IPositionTransport`, `PositionPayload`, `EmitterState`, `EmitterStatus`, `StopReason`, `HostSettings`, et `registerTransport` en valeur                                                                                                  |
| Module au registre du core | Le **démontage** sur les deux chemins de chargement ; la fonction de menu `position-share.panel` — `profileKey: "modules.position-share.showButton"`, jamais `ui.showXxx`, `requiresCapability: "geolocation"` — **seulement si `registry.isInitialized() !== true`** |
| Écouteur d'action          | `geoleaf:toolbar:action` → ouvre le volet du partage, déclaré par `registerSharePanel()`                                                                                                                                                                              |
| Câblage de boot            | `initLifecycle()` — diffère `auto` et la réception à `geoleaf:app:ready`, **avec repli tardif**                                                                                                                                                                       |

⚠️ **Le ré-export n'est pas cosmétique.** Un point d'extension que le consommateur ne peut pas
typer est un point d'extension qu'il n'utilisera pas : l'omission rend un `TS2305` chez lui, et
**rien ici** ne l'aurait montré.

🛑 **Le montage s'écrit `.PositionShare = buildPublicApi()` LITTÉRALEMENT, et ce n'est pas une
préférence de style.** Deux gardes reconnaissent cette forme **par expression régulière** —
`doc-plugin-manifest.guard.test.ts` et `plugin-namespace-declared.guard.test.ts` —, et **aucune des
deux** ne reconnaît la forme `const _api = buildPublicApi(); _host.X = _api;` que le scaffold
émettait jusqu'au 16/10/2026 — il émet désormais la forme littérale, gardée par SCAF-14.
Garder la façade dans une variable locale coûte les deux gardes.

---

## API publique — `GeoLeaf.PositionShare`

| Méthode                                                      | Rôle                                                                                                                        |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `getConfig()`                                                | Le bloc `modules.position-share` résolu                                                                                     |
| `configure({ autoStart?, showBadge?, clientIdLifetimeMs? })` | Ce que seul le code de l'hôte décide, jamais un profil (PS-23 à PS-25) ; `TypeError` sur un membre mal formé                |
| `getClientId()`                                              | L'identifiant qui étiquette chaque échantillon, renouvelé à l'échéance (PS-24)                                              |
| `clearClientId()`                                            | Oublie l'identifiant (stockage + cache) — le droit à l'effacement (RGPD art. 17) ; arrête l'émetteur qui l'envoyait (PS-24) |
| `start()` / `stop()`                                         | Démarre / arrête la boucle. `start` rend `false` si la config l'interdit                                                    |
| `toggle()`                                                   | Bascule, et rend l'état après l'appel — ce que pilote l'interrupteur du volet                                               |
| `isEmitting()`                                               | La boucle tourne-t-elle                                                                                                     |
| `getStatus()`                                                | L'état de l'émetteur et l'heure du dernier envoi réussi (PS-21, 1.2.0)                                                      |
| `showOthers(visible)`                                        | Délègue à `RealtimeLayer.start` / `stop`                                                                                    |
| `registerTransport(key, factory)`                            | Point d'extension — **avant** le premier envoi                                                                              |
| `listTransports()`                                           | Les clés enregistrées, pour le diagnostic                                                                                   |

---

## Fonctionnalités

| Id        | Fonctionnalité                               | Comportement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PS-01** | Émission périodique                          | Toutes les `intervalMs`, si la veille GPS est active et une position connue 1 000 ms au moins, 30 000 si la valeur est nulle, négative ou non numérique                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **PS-02** | Transport HTTP                               | `POST` de la charge sur `endpoint`, sans en-tête d'authentification propre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **PS-03** | Transport WebSocket                          | `GeoLeaf.Ws.send(channel, payload)` — n'initialise **jamais** la connexion                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **PS-04** | Registre de transports                       | `registerTransport(key, factory)` — ajouter un transport ne modifie aucun code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **PS-05** | Garde de distance                            | Sous `minDistanceM` de déplacement, le point n'est pas émis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **PS-06** | Trois modes                                  | `auto` (dès le boot) · `manual` (sur clic) · `off` (jamais)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **PS-07** | Identifiant client stable                    | Frappé une fois, persisté, préfixe `loc:` ; **`clearClientId()` l'efface** (RGPD art. 17)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **PS-08** | Réception des autres                         | `showOthers(true)` délègue à `RealtimeLayer.start(layerId)` ; `false` → `stop`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **PS-09** | Volet du partage                             | La fonction `position-share.panel` (onglet « Partager ») est offerte si `showButton` et la capacité `geolocation`. Son volet porte un interrupteur (`role="switch"`), allumé tant que la position part, y compris quand elle a été lancée ou arrêtée sans lui, et une phrase : un bandeau reste affiché tant que le partage est actif. En mode `off`, l'interrupteur est refusé en le disant (`share-panel.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **PS-10** | Indicateur d'émission                        | L'utilisateur voit que sa position part — non négociable. Levé au premier point reçu, **baissé dès qu'un cycle n'en a plus** (GPS coupé depuis le contrôle du core) et relevé au suivant (1.0.6) : il montait au démarrage et ne redescendait jamais tant que la boucle tournait                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **PS-11** | Changement d'état dit                        | Le début et l'arrêt du partage sont dits par la région polie de la page (`announce`, clé `position-share:status`) : à l'apparition de l'indicateur, son texte (`position-share.status.emitting`) ; à son retrait, `position-share.status.stopped` (« Partage de ma position arrêté »), six langues. L'indicateur lui-même n'est **pas** une région vivante — créée avec son texte déjà dedans, elle n'était jamais lue — et son fond est opaque (`css/geoleaf-position-share.css`), pour que le contraste de son texte sur la carte se mesure. Rien n'est dit si l'indicateur n'a pas pu se monter (`indicator.ts`)                                                                                                                                                                                                                                                                                                                                       |
| **PS-12** | Noms sur le fil (1.1.0)                      | Les transports intégrés envoient la longitude sous `lng`, ou sous `lon` avec `longitudeField: "lon"` — jamais les deux —, et sans `clientId` avec `sendClientId: false` (`transports/wire.ts`). La charge canonique `PositionPayload` ne change pas : un transport tiers la reçoit entière et nomme lui-même                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **PS-13** | Renvoi d'une position immobile (1.1.0)       | `resendAfterMs` : la dernière position repart, horodatée à l'envoi, quand le délai est passé depuis le dernier échantillon parvenu et qu'aucun déplacement n'a franchi `minDistanceM` — pour un serveur qui oublie une position au bout de quelques minutes. Vérifié à chaque cycle : le renvoi vient au plus un `intervalMs` après le délai. Absent : une position immobile part une fois, comme avant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **PS-14** | Rien ne part page masquée (1.1.0)            | Aucun envoi tant que `document.visibilityState` vaut `hidden`, renvoi compris, **pour tous et sans réglage** ; la page qui revient envoie aussitôt. Changement de défaut assumé : une position partagée sans qu'on voie la page qui la partage n'est plus envoyée. L'écoute de la visibilité est posée au démarrage et retirée à l'arrêt                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **PS-15** | Arrêt sur refus (1.1.0)                      | `stopOnRefusal` : un `403` dont le corps déclare l'un de ces codes (`code`, sinon `error` ; JSON simple ou problem details, lu borné par `transports/refusal.ts`) arrête l'émetteur, prévient l'utilisateur (`position-share.error.refused`, six langues) et émet `geoleaf:position-share:refused` `{ status, code }` — ni position ni identifiant. Aucune nouvelle tentative avant un nouveau démarrage ; le mode `auto` ne démarre qu'au boot. Tout autre refus perd l'échantillon, comme avant                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **PS-16** | L'arrêt efface la dernière position (1.1.0)  | `stopEmission` oublie la dernière position envoyée et son heure ; un échantillon encore en vol au moment de l'arrêt ne marque pas la reprise. Une reprise envoie la position de son propre moment, jamais celle d'un tour précédent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **PS-17** | Code de refus imbriqué (1.2.0)               | `refusalCodePath` : chemin pointé (`"error.code"`) lu dans le corps d'un refus avant `code` et `error`, par le même lecteur borné (16 384 caractères, 3 s) ; au plus 8 segments, aucun segment hérité. Un chemin qui ne trouve rien retombe sur la lecture d'avant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **PS-18** | Statuts d'arrêt (1.2.0)                      | `stopOnRefusalStatus` (`[403]` par défaut) : les statuts auxquels `stopOnRefusal` s'applique. `geoleaf:position-share:refused` porte le statut réel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **PS-19** | Source de position propre (1.2.0)            | `positionSource: "watch"` (`position-source.ts`) : une veille `navigator.geolocation` du greffon, démarrée et arrêtée avec la boucle ; ni clic sur le contrôle, ni recentrage, ni exigence de la capacité `geolocation`. Un refus de permission arrête l'émetteur (raison `permission-denied`) ; toute autre erreur le laisse attendre. En `auto`, démarrage direct à `geoleaf:app:ready`. Défaut `"control"`, inchangé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **PS-20** | Aucun identifiant sans envoi (1.2.0)         | `sendClientId: false` : `getClientId()` n'est plus appelé par la boucle — rien n'est créé ni gardé dans le stockage —, et `PositionPayload.clientId` est absent pour un transport tiers (le champ devient optionnel)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **PS-21** | L'état pour un hôte qui l'affiche (1.2.0)    | `showBadge: false` coupe le badge et ses annonces, `showMessages: false` les notifications du greffon, indépendamment de `showButton`. `geoleaf:position-share:status` (`emitter-status.ts`) part à chaque changement d'état — `waiting`, `sending`, `hidden`, `stopped` et sa raison (`user`, `refused`, `permission-denied`, `unmounted`, `identifier-cleared` depuis la 1.3.0, `origin-refused`) — et à chaque envoi réussi (`lastSentAt`), sans position ni identifiant ; `getStatus()` rend le même objet. Un arrêt sans boucle en marche ne dit rien                                                                                                                                                                                                                                                                                                                                                                                                |
| **PS-22** | Adresse du transport `http` jugée (1.3.0)    | `endpoint` doit commencer par `https://` et ne porter aucun identifiant (`user:pass@`) ; sinon la configuration est invalide et l'émetteur ne démarre pas — l'adresse n'est ni rétrogradée ni réécrite, et le message ne la répète jamais. Une adresse relative est donc refusée elle aussi. Un transport enregistré par l'hôte juge sa propre adresse ; le transport `websocket` ne construit aucune adresse (`config.ts` → `validateConfig`) Cette adresse doit aussi être sur une origine admise par l'hôte (`Sync.setWriteOrigins`) : jugée au départ et avant chaque échantillon ; refusée, l'émetteur s'arrête (raison `origin-refused`) et le dit (`position-share.error.originRefused`). Une redirection n'est pas suivie. Le `channel` du transport `websocket` fait 256 caractères au plus, sans `#`, `+` ni caractère de contrôle ; quel canal un utilisateur peut écrire reste au serveur                                                     |
| **PS-23** | Le badge du mode `auto` est à l'hôte (1.3.0) | En `auto` le partage démarre sans geste : le badge s'affiche quoi que dise `showBadge` au profil. Seul le code de l'hôte l'éteint, `GeoLeaf.PositionShare.configure({ showBadge: false })`, qui l'éteint dans tous les modes. En `manual`, le `showBadge: false` du profil reste honoré, et `configure({ showBadge: true })` ne le force pas (`host-settings.ts`, `emitter.ts` → `_badgeShown`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **PS-24** | Identifiant à durée de vie (1.3.0)           | L'identifiant vit trente jours, ou la durée donnée par `configure({ clientIdLifetimeMs })` ; passé ce délai, la lecture suivante en frappe un neuf, et un émetteur en marche envoie son échantillon suivant sous le nouveau. Sa date est gardée à côté de lui (`geoleaf.position-share.clientIdMintedAt`) ; un identifiant gardé sans date, ou daté du futur, commence sa durée à la première lecture. `clearClientId()` efface les deux clés et arrête l'émetteur qui envoyait l'identifiant, raison `identifier-cleared` ; avec `sendClientId: false` rien ne partait sous lui, l'émetteur continue (`client-id.ts`). « Oublier cet appareil » va plus loin : le greffon inscrit une étape auprès de `GeoLeaf.Storage.forgetDevice()` (`forgetSharedPosition`, `emitter.ts`) qui arrête l'émetteur **qu'il envoie ou non l'identifiant**, raison `identifier-cleared`, puis efface l'identifiant et sa date ; un core antérieur à 3.32.0 n'inscrit rien |
| **PS-25** | Le départ automatique est à l'hôte           | `configure({ autoStart: false })` : rien ne démarre sans geste, quoi que dise le profil, et un partage parti seul s'arrête ; celui qu'une personne a démarré continue. `enabled: false` dans la configuration de l'hôte ne suffit pas : un profil peut le rallumer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

---

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Le détail de chaque comportement est dans la ligne de `## Fonctionnalités` citée.

- **Annonces.** Le début et l'arrêt du partage sont dits par la région polie de la page ;
  l'indicateur lui-même n'est pas une région vivante (PS-11).
- **L'interrupteur.** Nommé, `aria-checked` suit l'état réel de l'émission (PS-09).
- **Contraste.** Le fond de l'indicateur est opaque, pour que le contraste de son texte sur la carte
  se mesure (PS-11).
- **Langue.** Chaque libellé vient du dictionnaire du paquet (six langues, gardé par
  `src/__tests__/dictionaries.test.ts`).
- **Ce que le socle porte.** `announce` (`@geoleaf/host-runtime`).
- **Gardes.** `e2e/112-a11y-surfaces.spec.ts` (indicateur affiché, scanné par axe),
  `e2e/118-reflow-and-spacing.spec.ts` ; `src/__tests__/indicator.test.ts`,
  `share-panel.test.ts`.

---

## Configuration

Bloc `modules.position-share` — **la seule branche du profil** que ce plugin lit (INV-CONFIG,
porté par `PC-14` dans `scripts/verify-plugin-contract.cjs` et rejeté au scaffold par
`scripts/create-plugin.cjs`). Défauts appliqués dans `src/config.ts`.

| Clé                   | Type                          | Défaut      | Rôle                                                                                                                    |
| --------------------- | ----------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| `enabled`             | `boolean`                     | **`false`** | opt-in dur — une position est une donnée personnelle                                                                    |
| `mode`                | `"auto" \| "manual" \| "off"` | `"off"`     | émission : dès le boot · sur clic · jamais                                                                              |
| `transport`           | `string`                      | `"http"`    | `"http"`, `"websocket"`, ou une clé enregistrée                                                                         |
| `endpoint`            | `string`                      | —           | URL du POST — obligatoire si `transport: "http"` ; en `https://`, sans identifiants (PS-22) ; origine admise par l'hôte |
| `channel`             | `string`                      | —           | canal — obligatoire si `transport: "websocket"` ; 256 caractères au plus, sans joker (PS-22)                            |
| `intervalMs`          | `number`                      | `30000`     | cadence d'émission ; 1 000 au moins (PS-01)                                                                             |
| `minDistanceM`        | `number`                      | `10`        | sous ce déplacement, on n'émet pas                                                                                      |
| `showButton`          | `boolean`                     | `true`      | bouton du volet de partage (refus dit en mode `off`)                                                                    |
| `receive.enabled`     | `boolean`                     | `false`     | afficher les autres                                                                                                     |
| `receive.layerId`     | `string`                      | —           | couche cible, déléguée à `realtime-layer`                                                                               |
| `longitudeField`      | `"lng" \| "lon"`              | `"lng"`     | nom de la longitude sur le fil (PS-12)                                                                                  |
| `sendClientId`        | `boolean`                     | `true`      | `false` : sans `clientId` sur le fil (PS-12)                                                                            |
| `resendAfterMs`       | `number`                      | —           | renvoi d'une position immobile (PS-13)                                                                                  |
| `stopOnRefusal`       | `string[]`                    | —           | codes de refus d'un `403` qui arrêtent l'émetteur (PS-15)                                                               |
| `stopOnRefusalStatus` | `number[]`                    | `[403]`     | statuts auxquels `stopOnRefusal` s'applique (PS-18)                                                                     |
| `refusalCodePath`     | `string`                      | —           | chemin du code de refus dans un corps imbriqué (PS-17)                                                                  |
| `positionSource`      | `"control" \| "watch"`        | `"control"` | source de la position (PS-19)                                                                                           |
| `showBadge`           | `boolean`                     | `true`      | badge « partage en cours » et ses annonces (PS-21) ; `false` honoré en `manual` seulement (PS-23)                       |
| `showMessages`        | `boolean`                     | `true`      | notifications du greffon (PS-21)                                                                                        |

🛑 **`enabled` ET `mode` sont tous deux fermés par défaut, et les deux clés ne disent pas la même
chose** (1.0.4). `enabled` gouverne l'émission AU DÉMARRAGE (`mode: "auto"`) ; l'interrupteur du
volet passe outre, parce que c'est le geste de l'utilisateur. `mode: "off"` refuse tout, interrupteur compris. Le scaffold pose `enabled: true`
comme défaut générique — **ce plugin le renverse**, parce que la donnée qu'il transporte est la
position d'une personne, et qu'un défaut ouvert transformerait une simple mise à jour de
dépendance en fuite de données.

---

## Contrat d'extension

```ts
export interface PositionPayload {
    clientId?: string; // absent avec sendClientId: false (1.2.0)
    lat: number;
    lng: number;
    accuracy?: number;
    timestamp: number;
}

export interface IPositionTransport {
    /** Rejette pour signaler l'échec : le point est alors JETÉ, jamais mis en file. */
    send(payload: PositionPayload): Promise<void>;
    close?(): void;
}

export function registerTransport(
    key: string,
    factory: (cfg: PluginConfig) => IPositionTransport
): void;
```

Patron **ADR-WS01 rejoué** : un seul paquet, les transports tiers injectés par le consommateur, et
**ajouter un transport ne modifie aucun code existant**. Le prix est le même que là-bas et il est
explicite : `registerTransport()` doit être appelé **avant** le premier envoi.

Les transports intégrés façonnent le fil par `toWire` (PS-12) ; le transport HTTP rejette un
non-2xx par une erreur nommée `PositionRefusedError` (statut, code de refus du corps), qui reste un `HttpFetchError`
de nature `"network"` comme avant la 1.1.0. Un transport tiers qui veut l'arrêt sur refus (PS-15)
rejette avec une erreur qui porte le `status` (un de `stopOnRefusalStatus`, `403` par défaut) et le
`code` : l'émetteur lit la forme, pas la classe.

⚠️ **La clé de transport n'est PAS validée à la configuration.** La disponibilité d'un transport
est une question de **moment**, pas de forme : un transport tiers s'enregistre après le chargement
du profil. Valider tôt rejetterait une configuration correcte.

---

## Décisions de conception

### Pourquoi un plugin, et non une capacité in-core

La grille de placement de [`CDC_kernel.md`](../CDC_kernel.md) §Dépendances et frontières s'arrête
à la question 2 — **un tiers pourrait-il l'écrire sans aide ?** Oui : tout ce dont il a besoin est
déjà public. Et chaque hôte candidat porte une frontière que la feature casserait : la capacité
`geolocation` « ne mémorise rien » et le core ne peut pas dépendre d'un plugin
(`no-plugin-in-core`) alors que l'authentification vient du `connector` ; `websocket` « ne connaît
ni couche, ni carte, ni entité » ; `realtime-layer` est le sens **entrant**, on le réutilise tel
quel.

### Les trois contraintes qui ne se devinent pas

**1 — `mode: "auto"` bute sur une contrainte navigateur qu'aucun design ne supprime.** Émettre
suppose une veille GPS active, donc une permission accordée ; et la veille du core ne démarre que
sur **clic**. Le plugin la déclenche au boot en cliquant par programme le contrôle
`.geoleaf-ctrl-geolocation a` — l'idiome déjà employé par
`packages/plugins/measure/src/tools/tool-gps.ts`. Si la veille n'est pas active au terme du délai de
grâce (`PERMISSION_GRACE_MS`, `lifecycle.ts`) — permission refusée, ou premier relevé trop lent —,
l'émission automatique **ne démarre pas**, et la console le dit **une seule fois** par page
(`notifyDeniedOnce`) ; l'interrupteur du volet reste le moyen de la lancer, et redemande la veille.

**2 — L'authentification est asymétrique entre les deux transports, et le silence est le piège.**
En HTTP, le `connector` donne le porteur gratuitement — **mais seulement si l'`endpoint` est sur la
même origine que `connector.baseUrl`**. Ailleurs, la requête part **sans jeton, en silence**. En
WebSocket, elle dépend du transport que l'hôte a choisi (`websocket` 1.2.0) : `socket.io` et `mqtt`
transmettent `auth` ; `native-ws` ne peut pas, et repose sur le cookie de session.

**3 — Le transport WebSocket n'appelle JAMAIS `GeoLeaf.Ws.init()`.** La connexion appartient à
l'intégrateur et sert peut-être déjà des couches temps réel ; `init` détruit avant de reconstruire.
Corollaire : la politique de file est **la sienne**, et son défaut `queueOnDisconnect: true`
**rejouerait des positions périmées** à la reconnexion.
✅ **Recommandation explicite : `queueOnDisconnect: false`** pour toute connexion qui porte ce
plugin. C'est le même raisonnement que le « aucune file côté plugin » ci-dessus, appliqué à la
couche que ce plugin ne possède pas.

**3 bis — La fonction de menu ne se déclare que sur le chemin EAGER.** Une fonction inscrite au
registre du core est honorée si elle l'est **avant** `GeoLeaf.boot()` — le cas de l'intégrateur qui
charge le bundle par une balise `<script>`, comme le README de ce paquet le prescrit. Là, elle en est
la **seule** déclaration : il n'y a pas d'`init.js` chez lui. Après `init()` — le chemin paresseux de
l'app, qui déclare la fonction elle-même avant le boot — le menu est déjà construit : elle serait
stockée, non dessinée avant le montage suivant. D'où la condition `registry.isInitialized() !== true`,
que porte `registerPluginModule` (`@geoleaf/host-runtime`) : le module y est inscrit **sans** elle.
⚠️ **`!== true` et non `=== false`** : un hôte sans `isInitialized` rend `undefined`, et la fonction
EST déclarée. Échouer dans ce sens est le bon — un avertissement de trop coûte une ligne de console,
une déclaration manquante coûte le bouton.

**4 — Le plugin est chargé PARESSEUSEMENT, donc son écouteur de boot ne suffit pas.** L'app
l'enregistre par `registerLazy` : son import peut survenir longtemps après `geoleaf:app:ready`, et
un écouteur posé sur un signal déjà passé ne s'exécute **jamais**. Le mode `auto` et la réception
resteraient muets — sans erreur, sans trace, exactement comme un plugin dont personne n'a besoin.

🛑 **Cette contrainte ne figurait pas dans la spécification initiale : elle a été trouvée par
`lazy-plugin-boot-subscription.guard.test.ts`, qui a rougi sur le code livré.** Elle est la
troisième occurrence de la classe dans ce dépôt, après `realtime-layer` et `geocoding`.
✅ **Le remède est un repli explicite** : après avoir posé l'écouteur, `initLifecycle()` teste
`getNativeMap()` et exécute le même travail immédiatement si la carte existe déjà — une garde
interne empêchant que l'écouteur et le repli ne le fassent tous les deux. Le mécanisme est nommé
dans `SURVIVANTS_TARDIFS`, comme l'exige cette garde.

**5 — Le démontage : la boucle d'émission est un minuteur du plugin, pas de la carte (1.0.2).**
`GeoLeaf.mount()` démonte l'application en détruisant le registre de modules du core. Jusqu'à
1.0.1, rien de cela n'atteignait ce plugin : il n'inscrivait que son bouton, sans démontage — et
rien du tout, chargé à la demande. Mesuré dans un navigateur, émission lancée puis `unmount()` :
l'intervalle survivait, `isEmitting()` répondait vrai, le badge restait dans le conteneur d'une
carte qui n'existait plus. ⚠️ **Ce que la mesure dit exactement** : avec une veille de
géolocalisation tenue active, des positions partaient encore, application démontée ; la veille de
l'application étant arrêtée avec elle, rien ne partait — jusqu'à ce qu'une veille redevienne
active, et l'envoi reprenait alors sans que personne ait rappuyé sur le bouton.

Le module inscrit au registre porte `destroyLifecycle()`, sur les deux chemins, et retire le volet
(`destroySharePanel()`) :

- la boucle et son transport sont arrêtés (`stopEmission()`), le badge retiré ;
- le délai de grâce du mode `auto`, s'il court encore, est annulé — sans quoi l'émission
  démarrait huit secondes **après** le démontage ;
- la réception que ce plugin a lancée est arrêtée (`stopReceive()`), par l'identifiant de couche
  qu'il a retenu, la configuration étant remise à zéro avec l'application ;
- le verrou du travail de boot (`_ran`) est relâché.

L'écouteur de `geoleaf:app:ready` n'est plus `{ once: true }` : il reste pour la vie de la page,
et le boot de l'application suivante relance `auto` et la réception. 🛑 **Une émission lancée à
la main n'est PAS reprise** : c'est l'utilisateur qui l'allume, sur l'application qu'il a devant
lui. Gardé par `src/__tests__/lifecycle.test.ts` et `e2e/75-remount-plugins.spec.ts`.

---

## Frontières

| Frontière                                                                                     | Ce qu'elle interdit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `no-plugin-in-core`                                                                           | Le core n'a **aucune** référence à ce paquet — seulement `PositionShare` déclaré, typé par le registre que le greffon augmente                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `PCB-01`                                                                                      | Aucun import profond dans `packages/core/src/` — la garde de distance est réimplémentée sur place plutôt qu'importée du core                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Aucun import statique du core                                                                 | Le paquet n'importe **aucune valeur** de `@geoleaf/core` ; les types seuls sont permis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `PSF-01`                                                                                      | Ne jamais re-définir un symbole canonique de `@geoleaf/host-runtime` — les primitives HTTP viennent de `packages/libs/host-runtime/src/http.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| INV-CONFIG / `PC-14`                                                                          | Une seule branche de profil : `modules.position-share.*`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| INV-FACADE                                                                                    | `src/public-api.ts` expose, il ne calcule pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **`enabled` = émission au démarrage ; l'interrupteur l'allume sauf en `mode: "off"`** (1.0.4) | Le profil livré porte `enabled: false` avec le bouton affiché : l'utilisateur doit pouvoir allumer le partage. `startEmission({ fromUser })` passe outre `enabled` pour le geste de l'utilisateur ; `mode: "off"` refuse les deux. Le démarrage refuse aussi, en le disant à l'écran, ce qu'il ne peut pas tenir : sans la capacité `geolocation` (la fonction n'est alors pas offerte, `requiresCapability`), avec le transport `websocket` tant que `GeoLeaf.Ws` n'est pas connecté, et avec une configuration qui ne peut pas émettre — une clé compagne absente (`http` sans `endpoint`), une valeur mal formée, un transport que personne n'a enregistré : le journal nomme la clé, l'utilisateur lit `position-share.error.notConfigured` (six langues). Comme les autres refus, il n'est dit que pour un démarrage demandé par l'utilisateur, et se tait sous `showMessages: false`. Un démarrage demande la veille GPS lui-même — à CHAQUE appui où elle n'est ni active ni en attente de son premier point, lu dans `getState()` (`active`, `watchId`) ; le badge ne se lève qu'au premier relevé, sous le bandeau de synchronisation et, sur un téléphone, sous le champ de recherche. `auto` est préchargé par l'application quand le profil le demande (`init.js`) ; `showOthers(true)` refuse une couche de réception que le profil ne déclare pas | Une règle uniforme pour `enabled` (masquer le bouton) : elle retirait le seul moyen d'allumer le partage |
