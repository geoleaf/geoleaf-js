---
type: spec-plugin
title: routing — le calcul d'itinéraire, utilisable sans le guidage
plugin_id: routing
package: "@geoleaf-plugins/routing"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 46e4487ac
date: 2 janvier 2027
---

# routing — le calcul d'itinéraire, utilisable sans le guidage

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/routing` ·
**Code :** `packages/plugins/routing/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (8ac30354f).** Le bouton d'un circuit s'appelle « Suivre le tracé ». Relu : les libellés cités.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (c5971d230).** commentaire et typage de suites seulement

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (e251eb57e).** Les adresses trouvées sont ramenées à l'écran ; sens d'un circuit. Relu : §Les trois boutons d'un circuit, §L'export GPX. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (a2c8d6834).** `getItinerary()` et `setItinerary()` : lire les étapes du panneau, les poser ou les vider. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (77c208441).** Conversions de types remplacées par des vérifications, même comportement. Aucun contrat ne change.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (7a692992c).** La ligne d'origine, altitudes comprises, part au guidage (`elevationLine`) ; le reste de la fiche n'a pas été rouvert.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (08dfcbb0b).** Version 3.2.0 : export GPX d'un itinéraire et d'un circuit. Relu : §Les trois boutons d'un circuit, §L'export GPX, §API publique. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Version 3.1.0 : en-tête `X-Client-Id` vers le seul serveur public de Valhalla, crédit du tracé dans le panneau sur un téléphone, feuille de style resserrée. Relu : §Configuration et le panneau. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (631d1fad4).** Routing 3.0.0, moteurs IGN et BRouter. Relu : §Les fournisseurs, §Configuration, les refus et le chargement à la demande. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (7a319e8c8).** Routing 3.0.0 : plus de moteur par défaut ; sans adresse, aucun calcul, et la console nomme la clé. Relu : §API publique, §Configuration, sur l'adresse du moteur. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (e2983f2a6).** README du paquet remis d'accord avec le code, version en patch ; aucun code ne change. Fiche relue contre le code le même jour.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (44440c43d, b0916f48d).** `160c874a7` : « Y aller » pose l'arrivée et part de la position suivie (§La destination ouverte depuis une fiche). `35e2bbc95` : la carte qui reçoit les épingles est vérifiée membre par membre ; aucun comportement ne change. `b0916f48d` : deux libellés écrits deux fois n'ont plus qu'un texte, sans changer à l'écran. Itinéraire à côté des onglets ; saisie continue, une épingle par étape ; un calcul impossible se dit à l'écran. Relu : l'interface et les erreurs.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : le panneau s'ouvre par la fonction de menu `routing.panel` et vit dans un volet que l'interface place (§Le panneau), les surfaces mesurées par le cadrage sont celles de la nouvelle interface (§Le cadrage). Au téléphone, la feuille s'abaisse pendant le choix sur la carte. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (cf6ecd834, b1498f85c).** Une ligne de part et d'autre de 180° prend le court chemin (§Le cadrage après calcul). `b1498f85c` ne touche qu'un test. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (a468e01be).** Commentaires seulement : la mesure des noms de champs ne nomme plus un profil retiré. Aucun comportement ne change. Non relu : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**.

> ⚠️ **Cette fiche a d'abord décrit un paquet qui venait de naître**, dont le calcul d'itinéraire
> n'était pas écrit. Calcul, normalisation des deux moteurs, panneau et passage au guidage sont
> livrés depuis (à partir du 21/08/2026) ; les sections datent ce qu'elles décrivent, et celles
> qui décrivent du code non encore livré le disent à leur place.

---

## Périmètre

### Ce que le plugin fait

- Il **calcule** un itinéraire entre deux points ou plus, par un fournisseur externe interchangeable.
- Il **normalise** la réponse du fournisseur vers un modèle unique, `RouteResult`, dont la forme est
  celle du modèle OSRM.
- Il **publie** la géométrie obtenue par la couture prévue à cet effet ; il ne dessine pas lui-même.

### Ce qu'il ne fait pas

- **Aucun guidage.** Pas de recalcul sur écart, pas d'énoncé de manœuvre, pas de suivi de position.
  C'est `@geoleaf-plugins/navigation`, un paquet distinct.
- **Aucun rendu propre.** Il ne crée ni source ni couche MapLibre : un pipeline de rendu parallèle
  est précisément la dette que la capacité `route` du cœur a dissoute.
- **Aucun fournisseur embarqué.** Il n'héberge pas de moteur de routage ; il en appelle un.
- **Aucun secret dans le profil.** Une clé d'instance protégée ne passe que par `configure()`, à
  l'exécution (voir « API publique ») ; un endpoint qui ne commence pas par `https://` est refusé,
  comme le fait déjà `geocoding`.

🛑 **Pourquoi DEUX paquets et non un seul.** Le calcul a de la valeur seul — un opérateur qui veut
« l'itinéraire jusqu'à ce point » n'a pas besoin d'être guidé. Le guidage, lui, n'a aucune valeur
sans le calcul. **La dépendance est asymétrique, donc la frontière est là.** Un paquet unique
ferait payer le runtime de guidage à tous ceux qui ne veulent que la distance.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                                       |
| ------------ | -------------------------------------------- |
| `name`       | `routing`                                    |
| `label`      | `Routing (calcul d'itinéraire multi-étapes)` |
| `requires`   | `[]`                                         |
| `optional`   | `[]`                                         |
| `namespace`  | `GeoLeaf.Routing`                            |
| `paquet npm` | `@geoleaf-plugins/routing`                   |

⚠️ **`requires` est vide, et c'est un choix.** Le plugin appelle un fournisseur HTTP et publie sa
géométrie par la couture du cœur : il ne dépend d'aucun autre plugin. La relation qui existe va
dans l'autre sens — c'est `navigation` qui déclare `requires: ["routing"]`.

---

## Chargement — eager, et ce n'est pas un détail de performance

🛑 **`routing` se charge AVANT `GeoLeaf.boot()`, jamais paresseusement**, et la raison ne se devine
pas.

Le bouton « Itinéraire » se déclare dans le profil par un widget `action` de `feature-info`, dont
la visibilité est gardée par `requiresPlugin`. Or ce garde-là — celui du widget, à la différence de
celui des fonctions de menu — s'évalue sur `GeoLeaf.plugins.isLoaded()` **seul**. Un plugin
enregistré en `registerLazy` n'entre au registre qu'**après** son chargement.

**Conséquence** : un `routing` paresseux masquerait son propre point d'entrée, et rien ne
déclencherait jamais le chargement qui l'afficherait. Le bouton n'apparaîtrait pas, sans qu'aucune
erreur ne soit émise.

⚠️ **Ne pas « corriger » le garde pour rendre `routing` paresseux.** L'asymétrie entre les deux
gardes est consignée et assumée : la modifier changerait la sémantique de `requiresPlugin` pour
**tout profil existant**. `routing` est par ailleurs la moitié légère des deux paquets.

---

## API publique — `GeoLeaf.Routing`

| Membre                                                               | Signature                              | État         |
| -------------------------------------------------------------------- | -------------------------------------- | ------------ |
| `getConfig()`                                                        | `(): PluginConfig`                     | ✅ livré     |
| `configure(settings)`                                                | `(EngineSettings \| null): boolean`    | ✅ livré     |
| `registerProvider(id, factory)`                                      | `(string, RouteProviderFactory): void` | ✅ livré     |
| `listProviders()`                                                    | `(): string[]`                         | ✅ livré     |
| `getProvider()`                                                      | `(): ProviderIdentity \| null`         | ✅ livré     |
| `actionId()` · `circuitActionId()` · `gpxActionId()`                 | `(): string`                           | ✅ livré     |
| `addWaypoint` / `removeWaypoint` / `moveWaypoint` / `clearWaypoints` | composition                            | ✅ livré     |
| `isRoutable(waypoints)` · `maxWaypoints()`                           | `(): boolean` · `(): number`           | ✅ livré     |
| `getItinerary()` · `setItinerary(stops)`                             | étapes du panneau · `Promise<boolean>` | ✅ livré     |
| `legSummaries(route)`                                                | `(): LegSummary[]`                     | ✅ livré     |
| `routeFeatures(route)`                                               | `(): Feature[]`                        | ✅ livré     |
| `publishRoute(route)` · `clearRoute()`                               | `(): PublishOutcome`                   | ✅ livré     |
| `route()`                                                            | à figer avec l'adaptateur              | ⏳ non livré |

✅ **`listProviders()` rend `["valhalla", "osrm", "ign", "brouter"]` (3.0.0).** Les moteurs se
déclarent eux-mêmes, par un import à effet de bord de l'entrée — **jamais par un appel que l'hôte
devrait se rappeler de faire**. Un plugin dont les moteurs intégrés n'existent qu'une fois le
README lu a une configuration qui ne fait silencieusement rien.

🛑 **`configure()` est la seule porte d'une clé.** Un profil est un fichier servi : une clé n'y
s'écrit jamais. `endpoint` restait donc le seul moyen de nommer un moteur, et il ne savait porter
aucun paramètre : `endpoint` + `/route` rendait une URL fausse dès qu'une clé y figurait, et le
plugin ne joignait aucun moteur protégé. Le contrat est celui de `GeoLeaf.Isochrone.configure()`,
tout ou rien, et un refus nomme le champ sans jamais citer sa valeur. Le fournisseur reçoit ces
paramètres en second argument de sa fabrique.

🛑 **Une clé va à l'adresse donnée avec elle, ou nulle part (1.2.1).** `configure({ query })` sans
`endpoint` était accepté, et les paramètres partaient alors vers l'adresse que nomme le profil, ou
vers le moteur public, alors pris par défaut. Une `query` non vide sans `endpoint` dans le même appel est
désormais refusée — `false`, un avertissement qui nomme `query` et `endpoint`, le réglage précédent
gardé (`engine-settings.ts`) —, et `createProvider` ne remet les paramètres de l'hôte au
fournisseur que si l'adresse résolue est celle que l'hôte a donnée (`provider.ts`). Un hôte qui ne
passait qu'une clé donne l'adresse dans le même appel.

⚠️ Le registre reste une **porte** : un intégrateur y branche un moteur que ce paquet ne connaît
pas. S'il enregistre sous un id déjà pris, il remplace — c'est la raison d'être de la porte.

⚠️ **La surface est délibérément étroite.** Une méthode annoncée avant d'être résolue est pire
qu'une méthode absente : un intégrateur qui lit `GeoLeaf.Routing.route` trouve une fonction qui ne
répond rien, et le découvre à l'exécution. La façade `src/public-api.ts` ne porte aucune logique —
elle délègue, et `check-facade-purity` le vérifie.

---

## Le contrat de fournisseur

Quatre fournisseurs sont intégrés :

