---
type: spec-plugin
title: connector — l'authentification et l'injection de jeton
plugin_id: connector
package: "@geoleaf-plugins/connector"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: cff12675d
date: 25 décembre 2026
---

# connector — l'authentification et l'injection de jeton

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/connector` ·
**Code :** `packages/plugins/connector/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (commentaires du mot de passe).** `a56f65e00` : aucun comportement ne change ; les commentaires et le TSDoc de `auth-client.ts` et `auth-pair-client.ts` disent que la référence au mot de passe est abandonnée, non que la chaîne est écrasée. La phrase « effacé de la mémoire » de §Ce que le plugin ne fait pas est réécrite dans le même sens, CN-17 le disait déjà. Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (clôture du couloir core).** `configure()` est découpée en étapes nommées (session résolue, réarmement avant la lecture de session, pose des transports, refus déclarés au démarrage) ; aucun changement de comportement. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (09bdee2a5).** Imports regroupés par module et remontés en tête de fichier (règles `import-x`), sans changement de comportement. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lecteurs qui vérifient).** connector 1.8.1. `169b4d0de` : une paire reçue d'un autre onglet n'est tenue que si son jeton est un texte non vide et ses deux instants des nombres finis, sinon l'onglet renouvelle de son côté ; une fin de session reçue est annoncée avec les seuls membres de leur type, une cause inconnue étant lue comme `refused` (`readSessionEnd`). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre** — connector 1.7.3. `5d41a770c` ne touche aucun code : la suite qui garde la présentation unique du jeton de rafraîchissement (`src/__tests__/pair-presented-once.test.ts`) fige l'horloge qu'elle lit — un recul de l'horloge de l'hôte pendant un échange rendait négatif l'âge d'une trace, et un cas dans la tolérance de rejeu voyait sa session finir. La version monte parce que le tarball publie `src/`, tests compris. Le reste n'a pas été re-mesuré.

> ⚠️ **Avant, l'estampille du 12/12/2026** — connector 1.7.2 inchangé. `e42d3a6ef` : seul le guide, hors du tarball, change, sa recette CDN chargeant `maplibre-gl@6.22` ; aucun code. Avant elle, l'estampille du 10/12/2026 — connector 1.7.2. `918bb4e88` borne toutes les règles `:hover` de la fenêtre de connexion et du bouton d'identifiant à `@media (hover: hover)` : sur un écran tactile, le survol restait sur le bouton touché, et « Valider » gardait sa teinte après un code faux. Les anneaux `:focus-visible` restent hors du bloc ; garde `src/__tests__/hover-media.test.ts`. Le reste n'a pas été re-mesuré.

> ⚠️ **Avant, connector 1.7.1.** `f59ffa03d` ne touche du paquet que sa version : il embarque `@geoleaf/host-runtime`, dont le piège de focus ne répond plus que pour la fenêtre du dessus — Échap, sur une fenêtre ouverte au-dessus d'une autre, ne ferme qu'elle. Le reste n'a pas été re-mesuré.

> ⚠️ **Puis, le même jour** — sept correctifs de la recette finale, chacun vu rouge avant, puis
> rejoués au geste sur `finale-full` (`p6-paire` 38/38, `p6-jeton` 37/37). `a81ed27d7` : un refus
> n'efface plus le jeton neuf d'un autre onglet (CN-33). `0e8dbbe49` : une base illisible ne ferme
> plus une session « paire » (CN-50). `833f1602a` : sans verrou, une trace en vol n'est pas
> représentée (CN-49). `ad0b84168` : `login-failed` porte `retryAfter` (CN-54, CN-59).
> `ebbb4f55d` : un refus connu garde statut et code (CN-44). `229d3e1f1` : un second `configure()`
> ouvre sa fenêtre (CN-62). `2b5002d54` : sous WebKit, la page neuve dit la fin après un
> rechargement (§troisième règle). Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 06/12/2026 couvre.** `ed1ea0100` : les liens d'inscription et de mot de passe oublié reçoivent `target` et `rel` avec leur `href` (`_wireLink`) : un `<a target>` sans `href`, même masqué, est invalide (validateur Nu, RGAA 8.2).

> ⚠️ **Ce que l'estampille du 02/12/2026 couvre** — connector 1.6.2, un commentaire : `eac45ff3d`
> cite le module du core où la marque `geoleafWriteAuth` est désormais posée (`write-auth-mark.ts`).
> Aucun comportement ne change. Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 01/12/2026 couvre** — connector 1.6.1, deux défauts vus en corrigeant
> la 1.6.0, chacun vu rouge sur le bundle avant son correctif et regardé par mutation ensuite.
> `64249b427` : une paire reçue ne lève plus la suspension d'un serveur qui renouvelle puis refuse
> (CN-40) — `e2e/107`. `d60bfe474` : sur l'API de la page, une instance de `createConnector()`
> renouvelle par la page (CN-26, §Export ESM nommé) — `e2e/51`. Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 30/11/2026 couvre** — connector 1.6.0, sur huit défauts relevés par un
> hôte aval contre la 1.5.1, chacun vu rouge avant son correctif et regardé par mutation ensuite.
> `1798b04d5` : les routes d'authentification hors de l'intercepteur, et chaque échange marqué (CN-29).
> `ed0bde36e` : un second `configure()` part d'une page propre (CN-62). `20a23a7da` : un jeton de
> renouvellement est présenté une fois (CN-55, CN-56), la fin d'une session se dit (CN-57, CN-50).
> `1584c6641` : le pré-vol apprend l'échéance de la session (CN-41, CN-51). `a95e09c87` : le motif,
> le refus au démarrage, `getSession()`, le démarrage public (CN-57, CN-58, CN-61). `96056725c` : la
> lecture d'un refus (CN-59, CN-46). `d3beec200` : la mise à l'écart d'un onglet (CN-60).
> `c1b68413a` : une suite qui ne se chargeait plus depuis `20a23a7da`, et que le compte de tests ne
> montrait pas. `8817467f2` : README et guide. `3e1343c8b` : un membre inconnu est absent, jamais `undefined`. Assertion commune à toutes les suites du contrat
> `"pair"` : **aucun rejeu compté par le faux serveur**. Prouvé sur le bundle livré par
> `e2e/107-connector-pair-session.spec.ts`, rouge avant le lot, témoin vert. Les messages de
> `13bfe26b1` sont en anglais. Tables de configuration, d'événements et de stockage reprises ; relu
> et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 24/11/2026 couvre** — connector 1.5.0, deux commits. `6b3140d28` :
> le contrat de jetons `"pair"` (CN-48) — un renouvellement à la fois par appareil (CN-49), la
> paire diffusée aux onglets (CN-50), le renouvellement proactif à 80 % (CN-51), la déconnexion
> qui efface puis révoque (CN-52) — et le formulaire monté chez l'hôte (CN-53), le mot de passe
> vidé à l'envoi et l'attente d'un `429` (CN-54). Gardes vues rouges par mutation : verrou retiré
> (un rejeu compté), jeton d'accès écrit en base, modale forcée en mode monté, jeton glissé dans
> la raison d'un refus. Tables de configuration et de stockage reprises, `login-ui.ts` découpé. `19c16f2b2` : le bloc de liens vide n'est plus dessiné sous le bouton —
> `display: flex` l'emportait sur `hidden` ; aucun comportement décrit ici ne change.
>
> ⚠️ **Ce que l'estampille du 04/10/2026 couvre** — connector 1.4.0, quatre commits.
> `eb6b3466a` : la règle HTTPS juge la DESTINATION du secret et couvre `auth.endpoint` — CN-03
> réécrite, la table de configuration et la décision « HTTPS toléré » avec elle. `eff03fb8c` : un
> refus de connexion déclaré `application/problem+json` s'affiche, et toute connexion qui échoue
> émet `geoleaf:connector:login-failed` — CN-45 et CN-46, l'événement à la table. `8ae0eccf6` :
> une requête marquée `geoleafWriteAuth: "none"` par le drain du core ne reçoit pas de jeton —
> CN-47. `a8a9df239` : aucun source — deux paramètres de test reçoivent leur type.
>
> ⚠️ **Ce que l'estampille du 01/10/2026 couvre** — connector 1.3.4, sept commits.
> `518eac911` : les trois accès à la base du magasin de jetons passent par une fonction qui
> ATTEND la requête et ferme la base en `finally` ; une lecture en échec rend « rien de stocké »
> au lieu de faire rejeter `configure()` — CN-12 inchangée, la persistance est la même.
> `ce1f3a402` : le README et le guide documentent `logout()` et `geoleaf:connector:signed-out`
> (CN-30, déjà écrite ici). `147a4ee93` : toute branche qui ne rejoue pas la requête rend le 401
> DU SERVEUR, en-têtes compris — CN-33 et CN-40 le disent. `cf4542b5c` : aucun source — les deux
> blocs de démarrage de `docs/CONNECTOR_GUIDE.md` passent par `GeoLeaf.boot({ config })`, la
> forme `GeoLeaf.init({ data })` étant ignorée par le cœur. `acf391c84` : une seule fenêtre de
> connexion, que les appels suivants rejoignent (CN-42). `8fd53ac38` : la connexion est bornée
> corps compris et validée comme un renouvellement (CN-43). `90b8cd24c` : un renouvellement
> refusé n'est demandé qu'une fois (CN-44). Les trois lignes sont écrites avec leur commit.
> Relu et inchangé : le reste.

> ⚠️ **L'estampille du 16/10/2026 est collatérale elle aussi.** `fd04286cf` épingle MapLibre sur la
> mineure testée (`maplibre-gl@6.22`) dans les blocs de démarrage de `docs/CONNECTOR_GUIDE.md`,
> comme dans toutes les recettes ; aucune ligne de `src/` ne bouge, et rien de ce que la fiche
> décrit n'en dépend. Relu : inchangé.

> ⚠️ **L'estampille du 19/09/2026 est COLLATÉRALE, et ne couvre rien de neuf.** Elle a été
> reportée deux fois sans qu'une ligne de `src/` bouge : l'épingle CDN de
> `docs/CONNECTOR_GUIDE.md` est passée de `3.0.0` à la version publiée, puis à la majeure `@3`
> avec tous les tutoriels — un extrait en `3.0.0` privait de jeton une couche GeoJSON chargée
> par URL, le cœur n'annonçant `acceptsPromise` que depuis la 3.1. Auparavant, le commit
> estampillé n'ajoutait qu'un renvoi dans `docs/CONNECTOR_GUIDE.md` vers la page du contrat
> serveur, qui décrit désormais une fois le protocole que ce plugin attend d'un serveur (connexion,
> `POST {endpoint}/refresh`, verdicts) — aucune ligne de `src/` ne bouge. La page a été écrite
> contre `auth-client.ts`, `token-store.ts` et `fetch-interceptor.ts`, et ce qu'elle dit est ce que
> cette fiche dit déjà.

> ⚠️ **Ce que l'estampille du 26/09/2026 ajoute.** Le **pré-vol qui apprend la session** (CN-41) :
> le lecteur inscrit dans la couture du core, qui lit le magasin sans renouveler — vu rouge par
> mutation (`resolveSession` à la place de `load`) —, et le lien entre les deux bundles prouvé sur
> le bundle livré (`e2e/66`), vu rouge sans l'inscription. §Frontières reprise : elle comptait
> « trois mécanismes » vers le core, et en omettait déjà un.

> ⚠️ **Ce que cette estampille couvre.** La **session en panne**, vérifiée le 18/09/2026 : les
> verdicts du renouvellement et l'effacement sur refus seul (CN-28, CN-33), le démarrage à
> renouvellement injoignable (CN-15, CN-16, CN-34), la relance (CN-35), le 401 sans session
> (CN-36), les en-têtes conservés et les archives PMTiles (CN-11, CN-37), le jeton de l'hôte sur
> l'ouvrier et les tuiles (CN-08, CN-09) — chacun adossé à un test vu rouge avant le correctif,
> les gardes neuves re-vues rouges par mutation, et prouvé sur le bundle livré ; l'instance de
> `createConnector` (CN-26), qui ne touche plus au renouvellement de la page, vue rouge sur le bundle avant son correctif ; et la reprise
> demandée avant le câblage du moteur (CN-38), vue rouge sur le bundle avant son correctif ; et les
> événements de session bornés à leur session (CN-39), vus rouges sur le bundle de même ; et la
> pause après un jeton renouvelé refusé aussitôt (CN-40), la boucle de reprise vue rouge sur le bundle
> avant son correctif. Le **cycle de
> session** du 02/09/2026 (CN-28 à CN-31) et la reprise de la file (CN-32, 17/09/2026) avaient été
> vérifiés de même. Le reste de la fiche est repris de la vérification du **01/09/2026**
> (`1d0f5312`) et n'a **pas** été re-mesuré.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **C'est le seul plugin du dépôt qui REMPLACE une fonction globale du navigateur.** Il
> substitue `window.fetch` pour injecter un en-tête d'autorisation sur les URL qui l'intéressent.
> Ce n'est pas un détail d'implémentation : c'est ce qui lui permet de couvrir **tout** ce que
> l'application demande, y compris ce que le core charge sans le savoir. Et c'est pour la même
> raison qu'il capture le `fetch` d'origine **à l'import**, avant que quiconque d'autre ne puisse
> l'avoir remplacé.

> ⚠️ **Il a TROIS chemins d'injection, parce qu'un seul ne suffit pas.** Une carte moderne charge
> par `fetch` (données, et archives PMTiles que la bibliothèque `pmtiles` lit par lui), par
> **ouvrier web** (analyse GeoJSON hors du fil principal) et par le moteur de tuiles
> (`setTransformRequest`). Le remplacement de `fetch` ne voit ni le deuxième ni le troisième. Les
> trois sont posés par le même appel de configuration — voir §Les trois chemins.

---

## Périmètre

### Ce que le plugin fait

Il **authentifie** l'utilisateur contre un point d'accès HTTP, **conserve** le jeton (en mémoire et
en base indexée du navigateur), le **renouvelle** silencieusement, et l'**injecte** sur les requêtes
qui visent l'URL de base configurée — par les trois chemins ci-dessus. Il offre en plus une fenêtre
de connexion et un bouton d'accès dans l'interface.

### Ce qu'il ne fait pas

- **Il ne charge aucune donnée.** Il ne fait qu'ajouter un en-tête à ce que d'autres demandent.
- **Il ne stocke jamais d'identifiants.** Seul le jeton est conservé ; le champ du mot de passe
  est vidé au départ de la requête et le plugin cesse de tenir la valeur en fin d'échange (CN-17) —
  une chaîne JavaScript ne s'efface pas de la mémoire.
