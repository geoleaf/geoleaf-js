---
type: spec-plugin
title: offline-ui — l'interface du hors-ligne, sur un moteur qu'elle ne contient pas
plugin_id: offline-ui
package: "@geoleaf-plugins/offline-ui"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 52edca6e9
date: 1er janvier 2027
---

# offline-ui — l'interface du hors-ligne, sur un moteur qu'elle ne contient pas

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/offline-ui` ·
**Code :** `packages/plugins/offline-ui/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (52edca6e9).** 2.0.1 : le fond à afficher avant de partir est nommé (OU-23). Relu : blocs de zone et sélecteur.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (a75d12f9b).** L'onglet des saisies dit « gardées sur cet appareil ». Relu : OU-22.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (8ac30354f).** Version 2.0.1 : mots du volet simplifiés en six langues, aucun comportement changé. Relu : OU-22.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (e2983f2a6).** Guides du paquet remis d'accord avec le code ; aucun code ne change. Fiche relue contre le code le même jour.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (seconde série de retours).** `8aa1fbff5` et `e1cf7aec8` (test) : sur tablette aussi, la bannière de mise à jour se tient sous la recherche. Aucun comportement ne change.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : le hors-ligne est un volet de l'interface, `offline-ui.cache` (`ui/cache-button/cache-pane.ts`), ouvert par une fonction de menu ; ses deux onglets s'appellent « Préparation » et « Données saisies ». Les pictogrammes en couleur et le repli du contrôle entier sont retirés. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Corrigé ici aussi : les faits de la file, sans en donner le compte. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (7d8250b51).** Niveau et place du bandeau de mise à jour (OU-20). Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Ce plugin ne contient PAS le moteur hors ligne.** Il pilote celui du core — capacité
> `offline`, fiche [`offline.md`](../capacites/offline.md) — au travers de la seule façade
> `GeoLeaf.Storage`, posée par `packages/core/src/kernel/storage/facade.ts`. **Il ne monte donc
> aucun namespace propre**, ce que sa ligne `namespace` écrit `—` et que §Le plugin sans façade
> motive. Sans la capacité `offline` activée, toute cette interface est **inerte** — et elle le
> détecte, plutôt que d'attendre indéfiniment.

---

## Périmètre

### Ce que le plugin fait

Il donne les **surfaces** du hors-ligne : un bouton, un volet de gestion du cache, un sélecteur
de couches à télécharger, l'état d'occupation, et un panneau de synchronisation.

### Ce qu'il ne fait pas

- **Il ne télécharge rien lui-même.** Il appelle le gestionnaire de cache du core.
- **Il ne décide pas quelles origines se préparent.** La règle est celle du core (`prefetchVerdict`,
  fiche [`offline.md`](../capacites/offline.md)) ; il la **demande** par la façade
  (`GeoLeaf.Storage.prefetchVerdict`, core ≥ 3.15.0), il n'en embarque pas de copie. Depuis la 1.7.0
  la ligne d'un fond que la règle refusera le dit — grisée, décochée, inerte, l'origine et le motif
  en infobulle (`cache/layer-selector/row-rendering.ts`) — et la notification de fin d'un
  téléchargement nomme les origines laissées de côté (`preparation.refusedOrigins`) au lieu
  d'annoncer un succès. ⚠️ La ligne ne juge que l'adresse que le fond DÉCLARE ; un fond vectoriel
  est jugé deux fois par la préparation — son style, puis ce que le style nomme — et seule la
  notification de fin peut dire la seconde. ⚠️ Sur un core antérieur le membre n'existe pas :
  la ligne reste celle d'avant.
- **Il ne monte aucun namespace.** Pas de façade à lui — voir la section dédiée.
- **Il ne lit aucun bloc de profil qui lui soit propre.** Pas de `config.ts` : il lit des clés du
  core, ponctuellement. La table de configuration du système est dans
  [`offline.md`](../capacites/offline.md), et **elle n'est pas dupliquée ici**.
- **Il ne rejoue pas la file de synchronisation.** Il récupère le gestionnaire déposé par
  [`editor`](CDC_editor.md) et le déclenche.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                                                  |
| ------------ | ------------------------------------------------------- |
| `name`       | `offline-ui`                                            |
| `label`      | `Offline UI (cache button, layer selector, sync panel)` |
| `requires`   | `[]`                                                    |
| `optional`   | `["editor"]`                                            |
| `namespace`  | `—`                                                     |
| `paquet npm` | `@geoleaf-plugins/offline-ui`                           |

⚠️ **`requires` vaut `[]` parce que la clé est ABSENTE de `entry.ts`, pas parce qu'elle y vaut
`[]`.** Les deux sont indiscernables à l'exécution : le registre normalise le champ optionnel en
tableau obligatoire, et l'activation n'itère que le stocké. La table dit ce que le **registre**
porte. Même cas qu'[`editor`](CDC_editor.md).

⚠️ **Et l'absence n'est surtout pas « aucune dépendance ».** Ce plugin a la dépendance la plus
**dure** du dépôt : sans la capacité in-core `offline`, il n'a rien à piloter. Elle n'est simplement
pas de la sorte que `requires` sait nommer — ce champ désigne des **plugins**, et une capacité du
core n'y est pas adressable. Le plugin exprime donc cette dépendance là où elle est vérifiable :
dans son `healthCheck`, qui interroge `GeoLeaf.Storage`.

⚠️ **`optional: ["editor"]` est EXACT**, et il était le **seul** juste des cinq manifestes qui en
déclarent un. ⚠️ Il citait `addpoi` jusqu'à la fusion : le gestionnaire `"poi"` n'a pas
changé d'identifiant, il a changé de **fournisseur**. Le plugin va bien chercher le gestionnaire
`poi` déposé par `editor`, et se passe de
lui quand il est absent. Les quatre autres pointaient vers `storage` — c'est-à-dire vers **ce
plugin-ci**, qu'ils désignaient tous du mauvais nom. Corrigés le 29/07/2026, et la classe
est **fermée par une gate** : tout identifiant cité doit désigner un plugin réellement enregistré.

---

## Le plugin sans façade — et pourquoi une coquille aurait été pire

**Il ne monte aucun namespace, et c'est une décision, pas un oubli.** Son `entry.ts` l'écrit ; le
dépôt l'inscrit à deux endroits qui le lisent :

- `packages/core/__tests__/_helpers/no-own-namespace.ts` — l'entrée nommée, son motif, la surface
  qu'il pilote (`GeoLeaf.Storage`) et qui la pose
  (`packages/core/src/kernel/storage/facade.ts`) ;
- deux gardes lisent cette **même** entrée — celui des namespaces déclarés, et celui de cette fiche.

⚠️ **L'exemption est FALSIFIABLE, et c'est ce qui la distingue d'une dispense de complaisance.** Le
garde propriétaire vérifie que le plugin **atteint vraiment** la surface qu'il déclare piloter, et
que le fichier qui la pose **existe**. Un plugin qui aurait simplement oublié sa façade ne pilote
rien : il ne peut pas satisfaire ces deux assertions.

⚠️ **Créer un `public-api.ts` vide pour « entrer dans la gate » aurait été un mensonge de
structure** : le fichier annoncerait une façade là où il n'y a rien à exposer, et la gate le
validerait. Le garde refuse donc explicitement ce contournement — il vérifie **aussi** qu'un plugin
exempté ne porte pas de `public-api.ts`.

⚠️ **Et monter `GeoLeaf.OfflineUI = { …Storage }` aurait été pire encore** : cela créerait une
**seconde poignée** sur un singleton du core — exactement le défaut que son adaptateur documente
avoir corrigé, voir §La seule voie.

