---
type: spec-plugin
title: studio — l'éditeur de profil dans l'application
plugin_id: studio
package: "@geoleaf-plugins/studio"
statut: en construction — se met à jour en même temps que le code qu'il décrit
verifie_contre: cf85b2bba
date: 09 décembre 2026
---

# studio — l'éditeur de profil dans l'application

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/studio` ·
**Code :** `packages/plugins/studio/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici dans d'autres fiches, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille sur `3766ba603` couvre (09/12/2026).** Le seul fichier du studio touché est `src/generated/descriptor.json`, régénéré : les cinq clés de position-share 1.2.0 y entrent sans une ligne du studio, comme §Les formulaires de paramètres le dit. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 09/12/2026 couvre.** `9ec10d1d7` ouvre un profil, archive zip ou profil servi ; `b48c23562` le valide et l'exporte en zip compilé ; `26f560bdd` éprouve l'aller-retour ; `e6bd83b26` le publie sur le serveur de l'application (§Ouvrir, valider, sortir le profil). L'estampille précédente couvrait la création d'une couche, son style, ses assistants et ses styles multiples (§Les couches).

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

> **Fiche en construction.** Elle décrit le socle du plugin — fenêtre, onglets, ajout et retrait
> d'une couche ou d'un plugin, annuler et rétablir, brouillon gardé dans le navigateur —, les
> formulaires de paramètres du profil, des fichiers du cœur et des modules, les couches, leurs
> styles et leur aperçu, leurs données, et le cycle complet d'un profil : l'ouvrir, le valider,
> le sortir en zip ou le publier. Ce qui viendra ensuite s'y ajoutera avec le code qui le porte.

## Périmètre

### Ce que le plugin fait

- Ouvre une fenêtre accolée au bord de la carte, qui montre le profil en cours d'écriture sous
  forme d'onglets calqués sur ses fichiers : `profile.json`, les fichiers du cœur, un onglet par
  plugin, un par couche.
- Ajoute et retire une couche ou un plugin ; un identifiant refusé ou déjà pris est dit à côté du
  champ, et rien n'est ajouté. Une couche s'ajoute avec son nom, son style par défaut, son entrée
  au registre des couches et sa place dans les thèmes choisis ; sa configuration et son style
  s'éditent par le formulaire du descripteur (§Les couches).
- Rend chaque paramètre de `profile.json`, des fichiers du cœur et des fichiers de module éditable,
  par des formulaires générés (§Les formulaires de paramètres).
- Annule et rétablit chaque changement (boutons, `Ctrl+Z`, `Ctrl+Y` hors d'un champ de saisie).
- Garde le brouillon dans le navigateur et le repropose à l'ouverture suivante.
- Montre un style sur la carte de l'application, par le moteur qui la dessine (§L'aperçu sur la
  carte).
- Donne ses données à une couche — un fichier importé ou une source distante — et ajoute des fonds
  de carte (§Les données d'une couche).
- Ouvre un profil existant — une archive zip ou un profil que sert l'application —, le valide, le
  sort en zip compilé ou le publie sur le serveur de l'application (§Ouvrir, valider, sortir le
  profil).

### Ce qu'il ne fait pas, à ce stade

Il n'importe ni Shapefile, ni GeoPackage, ni raster en couche : il dit pourquoi. Il ne publie pas
sur un serveur d'une autre origine que la page : le zip y pourvoit.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.js`.

| Champ        | Valeur                    |
| ------------ | ------------------------- |
| `name`       | `studio`                  |
| `label`      | `GeoLeaf Studio`          |
| `requires`   | `[]`                      |
| `optional`   | `["file-import"]`         |
| `namespace`  | `GeoLeaf.Studio`          |
| `paquet npm` | `@geoleaf-plugins/studio` |

Le plugin exige `@geoleaf/core` à partir de la version dont le schéma de profil nomme
`modules.studio`. La plage se lit dans `package.json`, champ `peerDependencies`.

---

## Chargement — une entrée légère, l'application au premier clic

L'entrée que charge une page ne porte que le bouton de barre d'outils et l'espace
`GeoLeaf.Studio`. Le studio lui-même — fenêtre, modèle d'édition, stockage, feuille de style,
dictionnaires complets — est un morceau séparé, que `studio-api.ts` va chercher par `import()` à la
première ouverture ; un échec de chargement est oublié, et le clic suivant réessaie. Le poids de
l'entrée seule est gaté (`npm run size -- --plugins`, budget `boot` du studio dans
`scripts/check-bundle-size.cjs`).

