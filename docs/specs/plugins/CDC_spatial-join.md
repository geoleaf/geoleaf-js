---
type: spec-plugin
title: spatial-join — les points d'une couche comptés et agrégés par polygone d'une autre
plugin_id: spatial-join
package: "@geoleaf-plugins/spatial-join"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: cff12675d
date: 25 décembre 2026
---

# spatial-join — les points d'une couche comptés et agrégés par polygone d'une autre

**Type :** plugin, publié à sa première version · **Paquet :** `@geoleaf-plugins/spatial-join` ·
**Code :** `packages/plugins/spatial-join/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici dans d'autres fiches, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (cff12675d).** Commentaires et documentation : aucun comportement ne change. Corrigé ici aussi : quand `refresh()` rend `null`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (b2c46b8ef).** `ef6cc99ab` : une lecture des points d'une couche non chargée sert les passages des cinq minutes qui suivent et les jointures sur les mêmes points ; elle finit quand la couche est construite ou écrite, à `refresh()`, à un échec et à l'arrêt. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (e95a2ca12, 0012886a4).** La jointure lit les points d'une couche non chargée par `GeoLeaf.Layers.readDeclared` quand le core l'expose, s'abandonne à l'arrêt du greffon, et dit le motif d'un refus de lecture. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre** — spatial-join 1.0.2. `31071be50` ne touche du sujet qu'un commentaire de `src/entry.ts` : la citation de la garde des manifestes, passée de `.js` à `.ts`. La version est celle de l'estampille précédente, sans publication entre les deux. Le code ne change pas.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre** — spatial-join 1.0.2. `5fac634b7` ne touche du sujet que des commentaires : les citations de suites de test passées de `.js` à `.ts`, dans `src/entry.ts`, d'où la version. Le code ne change pas.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**.

---

## Périmètre

### Ce que le plugin fait

Pour chaque **jointure** que le profil déclare, il place les points d'une couche dans les polygones
d'une autre, calcule par polygone un **compte**, une **somme** ou une **moyenne** d'un champ des
points, et **écrit** le résultat sur les polygones comme des propriétés ordinaires. Un style par
classes ou par symboles proportionnels les lit ensuite comme n'importe quel champ ; les infobulles,
la table et les filtres les voient aussi.

### Ce qu'il ne fait pas

- **Il ne charge rien et ne crée aucune couche.** Les deux couches sont celles du profil ; il lit
  leurs entités par `GeoLeaf.Layers.getFeatures` et n'écrit que les polygones, par
  `GeoLeaf.Layers.setData`. Rien ne part vers un serveur.
- **Il ne compte pas deux fois.** Un point contenu par deux polygones va au **premier**, dans
  l'ordre de la couche.
- **Ni lignes, ni distances, ni tampons**, ni minimum, maximum ou médiane : la forme des agrégats
  (`op`, `field`, `as`) les accueille sans rupture le jour où ils viennent.
- **Aucune couche de tuiles vectorielles** : elle ne tient pas ses entités en mémoire.

### Pourquoi un greffon, et ce que le cœur porte pour lui

La grille de placement de [`CDC_kernel.md`](../CDC_kernel.md) (§Dépendances et frontières) désigne
le greffon : un tiers écrit ce calcul avec la seule API publique — lire, calculer, écrire. Un seul
geste n'était pas public : **résoudre de nouveau un style calculé** sur les entités du moment, que
seul le changement de style savait faire. Il l'est devenu, `GeoLeaf.Layers.restyle(layerId)`
(`@geoleaf/core` 3.27.0, `packages/core/src/kernel/geojson/layer-restyle.ts`) ; sans lui, les
classes d'un style garderaient les bornes calculées avant la jointure.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                          |
| ------------ | ------------------------------- |
| `name`       | `spatial-join`                  |
| `label`      | `GeoLeaf Spatial Join`          |
| `requires`   | `[]`                            |
| `optional`   | `[]`                            |
| `namespace`  | `GeoLeaf.SpatialJoin`           |
| `paquet npm` | `@geoleaf-plugins/spatial-join` |

`restyle` est lu au moment de l'appel : avec un cœur antérieur à 3.27.0, les valeurs sont écrites
et le rapport dit `restyled: false`. La plage se lit dans `package.json`, champ `peerDependencies`.

---

## Chargement — préchargé quand le profil déclare une jointure

Le plugin calcule sur les couches **à mesure qu'elles se chargent** ; il démarre sur
`geoleaf:app:ready`. Chargé au premier clic, il manquerait ce signal : il n'a d'ailleurs pas de
bouton. L'application le **précharge** donc au `beforeBoot`, quand le profil fusionné porte un bloc
`spatial-join` qui n'est pas coupé et déclare au moins une jointure (`apps/geoleaf-app/init.js`,
`_readPluginBlocks`) — la classe de `geocoding` et de `position-share` en mode `auto`.

Chargé après le boot par un intégrateur (`GeoLeaf.plugins.load`), il démarre tout de suite sur les
couches déjà là.

## Les étapes d'`entry.ts`

| Étape                      | Ce qu'elle fait ici                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------- |
| Montage du namespace       | `GeoLeaf.SpatialJoin = buildPublicApi()`                                              |
| Auto-enregistrement        | Le manifeste ci-dessus, `healthCheck` sur la présence du namespace                    |
| Ré-exports de types        | Le rapport, la déclaration d'une jointure et d'un agrégat : des types seuls           |
| Module au registre du cœur | Le **démontage** : écouteurs, relances en attente, rapports                           |
| Démarrage                  | `initLifecycle()` : sur `geoleaf:app:ready`, et tout de suite si la carte existe déjà |

---

## API publique — `GeoLeaf.SpatialJoin`

La façade (`src/public-api.ts`) ne fait que déléguer.

| Méthode         | Rôle                                                                                                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `getReport(id)` | Le dernier rapport d'une jointure, ou `null` avant son premier passage. Une copie                                                                                                                                              |
| `getReports()`  | Le dernier rapport de chaque jointure, refusées comprises                                                                                                                                                                      |
| `refresh(id)`   | Lance une jointure tout de suite, sans attendre une écriture de ses couches. Rend son rapport ; celui du refus pour une jointure refusée ; `null` pour un identifiant inconnu, ou quand une couche a changé pendant le passage |

Chaque passage émet aussi `geoleaf:spatial-join:report` sur `document`, typé dans la carte des
événements du cœur (`packages/core/src/contracts/event-bus.contract.ts`). Le rapport porte `status`
(`ok`, `waiting`, `refused`, `error`), `reason`, les comptes `points`, `contours`, `assigned`,
`outside`, `invalid`, `empty`, `mode` (`worker` ou `main`), `ms`, `written`, `restyled` et `at`.
La surface publiée fait foi dans `docs/reference/API_SURFACE.txt`, générée.

---

## Quand une jointure passe

Le module `spatial-join-api.ts` tient l'ordonnancement.

- **Au démarrage**, chaque jointure exécutable est demandée. Une jointure dont la couche de
  contours n'est pas encore là rend un rapport `waiting`, qui nomme la couche, et attend sa venue :
  la jointure écrit sur les contours, ils doivent être sur la carte.
- **Les points d'une couche non chargée** se lisent par `GeoLeaf.Layers.readDeclared` quand le core
  l'offre (3.33.0 et suivantes) : collection GeoJSON d'un fichier, d'une adresse distante ou portée
  par le profil. Une source que le core refuse de lire ainsi (chargeur d'un greffon, API OGC,
  tuiles, magasin de l'appareil) laisse la jointure en `waiting` avec le motif, jusqu'à ce qu'un
  thème affiche la couche. L'arrêt du greffon abandonne la lecture en cours (`AbortSignal`).
  **Une lecture sert les passages qui suivent** (`declared-points.ts`), et les jointures qui portent
  sur les mêmes points : modifier un polygone ne retélécharge pas la collection. Elle finit dès que
  la couche de points est construite ou écrite sur la carte, à un `refresh(id)`, à un échec, et au
  bout de cinq minutes — une modification faite à la source par un tiers ne donne aucun événement,
  seul l'âge peut y mettre fin.
- **Ensuite**, sur `document` : `geoleaf:layer:added` (une couche construite, ou reconstruite par un
  thème) et `geoleaf:layer:updated` (le magasin d'une couche écrit). Toute écriture de l'une des
  deux couches redemande la jointure.
- **Une rafale donne un passage**, `debounceMs` après la dernière écriture ; les passages qui écrivent
  la même couche de polygones ne se chevauchent jamais, le suivant attend le courant. Deux jointures
  qui comptent des points différents dans les mêmes polygones lisent ainsi chacune l'écriture de
  l'autre.
- **Un passage en cours à l'arrêt du greffon n'écrit plus rien** : il se sait périmé, et ne touche
  pas l'application suivante.

> ⚠️ **Écart au CDC de vision.** Il prévoyait `geoleaf:geojson:layers-loaded`. Cet événement part
> sur le bus de la carte, pas sur `document`, et ne dit rien d'une couche reconstruite par un thème.
> `geoleaf:layer:added`, émis couche par couche, couvre les deux.

### 🛑 Ce qui l'empêche de se nourrir lui-même

Le plugin écrit les polygones, et cette écriture est elle-même un `geoleaf:layer:updated`.

1. **Son écriture est encadrée** : l'écho synchrone qu'elle produit est ignoré.
2. **Une écriture qui ne change rien n'est pas faite** (`withAggregates` rend `null` quand chaque
   polygone porte déjà ces valeurs). C'est ce qui arrête l'écho **tardif** : une couche dotée d'une
   jointure attributaire termine son écriture plus tard, de façon asynchrone ; elle déclenche un
   passage, qui trouve les valeurs en place et s'arrête là.
3. **Aucune chaîne** : une jointure dont les points sont les polygones d'une autre est refusée
   (`validate.ts`). Refuser toute chaîne est plus strict que nécessaire — une chaîne sans cycle
   termine —, et c'est la règle qu'un intégrateur lit en une ligne.

### 🛑 Jamais une copie périmée

Les polygones écrits sont des copies de ceux lus au début du passage. Si l'une des deux couches est
écrite par un autre pendant le calcul, écrire ces copies déferait cette écriture : le passage
**renonce**, sans rapport, et le passage que cette écriture a demandé suit.

---

## Le calcul

- **Préparation** (`engine/pack.ts`) : les polygones deviennent des tableaux plats — coordonnées,
  débuts d'anneau, de polygone et d'entité, boîte de chaque entité ; les points, deux
  `Float64Array`. Une entité qui n'est pas un polygone est un contour **vide** qui garde sa place :
  les indices restent ceux de la couche. Un point sans position utilisable est écarté et compté
  (`invalid`) ; un `MultiPoint` est placé par sa première position.
- **Affectation** (`engine/assign-points.ts`) : une grille uniforme des points, quatre par case
  environ ; pour chaque polygone, les cases sous sa boîte, le test de la boîte, puis le rayon
  pair-impair sur ses anneaux, trous soustraits, parties d'un multipolygone essayées tour à tour.
- **Agrégats** (`engine/aggregate.ts`) : une valeur compte quand c'est un nombre fini, ou une chaîne
  non vide qui se lit comme tel — la règle du cœur pour l'échelle d'un symbole proportionnel.
  Polygone sans point : `0` pour `count` et `sum`, `null` pour `mean`.

> ⚠️ **Écart au CDC de vision : pas de `kdbush`.** Il prévoyait un index des points par `kdbush`.
> Mesurée sur le même banc, la grille écrite dans le greffon place chaque point comme lui, va plus
> vite, et évite la dépendance (≈ 1,9 Ko gz). Le coût suit les sommets des polygones, pas l'index.

### Le worker — un `blob:`, et le fil principal à défaut

`engine/run-assignment.ts` démarre un worker depuis le **texte même** d'`assignPoints`
(`Function.prototype.toString`) : le greffon reste un seul fichier, sans script de worker à servir
ni adresse à résoudre. Il exige `worker-src blob:` dans la CSP ; celle de l'application livrée l'a.

Une page qui le refuse le fait par une exception ou par un événement `error`, selon le navigateur ;
dans les deux cas, le fil principal reprend le calcul, **par tranches** de polygones séparées par
un retour au navigateur. Le résultat est le même, le rapport dit `mode: "main"`. Le navigateur, lui,
écrit son refus dans la console : le greffon ne peut pas l'en empêcher.

🛑 **`assignPoints` se suffit à lui-même, et doit le rester.** Une référence à quoi que ce soit hors
de son corps serait indéfinie dans le worker, et le repli, qui appelle la même fonction, ne le
montrerait jamais. La garde `__tests__/assign-points.test.ts` l'exécute depuis son texte, dans un
contexte neuf (`node:vm`). Pour la même raison, la fonction porte `istanbul ignore next` : sous
`test:coverage`, l'instrumentation écrirait ses compteurs **dans** le corps.

---

## Configuration

Le plugin lit **une seule branche** du profil, `modules.spatial-join`, par `src/config.ts`. Le
schéma de profil nomme ce bloc, ouvert (`profiles/schemas/profile.schema.json`).

| Clé          | Type    | Défaut | Règle                                                                                                                                                                                                    |
| ------------ | ------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`    | booléen | `true` | `false` : chargé, il ne calcule rien                                                                                                                                                                     |
| `joins`      | liste   | `[]`   | Les jointures : `{ id, points, contours, aggregates: [{ op, field?, as }] }`. `op` parmi `count`, `sum`, `mean` ; `sum` et `mean` exigent `field`. Une déclaration invalide est **refusée** et rapportée |
| `worker`     | booléen | `true` | `false` : fil principal, par tranches                                                                                                                                                                    |
| `debounceMs` | nombre  | `150`  | Calme attendu après une écriture d'une des deux couches. Négatif ou non fini : le défaut                                                                                                                 |