**Ce que le plugin expose tout de même** : des **types**, ré-exportés par son entrée. Et
`GeoLeaf.UI.CacheButton`, écrit par `ui/cache-button.ts`, dont **un** membre est public depuis la 1.7.4 : `openModal()`, qu'un hôte appelle
depuis son propre bouton. Depuis la 1.8.0 il prend `{ mode: "simple" | "full" }` (défaut
`"full"`) : le mode simple est le volet de terrain — choix de la zone, téléchargement avec sa
progression et son arrêt, l'état en une phrase, l'avertissement de stockage non garanti — et rien
de ce qui administre le cache. La section des couches y est construite mais masquée : c'est elle
qui écrit la sélection par défaut que lisent le téléchargement et le contrôle de quota. Depuis la
1.8.2 (`cache/simple-selection-line.ts`), une liste courte s'y dit — « Couches à préparer : 12 sur
43 » — et un geste la rend entière : il coche les couches, jamais les fonds, dont le poids serait un
autre choix. La ligne ne compte ni un tableau qui se remplit, ni un tableau en échec. Un volet
ouvert avant `map:ready` lit la carte au moment où une zone est choisie (1.8.2). Changer de
mode entre deux ouvertures rebâtit le corps et libère l'ancien contrôle (`releaseCacheContent`).
Le mode simple, ouvert seul ou en premier, télécharge : le gestionnaire de téléchargement reçoit
les éléments du corps construit, et `null` pour le bouton de purge que ce corps n'a pas.
Aucune clé de profil : le mode se choisit à l'appel. Ce membre, et lui seul, est déclaré dans `src/public-api.ts` avec son
point de montage (`PUBLIC_API_MOUNT = "UI.CacheButton"`), une clé de la façade `UI` du **core** :
le plugin ne s'approprie toujours aucun namespace. L'objet monté étale `buildPublicApi()`, si bien
que la déclaration et le montage ne peuvent pas diverger, et `src/__tests__/public-api.test.ts` le
vérifie. `init`, `closeModal` et `Modules` restent du câblage pour le core. C'est ce qui permet à
un manifeste consommateur de déclarer `provider: "plugin:offline-ui"`, `path:
"UI.CacheButton.openModal"`, que la gate du contrat inverse résout contre ce point de montage.

⚠️ L'exemption `NO_OWN_NAMESPACE` porte donc un champ `mountsOn` : un plugin exempté n'admet un
`public-api.ts` que si son `PUBLIC_API_MOUNT` vaut ce champ, et que sa tête est une façade du core.
Ce n'est pas la coquille refusée plus haut : le fichier déclare un membre réellement posé.

---

## La seule voie vers le core — un adaptateur, pas un import

`src/shared/storage-contract.ts` est le **point de passage unique** vers le moteur. Il résout
`GeoLeaf.Storage` sur le global, et expose ses membres par des **accesseurs** — jamais par des
valeurs capturées.

⚠️ **Pourquoi un adaptateur plutôt qu'un import du contrat du core.** Le plugin importait auparavant
ce contrat directement. Or un plugin chargé comme module a **son propre graphe de modules** : la
copie qu'il embarquait n'était **jamais initialisée**. `isAvailable()` rendait `false` pour toujours,
l'attente ne se résolvait jamais, et **toute l'interface hors ligne était morte dans le paquet
livré** — sans erreur, sans trace. C'est ce défaut qui a fait ajouter à la façade du core les deux
délégations dont l'adaptateur se sert aujourd'hui.

⚠️ **Les membres sont des accesseurs, pas des captures.** Le moteur est injecté **tard**, par import
dynamique : capturer `Storage.DB` à l'import du plugin donnerait `undefined` pour toujours.

### La détection de disponibilité ne pend jamais

`src/core/engine-ready.ts` mesure l'état dans cet ordre :

1. le moteur est-il déjà là → **oui**, on continue ;
2. sinon, la configuration active-t-elle `offline` **et** `pwa` → **non**, on rend `false`
   **immédiatement** ;
3. sinon, on attend le signal de disponibilité, cinq secondes au plus.

⚠️ **La deuxième marche est ce qui empêche l'attente infinie.** Sans elle, une interface sur un
profil qui n'active pas le hors-ligne attendrait un signal qui ne viendra jamais. La condition est le
**miroir exact** du gate du cycle de vie de la capacité ; elle lit d'abord le statut des capacités
(`isCapabilityOn("offline")`, qui vaut faux aussi quand `pwa` manque) et le dit en console.

⚠️ **La troisième marche est bornée** : une configuration active les deux, mais la base n'ouvre pas
— le navigateur refuse le stockage. Le cycle de vie journalise l'échec et ne pose jamais le signal
(`packages/core/src/capabilities/offline/lifecycle.ts`) : passé cinq secondes (`ENGINE_WAIT_MS`),
`ensureEngineReady()` rend `false`.

---

## Fonctionnalités