- **Une seule entrée par page.** Le fichier d'entrée est une façade sur un morceau haché, que la
  page et le morceau du studio importent par la même adresse (`preserveEntrySignatures: "strict"`
  dans `rollup.config.mjs`). L'hôte charge l'entrée avec un `?v=` : si le morceau importait le
  fichier d'entrée lui-même, le navigateur l'exécuterait deux fois, et `GeoLeaf.Studio.close()`
  ne fermerait plus la fenêtre ouverte. `checkEntryReimported` de `scripts/check-bundle-size.cjs`
  le refuse pour tout greffon.

- **Le descripteur de paramètres est un second morceau**, chargé à l'ouverture du premier
  formulaire : un studio ouvert pour gérer les couches ne le paie pas. Le poids total du plugin
  est gaté par le budget `total` du studio, au même endroit que `boot`.

- **Le domaine n'importe rien.** `src/domain/` — le brouillon, ses commandes, l'historique, les
  onglets qu'il dérive — ne lit ni la fenêtre, ni la page, ni le stockage, ni le cœur : un bloc
  ESLint de `eslint.config.mjs` le refuse, et ses tests tournent sous Node.
- **Dans l'application livrée, la seule variante de poste l'embarque.** `apps/geoleaf-app/init.js`
  l'enregistre par `registerLazy` dans un bloc `GEOLEAF-DEPLOY:GATED-BLOCK studio`, que
  `scripts/build-deploy.cjs` retire de toute variante qui ne porte pas le drapeau `includeStudio`
  — vrai pour `deploy-local` seul. Les livrables n'ont ni le bundle, ni la référence.
- **Dans la barre de gauche, à toutes les largeurs.** Le créneau ne déclare que `mobileIcon`,
  jamais de `desktopTabButton`.

Chargé **avant** `GeoLeaf.boot()`, le plugin déclare lui-même son bouton par
`registerPluginModule`, qui enregistre aussi le démontage sur les deux chemins : `GeoLeaf.mount()`
ferme la fenêtre, et le brouillon est sauvé au passage.

---

## Les formulaires de paramètres

Les clés ne sont écrites nulle part dans le plugin : elles viennent de
`src/generated/descriptor.json`, que `npm run gen:studio-descriptor` produit à partir des sources
qui les déclarent déjà — l'inventaire de configuration
([`inventaire_config_parametres.md`](../../reference/inventaire_config_parametres.md)) pour le
défaut, l'aide et le statut, les schémas de `profiles/schemas/` pour le type, les valeurs permises
et les bornes, le `configSchema` de chaque capacité et la table de défauts de chaque plugin pour les
modules. Deux sources qui se contredisent font échouer la génération au lieu d'être départagées.
La seule saisie à la main est `src/editorial.json` : les clés qui s'appliquent **en direct** et
celles dites **avancées** ; une ligne qui ne désigne plus aucune clé est refusée. Une clé que le
schéma de son fichier refuse — retirée du schéma, ou que seul le code lit — n'a pas de champ : la
génération l'écarte et imprime leur compte, car l'écrire rendrait le profil invalide.
`npm run verify:config-coverage` tient le descripteur égal à ses sources, dans `ci:local` comme
dans la CI.

Une clé neuve d'un schéma entre ainsi dans le studio sans une ligne de son code : le bloc `join`
d'une couche (core 3.25.0) y est entré à la régénération du descripteur — `join.fields` en
collection rangée par nom, `join.where` par le repli JSON, le reste en champs simples. Le bloc `classes` d'un style (style par classes, même version) y est entré de même.

- **Un interrupteur par clé.** Allumée, la clé est écrite dans le fichier ; éteinte, elle n'y est
  pas, et le champ montre en lecture seule le défaut que le code applique.
- **Le profil reste minimal.** Une clé allumée dont la valeur égale son défaut n'est pas écrite ;
  une clé éteinte est retirée avec les objets qu'elle laisse vides ; une clé que le studio ne
  connaît pas est gardée telle quelle. Un fichier ouvert puis réécrit sans geste est le fichier
  ouvert (`src/domain/materialize.ts`).
- **Une valeur est engagée quand on quitte le champ**, pas à chaque frappe : une modification est
  un pas de l'historique. Une valeur que son composant refuse est dite sous le champ et n'est pas
  engagée.