**Refusée, jamais écartée en silence.** Sont refusées : une jointure sans `id`, ou dont l'`id` est
déjà pris ; `points` ou `contours` absents, ou la même couche ; aucun agrégat ; un `op` inconnu ; un
`sum` ou un `mean` sans `field` ; un même champ `as` écrit deux fois ; un `as` qui n'est pas un
identifiant (`^[A-Za-z_][A-Za-z0-9_]*$`, sans espace ni accent), ou qui nomme `prototype` ou un membre
de `Object.prototype` (`__proto__`, `constructor`, `toString`…) ; une chaîne. Le refus part en
avertissement de console et en rapport `refused`, avec son motif.

> ⚠️ **Écart au CDC de vision : bloc ouvert, pas de refus du champ d'une jointure attributaire.**
> Il prévoyait un schéma fermé publié par le greffon, et le refus d'un `as` qui écraserait un champ
> de la jointure attributaire de la même couche. Le bloc suit ses voisins (ouvert, jugé par le
> lecteur) ; le second refus demanderait de lire la configuration de jointure de la couche, interne
> au cœur. Un `as` homonyme écrase le champ joint : c'est au profil de nommer ses champs.

---

## Démonstration

Le profil `monde` déclare deux jointures (`profiles/monde/config/plugins/spatial-join.json`) : les grands
aéroports comptés par pays, dans `nb_aeroports`, et les centrales comptées et sommées par pays. Le style
`aeroports` de la couche `pays` lit le compte, et le thème `population-aeroports-pays` l'affiche
avec les points.

