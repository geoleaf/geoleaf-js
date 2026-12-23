---
type: spec-plugin
title: realtime-layer — les couches qui se mettent à jour toutes seules
plugin_id: realtime-layer
package: "@geoleaf-plugins/realtime-layer"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: fc9fa171e
date: 23 décembre 2026
---

# realtime-layer — les couches qui se mettent à jour toutes seules

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/realtime-layer` ·
**Code :** `packages/plugins/realtime-layer/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (contre-recette des profils de démonstration).** `fc9fa171e` : flux suspendu couche éteinte, reprise immédiate (RT-27) ; `syncLayer` remplace l'ancien nom (RT-26). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (découpage du bundle, realtime-layer 1.0.15).** `b243c5972` : le journal du greffon (`src/log.ts`) part dans le chunk partagé `runtime`. Laissé sans affectation, il suivait le décodeur GTFS-RT dans son chunk, et l'entrée — qui journalise aussi — importait alors tout le décodeur au démarrage. Le code du greffon ne change pas. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (réunion de deux lignes de travail).** `0ded85168` réunit dans le sujet deux séries de changements menées à part, chacune décrite par son paragraphe ci-dessous ; aucune ne défait l'autre. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre** — realtime-layer 1.0.15. `724e3e9f8` : une couche `data.realtime.enabled` chargée après le démarrage lance son flux, à `geoleaf:layer:toggle` et à `geoleaf:theme:applied` ; le flux d'une couche sortie du magasin est arrêté (RT-26, §Événements). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre** — realtime-layer 1.0.14. `c1ce873cd` ne touche du paquet que sa version : il embarque `@geoleaf/host-runtime` 1.4.0, qui gagne le panneau bas, sans l'appeler. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 10/12/2026 couvre** — realtime-layer 1.0.12. `f59ffa03d` ne touche du paquet que sa version : il embarque `@geoleaf/host-runtime`, dont le piège de focus ne répond plus que pour la fenêtre du dessus — Échap, sur une fenêtre ouverte au-dessus d'une autre, ne ferme qu'elle. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 09/12/2026 couvre** — realtime-layer 1.0.11. `6066248ed` ne touche qu'un test : `realtime-runtime.test.ts` attend l'import différé de l'annonce des entités périmées (`vi.dynamicImportSettled()`), qui survivait au fichier sous charge. Aucun source ni comportement changé ; relu et inchangé : tout le reste.

> ⚠️ **Ce que l'estampille du 05/12/2026 couvre** — realtime-layer 1.0.10 au `package.json`, sans bump. `0a7677c50` : les entités devenues périmées sont dites par la région polie de la page (RT-25), premier dossier `lang/` du paquet ; `6e1d080e3` : la fenêtre d'une minute tenue par le module ; `d123ac0f1` : host-runtime dans un chunk haché ; `_stale` documenté comme une propriété lisible (RT-17). Relu et inchangé : le reste. `077155e76` : égalité des clés des six dictionnaires gardée par `lang-parity.test.ts` ; aucun source touché.

> ⚠️ **Ce que l'estampille du 01/10/2026 couvre** — realtime-layer 1.0.7. `711ee88bd` ne touche
> aucun source : `gtfs-realtime-bindings` passe en `devDependencies` (§Dépendances, ligne réécrite
> avec son commit). Les fichiers publiés sont inchangés. Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ✅ **Les deux lignes du registre qui traversaient ce plugin sont soldées**, et la fiche les nomme
> à leur place plutôt qu'en préambule : les tests GTFS-RT de bout en bout ont été **réarmés le
> 19/08/2026** sur une fixture protobuf forgée dans le spec — le décodage protobuf a de nouveau une
> couverture navigateur —, et `PollingSource.stop()` **annule désormais la requête en vol** depuis
> le 17/08/2026, avec sa garde dédiée.

---

## Périmètre

### Ce que le plugin fait

