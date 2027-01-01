---
type: spec-plugin
title: geocoding — la recherche d'adresse sur la carte
plugin_id: geocoding
package: "@geoleaf-plugins/geocoding"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: e9183bc24
date: 1er janvier 2027
---

# geocoding — la recherche d'adresse sur la carte

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/geocoding` ·
**Code :** `packages/plugins/geocoding/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (e9183bc24).** Version 2.1.0 : `layers` cherche dans tous les thèmes et montre l'entité sur le sien. Relu : §Périmètre, GC-05, GC-21, la configuration, les dépendances au core.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Version 2.0.2 : l'agent envoyé porte la version du paquet. Relu : la requête au service. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (e2983f2a6).** README du paquet remis d'accord avec le code, version en patch ; aucun code ne change. Fiche relue contre le code le même jour.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : la recherche est une fonction de menu de type `field`, `geocoding.search` : un champ que l'interface pose dans le ruban, ou en haut de la carte sur un téléphone, et un volet pour ses résultats. `open()` ne prend plus de bouton, et rien n'écoute plus `geoleaf:toolbar:action`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (a33dcbf80).** Échap dans un champ vide ne change plus le focus (§Accessibilité, Clavier et lecteur d'écran). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (18198df48).** La rangée de tête déclarée suit la taille du texte et sert aussi aux outils flottants (§Accessibilité, Rangée de tête déclarée). Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **C'est le plugin COMPLET du lot : le seul qui en exerce toutes les étapes.** Il a une
> interface, des dictionnaires i18n, un cycle de vie, une fonction de menu, une configuration de
> profil et une CSS. Les trois autres fiches du lot
> ([`cog`](CDC_cog.md), [`flatgeobuf`](CDC_flatgeobuf.md), [`file-import`](CDC_file-import.md))
> couvrent des formes plus pauvres — c'est ici que le squelette de fiche est mis à l'épreuve.

---

## Périmètre

### Ce que le plugin fait

Il donne à l'interface un **champ de recherche**, interroge un ou plusieurs fournisseurs, propose les
résultats, et amène la carte sur celui que l'utilisateur choisit. La recherche est aussi disponible
**par programme**, sans interface.

Les fournisseurs se résolvent par un **registre** (1.1.0 — un `switch` fermé jusque-là) : la base
d'adresses nationale française, deux services mondiaux, **n'importe quel point d'accès HTTPS**
rendant une collection d'entités GeoJSON, **`layers` — les entités de tous les thèmes du profil**,
par `GeoLeaf.Layers.searchAll` —, et ce qu'un intégrateur ajoute par `registerProvider`. Le patron est
celui du plugin [`routing`](CDC_routing.md), qui refusait déjà toute substitution silencieuse.

### Ce qu'il ne fait pas

- **Il ne géocode pas en sens inverse** : d'une adresse vers un point, jamais d'un point vers une
  adresse.
- **Il n'assainit pas les résultats lui-même par du HTML** : les libellés sont posés en texte, ce
  qui rend l'injection impossible par construction.
- **Il ne stocke rien** : ni historique de recherche, ni cache de résultats.
- **Il n'ajoute pas de couche** : il déplace la vue, il ne matérialise pas le résultat en entité. Une
  entité trouvée par `layers` est sélectionnée par le core (`GeoLeaf.Layers.reveal`), pas par lui.
- **Il ne cherche pas en tuiles vectorielles, et ne lit pas l'index des autres thèmes lui-même** : le core
  s'en charge (`GeoLeaf.Layers.searchAll`). Sans index ou sans réseau, `layers` rend ce que la carte tient.
- **Il ne place pas son champ** : l'interface le pose, et le menu du profil décide où.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                            |
| ------------ | --------------------------------- |
| `name`       | `geocoding`                       |
| `label`      | `Geocoding (recherche d'adresse)` |
| `requires`   | `[]`                              |
| `optional`   | `[]`                              |
| `namespace`  | `GeoLeaf.Geocoding`               |
| `paquet npm` | `@geoleaf-plugins/geocoding`      |

✅ **Le `label` valait `geocoding` — l'identifiant, pas un nom lisible.** Corrigé le 29/07/2026
en même temps que celui de [`table`](CDC_table.md), l'autre des deux seuls dans ce cas.
Le contrat décrit ce champ comme un « nom lisible (toasts, rapports) », et les trois autres plugins
du lot en portaient déjà un.

⚠️ **PC-03 ne vérifie que la PRÉSENCE du champ**, pas son utilité — donc rien ne rougissait, et rien
ne rougirait si l'écart revenait. C'est la limite connue de cette gate, et elle vaut d'être sue :
ce que la table `## Manifeste d'enregistrement` de cette fiche garantit, c'est que le libellé
**documenté** est celui **déclaré**, pas qu'il soit lisible.

