---
type: spec-plugin
title: geocoding — la recherche d'adresse sur la carte
plugin_id: geocoding
package: "@geoleaf-plugins/geocoding"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 3637d6bdc
date: 12 décembre 2026
---

# geocoding — la recherche d'adresse sur la carte

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/geocoding` ·
**Code :** `packages/plugins/geocoding/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 12/12/2026 couvre.** `b41ae32e3` et `3637d6bdc` (1.3.2) : dès 1440 px, la pilule déclare jusqu'où elle s'étend dans la rangée de tête, `--gl-map-search-reach` (§Accessibilité, Rangée de tête déclarée). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre** — geocoding 1.3.1. `5354098d3` : l'écoute de l'action de barre d'outils passe par `onToolbarAction` de `@geoleaf/host-runtime` (1.3.0) au lieu d'un `document.addEventListener` écrit dans le greffon ; même filtre, même effet, abonnement au chargement. Le TSDoc de `GeocodingRegistry.open` nomme le helper au lieu de l'évènement ; §Évènements : le seam n'est plus consommé par le type du core. `da1f40405` ne touche qu'une suite de tests, qui lisait le global `GeoLeaf` par cet import. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (A15, contre-recette).** `fba3cbd80` : la pilule déclare la rangée qu'elle tient, `--gl-map-search-band` (§Accessibilité, Rangée de tête déclarée).

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (contre-recette).** `e4d6b1e39` : la barre de proximité du noyau part après la pilule de 769 à 1439 px (§Accessibilité, Barre de proximité dégagée).

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre.** `ed1ea0100` : champ en `type="text"` et montage dans l'hôte de la carte, avant les thèmes (§Accessibilité, Ordre de tabulation).

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **C'est le plugin COMPLET du lot : le seul qui exerce les six étapes d'`entry.ts`.** Il a une
> interface, des dictionnaires i18n, un cycle de vie, un créneau de barre d'outils, un écouteur
> d'action, une configuration de profil et une CSS. Les trois autres fiches du lot
> ([`cog`](CDC_cog.md), [`flatgeobuf`](CDC_flatgeobuf.md), [`file-import`](CDC_file-import.md))
> couvrent des formes plus pauvres — c'est ici que le squelette de fiche est mis à l'épreuve.

---

## Périmètre

### Ce que le plugin fait

Il pose une **barre de recherche** sur la carte, interroge un ou plusieurs fournisseurs, propose les
résultats, et amène la carte sur celui que l'utilisateur choisit. La recherche est aussi disponible
**par programme**, sans interface.

Les fournisseurs se résolvent par un **registre** (1.1.0 — un `switch` fermé jusque-là) : la base
d'adresses nationale française, deux services mondiaux, **n'importe quel point d'accès HTTPS**
rendant une collection d'entités GeoJSON, **`layers` — les entités que la carte tient, sans réseau**,
par `GeoLeaf.Layers.search` —, et ce qu'un intégrateur ajoute par `registerProvider`. Le patron est
celui du plugin [`routing`](CDC_routing.md), qui refusait déjà toute substitution silencieuse.

### Ce qu'il ne fait pas

- **Il ne géocode pas en sens inverse** : d'une adresse vers un point, jamais d'un point vers une
  adresse.
- **Il n'assainit pas les résultats lui-même par du HTML** : les libellés sont posés en texte, ce
  qui rend l'injection impossible par construction.
- **Il ne stocke rien** : ni historique de recherche, ni cache de résultats.
- **Il n'ajoute pas de couche** : il déplace la vue, il ne matérialise pas le résultat en entité. Une
  entité trouvée par `layers` est sélectionnée par le core (`GeoLeaf.Layers.focus`), pas par lui.
- **Il ne cherche pas dans une couche non chargée, ni en tuiles vectorielles** : `layers` lit ce que
  la carte tient — c'est le contrat de `GeoLeaf.Layers.search`.