Il fait vivre une couche GeoJSON déjà chargée : il ouvre une **source** (scrutation HTTP, WebSocket
ou flux d'événements serveur), **décode** ce qui arrive, et **applique** les mises à jour sur la
couche par l'API publique du core. Il gère aussi la **péremption** des entités qui cessent d'être
rafraîchies.

### Ce qu'il ne fait pas

- **Il ne charge pas la couche.** La géométrie doit préexister : le plugin ne fait que la mettre à
  jour. C'est particulièrement contraignant pour GTFS-RT, dont le flux ne porte **aucune
  coordonnée**.
- **Il n'a aucune configuration globale.** Tout se déclare **par couche**, sous `data.realtime` —
  domaine de la donnée, donc du core. **Aucun code ne lit de clé `realtimeLayer`** : le plugin n'a
  aucun accesseur de configuration. ⚠️ La forme absolue « nulle part » serait fausse — un schéma
  de profil DÉCLARE encore la clé, permissive et sans lecteur : un bloc `realtimeLayer` par couche
  dans `profiles/schemas/layer-config.schema.json`, dont la description dit qu'il n'est lu par rien
  et n'est gardé que pour ne refuser aucune couche qui le porte. Le bloc `modules.realtimeLayer` de
  `profile.schema.json`, lui, est retiré depuis le 28/09/2026 (`PC-15` refuse un bloc sans lecteur).
  **Aucun profil ne renseigne la clé**, et c'est ce qui se mesure.
- **Il ne parle jamais au moteur cartographique.** Toutes les écritures passent par
  `GeoLeaf.GeoJSON.*` ; aucun accès aux internes du core.
- **Il ne gère pas la reconnexion des flux d'événements serveur** — c'est le navigateur qui le fait,
  et l'intégrateur n'a pas la main sur le délai.
- **Il n'ouvre aucune connexion WebSocket lui-même** : il s'abonne à un canal du plugin
  [`websocket`](CDC_websocket.md), qui possède la connexion.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                            |
| ------------ | --------------------------------- |
| `name`       | `realtime-layer`                  |
| `label`      | `GeoLeaf Realtime Layer`          |
| `requires`   | `[]`                              |
| `optional`   | `["websocket"]`                   |
| `namespace`  | `GeoLeaf.RealtimeLayer`           |
| `paquet npm` | `@geoleaf-plugins/realtime-layer` |

⚠️ **`optional: ["websocket"]` n'est pas décoratif** : c'est la seule déclaration formelle du fait
qu'une couche `source: "websocket"` ne fonctionne pas sans l'autre plugin. Il n'y a **pas** de
vérification à l'exécution qui bloquerait le démarrage — la source journalise une erreur explicite
et **ne démarre pas**, les autres couches continuant normalement.

🛑 **Le greffon n'écrit plus la console lui-même (1.0.15)** — `src/log.ts`. L'adresse d'un flux
porte souvent sa clé (requête, segment de chemin, identifiants), et une source en panne journalise
à chaque interrogation. Ses lignes passent par `GeoLeaf.Log` quand il existe : elles suivent le
niveau du journal de l'hôte (sous `error`, ses avertissements ne s'affichent plus), y sont
rédigées et entrent dans l'enregistrement que lit le support. Sans journal d'hôte, elles vont à la
console — une condition qu'un intégrateur doit voir pour câbler un flux ne reste pas muette. Sur
les deux chemins, toute adresse est réduite à son origine et son chemin (`describeAddress`) : ni
requête, ni fragment, ni identifiants, et le segment qui suit un segment nommant une clé est
remplacé ; une erreur y devient « nom : message ».

⚠️ **Le `label` est un vrai nom lisible ici**, contrairement à celui de
[`geocoding`](CDC_geocoding.md) relevé au registre.

### Les étapes d'`entry.ts`

`entry.ts` est court — cinq gestes, pas les six du plugin d'interface complet :

| Étape                 | Ce qu'elle fait ici                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ré-exports de types   | `IDecoder`, `DecodedUpdate`, `IRealtimeSource`, `StaleActionHandler` — les **points d'extension**                                                                               |
| Montage du namespace  | `GeoLeaf.RealtimeLayer = buildPublicApi()`                                                                                                                                      |
| Auto-enregistrement   | Le manifeste ci-dessus, avec un `healthCheck` qui vérifie la présence du namespace                                                                                              |
| Démontage (1.0.6)     | `registerPluginModule({ id, destroy })` sur les deux chemins de chargement (1.0.8) : `stopAll()`                                                                                |
| Démarrage automatique | Écoute `geoleaf:app:ready` → balaye le profil et démarre les couches déclarées ; puis `geoleaf:layer:toggle` et `geoleaf:theme:applied`, pour une couche chargée après (1.0.15) |

**Ni CSS, ni créneau de barre d'outils, ni action** : ce plugin n'a aucune interface visible. Ses
dictionnaires (`lang/`, six langues) ne sont **pas** une étape d'`entry.ts` : le chunk
`stale-announce.ts` les enregistre (`I18n.registerDict("realtime-layer", …)`) à son chargement,
c'est-à-dire à la première entité périmée (RT-25).

⚠️ **Le démontage passe par le registre de modules du core** (1.0.6). `GeoLeaf.mount()` démonte
l'application en détruisant ce registre : le module que le plugin y inscrit arrête alors toutes les
sources. Avant, rien ne les arrêtait — elles sondaient encore après `unmount()`, et le démarrage
automatique en lançait un second jeu au montage suivant (mesuré par l'E2E `71-mount-remount`, un
écouteur `visibilitychange` de plus par cycle).

**Le module s'inscrit sur les DEUX chemins de chargement depuis la 1.0.8**, par
`registerPluginModule` (`@geoleaf/host-runtime`). Jusque-là il ne s'inscrivait qu'avant le premier
boot, sous `isInitialized() !== true` : chargé plus tard — un hôte qui évalue le bundle à la demande
—, le plugin n'était pas arrêté par un démontage. Mesuré en navigateur, préchargement vidé et bundle
évalué une fois l'application montée, intervalle ramené à deux secondes : quatre requêtes du flux en
neuf secondes APRÈS `unmount()`, pour une couche qui n'existait plus, et neuf après le `mount()`
suivant — un second jeu de sources. Après le correctif : zéro, puis quatre.
⚠️ Le chemin tardif n'existe pas tel que livré : `beforeBoot` précharge ce plugin dès que le profil
déclare une couche temps réel. ⚠️ Un module inscrit après `init()` est démonté par un core ≥ 3.14.2 ;
sur un core sans `GeoLeaf.mount()`, rien n'est inscrit — rien n'y démonte une application.

⚠️ **L'ordre de chargement des scripts est porteur** : le core, puis `websocket` s'il y a des
couches qui en dépendent, puis ce plugin, puis les extensions qui enregistrent leurs décodeurs, puis
`GeoLeaf.boot()`. Un décodeur enregistré **après** le boot n'est pas vu par le balayage initial.

---

## Fonctionnalités