### Les étapes d'`entry.ts`

| Étape                              | Ce qu'elle fait ici                                                                                                                                                                                                                    |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 — dictionnaires i18n **d'abord** | Six langues, un fichier chacune (`src/lang/index.ts`), dont la page ne télécharge que celle qu'elle affiche ; déclarées **avant** tout rendu, sans quoi les libellés ne résoudraient pas                                               |
| 2 — montage du namespace           | `GeoLeaf.Geocoding = buildPublicApi()`                                                                                                                                                                                                 |
| 3 — cycle de vie                   | `GeocodingRegistry.init()` — s'abonne à la disponibilité de la carte                                                                                                                                                                   |
| 4 — auto-enregistrement            | Le manifeste ci-dessus                                                                                                                                                                                                                 |
| 5 — module au registre du core     | `registerPluginModule({ id, destroy, ui: { isAvailable, functions } })` — le `destroy()` retire la recherche, sur les **deux** chemins de chargement ; la fonction `geocoding.search` n'est jointe que sous `isInitialized() !== true` |

⚠️ **Le module porte le démontage** (1.1.2). `GeoLeaf.mount()` démonte l'application en
détruisant le registre de modules du core : le `destroy()` du module appelle
`GeocodingRegistry.destroy()`, et la recherche quitte la page. Elle revient au `geoleaf:map:ready` suivant, que `GeocodingRegistry.init()` écoute pour
de bon ; l'`init()` du module n'a rien à faire. Il vaut sur les deux chemins de chargement. Seule la fonction de menu reste propre au chemin eager.

**La fonction `geocoding.search`** est de type `field` : l'interface montre le champ lui-même
(`control: { type: "element", selector: ".gl-geocoding-field" }`), pas un bouton. Elle ouvre le volet
`geocoding`, où s'affichent les résultats. Place par défaut : onglet « Explorer », en tête ; sur un
téléphone, le champ est en haut de la carte.

⚠️ **La `profileKey` de la fonction est `modules.geocoding.showButton`**, et
`ui.showGeocoding` — la clé historique du bouton de recherche du core — n'en est plus que le
`legacyProfileKey`. La canonique **gagne dès qu'elle est présente** ; l'ancienne ne parle que dans
son silence, et **l'absence des deux vaut visible** — voir
`packages/core/src/kernel/ui/ui-slot-builder.ts`, `_configuredVisibility` : la sentinelle
`undefined` est exactement ce qui rend ce repli possible, un `get(clé, défaut)` rendant « absente »
et « déclarée `true` » indiscernables. `PC-14` (`scripts/verify-plugin-contract.cjs`) rend
désormais la branche exécutoire et **exempte explicitement `legacyProfileKey`**, qui n'existe que
pour ne pas casser un profil déjà écrit.

🛑 **Et la FONCTION de l'étape 5 ne vaut que sur le chemin EAGER** : elle n'est jointe que tant que
`registry.isInitialized() !== true` (`registerPluginModule`, `@geoleaf/host-runtime`). Chargé avant
`boot()` — ce que prescrit le README publié —, cet appel en est la **seule** déclaration ; chargé
après `init()`, le menu est déjà construit. `apps/geoleaf-app/init.js` ne déclare **aucune** fonction
paresseuse pour ce plugin : elle n'aurait été dessinée que sans préchargement, donc quand le plugin ne
pouvait rien ouvrir (voir `enabled` ci-dessous). ⚠️ La condition est `!== true` et non `=== false` :
un hôte qui n'expose pas `isInitialized` garde sa fonction. `geocoding` est le **cas eager réel du
dépôt** — préchargé par `beforeBoot` —, et c'est ce que vérifie `scripts/probe-slot-timing.mjs`.

🛑 **CE PLUGIN NE PEUT PAS ÊTRE PUREMENT PARESSEUX, et l'oublier l'a cassé en silence.**
Il s'abonne à `geoleaf:map:ready` **au moment de son import**, et son contrôle ne se monte que
là. L'application doit donc le **précharger dans `beforeBoot`** quand le profil porte
`modules.geocoding.enabled: true` — c'est le seul point du cycle qui court après le config et
avant la création de la carte. Mesuré le 08/08/2026 : rendu paresseux sans cet ajout, il
n'était chargé par personne, et **GC-01 ne se produisait plus du tout** — sans erreur, avec
`isEnabled()` qui rendait `true`. Le charger après coup ne répare rien : l'écouteur serait posé
après l'événement.

⚠️ Son `init()` porte depuis un **repli** « la carte est peut-être déjà prête », qui rend le
montage insensible à l'ordre de chargement. Il ne remplace pas le préchargement — sans lui, rien
ne charge le plugin — mais il ferme le chemin tardif (`plugins.load()` après le boot),
mesuré cassé lui aussi. La classe entière est instruite pour `editor` et `table`.