- **Il n'a pas de bouton sur bureau.** Le créneau de barre d'outils qu'il déclare est **mobile
  seulement** — voir §Manifeste.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.js`.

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

### Les six étapes d'`entry.ts`

| Étape                              | Ce qu'elle fait ici                                                                                                                                                                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 — dictionnaires i18n **d'abord** | Six langues enregistrées **avant** tout rendu, sans quoi les libellés ne résoudraient pas                                                                                                                                               |
| 2 — montage du namespace           | `GeoLeaf.Geocoding = buildPublicApi()`                                                                                                                                                                                                  |
| 3 — cycle de vie                   | `GeocodingRegistry.init()` — s'abonne à la disponibilité de la carte                                                                                                                                                                    |
| 4 — auto-enregistrement            | Le manifeste ci-dessus                                                                                                                                                                                                                  |
| 5 — module au registre du core     | `registerPluginModule({ id, destroy, ui: { mobileIcon: … } })` — le `destroy()` retire le contrôle, sur les **deux** chemins de chargement (1.1.3) ; le créneau, **mobile uniquement**, n'est joint que sous `isInitialized() !== true` |
| 6 — écouteur d'action              | Sur `geoleaf:toolbar:action`, ouvre la pastille quand l'action est la sienne                                                                                                                                                            |

⚠️ **Le module porte le démontage** (1.1.2). `GeoLeaf.mount()` démonte l'application en
détruisant le registre de modules du core : le `destroy()` du module appelle
`GeocodingRegistry.destroy()`, et la barre de recherche quitte la page — elle y restait après
`unmount()`. Elle revient au `geoleaf:map:ready` suivant, que `GeocodingRegistry.init()` écoute pour
de bon ; l'`init()` du module n'a rien à faire. **Depuis 1.1.3, sur les deux chemins de
chargement** : chargé après le premier boot, le plugin n'inscrivait rien, et son contrôle restait
dans la page d'une application démontée — mesuré dans un navigateur, le préchargement vidé et le
bundle évalué une fois l'application montée. Seul le créneau reste propre au chemin eager.

⚠️ **Aucun bouton d'onglet de bureau n'est déclaré, et c'est un choix.** Au-delà d'un seuil de
largeur, la barre de recherche est **toujours visible** ; la pastille de barre d'outils serait un
doublon. Elle est donc masquée par la CSS plutôt que non enregistrée — l'enregistrement reste unique,
l'affichage est conditionnel.

⚠️ **La `profileKey` du créneau est `modules.geocoding.showButton`** depuis le 17/08/2026, et
`ui.showGeocoding` — la clé historique du bouton de recherche du core — n'en est plus que le
`legacyProfileKey`. La canonique **gagne dès qu'elle est présente** ; l'ancienne ne parle que dans
son silence, et **l'absence des deux vaut visible** — voir
`packages/core/src/kernel/ui/ui-slot-builder.ts`, `_configuredVisibility` : la sentinelle
`undefined` est exactement ce qui rend ce repli possible, un `get(clé, défaut)` rendant « absente »
et « déclarée `true` » indiscernables. `PC-14` (`scripts/verify-plugin-contract.cjs`) rend
désormais la branche exécutoire et **exempte explicitement `legacyProfileKey`**, qui n'existe que
pour ne pas casser un profil déjà écrit.

⚠️ **Cette ligne disait « une clé hors de `modules.geocoding` », et en tirait qu'un profil activant
`modules.geocoding.enabled` sans `ui.showGeocoding` obtenait « la barre sans la pastille ».** Les
deux énoncés sont faux : la clé a migré sous `modules.geocoding`, et l'absence de clé n'a jamais
masqué la pastille — seul un `false` explicite la masque.

🛑 **Et le CRÉNEAU de l'étape 5 ne vaut que sur le chemin EAGER** (21/08/2026) : il n'est joint que
tant que `registry.isInitialized() !== true` (`registerPluginModule`, `@geoleaf/host-runtime`). Chargé avant `boot()` — ce que prescrit le
README publié —, cet appel est la **seule** déclaration du créneau et c'est lui qui dessine le
bouton ; chargé après `init()`, la barre d'outils est déjà construite et un créneau inscrit alors
serait stocké, non dessiné avant le montage suivant. `apps/geoleaf-app/init.js` ne déclare **aucun**
créneau paresseux pour ce plugin : il n'aurait été dessiné que sans préchargement, donc quand le
plugin ne pouvait rien ouvrir (voir `enabled` ci-dessous). ⚠️ La condition est
`!== true` et non `=== false` : un hôte qui n'expose pas `isInitialized` garde son créneau — un
avertissement de trop coûte une ligne de console, une déclaration manquante coûte le bouton.
`geocoding` est le **cas eager réel du dépôt** — préchargé par `beforeBoot` —, et c'est ce que
vérifie `scripts/probe-slot-timing.mjs`.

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

| ID    | Fonctionnalité                                          | Entrée                                                                                                        | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Code                                                                                                                    |
| ----- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| GC-01 | Montage de la barre de recherche                        | Carte disponible, capacité activée                                                                            | Le contrôle est posé sur la carte à la position configurée ; en haut de carte, elle descend sous la bande haute (`--gl-map-top-inset`, posé par le bandeau de synchronisation du core) au lieu d'être couverte (1.3.0)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `registry.ts` → `init` ; `control.ts`                                                                                   |
| GC-02 | Recherche à la frappe                                   | Saisie au-delà du minimum de caractères                                                                       | Requête au fournisseur, résultats proposés sous le champ                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `control.ts` ; `registry.ts` → `search`                                                                                 |
| GC-03 | Anti-rebond de la frappe                                | Frappe rapide                                                                                                 | Une seule requête après le délai configuré                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `control.ts`                                                                                                            |
| GC-04 | Seuil de déclenchement                                  | Saisie plus courte que le minimum                                                                             | Aucune requête                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `control.ts`                                                                                                            |
| GC-05 | Choix d'un résultat                                     | Clic ou validation au clavier                                                                                 | Une ENTITÉ trouvée dans la carte est **cadrée et sélectionnée** (`GeoLeaf.Layers.focus`) ; une adresse — ou une entité que le core ne sait pas focaliser — fait **voler** la carte vers un point, ou **cadrer** une emprise ; puis un événement est émis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `registry.ts` → `_onSelect`                                                                                             |
| GC-06 | Recherche par programme                                 | `search(query, limit?)`                                                                                       | Les résultats, **sans que l'interface soit visible**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `public-api.ts` → `search`                                                                                              |
| GC-07 | Sélection par programme                                 | `selectResult(result)`                                                                                        | Même déplacement de carte et même événement qu'un choix utilisateur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `public-api.ts` → `selectResult`                                                                                        |
| GC-08 | Fournisseur français par défaut                         | Aucun `provider` configuré                                                                                    | La base d'adresses nationale — **sans clé d'API**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `provider-registry.ts` → `createProvider`                                                                               |
| GC-09 | Fournisseurs mondiaux                                   | `provider: "nominatim"` ou `"photon"`                                                                         | Le service correspondant, réponses **normalisées** vers la même forme de résultat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `provider.ts`                                                                                                           |
| GC-10 | Point d'accès sur mesure                                | `provider: "https://…"`                                                                                       | Le point d'accès est interrogé, sa collection d'entités normalisée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `provider.ts` → fournisseur sur mesure                                                                                  |
| GC-11 | **Valeur de fournisseur inconnue ou non sûre**          | `provider: "nominatum"`, `"http://…"`, `"javascript:…"`                                                       | **Refusée, seule comme dans une liste** (1.3.0) : rien n'est interrogé pour elle, et un avertissement la nomme avec les noms connus. Jusqu'en 1.2.x, seule, elle se repliait sur le fournisseur par défaut — qui recevait la saisie sans que le profil l'ait nommé ; 1.1.0 annonçait le refus. Jamais d'appel vers la valeur elle-même                                                                                                                                                                                                                                                                                                                                                                                                                  | `provider-registry.ts` → `createProvider`                                                                               |
| GC-12 | Restriction par emprise                                 | `bbox`                                                                                                        | Traduite **différemment selon le fournisseur** : filtre strict pour deux d'entre eux, **biais de proximité** par le centroïde pour la base française, qui n'a pas de filtre strict                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `provider.ts`                                                                                                           |
| GC-13 | Restriction par pays                                    | `countrycodes`                                                                                                | Appliquée par un seul fournisseur, **ignorée** par les autres — et c'est documenté sur le type                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `provider.ts`                                                                                                           |
| GC-14 | Encodage de la saisie                                   | Saisie contenant `&`, `?`, des espaces                                                                        | Encodée avant d'entrer dans l'URL                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `provider.ts`                                                                                                           |
| GC-15 | Libellés posés en texte                                 | Résultat dont le libellé contient du balisage                                                                 | Rendu littéral — jamais interprété                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `control.ts`                                                                                                            |
| GC-16 | Pastille mobile                                         | Action de barre d'outils `geocoding`                                                                          | La pastille de recherche s'ouvre et le champ prend le focus                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `entry.ts` étape 6 → `registry.ts` → `open` ; `control.ts` → `reveal`                                                   |
| GC-17 | Barre toujours visible sur grand écran                  | Largeur au-delà du seuil                                                                                      | La pastille est masquée par la CSS ; la barre est là en permanence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `css/geoleaf-geocoding.css`                                                                                             |
| GC-18 | Lecture de configuration **paresseuse**                 | Configuration de profil rechargée à chaud                                                                     | Le fournisseur et ses réglages sont relus **à chaque recherche**, sans réinitialiser le registre ; ce que le contrôle reçoit au montage (`debounceMs`, `minChars`, `resultLimit`, `position`, `placeholder`, `flyToZoom`) attend son remontage au prochain `geoleaf:map:ready`                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `registry.ts` ; `config.ts`                                                                                             |
| GC-19 | Démontage                                               | `destroy()`                                                                                                   | Contrôle retiré et écouteurs DOM relâchés                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `public-api.ts` → `destroy`                                                                                             |
| GC-20 | Lecture de l'état d'activation                          | `isEnabled()`                                                                                                 | `true` quand le profil actif l'active                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `registry.ts` → `isEnabled`                                                                                             |
| GC-21 | **Les entités de la carte, sans réseau**                | `provider: "layers"` (seul ou dans une liste)                                                                 | `GeoLeaf.Layers.search` interrogé : les entités des couches `searchable`, **sans une requête** ; un core sans ce membre rend une liste vide, sans lever                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `provider-registry.ts` → fournisseur `layers`                                                                           |
| GC-22 | **Liste ordonnée, hors réseau d'abord**                 | `provider: ["layers", "nominatim"]`                                                                           | Résultats dans l'ordre de la liste, dans la limite ; **navigateur hors ligne : les services réseau ne sont pas interrogés** ; un fournisseur qui échoue rend vide sans emporter les autres                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `provider-registry.ts` → liste                                                                                          |
| GC-23 | Registre de fournisseurs                                | `registerProvider(name, factory)`                                                                             | Le nom devient utilisable dans `provider` ; résolu **à chaque recherche**, donc pris en compte après le montage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `provider-registry.ts`, `registry.ts`                                                                                   |
| GC-24 | **Aucun résultat, dit**                                 | Recherche sans réponse                                                                                        | « Aucun résultat » affiché (`role="status"`), effacé à la frappe suivante — une liste vide se lisait comme une panne                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `control.ts`                                                                                                            |
| GC-25 | **La recherche au lecteur d'écran** (1.3.0)             | Saisie, flèches, Échap                                                                                        | Combobox ARIA 1.2 : le champ CONTRÔLE la liste (`aria-controls`, et non plus `aria-owns`, que axe refusait), id de liste propre au contrôle, liste nommée comme le champ (une listbox doit l'être), `aria-activedescendant` sur l'option que les flèches atteignent ; un premier Échap ferme la liste, le suivant efface. Le nombre de résultats est dit par la ligne d'état (`role="status"`), hors de la vue — « Aucun résultat » reste visible. Un seul repère `search` (la pilule, nommée) ; les icônes des boutons sont cachées des aides techniques, dans la copie du core aussi (`pill-search.ts`, couture refigée). Annonceur partagé écarté : 8,6 Ko gz au boot contre 8,17 pour la ligne d'état ; échec relevé de 8 à 8,5 sur décision        |
| GC-26 | **La barre ne couvre pas la liste des entités** (1.3.0) | Liste des entités de la carte ouverte (`.gl-map-access`, core), puis une bulle d'entité ou le panneau latéral | La liste des entités est une fenêtre, au-dessus de la barre de recherche ; quand une bulle (`.gl-poi-popup`) ou le panneau latéral (`body.gl-poi-sidepanel-open`) est ouvert, le core la fait descendre juste sous les bulles de la carte, et la barre couvrait alors son titre et son bouton de fermeture — un contrôle focalisé masqué (critère 2.4.11). Sous ces deux mêmes conditions, la barre descend juste sous la liste (`--gl-z-map-popup` moins 2, la liste étant à moins 1) ; hors de ces conditions, son empilement est inchangé. Règle CSS seule, sans code. Gardé par `e2e/116-map-input-plugins-keyboard.spec.js`, qui ouvre la liste au clavier, ouvre une entité depuis elle et vérifie que le bouton de fermeture est au premier plan | `css/geoleaf-geocoding.css` — l'empilement de la liste : `packages/core/src/capabilities/map-access/css/map-access.css` |

Les tests qui couvrent ces lignes : `packages/plugins/geocoding/src/__tests__/`, dont un **contrat de
configuration** qui vérifie clé par clé la traduction vers les URL des fournisseurs (PC-09), et le
registre de fournisseurs (`provider-registry.test.ts`). Preuve sur le bundle livré, hors réseau :
`e2e/59-local-search-offline.spec.js`.

---

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Le détail de chaque comportement est dans la ligne de `## Fonctionnalités` citée.