| Fournisseur  | Motif                                                                           |
| ------------ | ------------------------------------------------------------------------------- |
| **Valhalla** | moteur par défaut du réglage ; MIT, et son narratif localisé existe en français |
| **OSRM**     | standard de fait, et cible de normalisation (`format: "osrm"`)                  |
| **IGN**      | service public français, sans clé, DROM compris (3.0.0)                         |
| **BRouter**  | vélo et randonnée, sentiers gradués, installable chez soi (3.0.0)               |

⚠️ **Le narratif de manœuvre se demande AU SERVEUR dans la langue de l'interface**, plutôt que
d'être traduit côté client : c'est gratuit, déjà rédigé, et cela évite d'embarquer un corpus de
chaînes qu'il faudrait maintenir.

🛑 **La forme de `RouteResult` est celle du modèle OSRM, et l'identité est le point.** Elle n'est
pas « inspirée de » : elle garde ouverte, **à coût nul**, la substitution ultérieure du moteur de
guidage. Un objet de cette forme traverse la frontière d'un moteur tiers et y rend une projection
correcte — c'est mesuré, pas supposé.

⚠️ **Le modèle se fige APRÈS le corpus de fixtures, jamais avant.** L'ordre inverse conduit à
écrire les fixtures pour qu'elles entrent dans le modèle, au lieu de laisser le réel corriger le
modèle — et l'identité avec OSRM cesse alors d'être vérifiée pour devenir supposée.

### Ce que le corpus a effectivement corrigé — trois écarts qu'aucune relecture n'aurait rendus

Le corpus (`fixtures/`, capturé par `scripts/capture-route-fixtures.cjs`, **lancé à la main**) est
le MÊME trajet à trois étapes chez les deux moteurs. Le lire avant d'écrire le modèle a rendu trois
différences :

| #   | L'écart                                                 | Ce qu'un modèle figé d'abord aurait livré                                                               |
| --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| ①   | Valhalla répond en **kilomètres**, OSRM en mètres       | un trajet de 80 km rapporté comme 80 mètres, et tout seuil de guidage privé de sens                     |
| ②   | Valhalla encode sa polyline en **1e6**, OSRM en **1e5** | décodé au mauvais facteur, l'itinéraire lit **latitude −208** — pas un mauvais lieu, un lieu impossible |
| ③   | L'instance publique d'OSRM n'émet **aucun narratif**    | un runtime de guidage **muet** sur un des deux moteurs, découvert dans un navigateur                    |

### IGN et BRouter (3.0.0) — ce que chacun rend, et ce qui est reconstitué

Leur code vient par `import()` au premier calcul (`providers/builtins.ts`) ; seuls leur identifiant et
leur crédit sont dans l'entrée. Un fichier qui ne vient pas est une panne `network`. L'entrée est une
façade (`preserveEntrySignatures: "strict"`) : sans cela, un morceau importerait l'entrée sous une
seconde adresse, et le greffon s'exécuterait deux fois.

| Ce qui est lu  | IGN (`providers/ign.ts`, `normalize-ign.ts`)                          | BRouter (`providers/brouter.ts`, `normalize-brouter.ts`)                                  |
| -------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Unités         | mètres et secondes, demandées                                         | mètres et secondes, écrits en **textes**                                                  |
| Tronçons       | un par `portions[]`                                                   | **aucun** : la ligne est coupée au sommet le plus proche de chaque étape, dans l'ordre    |
| Durées         | données                                                               | `times[]`, une par sommet ; à défaut, au prorata de la distance                           |
| Manœuvres      | vocabulaire d'OSRM ; lieu = premier point du pas                      | `voicehints[]`, traduits ; départ et arrivée ajoutés à chaque tronçon                     |
| Nom de voie    | texte                                                                 | **aucun** : `name` reste vide                                                             |
| Phrase         | aucune                                                                | aucune                                                                                    |
| Modes          | `car` ; `foot` et `hike` → `pedestrian` ; `bike` → `unsupported-mode` | `car-vario`, `trekking`, `hiking-mountain` ; `foot` = randonnée limitée à la difficulté 1 |
| Aucun chemin   | 404 « No path found »                                                 | « not mapped », « no track found », « island detected », en texte et en HTTP 400          |
| Hors de portée | étape rattachée à plus de 20 km                                       | « datafile … not found »                                                                  |
| Crédit         | source et date des données (`resourceVersion`)                        | OpenStreetMap, puis BRouter par courtoisie                                                |

🛑 **L'IGN ne refuse pas un point hors de France.** Il le rattache à la route française la plus proche :
Berlin → Potsdam rend une réussite de 0 m en Alsace (`fixtures/ign-abroad.json`). Sans la limite de 20 km,
le greffon tracerait des centaines de kilomètres de trait droit.

⚠️ **La ressource est fixée à `bdtopo-osrm`.** `bdtopo-valhalla` rend le nom de voie en objet.

⚠️ **« not mapped » est un `no-route`**, comme le 171 de Valhalla et le `NoSegment` d'OSRM : aucune voie à
moins de 250 m de l'étape. Un serveur BRouter surchargé répond aussi en 400 et en texte ; il reste `http`,
sans quoi une surcharge serait tracée en trait droit.

⚠️ **Les étapes de BRouter se placent ensemble**, pour la plus petite somme d'écarts dans l'ordre. Une à
une, une étape visitée au retour prendrait le passage de l'aller.

### Ce qu'un fournisseur répond quand il ne répond pas — des raisons nommées, jamais une seule

`IRouteProvider.route()` rend un **`RouteOutcome`**, pas un `RouteResult | null`.

⚠️ **C'est un changement de contrat assumé, daté du 21/08/2026.** Le sprint qui l'a écrit n'avait
pas encore rencontré l'exigence qu'un échec soit _actionnable_ ; `null` rendait indiscernables des
causes qui appellent des phrases différentes :

| Raison             | Ce que c'est                                                                           | Ce que l'utilisateur peut faire                |
| ------------------ | -------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `timeout`          | le moteur a eu son temps et n'a pas répondu                                            | réessayer tel quel peut marcher                |
| `network`          | la requête n'a pas atteint le moteur                                                   | vérifier la connexion                          |
| `http`             | le moteur a répondu et refusé (429 quota, 400…)                                        | rien — mais le message ne doit pas le suggérer |
| `malformed`        | réponse illisible, ou dont un tronçon manque ou dont une position est hors de la Terre | rien — c'est un défaut d'un des deux côtés     |
| `no-route`         | **réponse ordinaire** : il n'y a pas de route                                          | changer de points                              |
| `out-of-reach`     | trajet trop long, ou hors de la zone du moteur                                         | raccourcir, ou ajouter une étape               |
| `unsupported-mode` | le moteur n'a pas ce mode ; rien n'est envoyé (3.0.0)                                  | choisir un autre mode                          |
| `refused`          | configuration refusée avant tout envoi                                                 | rien — c'est la configuration à corriger       |

🛑 **`no-route` est le cas qui rend le regroupement inacceptable.** Deux points sur des îles
différentes n'ont pas d'itinéraire, et le rendre par « une erreur est survenue » est un mensonge
sur la carte : cela dit à l'utilisateur de réessayer quelque chose qui ne marchera jamais.

**Le panneau et une notification le disent tous deux.** `timeout`, `network`, `http` et `refused` se lisent
« Calcul impossible : pas de connexion au serveur » : pour qui compose un trajet, c'est une seule panne. La
raison précise reste dans la réponse de l'API. Un trajet que le moteur ne sait relier nulle part — tout en
ligne droite — est signalé comme hors de la zone couverte.

⚠️ **Aucun échec ne porte de route, pas même vide.** Un `RouteResult` vide serait indiscernable
d'un itinéraire de longueur nulle, et un consommateur lisant `res.route.distance` sur un échec
afficherait « 0 m » comme une réponse.

**Les conversions vivent toutes dans l'adaptateur** (les modules `src/normalize-*.ts`), jamais dans le
modèle ni chez un consommateur. Le modèle porte des **mètres**, des **secondes**, des coordonnées
`[longitude, latitude]` et une polyline en **précision 5** — une seule voie de décodage pour tous
les moteurs.

⚠️ **`RouteStep.instruction` est donc OPTIONNEL**, et un consommateur qui écrit `step.instruction!`
est correct contre un fournisseur et blanc contre l'autre.

---

## Configuration

Le plugin lit **`modules.routing`**, et cette branche est la seule (INV-CONFIG).

| Clé                   | Type                 | Défaut            | Rôle                                                                                                                                                                                                                         |
| --------------------- | -------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`             | `boolean`            | `true`            | `false` : ni créneau ni volet (`isAvailable()`, `offered.ts`), et pas de « Démarrer le guidage » ; un profil sans la couche `layerId` est traité de même                                                                     |
| `showButton`          | `boolean`            | `false`           | propose la fonction `routing.panel` au menu (à côté des onglets par défaut)                                                                                                                                                  |
| `provider`            | `string`             | `"valhalla"`      | moteur à interroger, résolu dans le registre : `valhalla`, `osrm`, `ign`, `brouter`, ou un id enregistré                                                                                                                     |
| `endpoint`            | `string`             | `""`              | base URL du moteur ; vide = aucun moteur, rien ne se calcule                                                                                                                                                                 |
| `timeoutMs`           | `number`             | `10000`           | délai accordé au moteur avant **abandon** de la requête                                                                                                                                                                      |
| `clientId`            | `string`             | `"geoleaf.dev"`   | Nom envoyé en `X-Client-Id` à `valhalla1.openstreetmap.de`, qui demande aux logiciels de s'identifier, et à aucun autre serveur. Y mettre celui de l'application. Un nom qu'un en-tête ne peut porter retombe sur le défaut. |
| `maxWaypoints`        | `number`             | `10`              | plafond d'étapes ; au-delà, l'ajout est **refusé** (raison `cap-reached`, limite portée par `limit`)                                                                                                                         |
| `profile`             | `string`             | `"car"`           | mode de déplacement — `car`, `foot`, `bike` ou `hike`. Un jeton inconnu **retombe** sur `car`, il n'est jamais transmis au moteur                                                                                            |
| `modes`               | `string[]`           | `[]`              | modes proposés dans le volet, dans cet ordre ; sous deux, aucun sélecteur. Jeton inconnu et doublon écartés ; si `profile` n'y figure pas, le premier est choisi                                                             |
| `maxHikingDifficulty` | `number`             | `3`               | sentier le plus difficile accepté en `hike`, entier de 0 à 6 (échelle SAC) ; hors plage, retombe sur 3                                                                                                                       |
| `layerId`             | `string`             | `"routing-route"` | couche du profil où la géométrie est publiée                                                                                                                                                                                 |
| `labelField`          | `string \| string[]` | `"name"`          | propriété(s) du POI portant son libellé — **aussi nommée(s) dans `payloadFields`** ; la première présente et non vide gagne                                                                                                  |

**Le mode `hike` (1.2.0)** demande à Valhalla son mode piéton avec
`costing_options.pedestrian.max_hiking_difficulty`. Le défaut du moteur vaut 1 et évite les sentiers
de montagne : sur La Flégère → Lac Blanc (`fixtures/valhalla-hike-t*.json`), un long détour par les
pistes au lieu du sentier. OSRM et l'IGN ne graduent pas leurs chemins : `hike` y est leur profil
piéton. BRouter reçoit la difficulté par `profile:SAC_scale_limit`. Les
requêtes des trois autres modes sont inchangées.

**Le sélecteur de mode (1.2.0)** — `src/ui/mode-picker.ts`, des boutons radio natifs. Il n'existe que
si `modes` en propose au moins deux ; sinon le contrôleur ne fournit pas `modes` au volet, et une
carte existante ne change pas. Changer de mode efface le tracé et garde les étapes. Un guidage en
cours garde le mode de l'itinéraire qu'il suit.

⚠️ **Le délai est tenu par un `AbortController`, pas par une promesse en course.** Une course
laisse la requête vivre : un moteur lent garde une connexion et une place de quota pour une
réponse que personne ne lira. L'abandon est ce qui fait qu'un délai dépassé ne coûte rien au
moteur.

⚠️ **Une valeur nulle ou négative n'est PAS honorée**, elle retombe sur le défaut : `0` abandonnerait
chaque requête avant qu'elle parte, ce qui est indiscernable d'un moteur qui ne répond jamais.

🛑 **Aucun moteur par défaut (3.0.0).** Sans adresse, `createProvider` rend `null`, la console nomme
`modules.routing.endpoint`, et rien ne se calcule. L'ancien défaut était le serveur public de FOSSGIS :
ses conditions (volume pour toute l'application, crédit avec lien, pas d'usage commercial essentiel)
s'imposent à qui publie la carte, et le greffon les acceptait à sa place. L'adresse reste utilisable,
déclarée par le profil : les cartes de démonstration le font.

🛑 **Un `endpoint` qui ne commence pas par `https://` est REFUSÉ, jamais rétrogradé, et jamais
remplacé en silence.** Le repli est la partie dangereuse, pas
l'acceptation : il rendrait un itinéraire qui marche, donc personne ne découvrirait que l'endpoint
configuré a été ignoré. Une requête de routage porte où quelqu'un se trouve et où il va.