| ID    | Fonctionnalité                                           | Entrée                                                                                                                    | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Code                                                                                                                          |
| ----- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| OU-01 | Bouton du volet hors ligne                               | Fonction de menu `offline-ui.cache` (onglet « Partager »)                                                                 | **Invisible par défaut** — il faut l'activer par profil (`modules.offline-ui.showButton`) ; non offert sans la capacité `offline`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `ui/cache-button/toolbar-registration.ts`                                                                                     |
| OU-02 | Volet de gestion du cache                                | Clic sur le bouton                                                                                                        | État, quota, actions. L'interface le montre, le nomme et le ferme ; il est gardé d'une ouverture à l'autre, un téléchargement continuant volet fermé. Tailles, quota et débit au format de la langue active (`utils/size-format.ts`, 1.8.0). Un quota de zéro octet n'est pas une mesure : le volet écrit « Inconnu » (`storage.quota.unknown`, 1.8.3), là où un navigateur sans estimation du stockage (WebKit) affichait « 0 o / 0 o (0 %) ». Dans un volet étroit, le tableau des couches cache la colonne de géométrie et garde les noms entiers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `ui/cache-button/cache-pane.ts`, `cache/cache-control-*.ts`                                                                   |
| OU-03 | Sélecteur de couches à télécharger                       | Profil actif                                                                                                              | Une ligne par couche, avec son état de cache — quelle que soit sa PROVENANCE, voir sous la table. L'état se juge sur le fichier de DONNÉES de la couche, jamais sur sa configuration seule ; une couche FlatGeobuf lue par emprise (`data.bbox`) est dite « Non disponible hors ligne », ligne grisée, case désactivée et décochée (1.8.9, second encadré sous la table). Deux remplissages demandés à la fois n'en font qu'un, le dernier ; après un téléchargement ou une purge, la colonne « Cache » se relit pour les couches et pour les fonds ; pendant un téléchargement, cocher une case ne rend pas le bouton « Télécharger »                                                                                                                                                                                                                                                                                                                                                                                                                                        | `cache/layer-selector/`, dont `layer-stored-data.ts`                                                                          |
| OU-04 | Sélection persistée entre sessions                       | Choix de l'utilisateur                                                                                                    | Relue au chargement suivant, par le cache du core ; écrite quand le tableau porte toutes ses lignes, jamais avant (1.8.1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `cache/layer-selector/selection-cache.ts`                                                                                     |
| OU-05 | Estimation d'une zone de tuiles vectorielles             | Emprise et niveaux                                                                                                        | Un volume annoncé avant de télécharger. Profil dont `modules.offline.cache.enableTileCache` est faux : aucune tuile n'est rapatriée, aucune n'est promise — la zone et le corridor écrivent « Cache de tuiles désactivé » (`storage.layers.tileCacheDisabled`) à la place du chiffre, et la ligne d'un fond, dans le sélecteur de couches, porte « - » en estimation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `sync/vector-zone-estimate.ts` ; `cache/cache-control-zone.ts` → `tileCacheEnabled` ; `cache/layer-selector/row-rendering.ts` |
| OU-06 | Suivi de progression                                     | Signaux du core                                                                                                           | Remplissage, **rapatriement des entités** et vidage suivis séparément — trois canaux, une barre (voir sous la table). Une préparation qui n'avait rien à télécharger finit sur « Zone déjà à jour », avec la taille de la zone, et non plus « N ressources téléchargées » : lu dans `upToDate` du résumé, que pose le core à partir de 3.21.0 (1.8.0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `cache/cache-control-events.ts`                                                                                               |
| OU-07 | Annulation d'un téléchargement                           | Bouton d'annulation                                                                                                       | Relayée au gestionnaire du core                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `cache/cache-control-state.ts`                                                                                                |
| OU-08 | Purge du cache d'un profil                               | Action de vidage                                                                                                          | Avec confirmation, et progression ; la confirmation dit que les tuiles de fond, communes à tous les profils, partent aussi (1.6.3)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `cache/download-handler.ts`                                                                                                   |
| OU-09 | Panneau de synchronisation                               | File en attente                                                                                                           | Liste, déclenchement, et résultat. Un clic sur « Synchroniser » dont la lecture de la file échoue le dit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `sync/sync-manager.ts`                                                                                                        |
| OU-10 | Rejeu par le gestionnaire d'un autre plugin              | `Sync.getHandler("poi")`                                                                                                  | Le plugin déclenche ce qu'[`editor`](CDC_editor.md) a déposé — sans jamais l'importer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `core/sync-seam.ts`                                                                                                           |
| OU-11 | Export de la file en attente                             | Action d'export                                                                                                           | Lue depuis la base du core (`listPendingEdits`) et écrite en fichier JSON ; l'export ne retire rien de la file. Le bouton voisin « vider » ne purge que les entités en cache (`purgeCachedFeatures`) et garde la file, dont il annonce le compte. Depuis 1.7.1, la lecture demande `allProfiles: true` (core ≥ 3.18.0) : l'export sort aussi les saisies d'un autre profil, chacune avec sa colonne `_profileId`, puisque ce profil ne peut pas les envoyer d'ici. Une file qui ne se lit pas est annoncée comme telle, jamais « 0 » ni « à jour » ; sans moteur hors ligne, l'onglet dit que le stockage hors ligne n'est pas disponible, et la section de synchronisation disparaît                                                                                                                                                                                                                                                                                                                                                                                         | `ui/cache-button/export-logic.ts`                                                                                             |
| OU-12 | Détection de disponibilité sans attente infinie          | Profil sans hors-ligne                                                                                                    | Rend `false` tout de suite — voir §La seule voie                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `core/engine-ready.ts`                                                                                                        |
| OU-13 | Sélecteur de zone de téléchargement, **trois** modes     | Vue courante · emprise du profil · corridor d'itinéraire                                                                  | Une emprise et un plafond de zoom persistés dans la sélection sauvegardée — « emprise du profil » lit `map.bounds` DÉCLARÉ, voir sous la table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `cache/cache-control-zone.ts`                                                                                                 |
| OU-14 | Corridor d'un itinéraire persisté                        | Tracé lu dans le magasin `routes` de la base du core                                                                      | Un corridor estimé, **ou un refus qui nomme ses deux leviers** — plafond de zoom et tampon, avec leur effet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `cache/corridor-selection.ts`, `sync/corridor-tiles.ts`                                                                       |
| OU-15 | Statut de synchronisation permanent dans le volet        | La file d'écriture, lue par `Storage.getSyncStatus()`                                                                     | Réseau, écritures dues, mises à l'écart, dernière synchro acceptée et un bouton de drain — **au-dessus de l'accordéon STATUT, et sans se taire au repos**. « Tout est envoyé » exige une synchronisation passée et aucune mise à l'écart ; sinon, rien de dû se dit « Rien en attente » — la règle de la bande du core (1.8.0). Dans un volet étroit, les faits défilent de côté et le bouton reste à portée. Quand la dernière passe a retenu des saisies faites sous une autre session (`heldForOwner` de `outbox-drained`), le bloc dit combien attendent cette session, y compris quand la passe a eu lieu avant l'ouverture du volet : le module garde le dernier compte (1.8.10, libellé du core `ui.sync.other_session` ; rien sous un core qui n'a pas la clé)                                                                                                                                                                                                                                                                                                        | `cache/sync-status-block.ts`                                                                                                  |
| OU-16 | **« Puis-je partir ? » dans le volet** (1.6.0)           | Ouverture du volet hors ligne                                                                                             | Sous le statut de synchronisation : le verdict du core (`Storage.preflight()`, core ≥ 3.10.0), le régime de persistance que le navigateur accorde, chaque couche qui déclare une source avec son état — **en alerte** quand elle n'est pas sur l'appareil —, les zooms qu'une préparation a laissés de côté — ou, sans préparation, que le profil n'a jamais été préparé sur l'appareil —, et — core ≥ 3.11.0 — la **session d'écriture** telle que son détenteur la dit au core : valide jusqu'à une heure lue en clair, expirée ou absente en alerte, **cachée** quand personne ne la dit. Relu une fois une préparation entièrement résolue — rapatriement des entités compris, et non à `geoleaf:cache:completed`, émis avant lui jusqu'au core 3.23.0 (le greffon tourne aussi sur un core plus ancien) —, après une purge, quand la file ou le réseau bougent, et quand la session s'ouvre, se renouvelle, se ferme ou est refusée (événements `geoleaf:connector:*`, aucun import). Le bloc ne juge rien : le verdict est celui du core. Caché sur un core plus ancien | `cache/preflight-block.ts`                                                                                                    |
| OU-17 | **La quarantaine actionnable dans le volet** (1.7.0)     | Des saisies mises de côté par le drain                                                                                    | Sous le statut de synchronisation, une ligne par MOTIF : combien de saisies, pourquoi, **« Relancer »** là où le core dit qu'une relance peut aboutir (`Storage.requeueableReasons()`), et **« Abandonner »**, confirmé, qui dit combien de saisies partent. Façade publique seule (`requeueAll(motif)`, `discardQuarantined(id, localId)` — l'identité telle que LISTÉE) ; le bloc ne décide ni quels motifs se relancent ni ce qu'une relance a ramené, il le montre, et dit ce que le core a laissé parce que la cause n'est pas levée. Repeint depuis la file à chaque passe, saisie ou sortie annoncée (`geoleaf:offline:quarantine-exited`). Caché quand rien n'est mis de côté ; sans l'éditeur, c'était un compte rouge sans geste (`cache/quarantine-block.ts`, `e2e/46`)                                                                                                                                                                                                                                                                                            |
| OU-18 | **« Exporter le journal »** (1.7.0)                      | Un clic, en bas du volet                                                                                                  | Télécharge ce que rend `GeoLeaf.Log.exportDiagnostic()` — le journal borné et rédigé du core — en fichier JSON, tel quel. Lu au clic ; un core qui ne tient pas de journal exportable le DIT au lieu d'un bouton mort. Ni clé de profil, ni poids au boot : jusque-là seul l'écran d'échec de démarrage proposait ce journal (`cache/log-export-block.ts`, `e2e/77`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| OU-19 | **Le volet se ferme avec l'application** (1.7.0)         | `unmount()`, volet ouvert                                                                                                 | Le module inscrit par `registerPluginModule` (`ui/cache-button/toolbar-registration.ts`) ferme le volet, libère le contrôle qu'il porte — ses écouteurs sont sur `document`, retirer le nœud ne les retire pas — puis retire le nœud. Une application démontée volet ouvert laisse autant d'écouteurs sur la page qu'une application dont le volet n'a jamais été ouvert ; le bouton de la suivante en ouvre un neuf. Gardé par `e2e/75-remount-plugins.spec.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| OU-20 | **« Une nouvelle version est prête »** (1.7.0)           | `geoleaf:sw:update-waiting` (core ≥ 3.15.0), ou un boot sur une mise à jour toujours en attente                           | Un bandeau en haut de la carte, sous le bandeau de synchronisation et sous la rangée du badge de partage de position, hors du volet (`core/sw-update-banner.ts`), `role="group"` — son message est annoncé sans prendre le focus, ni lire ses deux boutons. **« Recharger »** appelle `GeoLeaf.PWA.applyUpdate()` et se désactive : c'est le core qui recharge. **« Plus tard »** le retire jusqu'à la prochaine visite ou la prochaine mise à jour. Il part avec l'application (`unmount()`), et revient au boot suivant si la mise à jour attend encore. Il passe au-dessus des contrôles de la carte et **sous** les panneaux, les feuilles et les fenêtres (`--gl-z-panel` - 1), comme les bandeaux d'installation du core. Aucune clé de profil ; sur un core antérieur, l'événement n'existe pas et rien ne s'affiche. Réannoncée alors que le bandeau est encore là — le core le fait quand le worker neuf a pris la page trop tard pour la recharger (core 3.20.5) —, la mise à jour **rend** le bouton désactivé : la question est de nouveau posée (1.7.3)          |
| OU-21 | **Le volet se lit au lecteur d'écran** (1.8.3)           | Volet entier                                                                                                              | « Préparation » et « Données saisies » sont des onglets (`tablist`, `aria-selected`, tabulation itinérante, flèches, Début et Fin — `resolveRovingIndex`) sur le panneau qu'ils nomment (`tabpanel`) ; le titre et le focus à l'ouverture sont ceux de l'interface. Les trois replis (statut, couches, synchronisation) portent `aria-expanded` et `aria-controls`. La barre de téléchargement est un `progressbar` nommé par sa ligne de texte, `aria-valuenow` retiré quand le total d'une récupération est inconnu. Une cellule de cache dit son état en mots (`.gl-cache-sr-only`), le glyphe est caché ; le statut de synchronisation se lit à sa place, mots séparés, et ses changements sont annoncés ; les onglets ne portent pas `aria-controls`, d'où NVDA lisait chaque liste du volet en construction. Barre arrêtée et état en échec : couleur de danger du thème                                                                                                                                                                                                | `ui/cache-button/cache-pane.ts`, `cache/cache-control-dom.ts`, `cache/sync-status-block.ts`, `css/cache-a11y.css`             |
| OU-22 | **Un stockage refusé se dit**                            | Navigateur qui refuse IndexedDB (navigation privée stricte, réglage, politique) ou qui n'ouvre pas la base dans son délai | L'avertissement d'un stockage que le navigateur peut effacer laissait croire que les données étaient gardées. Le bloc « Puis-je partir ? », la vue simple et la ligne du quota disent que rien ne peut être gardé (`storage.preflight.persistence.refused`, `storage.quota.refused`). Lu sur le stockage de remplacement que le core pose quand l'ouverture échoue (`StorageContract.isStorageRefused`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `shared/storage-contract.ts`, `cache/preflight-block.ts`, `cache/simple-mode-block.ts`, `cache/cache-control-state.ts`        |
| OU-23 | **Le fond à afficher avant de partir est nommé** (2.0.1) | Bloc de zone, garde des tuiles allumée                                                                                    | Les fonds `offline: true` d'une origine qui le permet sont nommés ; rien si tous le sont ou aucun. Garde des tuiles coupée : l'avis dit qu'aucun fond de la carte ne peut être gardé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `keepable-basemaps.ts`                                                                                                        |

```callout warn label="OU-13 — « emprise du profil » proposait la VUE, faute de pouvoir demander l'emprise à la carte"
Le bouton lisait `getMaxBounds()` sur la carte qu'il reçoit. Or c'est l'adaptateur GeoLeaf, qui n'a
pas cette méthode — mesuré sur le bundle livré : `typeof map.getMaxBounds === "undefined"`. Le bouton
retombait donc sur `getBounds()`, la vue courante, et l'emprise du profil n'était jamais proposée. Le
test unitaire passait parce que son faux, lui, portait `getMaxBounds`. Depuis 1.5.1, le bouton lit
l'emprise DÉCLARÉE, `map.bounds` (`[[sud, ouest], [nord, est]]`), là où elle vit : dans la
configuration. Elle est non gonflée, parce que `maxBounds` est cette emprise élargie de
`boundsMargin`. `getMaxBounds()` ne sert plus que de repli, puis la vue. Une valeur malformée ne
s'invente pas : elle rend la main au repli.
```

```callout warn label="Le téléchargement — trois défauts d'un même geste, fermés"
**① Un téléchargement arrêté s'annonçait réussi.** Après « Arrêter », le contrôle affiche
« stopped » et rend le bouton ; quand `cacheProfile()` se résolvait ensuite, le gestionnaire
affichait quand même la barre à 100 %, le compte et une notification de succès. Il lit
désormais le `cancelled` que porte le résultat, et se borne à relire le statut et les icônes.