- **Les collections** — une liste d'objets (thèmes, sections, colonnes), ou des objets rangés par
  identifiant (fonds de carte) — sont des groupes répétables : ajouter, retirer, monter, descendre.
  La collection est écrite entière à chaque geste, ce qui emporte les clés inconnues de ses
  éléments. Quand l'inventaire nomme une collection sans les clés de ses éléments
  (`attributes.fields`, `table.columns`, `join.fields`, les sections du gestionnaire de couches,
  les conditions `all` d'une règle, les champs du filtre), la génération les tire du schéma de
  l'élément, avec la description du schéma pour aide : sans elles, chaque élément serait vide. Une
  définition récursive n'est suivie qu'une fois. Les options propres à un widget d'attribut
  (`attributes.fields[].options`, `edit.options`) sont avancées.
- **Le repli JSON** sert ce qu'aucun formulaire ne décrit (une clé polymorphe, un objet ouvert) ;
  le texte est assaini à la lecture, comme un brouillon relu.
- **Ce que le studio tient lui-même** — la liste `Files.*` et `bundleFile` de `profile.json` — est
  montré en lecture seule.
- **Trouver une clé** : une recherche sur la clé et l'aide, « modifiés seulement », et deux
  familles masquées tant qu'on ne les demande pas, les clés avancées et les clés déconseillées —
  à la racine du fichier comme dans chaque élément d'une collection.
  Chaque clé porte « en direct » ou « au rechargement » ; une modification qui n'agira qu'au
  rechargement fait paraître un avis en tête du fichier.
- **L'aide est la phrase de tête** de la colonne « Effet observable » de l'inventaire, sans ses
  marques de mainteneur (compteurs, renvois d'audit, citations de fichier) ; la cellule entière
  reste dans la référence de configuration.
- **Les champs viennent de `@geoleaf/field-renderer`**, regroupée depuis ses sources : six
  composants seulement, enregistrés par leur nom (`FORM_COMPONENT_IDS` de `src/ui/param-field.ts`),
  ceux que le descripteur peut demander — un test refuse un widget sans composant.
- **Après chaque geste, le focus revient au contrôle qui le portait**, retrouvé par son
  identifiant : la fenêtre est redessinée entière, et un utilisateur du clavier ne doit pas être
  renvoyé en haut.
- **L'onglet d'ajout d'un module** propose les modules que le descripteur connaît, capacités et
  plugins ; un module lu par un plugin dit lequel installer.

---

## Les couches

L'onglet « + » de `layers` demande un identifiant, un nom affiché et les thèmes qui montreront la
couche. L'ajout écrit, en une seule étape de l'historique :

| Fichier                           | Ce qui y est écrit                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| `layers/<id>/<id>_config.json`    | `id`, `label`, et `styles` : dossier `styles`, défaut `default.json`, sa déclaration |
| `layers/<id>/styles/default.json` | `id` et un `style` vide : la couche se dessine sur les défauts de la carte           |
| `layers.json` du cœur             | une entrée `{ id, configFile }`                                                      |
| `themes.json` du cœur             | dans chaque thème coché, `{ id, visible: true, style: "default" }`                   |

L'entrée du registre ne porte pas de `label` : le schéma en fait une surcharge facultative du nom
que porte la configuration, et l'écrire aux deux endroits laisserait deux noms à tenir égaux. Le
retrait d'une couche efface son dossier et toute entrée qui la nomme, au registre et dans les
thèmes.

L'onglet **Config** montre le formulaire de la configuration, tiré du descripteur comme les autres
(§Les formulaires de paramètres), à deux exceptions près : les clés de source (`data.*`,
`inlineData.*`, `plugin`) restent à l'onglet Données, qui n'écrit qu'une famille de source par
couche ; `id` et `styles.*` sont en lecture seule, le studio les tenant égaux aux fichiers qu'il
écrit.

Les clés qui nomment un attribut proposent, à la frappe, les attributs que l'inspecteur a gardés
des données importées de la couche — une suggestion, jamais une contrainte : une couche à source
distante n'en a pas, et toute saisie reste acceptée. Chaque clé reçoit la forme que la carte lit
pour elle (`src/domain/field-hints.ts`) :

| Forme                | Clés                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `properties.<champ>` | `attributes.titleField`, `attributes.fields[].field`, `table.columns[].field`, `table.searchFields`, `table.defaultSort.field` |
| `<champ>`            | `searchable.fields` ; dans un style, `label.field`, `classes.field`, `styleRules[].when.field`                                 |

Un nom d'attribut vient d'un fichier tiers : il n'est jamais qu'une valeur d'option. Ces clés
s'appliquent au rechargement du profil, comme toute la configuration d'une couche, et l'avis en
tête du fichier le dit.

Le nom du style par défaut vit dans `styles.available` de la configuration, pas dans le fichier du
style : là, `label` est soit une chaîne, soit le bloc des étiquettes, et le schéma refuse d'avoir
les deux.

L'onglet d'un **style** montre le formulaire de `styles/<id>.json` : remplissage, contour, hachure,
liseré, extrusion, étiquettes (`label.*`), échelles et légende. Les échelles sont des
dénominateurs (`scaleConfig`, `labelScale`), comme dans le fichier. `id` y est en lecture seule.
Deux exclusions du schéma sont tenues à l'écran — la clé barrée passe en lecture seule et un
message dit pourquoi :

- un `label` écrit comme une chaîne bloque le bloc `label.*` ;
- `classes` et `styleRules` s'excluent : celui qui est allumé bloque l'autre.

Les règles s'éditent par le formulaire du descripteur : seize opérateurs, conditions `all`, ordre,
légende par règle. Au-dessus, deux **assistants**, chacun en une étape que l'annulation défait :

| Assistant           | Ce qu'il écrit                                                                                                                         | Ce qu'il lit                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Catégorisé          | `styleRules` : une règle `==` par valeur, 50 au plus (au-delà, il le dit), couleur tirée d'une palette, libellé et légende = la valeur | les valeurs que l'inspecteur a gardées du fichier importé          |
| Gradué              | `classes` : champ, méthode (`quantile`, `jenks`, `equal`), 2 à 9 classes, deux couleurs ; `styleRules` retiré                          | les champs numériques de l'inspecteur, ou un nom saisi sans import |
| « Figer en règles » | `styleRules` : « sans valeur » d'abord, puis une règle `between` par classe ; `classes` retiré                                         | les octets importés, classés par `GeoLeaf.Join.classify`           |

Une couche a **plusieurs styles**. L'onglet « + » des styles demande un identifiant et un nom, et
écrit le fichier vide et sa déclaration dans `styles.available`. L'onglet « Tous les styles » les
liste avec leur fichier : le style par défaut y est marqué et ne se retire pas ; un autre se fait
style par défaut ou se retire — son fichier, sa déclaration, et les thèmes qui le nommaient
dessinent alors la couche avec le style par défaut. Le même onglet choisit, dans chaque thème qui
montre la couche, le style qu'il emploie (`themes[].layers[].style`), dans une liste fermée aux
styles déclarés. Un fichier de style qu'aucune déclaration ne nomme, dans un profil ouvert, est
montré comme tel, sans action : la carte ne le charge pas.

Un bloc `classes` n'est dessiné que là où la capacité de jointure est chargée : l'assistant dit si
elle l'est ici. Sans elle, ou sans données importées, « Figer en règles » est désactivé et dit
pourquoi. Noms et valeurs d'attributs viennent d'un fichier tiers : ils ne sont jamais rendus
comme du balisage.

### L'aperçu sur la carte

L'onglet d'un style porte « Voir sur la carte ». Le studio ajoute alors à la carte de l'application
une couche temporaire, `studio-preview-<couche>`, qui dessine les données importées de la couche
dans ce style, et cadre leur emprise. Un seul style est montré à la fois. Chaque changement du
brouillon, annulation comprise, le redessine ; un style ou des données retirés retirent l'aperçu.

- Le moteur reçoit ce que `GeoLeaf.GeoJSON.setLayerStyle` prend : le remplissage, le contour et
  les règles. Un bloc `classes` est résolu par le studio, par `GeoLeaf.Join.classify` sur les
  octets importés, comme la carte le résout au chargement ; sans la capacité de jointure, aucune
  règle de classe n'est dessinée. Les étiquettes, les échelles et la légende s'appliquent au
  rechargement du profil : l'onglet le dit tant que l'aperçu est montré.
- Sans données importées (une source distante), l'aperçu n'est pas créé, et l'onglet dit pourquoi.
- Un identifiant d'aperçu déjà porté par une couche de l'application est refusé, jamais remplacé.
- Fermer le studio, ou quitter la page, retire toutes les couches temporaires.

Les appels à la carte passent par `adapters/preview.ts`. `GeoJSON.setLayerStyle` et
`GeoJSON.removeLayer` viennent du type de l'hôte (`GeoLeafHost`, core ≥ 3.26.0) ; l'adaptateur
ne type pour lui seul que ce que ce type laisse à sa traîne (`Layers.create`, `fitBounds`). Le
rendu de l'aperçu est celui du profil rechargé : `e2e/126-studio-preview-matches-reload.spec.js`
le compare, couche moteur par couche moteur, sur la variante `deploy-local`, seule à embarquer le
studio.

## Les données d'une couche

L'onglet **Données** d'une couche montre la source qu'elle déclare, le plugin que cette source
demande, et offre deux façons d'en déclarer une. La carte choisit la source d'une couche selon les
clés présentes, dans un ordre fixe, et la première trouvée l'emporte sans un mot : déclarer une
source écrit **une** famille et retire toutes les autres, en un seul pas de l'historique
(`domain/source.ts`, `domain/commands/source.ts`).

### Un fichier importé

Choisi ou déposé, le fichier est routé par ce que la carte lit (`services/import.ts`) :

| Fichier                                         | Ce que le studio en fait                                                                                        |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| GeoJSON (`.geojson`, `.json`)                   | Structure vérifiée ; clés `__proto__`, `constructor`, `prototype` retirées à toute profondeur, et comptées      |
| JSON qui n'est pas du GeoJSON                   | Gardé tel quel ; il demande un bloc de `mapping` pour que la carte le lise                                      |
| FlatGeobuf (`.fgb`)                             | En-tête vérifié, gardé octet pour octet ; la couche demande le plugin `flatgeobuf`                              |
| GPX, KML, KMZ, CSV, TSV, TopoJSON               | Converti en GeoJSON par `file-import`, chargé à la demande ; sans lui chez l'hôte, le studio dit de l'installer |
| Shapefile, archive, GeoPackage, raster, PMTiles | Refusé, avec la raison                                                                                          |

- **Les plafonds se décident avant toute lecture**, sur la taille déclarée par le navigateur :
  `MAX_FILE_BYTES` par fichier et `MAX_PROFILE_BYTES` pour les données du profil
  (`domain/assets.ts`). Un fichier converti est mesuré de nouveau : le GeoJSON peut peser plus
  que le fichier déposé.
- Le fichier est écrit sous `layers/<id>/data/`, sous un nom sans accent ni espace, et la couche
  le nomme par `data.directory` et `data.file`. Un FlatGeobuf est nommé depuis la racine du profil,
  comme le plugin le résout.
- **Le sprite d'icônes** s'importe depuis l'onglet `icons`, en SVG seulement, assaini par
  `GeoLeaf.Security.sanitizeSvgContent` — jamais par un second sanitiseur. Sans lui chez l'hôte,
  rien n'est écrit.

### L'inspecteur

À l'import d'un GeoJSON, le studio en lit une fois le contenu (`domain/inspect.ts`) : nombre
d'entités, emprise, types de géométrie, et pour chaque attribut son type, le nombre d'entités qui
le portent et ses premières valeurs distinctes. Chaque compte est borné — attributs décrits,
valeurs gardées, valeurs comptées — et le résumé dit ce qu'il a laissé de côté. Le résumé est gardé
avec le fichier ; un nom d'attribut ou une valeur s'affiche comme texte.

### Une source distante

Le formulaire de source déclare un fichier GeoJSON en ligne, un service GeoJSON (WFS en JSON, API
ouverte), une collection OGC API Features, des tuiles vectorielles, un FlatGeobuf en ligne, ou une
couche vide que l'application remplit. Une source GeoJSON prend deux compléments : un bloc de
`mapping` pour un JSON tiers — le fichier `mapping.json` du dossier `config/core` du profil et le
bloc sont créés dans le même pas —, et un flux temps réel (interrogation, SSE ou WebSocket), qui
demande le plugin `realtime-layer`.

- **Une adresse se juge à la saisie** (`domain/url-policy.ts`) : absolue et en `https:`, ou `wss:`
  pour le seul flux WebSocket. Tout autre schéma, un identifiant ou un mot de passe dans l'adresse,
  un espace ou un caractère de contrôle la font refuser, à côté du champ.
- **Une clé dans l'adresse** (`apikey`, `token`…) est acceptée avec un avertissement — elle sera
  publiée avec la carte — et masquée partout où le studio affiche l'adresse.
- **Tester la connexion** interroge le service depuis la page hôte (`adapters/http-probe.ts`), sans
  identifiant, sans lire le corps de la réponse, et nomme la cause d'un échec : politique de
  sécurité de la page (CSP), refus du service ou service injoignable (CORS — le navigateur ne les
  distingue pas), statut HTTP, délai. Un échec n'interdit pas la déclaration.

### Les fonds de carte

Au-dessus du formulaire `basemaps`, un assistant ajoute une entrée (`ui/basemap-wizard.ts`) :

- **un préréglage** de `providers/providers.json`, montré avec son attribution et ses conditions
  d'usage avant l'ajout ; aucun fournisseur n'est nommé dans la logique ;
- **ce que l'utilisateur a en main** : un modèle de tuiles devient un fond `tile`, un style un fond
  `maplibre`, une archive PMTiles un fond `tile` préfixé `pmtiles://`, et un service WMS ou WMTS
  est d'abord lu, pour en choisir la couche, le format et la grille.

Le lecteur de GetCapabilities (`services/capabilities.ts`) lit un document non fiable : taille
plafonnée — en octets dès la lecture réseau, même sans longueur annoncée —, type de document et
entités refusés avant l'analyse, seuls les nœuds attendus lus, liste des couches bornée. Des
couches lues à une adresse ne s'écrivent jamais sous une autre. L'entrée ajoutée se règle ensuite
dans le formulaire, comme toute autre.

---

## Ouvrir, valider, sortir le profil

### Ouvrir

« Ouvrir… » propose une archive zip ou un profil que sert l'application (l'actif, et ceux de
`data.availableProfiles`) ; il remplace le brouillon après confirmation s'il a un historique.

- **Une archive est une entrée hostile** (`services/open.ts`, `adapters/zip.ts`) : nombre
  d'entrées, taille déclarée **et** réelle de chaque fichier, taux de compression et total
  décompressé sont plafonnés avant d'en lire un octet de plus ; une taille déclarée fausse fait
  refuser l'archive entière. Un profil rangé sous un dossier racine (`<id>/profile.json`) est
  accepté.
- **Seule la structure d'un profil entre** (`domain/profile-tree.ts`) : `profile.json`,
  `config/core/`, `config/plugins/`, `layers/<id>/` (configuration, `data/`, `styles/`), `icons/`.
  Les fichiers d'accompagnement `.md`, `.txt` et `.qml` sont gardés à l'octet, jamais lus ni
  rendus, comptés dans les plafonds et ressortis tels quels. Tout autre fichier — `.htaccess`,
  `.html`, `.js`, un chemin hors du profil, un JSON illisible, un doublon — est écarté, et la liste
  des fichiers écartés est montrée avec leur motif. Le bundle compilé n'est jamais lu comme
  source : il se recalcule à l'écriture. Une icône SVG est nettoyée par le cœur ; non nettoyable,
  elle est écartée. Un JSON est relu comme le brouillon (`__proto__` et ses pareils retirés).
- **Un profil servi se lit par ses références** (`adapters/served-profile.ts`) : `profile.json`,
  `Files.*`, configurations de couche, styles, données (`data.file`, et `data.url` relative d'une
  couche FlatGeobuf), sprite. La base et chaque chemin sont résolus comme le cœur les résout ; une
  donnée en `https://` reste une adresse ; une donnée nommée hors de la structure d'un profil
  (`dataFile` hors de `data/`, `../`) n'est pas téléchargée et figure parmi les fichiers écartés.
  ⚠️ Un serveur ne liste pas ses dossiers : les fichiers
  d'accompagnement d'un profil servi, que rien ne référence, ne s'ouvrent qu'avec son zip.

### Valider

« Valider », dans l'onglet **Validation**, juge le profil tel qu'il sera écrit
(`services/validate.ts`, `domain/checks.ts`). Chaque constat mène à l'onglet de son fichier, le
focus sur son champ.

- **Erreurs**, qui bloquent la sortie : un fichier non conforme à son schéma de
  `profiles/schemas/` ; une clé de module hors de son type, de sa liste ou de ses bornes ; un
  fichier référencé absent (configuration, style, donnée, sprite) ; deux familles de source dans
  une couche ; un identifiant invalide ou en double ; un attribut de style absent des données
  inspectées ; une adresse en `javascript:`, `data:` ou `file:`.
- **Avertissements** : un plugin requis ; une clé d'accès dans une adresse (masquée dans le
  constat) ; une adresse en `http:` ; un chemin en `/` vers le serveur de l'application ; un fichier
  lourd ou un profil lourd.