- **Clavier et lecteur d'écran.** Le champ est une combobox ARIA 1.2 : il contrôle la liste
  (`aria-controls`), l'option atteinte aux flèches est `aria-activedescendant`, un premier Échap
  ferme la liste et le suivant efface (GC-25). Un résultat se choisit au clavier comme au clic
  (GC-05). Le champ est en `type="text"` : HTML refuse le rôle combobox sur un `type="search"`
  sans `list` (validateur Nu, RGAA 8.2).
- **Ordre de tabulation.** Le contrôle entre dans l'hôte de la carte quand celui-ci est
  positionné, juste après son titre (ou juste avant la carte) : la recherche, dessinée en haut de
  la carte, vient au clavier avant les barres de thèmes et la carte (RGAA 12.8). Montée en dernier
  DANS la carte, elle venait après l'échelle et les crédits du bas. Un hôte non positionné garde
  l'ancien montage, dans la carte (`control.ts` → `_mount`, gardé par
  `e2e/121-tab-order-follows-layout.spec.js`).
- **Rangée de tête déclarée.** De 769 à 1439 px, la pilule en haut à gauche partage la première
  rangée avec ce que le noyau y centre. La barre des thèmes passait dessous jusqu'à 1235 px
  environ, et un thème focalisé y était entièrement masqué à 900 px et moins ; la barre de
  proximité en avait le début de la consigne couvert jusqu'à 1210 px environ. La pilule déclare la
  rangée qu'elle tient (`--gl-map-search-band`, 50 px) : la barre des thèmes, et la consigne
  d'impression rangée sous elle, partent dessous ; la barre de proximité, qui s'ouvre dans cette
  rangée, part après la pilule (`geoleaf-geocoding.css`, gardé par
  `e2e/119-focus-not-obscured.spec.js`). Dès 1440 px, le noyau dispose les deux autour de la pilule, qui déclare
  jusqu'où elle s'étend dans la rangée (`--gl-map-search-reach`, 3rem + 320 px, posé à toutes les largeurs) : la
  barre des thèmes centrée garde cette distance des deux bords et défile au-delà (1.3.2 — une barre
  de cinq thèmes passait de 8 px sous la pilule à 1440 px).