**② « Arrêter » disparaissait sous le téléchargement suivant (1.8.2).** La barre, qui porte
le bouton, se masque deux ou trois secondes après la fin d'un geste (succès, échec, vidage, arrêt) :
quatre minuteries, qu'aucun geste suivant n'annulait. Un second téléchargement lancé dans ce délai
perdait sa barre et ne pouvait plus être arrêté. `cache/progress-bar.ts` n'en tient plus qu'une par
barre, annulée par le geste qui commence. Éprouvé par `e2e/55`.

**① bis — Un téléchargement qui n'a pas eu lieu s'annonçait réussi aussi (1.6.3).**
`cacheProfile()` RÉSOUT avec `{ error }` quand rien n'est téléchargé : un second clic pendant
qu'un téléchargement arrêté finit sa page (« Already caching »), un cache désactivé. Seul
`cancelled` était lu : le contrôle affichait « 0 ressource », puis « Profil téléchargé : 0 B ».
Un résultat portant `error` rejoint la branche d'échec, avec son motif.

**③ La zone était perdue par la liste des couches.** Les deux moitiés de la sélection — les
couches cochées et la zone — vivent dans un seul enregistrement, que deux chemins lisaient,
modifiaient et réécrivaient sans s'attendre. La liste lit au DÉBUT de sa sauvegarde et écrit après
tout son travail DOM : une zone enregistrée dans cet intervalle était écrasée, et le
téléchargement repartait alors **sans emprise du tout**. L'ouverture du volet est elle-même
un de ces écrivains (`populate()` sauvegarde l'état initial d'un profil qui n'en a pas). Les deux
passent maintenant par `cache/selection-writer.ts`, qui enchaîne les lire-modifier-écrire : chacun
relit ce que le précédent a écrit. ⚠️ La sérialisation vaut pour **cet onglet** — le magasin n'a
pas de compare-and-set, et deux onglets du même profil peuvent encore s'écraser.
```

```callout warn label="OU-06 — le rapatriement est la seconde phase, pas un second téléchargement"
Depuis R9 (06/09/2026), le bouton « Télécharger » fait deux choses : les **ressources** (fichiers de
configuration, icônes, blobs statiques, tuiles) puis les **entités** des couches déclarant
`offline.source`. Le second temps a son propre canal, `geoleaf:offline:pull-progress`, et son propre
rendu — `updateProgress` lit des OCTETS sur un ensemble dont la taille avait été estimée d'avance,
un rapatriement compte des ENTITÉS et peut n'avoir aucun dénominateur. Passer l'un dans l'autre
affichait « 3000 / 1 files ».

🛑 **Et la barre ne bouge que si la source a servi son total.** Sans `numberMatched`, le
dénominateur vaut le compteur : un rapport de 1 qui collerait la barre à 100 % dès la première page
et l'y maintiendrait. Le texte compte quand même — compter est vrai —, la barre garde ce que la
phase des ressources y a laissé.

⚠️ **Le rapatriement lui-même n'est PAS ici.** Il est dans le core (`cache/pull-declared-layers.ts`),
et le §« Ce qu'il ne fait pas » reste donc exact : le plugin ne télécharge toujours rien lui-même. Le
motif est celui d'`eviction-notice.ts` — sur `deploy-core`, où ce plugin n'existe pas, le
rapatriement a quand même lieu ; seule la barre manque.
```

```callout warn label="OU-15 — la moitié que la bande du core a délibérément abandonnée"
La bande `.gl-sync-banner` du core ne s'affiche plus que lorsqu'elle porte une information : sur un
profil de consultation elle répétait « Tout est envoyé » toute une session, par-dessus les pastilles
de thème, et sur un livrable c'est le seul état atteignable (`build-deploy` retire les cibles
d'écriture). **Il fallait donc que quelque chose réponde quand elle se tait**, et « est-ce que tout
est bien parti ? » est exactement la question pour laquelle on ouvre ce volet. D'où ce bloc :
les faits de la bande, **permanents, sans bouton de renvoi**. Celui que la bande dit depuis le
06/10/2026 — « connexion requise », quand une saisie attend une session — n'y est pas repris : la
session d'écriture a déjà son contrôle dans ce volet, au pré-vol.

🛑 **Il ne COMPTE rien.** Il appelle `Storage.getSyncStatus()`, la lecture unique du core. Trois
décomptes de « ce qui est dû » coexistaient déjà dans ce dépôt et divergeaient, chacun ayant choisi
son propre ensemble d'états ; le core possède cet ensemble désormais.

🛑 **Il n'attend aucun plugin.** Ce bloc demande un drain au core (`_requestOutboxDrain`), qui essaie
tout de suite ce qui est dû, délai de reprise compris. L'onglet « Données saisies » fait de même : `sync/sync-manager.ts` passe par le gestionnaire qu'enregistre
[`editor`](CDC_editor.md) quand il existe, et par le core sinon. Jusque-là il affichait
`storage.sync.unavailable` tant que personne n'avait ouvert l'éditeur, chargé à la demande, à côté
d'une saisie qu'il comptait.

Il dit aussi « gardée sur cet appareil » (`SyncStatus.kept`, une couche sans serveur) et « refusée
par le serveur » (`SyncStatus.refused`), et se met à jour quand un autre onglet change la file.

⚠️ **Le montage se fait dans `buildContent`, jamais par insertion dans `#gl-cache-panel-body`** :
les deux initialisateurs d'onglet vident ce nœud, et un aller-retour d'un onglet à l'autre
reconstruit ce corps entièrement. Corollaire : les écouteurs sont enregistrés dans
`self._eventCleanups`, et `initializeExportContent` relâche le contrôle précédent — le volet
n'appelle jamais `onRemove` d'un onglet à l'autre, donc sans cela chaque aller-retour empilerait un jeu
d'écouteurs de plus.
```

```callout info label="OU-03 — une couche vaut une couche, quelle que soit la PROVENANCE de sa config"
Une couche déclare sa configuration de **deux** façons : par un fichier (`configFile`) ou en ligne
(`inlineConfig`, ce que `expandLayerTemplates` produit pour chaque instance de `layerTemplates`).
**Le sélecteur doit être indifférent aux deux**, et c'est une propriété gardée —
`src/__tests__/templated-layer-selector.guard.test.ts`, qui compare systématiquement une couche
en ligne à une couche à fichier servant de témoin.

🛑 **Elle ne l'était pas, et le défaut a vécu jusqu'au 07/08/2026.** Les trois sites du
sélecteur branchaient sur `configFile` seul : mesuré en navigateur sur le profil de banc d'alors, les 42 couches
apparaissaient mais les **24 templatées** se rendaient avec leur identifiant technique à la place
du libellé, sans style et **sans sélecteur de style** — et leur état de cache était **toujours
faux**, `searchUrls` restant vide. Corrigé aux trois sites ensemble ; après correctif, 0 des 24.

⚠️ **La cause racine était dans le CORE, pas ici** : `inlineConfig` était la seule forme de config
dont le chemin de données ne se dérivait qu'avec `layerDataPath`, helper interne au core que ce
plugin n'a pas le droit d'importer. C'est `expandLayerTemplates` qui normalise désormais `dataFile`.
Un correctif purement local aurait dû redériver ce chemin ici — deuxième endroit libre de diverger.

✅ **Et la colonne géométrie est réparée du même jour, pour une cause DISTINCTE** — elle
affichait `-` sur 38 des 42 lignes, **dont 14 des 18 couches directes**, ce qui prouvait que
l'`inlineConfig` n'y était pour rien. Deux défauts empilés : `getLayerGeometryType` lisait
`geometryType` seul, alors que le schéma en fait un **alias de `geometry`** (ANO-007) que 18 des
24 configs ne déclarent pas ; et la table i18n de la cellule était keyée sur le vocabulaire
**GeoJSON** quand les configs portent le vocabulaire **profil**, donc elle ne traduisait jamais
rien. La résolution de l'alias vit maintenant en **un seul endroit** pour tout le dépôt —
`packages/core/src/kernel/config/layer-geometry.ts`, publié au `exports` du core.
```

```callout info label="OU-03 — l'état de cache d'une couche se juge sur sa DONNÉE (1.8.9)"
La colonne « Cache » d'une ligne de couche dit l'un des états ci-dessous (`LayerCacheState`,
`cache/layer-selector/cache-cell.ts` → `renderLayerCacheCell`), les mêmes à la première
construction de la ligne et à sa mise à jour après un téléchargement :

| État          | Ce que la ligne dit                                             | Quand                                                                 |
| ------------- | --------------------------------------------------------------- | --------------------------------------------------------------------- |
| `cached`      | « En cache » (`storage.layers.cached`)                          | le fichier qui porte les entités de la couche est dans le manifeste   |
| `missing`     | « Non téléchargé » (`storage.layers.notCached`)                | il n'y est pas, même si la configuration de la couche y est           |
| `unavailable` | « Non disponible hors ligne » (`storage.layers.notAvailableOffline`) | la couche est lue par emprise : son fichier n'est jamais téléchargé |
| `online` | « En ligne seulement » (`storage.layers.onlineOnly`) | la couche n'a pas de fichier de données et nomme une source lue sur le réseau, que la préparation ne télécharge pas ; sa ligne est estompée, sa case désactivée et décochée, et elle sort de la sélection écrite, comme une couche lue par emprise (`data-offline-unavailable="online"`). La sélection la nomme à part (`describedLayers`) : la préparation garde sa configuration et ses styles, sans sa donnée, pour qu'un démarrage hors réseau la connaisse |

`layer-stored-data.ts` lit la configuration de la couche et dit quel fichier porte ses entités
(`layerStoredData`), puis sous quelle adresse la préparation le range (`storedDataAddress`) :

- **un fichier de données** (`data.file`, sous `data.directory`, `data` à défaut ; la clé normalisée
  `dataFile` passe avant) — l'état se lit à cette adresse ;
- **un fichier de greffon téléchargé entier** (`data.url` en `.fgb`, sans `data.bbox`) — l'état se
  lit à cette adresse ;
- **un fichier de greffon lu par emprise** (`data.url` en `.fgb` avec `data.bbox`) — `unavailable`,
  quoi que tienne le manifeste : aucun téléchargement ne peut retourner son état ;
- **une source lue sur le réseau et non téléchargée**, sur une couche sans fichier de données
  (`data.url` — un GeoTIFF de `cog`, un autre fichier distant —, `data.raster`, `data.vectorTiles`,
  `data.realtime` sans instantané) — `online`, quoi que tienne le manifeste : sa configuration
  stockée ne dit rien de ce qu'elle montre, et l'état ne cherche aucune adresse. Deux sources
  gardées par d'autres voies ne sont pas jugées ici : une couche raster qui déclare
  `offline: true` avec ses `offlineBounds` (ses tuiles sont préparées), et une couche qui déclare
  `offline.source` (ses entités sont rapatriées dans la base locale) ;
- **rien à télécharger, ou rien que cette lecture puisse juger** (couche vide, et les deux cas
  ci-dessus) — seule sa configuration est stockée, et c'est elle que l'état lit.

Une couche dont la configuration ne se lit pas retombe sur le `dataFile` de son descripteur.

🛑 **L'état cherchait les deux adresses et prenait l'une ou l'autre** : une couche dont la
configuration était stockée et les entités non se lisait « En cache », et revenait vide hors
réseau. Pour une couche décrite par un fichier, l'adresse de la donnée n'était même pas cherchée —
`dataFile` est la clé normalisée, qu'une configuration brute ne porte pas.

🛑 **Une couche lue par emprise est dite indisponible sur sa ligne, pas trouvée vide hors réseau.**
La préparation ne télécharge que des fichiers entiers. La ligne est grisée, son infobulle dit
« Non disponible hors ligne », elle porte `data-offline-unavailable="windowed"`, et sa case est
désactivée et décochée — quoi que dise une sélection enregistrée auparavant : la couche ne fait
donc plus partie de ce qui est téléchargé. Un cache de profil éteint passe avant : rien n'est
préparé du tout, et c'est ce que la ligne dit.

⚠️ **Les deux règles sont une COPIE de celles de la préparation du core**, que son `exports` ne
publie pas : le nom d'un fichier de données, et quel fichier de greffon est téléchargé entier.
`src/__tests__/layer-stored-data.parity.test.ts` joue les deux côtés sur la même table et rougit à
la première divergence. ⚠️ `layer.layerDir` reste celui que `core.populate()` dérive : sans lui,
l'adresse construite ici n'est pas celle que la préparation a écrite, et l'état redevient faux en
silence — ce que tient toujours `templated-layer-selector.guard.test.ts`.

Tenu par `src/__tests__/layer-stored-data.test.ts`.
```

Les tests qui couvrent ces lignes : `packages/plugins/offline-ui/src/__tests__/`, dont une
sous-suite `integration/` qui vérifie la jonction avec le core, **plus une suite sur le paquet
construit** (`vitest.bundle.config.ts`, script `test:bundle`) — ce que seuls **ce plugin et le
core** portent. ⚠️ Cette phrase citait [`editor`](CDC_editor.md) : il n'a **ni**
`vitest.bundle.config.ts` **ni** script `test:bundle`. Le relevé se dérive, il ne se recopie pas :
`grep -l '"test:bundle"' packages/*/package.json packages/plugins/*/package.json`.

---

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Le détail de chaque comportement est dans la ligne de `## Fonctionnalités` citée.

- **Noms et rôles.** Le volet porte le titre que lui donne l'interface. « Préparation » et « Données
  saisies » sont des onglets aux flèches, Début et Fin ; les trois replis portent `aria-expanded` ; la
  barre de téléchargement est un `progressbar` nommé ; une cellule de cache dit son état en mots, le
  glyphe caché (OU-21).
- **Clavier.** À l'ouverture, le focus va au titre du volet ; Échap le ferme et rend le focus à son
  bouton — l'un et l'autre portés par l'interface.
- **Annonces.** Le statut de synchronisation, le verdict « Puis-je partir ? » et la version neuve sont
  dits par l'annonceur partagé, quand ils changent (OU-20, OU-21). Aucun n'est une région vivante : un
  lecteur d'écran y lit les textes bout à bout, boutons compris. Un résultat d'erreur n'est pas annoncé comme un succès.
- **Reflow.** Dans un volet étroit, le tableau des couches cache la colonne de géométrie et coupe les
  mots trop longs (`css/cache-control.css`).
- **Langue.** Chaque libellé vient du dictionnaire du paquet (six langues, catalogue gardé par
  `src/__tests__/lang-catalogue.test.ts`) ; dates et tailles sont formatées dans la langue de la
  carte, pas dans celle de la page hôte.
- **Gardes.** `e2e/115-form-plugins-keyboard.spec.ts` (les onglets aux flèches, Échap),
  `e2e/112-a11y-surfaces.spec.ts`, `e2e/118-reflow-and-spacing.spec.ts` ;
  `src/__tests__/offline-ui-a11y.test.ts`, `sync-status-block.test.ts`.

---

## Configuration

**Aucun `config.ts`, et un seul bloc propre : sa clé de visibilité.** Le plugin déclare
`modules.offline-ui.showButton` comme clé **canonique** de son bouton, dans la fonction de menu de
`ui/cache-button/toolbar-registration.ts`, avec `ui.showCacheButton` en **repli** ; c'est le core
qui les lit, dans cet ordre (`kernel/ui/ui-slot-builder.ts`). Pour tout le reste il lit des clés du
**core**, au moment de s'en servir : le gate du hors-ligne, celui de l'ouvrier de service, l'option
de cache des tuiles, le profil actif et son chemin de base, et les fonds de carte. La liste exacte
se dérive : `grep -rn "coreConfigGet" packages/plugins/offline-ui/src/ --include=*.ts`.

La capture de la carte, elle, est inconditionnelle : `ui/cache-button/button-control.ts` ne rend aucun
bouton, il **capture** la carte réelle pour le volet et ne lit aucune clé. La visibilité appartient à
la fonction de menu seule.

➡️ **La table de configuration du système est dans [`offline.md`](../capacites/offline.md), et elle
n'est pas dupliquée ici.** C'est le partage de propriété entre les deux fiches : la capacité possède
la configuration et les signaux **émis**, le plugin possède les surfaces et les signaux **écoutés**.

---

## Contrat exposé

### Internationalisation — l'espace et le préfixe des clés DIFFÈRENT

Le dictionnaire est enregistré sous l'espace **`offline-ui`**, mais **toutes ses clés portent le
préfixe `storage.`**. Ce n'est pas une incohérence laissée en place : c'est une **surface de
surcharge** que des profils livrés utilisent déjà, et la renommer les casserait sans avertissement.
Le motif est écrit dans `entry.ts`.

**Tout libellé du volet passe par ce dictionnaire.** Un
bouton de repli porte en nom accessible le titre de la section qu'il replie. Restent hors
catalogue, délibérément : les unités `min` / `h` / `j`, les lettres cardinales, le mot « Quota »,
et le séparateur « : ». Les unités de taille n'y sont pas non plus, et ne sont plus écrites en dur
(1.8.0) : `utils/size-format.ts` les demande à `Intl.NumberFormat` dans la langue active
(« 18,07 Mo » en français), et retombe sur `MB` / `GB` sur un moteur sans unités. `src/__tests__/lang-catalogue.test.ts` tient deux
choses : toute clé `storage.*` lue par le code est déclarée, et les six langues portent les mêmes
clés, sans valeur vide.

Chaque langue est un fichier à part (1.8.11) : la page télécharge la sienne et aucune autre, par
`GeoLeaf.I18n.registerLang` ([noyau](../CDC_kernel.md), « Une seule langue téléchargée »). Le
service worker garde celle qu'il a vue passer ; la préparer avant la première coupure reste à faire.

### Événements écoutés

Le vocabulaire du plugin est centralisé dans une constante unique (`cache/cache-control-types.ts`) —
ce qui évite que deux écouteurs du même paquet ne divergent sur une chaîne.

| Signal                                                                           | Émetteur                                                                                                                                                                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf:cache:completed`                                                        | La capacité [`offline`](../capacites/offline.md)                                                                                                                                                  |
| `geoleaf:cache:cleared`                                                          | idem                                                                                                                                                                                              |
| `geoleaf:cache:progress`                                                         | idem                                                                                                                                                                                              |
| `geoleaf:cache:clear-progress`                                                   | idem                                                                                                                                                                                              |
| `geoleaf:offline:pull-progress`                                                  | idem — la SECONDE phase d'un téléchargement, le rapatriement des entités (R9). Rendu par `updatePullProgress`, distinct de `updateProgress` qui compte des OCTETS sur des ressources pré-estimées |
| `geoleaf:profile:loaded`                                                         | Le core, hors de la capacité                                                                                                                                                                      |
| `geoleaf:cache:cancelled`                                                        | La capacité [`offline`](../capacites/offline.md) — `CacheManager.cancelDownload()`, depuis le 03/08/2026                                                                                          |
| `geoleaf:storage:quota-exceeded`                                                 | La capacité [`offline`](../capacites/offline.md) — écouté par `core/engine-signals.ts`                                                                                                            |
| `geoleaf:toolbar:action`                                                         | Le kernel                                                                                                                                                                                         |
| `geoleaf:offline:outbox-queued`                                                  | La capacité [`offline`](../capacites/offline.md) — OU-15, depuis le 06/09/2026                                                                                                                    |
| `geoleaf:offline:outbox-drained`                                                 | idem                                                                                                                                                                                              |
| `geoleaf:offline:quarantine-exited`                                              | idem — écouté par `cache/quarantine-block.ts`, OU-17                                                                                                                                              |
| `geoleaf:connector:authenticated`, `token-refreshed`, `signed-out`, `auth-error` | Le plugin [`connector`](CDC_connector.md) — écoutés par `cache/preflight-block.ts`, qui relit la session, OU-16                                                                                   |
| `geoleaf:sw:update-waiting`                                                      | Le kernel (`kernel/storage/sw-register.ts`, core ≥ 3.15.0) — écouté par `core/sw-update-banner.ts`, OU-20                                                                                         |
| `geoleaf:sw:updated`                                                             | idem — le bandeau se retire si plus rien n'attend                                                                                                                                                 |
| `geoleaf:app:ready`                                                              | Le core — l'état est relu à chaque boot : l'événement d'attente n'est dit qu'une fois par worker                                                                                                  |

⚠️ **L'inventaire se dérive, il ne se recopie pas.** Ce que la capacité émet :
`grep -rn "dispatchEvent\|CustomEvent(" packages/core/src/capabilities/offline/ --include=*.ts | grep -o "geoleaf:[a-z:-]*" | sort -u`.
Ce que ce plugin écoute :
`grep -rn "addEventListener\|events.on(" packages/plugins/offline-ui/src/ --include=*.ts | grep -o "geoleaf:[a-z:-]*" | sort -u`,
plus `geoleaf:toolbar:action`, que ce grep ne voit pas : il est écouté par `onToolbarAction` de
`@geoleaf/host-runtime` (`ui/cache-button/toolbar-registration.ts`), qui porte le nom de l'évènement.

Deux signaux de la capacité n'ont pas d'écouteur **ici**. `geoleaf:offline:write-conflict` est
laissé à l'hôte. `geoleaf:cache:evicted`, et c'est délibéré : son écouteur a été **remonté dans
le core** le 16/08/2026
(`packages/core/src/kernel/storage/eviction-notice.ts`) parce qu'il était le seul du dépôt — sur
`deploy-core`, qui n'embarque pas ce plugin, l'alerte partait dans le vide. Le rétablir ici
afficherait deux notices sur `deploy-full`. **L'utilisateur est donc bien informé de l'éviction**,
sur toutes les variantes et non sur les seules qui portent cette interface.

🛑 **`geoleaf:cache:cancelled` — le verdict « il l'écoute pour rien » est RENVERSÉ, et il l'était
déjà quand cette fiche a été vérifiée.** Le 02/08/2026 la mesure était juste : deux poses
d'écouteur, zéro émetteur. Le **03/08/2026** le chantier de cache a tranché dans l'autre sens — ce
n'était pas un écouteur mort mais un **bug** : sans émission, annuler un téléchargement laissait le
panneau bloqué sur « Stopping… », bouton désactivé, sans autre issue qu'un rechargement de page.
L'écouteur avait raison ; c'est l'émetteur qui manquait, et `CacheManager.cancelDownload()` l'émet
depuis cette date.

⚠️ **Et cette fiche a conclu deux fois le contraire — le 07/08 puis en ré-mesurant le 11/08.** Le
périmètre de la mesure était le paquet du plugin ; l'émetteur est dans le core. **Une mesure dont le
périmètre exclut l'endroit où la réponse se trouve sort verte en se trompant** — et un chiffre
re-mesuré à l'identique donne toute l'apparence d'une confirmation.

| Rôle                       | Compte | Où                                                                                                                                                                                                                                                                                           |
| -------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Définition de la constante | 1      | `CACHE_EVENTS.CANCELLED`, dans `cache/cache-control-types.ts`                                                                                                                                                                                                                                |
| Poses d'écouteur           | 2      | toutes deux dans `cache/cache-control-events.ts`, mais ce sont les **deux branches d'un `if (events) … else …`** : `events.on(…)` quand le gestionnaire d'écouteurs du core est là, `addEventListener(…)` en repli sans nettoyage. Mutuellement exclusives — **un seul abonnement effectif** |
| Émetteur de **production** | oui    | `packages/core/src/capabilities/offline/cache/cache-manager.ts`, `cancelDownload()` — depuis le 03/08/2026                                                                                                                                                                                   |
| Le relevé du dépôt         | —      | ne se recopie pas : `grep -rn "geoleaf:cache:cancelled" packages/*/src packages/plugins/*/src`                                                                                                                                                                                               |

> ⚠️ **Ré-mesuré le 11/08/2026 (6.11) — les quatre citations de ce tableau étaient fausses, et
> de deux façons distinctes.** ① Les trois numéros de ligne étaient décalés **d'exactement un**
> (`:20` au lieu de `:21`, `:69`/`:125` au lieu de `:70`/`:126`) : une ligne insérée plus haut a
> suffi, et `:20` désignait dès lors `CLEARED` — **une autre constante**, ce qu'aucune relecture
> ne voit. ② Le compte des `dispatchEvent` disait **1**, il y en a **2**
> (`packages/plugins/offline-ui/src/__tests__/cache-control-factory.test.ts` n'était pas compté). Le verdict, lui, tient : **zéro émetteur
> de production**. Les citations sont ré-ancrées **par symbole** — un symbole renommé se voit,
> une ligne décalée non.

⚠️ **Ce que le défaut a coûté reste bon à garder.** Tant que rien n'émettait, la suite prouvait
qu'un écouteur réagit correctement à un signal que **rien n'envoie jamais**, et sortait verte en le
prouvant : un vert de test ne vaut pas chemin câblé. Les deux `dispatchEvent` de test sont toujours
là — ils ne sont simplement plus seuls.

⚠️ **En revanche, l'écouteur n'est PAS posé deux fois** : cette phrase l'a affirmé, c'est faux, et
ça l'était déjà. Les deux poses de `cache/cache-control-events.ts` sont les **branches d'un
`if (events) … else …`** — `events.on(…)` quand le gestionnaire d'écouteurs du core est présent,
`document.addEventListener(…)` en repli sans nettoyage. Elles ne peuvent pas s'exécuter ensemble :
ni double abonnement, ni double appel.

**Le geste est fait, et c'est la première branche qui a été prise.** L'annulation existe, traverse
bien la chaîne jusqu'au `Downloader`, et **se dit** désormais : le moteur émet le signal depuis le
03/08/2026, l'écouteur remet la barre de progression à zéro et réactive le bouton.
⚠️ L'émission est posée dans l'**orchestrateur** (`CacheManager`) et non dans le `Downloader` :
celui-ci est aussi appelé par des chemins internes, et l'on veut un émetteur par **intention**, pas
par mécanisme.

✅ **Les trois signaux du sens inverse sont refermés, chacun autrement — et c'est le partage qui
instruit.** ① La **disponibilité de la base** n'a pas reçu d'écouteur : le signal a été **retiré du
moteur** le 03/08/2026. Il ne portait aucune charge utile et se déclenchait à chaque ouverture de
base, donc à chaque démarrage — une notification par boot est du bruit, et un écouteur qui se
contenterait de journaliser aurait fermé le compteur à la lettre sans rien apporter.
② Le **dépassement de quota** est écouté **ici** depuis la même date (`core/engine-signals.ts`), en
ton _erreur_ : le navigateur a refusé une écriture, la capture suivante peut ne pas tenir.
③ L'**éviction par budget** est rendue **par le core** depuis le 16/08/2026
(`kernel/storage/eviction-notice.ts`), sur un chemin de boot inconditionnel — donc sur toutes les
variantes livrées, et pour ses deux émetteurs. ⚠️ **Ne pas la restaurer ici « pour l'interface
riche »** : les deux écouteurs afficheraient deux notices sur `deploy-full`. Sa clé,
`storage.notif.cacheEvicted`, est celle des dictionnaires du core, lus avant ceux d'un plugin.
La copie que portait ce paquet n'a jamais été lue, et elle est retirée depuis la 1.6.2.

Ces constats étaient tous de la même famille — un vocabulaire déclaré d'un côté et non honoré de
l'autre. Ils sont **soldés**, et chacun par un geste différent : l'annulation a reçu son émetteur,
le dépassement de quota son écouteur, l'éviction sa notice in-core, et la disponibilité de la base a
vu son signal retiré faute de porter quoi que ce soit.

---

## Décisions de conception

| Décision                                                                | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Alternative écartée                                                                                           |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| **Interface et moteur dans deux paquets**                               | Le moteur est in-core parce que le rejeu et la base doivent exister sans plugin ; l'interface est un plugin parce qu'un profil sans hors-ligne ne doit pas la payer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Tout in-core, ou tout en plugin                                                                               |
| **Aucun namespace monté**                                               | Le plugin n'a rien à exposer : il est fait de CSS, de dictionnaires, d'une fonction de menu, d'un volet et d'effets de bord. Une façade vide serait un mensonge de structure que la gate validerait                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Une façade de complaisance                                                                                    |
| **Un adaptateur, pas un import du contrat du core**                     | Un plugin chargé comme module a son propre graphe : la copie importée n'était jamais initialisée, et **toute l'interface était morte dans le paquet livré**, sans erreur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Importer le contrat partagé                                                                                   |
| **Des accesseurs, pas des valeurs capturées**                           | Le moteur arrive tard, par import dynamique. Capturer à l'import donnerait `undefined` pour toujours                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Capturer les modules au chargement                                                                            |
| **La détection de disponibilité court-circuite**                        | Sans la marche intermédiaire, une interface sur un profil sans hors-ligne attendrait un signal qui ne vient jamais                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Attendre le signal inconditionnellement                                                                       |
| **Le `healthCheck` interroge une surface du CORE**                      | C'est la seule chose dont le plugin dépend vraiment. Interroger sa propre existence n'aurait rien dit d'utile                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Vérifier un membre à lui                                                                                      |
| **L'espace i18n et le préfixe des clés diffèrent**                      | Le préfixe est une surface de surcharge que des profils livrés utilisent. L'aligner sur le nom du paquet les casserait en silence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Renommer les clés                                                                                             |
| **Le bouton est invisible par défaut**                                  | Le hors-ligne est opt-in côté capacité ; un bouton visible par défaut proposerait une fonction éteinte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Un bouton visible                                                                                             |
| **Le vocabulaire d'événements est une constante unique**                | Deux écouteurs du même paquet sur deux orthographes d'une même chaîne échouent en silence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Des littéraux au site d'écoute                                                                                |
| **Sans moteur hors ligne embarqué, le volet n'est pas offert** (1.8.0)  | Le bouton lisait `modules.offline.enabled` et `modules.pwa.enabled` dans la configuration : sur un bundle sans le moteur, les deux disaient vrai, et « Télécharger » attendait `whenReady()` à jamais, sans un mot. La fonction porte `requiresCapability: "offline"` — le cœur ne le dessine pas quand la capacité, ou sa dépendance `pwa`, manque ou est éteinte — et `ensureEngineReady()` juge l'embarquement par `isCapabilityOn("offline")` (`@geoleaf/host-runtime`) avant la configuration : un appel par programme refuse et se dit. Embarqué mais jamais arrivé (son fichier bloqué), le moteur n'est attendu que 5 s : l'onglet « Données saisies » dit alors que le stockage hors ligne n'est pas disponible, et lit la file de lui-même si le moteur arrive ensuite (E2E 176)                                                                                                                                                                                                                                                                               | Garder le volet et y écrire l'absence : un bouton qui ne sert jamais, sur une variante qui ne l'aura jamais   |
| **L'estimation et le téléchargement parlent du même périmètre** (1.8.0) | La préparation du cœur saute tout zoom de plus de 30 000 tuiles et s'arrête à 200 000 au total ; l'estimation comptait tout, et annonçait « ~69,40 GB (2425840 tuiles) » pour une préparation qui a pris 18 Mo. `estimateVectorZone` applique désormais les mêmes plafonds et rend les zooms omis, que le volet écrit à côté du chiffre ; le message de fin lit `preparation.skippedZooms` et le dit au lieu d'annoncer un succès plein. Sans fond vectoriel déclaré `offline: true` — le seul que le cœur prépare depuis la zone —, la zone n'estime aucune tuile et dit pourquoi (`storage.zone.noOfflineBasemap`)                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Recompter tout au cœur : il élague le calculateur de son artefact publié, d'où la copie des deux plafonds ici |
| **Un tableau qui se remplit n'est pas une sélection** (1.8.1)           | `saveSelection()` relève les cases présentes, et ce qu'elle écrit devient la liste blanche de la préparation. Depuis la 1.8.0 un choix de zone l'appelait pendant que les lignes arrivaient : liste partielle ou vide, préparation incomplète annoncée réussie. L'attente vit dans `saveSelection()` et non chez ses appelants, parce qu'une case cochée pendant le remplissage a le même effet ; elle commence à l'ouverture du volet (`beginFill()`), pas au début de `populate()`. Un tableau qui n'a pas pu charger n'écrit rien. `handleDownload()` attend cette écriture, et demande confirmation quand la liste est vide : une liste vidée par la 1.8.0 ne se distingue pas d'un choix, elle n'est donc pas réparée d'office La question ne se pose que si le tableau, complet, offre au moins une case de couche active (`_hasPreparableLayer`, 1.8.4) : un profil sans couche préparable enregistre lui aussi `layers: []`, et la question revenait à chaque téléchargement sur un choix que personne n'avait. Un tableau en échec, ou absent, la laisse posée. |

---

## Dépendances et frontières

| Dépendance                    | Nature        | Note                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@geoleaf/core`               | **pair**      | Passé de `dependencies` à `peerDependencies` le 25/08/2026, sur tous les plugins publiés. Il reste en `devDependencies` pour la construction et les tests — un plugin ne doit pas embarquer sa propre copie du core                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ~~`@geoleaf/field-renderer`~~ | —             | ⚠️ **Ce n'est plus une dépendance du tout.** `confirmDialog` et `createFocusTrap` sont passés de `field-renderer` à `@geoleaf/host-runtime` ; le manifeste ne cite plus `field-renderer`, et le double de test qui l'aliasait vise désormais `host-runtime`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| aucun peer `maplibre-gl`      | pair          | Il ne touche pas la carte, donc pas de peer `maplibre-gl` — mais il **a** un peer depuis le 25/08/2026, `@geoleaf/core`, ligne ci-dessus. 🛑 Cette case a écrit « **aucune** dépendance pair » et « une majorité des plugins n'en déclarent aucune » : les deux sont faux depuis cette bascule — **tous** les plugins publiés déclarent au moins le core, et la question utile est devenue « avec ou sans `maplibre-gl` ». ⚠️ Elle avait déjà annoncé « 7 des **13** » jusqu'au 11/08/2026, dans la parenthèse même qui dit « se compte, ne se recopie pas ». Le relevé se dérive : `node -e "const p=require('./scripts/lib/packages.cjs'); for (const k of p.all()) console.log(k.name, JSON.stringify(k.manifest.peerDependencies\|\|{}))"` |
| `@geoleaf/host-runtime`       | développement | Utilisé, lui — journalisation, lecture de configuration, accès au namespace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

### Les arêtes statiques vers le core — et une seule vers la capacité

Le plugin atteint le core par des sous-chemins **publiés** de sa carte `exports` — la résolution des
couches d'un profil, la résolution de la géométrie d'une couche, le calcul de tuiles de la capacité
`offline` elle-même, et le contrat de synchronisation en `import type`. La liste se lit à la
commande, elle ne se recopie pas :
`grep -rn 'from "@geoleaf/core' packages/plugins/offline-ui/src/`.

Le calcul de tuiles reste **la seule** arête vers le moteur — désormais tirée depuis la voie bbox
**et** la voie corridor — et elle porte sur de l'arithmétique **sans état**, sur un module sans
import : ce qu'il importerait, le plugin l'embarquerait.

⚠️ **Le motif ne vit plus « dans la ligne de base » : il n'y a plus de ligne de base.** `BASELINE`
vaut `{}` dans `scripts/verify-plugin-core-boundary.cjs`, l'entrée `"offline-ui"` ayant été soldée.
La gate ne tolère plus ces arêtes par exemption : elle **dérive** de la carte `exports` du core la
frontière entre un sous-chemin publié et un deep import, et scanne tous les plugins du registre avec
tolérance zéro. Un plugin absent de la baseline n'est donc plus un plugin non scanné.

### Frontière avec `editor` — médiée par le core

Le plugin ne l'importe pas. Il récupère le gestionnaire `poi` **par `GeoLeaf.Sync`**, que le core
expose. C'est l'inversion qui permet à trois paquets de coopérer sans se connaître.

⚠️ **`README.md` n'est PAS dans `files[]`** — le manifeste n'y liste que `dist/`, `src/` et
`LICENSE`, et le répertoire `docs/` du paquet n'y est pas davantage. Même cas que
[`table`](CDC_table.md), et l'inverse de [`print`](CDC_print.md) et [`measure`](CDC_measure.md), qui
l'y déclarent explicitement. Vérifiable :
`node -e "console.log(require('./packages/plugins/offline-ui/package.json').files)"`.

🛑 **Absent de `files[]` ne veut pas dire absent du tarball** : npm emporte toujours le README,
quel que soit `files`. Le tarball publié de 1.7.0 le porte — vérifiable sans rien construire :
`npm pack @geoleaf-plugins/offline-ui@1.7.0 --dry-run --json`. Toute retouche du README change donc
le contenu publiable, et attend un bump.

---

## Écarts au CDC source

Le CDC `CDC_plugin-offline-ui.md` a été **consommé** en écrivant cette fiche, puis **supprimé** du
dossier de tri — ligne au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                    | Ce que dit le code                                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Le paquet s'appelle `storage`                    | **Renommé `offline-ui`.** Le nom d'origine ne survit que dans le préfixe de ses propres clés i18n, **délibérément**                       |
| Le build Lite                                    | **Caduc** — ce build n'existe plus, et la documentation le décrit encore par endroits                                                     |
| Le plugin monte un namespace                     | **Il n'en monte aucun.** L'exemption est nommée, motivée, et **vérifiée** par deux gardes                                                 |
| Le contrat de stockage est importé du core       | **Remplacé par un adaptateur** — l'import créait une seconde copie jamais initialisée, qui rendait l'interface morte dans le paquet livré |
| Les surfaces (bouton, volet, sélecteur, synchro) | ✅ **Vérifiées exactes**                                                                                                                  |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le motif du découpage moteur / interface
en deux paquets, l'historique du renommage, et les alternatives écartées de la table §Décisions.