Un bloc `vectorTiles` sans `enabled: true` n'est pas une source, comme pour le cœur ; des tuiles
armées gardent le fichier en repli, et les deux ne comptent que pour une famille. Les identifiants
admettent le tiret bas (`^[a-z0-9][a-z0-9_-]{0,63}$`).

Les schémas sont compilés au build du studio par AJV, aux mêmes options que `validate:profiles`
(`tools/validators.mjs`, module virtuel jamais commité), dans un morceau chargé au premier
« Valider » : les deux jugent avec le même code. Poids : `npm run size:plugins`.

### Exporter

« Télécharger le zip », dans l'onglet **Export** (`services/compile.ts`, `services/export.ts`),
valide, écrit chaque fichier (`Files.*` dérivé des fichiers présents), compile le bundle par
`@geoleaf/profile-bundle` — le même code que le déploiement — et le nomme par son contenu
(`profile-bundle.<16 hex>.json`, que `profile.json` nomme), ajoute un `README.md` (plugins requis,
où déposer le dossier), et télécharge `<id>.zip`. Bloqué par une erreur, le bouton reste
focalisable et dit pourquoi. Chaque chemin est revérifié au moment d'entrer dans l'archive.

La promesse — un zip déposé sous `profiles/` démarre l'application sans retouche — est tenue par
`e2e/127-studio-export-boots.spec.js` (le bundle demandé une fois, aucun fichier de la cascade) et
par l'aller-retour des profils du dépôt (`src/__tests__/round-trip.test.ts`, extrait passé à
`node scripts/validate-profiles.cjs --root <dossier>`).