- **Annonces.** Le nombre de résultats est dit par une ligne d'état (`role="status"`) hors de la
  vue ; « Aucun résultat » reste visible (GC-25). Le plugin n'emploie pas l'annonceur partagé, pour
  son poids au boot (motif dans GC-25).
- **Noms et rôles.** Un seul repère `search`, la pilule, nommé ; les icônes des boutons sont cachées
  des aides techniques (GC-25).
- **Focus masqué.** La barre descend sous la liste des entités de la carte quand celle-ci est
  ouverte au-dessus d'une bulle ou du panneau latéral : elle couvrait son titre et son bouton de
  fermeture (GC-26).
- **Langue.** Chaque libellé vient du dictionnaire du paquet (`src/lang/`, six langues), dans la
  langue de la carte.
- **Gardes.** `e2e/116-map-input-plugins-keyboard.spec.js` (GC-26), `e2e/112-a11y-surfaces.spec.js`
  (résultats ouverts, scannés par axe), `e2e/118-reflow-and-spacing.spec.js` ;
  `src/__tests__/control-a11y.test.ts`.

---

## Configuration

Bloc `modules.geocoding` d'un profil, lu par `config.ts` → `getPluginConfig()` **via
`coreConfigGet` de `@geoleaf/host-runtime`** — la forme figée du contrat (§5).