## Tests

`npm test -w @geoleaf-plugins/spatial-join` ; couverture : `npm run test:coverage -w
@geoleaf-plugins/spatial-join`.

| Suite                        | Ce qu'elle tient                                                                                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assign-points.test.ts`      | Trou, multipolygone, boîte sans polygone, chevauchement, bord commun, contour vide ; la grille contre un rayon indépendant ; l'exécution depuis le texte |
| `aggregate-validate.test.ts` | Compte, somme, moyenne, valeurs qui ne comptent pas ; écriture évitée ; chaque refus et son motif                                                        |
| `run-assignment.test.ts`     | Le fil principal par tranches ; le repli sur un constructeur qui lève et sur un worker en erreur                                                         |
| `spatial-join.test.ts`       | Écriture et `restyle` ; l'écho propre ; l'écho tardif ; l'attente d'une couche ; la copie périmée ; le refus ; l'arrêt                                   |

Le worker réel, et la CSP qui le refuse, ne s'éprouvent que dans un navigateur.

## Sécurité et données

- Aucune requête, aucun stockage. Le greffon lit et écrit le magasin des couches, rien d'autre.
- Le worker est construit depuis le code du greffon, jamais depuis une donnée.
- Les noms de champ `as` et `field` viennent du profil, comme les champs qu'un style lit.