⚠️ **Et c'est là que le décalque sur `geocoding` s'arrête délibérément.** Ce plugin-là retombe sur
son fournisseur par défaut quand la valeur est inutilisable — ce qui est juste pour une barre de
recherche : un mauvais résultat se voit, et l'utilisateur retape. C'est faux ici. Router quelqu'un
par un moteur qu'il n'a pas choisi, parce que celui qu'il a choisi était mal configuré, est une
substitution silencieuse sur une décision qui lui appartient.

⚠️ **`showButton` vaut `false` PAR DÉFAUT** : le plugin n'a de sens qu'avec un moteur configuré, et
une fiche ouvre déjà le panneau. Les profils de démonstration mettent la clé à `true`.

🛑 **`labelField` accepte une LISTE depuis le 26/08/2026, et ce n'est pas une commodité.** Le
bouton se déclare **par couche** dans le profil, alors que ce réglage est **global au plugin** —
et les couches ne s'accordent pas sur le nom de leur libellé. Mesuré sur le profil de banc d'alors : `Name`
(aires protégées), `NAME` (sites WDPA), `species` (GBIF), `place` (épicentres). Une valeur unique
ne pouvait donc en nommer qu'une seule, les trois autres arrivant **sans nom**, avec des
coordonnées à la place. La liste est ordonnée, la première propriété présente et non vide gagne,
et la forme chaîne reste acceptée — elle vaut une liste d'un.

⚠️ **On ne devine toujours pas.** Prendre « la première propriété de type chaîne » nommerait une
destination d'après un code de statut ou un identifiant, sans que l'utilisateur puisse savoir
pourquoi. Les candidats sont nommés par l'intégrateur, ici comme avant.

⚠️ **`profileKey` doit rester sous `modules.<id>.*`** — la même branche que `config.ts` lit. Écrire
`ui.showRouting` produit un plugin qui lit sa configuration à un endroit et obéit à un autre : le
bouton reste invisible, et rien dans la sortie ne dit pourquoi.

---

## Le panneau

La fonction de menu `routing.panel` ouvre un volet, que l'interface du cœur place : à gauche de la
carte sur un écran large, dans la feuille d'un téléphone. Un itinéraire se compose **à côté** de la
carte, puisqu'on regarde le tracé pendant qu'on modifie les étapes.

| Pièce                     | Où                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------ |
| Fonction de menu          | `src/entry.ts`, `functions` : `routing.panel`, volet, accès direct du menu principal |
| Déclaration du volet      | `src/entry.ts` → `registerPane` de `@geoleaf/host-runtime`                           |
| Identifiant               | `routing` (`PANE_ID`, `src/ui/itinerary-panel.ts`)                                   |
| Élément adopté            | `.gl-routing-panel`, rangé hors de vue par `parkElements` tant que rien ne l'ouvre   |
| Construction à la demande | `onOpen` du volet → `ensurePanel()`, sans effet si le panneau existe déjà            |
| À la fermeture            | `onClose` → `stopPicking()` : le clic attendu sur la carte s'arrête                  |
| Proposé ou non            | `isAvailable` → `isRoutingOffered()`, le même verdict que le créneau du module       |
| Ouverture par le greffon  | `showPane("routing")`                                                                |

Le greffon ne dessine ni titre, ni bouton de fermeture, et n'écoute pas Échap pour se fermer :
l'interface s'en charge.

🛑 **Fermer n'est pas détruire.** `close()` demande à l'interface de masquer ; l'itinéraire saisi
survit. `destroy()` détache. Perdre son point de départ en refermant un volet serait la même faute
que le bouton du POI qui l'écraserait.

Un démontage suivi d'un nouveau montage ne laisse qu'un volet : gardé par
`e2e/75-remount-plugins.spec.ts`.

### Ce que la feuille de style tient

- **Le texte suit la taille du volet.** Le panneau ne déclare pas de taille à lui, et un champ de
  saisie reprend `font-size: inherit` : un champ n'hérite pas de la page tout seul.
- **Une couleur est un jeton qui CHANGE avec le thème.** `--gl-color-text` et `--gl-color-border`,
  déclarés sur `:root` à partir d'un `var()`, y sont calculés une fois : le thème sombre ne les
  atteint pas. Le panneau lit `--gl-color-text-main`, `--gl-color-border-soft` et, pour ses champs et
  ses boutons, `--gl-color-border-field` (3:1).
- **Un bouton de ligne se dessine en glyphe** — `↑`, `↓`, `×` (`glyphButton`, `src/ui/step-list.ts`) —
  et porte son nom entier dans `aria-label` : « Monter « Gare » ». Écrites en toutes lettres, ces
  phrases chasseraient le nom de l'étape.

### Ce que la liste d'étapes dessine

Une grille de trois lignes de texte — rôle, nom, tronçon — et un amas de contrôles qui les
enjambe. ⚠️ **Les lignes sont déclarées EXPLICITEMENT** : `grid-row: 1 / -1` ne compte que les
lignes de la grille **explicite**, donc avec des rangées auto-placées `-1` retomberait sur la
ligne 1 et l'amas se collerait à la première ligne seule.