### Publier

« Publier sur le serveur » (`services/publish.ts`, `domain/publish-plan.ts`,
`adapters/publish-http.ts`) écrit le profil fichier par fichier dans le dossier d'où l'application
le lit. Le contrat demandé au serveur est au README du paquet, qui part avec lui.

- **Même origine, aucun identifiant propre.** Le bouton n'est offert que si ce dossier est sur
  l'origine de la page — une base absolue de même origine compte. Les requêtes passent par le
  `fetch` de la page, `credentials: "same-origin"`, sans en-tête d'authentification : le serveur
  décide qui écrit, avec ce qui authentifie déjà la page.
- **Une coupure à n'importe quelle requête est sans danger.** Ordre : données, sources, bundle,
  `profile.json` en dernier, puis les copies `.gz` que le serveur tient. Le profil servi est relu
  d'abord ; une donnée que son bundle lit n'est jamais écrasée : relue et comparée par empreinte,
  elle n'est pas renvoyée si elle est inchangée, et sinon s'écrit sous un nom neuf
  (`<nom>-<8 hex>.<ext>`), la configuration de sa couche réécrite. Arrêt au premier refus, compte
  rendu fichier par fichier.
- **Un autre profil servi au même endroit** fait demander confirmation. Les fichiers que le
  nouveau profil ne lit plus, et leur `.gz`, sont listés, et supprimés seulement après
  confirmation. Ce que le profil servi référence se connaît en rejouant sur lui l'assemblage du
  bundle (`@geoleaf/profile-bundle`) : configurations, styles et données d'une couche retirée en
  font partie. Sans bundle servi, seuls `Files.*` et le bundle sont connus.