| ID    | Fonctionnalité                                      | Entrée                                                                                                                                                                                                               | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Code                                                                 |
| ----- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| RT-01 | Démarrage automatique au profil                     | `geoleaf:app:ready`                                                                                                                                                                                                  | Toute couche portant `data.realtime.enabled: true` démarre ; les autres sont ignorées **sans bruit**, sauf un `enabled` non booléen, dit en console (1.0.9) — par l'application livrée aussi (`init.js`), qui ne charge pas le greffon pour ce bloc. Rejoué, le balayage n'ouvre pas de seconde source pour une couche qui tourne déjà (1.0.15)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `entry.ts`, `realtime-runtime.ts` → `bootFromProfile`                |
| RT-02 | Deux emplacements de configuration acceptés         | `config.data.realtime` ou `config.realtime`                                                                                                                                                                          | Le canonique gagne ; la forme plate reste acceptée pour les tests et les configurations anciennes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `realtime-runtime.ts` → `_extractRealtime`                           |
| RT-03 | Validation qui **jette avec le nom de couche**      | Bloc `data.realtime` malformé                                                                                                                                                                                        | La couche est sautée, un message nommant la couche et la clé fautive est journalisé — les autres couches démarrent                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `config.ts` → `validateRealtimeConfig`                               |
| RT-04 | Résolution des URL relatives au profil              | `url: "data/…"`                                                                                                                                                                                                      | Résolue contre le chemin de base des profils — sinon elle serait résolue contre la page et échouerait en déploiement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `url-resolver.ts`, `realtime-runtime.ts`                             |
| RT-05 | Scrutation HTTP                                     | `source: "polling"`                                                                                                                                                                                                  | Requête **immédiate** au démarrage, puis toutes les `intervalMs`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `sources/polling-source.ts`                                          |
| RT-06 | Scrutation suspendue en arrière-plan                | Onglet masqué                                                                                                                                                                                                        | Le minuteur saute ses tours tant que l'onglet est caché — seul le démarrage interroge même caché ; **une requête immédiate** au retour au premier plan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `sources/polling-source.ts`                                          |
| RT-07 | URL de repli, servie **une fois par panne**         | `fallbackUrl` déclarée, primaire en échec                                                                                                                                                                            | L'instantané statique est émis **une seule fois** ; la scrutation continue sur la primaire et y revient au premier succès                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `sources/polling-source.ts`                                          |
| RT-08 | Flux d'événements serveur                           | `source: "sse"`                                                                                                                                                                                                      | `EventSource` natif ; la reconnexion est celle du navigateur. Environnement sans `EventSource` → erreur explicite, pas de crash                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `sources/sse-source.ts`                                              |
| RT-09 | Abonnement WebSocket                                | `source: "websocket"`, `channel`                                                                                                                                                                                     | `GeoLeaf.Ws.subscribe(channel, …)`. Plugin absent → **erreur explicite nommant la cause**, et la couche ne démarre pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `sources/websocket-source.ts`                                        |
| RT-10 | Décodage GeoJSON                                    | Collection, tableau ou entité unique                                                                                                                                                                                 | Normalisés en une liste de mises à jour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `decoders/json-decoder.ts`                                           |
| RT-11 | Décodage GTFS-RT, **chargé à la demande**           | `decoder: "gtfs-rt"`                                                                                                                                                                                                 | Le décodeur et son graphe protobuf sont chargés par `import()` dynamique, **au premier usage**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `realtime-runtime.ts` → `_loadGtfsRtDecoder`                         |
| RT-12 | Décodeur inconnu signalé                            | `decoder: "maison"` sans enregistrement                                                                                                                                                                              | Message nommant la couche, le décodeur et **le geste à faire** — la couche ne démarre pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `realtime-runtime.ts` → `_startEntry`                                |
| RT-13 | Trois modes d'application                           | `updateMode`                                                                                                                                                                                                         | `replace` remplace la collection · `upsert` ajoute ou met à jour · `merge` ne fusionne que les propriétés                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `layer-updater.ts`                                                   |
| RT-14 | Écriture par l'API publique **seule**               | Toute mise à jour                                                                                                                                                                                                    | `GeoLeaf.GeoJSON.getLayerData` / `updateLayerData` — aucun accès aux internes du core                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `layer-updater.ts`                                                   |
| RT-15 | Redirection vers une autre couche                   | `mapping.targetLayerId`                                                                                                                                                                                              | Les entités atterrissent sur la couche cible, pas sur celle qui porte la configuration                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `config.ts` → `resolveTargetLayerId`                                 |
| RT-16 | Suivi de fraîcheur                                  | `staleTimeoutMs` déclaré                                                                                                                                                                                             | Vérification périodique ; une entité non rafraîchie subit l'action configurée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `stale-tracking.ts`                                                  |
| RT-17 | Deux actions de péremption intégrées                | `staleAction`                                                                                                                                                                                                        | `remove` retire l'entité · `dim` lui pose `_stale: true`, fusionné dans ses propriétés : une propriété que l'intégrateur **peut lire** — une règle de style sur ce champ (sans elle, rien ne change à l'écran), et le champ déclaré parmi ceux de la fiche d'information pour qu'il s'y lise                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `stale-tracking.ts`                                                  |
| RT-18 | Identité d'entité résolue **au même endroit**       | `idField`, sinon `feature.id`, puis `id`, `_id`, `_realtimeId`                                                                                                                                                       | L'écriture et l'éviction utilisent le **même** résolveur, dans le même ordre ; le décodeur JSON lit aussi `idField` d'abord (1.0.10 : il l'ignorait, et des entités sans `id` fusionnaient)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `feature-index.ts`                                                   |
| RT-19 | `replace` ne touche pas le suivi                    | `updateMode: "replace"`                                                                                                                                                                                              | Aucun horodatage par entité — le remplacement complet rend le suivi par entité sans objet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `layer-updater.ts`                                                   |
| RT-20 | Arrêt par couche et arrêt global                    | `stop(layerId)` / `stopAll()`                                                                                                                                                                                        | La source s'arrête et le suivi de fraîcheur est relâché **sous la clé de la couche cible**. Un flux suspendu parce que sa couche est éteinte (RT-27) est oublié du même geste : `stop()` puis rallumer la couche ne le relance pas, et `stopAll()` oublie tous les flux suspendus                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `realtime-runtime.ts`                                                |
| RT-21 | État interrogeable                                  | `getStatus(layerId)`                                                                                                                                                                                                 | `{ active, source, lastUpdateAt, staleCount }` — `{ active: false, source: "none" }` pour une couche inactive, y compris quand sa source n'a pas pu s'ouvrir (1.0.9)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `realtime-runtime.ts` → `getStatus`                                  |
| RT-22 | Décodeur tiers                                      | `registerDecoder(nom, décodeur)`                                                                                                                                                                                     | Le nom devient utilisable dans `data.realtime.decoder` — **avant le boot**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `realtime-runtime.ts`                                                |
| RT-23 | Action de péremption tierce                         | `registerStaleAction(nom, gestionnaire)`                                                                                                                                                                             | Le nom devient utilisable dans `staleAction`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `stale-tracking.ts`                                                  |
| RT-24 | Démarrage manuel                                    | `start(layerId)` sur une couche `enabled: false`                                                                                                                                                                     | Démarre à la demande ; **sans effet** si la couche tourne déjà                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `realtime-runtime.ts` → `start`                                      |
| RT-25 | Entités périmées **dites**, pas seulement dessinées | Une vérification de fraîcheur (toutes les 10 s) où des entités d'une couche deviennent périmées, quelle que soit l'action                                                                                            | Au plus une phrase par couche et par minute, dans la région polie de la page : `announce(texte, { key: "realtime:stale:<couche>" })`, texte de la clé `realtime-layer.stale.announce` (« {layer} : {count} entité(s) sans mise à jour récente »), `{layer}` étant le `label` de la couche au profil actif, à défaut son identifiant. Les entités devenues périmées pendant la minute sont retenues et dites ensemble, en un seul compte, quand elle est passée. ⚠️ La fenêtre est tenue par le module (`src/stale-announce.ts`) et non par le `throttleMs` de l'annonceur : la région retire une phrase après 7 s, et la fenêtre de l'annonceur part avec elle — confiée à lui, la couche parlait à chaque vérification. La phrase et ses dictionnaires forment un chunk chargé par `import()` à la première entité périmée                                                                                                                                       | `stale-tracking.ts` → `_sayStale`, `stale-announce.ts`               |
| RT-26 | Couche chargée après le démarrage (1.0.15)          | `geoleaf:layer:toggle` (la couche nommée) ; `geoleaf:theme:applied` (toutes les couches chargées) — après le balayage du démarrage seulement                                                                         | Le balayage du démarrage ne voit que les couches chargées à ce moment : une couche d'un autre thème, ou allumée plus tard, gardait son instantané et son flux ne partait jamais. Elle démarre à son chargement si elle porte `enabled: true` et qu'elle est allumée (RT-27 pour une couche éteinte) — la bascule de visibilité nomme une couche qui est dans le magasin, la fin d'un changement de thème couvre une couche chargée déjà visible, qu'aucune bascule n'annonce. Une couche n'est regardée qu'**une fois** par balayage de démarrage : un flux arrêté à la main (`stop()`) n'est pas relancé par la bascule suivante, et une configuration refusée n'est pas redite à chaque bascule. Le flux d'une couche **sortie du magasin** est arrêté — à la fin d'un changement de thème, ou par le flux lui-même à sa prochaine réponse — et repart quand la couche est rechargée. Un flux arrêté pendant le chargement du décodeur GTFS-RT n'est pas ouvert | `entry.ts` ; `realtime-runtime.ts` → `syncLayer`, `syncLoadedLayers` |
| RT-27 | Couche éteinte : flux suspendu                      | `geoleaf:layer:toggle` (la couche nommée) ; `geoleaf:theme:applied` (toutes les couches chargées) — l'interrupteur de la couche (`visible` de `GeoLeaf.GeoJSON.getAllLayers()`), pas ce qu'une plage de zoom dessine | Une couche éteinte — par l'utilisateur, ou par un thème qui ne la porte pas — reste dans le magasin : rien d'autre n'arrêtait son flux, qui interrogeait pour une couche que personne ne voit. Son flux en marche (ou en cours de démarrage) est **arrêté et retenu** ; quand la couche est rallumée, il **repart par une requête immédiate**. Une couche chargée éteinte ne démarre pas : elle passe par le démarrage automatique de RT-26 quand elle est allumée. Un flux arrêté à la main n'est pas retenu, il reste arrêté. Un cœur qui ne rend pas `visible` laisse toutes les couches au démarrage automatique                                                                                                                                                                                                                                                                                                                                              | `entry.ts` ; `realtime-runtime.ts` → `syncLayer`, `syncLoadedLayers` |

Les tests qui couvrent ces lignes : `packages/plugins/realtime-layer/src/__tests__/` — l'emplacement
canonique imposé par le contrat de plugin. Le décompte se mesure :

```bash
ls packages/plugins/realtime-layer/src/__tests__/ | wc -l
```

✅ **Le trou de couverture nommé ici est refermé — partiellement, et le partage est écrit sur
place.** Les scénarios GTFS-RT de bout en bout d'`e2e/08-realtime.spec.js` ont été désactivés un
mois faute de cible, le profil de démonstration qui les portait ayant été retiré et **aucun profil
livré ne portant de flux GTFS-RT** — refus qui tient toujours, tout profil non préfixé d'un `_`
partant dans les variantes déployées. **Deux des trois sont réarmés depuis le 19/08/2026** : ils
re-déclarent **en vol** le bloc temps réel d'une couche du bundle servi et lui servent un protobuf
forgé en mémoire, de sorte que le décodeur **embarqué** est exercé dans un vrai navigateur.

🛑 **Le troisième ne l'est délibérément pas, et le refus est l'énoncé.** Son sujet était le fichier
de configuration du profil retiré ; le rejouer sur la fixture — écrite trois fonctions plus haut
dans le même spec — n'attesterait que de la fixture. Le motif est écrit dans le spec, à la place du
test.

---

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Le détail de chaque comportement est dans la ligne de `## Fonctionnalités` citée.

- **Annonces.** Les entités devenues périmées sont dites, au plus une phrase par couche et par
  minute, dans la région polie de la page — pas seulement dessinées (RT-25).
- **Langue.** La phrase vient du dictionnaire du paquet, six langues, égalité des clés gardée par
  `src/__tests__/lang-parity.test.ts`.
- **Ce que le socle porte.** `announce` (`@geoleaf/host-runtime`). Le plugin n'a pas d'autre
  interface que la couche : la liste des entités de la carte (capacité `map-access` du core) en est
  l'alternative textuelle.
- **Gardes.** `src/__tests__/stale-tracking.test.ts`.

---

## Configuration

**Il n'y a aucun bloc de configuration global pour ce plugin.** Tout se déclare **par couche**, sous
`data.realtime` du fichier de configuration de la couche — c'est le domaine de la donnée, qui
appartient au core.

C'est une décision explicite, du même patron que `cog`, `file-import` et `flatgeobuf` : aucune clé
`realtimeLayer` dans les clés racine héritées, aucun accesseur de configuration côté plugin.

### Le bloc `data.realtime`

| Clé              | Type                                  | Défaut     | Rôle                                                                            |
| ---------------- | ------------------------------------- | ---------- | ------------------------------------------------------------------------------- |
| `enabled`        | `boolean` — **obligatoire**           | —          | Doit être un **booléen** ; toute autre valeur fait jeter la validation          |
| `source`         | `"polling"` / `"websocket"` / `"sse"` | —          | **Obligatoire**, et la liste est fermée                                         |
| `decoder`        | `string` — **obligatoire**            | —          | `"json"`, `"gtfs-rt"`, ou un nom enregistré à la main                           |
| `updateMode`     | `"upsert"` / `"replace"` / `"merge"`  | `"upsert"` | Liste fermée                                                                    |
| `idField`        | `string`                              | —          | Propriété servant de clé — nécessaire pour `upsert` et `merge`                  |
| `staleTimeoutMs` | `number`                              | —          | **Absent : aucun suivi de fraîcheur n'est armé**                                |
| `staleAction`    | `string`                              | `"remove"` | `"remove"`, `"dim"`, ou un nom enregistré                                       |
| `url`            | `string`                              | —          | **Obligatoire** pour `polling` et `sse`                                         |
| `intervalMs`     | `number`                              | `30000`    | Scrutation seulement                                                            |
| `fallbackUrl`    | `string`                              | —          | Instantané de secours, scrutation seulement                                     |
| `channel`        | `string`                              | —          | **Obligatoire** pour `websocket`                                                |
| `mapping`        | `object`                              | —          | Indications pour le décodeur GTFS-RT : `idField`, `delayField`, `targetLayerId` |

⚠️ **`mapping.delayField` est déclaré à deux endroits de la source et lu nulle part** — champ
réservé : le type `RealtimeConfig` (`config.ts`) et le type `GtfsRtMapping`
(`decoders/gtfs-rt-decoder.ts`). `_extractDelay` ne le consulte pas : il prend le `delay` du premier
`stopTimeUpdate`, départ avant arrivée. Le CDC source signalait déjà l'absence de lecture, mais
annonçait **trois** déclarations — compte corrigé au §Écarts au CDC, qui porte le partage.

⚠️ **Aucune de ces clés n'est gatée par le test-garde de cette fiche**, qui ne couvre que le
manifeste d'enregistrement. Ce tableau se relit contre `config.ts` à chaque modification — c'est la
part humaine de la règle documentaire du dépôt.

⚠️ **La validation est stricte et bruyante, par choix** : elle **jette** avec le nom de la couche et
la clé fautive, et l'orchestrateur attrape, journalise, puis **saute cette couche seulement**. Une
configuration fausse ne fait donc pas tomber les autres couches temps réel, mais elle ne passe pas
non plus en silence.

---

## Contrat exposé

### API publique — `GeoLeaf.RealtimeLayer`

Construit par `public-api.ts` → `buildPublicApi()`, monté par `entry.ts`.

| Membre                                   | Rend / fait                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| `start(layerId)`                         | Démarre une couche — utile pour une couche déclarée `enabled: false` (opt-in) |
| `stop(layerId)` · `stopAll()`            | Arrêtent la source et relâchent le suivi de fraîcheur                         |
| `getStatus(layerId)`                     | `{ active, source, lastUpdateAt, staleCount }`                                |
| `registerDecoder(nom, décodeur)`         | Ajoute un décodeur — **avant `GeoLeaf.boot()`**                               |
| `registerStaleAction(nom, gestionnaire)` | Ajoute une action de péremption — **avant `GeoLeaf.boot()`**                  |
| `version`                                | Version du plugin, injectée à la construction                                 |

### Deux contrats d'extension, exportés en types

C'est ce qui distingue ce plugin des autres du palier : il est conçu pour être **étendu par un
tiers**, et il exporte pour cela des interfaces depuis son entrée.

| Interface exportée           | Ce qu'un tiers en fait                                                                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `IDecoder` · `DecodedUpdate` | Écrire un décodeur pour un format propriétaire                                                                                                             |
| `IRealtimeSource`            | Décrire une source — le contrat que les trois intégrées suivent ; `start()` rend `false` quand la source ne peut pas s'ouvrir, `void` vaut ouverte (1.0.9) |
| `StaleActionHandler`         | Écrire une action de péremption                                                                                                                            |

### Événements

| Signal                  | Sens       | Détail                                                                                                                                                                                                                |
| ----------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf:app:ready`     | **écouté** | Le déclencheur du balayage initial du profil                                                                                                                                                                          |
| `geoleaf:layer:toggle`  | **écouté** | Après le balayage initial : démarre la couche nommée si elle est chargée, allumée et déclarée (1.0.15) ; suspend son flux si elle est éteinte, le reprend si elle est rallumée (RT-27)                                |
| `geoleaf:theme:applied` | **écouté** | Après le balayage initial : démarre les couches chargées depuis, arrête le flux de celles qui ne le sont plus (1.0.15) ; suspend le flux de celles que le thème éteint, reprend celui de celles qu'il rallume (RT-27) |
| `visibilitychange`      | **écouté** | Par chaque source de scrutation, pour se suspendre                                                                                                                                                                    |

**Le plugin n'émet aucun événement GeoLeaf.** Sa communication avec le plugin `websocket` passe par
le namespace public `GeoLeaf.Ws.subscribe()`, jamais par le bus d'événements.

### Stockage écrit

Aucun.

---

## Décisions de conception

| Décision                                                                                                            | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Alternative écartée                                                                      |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Configuration par couche, pas de bloc global**                                                                    | Le temps réel est une propriété **de la donnée**, pas de l'application. Un bloc global obligerait à répéter l'identifiant de couche et à maintenir deux endroits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Un bloc `modules.realtimeLayer`                                                          |
| **Écriture par l'API publique du core uniquement**                                                                  | C'est ce qui permet au plugin d'être versionné indépendamment : il ne dépend que d'un contrat publié, pas d'internes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Accéder au gestionnaire de couches du core                                               |
| **Le décodeur GTFS-RT est chargé DYNAMIQUEMENT**                                                                    | Son graphe protobuf sonde WebAssembly à l'initialisation du module — une violation CSP bénigne mais bien réelle sous une politique stricte. Un import statique la déclencherait **à chaque page**, y compris celles sans couche GTFS-RT                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | L'import statique, qui a été la forme précédente                                         |
| **Tout ce qui suit le décodage est keyé sur la couche CIBLE**                                                       | Écritures et cycle de péremption doivent voir la même couche. Les keyer différemment rendait l'éviction **silencieusement inopérante** dès qu'un mapping redirigeait                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Keyer le suivi sur la couche de configuration                                            |
| **Un seul résolveur d'identité, partagé**                                                                           | L'écrivain range l'identifiant sous `idField ?? "_realtimeId"` ; si l'éviction résolvait autrement, une entité deviendrait injoignable et la péremption un no-op **muet**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Une résolution par consommateur                                                          |
| **`replace` ne pose pas d'horodatage**                                                                              | Remplacer toute la collection rend le suivi par entité sans objet — le maintenir donnerait un décompte de péremption qui ne veut rien dire                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Horodater dans les trois modes                                                           |
| **Scrutation suspendue sur onglet masqué**                                                                          | Un onglet en arrière-plan n'a pas besoin de données fraîches, et le trafic coûte à l'utilisateur comme au fournisseur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Scruter en continu                                                                       |
| **Requête immédiate au démarrage et au retour au premier plan**                                                     | Sans elle, la couche resterait figée jusqu'à `intervalMs` — soit une demi-minute par défaut au moment précis où l'utilisateur regarde                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | N'attendre que le premier intervalle                                                     |
| **Repli servi UNE FOIS par fenêtre de panne**                                                                       | Ré-émettre le même instantané statique à chaque tour ferait clignoter la couche et écraserait tout, sans jamais rien apporter de neuf                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Servir le repli à chaque tour d'échec                                                    |
| **Un plugin WebSocket absent journalise, il ne jette pas**                                                          | Une couche temps réel indisponible ne doit pas faire tomber les autres, ni le boot. Le message nomme la cause **et le geste** (charger le plugin, appeler son initialisation avant le boot)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Jeter au démarrage                                                                       |
| **Validation stricte, échec par couche**                                                                            | Sauter une couche mal configurée en la nommant est plus utile qu'un démarrage partiel silencieux, et plus sûr qu'un échec global                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Corriger silencieusement les valeurs manquantes                                          |
| **Deux emplacements de configuration acceptés**                                                                     | Le canonique est `data.realtime` ; la forme plate reste tolérée pour ne pas casser les configurations et les tests antérieurs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | N'accepter que le canonique                                                              |
| **Points d'extension exportés en TYPES depuis l'entrée**                                                            | Un plugin tiers doit pouvoir écrire un décodeur conforme **à la compilation**, pas seulement espérer à l'exécution                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Documenter la forme sans l'exporter                                                      |
| **L'identité d'une entité se lit d'abord dans `feature.id`, et le statut dit ce que la source a pu ouvrir** (1.0.9) | Le décodeur prend l'identité dans `feature.id` ; l'index ne lisait que `properties`, et la copie de travail perdait `id` : aucune des entités dessinées au boot n'était jamais retrouvée, chaque rafraîchissement ajoutait à côté (doublons). `start()` d'une source rend `false` quand elle ne peut pas s'ouvrir (SSE sans `EventSource`, websocket sans `GeoLeaf.Ws`), et la couche n'est alors pas active — `getStatus` disait `active: true`. Un `enabled` non booléen est dit en console (RT-03). En scrutation, un décodeur tiers reçoit le TEXTE d'une réponse qui n'est pas du JSON — le « format propriétaire » de `registerDecoder` y était impossible ; une réponse JSON arrive toujours lue | Imposer `idField` à tout profil : un flux GeoJSON porte son identité à sa place standard |

---

## Dépendances et frontières

### Conformité au contrat gelé

`scripts/verify-plugin-contract.cjs` — le plugin est conforme. **Le décompte de la flotte ne se
recopie pas** : le rapport l'imprime en fin de run, et la liste des plugins scannés se dérive de
`scripts/lib/packages.cjs`, jamais d'un littéral. Sans `--plugin`, la commande rend le tout :

```bash
node scripts/verify-plugin-contract.cjs --plugin=realtime-layer
```

### Le descripteur d'expédition — `package.json` § `geoleaf`

Le `package.json` déclare **obligatoirement** comment le paquet part dans les variantes livrées :
`bundle`, `lazyChunks`, `includeFlag`. `scripts/lib/discover-plugins.cjs` **jette** sur un champ
absent ou mal typé — un défaut ne pourrait pas distinguer « décidé » d'« oublié », et pour un
manifeste qui décide ce qui part chez un client, c'est le point entier.

⚠️ **`lazyChunks: true` n'est pas décoratif ici : c'est la conséquence de RT-11**, et de RT-25
(le chunk de `stale-announce.ts`, issu de son `import()` dynamique). Le décodeur
GTFS-RT et son graphe protobuf sont consolidés dans un chunk séparé par le `manualChunks` de
`rollup.config.mjs` (nom `gtfs-rt`) ; host-runtime l'est dans un chunk `runtime`, statique et au nom haché, que l'entrée et le chunk des annonces importent tous deux. Laissé dans l'entrée, il faisait importer au chunk des annonces l'entrée par son nom stable, sans le jeton de version que la page hôte lui donne : deux URL, deux instances du module (SC-07). Sans ce drapeau, `build-deploy.cjs` copierait l'entrée **sans**
ses chunks latéraux, et l'`import()` dynamique rendrait **404 au premier usage GTFS-RT** — après un
build sorti vert. `includeFlag: null` signifie que le plugin part dans **toutes** les variantes.

### Dépendances

| Dépendance                   | Nature                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@geoleaf/core`              | Le namespace `GeoLeaf.GeoJSON` et l'événement de fin de boot. ⚠️ Déclaré en **`peerDependencies`** (`^3.0.0`) et non plus en `dependencies` : l'intégrateur installe le core lui-même, et le plugin ne peut plus en embarquer une seconde copie                                                                                                                                       |
| `gtfs-realtime-bindings`     | **Seule dépendance externe, EMBARQUÉE** — son code est dans le chunk `gtfs-rt`, chargé seulement quand un décodeur GTFS-RT sert. ⚠️ Déclarée en **`devDependencies`** et non plus en `dependencies` (1.0.7) : aucun fichier publié ne l'importe, et la déclarer à l'exécution faisait installer chez l'intégrateur sa CLI `protobufjs-cli` et tout son sous-arbre, que rien ne charge |
| `@geoleaf-plugins/websocket` | **Facultative**, déclarée au manifeste, atteinte par le namespace public                                                                                                                                                                                                                                                                                                              |

⚠️ **La dépendance externe est la seule du lot des plugins de ce palier**, et elle porte le poids.
Elle a aussi une histoire de sécurité : sa montée de version majeure a levé une série d'alertes sur
son propre graphe protobuf. Le poids réel se mesure, il ne se recopie pas :

```bash
npm run size:plugins
```

### Frontières

- **Aucun import de `@geoleaf/core` en code** : le plugin lit `globalThis.GeoLeaf` tardivement, à
  travers des interfaces structurelles locales. C'est ce qui lui permet de dégrader proprement quand
  une surface manque.
- **Aucun accès au moteur cartographique.** Le plugin ne connaît que des collections d'entités.
- **Communication inter-plugins par le namespace public**, jamais par import : `GeoLeaf.Ws` est lu
  au démarrage de la source, pas à l'import du module.

### La croisée avec le chargement initial de la couche

Le plugin ne charge pas la couche : c'est le chargeur du core qui le fait, **avant** que le temps
réel ne démarre. Or un constat versé porte sur ce chargement :
lorsqu'une couche déclare `data.mapping`, le chargeur du core désactive son ouvrier et émet un
`fetch` sur le fil principal **sans signal d'annulation ni délai de garde**, ce qui bloque toute la
chaîne d'initialisation derrière lui.

⚠️ **Ce n'est pas le même `mapping`.** Celui du chargement est `data.mapping` — la transformation de
données du core. Celui de ce plugin est `data.realtime.mapping` — les indications du décodeur
GTFS-RT. **Les deux clés portent le même mot et ne désignent pas la même chose** ; les confondre
enverrait le correctif dans le mauvais fichier.

Ce qui est réellement partagé, c'est le **symptôme** : une source lente ou injoignable retarde
l'application, et c'est ce plugin qui rend le retard visible, puisque ses couches sont celles qui
pointent vers des services externes.

### Ce que la fiche a trouvé, versé au registre — et qui est corrigé depuis

En écrivant cette fiche : `PollingSource.stop()` arrêtait le minuteur et détachait l'écouteur de
visibilité, **mais n'annulait pas la requête en vol**. Une requête partie juste avant l'arrêt
aboutissait, et appliquait sa mise à jour sur une couche qu'on venait d'arrêter.

✅ **Corrigé le 17/08/2026, et c'est la FORME du correctif qui se retient.** Un `AbortController`
**par instance**, et non par module comme ailleurs dans le dépôt : deux `PollingSource` sur deux
couches s'arrêtent indépendamment, et l'une ne doit pas annuler les requêtes de l'autre. Le patron —
_un contrôleur par propriétaire de cycle de vie_ — ne bouge pas ; c'est le propriétaire qui change.
Il est **recréé au premier besoin après chaque `stop()`** : un contrôleur avorté l'est à vie, alors
que `stop()` → `start()` est ici un cycle **normal** (reprise sur `visibilitychange`).

⚠️ **Le signal ne suffit pas, et la seconde garde n'est pas redondante.** Entre la réponse et
l'appel du gestionnaire il y a un second `await` — la lecture du corps est elle-même asynchrone —,
fenêtre où `abort()` ne peut plus rien : la requête est finie. `_fetchOne` teste donc
`signal?.aborted` juste avant d'appeler le gestionnaire, et une `AbortError` n'est pas journalisée
comme une erreur de transport. Les deux fenêtres sont éprouvées et **vues rougir par mutation** :
`src/__tests__/polling-source-abort.guard.test.ts`.

---

## Écarts au CDC source

Le CDC `CDC_plugin-realtime-layer.md` a été **consommé** en écrivant cette fiche. ⚠️ **Il n'a PAS
été retiré du dossier de tri** — même motif que les CDC précédents, tracé au §Journal des décisions
de la refonte documentaire V3.

⚠️ **C'est un CDC exceptionnellement bien vérifié** : il porte sa propre table de « vérifications
croisées », dix affirmations chacune adossée à un fichier. Neuf tiennent encore. Les écarts sont
donc concentrés, et tous du **mode d'échec n° 6** — la contrainte qui motivait l'énoncé est tombée.

| Énoncé du CDC                                                                   | Ce que dit le code                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| §8 PC-04 + croisée n° 7 — « `gtfs-realtime-bindings` importé **statiquement** » | Vrai **dans le module décodeur**, faux pour le chemin de boot : `realtime-runtime.ts` charge le décodeur par `import()` **dynamique**, et son commentaire donne le motif — la sonde WebAssembly et la violation CSP qu'elle provoque                                                                                                                                                                                                                |
| §7 « budget bundle : inliné statiquement depuis S10 — ~81 KB gz »               | **Périmé par le point précédent** : ce n'est plus un coût de boot mais un fragment différé. Le chiffre ne se recopie pas — `npm run size:plugins`                                                                                                                                                                                                                                                                                                   |
| §5 « 11 suites Vitest (112 tests) »                                             | Le compte a divergé, **et il a divergé une seconde fois depuis**, dans la case qui le constate — la fiche cite `ls packages/plugins/realtime-layer/src/__tests__/ \| wc -l` à sa place plutôt que de le recopier encore                                                                                                                                                                                                                             |
| §7 « Fetch immédiat — polling-source.ts:48 »                                    | Le comportement est exact ; **la ligne ne l'est plus**. Même défaut que les citations de ligne des déclarations de capacités                                                                                                                                                                                                                                                                                                                        |
| §6 « SSE sans reconnexion gérée »                                               | ✅ **Vérifié exact** — et l'environnement sans `EventSource` est traité en plus, par une erreur explicite                                                                                                                                                                                                                                                                                                                                           |
| Croisée n° 7 — « `mapping.delayField` jamais lu (champ réservé) »               | ✅ **Vérifié exact sur le fond, corrigé sur le compte (11/08/2026)** — **zéro lecture**, ce qui est l'énoncé qui compte. La case disait « **trois** déclarations » : il y en a **deux** en source (`config.ts`, `decoders/gtfs-rt-decoder.ts`), les deux autres occurrences étant des **usages de test**. Un compte faux dans une case « Vérifié exact » coûte plus qu'un chiffre nu : il porte une garantie                                        |
| Croisée n° 4 — repli servi une fois par fenêtre de panne                        | ✅ **Vérifié exact**                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Croisée n° 6 — les trois défauts (`30000`, `"upsert"`, `"remove"`)              | ✅ **Vérifiés exacts**                                                                                                                                                                                                                                                                                                                                                                                                                              |
| §5 — les tests comme preuve de couverture                                       | ⚠️ **À nuancer, et le CDC ne pouvait pas le savoir** : les trois scénarios GTFS-RT de bout en bout ont été désactivés un mois, avec le profil de démonstration qui les portait. **Deux sont réarmés depuis le 19/08/2026**, sur une fixture protobuf forgée dans le spec ; le troisième ne l'est pas, délibérément — son sujet était un fichier disparu. La couverture unitaire n'a jamais bougé ; la couverture navigateur du protobuf est revenue |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : les quatre scénarios d'usage réels
(retards ferroviaires en GTFS-RT, navires en WebSocket, capteurs en flux d'événements, vélos en
libre-service), le motif de l'ordre de chargement des scripts, la règle de versionnement du contrat
d'extension, et les alternatives écartées de la table §Décisions.