⚠️ **Et le numéro d'étape est dessiné par un COMPTEUR, pas par le marqueur du `<ol>`.** `display:
grid` sur un `<li>` **remplace** `display: list-item` : la boîte de marqueur n'est plus générée. La
liste reste un `<ol>` parce que c'est ce qu'un lecteur d'écran compte ; le numéro visible vient d'un
`counter()`. Sans lui, toute étape intermédiaire lit « Étape » et rien ne distingue deux d'entre
elles.

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Les comportements de la liste d'étapes sont décrits dans la sous-section qui suit.

- **Clavier — les étapes.** Les lignes survivent à un rendu : après « Monter », « Descendre » ou
  « Retirer », le focus reste sur un bouton de la liste, et la nouvelle place est dite par la région
  polie partagée (ci-dessous). Une étape se saisit par ses coordonnées ou son adresse, sans pointeur
  (§Le chemin de saisie).
- **Noms et rôles.** La liste est un `<ol>` nommé « Étapes de l'itinéraire » ; chaque bouton de
  ligne nomme son étape (§Ce que la feuille de style tient). Le refus du champ d'ajout est relié
  au champ (`aria-describedby`, `aria-invalid`).
- **Annonces.** Le nombre d'adresses trouvées est dit : la liste paraît sous le champ, où reste le focus.
- **Langue.** Chaque libellé vient du dictionnaire du paquet, dans les six langues.
- **Ce que le socle porte.** `createReorderableList` et `announce` (`@geoleaf/host-runtime`).
- **Gardes.** `e2e/116-map-input-plugins-keyboard.spec.ts` (deux étapes saisies, « Descendre » qui
  garde le focus), `e2e/112-a11y-surfaces.spec.ts`, `e2e/118-reflow-and-spacing.spec.ts` ;
  `src/__tests__/step-list.test.ts`.

### La liste garde le focus, et nomme chaque étape — 05/12/2026

🛑 **Les lignes survivent à un rendu, elles ne sont plus reconstruites.** La liste était rebâtie à
chaque changement : après « Monter », le bouton pressé n'existait plus et le focus tombait sur la
page. `createStepList` (`src/ui/step-list.ts`) est créé une fois par panneau ; chaque ligne est
retrouvée d'un rendu à l'autre par l'IDENTITÉ de son étape (le même objet `Waypoint`, une étape
présente deux fois ayant deux lignes, appariées dans l'ordre), et seulement déplacée. L'ordre, les
boutons, le glisser et l'annonce passent par `createReorderableList` de `@geoleaf/host-runtime`
(`packages/libs/host-runtime/src/ui/reorderable-list.ts`) :

- après « Monter » ou « Descendre », le focus revient au même bouton de la ligne déplacée — à
  l'autre quand elle atteint un bout, où le bouton est désactivé, jamais masqué — et la nouvelle
  place est dite par la région polie partagée (`routing.step.moved` : « « Gare », position 2 sur
  3 ») ;
- après « Retirer », le focus va au bouton « Retirer » de l'étape venue à sa place, sinon à celui de la
  dernière ligne, et sur la liste elle-même (`tabIndex = -1`) quand elle est vide ;
- le glisser à la souris demande le même déplacement que les boutons.

La liste porte son propre nom (`routing.steps.label`, « Étapes de l'itinéraire ») : elle
s'appelait « Départ », le nom de sa première ligne. Les trois boutons nomment l'étape, dans les six
langues.

**Le refus du champ d'ajout est relié au champ** (`src/ui/waypoint-input.ts`). Le message reste une
région `polite`, qui le dit une fois ; le champ y renvoie par `aria-describedby`, pour qu'y revenir
redise pourquoi il a été refusé, et porte `aria-invalid="true"` — sauf quand la recherche
d'adresse est injoignable (`search-failed`), qui n'est pas la faute de la saisie. Une étape
acceptée, des propositions affichées ou une remise à zéro lèvent les deux attributs.

📌 **Ne pas confondre avec la numérotation de `labels-seam.ts`** (§ La numérotation des étapes) :
celle-là étiquette le tracé **sur la carte** via la capacité `labels` du cœur. Deux numéros, deux
surfaces, aucun code commun.

---

## 🛑 Le chemin de saisie — le modèle savait composer N étapes et rien ne l'alimentait

Jusqu'au 23/08/2026, `addWaypoint`, `removeWaypoint`, `moveWaypoint`, `roleAt` et `maxWaypoints`
étaient livrés, exposés sur l'API publique et testés — et **rien dans le dépôt ne les appelait avec
un point neuf**. Le panneau portait cinq contrôles et pas un champ. Les deux seuls points qui
pouvaient entrer étaient la destination qu'un POI ouvrait et l'origine que la géolocalisation
remplissait : **deux points, sur un plugin dont la prémisse est un trajet à étapes.**

Les opérations de liste étaient les puits. Il manquait les sources.

| Source                          | Fichier                    | Ce qu'elle résout                                             |
| ------------------------------- | -------------------------- | ------------------------------------------------------------- |
| Saisie au clavier               | `src/ui/waypoint-input.ts` | coordonnées, ou adresse quand `geocoding` est là              |
| Lecture d'une paire tapée       | `src/parse-point.ts`       | enveloppe l'analyseur du core, embarqué (voir ci-dessous)     |
| Clic sur la carte               | `src/pick-on-map.ts`       | un mode dont ce qui compte est la SORTIE                      |
| Recherche d'adresse optionnelle | `src/geocode-seam.ts`      | lue sur le namespace à l'appel, jamais déclarée en dépendance |
| Votre position                  | `src/origin.ts`            | la veille GPS du cœur, allumée si elle est éteinte            |

🛑 **« Votre position » lit le GPS du cœur par `@geoleaf/host-runtime`, jamais par une forme
déclarée ici.** Jusqu'au 15/10/2026, `src/origin.ts` redéclarait l'état de la capacité
`geolocation` et y lisait `permission`, `position` et `coordinates` — trois noms que le cœur n'a
jamais exposés, qui expose `active` et `userPosition`. Le bouton répondait « position pas encore
connue » quelle que soit la veille, et rien ne rougissait : les tests simulaient la même forme
fausse. Depuis, il passe par `requestUserPosition()` : la position tenue, sinon le GPS allumé par
le contrôle du cœur et sa première position attendue, 20 s au plus — un second appui pendant
l'attente est ignoré. Trois refus restent distincts : `unavailable` (pas de capacité, ou le profil
la coupe), `denied` (la permission refusée, lue par l'API Permissions une fois qu'aucune position
n'est venue — le cœur ne distingue pas un refus d'une attente trop longue), `no-fix` (le reste).

### 🛑 `latitude, longitude` — le seul endroit du dépôt où l'ordre s'inverse

Ce dépôt porte `[longitude, latitude]` partout, et c'est juste : c'est l'ordre GeoJSON, et
l'inverser à une frontière est la façon dont des coordonnées finissent dans le golfe de Guinée.
**Le champ tapé est le seul bord où l'autre ordre est correct.** Tout outil grand public imprime
`lat, lon`, et la liste d'étapes de ce paquet **réaffiche cet ordre** pour une étape sans nom : un
champ qui n'accepterait pas ce que la liste vient de montrer échoue sur la chose la plus évidente
que quiconque essaie. La conversion se fait là, une fois, au bord.

📌 **L'analyseur vit dans le core depuis 3.23.0** (`capabilities/map-access/coordinate-parser.ts`),
partagé avec le pointeur clavier de la carte. `src/parse-point.ts` l'importe par le sous-chemin
publié `@geoleaf/core/capabilities/map-access/coordinate-parser.js` et le rend en étape au bord ;
ses formes et ses refus ne changent pas. Le module, pur et sans import, est **embarqué** : la règle
`external` du build est ancrée sur le paquet racine (`/^@geoleaf\/core$/`), sans quoi le
sous-chemin resterait un spécificateur nu que le navigateur ne résout pas.

### Pourquoi les coordonnées passent AVANT la recherche d'adresse

La recherche coûte un aller-retour réseau et une unité de quota ; lire une paire ne coûte rien. Et
une chaîne qui se lit comme une paire n'est jamais une adresse. ⚠️ Une paire **hors limites** ne
part pas non plus à la recherche : `200, 500` est une faute de frappe, et la chercher rendrait un
lieu plausible et faux — le pire des trois résultats.

### Ce que le mode « clic sur la carte » garantit, et ce n'est pas l'entrée

**Un appui, autant d'étapes que voulu.** « Choisir sur la carte » devient « Terminer la saisie » et chaque
clic ajoute une étape, à la suite : la première est le départ, la dernière l'arrivée, et l'ordre se change
dans la liste. Quatre sorties : « Terminer la saisie », la touche Échap, la fermeture du volet, et le
plafond d'étapes, dit au passage — plus le démontage de l'application (`destroyPanel`). **Un gestionnaire qui survit à son mode transforme chaque clic ultérieur en étape que
personne n'a demandée**, et l'utilisateur n'a aucune idée de ce qu'il a fait pour la mériter.

⚠️ Le curseur est **restauré à ce qu'il était** et non vidé : une autre couche peut le posséder, et
le vider annulerait son signal sans arrêter son mode. Au téléphone, la feuille ne garde pendant la saisie que l'étape
qui vient d'être posée et « Terminer la saisie » : le reste de l'écran est la carte (classe `gl-is-over-map`, lue
par la feuille de style du core). Et la durée de vie du mode appartient au
**contrôleur**, pas au panneau — lui seul peut le terminer après que le panneau a disparu.

**Le mode tient le mode exclusif du cœur.** Le clic qui pose une étape tombe sur ce qui est dessiné
à cet endroit : sans un mot au cœur, la couche sous le pointeur ouvrait sa fiche pour ce même clic,
et elle restait ouverte par-dessus l'itinéraire. Tant que le mode est vivant, il entre dans le mode
exclusif par `enterExclusiveMode` de `host-runtime`, sans curseur — la croix est celle de son
module : le cœur n'ouvre aucune fiche au clic et laisse le curseur au survol. Sur un adaptateur qui
n'offre pas le mode, le choix sur la carte marche comme avant. 🛑 Le mode est rendu **une fois le
clic entièrement traité** (micro-tâche), pas dans la sortie : celle-ci s'exécute pendant le clic, et
le moteur a encore des écouteurs à appeler pour lui — celui de la couche sous le pointeur. Il n'est
pas rendu si le choix sur la carte a été repris entre-temps.

### Les épingles — ce qui a été cliqué se voit aussitôt

`src/stop-pins.ts` pose une épingle par étape, dès le clic et sans attendre le calcul : verte au départ,
rouge à l'arrivée, bleue, plus petite et numérotée entre les deux. Elles suivent chaque ajout, retrait et
changement d'ordre, et partent avec le panneau. Un trajet publié par `GeoLeaf.Routing.publishRoute`, sans panneau,
garde les étiquettes numérotées de la couche (§ La numérotation des étapes) ; jamais les deux à la fois.

### Pourquoi `geocoding` n'est pas une dépendance

Le CDC appelle cette intégration **optionnelle**, et la seule façon dont « optionnelle » veut dire
quelque chose est qu'elle ne soit pas déclarée. La déclarer mettrait un paquet de recherche
d'adresse devant tout intégrateur qui ne colle que des coordonnées, et ferait échouer un profil qui
ne l'a pas au lieu de le dégrader.

⚠️ `geocodingAvailable()` est une question **séparée** de `searchAddress()`. « Il n'y a pas de
recherche ici » et « la recherche n'a rien trouvé » appellent des phrases opposées, et les
confondre dirait à quelqu'un sans le plugin que son adresse n'existe pas.

**Les propositions d'adresse forment une liste encadrée** (bordure et fond lus sur les jetons du
cœur), masquée tant qu'elle est vide. Sous chaque libellé, le complément que `geocoding` rend
(`detail` : code postal, type, contexte) s'affiche en texte seul, quand le fournisseur en donne un.
Sans lui, deux homonymes ne se distinguaient pas. Le nom de l'étape reste le libellé seul.

**Vider la liste vide aussi le message.** « Aucun itinéraire entre ces points. » restait sous une
liste vidée : le message parlait d'une composition qui n'existait plus.

## Ce que le moteur répond quand il n'y a pas d'itinéraire

🛑 **Valhalla le dit par une erreur HTTP 400, pas par un `status` dans une réussite.** Mesuré sur une
instance locale : code 171 pour un point trop loin de toute route, 154 au-delà de la distance
que le moteur accepte. Lus comme un simple échec HTTP, ces cas arrivaient à l'utilisateur sous la phrase d'une
clé refusée. `fetchRouteJson` accepte donc un `classify` qui lit le corps de l'erreur — en JSON, ou en
texte quand ce n'en est pas —, et
`providers/valhalla.ts` y nomme ces réponses : `no-route` pour 170, 171 et 442.

🛑 **Une demande d'itinéraire n'est gardée par aucun cache du navigateur (1.2.1).**
`fetchRouteJson` envoie toute requête en `cache: "no-store"`, posé APRÈS l'`init` de l'appelant
pour qu'il ne puisse pas le défaire : son adresse ou son corps dit où l'utilisateur est et où il
va, et le service worker du core garde les réponses qu'il laisse passer. Le cache de
`route-cache.ts`, en mémoire de la page, n'est pas concerné.

🛑 **154 et 155 (hors de la zone couverte) sont `out-of-reach`, pas `no-route` (1.2.0).** Le moteur
refuse de chercher : il ne dit rien des chemins. Confondus avec une absence de chemin, ils faisaient
tracer d'un trait droit un trajet simplement trop long, avec « aucun chemin trouvé ». Un trajet à
plusieurs étapes est tout de même redemandé tronçon par tronçon, chacun étant plus court.

🛑 **OSRM aussi : `NoRoute` et `NoSegment` arrivent en HTTP 400 (1.2.0).** L'adaptateur les attendait
dans une réussite, et l'utilisateur lisait « le service a refusé la requête »
(`fixtures/osrm-no-route.json`).

⚠️ **Une réussite ne dit pas où la route s'arrête.** Le moteur rattache chaque étape à la route la
plus proche, à n'importe quelle distance. Seule la géométrie le montre.

### Le trait droit — dans tous les modes (1.2.0)

Le moteur va aussi loin qu'il peut, et le plugin relie le reste tout droit, comme le font les cartes
grand public. Le module est `src/compute-route.ts`, hors des adaptateurs : il vaut aussi pour un
moteur qu'un intégrateur enregistre.

| Cas                                                               | Ce qui est tracé                                                | Ce que dit le volet                |
| ----------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------- |
| étape à plus de 50 m du réseau                                    | du dernier point calculé à l'étape (`closeGaps`, `stop-gap.ts`) | total, puis `routing.straight.gap` |
| deux étapes sans chemin                                           | d'une étape à l'autre                                           | total, puis `routing.straight.leg` |
| panne (délai, réseau, refus, quota, forme), trajet hors de portée | rien                                                            | la panne, nommée comme avant       |

- **Distance** : le trait compte, à vol d'oiseau. **Durée** : jamais ; un tronçon droit affiche « en
  ligne droite » et non « 0 min ».
- 🛑 **L'écart allonge aussi la première ou la dernière manœuvre du tronçon.** Le guidage remet les
  manœuvres à l'échelle du tronçon : un écart ajouté au tronçon seul décalerait toutes les annonces.
- Une étape intermédiaire s'attache au sommet proche de sa distance cumulée, pas au plus proche de
  tous : une boucle passe deux fois au même endroit.
- 🛑 **Un recalcul pendant le guidage ferme les écarts mais ne tire jamais un tronçon entier.** Un
  `no-route` y remplacerait l'itinéraire suivi par une ligne vers l'arrivée.
- `RouteResult.directSections` porte les traits, en indices de la géométrie décodée. Absent quand il
  n'y en a pas : un fournisseur tiers reste valide.

🛑 **Une réponse de forme fausse n'est pas « aucun itinéraire » (1.1.1).** Tout corps que la
normalisation ne savait pas lire tombait sur `no-route`, et l'utilisateur déplaçait ses points pour
une panne qui n'était pas la sienne. Seul un `status` NUMÉRIQUE non nul (Valhalla) ou `code: "NoRoute"`
(OSRM) dit l'absence d'itinéraire ; un corps sans `trip`, sans `status`, ou `code: "Ok"` sans route
utilisable rend `malformed`.

Une position impossible — latitude au-delà de 90°, longitude au-delà de 360°, nombre non fini — rend la
réponse **entière** `malformed`, quel que soit le fournisseur, enregistré par l'hôte compris
(`ask-engine.ts`, seule porte vers un moteur) : un tracé amputé se lirait comme un vrai.

## L'auto-hébergement d'une instance — critère tenu

> 📌 **Versé ici le 26/08/2026, à l'archivage de la roadmap qui le portait.** Exécuté le 31/10/2026
> contre un Valhalla local : le trajet des fixtures, rejoué sur l'instance, satisfait les invariants
> de `normalization.test.ts`, sans une clé JSON de différence avec le corpus. Le rejeu était un
> script hors dépôt reprenant ces invariants, pas le fichier de test lui-même. Le paragraphe conserve
> le critère, qui vaut pour toute bascule suivante.

Basculer d'un fournisseur public vers une instance auto-hébergée doit être une **décision de
configuration**, jamais une réécriture. Le critère qui le prouve est exigeant, et c'est tout son
intérêt :

> **Les fixtures du contrat de fournisseur passent contre l'endpoint local, INCHANGÉES.**

⚠️ **Modifier une fixture pour faire passer la bascule invaliderait la démonstration** — c'est
précisément ce que le critère interdit. Une fixture qu'on adapte prouve que le fournisseur a une
forme particulière ; une fixture qu'on ne touche pas prouve que le contrat tient.

⚠️ Une instance protégée par clé se branche par `configure()`, jamais par le profil. Les fixtures
OSRM n'ont pas été rejouées : aucune instance OSRM locale n'existe.

## Deux extensions écartées, et leur motif

- **Optimiser l'ordre des étapes.** Peu coûteux : la matrice origine-destination nécessaire est
  servie par la même API que le calcul. Écarté parce que **sans valeur tant que les tournées
  n'existent pas** — optimiser l'ordre de deux étapes saisies à la main n'apporte rien.
- **Ajouter une étape depuis un POI, par-dessus un itinéraire en cours.** ⚠️ À ne pas confondre
  avec l'ouverture d'un POI **en destination**, qui est livrée : l'insertion dans un trajet déjà
  calculé est un autre geste, avec sa propre question d'interface (où s'insère l'étape ?).

📌 **Le chemin de saisie déclaratif est VIVANT, et un grep naïf le manque.**
`profiles/monde/layers/unesco/unesco_config.json`
déclare `"widget": "action"` avec `"actionId": "routing.destination"`. La couche
`sentiers` déclare les deux actions d'un circuit.
⚠️ La recherche qui aurait dû le trouver cherchait `"type": "action"` : la clé du schéma est
**`widget`**. Un inventaire de ce chemin qui grepperait `type` conclurait qu'il n'est pas utilisé.

## « Votre position » n'est offert qu'avec la capacité `geolocation` (1.1.1)

Le panneau posait le bouton sans condition, et `origin.ts` refusait ensuite « indisponible » : un
bouton qui ne pouvait qu'échouer, sur une variante sans géolocalisation. Il n'est posé que si
`isCapabilityOn("geolocation")` (`@geoleaf/host-runtime`), lu à la construction du panneau — toujours
après le boot. C'est la règle qu'`isochrone` appliquait déjà à « Ma position ». Le refus de
`origin.ts` reste en filet, et l'absence se dit en console une fois.

## Composition — le numéro et le rôle sont DÉRIVÉS, jamais stockés

L'exigence dit qu'une suppression « renumérote les suivants », et un réordonnancement aussi. Cette
formulation appelle un champ `order` sur chaque étape, tenu à jour avec le tableau — **et c'est
exactement la forme où renuméroter devient quelque chose qu'on peut oublier**. Un chemin de code
met à jour le tableau sans toucher au champ, et la liste affiche « 1, 2, 2, 4 » sans que rien ne
l'explique.

Ici le numéro EST la position (`index + 1`), et le rôle aussi (`roleAt`). **Renuméroter n'est donc
pas une opération**, ce qui est la seule façon d'être sûr que ça ne se fasse jamais mal. Un test
l'épingle : après un déplacement, la destination est toujours la dernière.

⚠️ **Chaque opération refuse avec une RAISON**, jamais avec un booléen. Un ajout au-delà du
plafond, un déplacement vers nulle part, une suppression d'un index absent — chacun a un message
juste, et `false` les regrouperait en « ça n'a pas marché ». Le refus de plafond porte **la limite**
(`limit`), pour qu'un appelant puisse dire combien ; le message du panneau, lui, annonce le plafond
atteint sans le chiffrer (`routing.error.capReached`).

⚠️ **Un déplacement qui n'aboutit nulle part est REFUSÉ** (`no-op`) et non répondu par une liste
inchangée : un appelant qui redessine sur `ok` repeindrait à chaque glisser terminé sur place.

---

## La destination ouverte depuis une fiche reste la destination (1.1.1)

Le rôle d'une étape se déduit de sa position (`roleAt`) : ajoutée en fin de liste, une étape tapée
après la destination d'une fiche devenait l'arrivée, et le POI le départ — l'itinéraire partait du
lieu où l'on voulait aller. L'entrée depuis une fiche ouvre le panneau avec `asDestination`
(`ItineraryPanel.setDestination`) : tant que la dernière étape est encore ce POI, un ajout s'insère
avant elle (`insertBeforeLast`, `composition.ts`). L'épingle suit l'OBJET : déplacée ou retirée par
l'utilisateur, la destination cesse d'être tenue, et l'ajout reprend en fin de liste.

Tant qu'elle est **seule**, elle est l'arrivée et non le départ : sa ligne et son épingle portent le rang 2, et la
première ligne dit que le départ reste à définir. « Y aller » ne prend la position de l'utilisateur que si
l'application la suit déjà : l'itinéraire est alors calculé aussitôt. Sinon un message dit que le GPS n'est pas activé, sans
l'allumer, et le départ reste vide ; « Votre position » le donne, et lance le calcul.

Tant qu'elle est tenue, une **seconde fiche ouverte en destination la remplace** (1.1.4) : passée par
l'ajout, elle s'insérait avant elle, et l'itinéraire partait de la nouvelle destination vers
l'ancienne. Les étapes tapées par l'utilisateur restent.

## Publication — le plugin ne DESSINE pas

🛑 Il pousse des features par la couture du cœur et s'arrête là. Aucune source MapLibre créée,
aucune couche ajoutée, aucun style touché. **Un second pipeline de rendu à côté de celui du cœur
est très exactement la dette que la capacité `route` a dissoute**, et la refaire pousser dans un
plugin la remettrait là où elle est plus difficile à voir.

**Style conseillé pour la couche** (décidé le 02/12/2026, appliqué au profil de démonstration) : un
trait bleu `#1a73e8`, épaisseur 6 à 7, opacité pleine — ce qu'un conducteur
reconnaît comme « mon itinéraire » sur tout fond de carte. Le style reste celui du profil : le
plugin ne le pose pas. Le trait violet fin de 4 px d'avant se perdait sous la pastille de position
et sur un fond sombre.

