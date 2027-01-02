---
title: "GeoLeaf — Authentification HTTP avec @geoleaf-plugins/connector"
---

# GeoLeaf — Authentification HTTP avec @geoleaf-plugins/connector

**Package :** `@geoleaf-plugins/connector`
**Licence :** MIT — destiné à npmjs.org ; sa présence et sa version au registre se mesurent
(`npm view @geoleaf-plugins/connector version`) et ne sont pas recopiées ici.

> ℹ️ **Ce guide a vécu dans `packages/core/docs/` jusqu'au 10/08/2026.** Il documente un plugin :
> il vit désormais dans le dossier de ce plugin (le tarball npm, lui, n'emporte que son README), et
> il a emporté avec lui l'unique exemption de la règle `SYNC-02` (« aucune référence à un plugin
> dans les docs du core »). La règle, elle, n'a pas bougé — elle a été vue rougir après le
> déménagement pour s'en assurer.

---

## Vue d'ensemble

`@geoleaf-plugins/connector` est un plugin MIT qui ajoute une couche d'authentification transparente à GeoLeaf. Il intercepte les requêtes `fetch` adressées sous `baseUrl` (GeoJSON, WFS, REST, tout format) et y injecte automatiquement un header `Authorization: Bearer <token>`.

**Cas d'usage principal :** protéger vos données cartographiques derrière une authentification sans modifier le code de chargement des couches.

**Fonctionnalités :**