- **Chaque chemin est vérifié avant la première requête** : un chemin forgé ou hors de la
  structure d'un profil fait refuser la publication entière, rien n'étant envoyé.
- ⚠️ Un profil servi **sans** bundle (lu en cascade) voit ses sources réécrites en place : une
  coupure entre elles et `profile.json` le laisse mêlé. La garantie tient pour un profil servi
  compilé, le cas de tout profil publié par le studio.

### Menaces traitées

| Menace                                                        | Traitement                                                  | Éprouvé par                                                               |
| ------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| STM-02 — archive hostile (bombe, taille mensongère)           | plafonds déclarés et réels avant lecture                    | `src/__tests__/open.guard.test.ts`                                        |
| STM-03 — chemin hors du profil dans une archive               | liste blanche de la structure, chemin sûr                   | `src/__tests__/open.guard.test.ts`                                        |
| STM-10 — identifiant dans le zip, le brouillon ou une requête | aucun identifiant détenu ; même origine, sans en-tête       | `src/__tests__/publish-http.guard.test.ts`                                |
| STM-11 — publication coupée laissant un profil mêlé           | ordre, noms neufs, `profile.json` en dernier                | `src/__tests__/publish.guard.test.ts`                                     |
| STM-12 — chemin forgé publié                                  | vérification de chaque chemin avant toute requête           | `src/__tests__/publish.guard.test.ts`                                     |
| STM-16 — fichier actif publié sur l'origine de l'application  | liste blanche à l'ouverture, à l'export et à la publication | `src/__tests__/open.guard.test.ts`, `src/__tests__/publish.guard.test.ts` |

