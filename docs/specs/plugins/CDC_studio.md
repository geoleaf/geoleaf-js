---
type: spec-plugin
title: studio — l'éditeur de profil dans l'application
plugin_id: studio
package: "@geoleaf-plugins/studio"
statut: en construction — se met à jour en même temps que le code qu'il décrit
verifie_contre: 79af5bec5
date: 08 décembre 2026
---

# studio — l'éditeur de profil dans l'application

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/studio` ·
**Code :** `packages/plugins/studio/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici dans d'autres fiches, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 08/12/2026 couvre (jointure, core 3.25.0).** `79af5bec5` régénère le descripteur : les six clés `classes.*` d'un style y entrent (méthode en liste, nombre de classes borné de 2 à 9, couleur « sans donnée »), dérivées du schéma et de l'inventaire. Aucun code du greffon ne change.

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
> formulaires de paramètres du profil, des fichiers du cœur et des modules, et les données d'une
> couche : fichier importé, source distante, fonds de carte. Les styles, la validation et l'export
> du profil s'y ajouteront avec le code qui les porte.

## Périmètre

### Ce que le plugin fait

- Ouvre une fenêtre accolée au bord de la carte, qui montre le profil en cours d'écriture sous
  forme d'onglets calqués sur ses fichiers : `profile.json`, les fichiers du cœur, un onglet par
  plugin, un par couche.
- Ajoute et retire une couche ou un plugin ; un identifiant refusé ou déjà pris est dit à côté du
  champ, et rien n'est ajouté.
- Rend chaque paramètre de `profile.json`, des fichiers du cœur et des fichiers de module éditable,
  par des formulaires générés (§Les formulaires de paramètres).
- Annule et rétablit chaque changement (boutons, `Ctrl+Z`, `Ctrl+Y` hors d'un champ de saisie).
- Garde le brouillon dans le navigateur et le repropose à l'ouverture suivante.
- Donne ses données à une couche — un fichier importé ou une source distante — et ajoute des fonds
  de carte (§Les données d'une couche).

### Ce qu'il ne fait pas, à ce stade

Il n'édite pas encore la configuration d'une couche ni ses styles — l'onglet en montre le chemin —,
ne valide pas le profil et ne l'exporte pas. Il n'importe ni Shapefile, ni GeoPackage, ni raster en
couche : il dit pourquoi.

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
celles dites **avancées** ; une ligne qui ne désigne plus aucune clé est refusée.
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
  éléments.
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