### Les clés i18n sont PLATES et pointées

Les dictionnaires portent `geocoding.toolbar.button`, `geocoding.control.placeholder`… en clés
**plates**. Le code du core l'exige : sa table fusionnée est indexée directement et **ne découpe
jamais sur le point**, donc un dictionnaire imbriqué résoudrait silencieusement vers rien.
`entry.ts` porte cet avertissement sur place.

Aucune entrée pour l'alias de langue allemand n'est nécessaire : le core le résout vers l'allemand
pour les deux codes.

---

## Fonctionnalités

| ID    | Fonctionnalité                                 | Entrée                                                          | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Code                                            |
| ----- | ---------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| GC-01 | Montage de la recherche                        | Carte disponible, capacité activée                              | Le champ et le volet de ses résultats sont construits, rangés hors de vue (`parkElements`), puis pris par l'interface : le champ dans le ruban, ou en haut de la carte sur un téléphone                                                                                                                                                                                                                                                                                                                                    | `registry.ts` → `init` ; `control.ts`           |
| GC-02 | Recherche à la frappe                          | Saisie au-delà du minimum de caractères                         | Requête au fournisseur, résultats proposés dans le volet `geocoding`, que la première réponse ouvre ; une réponse arrivée après un changement du texte n'est pas montrée                                                                                                                                                                                                                                                                                                                                                   | `control.ts` ; `registry.ts` → `search`         |
| GC-03 | Anti-rebond de la frappe                       | Frappe rapide                                                   | Une seule requête après le délai configuré                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `control.ts`                                    |
| GC-04 | Seuil de déclenchement                         | Saisie plus courte que le minimum                               | Aucune requête ; le volet dit combien de caractères saisir                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `control.ts`                                    |
| GC-05 | Choix d'un résultat                            | Clic ou validation au clavier                                   | Une ENTITÉ trouvée dans la carte est **montrée sur son thème et sélectionnée** (`GeoLeaf.Layers.reveal`, ou `focus` sur un core antérieur) ; une adresse fait **voler** la carte vers un point, ou **cadrer** une emprise ; puis un événement est émis                                                                                                                                                                                                                                                                     | `registry.ts` → `_onSelect`                     |
| GC-06 | Recherche par programme                        | `search(query, limit?)`                                         | Les résultats, **sans que l'interface soit visible**                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `public-api.ts` → `search`                      |
| GC-07 | Sélection par programme                        | `selectResult(result)`                                          | Même déplacement de carte et même événement qu'un choix utilisateur                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `public-api.ts` → `selectResult`                |
| GC-08 | Fournisseur français par défaut                | Aucun `provider` configuré                                      | La base d'adresses nationale, interrogée sur la Géoplateforme (`https://data.geopf.fr/geocodage/search`, 1.3.3) — **sans clé d'API**, hors de tout cache (`no-store`)                                                                                                                                                                                                                                                                                                                                                      | `provider-registry.ts` → `createProvider`       |
| GC-09 | Fournisseurs mondiaux                          | `provider: "nominatim"` ou `"photon"`                           | Le service correspondant, réponses **normalisées** vers la même forme de résultat                                                                                                                                                                                                                                                                                                                                                                                                                                          | `provider.ts`                                   |
| GC-10 | Point d'accès sur mesure                       | `provider: "https://…"`                                         | Le point d'accès est interrogé, sa collection d'entités normalisée                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `provider.ts` → fournisseur sur mesure          |
| GC-11 | **Valeur de fournisseur inconnue ou non sûre** | `provider: "nominatum"`, `"http://…"`, `"javascript:…"`         | **Refusée, seule comme dans une liste** (1.3.0) : rien n'est interrogé pour elle, et un avertissement la nomme avec les noms connus. Jusqu'en 1.2.x, seule, elle se repliait sur le fournisseur par défaut — qui recevait la saisie sans que le profil l'ait nommé ; 1.1.0 annonçait le refus. Jamais d'appel vers la valeur elle-même                                                                                                                                                                                     | `provider-registry.ts` → `createProvider`       |
| GC-12 | Restriction par emprise                        | `bbox`                                                          | Traduite **différemment selon le fournisseur** : filtre strict pour deux d'entre eux, **biais de proximité** par le centroïde pour la base française, qui n'a pas de filtre strict                                                                                                                                                                                                                                                                                                                                         | `provider.ts`                                   |
| GC-13 | Restriction par pays                           | `countrycodes`                                                  | Appliquée par un seul fournisseur, **ignorée** par les autres — et c'est documenté sur le type                                                                                                                                                                                                                                                                                                                                                                                                                             | `provider.ts`                                   |
| GC-14 | Encodage de la saisie                          | Saisie contenant `&`, `?`, des espaces                          | Encodée avant d'entrer dans l'URL                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `provider.ts`                                   |
| GC-15 | Libellés posés en texte                        | Résultat dont le libellé contient du balisage                   | Rendu littéral — jamais interprété                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `control.ts`                                    |
| GC-16 | Focus par programme                            | `open()`                                                        | Le champ prend le focus ; sans effet tant que la recherche n'est pas montée                                                                                                                                                                                                                                                                                                                                                                                                                                                | `registry.ts` → `open` ; `control.ts` → `focus` |
| GC-17 | Effacer                                        | Bouton « Effacer la recherche », affiché dès qu'il y a du texte | Champ vidé, volet fermé, focus gardé dans le champ                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `control.ts`                                    |
| GC-18 | Lecture de configuration **paresseuse**        | Configuration de profil rechargée à chaud                       | Le fournisseur et ses réglages sont relus **à chaque recherche**, sans réinitialiser le registre ; ce que le contrôle reçoit au montage (`debounceMs`, `minChars`, `resultLimit`, `placeholder`, `flyToZoom`) attend son remontage au prochain `geoleaf:map:ready`                                                                                                                                                                                                                                                         | `registry.ts` ; `config.ts`                     |
| GC-19 | Démontage                                      | `destroy()`                                                     | Contrôle retiré et écouteurs DOM relâchés                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `public-api.ts` → `destroy`                     |
| GC-20 | Lecture de l'état d'activation                 | `isEnabled()`                                                   | `true` quand le profil actif l'active                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `registry.ts` → `isEnabled`                     |
| GC-21 | **Les entités de la carte, sans réseau**       | `provider: "layers"` (seul ou dans une liste)                   | `GeoLeaf.Layers.searchAll` interrogé : les entités des couches `searchable` de tous les thèmes, avec leur thème en seconde ligne ; hors réseau, celles que la carte tient, **sans une requête** ; un core sans ce membre rend une liste vide, sans lever                                                                                                                                                                                                                                                                   | `provider-registry.ts` → fournisseur `layers`   |
| GC-22 | **Liste ordonnée, hors réseau d'abord**        | `provider: ["layers", "nominatim"]`                             | Résultats dans l'ordre de la liste, dans la limite ; **navigateur hors ligne : les services réseau ne sont pas interrogés** ; un fournisseur qui échoue rend vide sans emporter les autres                                                                                                                                                                                                                                                                                                                                 | `provider-registry.ts` → liste                  |
| GC-23 | Registre de fournisseurs                       | `registerProvider(name, factory)`                               | Le nom devient utilisable dans `provider` ; résolu **à chaque recherche**, donc pris en compte après le montage                                                                                                                                                                                                                                                                                                                                                                                                            | `provider-registry.ts`, `registry.ts`           |
| GC-24 | **Aucun résultat, dit**                        | Recherche sans réponse                                          | « Aucun résultat » affiché (`role="status"`), effacé à la frappe suivante — une liste vide se lisait comme une panne                                                                                                                                                                                                                                                                                                                                                                                                       | `control.ts`                                    |
| GC-25 | **La recherche au lecteur d'écran**            | Saisie, flèches, Échap                                          | Combobox ARIA 1.2 : le champ CONTRÔLE la liste (`aria-controls`), id de liste propre à la recherche montée, liste nommée comme le champ (une listbox doit l'être), `aria-activedescendant` sur l'option que les flèches atteignent ; un premier Échap ferme la liste, le suivant efface, et sur un champ vide la touche est laissée à l'interface. Le nombre de résultats est dit et affiché par la ligne d'état du volet (`role="status"`). Un seul repère `search`, nommé ; les icônes sont cachées des aides techniques | `control.ts`                                    |