---

## Le brouillon dans le navigateur

Une base IndexedDB propre au studio, `geoleaf-studio`, distincte de celles du cœur et des autres
plugins : vider le brouillon ne touche jamais au cache hors ligne. Le brouillon y est écrit peu
après chaque changement, et à `pagehide`. Une écriture n'est tenue pour faite qu'à la fin de sa
transaction (`complete`), jamais au succès de sa requête.

- **Rien de secret n'y entre** que le profil ne publie déjà : ni jeton ni identifiant. Une clé
  d'API portée par l'adresse d'une source ou d'un fond y est, comme elle sera dans le profil publié
  — c'est pourquoi sa saisie est avertie.
- **Les fichiers de données** (couche, sprite) n'y sont pas copiés dans le brouillon : leurs
  octets vont dans un magasin à part de la même base, sous leur empreinte SHA-256, et le brouillon
  n'en garde que la description. Les octets que plus aucun brouillon ne nomme sont retirés au seul
  démarrage d'une session — reprise, refus du brouillon gardé, nouveau profil —, jamais en cours
  d'édition, où annuler peut les nommer de nouveau. Un brouillon d'un format plus ancien se relit,
  sans fichier de données.
- **Relu comme une entrée non fiable.** Toute page de la même origine peut écrire dans cette base :
  à la relecture, un chemin hors du profil, un identifiant invalide, une version de format
  inconnue, un pointeur de clé qui nomme `__proto__`, `constructor` ou `prototype`, font refuser
  le brouillon entier ; une telle clé dans le contenu d'un fichier est retirée — jamais
  d'application partielle.