**Les traits droits se peignent en tirets par une règle de style** sur `properties.direct` (exemple
dans le README du paquet). Sans section droite, une seule ligne, comme avant ; sinon une ligne par
section, `role: "route"` partout et `direct: true` sur les droites. Les autres portent `direct: false` :
le cœur avertit d'une règle dont aucune entité chargée ne porte le champ. ⚠️ Le liseré
(`casing`) conseillé jusqu'à la 1.1.5 se retire : il ne suit pas les règles de style et resterait
plein sous les tirets. Un profil sans la règle montre un trait plein.

**Une seule couche, les rôles sur les features** — `route`, `origin`, `via` (portant son index),
`destination`. Une sous-couche par rôle doublerait les sources MapLibre par itinéraire, ce qui est
l'état d'avant.

⚠️ **Et il REFUSE d'écrire dans une couche que le profil ne déclare pas.** `setData` sur un id
inconnu n'est pas une erreur que le magasin rapporte : il n'a simplement nulle part où mettre les
features. L'intégrateur verrait alors un plugin qui calcule un itinéraire, ne dit rien et ne dessine
rien — sans moyen de savoir laquelle des trois étapes a échoué. `hasLayer` est ce qui fait que la
réponse le dit.

---

## Ce que le bout-en-bout a établi, et qu'aucune autre gate ne pouvait

La garde du point d'entrée est prouvée **dans les deux sens**
(`e2e/35-routing-entry-point.spec.ts`) : plugin chargé ⇒ le bouton est rendu sur la popup et le
panneau ; **bundle abandonné ⇒ aucun bouton nulle part**, avec un témoin explicite qui atteste que
la manipulation a bien eu lieu.