Les tests qui couvrent ces lignes : `packages/plugins/geocoding/src/__tests__/`, dont un **contrat de
configuration** qui vérifie clé par clé la traduction vers les URL des fournisseurs (PC-09), et le
registre de fournisseurs (`provider-registry.test.ts`). Preuve sur le bundle livré, hors réseau :
`e2e/59-local-search-offline.spec.ts`.

---

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Le détail de chaque comportement est dans la ligne de `## Fonctionnalités` citée.

- **Clavier et lecteur d'écran.** Le champ est une combobox ARIA 1.2 : il contrôle la liste
  (`aria-controls`), l'option atteinte aux flèches est `aria-activedescendant`, un premier Échap
  ferme la liste et le suivant efface (GC-25) ; le focus reste dans le champ. Un résultat se choisit au clavier comme au clic
  (GC-05). Le champ est en `type="text"` : HTML refuse le rôle combobox sur un `type="search"`
  sans `list` (validateur Nu, RGAA 8.2).
- **Ordre de tabulation.** Le champ est là où l'interface le pose, dans le document comme à l'écran :
  après l'en-tête, avant la carte (RGAA 12.8), gardé par
  `e2e/121-tab-order-follows-layout.spec.ts`.
- **Annonces.** Le nombre de résultats, ou « Aucun résultat », est affiché par la ligne d'état du volet
  et dit par l'annonceur partagé : écrite dans un volet encore fermé, la ligne n'était pas lue. Le
  nombre de caractères attendu n'est dit que si des résultats étaient affichés.