- **Sans IndexedDB** (certaines fenêtres privées), le studio fonctionne et garde le brouillon le
  temps de la page.

---

## API publique — `GeoLeaf.Studio`

| Méthode   | Rôle                                                                                                                                                                       |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `open()`  | Ouvre le studio, en le chargeant au premier appel ; un brouillon d'une visite précédente est reproposé. Rend `false` si le profil l'a désactivé ou s'il n'a pu être chargé |
| `close()` | Ferme le studio ; le brouillon est sauvé d'abord, et reproposé à l'ouverture suivante                                                                                      |

---

## Accessibilité

Les onglets suivent le motif d'onglets WAI-ARIA : un seul onglet par rangée dans l'ordre de
tabulation, flèches, `Début` et `Fin` déplacent et sélectionnent (`resolveRovingIndex` de
`@geoleaf/host-runtime`). Chaque rangée est aussi offerte en liste déroulante, que la feuille
montre à la place des onglets sur un écran étroit. Un nom de couche ou de plugin s'affiche toujours
comme texte, jamais comme balisage — de même pour une valeur ou une clé lue dans un fichier du
profil. Chaque interrupteur de clé porte un nom accessible qui nomme la clé ; l'aide d'une clé se
déplie par un bouton qui dit son état (`aria-expanded`), et le décompte des clés affichées est
annoncé quand les filtres changent. Dans les formulaires de données, un refus ou un échec est relié
au champ qu'il concerne (`aria-describedby`, `aria-invalid`), ce qui a été saisi y reste pour être
corrigé, et l'issue d'un import, d'un test ou d'un ajout est aussi annoncée ; le badge d'un plugin
requis le dit en mots, sa bordure ne fait que le répéter. Les classes du studio sont en
`gl-studio-*`, et c'est ce qui les place sous le plancher d'accessibilité du cœur
(`packages/core/src/css/geoleaf-a11y.css` : focus visible, couleurs forcées), qui ne vise que les classes `gl-*` et `gc-*`.

---

## Configuration

Le plugin lit **une seule branche** du profil, `modules.studio`, par `src/config.ts`. Le schéma de
profil nomme ce bloc, ouvert (`profiles/schemas/profile.schema.json`) : ni le cœur ni le plugin ne
signalent une clé inconnue.

| Clé          | Type    | Défaut | Règle                                                                                     |
| ------------ | ------- | ------ | ----------------------------------------------------------------------------------------- |
| `enabled`    | booléen | `true` | `false` : ni créneau (`isAvailable()` du créneau, garde du créneau paresseux), ni fenêtre |
| `showButton` | booléen | `true` | Lue par le registre du cœur, à travers la `profileKey` du créneau                         |