| Clé            | Type                                             | Défaut                                   | Rôle                                                                                                                                                                      |
| -------------- | ------------------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`      | `boolean`                                        | `false` — **strictement opt-in**         | Monte le contrôle de recherche                                                                                                                                            |
| `provider`     | nom connu, URL HTTPS, ou leur **liste ordonnée** | `"addok"` — la base d'adresses française | Service(s) interrogé(s). `layers` = les entités de la carte, sans réseau. Liste : interrogée dans l'ordre, les services réseau sautés hors ligne. Valeur inconnue : GC-11 |
| `debounceMs`   | `number`                                         | `300`                                    | Anti-rebond de la frappe                                                                                                                                                  |
| `minChars`     | `number`                                         | `3`                                      | Longueur minimale avant requête                                                                                                                                           |
| `resultLimit`  | `number`                                         | `5`                                      | Nombre de résultats proposés                                                                                                                                              |
| `position`     | l'un des quatre coins                            | `"top-left"`                             | Position du contrôle                                                                                                                                                      |
| `placeholder`  | `string`                                         | libellé i18n                             | Texte d'invite du champ                                                                                                                                                   |
| `flyToZoom`    | `number`                                         | `15`                                     | Zoom appliqué en volant vers un point                                                                                                                                     |
| `bbox`         | `[O, S, E, N]`                                   | —                                        | Restriction géographique — **traduction dépendante du fournisseur**                                                                                                       |
| `countrycodes` | codes pays ISO, séparés par des virgules         | —                                        | Restriction par pays — **un seul fournisseur l'applique**                                                                                                                 |

Chaque défaut est écrit **une fois**, dans la table `DEFAULTS` de `config.ts`, et cette colonne
est confrontée à elle par `doc-capability-config.guard.test.js` — comme le README du paquet et
l'inventaire. Cinq de ces défauts étaient des replis `??` au point de lecture, dont deux écrits à
deux sites ; ils sont entrés à la table, et `withDefaults()` est le seul lecteur.

⚠️ **Une clé écrite `null` au profil garde son défaut.** La fusion de ce greffon saute les valeurs
nulles, là où ses voisins étalent le bloc tel quel : c'est le sens qu'avaient ces replis, et
`"minChars": null` doit continuer de dire « le défaut », pas « dès la première frappe ».

⚠️ **`enabled: false` reproduit le comportement historique du core** : le composant ne se monte que
si le profil le demande. 🛑 **Et son bouton suit** : l'application ne déclare plus de créneau
paresseux pour `geocoding` — il n'était dessiné que quand le plugin n'avait pas été préchargé,
c'est-à-dire quand il ne pouvait rien ouvrir. Le créneau du plugin porte `isAvailable()` en
`enabled === true` (opt-in), lu au rendu.

### Ce qui gate cette configuration, et ce qui ne la gate pas

| Dispositif                                       | Ce qu'il couvre                                                                                                                                                                                                              |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/__tests__/config-contract.test.ts`          | La **traduction** de chaque clé vers les URL des fournisseurs, et le repli de sécurité                                                                                                                                       |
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
| `open(button?)`                   | Ouvre la pastille mobile et donne le focus au champ                                                                            |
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