- **Noms et rôles.** Un seul repère `search`, le champ, nommé ; les icônes sont cachées des aides
  techniques (GC-25).
- **Option atteinte.** Elle se voit à un trait et à un fond : le survol n'a que le fond.
- **Langue.** Chaque libellé vient du dictionnaire du paquet (`src/lang/`, six langues), dans la
  langue de la carte.
- **Gardes.** `e2e/112-a11y-surfaces.spec.ts` (résultats ouverts, scannés par axe),
  `e2e/119-focus-not-obscured.spec.ts`, `e2e/221-text-size-and-strip.spec.ts` (le champ et l'en-tête,
  texte à 200 %) ; `src/__tests__/control.test.ts`.

---

## Configuration

Bloc `modules.geocoding` d'un profil, lu par `config.ts` → `getPluginConfig()` **via
`coreConfigGet` de `@geoleaf/host-runtime`** — la forme figée du contrat (§5).

| Clé            | Type                                             | Défaut                                   | Rôle                                                                                                                                                                                                         |
| -------------- | ------------------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `enabled`      | `boolean`                                        | `false` — **strictement opt-in**         | Monte la recherche                                                                                                                                                                                           |
| `provider`     | nom connu, URL HTTPS, ou leur **liste ordonnée** | `"addok"` — la base d'adresses française | Service(s) interrogé(s). `layers` = les entités de tous les thèmes ; sans réseau, celles que la carte tient. Liste : interrogée dans l'ordre, les services réseau sautés hors ligne. Valeur inconnue : GC-11 |
| `debounceMs`   | `number`                                         | `300`                                    | Anti-rebond de la frappe                                                                                                                                                                                     |
| `minChars`     | `number`                                         | `3`                                      | Longueur minimale avant requête                                                                                                                                                                              |
| `resultLimit`  | `number`                                         | `5`                                      | Nombre de résultats proposés                                                                                                                                                                                 |
| `placeholder`  | `string`                                         | libellé i18n                             | Texte d'invite du champ                                                                                                                                                                                      |
| `flyToZoom`    | `number`                                         | `15`                                     | Zoom appliqué en volant vers un point                                                                                                                                                                        |
| `bbox`         | `[O, S, E, N]`                                   | —                                        | Restriction géographique — **traduction dépendante du fournisseur**                                                                                                                                          |
| `countrycodes` | codes pays ISO, séparés par des virgules         | —                                        | Restriction par pays — **un seul fournisseur l'applique**                                                                                                                                                    |

Chaque défaut est écrit **une fois**, dans la table `DEFAULTS` de `config.ts`, et cette colonne
est confrontée à elle par `doc-capability-config.guard.test.ts` — comme le README du paquet et
l'inventaire. Cinq de ces défauts étaient des replis `??` au point de lecture, dont deux écrits à
deux sites ; ils sont entrés à la table, et `withDefaults()` est le seul lecteur.

⚠️ **Une clé écrite `null` au profil garde son défaut.** La fusion de ce greffon saute les valeurs
nulles, là où ses voisins étalent le bloc tel quel : c'est le sens qu'avaient ces replis, et
`"minChars": null` doit continuer de dire « le défaut », pas « dès la première frappe ».

⚠️ **`enabled: false` reproduit le comportement historique du core** : le composant ne se monte que
si le profil le demande. 🛑 **Et le champ suit** : la fonction porte `isAvailable()` en
`enabled === true` (opt-in), lu au rendu.

### Ce qui gate cette configuration, et ce qui ne la gate pas

| Dispositif                                       | Ce qu'il couvre                                                                                                                                                                                                              |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/__tests__/config-contract.test.ts`          | La **traduction** de chaque clé vers les URL des fournisseurs, et le refus d'une valeur inconnue                                                                                                                             |
| L'inventaire des paramètres du core (famille B2) | `modules.geocoding` y **figure** — le core en tient la trace documentaire                                                                                                                                                    |
| `profiles/schemas/*.json`                        | ❌ **Ne déclare pas** ces clés, et c'est **conforme** au contrat (§5) : le core ne déclare, ne valide ni ne défaute la configuration d'un plugin                                                                             |
| `PC-14` (`scripts/verify-plugin-contract.cjs`)   | La **branche**, pas les valeurs : tout `profileKey` déclaré par une source du plugin doit vivre sous `modules.geocoding`. `legacyProfileKey` en est exempt — c'est lui qui porte l'ancienne clé pour les profils déjà écrits |