- Monkey-patch `window.fetch` — les requêtes sous `baseUrl` reçoivent le header, sauf les routes d'authentification et les écritures d'une couche déclarée `write.auth: "none"`
- Échéance lue dans la réponse du serveur (`expiresIn`, le jeton n'est pas décodé) + renouvellement automatique avant l'échéance et sur un `401` ; une panne du point de renouvellement garde la session, seul un refus l'efface
- Persistance du token en IndexedDB (survit au rechargement de page)
- Modal de connexion accessible (aucune dépendance CSS externe)
- Intercept MapLibre `transformRequest` pour les tuiles vectorielles (MVT) que la carte affiche ; les archives PMTiles passent par `window.fetch`, que la bibliothèque `pmtiles` emploie — comme les tuiles et les glyphes que la préparation hors ligne télécharge

---

## Installation

```bash
npm install @geoleaf-plugins/connector
```

> **Prérequis :** `@geoleaf/core` `^4.0.0` (peer dependency).

---

## Intégration avec GeoLeaf

Le connector doit être importé **après** `@geoleaf/core` et configuré **avant** `GeoLeaf.boot()` :

```js
import "@geoleaf/core";
import "@geoleaf-plugins/connector";

await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    getToken: () => localStorage.getItem("my-token"),
});

GeoLeaf.boot({
    config: {
        data: {
            activeProfile: "mon-profil",
            profilesBasePath: "./profiles/",
        },
    },
});
```

En CDN :

```html
<!-- MapLibre GL JS — peer dependency, avant tout le reste -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.css" />
<script type="module">
    import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.mjs";
    globalThis.maplibregl = maplibregl;
</script>

<script
    type="module"
    src="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf.esm.js"
></script>
<script type="module" src="geoleaf-connector.plugin.js"></script>
<script type="module">
    await GeoLeaf.Connector.configure({
        baseUrl: "https://api.example.com",
        getToken: () => "MY_TOKEN",
    });
    GeoLeaf.boot({
        config: { data: { activeProfile: "mon-profil", profilesBasePath: "./profiles/" } },
    });
</script>
```

---

## Scénarios d'utilisation

| Scénario                   | Configuration                               | Cas d'usage                            |
| -------------------------- | ------------------------------------------- | -------------------------------------- |
| **S1** — Token statique    | `getToken: () => 'static'`                  | Dev / smoke test sans serveur          |
| **S2** — Login modal + JWT | `auth: { endpoint, ui: true }`              | Login modal + JWT + refresh auto (IDB) |
| **S3** — SSO externe       | `getToken: () => localStorage.getItem(...)` | Token existant géré par une autre lib  |
| **S4** — Provider async    | `getToken: async () => await myAuth.get()`  | N'importe quel SDK d'identité          |
| **S5** — Token silencieux  | `auth: { endpoint, ui: false }`             | Token pré-chargé en IDB — pas de modal |
| **S6** — Données publiques | `getToken: () => 'STATIC_DEV_TOKEN'`        | Démo publique, données non sensibles   |
| **S7** — Paire de jetons   | `auth: { endpoint, contract: "pair", … }`   | Accès + renouvellement à usage unique  |

### S1 — Token statique (développement)

```js
await GeoLeaf.Connector.configure({
    baseUrl: "http://localhost:3000",
    getToken: () => "MY_DEV_TOKEN",
});
```

> Un `console.warn` est émis si le token ne contient pas `.` (non-JWT). Normal en mode dev.

### S2 — Authentification avec modal de connexion

```js
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    auth: {
        endpoint: "https://api.example.com/auth/login",
        ui: true, // affiche une modal si aucun token valide en IDB
    },
});
```

Le connector vérifie d'abord IndexedDB. Si aucune session n'est stockée, ou si son renouvellement est refusé, la modal de connexion s'affiche. Le token obtenu est persisté en IDB et rafraîchi automatiquement avant expiration.

Une session dont le renouvellement ne peut pas **aboutir** — hors réseau, délai dépassé, `503` — n'est pas une absence : elle est gardée, `configure()` se résout sans modal (avec ou sans `ui`), et le renouvellement est retenté au retour du réseau, au retour au premier plan et à chaque saisie mise en file.

Ce que le serveur doit répondre — la route de connexion, `POST {endpoint}/refresh`, les champs `token` et `expiresIn` (en secondes), et la lecture de chaque statut — est écrit dans [le contrat serveur](https://github.com/geoleaf/geoleaf-js/blob/main/packages/core/docs/SERVER_CONTRACT.md), §3.

### S7 — Paire accès / renouvellement à usage unique

```js
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    auth: {
        contract: "pair",
        endpoint: "https://api.example.com/oauth/token",
        refreshEndpoint: "https://api.example.com/oauth/refresh",
        revokeEndpoint: "https://api.example.com/oauth/revoke", // facultatif
        probeEndpoint: "https://api.example.com/sante", // facultatif — à déclarer sur le terrain
        ui: { mount: () => document.querySelector("#panneau"), onDismiss: () => fermerPanneau() },
    },
});
```

Pour un serveur qui répond `{ access_token, refresh_token, expires_in, refresh_expires_in? }` (la
forme de RFC 6749 §5.1) et fait tourner le jeton de renouvellement à chaque appel. Le jeton
d'accès reste en mémoire seulement, le jeton de renouvellement est stocké en IDB. Un seul
renouvellement à la fois par appareil (`navigator.locks`), le jeton relu sous le verrou, la paire
neuve diffusée aux autres onglets (`BroadcastChannel`). La déconnexion efface d'abord, dans tous
les onglets, puis révoque.

**Un jeton de renouvellement est présenté une fois** (1.6.0) : il est marqué en base avant de partir.
Si la réponse ne revient pas, il a peut-être servi ; il n'est pas représenté, la session finit dans
tous les onglets et `auth-error` porte `cause: "responseLost"`. Ce qui n'est **pas** parti ne laisse
pas de trace, et la session est gardée.

⚠️ **Déclarer `probeEndpoint` dès que l'application sert sur le terrain.** Le navigateur ne dit pas
si une requête en échec était partie. Sans sonde, seul `navigator.onLine` à `false` compte comme
« non envoyé » : sur un réseau présent qui ne porte rien, un renouvellement en échec met fin à la
session. La sonde est une route quelconque qui répond (santé, document public), appelée en `GET` sans
jeton ; depuis une autre origine, elle doit autoriser la vôtre (CORS).

Les autres réglages de ce contrat : `reuseInterval` (secondes pendant lesquelles **votre serveur**
tolère un jeton représenté ; 0 par défaut, jamais au-dessus du sien), `refreshLifetime` (durée du
jeton de renouvellement si le serveur n'envoie pas `refresh_expires_in`), `sharedSession`
(ci-dessous). Le détail est au README du paquet et au §3.3 du
[contrat serveur](https://github.com/geoleaf/geoleaf-js/blob/main/packages/core/docs/SERVER_CONTRACT.md),
qui dit aussi ce que votre serveur doit répondre : un `408`, `429`, `500` ou `503` au renouvellement
garantit que le jeton n'a **pas** été consommé.

### Un onglet déconnecté, et la session qu'un autre ouvre

Par défaut, se connecter dans un onglet connecte les autres. `auth.sharedSession: "notify"` met à
l'écart un onglet déconnecté : il ne prend ni le jeton diffusé ni celui de la base, ne renouvelle
rien, et `getSession()` répond `absent`. `geoleaf:connector:session-available` prévient l'hôte une
fois par session ; l'onglet rejoint en **rechargeant**, ou en se connectant lui-même. Un second
`configure()` dans la même page ne le fait pas rejoindre.

C'est pour un hôte qui exécute un script tiers tant que personne n'est connecté (un défi
anti-robot), et qui veut que ce script ne partage jamais une page avec un jeton. ⚠️ C'est une
hygiène, pas une frontière : un script hostile de la même origine lit la base lui-même.

### Connexion en deux temps — `secondFactor`

Pour un serveur qui demande un second facteur (code à six chiffres d'une application
d'authentification) (1.7.0). Le premier appel est refusé en `403` avec un code de refus qui
l'annonce et, dans le corps, un **défi** opaque ; le second appel poste le défi et le code au
**même** `endpoint`, et reçoit la même paire qu'une connexion en un temps.

```js
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    auth: {
        contract: "pair",
        endpoint: "https://api.example.com/oauth/token",
        refreshEndpoint: "https://api.example.com/oauth/refresh",
        secondFactor: {
            refusalCode: "second_factor_required", // obligatoire
            invalidCodeRefusal: "invalid_code", // code faux : le défi reste valable
            expiredRefusal: "challenge_expired", // défi expiré ou servi : retour au mot de passe
        },
        ui: true,
    },
});
```

Les autres membres nomment où lire le défi et sa durée dans le corps du refus (`challengePath`,
`expiresInPath`, chemins pointés, `"challenge"` et `"expires_in"` par défaut) et les champs du
second appel (`challengeField`, `codeField`, `"challenge"` et `"code"` par défaut). Le code de refus
se lit comme tout refus (problème `code` ou `error`, ou `auth.readRefusal`) et, sous ce réglage, dans
le `code` ou l'`error` d'un corps JSON simple.

La fenêtre demande le code dans le même formulaire (clavier numérique, code proposé par l'appareil),
avec **Recommencer** pour revenir au mot de passe. Un code faux redemande ; un défi expiré — le
serveur le dit, ou son `expires_in` s'écoule sur l'appareil — ramène au mot de passe, avec un message.
Le mot de passe n'est pas gardé pour le second temps ; ni mot de passe, ni défi, ni code n'entre
dans un événement, un message ou la console. Un refus du second temps arrive en `login-failed`
(`status`, `code`, sans `problem`). Sans réglage, rien ne change ; réglage actif mais `403` sans
défi, la connexion finit comme avant. La session ouverte en deux temps se renouvelle comme une autre.

### S4 — Provider async (SDK d'identité tiers)

Le fournisseur est appelé à **chaque** requête qui a besoin du jeton : chaque `fetch` intercepté, chaque tuile vectorielle, chaque chargement GeoJSON de l'ouvrier. Une promesse atteint les tuiles avec MapLibre ≥ 5.21 et l'ouvrier avec `@geoleaf/core` ≥ 3.4.0. Un fournisseur qui jette ou rejette fait échouer la requête de la page ; tuiles et chargements de l'ouvrier partent alors sans jeton, jusqu'à ce qu'il réponde de nouveau.

```js
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com",
    getToken: async () => {
        // Demande un rafraîchissement si le token expire dans moins de 30 s.
        await authClient.refreshIfExpiringWithin(30);
        return authClient.token;
    },
});
```

---

## API

### `GeoLeaf.Connector.configure(config)`

```typescript
await GeoLeaf.Connector.configure({
    baseUrl: "https://api.example.com", // Les requêtes sous ce préfixe (même origine, même chemin) reçoivent le jeton
    getToken: () => "JWT_TOKEN", // Fonction synchrone ou async retournant le token
    // — OU —
    auth: {
        endpoint: "https://api.example.com/auth/login", // Endpoint login (POST)
        contract: "token", // défaut — ou "pair" (S7)
        ui: true, // true → modal si absent | false → pas de fenêtre : ConfigError si absent | objet → voir ci-dessous
        requireSession: true, // défaut — false : démarrer déconnecté
        readRefusal: ({ status, contentType, body }) => ({ code, message }), // facultatif
    },
});
```

**Démarrer sans session.** Par défaut, `configure()` exige une session : sans elle il ouvre la fenêtre
(`ui`), ou rejette par un `ConfigError`. `requireSession: false` démarre déconnecté : il se résout,
n'ouvre rien et ne rejette rien. Tout le reste est en place, compte des réglages compris ;
`openLoginModal()` ouvre le formulaire quand l'hôte le demande, avec `mount`, `notice` et
`reloadOnSuccess`. Une session qui finit **plus tard** ouvre la fenêtre comme d'habitude.

**Lire le refus de votre serveur.** Un refus `application/problem+json` est lu par le plugin. Pour
une autre forme, `readRefusal` reçoit `{ status, contentType, body }` et rend `{ code?, message? }` :
le code atteint l'hôte (`login-failed`, `auth-error`), le message s'affiche sous
celui de la fenêtre, **en texte** et coupé à 300 caractères. Une fonction qui jette, ou qui rend
autre chose que des chaînes non vides, ne change rien.

### La fenêtre de connexion : une modale, ou un formulaire chez l'hôte

La forme objet de `auth.ui` monte le **même formulaire** dans un élément de l'hôte (`mount` : un
élément, ou une fonction appelée à l'ouverture), sans voile ni piège de focus global ; `Échap`
sur le formulaire et le bouton de fermeture appellent `onDismiss`. `notice` affiche un
avertissement au-dessus des champs, en texte ; `reloadOnSuccess` recharge la page après une
connexion réussie. Dans les deux présentations, le mot de passe est effacé du champ dès l'envoi,
et un `429` qui dit combien de temps attendre désactive le bouton le temps dit, avec un compte à
rebours.

### `GeoLeaf.Connector.openLoginModal()`

Ouvre la fenêtre de connexion à la demande, dans la présentation que demande `auth.ui`. Exige un `configure()` préalable portant `auth`. Il
n'y a qu'une fenêtre de connexion à la fois : appelée alors qu'elle est déjà à l'écran, la méthode
la rejoint, et sa promesse se règle avec elle.

```js
GeoLeaf.Connector.openLoginModal();
```

### `GeoLeaf.Connector.signIn(login, password)` et `confirmSecondFactor(challenge, code)`

La connexion sans la fenêtre (1.7.0), pour un hôte qui tient son propre écran.

```js
const resultat = await GeoLeaf.Connector.signIn(identifiant, motDePasse);
if (resultat.status === "second-factor") {
    await GeoLeaf.Connector.confirmSecondFactor(resultat.challenge, code);
}
```

`signIn()` rend `{ status: "signed-in" }` une fois la session stockée, ou, sous
`auth.secondFactor`, `{ status: "second-factor", challenge, expiresIn? }` sans rien stocker.
`confirmSecondFactor()` se résout une fois la session stockée ; son refus est un `AuthError` dont le
`code` est celui du serveur. Un succès émet `authenticated` ; un refus rejette l'appel sans
`login-failed`. Les deux exigent un `configure()` portant `auth`.

### `GeoLeaf.Connector.getSession()`

La session que le plugin tient, lue telle qu'elle est stockée : `{ state, expiresAt, subject }`, où
`state` vaut `valid`, `expired` ou `absent`. Rien n'est renouvelé, rien n'est envoyé, et le jeton
n'est jamais rendu. `null` avant `configure()` et en mode `getToken`, où seul l'hôte sait.

`subject` (1.8.0) dit **qui** tient la session sans le nommer : l'empreinte SHA-256 de l'identifiant
saisi à la connexion et de l'adresse de l'API, jamais l'identifiant. `null` pour une session ouverte
avant 1.8.0, ou sans `crypto.subtle`. Le cœur (3.32.0) en estampille chaque saisie hors ligne, et
n'envoie pas sous la session de l'un les saisies d'une couche `write.auth: "bearer"` faites sous
celle d'un autre.

```js
const session = await GeoLeaf.Connector.getSession();
if (session?.state === "absent") chargerLeDefiAntiRobot();
```

### `GeoLeaf.Connector.logout()`

Termine la session : le jeton stocké est effacé, en mémoire et dans la base du navigateur, et
`geoleaf:connector:signed-out` est émis. Une relance de renouvellement en attente est désarmée
d'abord. Depuis 1.8.0, les autres onglets de l'application sont prévenus : chacun abandonne le jeton
qu'il a en mémoire et émet `signed-out` à son tour, et un renouvellement qu'il avait en cours ne
réécrit pas la session. Un onglet gelé par le navigateur garde sa copie jusqu'à l'échéance du jeton,
sans pouvoir le renouveler.

`logout()` efface le jeton et rien d'autre. Pour rendre un appareil, l'hôte appelle
`GeoLeaf.Storage.forgetDevice()` du cœur (3.32.0), qui joue aussi la part de ce plugin : un
`logout()`, puis l'effacement de **toutes** les sessions gardées sur l'appareil, quelle que soit leur
API, même depuis une page qui n'a pas appelé `configure()`. Un effacement refusé par le navigateur
est nommé dans `failed` du rapport.

```js
await GeoLeaf.Connector.logout();
```

Sous `contract: "pair"`, la session est effacée dans tous les onglets, puis le jeton de
renouvellement est révoqué à `auth.revokeEndpoint` s'il est déclaré : l'effacement n'attend pas la
révocation — seulement un renouvellement déjà en vol, dont le jeton neuf est alors celui révoqué —,
et une révocation en échec laisse l'appareil déconnecté. Sous le contrat par défaut,
aucune route du serveur n'est appelée. Dans les deux cas, rien d'autre n'est effacé : les saisies en attente
d'envoi, les photos et les données préparées pour le hors-ligne restent sur l'appareil. En mode
`getToken`, l'appel ne fait rien — l'application hôte détient le jeton et termine sa session
elle-même. Il ne lève jamais, et ne fait rien avant `configure()`.

### `createConnector(config)` — export nommé ESM

Pour les cas d'intégration avancés (tests unitaires, usage sans namespace global) :

```typescript
import { createConnector } from "@geoleaf-plugins/connector";

const conn = createConnector({
    baseUrl: "https://api.example.com",
    getToken: () => "TOKEN",
});

const token = await conn.getTokenAsync();
conn.destroy(); // Neutralise les lectures de jeton de l'instance
```

L'instance n'installe ni interception de `fetch`, ni crochet d'ouvrier, ni pont de tuiles, ni
délégué de renouvellement, et n'ouvre jamais la fenêtre de connexion, `auth.ui` compris. Avec
`auth.endpoint`, elle renouvelle ses propres lectures auprès de **son** point de renouvellement, et
`destroy()` ne neutralise que ses lectures de jeton : la session du singleton, son renouvellement
compris, n'est jamais la sienne. ⚠️ Une session reste celle d'une `baseUrl` : une instance et
`configure()` sur la même API partagent le jeton stocké, et c'est la **page** qui le renouvelle
(1.6.1). Les lectures de l'instance passent alors par les routes données à `configure()`, et un
avertissement le dit une fois si les siennes diffèrent. Appelez `configure()` d'abord : une instance
lue avant lui présente le jeton stocké à sa propre route.

### Le pré-vol hors ligne et la session d'écriture

`GeoLeaf.Storage.preflight()` — le « puis-je partir ? » que le volet hors ligne affiche — porte la
session d'écriture (`@geoleaf/core` ≥ 3.11.0) : `valid` et son expiration, `expired` ou `absent`. Une
session expirée ou absente rend le verdict `degraded` : les saisies faites hors réseau attendront une
connexion.

Le cœur ne lit pas le jeton : on la lui dit. En mode `auth`, ce plugin la dit lui-même, depuis le
jeton stocké et **sans le renouveler**. En mode `getToken`, il ignore l'expiration et ne dit rien :
l'hôte, qui la connaît, la dit par `GeoLeaf.Sync.registerSessionReader`. Le lecteur ne renouvelle
rien, et répond en moins de deux secondes — au-delà, la session est rapportée inconnue (`null`).

```js
GeoLeaf.Sync.registerSessionReader(() => {
    const expiresAt = authClient.expiresAt; // epoch ms, ou null si inconnue
    if (!authClient.token) return { state: "absent", expiresAt: null };
    const expired = expiresAt !== null && expiresAt <= Date.now();
    return { state: expired ? "expired" : "valid", expiresAt };
});
```

---

### Une couche qui ne prend pas de jeton — `write.auth: "none"`

Le jeton part avec toute requête sous `baseUrl`, écritures de la file hors ligne comprises. Une
couche dont le point d'écriture est public le dit dans sa configuration —
`"write": { "auth": "none", … }` — et le cœur marque chaque requête de cette écriture : le
connecteur n'y attache alors aucun jeton, n'en résout aucun, et laisse un `401` à l'appelant. La
marque est le membre `geoleafWriteAuth` de l'`init` de la requête ; `fetch` l'ignore et elle
n'atteint aucun serveur. Demande `@geoleaf/core` 3.15.0 : un cœur antérieur ne pose pas la marque,
et le jeton est attaché comme avant.

## Événements DOM

| Événement                                     | Détail                                                                      | Déclenché quand                                                                            |
| --------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `geoleaf:connector:authenticated`             | `{ baseUrl }`                                                               | Connexion réussie, par la fenêtre ou par `signIn()` / `confirmSecondFactor()`              |
| `geoleaf:connector:token-refreshed`           | `{ baseUrl }`                                                               | Renouvellement réussi, dans un autre onglet aussi sous `"pair"`                            |
| `geoleaf:connector:auth-error`                | `{ baseUrl, error, cause, status?, code? }`                                 | Session terminée (voir « Pourquoi une session finit »)                                     |
| `geoleaf:connector:login-failed`              | `{ baseUrl, error, status?, problem?, code?, serverMessage?, retryAfter? }` | Une connexion depuis la fenêtre a été refusée, ou n'a pas pu aboutir                       |
| `geoleaf:connector:signed-out`                | `{ baseUrl }`                                                               | `logout()` a terminé la session, dans cet onglet ou dans un autre                          |
| `geoleaf:connector:session-available`         | `{ baseUrl }`                                                               | Un autre onglet a ouvert une session que celui-ci ne prend pas (`sharedSession: "notify"`) |
| `geoleaf:connector:credential-button-clicked` | `{ baseUrl, authenticated }`                                                | Appui sur « Connexion » dans les réglages                                                  |
| `geoleaf:connector:signup-requested`          | `{ url }`                                                                   | Clic sur « Créer un compte » — annulable                                                   |
| `geoleaf:connector:forgot-password-requested` | `{ url }`                                                                   | Clic sur « Mot de passe oublié » — annulable                                               |

```js
document.addEventListener("geoleaf:connector:authenticated", (e) => {
    console.log("Authentifié sur", e.detail.baseUrl);
});

document.addEventListener("geoleaf:connector:auth-error", (e) => {
    console.error("Échec auth", e.detail.error);
    // Rediriger vers la page de connexion
});
```

### Pourquoi une session finit

`auth-error` porte une `cause`, pour un hôte qui écrit son propre texte (`error` est en anglais, pour
les journaux) :

| `cause`        | Ce qui s'est passé                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| `refused`      | Le serveur a refusé le renouvellement, ou y a répondu sans pouvoir renouveler. `status` et `code` s'il les a donnés |
| `responseLost` | Contrat `"pair"` : le jeton de renouvellement est parti et la réponse n'est jamais venue                            |
| `hostToken`    | Mode `getToken` : l'hôte n'avait pas de jeton à donner après un `401`                                               |

Une session refusée **au démarrage** est effacée et annoncée de la même façon.

---

## Sécurité

- Le token n'est **jamais** transmis en query string — uniquement via header `Authorization`
- Le champ du mot de passe est vidé dès le départ de la requête, et le plugin abandonne sa propre référence au mot de passe en fin d'échange (OWASP A02) : une chaîne JavaScript ne s'efface pas de la mémoire, ce geste en borne seulement la détention
- `baseUrl` et `auth.endpoint` doivent utiliser HTTPS (erreur levée sinon) : le premier reçoit le jeton, le second le mot de passe. `http://` n'est toléré, avec un avertissement, que si l'URL elle-même VISE un hôte de développement — `localhost`, `*.localhost`, boucle locale, ou un nom en `.test`, réservé aux tests (RFC 6761). La page ne compte pas : une page servie sur `localhost` ne peut pas envoyer un secret en `http://` vers un hôte distant ni vers une adresse de réseau local (une URL relative, elle, vise l'hôte de la page). `auth.signupUrl` et `auth.forgotPasswordUrl` suivent la même règle, comme `auth.refreshEndpoint`, `auth.revokeEndpoint` et `auth.probeEndpoint` sous `"pair"`
- Sanitisation XSS de la modal : `textContent` uniquement — aucun `innerHTML` avec données utilisateur
- Tuiles vectorielles (MVT) : jeton via `map.setTransformRequest()` (MapLibre bridge) à l'affichage, via `window.fetch` quand la préparation hors ligne les télécharge — la même identité dans les deux cas ; archives PMTiles : via `window.fetch`, que la bibliothèque `pmtiles` emploie

---

## Vérification du chargement

```js
GeoLeaf.plugins.isLoaded("connector"); // → true / false
GeoLeaf.plugins.getInfo("connector");
// → { name: "connector", version: "<version du paquet>", loaded: true, label: "Connector (Auth + Fetch intercept)",
//     requires: [], optional: ["offline-ui", "editor"], loadedAt, healthCheck }
```

---

## Documentation complète

Pour les options avancées, le contrat serveur, les événements et la sécurité :

→ `packages/plugins/connector/README.md`

---

## Voir aussi

- [`README.md`](../README.md) du plugin — options avancées, contrat serveur, événements et sécurité
- [`src/README.md`](../src/README.md) — interactions entre les modules du plugin

Les trois guides ci-dessous sont livrés par **`@geoleaf/core`**, dans son répertoire `docs/`. Ils
ne sont pas atteignables en relatif depuis ce paquet-ci : chaque tarball npm est une racine à lui
seul, et un lien qui traverserait les deux serait mort chez les deux lecteurs.

- `PLUGIN_DEVELOPMENT_GUIDE.md` — développer un plugin custom
- `PLUGIN_CONFIGURATION_GUIDE.md` — configuration des plugins dans un profil
- `GETTING_STARTED.md` — démarrage rapide