| Événement                  | Sens       | Émis où        | Détail                                         |
| -------------------------- | ---------- | -------------- | ---------------------------------------------- |
| `geoleaf:geocoding:result` | **émis**   | Sur `document` | Libellé et coordonnées du résultat choisi      |
| `geoleaf:map:ready`        | **écouté** | —              | Déclenche le montage du contrôle               |
| `geoleaf:toolbar:action`   | **écouté** | —              | Ouvre la pastille quand l'action est la sienne |

⚠️ **`geoleaf:geocoding:result` est un événement de plugin non typé, et il EST suivi.** La gate
EVENT-MAP scanne **tous** les paquets de l'espace de travail — pas seulement le core —, donc cet
événement est dans la baseline des non typés, dont la liste **ne peut que rétrécir**. Le typer
consiste à ajouter sa clé dans le contrat d'événements du core puis à retirer sa ligne de la
baseline.

Le seam de barre d'outils est consommé par `onToolbarAction` de `@geoleaf/host-runtime`, qui tient
la seule déclaration de la forme du détail côté greffons — et non par une re-déclaration locale :
sept plugins en portaient **quatre formes divergentes** avant l'API publique S3, et dix une copie
de l'écouteur jusqu'au 11/12/2026.

---

## Décisions de conception

| Décision                                                                   | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Alternative écartée                                                                                |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| **Base d'adresses française par défaut**                                   | Aucune clé d'API, aucun quota pour un trafic raisonnable, et une qualité supérieure sur le territoire visé par la majorité des déploiements                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Un service mondial par défaut — moins précis là où le produit sert le plus                         |
| **Quatre fournisseurs derrière une seule interface**                       | Les réponses sont normalisées vers une forme unique : l'interface et l'API publique ne savent pas quel service a répondu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Exposer la réponse brute — chaque intégrateur devrait la normaliser                                |
| **Valeur non reconnue : repli NOMMÉ, puis refus**                          | Le repli appelait un service tiers avec la saisie de l'utilisateur, sans un mot : 1.1.0 le nomme et annonce son retrait à la mineure suivante (`packages/core/docs/VERSIONING_POLICY.md` : un comportement ne se retire qu'après une version publiée qui l'annonce). ⚠️ Le retrait reste à faire : la 1.2.0 ne l'a pas porté, et `createProvider` (`provider-registry.ts`) replie toujours, avertissement compris. Dans la forme liste, neuve, rien ne s'appuie sur un repli : refus immédiat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Garder le repli muet, ou refuser dès 1.1.0 sans annonce                                            |
| **Registre de fournisseurs plutôt que `switch`**                           | Un fournisseur local ou métier devient une ligne d'enregistrement, pas une modification du plugin ; résolu à chaque recherche, il est vu même enregistré après le montage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Ajouter une branche au `switch` par fournisseur                                                    |
| **La recherche d'entités vit dans le core, le plugin l'expose**            | La donnée (le magasin des couches, relu du stockage de l'appareil) et la sélection vivent dans le core ; une tournée ou un intégrateur l'appellent sans ce plugin ; `no-plugin-in-core` interdit le sens inverse                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Un fournisseur qui relirait les couches lui-même ; une capacité du core avec sa propre barre       |
| **L'emprise est traduite par fournisseur**                                 | Deux d'entre eux ont un filtre strict, la base française n'en a pas : lui passer un centroïde en biais de proximité est le comportement le plus proche possible                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Ignorer l'emprise là où le filtre strict n'existe pas — l'intégrateur ne comprendrait pas pourquoi |
| **Libellés posés en texte, jamais en HTML**                                | Les résultats viennent d'un service tiers ; le texte rend l'injection impossible **par construction** plutôt que par assainissement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Assainir du HTML — un chemin de plus à ne jamais oublier                                           |
| **Interface mobile seulement dans la barre d'outils**                      | Sur grand écran la barre est visible en permanence : une pastille serait un doublon                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Enregistrer aussi un bouton d'onglet de bureau                                                     |
| **Masquage par CSS plutôt qu'enregistrement conditionnel**                 | Un seul enregistrement, une seule source de vérité sur l'existence du créneau ; c'est l'affichage qui dépend de la largeur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Enregistrer selon la largeur — l'état dépendrait du moment du chargement                           |
| **i18n enregistrée en PREMIER**                                            | Les libellés doivent être résolus avant tout rendu ; sinon la barre d'outils s'affiche avec des clés brutes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | L'enregistrer après le montage                                                                     |
| **Clés i18n plates et pointées**                                           | La table du core est indexée **directement** et ne découpe pas sur le point : un dictionnaire imbriqué résoudrait vers rien, en silence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Des dictionnaires imbriqués — l'échec serait invisible                                             |
| **Configuration lue paresseusement**                                       | Permet un rechargement de profil à chaud sans réinitialiser le registre, donc sans perdre l'état du contrôle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Lire une fois à l'initialisation                                                                   |
| **Vue structurelle locale de l'adaptateur**                                | Le plugin ne pilote que trois méthodes de carte ; dépendre de tout le contrat d'adaptateur le coupleraient au paquet de l'adaptateur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Importer le contrat complet                                                                        |
| **Accès au namespace par la fonction d'accès de `host-runtime`**           | C'est le geste récent : les treize plugins re-déclaraient chacun sa propre paire « interface d'hôte + transtypage de `globalThis` »                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | La forme manuelle — encore celle de `cog`, `flatgeobuf` et `file-import`                           |
| **Un résultat porte un complément qui le distingue d'un homonyme** (1.2.0) | « Saint-Denis » revenait deux fois (BAN, Photon), « Saint-Denis, Réunion, France » deux fois (Nominatim), sans rien pour les départager. `GeocodingResult.detail` (membre public neuf, mineure) rassemble ce que le fournisseur donne — code postal, type, puis contexte (département, comté, région) —, moins ce que le libellé dit déjà. Le type (`type`, `osm_value`, `addresstype`, mots anglais du fournisseur) passe par les clés `geocoding.kind.<type>` des six dictionnaires — les huit types qu'une recherche d'adresse rend (numéro, voie, lieu-dit, commune, `city`, `town`, village, quartier), le budget de boot du greffon n'en tenant pas davantage —, et un type sans clé est omis, jamais affiché brut. Deux résultats qui se lisent encore pareil (même libellé, même complément) reçoivent leur niveau administratif quand Nominatim le donne (`geocoding.admin`), nommé par les clés `geocoding.detail.adminLevel8`, `…7`, `…6` (commune, arrondissement, département), et numéroté par `geocoding.detail.adminLevel` pour un autre niveau ; il s'affiche sous le libellé, en texte seul, et `routing` le relit dans son champ d'étape. Absent quand le fournisseur ne dit rien de plus. L'icône de barre devient une loupe : elle était le même cercle nu que celle de `routing` | Allonger le libellé : il devient la valeur du champ et le nom de l'étape                           |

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

| Dépendance                       | Nature                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@geoleaf/core`                  | Déclaré en **`peerDependencies`** depuis le 25/08/2026, doublé en `devDependencies` pour que l'espace de travail résolve et teste — jamais en `dependencies` : deux bornes disjointes installeraient deux copies du core derrière un namespace unique. Chargé **après** le core, **avant** `boot()`. Consommé **en type** pour le seam de barre d'outils |
| `@geoleaf/host-runtime`          | Consommé **fonctionnellement** — `getGeoLeaf()`, `coreConfigGet()` et `tLabel()` (`control.ts`), pas seulement des types                                                                                                                                                                                                                                 |
| `GeoLeaf.Layers` (core ≥ 3.10.0) | Lu **au moment de l'appel** par le fournisseur `layers` (`search`) et par la sélection (`focus`) ; un core plus ancien rend une liste vide et fait voler la carte, sans lever                                                                                                                                                                            |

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
- **CSS propre**, sous la chaîne de construction, avec un seuil de largeur qui décide de la forme
  affichée.
- 🛑 **`src/ui/pill-search.ts` est une COPIE DÉLIBÉRÉE du core, épinglée par empreinte.** INV-NS
  interdit au plugin d'importer les sources du core : la pastille est donc recopiée, et son
  `_createIcon` réimplémente localement l'équivalent de `DOMSecurity.createSVGIcon` — cette
  divergence-là est attendue. La paire (`packages/core/src/kernel/ui/pill-search.ts` ↔ ce fichier)
  est enregistrée dans `scripts/verify-seam-drift.cjs`, câblé dans `ci:local` et dans la CI :
  **éditer ce fichier fait rougir la gate** tant que la copie du core n'a pas été RELUE et les deux
  empreintes ré-épinglées. Le ré-épinglage se fait ciblé, jamais en global — un global absorberait
  aussi une dérive réelle ailleurs sans la montrer.

---

## Écarts au CDC source

Le CDC `CDC_plugin-geocoding.md` a été **consommé** en écrivant cette fiche, puis retiré du dossier
de tri — trace au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                    | Ce que dit le dépôt                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Défauts de configuration recopiés en clair       | Non repris : ils vivent dans le type et le lecteur du plugin. Les recopier ferait une troisième source                         |
| `geocodingConfig` à la racine du profil          | **Migré** vers `modules.geocoding` (contrat v1, INV-CONFIG) ; l'ancienne clé racine a été retirée du core en clôture S14       |
| Le bouton décrit comme présent sur bureau        | **Mobile seulement** : aucun bouton d'onglet de bureau n'est enregistré, la barre étant visible en permanence au-delà du seuil |
| ✅ Les quatre fournisseurs et leur normalisation | **Exacts**                                                                                                                     |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : les cas d'usage, le choix de la base
d'adresses française comme défaut (couverture et absence de clé d'API), et les alternatives écartées
de la table §Décisions.