⚠️ **Conséquence à connaître** : une clé mal orthographiée dans `modules.geocoding` n'est **rejetée
par rien** — ni par le validateur de profils, ni par le plugin, qui fusionne simplement sur ses
défauts. Le contrat prévoit d'ailleurs qu'un futur enregistrement de schéma par plugin fermerait ce
trou ; il n'existe pas encore.

---

## Contrat exposé

### API publique — `GeoLeaf.Geocoding`

Montée par `entry.ts`. `public-api.ts` est une façade **mince** : ses méthodes délèguent au registre,
sans logique (INV-FACADE).

| Membre                            | Rend / fait                                                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `isEnabled()`                     | `true` quand le profil actif active la capacité                                                                                |
| `search(query, limit?)`           | Les résultats — **ne demande pas que l'interface soit visible**                                                                |
| `selectResult(result)`            | Vole vers le résultat **et** émet l'événement de sélection                                                                     |
| `open()`                          | Met le focus dans le champ, où que l'interface le montre ; sans effet tant que la recherche n'est pas montée                   |
| `registerProvider(name, factory)` | Rend un fournisseur utilisable sous ce nom dans `provider` (1.1.0) ; lève sur un nom vide ou une fabrique qui n'en est pas une |
| `destroy()`                       | Démonte le contrôle et relâche les écouteurs                                                                                   |

La façade porte des `@example` — une recherche par programme, l'écoute de l'événement de sélection,
et l'enregistrement d'un fournisseur. ⚠️ Ces exemples sont **compilés** depuis le 27/07/2026 : les `@example` du TSDoc de
toutes les sources entrent dans `typecheck-docs-examples`.

Typage publié : `global.d.ts` déclare `Geocoding`, et `src/entry.ts` ajoute `Geocoding: GeocodingApi`
au registre `GeoLeafPluginApis` que cette déclaration lit. Le namespace **existe au niveau des
types** — une faute de frappe sur son nom ne compile pas — et **la forme des appels est vérifiée**
pour qui installe le paquet. Sans le greffon, le membre est `unknown`.

### Événements

| Événement                  | Sens       | Émis où        | Détail                                    |
| -------------------------- | ---------- | -------------- | ----------------------------------------- |
| `geoleaf:geocoding:result` | **émis**   | Sur `document` | Libellé et coordonnées du résultat choisi |
| `geoleaf:map:ready`        | **écouté** | —              | Déclenche le montage de la recherche      |

⚠️ **`geoleaf:geocoding:result` est un événement de plugin non typé, et il EST suivi.** La gate
EVENT-MAP scanne **tous** les paquets de l'espace de travail — pas seulement le core —, donc cet
événement est dans la baseline des non typés, dont la liste **ne peut que rétrécir**. Le typer
consiste à ajouter sa clé dans le contrat d'événements du core puis à retirer sa ligne de la
baseline.

---

## Décisions de conception