- **Il n'implémente aucun protocole d'autorisation normalisé** — ni OAuth, ni OIDC, ni
  redirection, ni PKCE. Il parle deux contrats de jetons, tous deux par identifiant et mot de
  passe : le contrat par défaut, minimal — `POST { login, password }` → `{ token, expiresIn }` — et
  le contrat `"pair"` (1.5.0), qui emprunte à OAuth 2 la **forme** de la réponse (RFC 6749 §5.1)
  et l'esprit de la révocation (RFC 7009), sans le reste du protocole (§Le contrat « pair »).
- **Il n'importe jamais `@geoleaf/core`.** Toutes ses interactions passent par le namespace global
  et par des événements — voir §Frontières.
- **Il ne se configure pas par un profil**, à une exception près : un **drapeau d'interface**
  suffit à faire apparaître le bouton, sans aucune authentification derrière.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                               |
| ------------ | ------------------------------------ |
| `name`       | `connector`                          |
| `label`      | `Connector (Auth + Fetch intercept)` |
| `requires`   | `[]`                                 |
| `optional`   | `["offline-ui", "editor"]`           |
| `namespace`  | `GeoLeaf.Connector`                  |
| `paquet npm` | `@geoleaf-plugins/connector`         |

✅ **`"storage"` ne désignait plus aucun plugin** — renommé `offline-ui`. Corrigé le 29/07/2026
ici et sur les quatre autres manifestes fautifs. Le champ `optional` reste **stocké et
jamais lu** par le registre (seul `requires` gouverne l'activation) : documenter est sa seule
fonction, ce qui est exactement pourquoi rien ne rougissait. **Une gate le lit désormais** — tout
identifiant cité doit correspondre à un plugin réellement enregistré.

⚠️ **Son `healthCheck` est un accesseur, pas un booléen capturé** : il interroge l'état de
configuration au moment de l'appel. Un connecteur monté mais non configuré se déclare donc en
mauvaise santé — même posture que [`websocket`](CDC_websocket.md), et pour la même raison : ces deux
plugins ont un **état**.

### Les étapes d'`entry.ts`

Six gestes — plus qu'un plugin de transport, moins qu'un plugin d'interface complet :

| Étape                                | Ce qu'elle fait ici                                                                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 — dictionnaires i18n **d'abord**   | Six langues, enregistrées **avant** tout rendu, sans quoi les libellés de la fenêtre de connexion ne résoudraient pas                          |
| 2 — ré-exports de valeur             | `createConnector` et son type — l'API de l'intégrateur avancé, publiée et **délibérément conservée**                                           |
| 3 — montage du namespace             | `GeoLeaf.Connector = buildPublicApi()`                                                                                                         |
| 4 — amorçage automatique d'interface | Sur `geoleaf:profile:loaded` **et** `geoleaf:map:ready`, plus un repli immédiat — écouteurs **permanents** : le bouton est remis à chaque boot |
| 5 — module au registre du core       | Le **démontage** du bouton, sur les deux chemins de chargement ; aucun créneau de barre                                                        |
| 6 — auto-enregistrement              | Le manifeste ci-dessus                                                                                                                         |

### Le démontage — le bouton part, la session reste (1.3.5)

`GeoLeaf.mount()` démonte l'application en détruisant le registre de modules du core, puis la
reboote. Jusqu'à 1.3.4 ce plugin n'y inscrivait rien, et trois choses en découlaient, mesurées
dans un navigateur :

- **le bouton d'identification ne revenait pas.** Il vit dans les barres du core, retirées avec
  l'application et rebâties au boot suivant ; les deux écouteurs d'amorçage étaient
  `{ once: true }` derrière un verrou à sens unique, et les références gardées par le module
  pointaient des nœuds détachés. Deux boutons après le premier boot, aucun après le montage
  suivant — configuré ou non ;
- **le séparateur n'était jamais retiré**, faute de référence gardée ;
- **la carte suivante n'avait pas le crochet de requête** d'un connecteur configuré : l'écouteur
  de `geoleaf:map:ready` était à usage unique, et n'était pas même posé quand `configure()`
  trouvait une carte. `window.fetch` gardait son jeton, les tuiles de la seconde carte partaient
  sans, jusqu'à ce qu'un changement de fond remette le crochet.

Le module inscrit à l'étape 5 retire le bouton **et** son séparateur et relâche le verrou ; les
écouteurs restent pour la vie de la page et réinstallent le bouton au boot suivant — celui d'un
connecteur configuré par `reinstallCredentialButton()`, qui lit la configuration là où elle
s'écrit. Le pont cartographique pose le crochet sur **toute** carte qui devient prête, avec la
configuration du dernier `configure()` : ses deux écouteurs sont deux fonctions nommées, que le
document ne tient donc qu'une fois, quel que soit le nombre de `configure()`.

🛑 **Ce que le démontage ne touche PAS, et c'est une décision** (arbitrée le 04/10/2026) :
`window.fetch`, le crochet d'ouvrier, la session stockée. `configure()` est l'appel de l'HÔTE,
fait une fois pour la page — il n'appartient pas à l'application que le boot démarre. Rendre
`fetch` à `unmount()` laisserait l'application suivante sans jeton tant que l'hôte n'aurait pas
reconfiguré. Cohérent avec `logout()`, qui ne le restaure pas davantage. Asserté par
`e2e/75-remount-plugins.spec.ts`.

⚠️ **L'attente des barres est UN observateur, borné, et son délai lui appartient.** Le délai de dix
secondes relisait l'observateur dans la variable du module : il coupait celui d'une installation
ULTÉRIEURE — une application remontée dans ces dix secondes perdait celui qui attendait ses
barres. Il est annulé à la désinstallation, et une attente déjà en cours n'en crée pas une seconde.

⚠️ **Les clés i18n sont PLATES et pointées** (`"connector.modal.title"`). Le résolveur de libellés
indexe la table fusionnée directement et **ne découpe jamais sur le point** : un dictionnaire
imbriqué ne résoudrait rien. Les entrées françaises reproduisent exactement les chaînes autrefois
écrites en dur, de sorte qu'un hôte qui ne fusionne pas ces dictionnaires rend à l'identique.

---

## Fonctionnalités

| ID    | Fonctionnalité                                                              | Entrée                                                                                                                                                                           | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Code                                                                                                  |
| ----- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| CN-01 | Configuration explicite                                                     | `GeoLeaf.Connector.configure(config)`                                                                                                                                            | Valide, désinstalle l'instance précédente, pose les trois chemins d'injection, résout un jeton                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `connector-api.ts` → `configure`                                                                      |
| CN-02 | Deux modes d'obtention du jeton, **exclusifs**                              | `getToken` **ou** `auth`                                                                                                                                                         | Rappel fourni par l'intégrateur, ou gestion autonome par le plugin. Déclarer les deux fait échouer la validation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `config.ts` → `validateConfig`                                                                        |
| CN-03 | HTTPS imposé, jugé sur la DESTINATION                                       | `baseUrl`, `auth.endpoint`, `auth.signupUrl` ou `auth.forgotPasswordUrl` en `http://`                                                                                            | Refusé (`ConfigError`), sauf quand l'URL elle-même VISE un hôte de développement — `localhost`, `*.localhost`, boucle locale (`127.0.0.0/8`, `::1`), `*.test` (RFC 6761) — où un avertissement console suffit ; `.local` exclu, il nomme de vrais intranets. La page ne compte pas : depuis `localhost`, un `http://` vers un hôte distant ou une adresse de réseau local est refusé. Une URL relative vise l'hôte de la page. 🛑 **Jusqu'à la 1.4.0 c'était la page qui était jugée**, et `auth.endpoint`, qui reçoit le mot de passe, n'était vérifié que non vide                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `config.ts`                                                                                           |
| CN-04 | Les URL externes sont validées aussi                                        | `signupUrl`, `forgotPasswordUrl`                                                                                                                                                 | Mêmes règles que `baseUrl` — un lien de la fenêtre de connexion est une sortie vers un tiers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `config.ts` → `_validateExternalUrl`                                                                  |
| CN-05 | Variante d'icône corrigée en silence                                        | `iconVariant` inconnue                                                                                                                                                           | Ramenée à la valeur par défaut — **sans erreur ni avertissement** : une icône n'est pas une question de sécurité                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `config.ts` → `_normalizeIconVariant`                                                                 |
| CN-06 | Injection sur `window.fetch`                                                | Requête de même origine et sous le chemin `baseUrl`                                                                                                                              | En-tête d'autorisation ajouté ; **tout le reste passe directement** au `fetch` d'origine                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `fetch-interceptor.ts`                                                                                |
| CN-07 | `fetch` d'origine capturé **à l'import**                                    | Chargement du script                                                                                                                                                             | La référence est prise avant tout autre remplacement — un second intercepteur ne peut pas s'insérer entre les deux                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `fetch-interceptor.ts`                                                                                |
| CN-08 | Injection dans l'ouvrier web                                                | Chargement GeoJSON par ouvrier                                                                                                                                                   | Un crochet global est posé ; le gestionnaire d'ouvriers du core le lit **sans jamais importer ce plugin**. Jeton du magasin (`auth`) ou de l'hôte (`getToken`) ; une promesse seulement à un core qui l'annonce (`acceptsPromise`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `fetch-interceptor.ts`, `host-token.ts`, `packages/core/src/kernel/geojson/worker-manager.ts` du core |
| CN-09 | Injection sur les tuiles                                                    | Tuiles vectorielles (MVT)                                                                                                                                                        | `setTransformRequest` posé sur la carte native : cache mémoire en `auth`, jeton de l'hôte tiré à chaque tuile en `getToken` — une promesse de la requête seulement si MapLibre ≥ 5.21                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `maplibre-bridge.ts`, `host-token.ts`                                                                 |
| CN-10 | Trois moments d'installation du pont cartographique                         | Carte prête ou non au moment de la configuration                                                                                                                                 | Immédiat, ou différé sur `geoleaf:map:ready`, **plus** une réinstallation sur changement de fond de carte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `maplibre-bridge.ts`                                                                                  |
| CN-11 | Aucun format n'est écarté du remplacement de `fetch`                        | Toute requête sous `baseUrl` passant par le `fetch` de la page — données, archives PMTiles, tuiles `.mvt` / `.pbf` et glyphes que la préparation hors ligne télécharge           | Jeton attaché. Les tuiles de la CARTE n'y passent pas : MapLibre les charge dans son ouvrier, et c'est le pont cartographique qui les sert (CN-09). Jusqu'au 06/10/2026 les `.mvt` / `.pbf` étaient écartés « parce que le pont s'en charge » — sans effet pour la carte, et la préparation les rapatriait sans jeton. La préparation présente ce que l'affichage présente                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `fetch-interceptor.ts`                                                                                |
| CN-12 | Persistance du jeton                                                        | Authentification réussie                                                                                                                                                         | Base indexée du navigateur, plus un cache mémoire pour la lecture synchrone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `token-store.ts`                                                                                      |
| CN-13 | Renouvellement **proactif**                                                 | Jeton à moins de cinq minutes de son expiration                                                                                                                                  | Renouvellement lancé sans bloquer la requête en cours                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `token-store.ts`                                                                                      |
| CN-14 | Une seule promesse de renouvellement en vol                                 | Requêtes concurrentes sur une expiration                                                                                                                                         | Les appels rejoignent la **même** promesse — un seul aller-retour réseau                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `token-store.ts`                                                                                      |
| CN-15 | Fenêtre de connexion                                                        | Aucune session stockée, ou un refus, et `auth.ui: true`                                                                                                                          | Fenêtre modale — `role="dialog"`, `aria-modal` et le nom sur la carte (pas sur le fond grisé), le piège de focus partagé de `@geoleaf/host-runtime`, qui tient quand le bouton d'envoi se désactive et rend le focus à l'ouvreur à la fermeture (03/12/2026) ; pendant l'envoi, le bouton est occupé (`aria-busy`, `aria-disabled`) et les champs en lecture seule, jamais `disabled`, pour que le focus reste où l'utilisateur l'a laissé ; la promesse de configuration se résout à l'authentification                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `login-ui.ts`                                                                                         |
| CN-16 | Absence de session sans interface : échec franc                             | Aucune session stockée, ou un refus, `auth.ui` absent ou faux                                                                                                                    | La configuration **jette** — pas de chemin silencieux vers une application non authentifiée. ⚠️ Une session stockée dont le renouvellement est injoignable n'est PAS une absence (CN-34)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `connector-api.ts`                                                                                    |
| CN-17 | Mot de passe effacé immédiatement                                           | Envoi du formulaire                                                                                                                                                              | Le champ de saisie est vidé dès le départ de la requête, sans attendre la réponse (CN-54). La référence au mot de passe est abandonnée en fin d'échange (`pwd = ""`, contrats `"token"` et `"pair"`) : une chaîne JavaScript ne s'efface pas de la mémoire, ce geste borne seulement le temps où le plugin la tient                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `auth-client.ts` (`login`), `auth-pair-client.ts` (`loginPair`), `login-form.ts` (`wireSubmit`)       |
| CN-18 | Aucun `innerHTML` dans les surfaces de saisie                               | Construction de la fenêtre et du bouton                                                                                                                                          | Uniquement `createElement` / `createElementNS` / `textContent`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `login-ui.ts`, `credential-button.ts`                                                                 |
| CN-19 | Feuille de style ADOPTÉE, jamais un `<style>`                               | Première ouverture                                                                                                                                                               | `new CSSStyleSheet().replaceSync()` + `adoptedStyleSheets` — sûre sous CSP stricte ; aucune donnée utilisateur interpolée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `login-ui.ts`, `credential-button.ts`                                                                 |
| CN-20 | Bouton d'accès injecté aux deux endroits                                    | Bandeau d'onglets de bureau, barre d'outils mobile                                                                                                                               | Un observateur de mutations attend que le core ait construit ces conteneurs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `credential-button.ts`                                                                                |
| CN-21 | L'observateur se déconnecte tout seul                                       | Cibles jamais construites                                                                                                                                                        | Abandon après un délai — pas d'observateur qui vit jusqu'à la fin de la session                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `credential-button.ts`                                                                                |
| CN-22 | Amorçage **interface seule**                                                | `ui.showCredentialButton: true` dans le profil                                                                                                                                   | Le bouton apparaît **sans aucune authentification** ; le clic **ne fait qu'émettre** `geoleaf:connector:credential-button-clicked` : sans endpoint, aucune fenêtre ne s'ouvre (elle ne pouvait que dire « endpoint manquant »). En mode `getToken`, `authenticated` lit le jeton de l'hôte et une notification dit que la session est gérée par l'application (1.5.1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `entry.ts` → `_autoBootstrapUiOnly`                                                                   |
| CN-23 | La configuration explicite reprend la main                                  | `configure()` après un amorçage interface seule                                                                                                                                  | Le bouton autonome est retiré, puis réinstallé avec la vraie authentification derrière                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `connector-api.ts`, `credential-button.ts`                                                            |
| CN-24 | Trois déclencheurs pour l'amorçage, un seul effet                           | Deux événements + un repli immédiat                                                                                                                                              | Idempotent : un verrou garantit un seul amorçage **par application**, quel que soit l'ordre de chargement du script — le démontage le relâche                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `entry.ts`                                                                                            |
| CN-25 | Jeton non conforme signalé                                                  | Jeton sans point (donc non JWT)                                                                                                                                                  | Avertissement console **non bloquant** — utile en démonstration, visible en production                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `fetch-interceptor.ts`                                                                                |
| CN-26 | Instance isolée pour intégrateur avancé                                     | `createConnector(config)`                                                                                                                                                        | Une instance **hors du singleton**, qui renouvelle ses lectures auprès de SON `auth.endpoint` — sauf sur l'API dont `configure()` tient la session : la page renouvelle, et un avertissement le dit une fois si les routes diffèrent ; son `destroy()` neutralise ses lectures de jeton et ne touche à rien d'autre — pas même au renouvellement de la page (§Export ESM nommé)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `connector-api.ts`                                                                                    |
| CN-27 | Événements de cycle de vie                                                  | Authentification, renouvellement, fin de session, clic, erreur, liens                                                                                                            | Émis sur le document ; **deux sont annulables** — les demandes d'inscription et de mot de passe oublié                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `login-ui.ts`, `credential-button.ts`, `fetch-interceptor.ts`, `token-store.ts`, `connector-api.ts`   |
| CN-28 | Le renouvellement est ATTEIGNABLE après péremption                          | 401 sur une requête interceptée, mode `auth.endpoint`                                                                                                                            | Le renouvellement est tenté **avant** tout effacement, et le jeton n'est effacé que sur un **refus** explicite (CN-33)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `fetch-interceptor.ts`, `token-store.ts`                                                              |
| CN-29 | Les routes d'authentification ne sont pas interceptées                      | Requête vers `auth.endpoint`, son `/refresh`, `auth.refreshEndpoint`, `auth.revokeEndpoint` ou `auth.probeEndpoint` — y compris celles d'une instance que la page ne connaît pas | Hors périmètre : l'intercepter attendrait sa propre promesse et écraserait l'en-tête qu'il porte. Deux mécanismes. La page reconnaît les routes de SA configuration : sous `"token"`, `auth.endpoint` et tout chemin en dessous (son `/refresh`) ; sous `"pair"`, `auth.endpoint`, `auth.refreshEndpoint` et `auth.revokeEndpoint` comparés par l'URL ENTIÈRE, requête comprise — par préfixe, une API servie par un seul script (`/index.php?r=…`) perdait son jeton partout. La sonde n'y est pas : elle part marquée. Et chaque échange du plugin porte la marque `geoleafWriteAuth: "none"` (CN-47), qui couvre ce que la page ne connaît pas. 🛑 **Jusqu'à la 1.5.1, seul `auth.endpoint` était exclu** : sous `"pair"`, jeton d'accès expiré, le renouvellement s'attendait lui-même en tenant le verrou de l'appareil, et TOUS les onglets gelaient, `logout()` compris ; un 401 de la révocation gelait `logout()` de même                                                                                                                                                                                                        | `fetch-interceptor.ts` (`_shouldIntercept`), `request-mark.ts`                                        |
| CN-30 | Fin de session explicite                                                    | `logout()`                                                                                                                                                                       | Relance désarmée, jeton effacé (mémoire et base indexée), `geoleaf:connector:signed-out` émis — et, depuis 1.8.0, diffusé aux autres onglets sous le contrat `"token"`, qui vident leur mémoire et l'émettent à leur tour ; **no-op** en mode `getToken`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `connector-api.ts`                                                                                    |
| CN-31 | Reconnexion guidée, une seule fenêtre                                       | `auth-error` et `auth.ui: true`                                                                                                                                                  | La fenêtre de connexion se rouvre ; un verrou garantit **une** fenêtre même sur une file entière en échec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `connector-api.ts`                                                                                    |
| CN-32 | La file écartée par une session morte repart                                | `authenticated` ou `token-refreshed` de SA session (CN-39)                                                                                                                       | `Storage.requeueAll("authRequired")` puis `Storage.pushOutbox()` — deux gestes PUBLICS, aucun import du cœur ; sans capacité hors ligne, rien ne se passe                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `session-resume.ts`                                                                                   |
| CN-33 | Une panne du renouvellement garde la session                                | 401 en mode `auth.endpoint`, renouvellement sans conclusion (réseau, délai, 408/429/500/502/503/504, corps coupé)                                                                | Jeton gardé, 401 du serveur rendu, ni `auth-error` ni fenêtre. Seul un refus (tout autre non-2xx, 2xx inexploitable) efface — et seulement le jeton refusé, jugé contre la base partagée par les onglets en contrat `"token"` (jusqu'à la 1.6.1, jugé contre la mémoire, le refus d'un jeton périmé ici effaçait le jeton neuf qu'un autre onglet venait de stocker, `_verdictHolder`) ; une tentative par durée d'échange pendant une panne                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `auth-client.ts`, `token-store.ts`, `fetch-interceptor.ts`                                            |
| CN-34 | Un démarrage à renouvellement injoignable n'est pas une absence             | `configure()`, jeton stocké expiré, renouvellement sans conclusion                                                                                                               | `configure()` se résout, avec ou sans `auth.ui` ; la relance est armée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `connector-api.ts`                                                                                    |
| CN-35 | La relance du renouvellement                                                | Un renouvellement « indisponible », puis `online`, retour au premier plan ou `geoleaf:offline:outbox-queued`                                                                     | Nouvelle tentative, après le renouvellement en vol ; succès → `token-refreshed` → CN-32 ; refus → session terminée ; aucun minuteur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `renewal-retry.ts`                                                                                    |
| CN-36 | Aucune session : le 401 du serveur                                          | 401 sans jeton stocké, mode `auth.endpoint`                                                                                                                                      | Réponse rendue telle quelle, sans renouvellement ni `auth-error` — une session qui n'existe pas ne meurt pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `fetch-interceptor.ts`                                                                                |
| CN-37 | Les en-têtes de la requête conservés                                        | Injection du jeton ; rejeu du 401                                                                                                                                                | Sémantique de `fetch` : `init.headers` s'il est donné, sinon ceux de la `Request` ; `Range`, `Content-Type`, `Prefer` survivent ; une `Request` à corps est clonée avant son premier envoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `fetch-interceptor.ts`                                                                                |
| CN-38 | Une reprise demandée avant le câblage du moteur est rejouée                 | `token-refreshed` ou `authenticated` quand `Storage` répond `engineUnavailable` — un `configure()` avant `GeoLeaf.boot()`                                                        | La reprise attend `Storage.whenReady()`, rejoint la passe d'armement du cœur, puis remet la file en route ; une seule attente par page, levée au désarmement ; sans `whenReady`, un seul essai                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `session-resume.ts`                                                                                   |
| CN-39 | Un événement de session ne concerne que sa session                          | `token-refreshed` ou `authenticated` qui nomme une autre `baseUrl` — une instance de `createConnector()`, une autre copie du plugin                                              | Ni reprise de la file (CN-32) ni désarmement de la relance (CN-35). Un événement qui ne nomme aucune session compte encore : seul ce qui est connu pour être à une autre est ignoré                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `session-resume.ts` (`concernsSession`), `renewal-retry.ts`                                           |
| CN-40 | Un jeton renouvelé que le serveur refuse aussitôt suspend le renouvellement | 401 sur le rejeu avec le jeton neuf, mode `auth.endpoint`                                                                                                                        | Session gardée, 401 du serveur rendu, ni `auth-error` ni fenêtre ; aucun renouvellement pendant une durée d'échange, sauf aux déclencheurs de la relance (CN-35). Ce que CET onglet enregistre ou efface lève la suspension, une connexion faite ailleurs aussi ; la paire RENOUVELÉE par un autre onglet (CN-50) ne lève que la pause d'une panne : elle prouve que le serveur émet, pas qu'il accepte. Un renouvellement par onglet et par fenêtre. La reprise de la file (CN-32) ne boucle plus sur un serveur qui renouvelle et refuse                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `fetch-interceptor.ts`, `token-store.ts` (`holdRenewals`, `_heldUntil`), `pair-session.ts` (`_adopt`) |
| CN-41 | Le pré-vol apprend la session                                               | `configure()` en mode `auth.endpoint`, core ≥ 3.11.0                                                                                                                             | Un lecteur est inscrit par `GeoLeaf.Sync.registerSessionReader` : `Storage.preflight()` porte la session — `valid` et son expiration, `expired`, `absent` —, lue telle que stockée, **sans renouvellement**. Sous `"pair"`, l'échéance est celle du jeton de RENOUVELLEMENT, lue en base : jusqu'à la 1.5.1, c'était celle du jeton d'accès, et une page rechargée hors réseau disait `absent` avec une session stockée. Rien en mode `getToken` : la place reste à l'hôte ; rien sur un core antérieur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `session-reader.ts`, `connector-api.ts`                                                               |
| CN-42 | Une seule fenêtre de connexion, quel que soit le chemin qui l'ouvre         | `configure()` sur une session absente ou refusée, `openLoginModal()`, le bouton d'identification, la reconnexion guidée — pendant qu'une fenêtre est à l'écran                   | L'appel REJOINT la fenêtre ouverte et reçoit sa promesse : une connexion, ou une fermeture, règle tous les appelants. Une fenêtre retirée de la page par l'hôte sans être réglée n'est pas rejointe — une neuve s'ouvre. 🛑 **Jusqu'au 01/10/2026, seule la reconnexion guidée (CN-31) vérifiait qu'une fenêtre était ouverte** : deux fenêtres portaient les mêmes `id`, et fermer celle de `configure()` le faisait rejeter sur une session valide                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `login-ui.ts` (`showLoginModal`)                                                                      |
| CN-43 | La connexion est tenue aux règles du renouvellement                         | `POST {auth.endpoint}` depuis la fenêtre de connexion                                                                                                                            | L'échange entier, **corps compris**, est borné par le délai d'un échange (`EXCHANGE_TIMEOUT_MS`) : passé le délai, la fenêtre affiche « serveur inaccessible » au lieu d'attendre. La réponse est lue par la règle du renouvellement : `token` chaîne non vide, `expiresIn` nombre fini strictement positif — sinon la connexion échoue et rien n'est enregistré. 🛑 **Jusqu'au 01/10/2026, le délai s'arrêtait aux en-têtes, et un `expiresIn` nul ou négatif était enregistré déjà expiré**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `auth-client.ts` (`login`, `_sessionFrom`)                                                            |
| CN-44 | Un renouvellement refusé n'est demandé qu'une fois                          | Verdict `refused`, puis toute lecture de la session tant que le jeton refusé est celui qui est stocké                                                                            | Le refus est retenu en mémoire et rendu tel quel, **sans aller-retour**, `bypassPause` compris — motif, statut et code compris (1.6.2 : seul le jeton était retenu, et `auth-error` les perdait au second lecteur) ; la session est déclarée terminée au premier 401 qui suit. Un jeton enregistré ou effacé l'oublie, un rechargement aussi. 🛑 **Jusqu'au 01/10/2026, une session expirée et refusée coûtait trois POST** — `configure()`, la lecture avant la requête, puis le chemin du 401                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `token-store.ts` (`_refusedToken`, `_knownRefusal`)                                                   |
| CN-45 | Un refus de connexion dit son motif                                         | Réponse non-2xx de `POST {auth.endpoint}` déclarée `application/problem+json` (RFC 9457), corps objet d'au plus 16 384 caractères                                                | L'erreur porte `status` et `problem` (`type`, `title`, `detail` s'ils sont des chaînes non vides, et le corps entier). La fenêtre affiche `detail`, à défaut `title`, sous son propre libellé — par `textContent`, borné à 300 caractères, dans la langue du serveur ; un `429` qui dit son délai affiche son compte à rebours à la place (CN-54). Le statut décide toujours du libellé. Sans ce corps, rien ne change ; un corps coupé, illisible ou non déclaré est écarté, le statut gardé. Une réponse 2xx sans jeton se dit dans la langue de la fenêtre (`connector.error.invalidResponse`, 1.5.1), et non plus « Invalid server response… ». Lu dans le budget de temps de l'échange                                                                                                                                                                                                                                                                                                                                                                                                                                               | `auth-client.ts` (`problemOf`), `login-form.ts` (`_onFailure`, `_formState`)                          |
| CN-46 | Une connexion qui échoue s'annonce                                          | Toute connexion depuis la fenêtre qui est refusée ou n'aboutit pas                                                                                                               | `geoleaf:connector:login-failed` : `{ baseUrl, error }`, plus `status` quand un serveur a répondu, `problem` quand il en a déclaré un, `code` et `serverMessage` quand le refus en donne (CN-59), `retryAfter` quand un `429` dit son délai (CN-54). Une erreur qui n'est pas un refus d'authentification — l'enregistrement de la session qui échoue — n'est dite que dans la fenêtre, sans événement. Distinct de `auth-error`, qui dit qu'une session ÉTABLIE est morte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `login-form.ts` (`_announceFailure`)                                                                  |
| CN-48 | Un second contrat de jetons : la paire accès / renouvellement               | `auth.contract: "pair"`, `auth.refreshEndpoint`, `auth.revokeEndpoint` facultatif                                                                                                | Connexion `POST endpoint` `{ login, password }` → `{ access_token, refresh_token, expires_in, refresh_expires_in? }` ; renouvellement `POST refreshEndpoint` `{ refresh_token }` sans `Bearer`, chaque réponse portant un jeton de renouvellement NEUF. Jeton d'accès en mémoire seulement, jeton de renouvellement en base. Les membres propres à ce contrat sont refusés sous le contrat par défaut, et ses routes tenues à la règle HTTPS (CN-03)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `auth-pair-client.ts`, `config.ts` (`_validateContract`, `PAIR_ONLY`)                                 |
| CN-49 | Un seul renouvellement à la fois par appareil                               | Deux onglets — ou deux appels — qui renouvellent la même session au même instant                                                                                                 | Un verrou `navigator.locks` nommé d'après la session ; sous le verrou, le jeton de renouvellement est RELU dans la base, et le neuf y est écrit avant toute autre chose. Un onglet qui trouve la paire tournée par un autre attend son message (au plus une seconde) plutôt que de renouveler. 🛑 **Un jeton de renouvellement présenté deux fois peut révoquer toute sa famille côté serveur** — l'utilisateur déconnecté partout. Sans `navigator.locks`, un avertissement unique, et la sérialisation se réduit à l'onglet : la marque de CN-55 exclut alors seule la double présentation — y compris dans la tolérance de rejeu (`auth.reuseInterval`) : une marque assez jeune pour être un autre onglet en vol est attendue, jamais représentée (1.6.2 ; elle était représentée dans la tolérance, `_present`)                                                                                                                                                                                                                                                                                                                      | `pair-session.ts` (`_withDeviceLock`, `_renewUnderLock`)                                              |
| CN-50 | La paire est diffusée aux autres onglets                                    | Un renouvellement, une connexion, une déconnexion ou une fin de session sous `"pair"`                                                                                            | `BroadcastChannel("geoleaf-connector")` : le jeton d'accès et son échéance (jamais persistés), la déconnexion, ou la fin et son motif. L'onglet qui reçoit alimente sa mémoire et émet `token-refreshed` — ou efface et émet `signed-out`, ou `auth-error` s'il tenait la session. Une fenêtre de connexion ouverte ici se referme quand la session revient par un autre onglet. Chaque message porte l'identifiant de SA session, tiré à la connexion et gardé d'une rotation à l'autre : le canal et le verrou ne sont pas ordonnés entre eux, et un message en retard sur une session remplacée est écarté. Un message qui nomme une autre `baseUrl` est ignoré. Un renouvellement qui ne trouve plus la paire en base conclut qu'un autre onglet a fermé la session (`signed-out`) — mais une base **illisible** n'est pas une base vide (1.6.2) : le renouvellement conclut alors « indisponible », la session en mémoire est gardée, rien n'est émis (`readPairRecordOrUnreadable`)                                                                                                                                                 | `pair-session.ts` (`_receive`, `_adopt`), `login-ui.ts`                                               |
| CN-51 | Renouvellement proactif à 80 % de la durée                                  | Lecture de la session sous `"pair"`, passé 80 % de `expires_in`                                                                                                                  | Le jeton courant est rendu, et un renouvellement part en arrière-plan — sur une lecture, sans minuteur. Au chargement, aucun jeton d'accès n'existe : la première lecture renouvelle d'abord. `refresh_expires_in` borne la session que le pré-vol apprend (CN-41) ; sans lui, `auth.refreshLifetime` ; sans les deux, l'échéance est inconnue (`null`), aucune durée n'est écrite dans le plugin                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `token-store.ts` (`resolveSession`, `renewAt`), `session-reader.ts`                                   |
| CN-52 | La déconnexion révoque, et efface d'abord                                   | `logout()` sous `"pair"`                                                                                                                                                         | Effacement local dans tous les onglets, `signed-out`, PUIS `POST revokeEndpoint` `{ token: <refresh> }` quand il est déclaré. Un 2xx ou tout 400 (le « déjà révoqué ») valent succès ; un échec laisse l'appareil déconnecté. Elle attend le verrou : un renouvellement en vol s'enregistre d'abord, et c'est le jeton NEUF qui est révoqué. Un effacement que la base refuse se dit en console (1.6.2 ; il était tu) : `signed-out` part quand même, la base garde le jeton de renouvellement qu'un rechargement reprendrait, et la révocation part. Une base illisible révoque la copie du jeton que l'onglet tient en mémoire (1.6.2 ; elle ne révoquait rien)                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `pair-session.ts` (`endPair`), `connector-api.ts` (`logout`)                                          |
| CN-53 | Le formulaire se monte dans un élément de l'hôte                            | `auth.ui: { mount, onDismiss?, notice?, reloadOnSuccess? }`                                                                                                                      | Le même formulaire, dans l'élément (ou celui que rend la fonction à l'ouverture) : ni voile, ni `aria-modal`, ni piège de focus, ni écoute de page — `Échap` sur le formulaire et le bouton de fermeture appellent `onDismiss`. `true` reste la modale. `notice` en texte au-dessus des champs, `reloadOnSuccess` recharge la page après une connexion, dans les deux présentations                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `login-ui.ts` (`_mounted`), `login-form.ts`                                                           |
| CN-54 | Le mot de passe quitte le champ à l'envoi ; un `429` est attendu            | Envoi du formulaire ; refus `429` avec `Retry-After`                                                                                                                             | Le champ est vidé dès le départ de la requête. Un `429` est libellé « Too many attempts » ; son `Retry-After` (secondes ou date HTTP, au plus une heure) est porté par `login-failed` en `retryAfter` (1.6.2 ; `AuthError`, interne, n'atteint pas l'hôte), et le bouton reste tenu le temps dit (`holdButton` : `aria-disabled`, focus gardé), avec un compte à rebours visible, hors de toute région live, dit au début et à la fin de l'attente (CN-63). Le code applicatif d'un refus (`code`, ou `error` RFC 6749 §5.2) est porté par l'événement, en `code` ⚠️ Le compte à rebours n'apparaît que si le serveur **expose** `Retry-After` à une page d'une autre origine (`Access-Control-Expose-Headers: Retry-After`) : sans cela le navigateur le cache, et la fenêtre dit « Réessayez plus tard » (1.5.1)                                                                                                                                                                                                                                                                                                                        | `login-form.ts` (`wireSubmit`, `_holdFor`), `auth-client.ts` (`refusalOf`)                            |
| CN-55 | Un jeton de renouvellement est présenté une fois                            | Tout renouvellement sous `"pair"`                                                                                                                                                | Sous le verrou, et avant l'envoi, le jeton est MARQUÉ en base par une transaction unique qui vérifie qu'il est encore celui stocké et que personne ne l'a marqué ; validée (`oncomplete`, durabilité `strict`), ou rien n'est envoyé. Un jeton trouvé marqué a peut-être servi : il n'est pas représenté, la session finit. 🛑 **Jusqu'à la 1.5.1, une réponse perdue et un F5 pendant le renouvellement représentaient le jeton consommé**, au chargement comme à l'essai suivant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `token-db.ts` (`markPresented`), `pair-session.ts` (`_present`)                                       |
| CN-56 | « Pas parti » se distingue de « parti, réponse perdue »                     | Renouvellement sous `"pair"` hors ligne, sonde sans réponse, ou échec après l'envoi                                                                                              | Avant le verrou, `navigator.onLine`, puis la sonde `auth.probeEndpoint` — `GET` sans jeton ni témoin ; toute réponse vaut « joignable », sauf 502, 503 et 504. Rien n'est parti : session gardée. Après l'envoi : 408, 429, 500 ou 503 → le serveur garantit que le jeton n'est PAS consommé, marque levée, session gardée ; échec réseau, délai, corps coupé, 502 ou 504 → réponse perdue, la session FINIT (`responseLost`) — sauf dans la tolérance de `auth.reuseInterval`, ou quand la page s'en va : c'est alors la page neuve qui conclut ; tout autre refus la finit (`refused`). Avec `auth.reuseInterval`, une représentation immédiate, une seule, dans la tolérance que le serveur déclare. ⚠️ Sans sonde, seul `onLine === false` compte comme « pas parti » : sur un réseau présent qui ne porte rien, un renouvellement en échec finit la session                                                                                                                                                                                                                                                                          | `pair-session.ts` (`_reachable`, `_present`), `auth-pair-client.ts`                                   |
| CN-57 | Une fin de session se dit, et dit pourquoi                                  | Refus, réponse perdue, jeton d'hôte épuisé — au démarrage comme ensuite                                                                                                          | `geoleaf:connector:auth-error` porte `cause` (`refused`, `responseLost`, `hostToken`), `status?` et `code?`. Sous `"pair"`, `pair-session.ts` met fin lui-même à la session, sous le verrou : comparaison EN BASE, effacement, annonce, message `ended` aux autres onglets. Une session refusée au DÉMARRAGE est effacée et annoncée sous les deux contrats : elle restait stockée, donc représentée à chaque chargement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `session-end.ts`, `pair-session.ts` (`_end`), `connector-api.ts`                                      |
| CN-58 | Démarrer sans session                                                       | `auth.requireSession: false`                                                                                                                                                     | Sans session, `configure()` se résout, n'ouvre rien et ne rejette rien ; tout le reste est en place, bouton d'accès compris. `openLoginModal()` ouvre le formulaire avec ce qu'`auth.ui` configure (`mount`, `notice`, `reloadOnSuccess`). Une session qui finit PLUS TARD ouvre la fenêtre comme d'habitude                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `connector-api.ts` (`_settleSession`)                                                                 |
| CN-59 | L'hôte lit un refus que le serveur n'écrit pas en `problem+json`            | `auth.readRefusal`, connexion et renouvellement refusés                                                                                                                          | `problem+json` est lu d'abord, par le plugin ; sinon la fonction reçoit `{ status, contentType, body }` dans le même budget de temps et de taille, et rend `{ code?, message? }`. Le code atteint `login-failed` et `auth-error` ; le message s'affiche sous celui de la fenêtre, par `textContent`, coupé à 300 caractères. Une fonction qui jette ou rend autre chose ne change rien                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `auth-client.ts` (`refusalOf`), `login-form.ts`                                                       |
| CN-60 | Un onglet déconnecté ne prend pas la session ouverte ailleurs               | `auth.sharedSession: "notify"` sous `"pair"`                                                                                                                                     | Son sort est ouvert AVANT l'armement du canal : pendant la lecture de démarrage, une paire partagée par un autre onglet n'est pas prise ; si cette lecture ne trouve aucune session (une session injoignable compte comme tenue), l'onglet est mis à l'écart. Dès lors, lectures, renouvellements, pré-vol et `getSession()` répondent « absent » sans toucher la base ni le réseau, revérifié sous le verrou. `geoleaf:connector:session-available` une fois par session. Il rejoint par un rechargement ou une connexion faite ici, jamais par un second `configure()` de la même page ; sa déconnexion, ou la fin de sa session, l'y remettent. ⚠️ Refuser le message du canal ne suffisait pas : la première requête lisait le jeton en base et renouvelait. ⚠️ Une HYGIÈNE, pas une frontière : tout script de l'origine lit la base                                                                                                                                                                                                                                                                                                 | `session-aside.ts`, `token-store.ts`, `pair-session.ts`                                               |
| CN-61 | L'hôte lit l'état de la session                                             | `GeoLeaf.Connector.getSession()`                                                                                                                                                 | `{ state, expiresAt, subject }`, lu comme le pré-vol (CN-41), jamais le jeton ; `subject` (1.8.0) est une empreinte opaque de qui tient la session, `null` quand elle n'est pas connue ; `null` avant `configure()` et en mode `getToken`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `session-reader.ts`, `public-api.ts`                                                                  |
| CN-62 | Un second `configure()` part d'une page propre                              | Après un appel qui a jeté, dont la fenêtre a été fermée, ou qui attend encore                                                                                                    | Démontage inconditionnel en tête, fenêtre de connexion comprise (1.6.2 : laissée à l'écran, le second appel la rejoignait et la connexion partait vers le serveur du premier ; `closeLoginModal`, sans `onDismiss` — l'utilisateur n'a rien fermé) ; un numéro de tour écarte l'appel dépassé après chacune de ses attentes ; un renouvellement ne sert que SA `baseUrl` ; le bouton d'accès est posé avant de décider de la session, c'est lui qui rouvre la fenêtre fermée ; la reconnexion guidée n'écoute que sa session. 🛑 **Jusqu'à la 1.5.1**, l'ancien intercepteur servait le premier renouvellement du suivant, et le jeton de A pouvait partir vers le serveur de B                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `connector-api.ts` (`_teardown`, `_renewalFor`)                                                       |
| CN-47 | Une écriture déclarée sans authentification ne reçoit pas de jeton          | Requête dont l'`init` porte `geoleafWriteAuth: "none"` — la marque que le drain du core pose pour une couche `write.auth: "none"` (core ≥ 3.15.0)                                | Elle part comme elle est venue : aucun jeton posé, aucun jeton résolu, et un 401 rendu à l'appelant sans renouvellement ni rejeu — même sous `baseUrl`. Toute autre valeur, `bearer` comprise, laisse la requête à la règle ordinaire. Le nom de la marque est écrit dans les deux paquets, tenus égaux par la garde `write-auth-mark` du core                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `fetch-interceptor.ts` (`_declaredAnonymous`)                                                         |
| CN-63 | La fenêtre de connexion se lit au lecteur d'écran (1.6.2)                   | Refus de connexion, champ vide, `429` avec `Retry-After`, formulaire monté (`auth.ui.mount`)                                                                                     | La ligne d'erreur est `role="alert"` seule (elle portait aussi `aria-live="polite"`, contradictoire) ; les champs en cause sont `aria-invalid` et décrits par elle — le champ vide, ou les deux après un refus d'identifiants. Le compte à rebours d'un `429` a sa propre ligne (`#gc-hold`), **hors de toute région live**, qui décrit le bouton tenu : il est annoncé au début et à la fin (`announce()`), et non plus à chaque seconde. Le formulaire monté rend le focus où il était quand il quitte la page avec lui. La modale, elle, tenait déjà le contrat de la coque (rôle et nom sur la carte, `aria-modal`, piège partagé qui rend le focus) : elle n'est pas reconstruite sur `createModalShell`                                                                                                                                                                                                                                                                                                                                                                                                                             | `login-form.ts`, `login-ui.ts`                                                                        |
| CN-64 | Le bouton d'identité dit l'état de la session (1.6.2)                       | Installation du bouton ; `authenticated`, `token-refreshed`, `signed-out`, `auth-error` de sa `baseUrl`                                                                          | Nommé dans la langue active — « Connexion » ou « Session ouverte » (`connector.button.signIn`, `connector.button.signedIn`) — au lieu de « Connexion » en français partout. En mode `getToken` il ne prétend rien savoir de la session de l'hôte et garde le premier nom                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `credential-button.ts`                                                                                |
| CN-65 | La fin d'une session `"pair"` se dit avant de venir (1.6.2)                 | Session `"pair"` tenue par le plugin (`auth.endpoint`, sans `getToken`) dont l'échéance du jeton de renouvellement est connue (`refreshExpiresAt`)                               | Cinq minutes avant (`WARN_BEFORE_MS`, interne), un dialogue `alertdialog` de la coque dit l'heure de fin et offre « Prolonger la session » — une nouvelle connexion, seule capable de redonner une durée au jeton de renouvellement — ou « Plus tard ». Réarmé à chaque `authenticated` ou `token-refreshed` (une échéance glissante bouge), fermé par `signed-out` ou `auth-error`, démonté par `configure()`. ⚠️ L'ancienne session n'est pas révoquée par la reconnexion : son jeton de renouvellement expire dans les minutes qui restent. En mode `getToken` la fin est celle de l'hôte, à lui de la dire (décision ⑧ intacte)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `session-warning.ts`, `connector-api.ts`                                                              |
| CN-66 | Connexion en deux temps : le second facteur (1.7.0)                         | `auth.secondFactor` sous `"pair"` ; `403` dont le code de refus est `refusalCode` et dont le corps porte un défi                                                                 | Le premier appel `{ login, password }` rend un défi au lieu d'échouer ; la fenêtre remplace les deux champs par un champ code (`inputmode="numeric"`, `autocomplete="one-time-code"`), Valider et Recommencer. Le second appel poste `{ challenge, code }` (noms réglables) au même `endpoint` et reçoit la paire, stockée par `PairSessions.establish` comme une autre : elle se renouvelle à l'identique. Code faux (`invalidCodeRefusal`) : le défi est gardé. Défi expiré (`expiredRefusal`, tout autre `401`/`400`, ou `expires_in` écoulé sur l'appareil) : retour au mot de passe avec un message. Le code de refus se lit aussi, sous ce réglage seul, dans le `code`/`error` d'un corps JSON simple. 🛑 Le mot de passe n'est pas gardé ; ni mot de passe, ni défi, ni code dans un événement, un message ou la console : le `403` qui demande le code n'émet rien, un refus du second temps arrive en `login-failed` sans `problem` (ce corps peut renvoyer le défi). Sans réglage, rien ne change ; réglage actif mais `403` sans défi, la connexion finit comme avant. Sans fenêtre : `signIn()` puis `confirmSecondFactor()` | `second-factor.ts`, `second-factor-step.ts`, `sign-in.ts`, `auth-pair-client.ts`, `connector-api.ts`  |

🛑 **CN-32 EXISTE PARCE QUE LE CŒUR NE PEUT PAS VOIR UNE SESSION REVENIR, et son contrat le dit.**
Son drain s'arrête au premier 401 et met la saisie de tête à l'écart sous `authRequired` — un motif
que le contrat déclare rejouable, en ajoutant que « la levée de la cause est une nouvelle connexion,
que rien dans le cœur ne peut observer ». Mesuré le 17/09/2026 : aucun écouteur d'`authenticated`
ni de `token-refreshed`, aucun appelant de `requeueAll` hors de la façade — une tournée restait en
quarantaine jusqu'à ce que quelqu'un ouvre une console. Le geste vit donc ici, et il est PUBLIC :
une application qui se connecte par ses propres moyens fait exactement les deux mêmes appels.

⚠️ **L'écouteur est tenu sur le global**, comme celui de CN-31 et pour la même raison : un écouteur
tenu par le module ne se retire que pour l'instance qui l'a posé, et une seconde copie du plugin —
ou un module ré-importé — laisserait le sien derrière. Mesuré : dix-huit drains pour un événement.

🛑 **CN-41 : le pré-vol ne pouvait rien dire de la session, et ce n'était pas au core de la lire.**
`Storage.preflight()` répondait « puis-je partir ? » sans le jeton d'écriture : un technicien
partait « prêt » avec une session absente ou expirée, et la file mettait ses saisies à l'écart sous
`authRequired` au premier envoi. Le core n'authentifie rien, et lire le namespace de ce plugin
l'aurait fait dépendre d'une propriété d'un plugin — la frontière core → plugins l'interdit. Le core
ouvre donc une couture (`GeoLeaf.Sync.registerSessionReader`), et ce plugin **dit** la session quand
il la tient. ⚠️ **Par `TokenStore.load`, jamais par `resolveSession`** : celle-ci est la lecture de
qui va PRÉSENTER le jeton, et renouvelle un jeton expiré ou proche de l'être — un pré-vol n'écrit
rien. ⚠️ **En mode `getToken`, rien n'est inscrit** : l'hôte seul connaît l'expiration, et s'inscrit
lui-même ; une configuration `getToken` ne remplace jamais son lecteur par un qui en sait moins. Le
lecteur lit la configuration à chaque appel, comme le crochet d'ouvrier : resté en place après un
passage en `getToken`, il répond `null`. Prouvé sur le bundle livré par
`e2e/66-preflight-reports-write-session.spec.ts`.

🛑 **CN-38 : une session peut revenir AVANT le moteur hors ligne.** `GeoLeaf.Storage` existe dès
l'import du cœur, mais son moteur n'est câblé qu'au chargement de la capacité hors ligne, pendant
le boot. Un `configure()` appelé avant `GeoLeaf.boot()` — l'ordre de `apps/geoleaf-app/init.js` —
renouvelle une session expirée à cet instant, et les deux gestes répondent `engineUnavailable`. La
passe d'armement du cœur ne rattrape pas ce manque : elle rejoue `pending` et `failed`, jamais une
quarantaine. La reprise attend donc `Storage.whenReady()`, rejoint d'abord la passe que le cœur
lance à cet instant — elle a lu la file avant toute remise en file —, puis rejoue. Prouvé sur le
bundle livré par `e2e/49-connector-resume-before-engine.spec.ts`, dont le témoin est
l'avertissement « offline engine not wired ».

⚠️ **Les deux appels au point d'accès d'authentification sont BORNÉS DANS LE TEMPS**, et cela ne se
lit nulle part ailleurs dans cette fiche. `AuthClient.login` et `AuthClient.refresh` ne passent pas
par `fetch` nu mais par `fetchWithTimeout` (`@geoleaf/host-runtime`, `AbortController`), qui jette
un `HttpFetchError` de genre `timeout`. Le motif : un backend qui accepte la connexion sans jamais
répondre laisse la fenêtre de connexion figée sur son libellé de chargement, **sans erreur, sans
message et sans fin** — un échec sans symptôme, donc un échec qu'on impute à autre chose. Le délai
se lit dans `auth-client.ts` ; il ne se recopie pas ici. ⚠️ **Le renouvellement est borné sur
l'échange ENTIER, corps compris** : `fetchWithTimeout` arrête son horloge aux en-têtes, et un corps
qui calait figeait la promesse de renouvellement partagée — donc toute requête qui la rejoignait.
La connexion l'est de même (CN-43).

### 🛑 Seul un refus termine une session — et ce que « refus » veut dire

Le renouvellement rendait `null` pour tout échec — réseau coupé, 503, refus —, et l'intercepteur
effaçait la session sur tout `null` : une minute d'indisponibilité du serveur d'authentification
déconnectait le terminal. Il rend désormais un verdict :

| Réponse du point de renouvellement                                         | Verdict       | La session                    |
| -------------------------------------------------------------------------- | ------------- | ----------------------------- |
| 2xx lisible `{ token, expiresIn }`                                         | `renewed`     | renouvelée, `token-refreshed` |
| Réseau coupé, délai dépassé, corps coupé ou calé                           | `unavailable` | gardée, relancée (CN-35)      |
| 408, 429, 500, 502, 503, 504 — la liste du drain du cœur                   | `unavailable` | gardée, relancée              |
| Tout autre non-2xx (401, 403, 404, 501…)                                   | `refused`     | effacée, `auth-error`         |
| 2xx reçu en entier mais inexploitable (HTML, autre JSON, `expiresIn` faux) | `refused`     | effacée, `auth-error`         |

⚠️ **Cette table est celle du contrat par défaut.** Sous `"pair"`, la ligne passe par ce qui est
PARTI, pas par ce qui revient : un échec après l'envoi du jeton de renouvellement met fin à la
session, parce que le représenter pourrait coûter toutes les autres (CN-55, CN-56).

⚠️ **« Illisible » s'entend EN TRANSIT.** Sous HTTPS, un 2xx ne peut venir que du serveur ou de son
proxy — un portail captif casse TLS et tombe en erreur réseau. Un 2xx inexploitable est donc une
configuration fausse, que l'attente ne répare pas : gardée, la session verrouillerait l'appareil
sans fenêtre de connexion. ⚠️ **La liste des statuts passagers est écrite deux fois** — ici et dans
le drain du cœur, qui s'importent l'un l'autre nulle part — et une garde du cœur
(`renewal-transient-statuses.guard.test.ts`) rougit le jour où elles divergent.

Trois propriétés tiennent autour du verdict : un jeton renouvelé ne s'enregistre, et un refus
n'efface, **que si le jeton en place est celui présenté** — une connexion ou une déconnexion faite
pendant le vol l'emporte ; pendant une panne, **une seule tentative par durée d'échange** — la
déduplication ne fusionnait que les tentatives simultanées ; et **sans session stockée, un 401 est
rendu tel quel**, sans `auth-error` (CN-36).

### La relance — les moments que le cœur laisse sans personne

Sur un 401 dont le renouvellement n'a pas conclu, le drain du cœur s'arrête sur `authRequired`, et
ses déclencheurs se taisent jusqu'au retour de la session, qu'il ne peut pas provoquer.
`renewal-retry.ts` en reprend trois pour retenter le renouvellement : `online`, le retour au
premier plan, et `geoleaf:offline:outbox-queued` — une saisie qui entre en file. Chacun attend
d'abord le renouvellement en vol (parti avant l'événement, son verdict décrit le monde d'avant),
puis retente une fois, hors pause. Un succès émet `token-refreshed`, et CN-32 remet la file en
route. ⚠️ **Aucun minuteur, et ce qu'il laisse découvert s'écrit** : en ligne, au premier plan et
sans nouvelle saisie, rien ne retente — rien ne s'ajoute alors à la file, et sa tête attend le
prochain de ces trois moments.

**Effets visibles pendant l'attente**, qui ne sont pas des défauts : le bouton d'accès se dit « non
authentifié » et ouvre la fenêtre si on le touche, et la fenêtre des opérations en attente de
l'éditeur montre le motif « session expirée ».

Les tests qui couvrent ces lignes : `packages/plugins/connector/src/__tests__/` — l'emplacement
canonique imposé par le contrat de plugin —, plus `e2e/11-connector.spec.ts` côté navigateur.

---

## Les trois chemins d'injection

C'est la section à lire avant de modifier quoi que ce soit dans ce plugin. Une carte authentifiée
charge par **trois** voies distinctes, et couvrir une seule laisse deux trous silencieux.

| Chemin                      | Ce qu'il couvre                                       | Comment le jeton y arrive                                                             | Contrainte                                                                                                        |
| --------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **`window.fetch` remplacé** | Données GeoJSON, appels applicatifs, archives PMTiles | En-tête ajouté sur les URL retenues par `isSameOrigin`, les autres en-têtes conservés | Doit capturer le `fetch` d'origine **à l'import**                                                                 |
| **Crochet d'ouvrier web**   | Analyse GeoJSON hors du fil principal                 | Une fonction posée sur l'objet global, que le core appelle avec ses capacités         | Synchrone, ou une promesse si le core l'annonce (`acceptsPromise`, core ≥ 3.4.0)                                  |
| **`setTransformRequest`**   | Tuiles vectorielles                                   | Le moteur cartographique demande la requête de chaque tuile                           | Synchrone, ou une promesse si MapLibre ≥ 5.21 ; à réinstaller au changement de fond **et sur chaque carte neuve** |

⚠️ **Les deux derniers ÉTAIENT synchrones, et c'est ce qui a imposé le cache mémoire.** La base
indexée est asynchrone ; elle ne pouvait donc pas être lue depuis ces chemins — d'où le **cache
mémoire préchauffé à la configuration**, sans lequel les tuiles et l'ouvrier partiraient sans
en-tête, un 401 par tuile. La contrainte est tombée des deux côtés — MapLibre attend la
transformation depuis la 5.21, le core la réponse du crochet depuis 3.4.0 — mais **seulement pour
qui l'annonce**. En mode `auth.endpoint`, le cache mémoire reste le chemin. En mode `getToken`, le
fournisseur de l'hôte est tiré à chaque requête (`host-token.ts`) : synchrone s'il l'est, et une
promesse n'est rendue qu'à un moteur ou un core qui l'attend — un MapLibre plus ancien prenait la
valeur rendue POUR la requête, un core plus ancien la passerait à `postMessage`. Jusque-là, les
deux chemins lisaient le magasin, que l'hôte ne remplit jamais : le jeton de l'hôte n'atteignait ni
l'ouvrier ni les tuiles.

⚠️ **Les archives PMTiles sont sur le premier chemin, pas sur le troisième.** La bibliothèque
`pmtiles` lit l'archive par le `fetch` global ; le pont ne voit que l'URL `pmtiles://…`, d'origine
`"null"`, et le protocole ignore les en-têtes d'une requête. Longtemps exclues de l'intercepteur
« parce que le pont s'en charge », elles ne recevaient le jeton dans aucun mode. Leur `Range`
voyage dans un objet `Headers` : l'injection construit donc les en-têtes avec la sémantique de
`fetch`, jamais en les étalant comme un objet (CN-37).

⚠️ **Le crochet d'ouvrier est une inversion de dépendance assumée.** Le core ne connaît pas ce
plugin ; il lit un nom convenu sur l'objet global. C'est le seul moyen de faire traverser une
politique d'authentification jusque dans un ouvrier, sans que le core n'importe jamais le plugin.

⚠️ **Les trois chemins partagent une SEULE garde d'origine — `isSameOrigin` (`@geoleaf/host-runtime`).**
Aucun n'attache le jeton sur un simple préfixe : `url.startsWith(baseUrl)` laissait fuir le `Bearer`
vers un hôte-suffixe (`baseUrl.attaquant.tld`), car un préfixe de chaîne ignore la frontière d'hôte.
Le pont cartographique (tuiles) a porté ce défaut jusqu'à ce que la garde — déjà appliquée au `fetch`
et à l'ouvrier — y soit factorisée. **Couvrir les trois chemins ne suffit pas si l'un d'eux valide
l'URL autrement que les deux autres** : c'est la surface la plus exposée (URLs de tuiles/style) qui
portait alors le contrôle le plus faible.

---

## Le bootstrap dev, et où il a le droit d'être servi

Cette section n'existait pas jusqu'au 09/08/2026, et son absence est exactement ce qui a coûté le
défaut : la fiche décrivait `getToken` et `auth.endpoint` sans jamais dire **comment un jeton arrive
concrètement dans un navigateur en développement**. Le mécanisme vivait dans trois fichiers qui ne se
citaient pas.

Le bootstrap se nomme `connector.local.js` et vit à côté de son gabarit,
`apps/geoleaf-app/connector.local.example.js`. ⚠️ **Ce n'est pas un fichier du dépôt** : il n'est
suivi par aucun des deux, il se crée sur le poste en copiant le gabarit, et le chercher dans un
clone est vain — c'est précisément ce que sa nature de porteur de jeton impose.

Il pose `window.GEOLEAF_DEV_CONNECTOR = { baseUrl, getToken }` — un JWT de poste à privilège
d'écriture. Il est chargé par une balise `<script type="module">` d'`apps/geoleaf-app/index.html`,
placée **avant** celle d'`apps/geoleaf-app/init.js` (deux modules non-`async` s'exécutent dans
l'ordre du document), et `apps/geoleaf-app/init.js` se contente de tester le global avant d'appeler
`GeoLeaf.Connector.configure(...)` — c'est du mode `getToken`.

| Variante          | Livrée ? | Fichier | Balise dans `apps/geoleaf-app/index.html` |
| ----------------- | -------- | ------- | ----------------------------------------- |
| `deploy-core`     | **oui**  | absent  | retirée                                   |
| `deploy-full`     | **oui**  | absent  | retirée                                   |
| `deploy-coverage` | non      | absent  | retirée (copie du core)                   |
| `deploy-local`    | non      | présent | conservée                                 |

Le retrait se fait par la paire de marqueurs `GEOLEAF-DEPLOY:DEV-CONNECTOR` (`scripts/build-deploy.cjs`,
`stripDevConnectorScript`), pas par expression régulière — les regexes de gating de ce fichier sont
`/gm` sans `/s`, donc incapables de couvrir un bloc multi-ligne. `APP-11`
(`scripts/verify-app-template.cjs`) tient la présence des marqueurs et la forme mono-ligne de la balise.

🛑 **Ce que la garde `localhost` d'`apps/geoleaf-app/init.js` ne faisait pas, et qu'on lui a fait dire pendant deux
sprints.** Elle empêchait le bootstrap de **s'exécuter** sur une origine déployée. Elle n'empêchait
pas de **lire** un fichier servi statiquement : jusqu'au 09/08/2026 le fichier réel était recopié
dans les trois premières variantes — plus dans leurs `.gz` et `.br` —, et un `curl` sur la racine du
déployé rendait le jeton en clair, garde ou pas. `.gitignore` ne couvrait rien de tout cela : il
couvre le canal _git_, et `deploy/` est un canal distinct. `gitleaks` non plus, qui scanne des plages
de commits. La garde a été **retirée avec l'import** : elle codait en dur un nom de vhost de dev dans
une source applicative, et elle ne gardait plus rien que le build ne garde mieux.

⚠️ **La cause première n'était ni le contenu du fichier ni la garde, mais un `import()` OBLIGATOIRE
d'un fichier OPTIONNEL.** `apps/geoleaf-app/init.js` importait `./connector.local.js` inconditionnellement, ce qui
forçait le fichier à exister dans toute variante — d'où un talon inerte, une entrée dans le
`required` du build, et une exemption nommée dans `scripts/verify-app-template.cjs`. Un premier correctif
n'a traité que le contenu (un talon au lieu du jeton) ; c'est le passage à une **balise gatée** qui a
supprimé l'obligation, et avec elle les trois pièces de machinerie.

Le partage est désormais : **`scripts/build-deploy.cjs`** empêche la diffusion (drapeau
`includeDevConnector` + retrait de la balise, vrais pour `deploy-local` seule),
**`scripts/verify-deploy-no-secrets.cjs`** tient l'invariant côté artefact — vue rougir sur le défaut réel,
`.gz` et `.br` compris, avant d'être crue.

⚠️ **Un `.env` ne règle pas ce problème** — il n'est ni lisible par un navigateur, ni un endroit où
cacher quelque chose qu'on injecte au build : injecté, le secret ressort dans un fichier servi. Le
seul chemin propre est le mode `auth.endpoint` ci-dessous, qui échange des identifiants contre un
jeton émis à l'utilisateur authentifié.

---

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Le détail de chaque comportement est dans la ligne de `## Fonctionnalités` citée.

- **Noms et rôles.** La fenêtre de connexion est un dialogue modal nommé, au focus piégé et rendu
  à la fermeture ; la ligne d'erreur est `role="alert"`, et les champs en cause sont
  `aria-invalid` et décrits par elle (CN-63). Le formulaire monté dans un élément de l'hôte rend le
  focus où il était (CN-53, CN-63).
- **Annonces.** Le compte à rebours d'un `429` a sa propre ligne, hors de toute région live : il est
  annoncé au début et à la fin, pas à chaque seconde (CN-54, CN-63). Une connexion qui échoue
  s'annonce (CN-46) ; une fin de session se dit, et dit pourquoi (CN-57).
- **Temps suffisant.** Cinq minutes avant la fin de la session absolue, un dialogue le dit et
  propose de la prolonger par une nouvelle connexion, ou de ne rien faire (README du paquet).
- **Langue.** Chaque libellé vient du dictionnaire du paquet (six langues, égalité des clés gardée
  par `src/__tests__/lang-parity.test.ts`).
- **Ce que le socle porte.** `createFocusTrap` (fenêtre de connexion), `createModalShell`
  (avertissement de fin de session) et `announce` (`@geoleaf/host-runtime`).
- **Reflow.** Dans une fenêtre basse, la fenêtre de connexion défile dans son voile au lieu d'en
  déborder (`login-styles.ts`).
- **Gardes.** `e2e/115-form-plugins-keyboard.spec.ts` (se connecter au clavier seul),
  `e2e/112-a11y-surfaces.spec.ts`, `e2e/118-reflow-and-spacing.spec.ts` ;
  `src/__tests__/connector-a11y.test.ts`, `login-ui.test.ts`, `login-mounted.test.ts`.

---

## Configuration

Passée à l'appel de `configure()`, **jamais lue dans un profil** — à une exception, traitée plus bas.

| Clé                                 | Type                      | Défaut    | Rôle                                                                                                                                                                                            |
| ----------------------------------- | ------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `baseUrl`                           | `string` — obligatoire    | —         | Origine et chemin de l'injection. **HTTPS requis**, `http://` toléré vers un hôte de développement seulement (CN-03)                                                                            |
| `getToken`                          | `function`                | —         | Fournisseur de jeton — **exclusif** avec `auth`. Appelé à **chaque** requête interceptée, chaque tuile, chaque chargement de l'ouvrier                                                          |
| `auth.endpoint`                     | `string`                  | —         | Point d'accès d'authentification — reçoit le mot de passe : même règle HTTPS que `baseUrl` (CN-03)                                                                                              |
| `auth.contract`                     | `"token"` / `"pair"`      | `"token"` | Le contrat de jetons du serveur (CN-48)                                                                                                                                                         |
| `auth.refreshEndpoint`              | `string`                  | —         | Renouvellement sous `"pair"` — obligatoire là, refusé ailleurs ; reçoit le jeton de renouvellement : règle HTTPS (CN-03)                                                                        |
| `auth.revokeEndpoint`               | `string`                  | —         | Révocation sous `"pair"` — facultative (sans elle, déconnexion locale), refusée ailleurs ; règle HTTPS                                                                                          |
| `auth.probeEndpoint`                | `string`                  | —         | Sonde sous `"pair"` : route sans jeton, interrogée avant chaque renouvellement (CN-56) ; règle HTTPS                                                                                            |
| `auth.reuseInterval`                | `number` (s)              | `0`       | Tolérance du SERVEUR à un jeton représenté, sous `"pair"` (CN-56)                                                                                                                               |
| `auth.refreshLifetime`              | `number` (s)              | —         | Durée du jeton de renouvellement quand le serveur ne l'envoie pas, sous `"pair"` (CN-51)                                                                                                        |
| `auth.sharedSession`                | `"adopt"` / `"notify"`    | `"adopt"` | Ce qu'un onglet déconnecté fait de la session ouverte ailleurs, sous `"pair"` (CN-60)                                                                                                           |
| `auth.secondFactor`                 | objet                     | —         | Connexion en deux temps sous `"pair"` (CN-66) : `refusalCode` obligatoire ; `challengePath`, `expiresInPath`, `challengeField`, `codeField`, `invalidCodeRefusal`, `expiredRefusal` facultatifs |
| `auth.requireSession`               | `boolean`                 | `true`    | `false` : démarrer sans session (CN-58)                                                                                                                                                         |
| `auth.readRefusal`                  | `function`                | —         | Lit un refus autre que `problem+json` (CN-59)                                                                                                                                                   |
| `auth.ui`                           | `boolean` / objet         | `false`   | Ouvre la fenêtre de connexion quand aucune session n'est stockée ou qu'elle est refusée — pas quand son renouvellement est injoignable. `true` : la modale                                      |
| `auth.ui.mount`                     | élément / `() => élément` | —         | Monte le formulaire dans un élément de l'hôte au lieu d'une modale (CN-53)                                                                                                                      |
| `auth.ui.onDismiss`                 | `function`                | —         | Appelée quand l'utilisateur ferme la fenêtre sans se connecter                                                                                                                                  |
| `auth.ui.notice`                    | `string`                  | —         | Avertissement au-dessus des champs, en texte                                                                                                                                                    |
| `auth.ui.reloadOnSuccess`           | `boolean`                 | `false`   | Recharge la page après une connexion réussie                                                                                                                                                    |
| `auth.signupUrl`                    | `string`                  | —         | Lien d'inscription dans la fenêtre — même règle HTTPS (CN-03)                                                                                                                                   |
| `auth.forgotPasswordUrl`            | `string`                  | —         | Lien de mot de passe oublié — mêmes règles                                                                                                                                                      |
| `auth.credentialButton.enabled`     | `boolean`                 | `false`   | Injecte le bouton d'accès                                                                                                                                                                       |
| `auth.credentialButton.iconVariant` | `"lock"` / `"user"`       | `"lock"`  | Variante d'icône ; une valeur inconnue est **corrigée en silence**                                                                                                                              |

⚠️ **`getToken` est appelé à chaque requête interceptée, à chaque tuile et à chaque chargement de
l'ouvrier**, et la mise en cache est à la charge de l'appelant. C'est écrit dans le type ; le plugin
ne s'en occupe **que** dans le mode `auth`. Un fournisseur qui jette ou rejette fait échouer la
requête de la page ; tuiles et chargements de l'ouvrier partent sans jeton jusqu'à ce qu'il
réponde de nouveau.

#### `getToken` est LA surface supportée — et `setToken` ne sera pas écrit

Promu le 13/08/2026, sur une demande aval de `Connector.setToken` **et** `onTokenExpiring`.
**Les deux sont refusés, et le refus est arbitré** (décision ⑧ du contrat inverse) : le rouvrir
demande un argument neuf, pas une demande de plus.

**Le motif est une propriété de sécurité, pas une préférence d'API.** `getToken` est un **PULL** :
le plugin le rappelle à chaque requête interceptée (`fetch-interceptor.ts`, `_resolveToken`) et
de nouveau sur le chemin de reprise après un 401. L'hôte rend donc toujours le jeton courant **à
cet instant** — il n'a jamais à prévoir la péremption, et **aucune copie du secret ne réside dans
le plugin**.

`setToken` serait le **PUSH symétrique** : un jeton confié au namespace global, persisté, puis
rejoué sur l'en-tête `Authorization` de toutes les requêtes correspondantes jusqu'à remplacement.
La direction du contrôle s'inverse — le plugin détiendrait une copie d'un secret dont seul l'hôte
connaît la validité. Et `onTokenExpiring` n'existerait que pour rattraper cette inversion, en
demandant à l'hôte de **prédire** ce que le PULL lit déjà au bon moment.

⚠️ **Le pré-vol n'apprend rien d'ici** (CN-41) : en mode `getToken`, le plugin ignore l'expiration
du jeton et ne dit rien à `Storage.preflight()`, dont `session` reste `null`. L'hôte, qui la connaît,
la dit lui-même par `GeoLeaf.Sync.registerSessionReader` (core ≥ 3.11.0) — un lecteur qui la LIT,
pas un jeton qu'on pousse : la décision ⑧ tient.

⚠️ À rapprocher du corollaire général du dépôt : **un jeton que le navigateur doit présenter
s'obtient à l'exécution, ou ne transite jamais par le client** — un `.env` injecté au build finit
dans un fichier servi.

⚠️ **Aucune de ces clés n'est gatée** par le test-garde de cette fiche, qui ne couvre que le
manifeste. Elles se relisent contre `config.ts` — part humaine de la règle documentaire du dépôt.

### La seule clé de profil : `ui.showCredentialButton`

C'est l'exception, et elle est délibérée : un profil peut faire apparaître le bouton **sans aucune
configuration d'authentification**. Le clic n'émet alors qu'un événement, à charge pour
l'application hôte de décider quoi en faire.

⚠️ **Cette clé se lit par `GeoLeaf.Config.getActiveProfile()`, et seulement après le chargement du
profil.** C'est pourquoi l'amorçage écoute `geoleaf:profile:loaded` et non l'événement de
chargement de configuration, qui part **avant** — le drapeau ne serait pas encore lisible. Le
commentaire du code nomme les deux et dit lequel est écarté, et pourquoi.

---

## Contrat exposé

### API publique — `GeoLeaf.Connector`

Construit par `public-api.ts` → `buildPublicApi()`, monté par `entry.ts`.

| Membre                                 | Rend / fait                                                                                                                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `configure(config)`                    | Le point d'entrée : valide, pose les trois chemins, résout un jeton                                                                                                             |
| `openLoginModal()`                     | Ouvre la fenêtre à la demande ; **rejette** si l'utilisateur la ferme                                                                                                           |
| `getSession()`                         | L'état de la session, son échéance et l'empreinte de qui la tient (`subject`, 1.8.0), jamais le jeton (CN-61)                                                                   |
| `logout()`                             | Termine la session : le jeton stocké est effacé, l'hôte est prévenu, les autres onglets aussi                                                                                   |
| `signIn(login, password)`              | Connexion sans la fenêtre : `{ status: "signed-in" }`, ou `{ status: "second-factor", challenge, expiresIn? }` sans rien stocker (CN-66) ; un refus rejette sans `login-failed` |
| `confirmSecondFactor(challenge, code)` | Second temps sans la fenêtre : la session stockée et `authenticated` ; un refus rejette avec le `code` du serveur (CN-66)                                                       |

#### `logout()` — la fin de session, qui n'existait pas

_Ajouté le 02/09/2026._

🛑 **Il n'y avait AUCUN geste pour terminer une session.** La façade ne portait que `configure` et
`openLoginModal` ; `TokenStore.clear` n'avait qu'un appelant — le chemin du 401 — alors que l'en-tête
du magasin écrit lui-même que « la déconnexion doit l'effacer ici, et pas seulement en mémoire ». Un
appareil rendu, prêté ou perdu gardait un jeton porteur valide jusqu'à sa péremption, sans qu'aucun
geste local puisse le révoquer.

⚠️ **En mode `getToken`, il n'efface RIEN, et ce n'est pas un manque.** C'est l'hôte qui détient le
jeton et le plugin n'en garde aucune copie — la propriété que la décision ⑧ défend en refusant
`setToken`. Vider un magasin qu'il ne possède pas serait du théâtre, et appeler cela une déconnexion
nommerait mal ce qui s'est passé.

⚠️ **Il ne purge PAS les données de terrain mises en cache** : c'est une décision distincte, avec sa
propre confirmation à obtenir — une file d'écriture peut porter des saisies qu'aucun serveur n'a
encore reçues. Elle est nommée ici plutôt qu'à moitié faite. Depuis le core 3.32.0, ce geste
existe et il est à l'hôte : `GeoLeaf.Storage.forgetDevice()`, qui refuse tant que des saisies
attendent.

#### Appareil partagé — ce que la 1.8.0 ajoute

- **La déconnexion atteint les autres onglets sous `"token"`** (`sign-out-channel.ts`, un canal
  `BroadcastChannel` qui ne porte jamais de jeton). Un onglet prévenu vide sa mémoire, désarme sa
  relance et émet `geoleaf:connector:signed-out`. Sous `"pair"`, c'était déjà le cas (CN-50).
  ⚠️ Un onglet gelé, ou un navigateur sans `BroadcastChannel`, garde le jeton qu'il a en mémoire
  jusqu'à son échéance — il ne peut plus le renouveler.
- **Un jeton renouvelé n'est écrit que si la BASE tient encore celui qu'il renouvelle**
  (`TokenStore.saveIfCurrent`, lecture et écriture dans une même transaction). Jugé contre la
  mémoire de l'onglet, le renouvellement d'un second onglet réécrivait la session que le premier
  venait de fermer. Le verdict est alors `superseded`, sans `token-refreshed`. Une base illisible
  laisse le jugement à la mémoire, faute d'autre témoin.
- **Le lecteur de session nomme qui tient la session** (`session-subject.ts`) : `subject`, le
  SHA-256 de l'identifiant saisi à la connexion (normalisé : NFKC, sans espaces de bord, en
  minuscules) et de l'adresse de l'API — jamais l'identifiant. Il est gardé avec
  l'enregistrement du jeton, sous les deux contrats, conservé par un renouvellement, effacé avec
  lui. `null` pour une session ouverte avant 1.8.0, sans `crypto.subtle` (contexte non sécurisé),
  ou quand un second facteur est confirmé après un rechargement. Le core s'en sert pour ne pas
  envoyer sous une session les saisies faites sous une autre
  ([`capacites/offline.md`](../capacites/offline.md)).
- **Le connector inscrit sa part de « oublier cet appareil »** (`Storage.registerForgetStep`) :
  elle appelle `logout()`. Un core antérieur à 3.32.0 n'inscrit rien.

⚠️ **La façade ne porte que six membres, et son propre en-tête dit pourquoi elle existe.** La gate
de pureté des façades énumère ses sujets **par existence de fichier** : un paquet sans
`src/public-api.ts` lui échappe entièrement. Ce plugin montait son namespace par un objet écrit dans
`entry.ts` — donc hors du champ de la gate. **Créer le fichier est ce qui fait entrer le paquet dans
le contrôle** ; il n'y a rien à inscrire dans le script, sa seule liste est le système de fichiers,
et c'est ce qui la rend incorruptible.

⚠️ **Et c'est pour la même gate que le corps de `openLoginModal` n'est PAS dans la façade** : elle
n'accepte qu'un délégué mince — un appel de transfert unique. Deux instructions suffisent à la faire
rougir. Le corps vit donc dans `connector-api.ts`, avec l'état qu'il lit.

### Export ESM nommé — `createConnector`

Destiné à l'intégrateur avancé : il crée une instance **hors du singleton** — ni interception de
`fetch`, ni crochet d'ouvrier, ni pont de tuiles, et jamais de fenêtre de connexion, `auth.ui`
compris. Son `destroy()` neutralise ses lectures de jeton ;
il ne restaure **pas** `window.fetch` et ne vide ni le cache mémoire ni la base indexée — ces
gestes appartiennent à la désinstallation du singleton.

🛑 **L'instance renouvelle pour elle-même, et ne touche jamais au renouvellement de la page.**
Le magasin de jetons tient un délégué de page, que `configure()` seul pose et retire — à chaque
appel, `null` sans `auth.endpoint`. Une instance créée avec `auth.endpoint` garde sa fonction de
renouvellement pour ses propres lectures (`getTokenAsync`), et son `destroy()` ne retire rien.
Jusqu'au 18/09/2026, elle installait la sienne **à la place** de celle de la page — la session du
singleton se renouvelait alors auprès du point de renouvellement de l'instance — et `destroy()` la
retirait **quel qu'en soit l'auteur** : le 401 suivant du singleton ne trouvait plus rien pour
renouveler, et la session prenait fin sans qu'aucun serveur l'ait refusée. Prouvé sur le bundle
livré par `e2e/51-connector-instance-renewal.spec.ts`, rouge avant le correctif.

⚠️ **Une session reste celle d'une `baseUrl`.** Une instance et le singleton sur la même API
partagent le jeton stocké, et un renouvellement en vol, lancé par l'un, est rejoint par l'autre.

🛑 **Sur l'API de la page, c'est la page qui renouvelle** (connector 1.6.1). Déclarée avec d'autres
routes, une instance leur présentait le jeton de la page : un refus terminait la session de la page,
une panne suspendait ses renouvellements, et sous `"pair"` une réponse perdue la terminait aussi.
`_instanceRenewal` prend donc le renouvellement de la page tant que `configure()` tient la session
de cette `baseUrl`, et un avertissement le dit une fois quand le contrat ou la route de
renouvellement diffèrent. Le choix se fait **quand un renouvellement commence**, jamais à la création
de l'instance : `configure()` peut venir après elle, ou passer à une autre API. Une page en `getToken`
ne tient aucune session : l'instance garde alors ses routes.

⚠️ **Écarté : lever une `ConfigError`.** Elle aurait cassé un hôte en place sur un correctif, et
obligé `configure()` à lever à cause d'une instance créée avant lui. ⚠️ **Ce qui reste** : une
instance LUE avant `configure()` présente le jeton stocké à sa propre route — aucune page ne s'est
encore déclarée. Le README dit d'appeler `configure()` d'abord. Et une seconde COPIE du plugin ne voit
pas la page de la première.

⚠️ **Il est conservé délibérément**, alors qu'il n'a pas de consommateur dans ce dépôt : il est
documenté pour l'intégrateur et publié par les types du paquet. Le retirer serait une **purge d'API
publique**, et le commentaire de `entry.ts` le dit sur place.

### Événements — tous préfixés `geoleaf:connector:` depuis le 13/08/2026

| Événement                                     | Émis par                                                                                                       | Détail                                                                      | Particularité                                                                                  |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `geoleaf:connector:authenticated`             | Fenêtre de connexion                                                                                           | `{ baseUrl }`                                                               | Relance la file (CN-32) et désarme la relance (CN-35) — de SA session seulement (CN-39)        |
| `geoleaf:connector:token-refreshed`           | Renouvellement — celui de la page, ou celui d'une instance                                                     | `{ baseUrl }`                                                               | Relance aussi la file (CN-32) et désarme la relance (CN-35) — de SA session seulement (CN-39)  |
| `geoleaf:connector:credential-button-clicked` | Bouton d'accès                                                                                                 | `{ baseUrl, authenticated }`                                                | Le seul signal du mode interface seule                                                         |
| `geoleaf:connector:auth-error`                | `session-end.ts`, seul émetteur — appelé par le magasin, `pair-session.ts` et l'intercepteur (mode `getToken`) | `{ baseUrl, error, cause, status?, code? }`                                 | La session est MORTE, et pourquoi (CN-57). Une panne n'émet rien, une session absente non plus |
| `geoleaf:connector:login-failed`              | Fenêtre de connexion                                                                                           | `{ baseUrl, error, status?, problem?, code?, serverMessage?, retryAfter? }` | Une connexion a été refusée ou n'a pas abouti : aucune session n'est ouverte (CN-46, CN-59)    |
| `geoleaf:connector:signed-out`                | `logout()`, ici ou dans un autre onglet (1.8.0)                                                                | `{ baseUrl }`                                                               | La session a été FERMÉE ; ne rouvre aucune fenêtre                                             |
| `geoleaf:connector:session-available`         | `session-aside.ts`                                                                                             | `{ baseUrl }`                                                               | Un autre onglet a ouvert une session que celui-ci ne prend pas (CN-60) — une fois par session  |
| `geoleaf:connector:signup-requested`          | Fenêtre de connexion                                                                                           | `{ url }`                                                                   | **Annulable**                                                                                  |
| `geoleaf:connector:forgot-password-requested` | Fenêtre de connexion                                                                                           | `{ url }`                                                                   | **Annulable**                                                                                  |

✅ **Tous sont typés** dans `contracts/event-bus.contract.ts` du core (seam `connector`).

⚠️ **Cette section disait « six, tous hors du préfixe `geoleaf:` » et en tirait la bonne
conclusion** : ils étaient **invisibles** à la carte d'événements du dépôt, qui n'est ancrée que
sur ce préfixe — ni typés, ni en liste de référence, ni comptés. Ce n'était pas une exemption
accordée mais une **cécité que personne n'avait choisie**. Le contrat inverse
les a préfixés : EM-01 en a réclamé **six d'un coup** dans la seconde qui a suivi, ce qui est la
seule démonstration possible que la cécité était réelle et non supposée.

🛑 **Ils restent émis en `CustomEvent` BRUT, et deux d'entre eux ne peuvent pas faire
autrement.** `signup-requested` et `forgot-password-requested` sont `cancelable`, et leurs
émetteurs lisent le retour de `dispatchEvent` pour appeler `preventDefault()` sur le lien. Le bus
assaini du core construit ses événements sans `cancelable` et rend `void` : les y faire passer
**tuerait l'annulation en silence** — mesuré, le test qui garde ce contrat rougit sur cette seule
mutation. Le typage porte sur la charge, pas sur le transporteur.

⚠️ **Le namespace `geoleaf:connector:*` est PARTAGÉ avec un plugin propriétaire aval**, maintenu
côté consommateur, qui émet `ready`, `bbox-loading`, `bbox-loaded`, `data-version-changed`,
`error` et `auth-required`. Vérifié le 13/08/2026 : aucun recouvrement. Un nom ajouté ici se
confronte à cette liste — rien, d'aucun côté, n'empêche mécaniquement la collision.

⚠️ **Les deux événements annulables sont un contrat réel** : une application hôte qui préfère ouvrir
sa propre page d'inscription annule l'événement et empêche la navigation.

### Événements consommés

`geoleaf:profile:loaded` (amorçage, à chaque boot), `geoleaf:map:ready` (pont cartographique sur
toute carte qui devient prête, et repli d'amorçage), `geoleaf:basemap:change` (réinstallation du
pont).

### Stockage écrit

| Emplacement                                             | Contenu                                                                                                                                                                                                               |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base indexée `geoleaf-connector`, magasin `auth-tokens` | Jeton et date d'expiration, par `baseUrl` — sous `"pair"`, le jeton de **renouvellement**, son échéance, l'identifiant de sa session et, le temps d'un envoi, sa marque (`presentedAt`) ; **jamais** le jeton d'accès |
| Cache mémoire                                           | Le jeton d'accès, pour la lecture **synchrone** — sous `"pair"`, son seul lieu                                                                                                                                        |

**Jamais d'identifiants**, jamais de mot de passe, et le jeton n'est jamais journalisé.

### Le contrat « pair »

_Ajouté en 1.5.0, sur une demande aval : un serveur au contrat OAuth 2 courant ne pouvait pas se
brancher sur le mode `auth` — la connexion échouait sur « missing token or expiresIn », et le
renouvellement visait une route `…/refresh` qui n'existait pas. Le consommateur avait écrit son
propre client et son propre écran, et n'utilisait le connector qu'en mode `getToken`._

**Le contrat par défaut reste le défaut**, inchangé, et ses suites passent sans retouche.
`_renewalFor` (`connector-api.ts`) choisit le renouvellement selon `auth.contract` ; le magasin
(`token-store.ts`) reste celui des deux, avec sa déduplication, sa pause après panne, sa suspension
et son refus retenu (CN-40, CN-44). Ce qui change tient à une seule règle : **le jeton de renouvellement est à
usage unique**. D'où les cinq règles de `pair-session.ts` — un verrou par appareil, le jeton relu
sous le verrou, marqué avant de partir, rien d'envoyé sans savoir le serveur joignable, le neuf écrit
avant tout — et le jeton d'accès hors de toute persistance, qui fait qu'un rechargement renouvelle
avant d'envoyer quoi que ce soit.

🛑 **Ce que coûte la troisième règle, et pourquoi elle est choisie.** Une réponse perdue après l'envoi
FINIT la session sur cet appareil. L'alternative — représenter le jeton — est payée par tous les
appareils de l'utilisateur, le jour où le serveur prend le rejeu pour un vol. Deux réglages
l'adoucissent, et tous deux disent un fait du SERVEUR : la sonde (CN-56), et `reuseInterval`.
⚠️ Avec `reuseInterval` à 0, recharger la page pendant un renouvellement met fin à la session.
C'est la page NEUVE qui le dit (`auth-error`, motif `responseLost`) : la page qui part ne conclut
rien (`pagehide`, puis 100 ms avant de conclure une réponse perdue, `_isLeaving`). Sous WebKit,
l'annulation de la requête en vol précède `pagehide`, et jusqu'à la 1.6.2 la page qui partait
finissait la session et l'annonçait à personne ; la page neuve ne disait rien.

⚠️ **La comparaison à quoi un verdict s'applique change d'objet.** Sous `"pair"`, ce que
`declareSessionDead` et le refus retenu comparent est le jeton de **renouvellement** présenté
(`_storedToken`), pas le jeton d'accès — c'est lui qui identifie la session. Et ce qui s'enregistre
ou s'efface (`savePair`, `endPairRecord`) se compare à la BASE, jamais à la mémoire : le miroir peut
la devancer, et la session ne serait alors jamais effacée, ni sa fin annoncée.

⚠️ **La fermeture de la fenêtre montée se dit par un rappel, pas par un événement.** Un événement
`geoleaf:` neuf se type dans la carte du **core** (EM-01) : le lot aurait touché le core et lié la
publication du connector à la sienne. `onDismiss` se passe au même endroit que `mount`, et
l'hôte qui fournit l'élément y fournit la fermeture.

---

## Décisions de conception

| Décision                                                                                | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Alternative écartée                                           |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Remplacer `window.fetch` plutôt qu'envelopper les appels**                            | Le core charge des données sans connaître ce plugin. Envelopper appel par appel supposerait de tous les connaître, et laisserait passer tout ce qui est ajouté ensuite                                                                                                                                                                                                                                                                                                                                      | Un client HTTP dédié que l'application devrait utiliser       |
| **Capturer le `fetch` d'origine à l'IMPORT**                                            | Si un autre intercepteur s'installe entre le chargement et la configuration, le capturer plus tard le mettrait dans la chaîne — et le désinstaller casserait l'autre                                                                                                                                                                                                                                                                                                                                        | Capturer à `configure()`                                      |
| **Trois chemins d'injection, pas un**                                                   | Le remplacement de `fetch` ne voit **ni** l'ouvrier web **ni** le moteur de tuiles. Ne couvrir que lui produirait deux trous silencieux, visibles seulement en 401 par tuile                                                                                                                                                                                                                                                                                                                                | Ne remplacer que `fetch`                                      |
| **Cache mémoire préchauffé à la configuration**                                         | Les deux chemins non-`fetch` étaient **synchrones** ; la base indexée ne l'est pas. Sans préchauffage, la première tuile part sans en-tête. Toujours le chemin du mode `auth`                                                                                                                                                                                                                                                                                                                               | Lire la base indexée à la demande                             |
| **Seul un refus termine une session**                                                   | Une panne du point de renouvellement n'est pas une réponse sur le jeton ; l'effacer déconnectait le terminal pour une minute d'indisponibilité                                                                                                                                                                                                                                                                                                                                                              | Effacer sur tout échec du renouvellement                      |
| **« Illisible » s'entend en transit**                                                   | Sous HTTPS, un 2xx inexploitable vient du serveur ou de son proxy : une configuration fausse, que l'attente ne répare pas — la garder verrouillerait l'appareil sans fenêtre                                                                                                                                                                                                                                                                                                                                | Tenir tout corps illisible pour passager                      |
| **Relance aux moments que le cœur n'écoute plus**                                       | Pendant l'arrêt du drain, `online`, le premier plan et les mises en file n'avaient personne ; les reprendre suffit, sans intervalle à inventer                                                                                                                                                                                                                                                                                                                                                              | Un minuteur de relance                                        |
| **Un jeton renouvelé refusé aussitôt suspend le renouvellement, sans clore la session** | Un serveur qui renouvelle puis refuse ce qu'il émet — clé de signature désynchronisée entre deux nœuds, audience fausse — faisait boucler la reprise de la file, sans borne, dès qu'une remise en file lente lui faisait ouvrir une passe. Clore la session serait dur pour un serveur à moitié mal configuré, où certains nœuds acceptent le jeton : elle est gardée, et le renouvellement suspendu une durée d'échange, comme en panne                                                                    | Clore la session au premier jeton renouvelé refusé            |
| **Une promesse seulement à qui l'annonce**                                              | MapLibre < 5.21 prend la valeur rendue pour la requête ; un core ancien la passerait à `postMessage`. Le jeton synchrone, lui, atteint tous les chemins                                                                                                                                                                                                                                                                                                                                                     | Toujours rendre une promesse                                  |
| **Un verdict ne s'applique qu'au jeton présenté**                                       | Un renouvellement en vol pendant une déconnexion ressusciterait la session ; un refus pendant une connexion effacerait le jeton neuf                                                                                                                                                                                                                                                                                                                                                                        | Écrire ou effacer sans condition                              |
| **Le crochet d'ouvrier vit sur l'objet global**                                         | C'est le seul moyen de faire traverser la politique d'authentification jusque dans un ouvrier **sans que le core importe le plugin**                                                                                                                                                                                                                                                                                                                                                                        | Un import du plugin par le core — interdit par l'architecture |
| **L'état vit avec ses lecteurs, pas dans la façade**                                    | La configuration courante est lue par trois choses à trois instants : l'ouverture de la fenêtre, le crochet d'ouvrier et le contrôle de santé. Séparer l'écrivain de l'un d'eux produit une panne **silencieuse**                                                                                                                                                                                                                                                                                           | Tenir l'état dans `entry.ts`                                  |
| **Un `public-api.ts` existe pour ENTRER dans la gate**                                  | La gate de pureté des façades énumère ses sujets par existence de fichier ; un paquet sans ce fichier lui échappe. Le créer est le geste qui rend le plugin contrôlable                                                                                                                                                                                                                                                                                                                                     | Continuer à monter le namespace par un objet dans l'entrée    |
| **Réinstallation sur changement de fond de carte**                                      | Changer de style remplace la carte native, et avec elle le crochet de transformation. Sans réinstallation, les tuiles du nouveau fond partiraient sans en-tête                                                                                                                                                                                                                                                                                                                                              | Poser le crochet une seule fois                               |
| **Absence de jeton sans interface : échec franc**                                       | Une application qui croit être authentifiée et ne l'est pas produit des erreurs partout, loin de la cause. Échouer à la configuration nomme le problème là où il est                                                                                                                                                                                                                                                                                                                                        | Continuer sans jeton et laisser les 401 arriver               |
| **Variante d'icône corrigée en silence**                                                | Une icône inconnue n'est ni une question de sécurité ni une erreur de configuration grave. Refuser toute la configuration pour cela serait disproportionné                                                                                                                                                                                                                                                                                                                                                  | Jeter, ou avertir                                             |
| **HTTPS toléré sur le développement local seulement**                                   | Un développement local sur `http://` doit rester possible ; une mise en production sur du non chiffré transporterait le jeton en clair. La liste ne tolère donc qu'un nom qu'AUCUN hôte de production ne peut porter : ceux que les navigateurs tiennent eux-mêmes pour des contextes sécurisés, et `.test`, réservé aux tests et jamais délégué dans le DNS public (élargie en 1.3.2). Depuis la 1.4.0 l'hôte jugé est celui que l'URL VISE, pas celui de la page : la règle protège le secret là où il va | Imposer HTTPS partout                                         |
| **Le mot de passe est effacé après usage**                                              | Une chaîne laissée en mémoire est lisible dans un cliché de tas. L'effacement ne coûte rien et retire une surface                                                                                                                                                                                                                                                                                                                                                                                           | Laisser le ramasse-miettes s'en charger                       |
| **Zéro `innerHTML` dans les surfaces de saisie**                                        | Une fenêtre d'authentification est la dernière surface où accepter du HTML interprété. La construction nœud par nœud rend l'injection structurellement impossible                                                                                                                                                                                                                                                                                                                                           | Un gabarit HTML                                               |
| **Renouvellement proactif et non bloquant**                                             | Renouveler au moment d'une requête ajoute la latence de l'authentification à celle de la donnée. Le faire en avance la rend invisible                                                                                                                                                                                                                                                                                                                                                                       | Renouveler à la première expiration constatée                 |
| **Une seule promesse de renouvellement par URL de base**                                | Sans cela, une salve de requêtes sur une expiration déclencherait autant d'authentifications concurrentes                                                                                                                                                                                                                                                                                                                                                                                                   | Un renouvellement par appelant                                |
| **L'amorçage écoute `profile:loaded`, pas `config:loaded`**                             | Le drapeau vit dans le profil, chargé **après** la configuration. Écouter le mauvais événement lirait une valeur qui n'existe pas encore                                                                                                                                                                                                                                                                                                                                                                    | Écouter le chargement de configuration                        |
| **Trois déclencheurs d'amorçage, avec verrou**                                          | Le script peut être chargé avant, entre ou après les deux événements. Trois entrées et un verrou couvrent les trois cas sans jamais amorcer deux fois                                                                                                                                                                                                                                                                                                                                                       | Un seul déclencheur                                           |
| **L'observateur de mutations abandonne après un délai**                                 | Une page hôte peut ne jamais construire les conteneurs attendus. Un observateur éternel serait une fuite proportionnelle à la durée de la session                                                                                                                                                                                                                                                                                                                                                           | Observer indéfiniment                                         |
| **`createConnector` conservé sans consommateur interne**                                | Il est publié par les types du paquet et documenté pour l'intégrateur : le retirer serait une **purge d'API publique**, pas un nettoyage                                                                                                                                                                                                                                                                                                                                                                    | Le supprimer comme code mort                                  |

---

## Dépendances et frontières

### Conformité au contrat gelé

```bash
node scripts/verify-plugin-contract.cjs --plugin=connector
```

### Dépendances

**Aucune dépendance externe** : le core est la seule dépendance interne, déclarée en
`peerDependencies` (bascule du 25/08/2026 — un conflit de version échoue bruyamment à
l'installation au lieu d'installer deux copies du core en silence), et il n'est pas empaqueté. La persistance est écrite à la main sur la base indexée du navigateur — pas de
bibliothèque d'encapsulation.

Les utilitaires partagés viennent de `@geoleaf/host-runtime`, le socle commun aux plugins — et la
liste a cessé d'être anecdotique : elle porte désormais la **garde d'origine** commune aux trois
chemins d'injection (`isSameOrigin`), la **borne de temps** des appels d'authentification
(`fetchWithTimeout`), l'**injection de feuille sûre sous CSP** (`adoptStylesheet`) et la résolution
de libellés (`tLabel`), en plus de `bearer` et `jsonHeaders`. ⚠️ **Trois propriétés de sécurité de ce
plugin vivent donc dans un AUTRE paquet** : les y modifier se relit comme du code de sécurité ici.
La liste exacte se dérive, elle ne se recopie pas :

```bash
grep -rn "@geoleaf/host-runtime" packages/plugins/connector/src/
```

### Frontières

- **Zéro import de `@geoleaf/core`.** Il passe par l'objet global, et chaque accès tolère son
  absence : le profil actif (`GeoLeaf.Config.getActiveProfile()`), la carte
  (`GeoLeaf.Core.getMap().getNativeMap()`), le crochet d'ouvrier, les deux gestes publics de la
  reprise de file (`GeoLeaf.Storage.requeueAll` puis `pushOutbox`, CN-32), l'inscription du lecteur
  de session (`GeoLeaf.Sync.registerSessionReader`, CN-41), plus l'enregistrement au registre des
  plugins et des dictionnaires. Ce paragraphe en a compté « trois » : la reprise de file n'y était
  déjà plus. La liste exacte se dérive, elle ne se compte pas ici :

    ```bash
    grep -rn "GeoLeaf" packages/plugins/connector/src --include=*.ts | grep -v __tests__
    ```

- **Aucune référence à un autre plugin dans les sources** — c'est la moitié gatée de la règle,
  vérifiée par `scripts/verify-core-standalone.cjs`.

⚠️ **La direction inverse EST gatée à présent, contrairement à ce que dit le CDC source.** Celui-ci
signale à deux endroits que « core ⊄ connector » repose sur la revue et non sur un automatisme.
Mesuré : l'expression de la gate couvre `@geoleaf-plugins` **en entier**, donc
`@geoleaf-plugins/connector` avec. Le trou décrit datait du nom de paquet précédent ; il est refermé
par l'élargissement de l'expression, pas par un geste visant ce plugin.

```bash
grep -n "PLUGIN_REF_RE" scripts/verify-core-standalone.cjs
```

### Une frontière de sécurité, pas seulement d'architecture

Ce plugin manipule un jeton d'authentification et remplace une fonction globale du navigateur. Deux
conséquences pratiques :

- **Toute modification de `fetch-interceptor.ts`, `token-store.ts` ou `auth-client.ts` se relit
  comme du code de sécurité**, pas comme du code de plomberie.
- **La règle « jamais d'`innerHTML` » n'a pas d'exception ici**, y compris pour du contenu qui
  semble statique : la fenêtre de connexion est la surface où une injection coûterait le plus.

---

## Écarts au CDC source

Le CDC `CDC_plugin-connector.md` a été **consommé** en écrivant cette fiche. ⚠️ **Il n'a PAS été
retiré du dossier de tri** — même motif que les CDC précédents, tracé au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                                                                                | Ce que dit le code                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §11 — `configure`, `openLoginModal` et `createConnector` situés dans `entry.ts`, avec leurs plages de lignes | **Les trois ont déménagé** dans `connector-api.ts`, et pour un motif structurel : faire entrer le paquet dans la gate de pureté des façades. Les plages de lignes ne désignent plus rien                                                            |
| §23 et §25 — « la direction core ⊄ connector n'est **pas** gatée, revue manuelle »                           | **Périmé** : l'expression de `scripts/verify-core-standalone.cjs` couvre `@geoleaf-plugins` en entier. Le trou décrit visait l'ancien nom de paquet                                                                                                 |
| §24 — les six événements                                                                                     | ✅ **Vérifiés exacts**, y compris les deux annulables                                                                                                                                                                                               |
| §25 — les huit mitigations de sécurité                                                                       | ✅ **Vérifiées exactes** sur les points lisibles dans le code : effacement du mot de passe, HTTPS en production, zéro `innerHTML`, feuille par `textContent`, jeton non journalisé, avertissement sur jeton non conforme, observateur qui abandonne |
| §26 — chemin sans interception « à coût nul »                                                                | ✅ **Exact** — une comparaison de préfixe, puis passage direct au `fetch` d'origine                                                                                                                                                                 |
| Manifeste — `optional: ["storage", "addpoi"]`                                                                | ⚠️ `storage` **ne désigne plus aucun plugin**. Le CDC ne pouvait pas le savoir : le renommage est postérieur. Constat versé                                                                                                                         |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le positionnement produit et les
publics visés, le parcours utilisateur du premier démarrage, le motif du mode « interface seule »,
les formats géospatiaux visés par le routage, la stratégie de résolution en trois temps du pont
cartographique, et les alternatives écartées de la table §Décisions.