🛑 **Le second sens est le seul qui prouve quelque chose.** Un bouton rendu inconditionnellement
passerait le premier. Et le retrait se fait en abandonnant la **requête du bundle**, jamais en
désactivant le module : `requiresPlugin` s'évalue sur `isLoaded()`, donc un profil à
`enabled: false` laisserait le bouton rendu et le test mesurerait autre chose.

⚠️ **Trois défauts que seul ce test rendait**, tous de la même famille — une déclaration correcte
d'un côté, jamais atteinte depuis l'autre, et rien ne rougit :

| Le défaut                                                                 | Ce qui le rendait invisible                                   |
| ------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `labelField` du plugin ≠ `payloadFields` du profil (`name` contre `Name`) | Aucun schéma n'exprime la règle ; la destination perd son nom |
| Widget déclaré sur une couche que le profil n'enregistre pas              | Déclaration valide, gatée verte, popup jamais ouverte         |
| Fichier de configuration du greffon absent du `Files` du profil           | Fichier sur le disque, valide, jamais lu                      |

⚠️ La troisième ligne nomme le fichier **depuis la racine du dépôt**, alors que la carte `Files`
d'un profil le déclare relativement à ce profil — donc sans son préfixe. Les deux désignent le même
fichier. C'est la forme absolue qui est écrite ici, pour deux raisons : cette fiche part dans le
dépôt public, où une forme relative à un profil ne s'ouvre pas ; et la gate SPECS-PATHS résout tout
jeton de chemin, si bien que **récrire la forme relative dans cette note la ferait rougir** — y
compris entre backticks, qui ne protègent de rien. Le défaut est déjà arrivé, deux fois.

---

## `NavProgress.rerouteFailure` — le motif que le guidage rapporte

Ajouté le 22/08/2026. Le champ est **optionnel** et porte l'une
des causes de `RouteFailure`.

⚠️ Il vit ici, dans le modèle de ce paquet, pour la même raison que `NavProgress` lui-même :
`navigation` dépend de `routing` et jamais l'inverse, donc un type que les deux côtés nomment doit
vivre du côté qui ne dépend pas de l'autre. Le partager dans l'autre sens ferait du paquet léger un
prérequis du lourd.

🛑 **Il est produit par `navigation`, jamais par ce paquet.** Aucun fournisseur ne le remplit : il
rapporte ce qu'une tentative de recalcul a répondu, et cette tentative appartient au guidage.

---

## Le passage au guidage

Ajouté le 21/08/2026. Le panneau porte un bouton
« Démarrer le guidage » qui charge `@geoleaf-plugins/navigation` puis lui remet l'itinéraire.

🛑 **Un itinéraire recalculé pendant le guidage est publié sur la carte (1.1.3)**, par la même
couture que le premier (`publishRoute`, dans le `recompute` remis au guidage) — sans le panneau,
fermé, ni le cadrage, que tient la caméra du guidage. Jusqu'à la 1.1.3, le guidage suivait le
tracé neuf sous l'ancien, celui que le conducteur venait de quitter.

⚠️ **Sauf si l'itinéraire a changé pendant le vol de la réponse (1.1.4)** : étapes modifiées,
panneau reconstruit ou détruit. Une époque (`itineraryEpoch`) relevée à l'appel et relue au retour
écarte la réponse : dessinée, elle remettait sur la carte un tracé parti de l'ancienne position,
et retenue, « Démarrer le guidage » repartait dessus.

🛑 **Le bouton n'existe que si le guidage est joignable, et le garde est l'ABSENCE du handler** :
le contrôleur ne fournit `onStartGuidance` que lorsque le plugin est là, que
`modules.navigation.enabled` n'est pas `false` et que la capacité `geolocation` est embarquée — le
guidage suit le GPS. Sinon le panneau ne crée rien du tout. Un bouton désactivé dirait « ça existe, mais pas pour vous », ce qui est faux pour un
intégrateur qui ne l'a pas installé.

⚠️ **La disponibilité se teste par `isLazyAvailable`, JAMAIS par `isLoaded` seul** (`isLoaded`
n'admet en plus qu'un `navigation` déjà chargé). `navigation` est paresseux : il n'entre au registre
qu'après son chargement, et le seul geste qui le chargerait est ce bouton. C'est le piège que la
section « Chargement » ci-dessus décrit pour ce paquet-ci, rencontré depuis l'autre côté.

⚠️ **Aucune valeur n'est importée de `navigation`** — le chargement passe par
`GeoLeaf.plugins.load()` et l'appel par `GeoLeaf.Navigation`, c'est-à-dire par le namespace, à
l'exécution. La dépendance npm reste dans l'autre sens, et elle reste en `import type` seul.

🛑 **Un panneau NEUF ne garde aucun itinéraire d'une session précédente.** `lastRoute` est remis à
`null` à l'ouverture : le laisser survivre ferait démarrer le guidage sur un tracé que l'utilisateur
ne voit plus — le panneau neuf n'affiche aucune figure, et le bouton serait parti sur l'ancien
calcul. **Un guidage qui suit une ligne qu'on n'a pas sous les yeux a l'air de marcher**, ce qui est
le pire des deux mondes.

---

⚠️ **Le README du paquet est la surface la plus LUE, et aucune gate ne la compare à la
configuration réelle.** Il part dans le tarball npm, il est immuable une fois publié, et
`check-config-coverage` ne le regarde pas — elle compare le schéma, l'inventaire et le code, trois
surfaces internes. Mesuré le 22/08/2026 : il documentait **2 clés sur 8**. La table y est
désormais complète ; c'est une relecture qui l'a corrigée, pas un instrument, et rien n'empêche la
divergence de revenir.

---

## Les trois boutons d'un circuit (1.2.0, GPX en 3.2.0)

Un circuit est une ligne d'une couche de données. Trois widgets `action` du profil le servent, tous
écoutés par `src/entry-point.ts` :