| Décision                                                                                    | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Alternative écartée                                                                                                                   |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Base d'adresses française par défaut**                                                    | Aucune clé d'API, 50 requêtes par seconde et par adresse IP, et une qualité supérieure sur le territoire visé par la majorité des déploiements                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Un service mondial par défaut — moins précis là où le produit sert le plus                                                            |
| **Tous les fournisseurs interrogent en `cache: "no-store"`** (1.3.4)                        | L'adresse d'une recherche PORTE ce que l'utilisateur tape, et le service worker du core garde les réponses qu'il laisse passer, rangées par adresse. La base française le faisait depuis 1.3.3 ; Nominatim, Photon et un fournisseur `custom` gardaient leurs requêtes dans le cache d'exécution. Seule une requête `no-store` traverse le worker sans être touchée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **La base française est interrogée en `cache: "no-store"`** (1.3.3)                         | Le service worker du core prend toute réponse de `data.geopf.fr` pour une tuile : il répondrait depuis son cache d'abord et y garderait les saisies, à la place des tuiles. Une requête `no-store` le traverse sans être touchée, que le profil déclare ses origines ou non (core 3.23.0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Retirer le géocodage de la règle du worker : sans effet sur un profil qui déclare l'origine comme tuiles, ni sur un core déjà déployé |
| **Quatre fournisseurs derrière une seule interface**                                        | Les réponses sont normalisées vers une forme unique : l'interface et l'API publique ne savent pas quel service a répondu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Exposer la réponse brute — chaque intégrateur devrait la normaliser                                                                   |
| **Valeur non reconnue : repli NOMMÉ, puis refus**                                           | Le repli appelait un service tiers avec la saisie de l'utilisateur, sans un mot : 1.1.0 le nomme et annonce son retrait à la mineure suivante (`packages/core/docs/VERSIONING_POLICY.md` : un comportement ne se retire qu'après une version publiée qui l'annonce). La 1.2.0 ne l'a pas porté ; la 1.3.0 l'a fait, et `createProvider` (`provider-registry.ts`) refuse. Dans la forme liste, neuve, rien ne s'appuie sur un repli : refus immédiat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Garder le repli muet, ou refuser dès 1.1.0 sans annonce                                                                               |
| **Registre de fournisseurs plutôt que `switch`**                                            | Un fournisseur local ou métier devient une ligne d'enregistrement, pas une modification du plugin ; résolu à chaque recherche, il est vu même enregistré après le montage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Ajouter une branche au `switch` par fournisseur                                                                                       |
| **La recherche d'entités vit dans le core, le plugin l'expose**                             | La donnée (le magasin des couches, relu du stockage de l'appareil) et la sélection vivent dans le core ; une tournée ou un intégrateur l'appellent sans ce plugin ; `no-plugin-in-core` interdit le sens inverse                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Un fournisseur qui relirait les couches lui-même ; une capacité du core avec sa propre barre                                          |
| **L'emprise est traduite par fournisseur**                                                  | Deux d'entre eux ont un filtre strict, la base française n'en a pas : lui passer un centroïde en biais de proximité est le comportement le plus proche possible                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Ignorer l'emprise là où le filtre strict n'existe pas — l'intégrateur ne comprendrait pas pourquoi                                    |
| **Libellés posés en texte, jamais en HTML**                                                 | Les résultats viennent d'un service tiers ; le texte rend l'injection impossible **par construction** plutôt que par assainissement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Assainir du HTML — un chemin de plus à ne jamais oublier                                                                              |
| **Le champ et ses résultats sont deux pièces : l'une dans le ruban, l'autre dans un volet** | L'interface place les deux selon la largeur, et rien du plugin ne se pose sur la carte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Une barre flottante au-dessus de la carte, qui doit s'écarter de tout ce que le noyau y pose                                          |
| **i18n enregistrée en PREMIER**                                                             | Les libellés doivent être résolus avant tout rendu ; sinon le menu s'affiche avec des clés brutes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | L'enregistrer après le montage                                                                                                        |
| **Clés i18n plates et pointées**                                                            | La table du core est indexée **directement** et ne découpe pas sur le point : un dictionnaire imbriqué résoudrait vers rien, en silence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Des dictionnaires imbriqués — l'échec serait invisible                                                                                |
| **Configuration lue paresseusement**                                                        | Permet un rechargement de profil à chaud sans réinitialiser le registre, donc sans perdre l'état du contrôle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Lire une fois à l'initialisation                                                                                                      |
| **Vue structurelle locale de l'adaptateur**                                                 | Le plugin ne pilote que trois méthodes de carte ; dépendre de tout le contrat d'adaptateur le coupleraient au paquet de l'adaptateur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Importer le contrat complet                                                                                                           |
| **Accès au namespace par la fonction d'accès de `host-runtime`**                            | C'est le geste récent : les treize plugins re-déclaraient chacun sa propre paire « interface d'hôte + transtypage de `globalThis` »                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | La forme manuelle — encore celle de `cog`, `flatgeobuf` et `file-import`                                                              |
| **Un résultat porte un complément qui le distingue d'un homonyme** (1.2.0)                  | « Saint-Denis » revenait deux fois (BAN, Photon), « Saint-Denis, Réunion, France » deux fois (Nominatim), sans rien pour les départager. `GeocodingResult.detail` (membre public neuf, mineure) rassemble ce que le fournisseur donne — code postal, type, puis contexte (département, comté, région) —, moins ce que le libellé dit déjà. Le type (`type`, `osm_value`, `addresstype`, mots anglais du fournisseur) passe par les clés `geocoding.kind.<type>` des six dictionnaires — les huit types qu'une recherche d'adresse rend (numéro, voie, lieu-dit, commune, `city`, `town`, village, quartier), le budget de boot du greffon n'en tenant pas davantage —, et un type sans clé est omis, jamais affiché brut. Deux résultats qui se lisent encore pareil (même libellé, même complément) reçoivent leur niveau administratif quand Nominatim le donne (`geocoding.admin`), nommé par les clés `geocoding.detail.adminLevel8`, `…7`, `…6` (commune, arrondissement, département), et numéroté par `geocoding.detail.adminLevel` pour un autre niveau ; il s'affiche sous le libellé, en texte seul, et `routing` le relit dans son champ d'étape. Absent quand le fournisseur ne dit rien de plus. L'icône de barre devient une loupe : elle était le même cercle nu que celle de `routing` | Allonger le libellé : il devient la valeur du champ et le nom de l'étape                                                              |

---

## Dépendances et frontières

### Conformité au contrat gelé

Vérifié par `scripts/verify-plugin-contract.cjs`, bloquant dans `ci:local` et `.husky/pre-commit`.

⚠️ **C'est le seul plugin du lot que PC-13 concerne** : il a une CSS. Le contrôle exige que le style
passe par l'API du modèle de style (INV-CSS) et **interdit** un `<style>` injecté ou une inclusion de
CSS par le greffon de build. La feuille est donc importée par `entry.ts` et traitée par la chaîne de
construction.

PC-07 le concerne aussi — pas d'écriture brute de HTML hors des helpers de sécurité —, et le plugin
y répond par un choix plus fort que la conformité : il n'écrit **jamais** de HTML pour les données
qu'il affiche.

### Dépendances

| Dépendance                       | Nature                                                                                                                                                                                                                                                                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@geoleaf/core`                  | Déclaré en **`peerDependencies`** depuis le 25/08/2026, doublé en `devDependencies` pour que l'espace de travail résolve et teste — jamais en `dependencies` : deux bornes disjointes installeraient deux copies du core derrière un namespace unique. Chargé **après** le core, **avant** `boot()`. Aucun import, pas même de type |
| `@geoleaf/host-runtime`          | Consommé **fonctionnellement** — `getGeoLeaf()`, `coreConfigGet()`, `registerLang()`, `registerPluginModule()`, `registerPane()`, `showPane()`, `hidePane()`, `parkElements()`, `createSVGIcon()` et `tLabel()`, pas seulement des types                                                                                            |
| `GeoLeaf.Layers` (core ≥ 3.10.0) | Lu **au moment de l'appel** par le fournisseur `layers` (`searchAll`, sinon `search`) et par la sélection (`reveal`, sinon `focus`) ; un core plus ancien rend une liste vide et fait voler la carte, sans lever                                                                                                                    |

⚠️ **Deux générations de plugins coexistent dans ce lot.** `geocoding` consomme `host-runtime` par
ses fonctions ; `cog`, `flatgeobuf` et `file-import` n'en prennent qu'un type et refont le
transtypage de `globalThis` à la main. Aucun contrôle du contrat ne l'impose — ce n'est donc pas une
non-conformité —, mais la forme de `geocoding` est celle vers laquelle les autres doivent aller.

**Aucun import de MapLibre dans le code** — le plugin ne pilote la carte que par la vue structurelle d'adaptateur ci-dessus. ⚠️ Le manifeste, lui, **déclare** `maplibre-gl` en `peerDependencies` (borne resserrée lors de la montée du moteur). PC-10 n'a donc rien à exiger ici — il ne réclame la borne que si `rollup.config.mjs` mentionne le moteur, ce que celui-ci ne fait pas — et rien à reprocher : la seule forme qu'il interdit est une `dependencies`.

### Frontières

- **Aucun couplage à un autre plugin** — `requires` et `optional` vides, et vrai au sens fort.
- ⚠️ **Un couplage de fait avec la capacité `filter`** existe côté produit (chercher une adresse puis
  filtrer autour) mais **aucun lien de code** : ni l'un ni l'autre ne se référence.
- **Requêtes réseau vers un tiers** : c'est le seul plugin du lot qui appelle un service externe par
  défaut. La conséquence à énoncer à l'intégrateur est une **politique de sécurité de contenu** qui
  autorise le point d'accès choisi.
- **CSS propre**, sous la chaîne de construction : l'aspect du champ et de la liste. Leur place est
  celle que l'interface leur donne.

---

## Écarts au CDC source

Le CDC `CDC_plugin-geocoding.md` a été **consommé** en écrivant cette fiche, puis retiré du dossier
de tri — trace au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                    | Ce que dit le dépôt                                                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Défauts de configuration recopiés en clair       | Non repris : ils vivent dans le type et le lecteur du plugin. Les recopier ferait une troisième source                   |
| `geocodingConfig` à la racine du profil          | **Migré** vers `modules.geocoding` (contrat v1, INV-CONFIG) ; l'ancienne clé racine a été retirée du core en clôture S14 |
| ✅ Les quatre fournisseurs et leur normalisation | **Exacts**                                                                                                               |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : les cas d'usage, le choix de la base
d'adresses française comme défaut (couverture et absence de clé d'API), et les alternatives écartées
de la table §Décisions.