| `actionId`            | Effet                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `routing.destination` | ouvre le panneau ; sur une ligne, la destination est son **départ**, celui où le guidage commence, nommé « Départ de … » |
| `routing.circuit`     | guide le long de la ligne, sans moteur ni requête (`circuitActionId()`)                                                  |
| `routing.gpx`         | enregistre la ligne en fichier GPX (`gpxActionId()`) ; la fiche reste ouverte (§L'export GPX)                            |

**Retrouver la ligne** (`findLine` de `@geoleaf/host-runtime`, partagé avec `elevation-profile`). Le clic porte une couche, un identifiant et un
point, jamais la géométrie. Avec identifiant : `Layers.getFeatureById`. Sans (`featureId` à `null`,
cas de `parcours`) : la ligne de la couche la plus proche du clic, **parmi celles qui portent les
propriétés envoyées par le bouton** (`payloadFields`) ; deux circuits qui partagent un sentier sont tous les
deux sous le doigt, et le premier de la donnée n'est pas celui de la fiche. ⚠️ Une couche qui mêle lignes et
points sans identifiant est refusée : deviner mènerait au départ d'une autre entité.

**En faire un itinéraire** (`src/circuit-route.ts`). Un tronçon, aucune étape, durée nulle. Le
tracé du guidage laisse les altitudes ; la ligne d'origine, qui les porte, part à côté (`elevationLine`). Les parties d'une ligne multiple sont cousues (`sewLine`), remises bout à bout et retournées au besoin, jusqu'à 50 m
d'écart ; un trou plus grand ou un embranchement fait refuser le circuit : le guidage traverserait ce que personne n'a
tracé, ou passerait deux fois au même endroit.

Leurs textes sont portés par le greffon, en six langues : `"labelKey": "routing.action.destination"`
(« Y aller ») `"labelKey": "routing.action.circuit"` (« Suivre le tracé ») et `"labelKey": "routing.action.gpx"` (« GPX »). Un core antérieur à la 3.31.0
affiche `label`.

🛑 **`requiresPlugin` vaut `"routing"` sur les trois, jamais `"navigation"`.** Le core teste
`isLoaded`, et un greffon paresseux ne l'est pas : le bouton serait toujours caché. D'où le refus dit
au clic, en notification (`routing.circuit.notFound`, `inPieces`, `noGuidance`), quand le guidage est
injoignable. La disponibilité et le chargement vivent dans `src/guidance.ts`, partagé avec le panneau.

⚠️ **Limites.** Le sens remis au guidage est celui de la donnée ; `navigation` le retourne quand la marche
commence à l'autre bout. « Y aller » vise toujours le premier point de la ligne. Une couche en tuiles vectorielles n'a pas d'entités en
mémoire : « Y aller » retombe sur le point cliqué, dit une fois en console, et le circuit est refusé.

Gardes : `src/__tests__/circuit.test.ts`, `entry-point.test.ts`, `e2e/143-circuit-guidance.spec.ts`.

---

## L'export GPX (3.2.0)

Deux entrées, un seul fichier (`src/gpx-file.ts`, morceau chargé à la demande ; `src/track-export.ts` en est la porte) :

- **le panneau**, bouton « Exporter en GPX », présent dès qu'un itinéraire est affiché ;
- **la fiche d'un circuit**, bouton `routing.gpx` déclaré par le profil.

| Ce qui est écrit | Règle                                                                                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Le tracé         | un `trk`, avec tous ses sommets et aucun de plus ; un `trkseg` par morceau d'un circuit : rien n'est tracé entre deux morceaux, même là où le guidage refuserait |
| Les étapes       | des `wpt` nommés, avant le tracé (le format l'exige), nommés d'après la liste saisie : IGN et BRouter ne rendent pas de nom                                      |
| L'altitude       | celle de la donnée, sinon celle de `GeoLeaf.ElevationProfile.compute()`, interpolée à chaque sommet                                                              |
| Les crédits      | moteur et source d'altitude, en texte simple, dans la description du document                                                                                    |
| Le nom           | celui du circuit, ou départ et arrivée, sans les caractères interdits dans un nom de fichier                                                                     |

**Sans altitude, le fichier part quand même**, et une notification le dit (`routing.gpx.noAltitude`) : greffon
`elevation-profile` absent, réseau coupé, ou plus de dix secondes de calcul.

🛑 **Quand le calcul d'altitude part.** Sur iPhone, la feuille de partage ne s'ouvre qu'à la suite immédiate d'un geste : un
calcul lancé à l'appui la ferait refuser. Là, et là seulement (`savesThroughShareSheet()`), l'altitude est demandée dès qu'un
itinéraire est affiché ou qu'une fiche portant le bouton est ouverte, et le fichier part avec ce qui est prêt. Ailleurs, elle est
demandée à l'appui : la demander d'avance lirait des tuiles pour un export que personne n'a voulu.

L'écriture elle-même est partagée avec l'export du tableau (`writeGpx`, `@geoleaf/host-runtime`).

**Un `trk`, et non une `rte`** : la trace est lue partout et garde la forme exacte du chemin ; un appareil recalcule une
route à sa façon.

Gardes : `src/__tests__/track-export.test.ts` (aller-retour par le lecteur de `file-import`), `itinerary-panel.test.ts`,
`entry-point.test.ts`, `e2e/237-gpx-export.spec.ts`.

---

## 🛑 Attribution — une obligation de licence, pas un élément d'interface

Les deux moteurs livrés calculent sur **OpenStreetMap**. Son ODbL autorise l'usage commercial et
n'impose rien à repartager pour un itinéraire tracé sur une carte, mais elle impose **l'attribution
partout où l'œuvre dérivée est montrée**. Une carte qui affiche un itinéraire calculé sans créditer
la donnée n'est pas une carte à laquelle il manque un agrément : elle est hors conformité.

⚠️ **Et celui qui l'est, c'est l'INTÉGRATEUR** — c'est lui qui publie la carte. C'est le motif de
tout ce qui suit : une étape de conformité qu'un intégrateur doit penser à faire est une étape que
certains ne feront pas, sans le savoir.

| Pièce                         | Ce qu'elle garantit                                                                     |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| `IRouteProvider.attribution`  | **requis** — un moteur déclare le crédit que sa donnée exige                            |
| `createProvider()`            | **REFUSE** un fournisseur dont la mention est absente ou vide, en le nommant au journal |
| `RouteResult.attribution`     | le crédit voyage avec la DONNÉE, pas avec la configuration                              |
| `publishRoute` / `clearRoute` | le crédit monte avec la géométrie et descend avec elle                                  |
| `getProvider()`               | rend l'identifiant **et** la mention du fournisseur configuré                           |

### Pourquoi le crédit est porté par le RÉSULTAT et non lu dans la configuration

Un itinéraire calculé par un moteur peut rester tracé après qu'on a repointé le profil vers un
autre. Lire le fournisseur actif créditerait alors une source qui n'a pas produit ce que
l'utilisateur regarde. **Le crédit appartient à la donnée, donc il voyage avec elle.**

### Pourquoi refuser plutôt que substituer un crédit par défaut

Inventer « © OpenStreetMap contributors » pour un moteur inconnu serait **pire** que le silence :
ce serait attribuer des données à une source qui ne les a peut-être pas produites — une affirmation
fausse au lieu d'une manquante. Un moteur qui ne doit réellement aucun crédit le dit par une chaîne
explicite, ce qui est une décision prise plutôt qu'un champ oublié.

### Pourquoi l'attribution est liée au TRACÉ et non au panneau

Le panneau se ferme ; le tracé reste. Créditer depuis le panneau mettrait la mention à l'écran
pendant qu'on regarde les contrôles, et l'enlèverait pendant qu'on regarde ce qui doit être crédité.
**ODbL n'a pas de période de grâce pour « le panneau était fermé ».**

**Au téléphone, le panneau la porte aussi.** La feuille « Itinéraire » y couvre le bas de la carte, donc
la mention : elle est répétée sous les chiffres du trajet (`.gl-routing-panel__credit`), dans les seules
dispositions `narrow` et `landscape` de l'interface. Feuille fermée, la mention de la carte se lit.
Gardé par `e2e/236-route-credits-on-a-phone.spec.ts`.

⚠️ **Le démontage retire la mention.** Après un `unmount()`, le crédit restait dans le conteneur de
carte, pour un tracé que plus personne ne verrait. `destroyPanel()` l'enlève avec le reste.

### Pourquoi le plugin dessine la sienne plutôt que d'utiliser le contrôle de la carte

Le contrôle d'attribution du moteur de rendu affiche ce que ses **sources** déclarent, et la couture
par laquelle ce plugin publie — `GeoLeaf.Layers.setData` — porte des entités, pas des métadonnées de
source. Passer outre pour atteindre la carte native ferait du plugin le second écrivain de ses
sources, ce que `publish.ts` existe précisément pour éviter.

🛑 **Deux mentions, un seul coin — et c'est sa mise en page qui les empile (1.1.6).** La mention se
range dans le coin bas-droit du moteur, sous le crédit du fond de carte. Elle était posée à une
distance fixe du bord (`bottom: 3rem`), juste pour un crédit d'une ligne : au téléphone, sur un fond
satellite, le crédit en tient six, et la mention en cachait la fin. Aucune valeur fixe ne convient à
un crédit dont la hauteur dépend du fond et du repli. Le coin suit déjà le panneau droit, la fiche et
le tableau : la feuille du greffon n'a plus à les connaître.

La mise en forme vient du core (`.gl-map-credit`), commune aux crédits des greffons, et l'interface
écarte ce coin des boutons de la carte : le zoom ne recouvre pas la mention.

⚠️ **Dernière du coin, jamais première.** Le cœur remonte l'échelle au-dessus de ce que ce coin
contient (`adapters/maplibre/maplibre-attribution-clearance.ts`) ; une mention posée au-dessus du
crédit passerait sous elle. Un cœur antérieur à 3.30.0 ne mesure que son propre crédit : replié, il
laisse l'échelle à la hauteur de la mention.

**Écarté : créditer par la source de la couche.** Le contrôle du cœur afficherait alors les deux
textes d'un seul tenant, sans élément à placer. Il faut pour cela changer le crédit d'une source
déjà créée, ce qu'aucun membre public ne permet : c'est un ajout à `GeoLeaf.Layers`, pas un correctif.

⚠️ **Une garde de SOURCE couvre l'adaptateur qui n'existe pas encore.** Les deux actuels sont
éprouvés par des tests de comportement ; le troisième, ajouté dans six mois, ne le serait pas — et
ne rougirait nulle part avant d'être livré sans crédit. Un test lit le répertoire `providers/` et
exige de chaque fichier une `attribution` non vide, avec son assertion anti-gate-vide.

## La numérotation des étapes — une couture du cœur, et AUCUN changement du cœur

`src/labels-seam.ts`, appelé par `publishRoute` après `setData` — quand aucune épingle ne montre déjà les
étapes — et par `clearRoute` après le retrait de l'attribution.

Les entités d'étape publiées portent `properties.step` (`1`, `2`, `3`…). La capacité `labels` du
cœur les rend, à qui le lui demande :

```ts
GeoLeaf?.Labels?.enableLabels(layerId, { enabled: true, labelId: "step" }, true);
```

🛑 **La règle de priorité, et ce qu'elle a coûté.** Le style de la couche a le dernier mot : un
`label.visibleByDefault` posé dans le style **prime** sur le `true` que ce plugin passe
(`_resolveLabelEffectiveShow`, `packages/core/src/capabilities/labels/labels.ts`) ; absent, c'est la
demande du plugin qui s'applique. Le profil de banc d'alors posait `visibleByDefault: false` sur
`routing-route` : les étapes n'étaient jamais numérotées, témoin compris. Le profil est corrigé ; et
le chargeur de styles du cœur, qui réécrivait la clé absente en `false` (avec un avertissement à
chaque chargement), la laisse désormais absente — sans quoi le retrait du profil restait sans effet.
**Un style de `routing-route` qui veut les numéros ne pose pas la clé**, ou la pose à `true`.

⚠️ **Les deux `?.` ne sont pas de la prudence d'écriture, et c'est la gate qui l'a rappelé.** Cet
exemple était d'abord écrit sans eux ; `typecheck-docs-examples` a rendu deux `TS18048` — _`GeoLeaf`
is possibly `undefined`_, _`GeoLeaf.Labels` is possibly `undefined`_. Un exemple **plus confiant que
le code qu'il décrit** est copiable-collable, et il casse chez le premier intégrateur dont le profil
désactive la capacité. C'est la valeur exacte d'une gate qui compile la documentation : elle a
attrapé une affirmation que la relecture avait laissée passer, dans le paragraphe même qui explique
pourquoi la capacité est optionnelle.

🛑 **Cette section atteste une prémisse INFIRMÉE, et le motif vaut au-delà d'elle.** La tâche a été
bloquée trois jours sur un arbitrage — élargir le contrat de l'adaptateur de carte, ou ouvrir une
couture publique sur `labels` —, au motif que la capacité « n'exporte rien de son moteur de rendu ».
**Mesuré, elle l'exportait déjà** : `enableLabels` vient de `LabelsApi`, avec lequel
`LabelsPublicApi` est composé ; le rendu fait `["get", labelConfig.labelId]`, donc la propriété
voyage dans le config que l'appelant passe ; et `_hasConfigLabel` n'exige que deux clés, tout le
reste étant complété par un défaut.

⚠️ **Ce qui a fait croire à un mur : avoir lu `public-api.ts` SEUL**, qui n'ajoute qu'`isEnabled` et
`getConfig`. La surface réelle vivait dans le type avec lequel il est composé, un fichier plus loin.
L'énoncé était **littéralement vrai et globalement faux** — la forme qui résiste le mieux à la
relecture, puisque re-vérifier la phrase la confirme. **Une API se mesure en l'appelant ou en lisant
le type qu'elle publie, jamais le seul fichier qui la monte.**

### Pourquoi c'est une couture et non une dépendance

Même raison que le géocodage : `labels` est une capacité qu'un profil peut désactiver, donc elle est
lue sur `globalThis.GeoLeaf` **à l'appel**, jamais importée. Sans elle le tracé s'affiche — les
étapes ne portent simplement pas de numéro, ce que ce paquet faisait jusqu'ici.

### Ce qui casserait sans que rien ne rougisse

La propriété est une **moitié de paire** : `labels-seam.ts` la nomme en constante, `publish.ts`
écrit `step: i + 1`. Deux littéraux dans deux fichiers qui doivent s'accorder, et un renommage
cesserait d'étiqueter **en silence** — d'où un test qui lit la propriété que `routeFeatures` écrit
plutôt que de la répéter. De même, retirer la clé `enabled` fait refuser `_hasConfigLabel` : rien ne
s'affiche, **sans erreur**, ce qui est le pire des deux échecs. Vu rouge sur les deux mutations.

## Le cadrage après calcul — la carte bouge SEULEMENT si le tracé n'est pas déjà là, lisible

`src/fit-route.ts`, appelé par `show()` après une publication **réussie**.

🛑 **Il n'y a pas de clé de configuration, et c'est le résultat d'un arbitrage**, pas un
oubli. Trois autres règles étaient sur la table :

| Règle                       | Ce qu'elle coûte                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Inconditionnel              | déplace la carte de quelqu'un qui venait de zoomer sur un carrefour — au moment où il agit dessus               |
| Une clé `fitOnCompute`      | pose une préférence sur cinq surfaces gatées là où la géométrie répond ; chaque intégrateur doit alors trancher |
| Au premier calcul seulement | ne surprend jamais, n'aide jamais : une étape ajoutée hors champ reste invisible                                |

**Lire la géométrie répond sans demander à personne** : si le tracé est déjà à l'écran, bouger est
du bruit ; s'il n'y est pas, ne pas bouger laisse une carte vide. Il n'y a pas de préférence, il y a
un fait.

**De part et d'autre de 180°, la ligne prend le court chemin.** Le moteur rend des longitudes entre
−180 et 180 : le tracé sautait de 179,99 à −179,97, et la carte dessinait un trait autour du monde.
Les longitudes sont déroulées au tracé et au cadrage, les étapes sur la même copie du monde que la
ligne, et la boîte est comparée à la vue sur la copie que la caméra regarde. Le guidage garde la
ligne du moteur, qu'il compare à une position GPS.

🛑 **« À l'écran » a un plancher : un tracé dans la vue mais illisible est recadré aussi.** Un
itinéraire calculé entre deux villes sur une carte qui montre un continent est dans la vue et long
de quelques pixels : l'utilisateur a demandé un tracé et n'en voit aucun. Quand les deux coins de
l'emprise du tracé (étapes et ligne) se projettent à moins de 64 px l'un de l'autre
(`READABLE_SPAN_PX`), le tracé est cadré comme s'il était hors de la vue. Un tracé dans la vue
**et** lisible ne déplace toujours rien.

- **Le seuil est bas exprès** : un peu plus que la marge du cadrage (48 px), à peu près la place de
  deux marqueurs d'étape côte à côte. Qui a dézoomé sur une région garde sa vue tant que le tracé
  en traverse encore un dixième de la largeur d'un téléphone.
- **Un tracé sans étendue n'est jamais « trop petit »** — une seule étape, ou des étapes au même
  endroit : aucun zoom n'allonge un point, et le cadrer jetterait la caméra à son zoom le plus
  proche.
- **Sans projection, le seuil ne s'applique pas** : une carte qui ne sait pas projeter est jugée
  sur sa seule vue géographique, et ce qui ne se mesure pas n'est pas recadré pour sa taille.

Tenu par `src/__tests__/fit-route.test.ts`.

⚠️ **Aucune marge de confort dans le test d'inclusion.** Un tracé qui touche le bord de la vue EST à
l'écran, et inventer une marge rendrait la règle imprévisible depuis ce qu'on voit.

🛑 **« À l'écran » veut dire dans la partie de la carte qu'on VOIT (1.1.1).** Jugé contre toute la
toile, un tracé passé sous un volet ou la barre des thèmes comptait comme visible ; cadré
avec une marge uniforme, l'arrivée tombait sous le panneau (mesuré : x = 1334 sur 1440, le panneau
couvrant depuis x ≈ 1084, caméra inclinée à 60°). `coveredInsets` (`@geoleaf/host-runtime`, partagé
avec `isochrone`) mesure ce que les volets et la feuille (`.gl-shell__pane`), les champs posés sur la
carte (`.gl-shell__map-fields`), ses boutons (`.gl-shell__map-buttons`), la barre d'état
(`.gl-shell__status`) et le crédit du fond de carte (`.maplibregl-ctrl-attrib`) recouvrent, bord par
bord ; le test d'inclusion projette les étapes **et chaque sommet du tracé** à l'écran
(`map.project`, juste sous une caméra inclinée) contre la zone non recouverte, et la marge du
cadrage ajoute ces retraits. Sans projection lisible, la vue géographique seule décide. Un volet qui
pousse la carte ne la recouvre pas : il ne compte pas.

🛑 **Une surface occupe le bord dont le retrait qu'elle impose est la plus petite part de la carte
sur cet axe.** Rangée au contact ou à la profondeur brute, la feuille d'un téléphone irait à gauche
plutôt qu'en bas. En proportion, un volet va sur son côté, la feuille en bas, le crédit d'un coin sur
le bord qu'il recouvre à peine, et une bande large et basse en haut ou en bas, qu'elle touche un bord
ou flotte.

🛑 **Caméra inclinée : le cadrage se corrige une fois, après l'atterrissage.** Le moteur cadre la
boîte au sol comme vue d'en haut, puis garde l'inclinaison : à 60°, le côté proche de la boîte
s'élargit à l'écran. Rejoué sur le code de caméra du moteur, l'étape de Buenos Aires tombait à
x = 1075, à 9 px du panneau, là où une caméra à plat la laisse à 96 px. Au `moveend` du cadrage, si
la caméra est bien celle que `cameraForBounds` annonçait, les étapes sont projetées : chaque bord où
l'une d'elles est à moins de 48 px de la zone non recouverte reçoit deux fois le manque en marge
(un retrait asymétrique ne décale la boîte que de sa demi-différence), et le tracé est recadré une
seule fois. Un vol interrompu par l'utilisateur n'atterrit pas où annoncé : rien n'est corrigé.

🛑 **Caméra retenue par les bornes, feuille ouverte au téléphone : elle descend à son en-tête.** Sous
`positionFixed`, les bornes de caméra du profil interdisent un zoom qui montrerait plus que leur
emprise : au téléphone, la bande libre au-dessus de la feuille est trop basse, et la caméra s'arrête plus
près que demandé — mesuré sur Pixel 7, Saint-Denis → Saint-Pierre : zoom 8,04 visé, 8,58 obtenu,
l'arrivée sous la feuille. Plus de marge ne demanderait qu'un zoom plus bas encore. Au `moveend`, si le
zoom obtenu dépasse le zoom annoncé et qu'une étape reste hors de la zone non recouverte,
`routing` appelle `lowerSheet()` (`@geoleaf/host-runtime`), remesure les surfaces une fois la feuille
arrêtée, et recadre une seule fois. Sans feuille ouverte (un écran large), l'appel rend `false` et l'atterrissage reste tel
quel. Un zoom obtenu plus BAS que l'annoncé est un geste de l'utilisateur : rien ne bouge.

⚠️ **La boîte est construite sur les POINTS ET sur la ligne décodée.** Un fournisseur accroche les
étapes au réseau, donc un point peut se trouver à quelques mètres de la ligne qu'il a produite :
cadrer sur la seule ligne laisse parfois un marqueur juste hors champ — la première chose qu'on
cherche. Et une ligne qui longe une côte sort loin de la boîte de ses étapes : cadrée sur les seuls
points, Saint-Denis → Saint-Pierre en laissait une part hors de la vue. Le déficit de marge qui déclenche la correction d'une caméra inclinée ignore moins d'un
demi-pixel : un cadrage à plat laisse une étape à 48 px moins un arrondi, et un second cadrage
identique partait pour lui.

**Un itinéraire de part et d'autre de 180°** est déroulé avant d'être tracé et cadré : la longitude
continue au-delà de ±180 (`179,99` puis `180,03`), donc la ligne prend le court chemin et la boîte
est celle du trajet. Tracé tel que le moteur l'a répondu, le trait faisait le tour du monde et le
cadrage prenait la planète. Le guidage, lui, reçoit la ligne du moteur sans déroulé : il la compare
à une position GPS, toujours comprise entre −180 et 180.

## Le quota — ce qui part vraiment sur le réseau

🛑 **La ligne de backlog qui a motivé ce lot disait faux, et le compteur l'a démenti.** Elle
annonçait qu'« une composition modifiée trois fois de suite émet trois calculs complets ». Mesuré :
elle en émet **zéro**. `compute()` n'est atteint que depuis le bouton ; modifier la liste efface le
tracé et s'arrête là.

Ce qui dépense réellement du quota, sur la même mesure :

- **appuyer plusieurs fois** sur « calculer » — ce que les gens font après un échec, après une
  réponse lente, ou simplement deux fois. **Rien ne l'empêchait** : le bouton n'était désarmé que
  sur une liste non routable ;
- **recalculer après un aller-retour** — ajouter une étape, la retirer, réappuyer.

| Pièce                     | Ce qu'elle couvre                                                 |
| ------------------------- | ----------------------------------------------------------------- |
| Garde de ré-entrance      | les appuis répétés sur le MÊME itinéraire pendant l'attente       |
| `route-cache.ts`          | la demande identique, quel que soit le temps écoulé               |
| `__tests__/quota.test.ts` | **le compteur** — sans lui, les deux au-dessus sont invérifiables |

**Un refus « pas d'itinéraire » à plus de deux étapes coûte une requête de plus par tronçon (1.2.0).**
Le moteur refuse la demande entière sans dire quel tronçon manque. Les tronçons partent l'un après
l'autre, jamais ensemble, et passent par le cache. À deux étapes, aucune requête de plus.

⚠️ **La garde porte sur l'époque de l'itinéraire, pas sur « occupé » (1.2.0)** : une liste modifiée
pendant l'attente est un autre itinéraire, dont le calcul doit partir. La réponse en retard est
écartée.

⚠️ **Une garde et non un anti-rebond temporisé.** Une temporisation RETARDERAIT un appui explicite,
qui est le geste qu'un utilisateur est en droit de voir répondre tout de suite. La garde ne refuse
que ce qui arrive pendant que la première réponse se fabrique — et elle est relâchée dans un
`finally`, parce qu'une garde coincée transforme une panne passagère en panneau définitivement
inutilisable.

### Ce que la clé de cache porte, et pourquoi chaque terme y est

**Le mode, la difficulté des sentiers et la langue.** Le narratif vient du moteur, dans la langue qu'on lui a demandée : une clé
sans la langue servirait à un conducteur français les instructions anglaises calculées une minute
plus tôt — le même tracé, la mauvaise voix, et rien à l'écran pour l'expliquer.

**L'ordre des étapes.** L'inverser est un autre trajet, et un fournisseur y répond autrement.

**Les coordonnées ARRONDIES au mètre.** Une étape choisie sur la carte porte toute la précision d'un
flottant : re-choisir le « même » endroit donnerait une clé différente et le cache serait décoratif.

⚠️ **Un échec n'est jamais mis en cache** — le mettre rendrait une panne réseau permanente pour le
reste de la session, avec un « réessayer » qui ne quitte jamais la page.

⚠️ **Il n'y a pas d'expiration**, et c'est juste **pour les moteurs livrés**, qui calculent en flux
libre. Un moteur sensible au trafic rendrait ce cache **faux** et non simplement périmé : c'est le
paragraphe à rouvrir le jour où l'on en ajoute un.

## Frontières

- **Vers le cœur** : par `globalThis.GeoLeaf.*` uniquement. Aucun import de `@geoleaf/core`, pas même
  un type — sauf l'analyseur de coordonnées, embarqué (§Le chemin de saisie) ; aucune implémentation du cœur n'est importée (INV-NS).
- **Vers `navigation`** : aucune. La flèche va dans l'autre sens, et elle ne porte que des types.
- **Vers le rendu** : le plugin publie sa géométrie par la couture du cœur. Il ne crée pas de
  source MapLibre, il ne dessine pas.
- **Vers un backend d'hôte** : hors périmètre. Le contrat de fournisseur peut l'accueillir plus
  tard ; un adaptateur adossé au connecteur de l'application hôte se nommerait par sa **fonction**.
