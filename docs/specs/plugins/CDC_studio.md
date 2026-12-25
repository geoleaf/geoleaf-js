---
type: spec-plugin
title: studio — l'éditeur de profil dans l'application
plugin_id: studio
package: "@geoleaf-plugins/studio"
statut: stable — se met à jour en même temps que le code qu'il décrit
verifie_contre: 240d1acc4
date: 24 décembre 2026
---

# studio — l'éditeur de profil dans l'application

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/studio` ·
**Code :** `packages/plugins/studio/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici dans d'autres fiches, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (240d1acc4).** la marque d'un champ gardé et les valeurs proposées pendant la saisie ont leur fonction. Aucun comportement ne change. Relu : les suggestions de la saisie et l'import. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (9968497cc).** Aperçu visible au téléphone et assistant gradué à 320 px (`b3436658c`) ; licences des données gardées d'un profil servi (`420addcae`) ; refus et avis d'import, saisie gardée au test de connexion, couches d'un WMTS lu après un WMS, comptes à une seule formulation, valeurs permises proposées (`9968497cc`). Relu : §L'aperçu sur la carte, §Un fichier importé, §Ouvrir. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (3e5f5f34b).** « Service lu » s'accorde avec un compte de zéro ou de une couche. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (e6c767098).** L'ouverture d'un profil servi emporte aussi la table de correspondance, la légende d'image et les fichiers des modèles. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (11569c911).** À l'ouverture d'un profil servi, une table de jointure à chemin relatif est lue dans le dossier du profil ; l'écriture `profiles/…` reste résolue contre la page. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fusion de main).** `9a94909a1` est une fusion : elle réunit, sans rien y ajouter, les commits des deux branches, chacun déjà couvert par une estampille ci-dessous. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (JSON reçu lu membre par membre).** `bc40286eb` : la route lue sur un onglet au clavier est vérifiée (liste de textes) avant la navigation. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (studio 1.1.6, noms de clés du kit).** `02c2b27c6` : aucune source du studio modifiée ; le kit qu'il embarque reconnaît plus de noms de paramètres porteurs d'une clé (clé d'abonnement, identifiant d'application, jeton signé…), dans la requête et dans un fragment écrit comme une requête : l'avertissement et le masque du studio les couvrent. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (tests de l'adaptateur de fichiers).** `c7c81b440` : une suite de tests ajoutée sur `adapters/files.ts` ; aucune source modifiée, rien de ce que la fiche décrit ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (licences tierces régénérées).** `895497ace` : le fichier des licences tierces du paquet est régénéré après les montées de dépendances ; aucune source modifiée, rien de ce que la fiche décrit ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (dépendances à jour).** `ae21ccafa` : montée de version de dépendances, aucune source du paquet modifiée ; rien de ce que la fiche décrit ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (réunion de deux lignes de travail).** `0ded85168` réunit dans le sujet deux séries de changements menées à part, chacune décrite par son paragraphe ci-dessous ; aucune ne défait l'autre. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (octets hostiles, studio 1.1.5).** `4bf1a64d9` : l'import d'un FlatGeobuf juge l'en-tête entier (§Un fichier importé), libellé `studio.import.badFlatGeobuf`. Le reste, relu, est inchangé.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre (studio 1.1.5).** `96b18f4c9` collatérale : le descripteur de profile-kit, qu'il embarque, décrit `listed` et `listOrder` de `profile.json` ; le code du studio ne change pas. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre (reprise de `main`, studio 1.1.4).** `ef5f95d5a` collatérale : `modules.routing.modes`, `maxHikingDifficulty` et `labelKey` ne sont pas dans la 1.1.3 publiée, ils arrivent avec la 1.1.4. Le code du studio est inchangé.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre (studio 1.1.3).** `3aec7bc37` : l'aperçu regroupe et dessine les clusters comme le brouillon, et recrée sa couche quand ce réglage change (§L'aperçu sur la carte) ; deux messages de validation (§Valider) ; `714389d57` régénère le descripteur. Le reste n'a pas été re-mesuré.

> ⚠️ **L'estampille `e9cb4b4e9` est collatérale** — studio 1.1.3. Le descripteur embarqué gagne `modules.routing.modes` et `maxHikingDifficulty`, proposées comme toute clé. Relu, inchangé.

> ⚠️ **Ce que l'estampille `08ba940d3` couvre** (avec `b95ce147b`) — studio 1.1.2, non publié. La logique de profil sort dans la lib privée `@geoleaf/profile-kit` (§Chargement, §Les formulaires de paramètres, et les chemins cités par toute la fiche) ; seules les déclarations publiques partent dans le tarball. Comportement inchangé ; relu et inchangé : le reste.
>
> ⚠️ **L'estampille `36570bc9b` est la fusion de `main` dans `feature/plugin-mcp`** — rien de neuf au studio : le descripteur, sorti dans `profile-kit`, y est régénéré sur `data.attribution`. Relu, inchangé.
>
> ⚠️ **L'estampille `d5d3f37bf` (core 3.29.0) est collatérale** — studio 1.1.2, non publié, même version que l'extraction de `profile-kit`. Elle régénère le descripteur sur `data.attribution`, clé neuve du schéma de couche, et sur la description de `data.licence`, désormais lue : le crédit d'une couche de données, proposé à l'onglet Config comme toute clé `data.*`, et accepté par les validateurs embarqués. Rien de ce que la fiche décrit ne change : relu, inchangé.
>
> ⚠️ **L'estampille `45646ad61` (core 3.28.0) était collatérale** — studio 1.1.1, non publié. Elle régénère le descripteur sur `data.raster.blend` du schéma de couche : une liste des dix-sept modes de fusion, proposée à l'onglet Config d'une couche image comme toute clé `data.raster.*` (D-ML3 : aucun champ au formulaire de conversion). Rien de ce que la fiche décrit ne change : relu, inchangé.
>
> ⚠️ **L'estampille `f820e9edb` (core 3.28.0) est collatérale** — studio 1.1.1, non publié. `4ffd61aa0` régénère le descripteur sur la clé `cornerRadius` du schéma de style, `f820e9edb` sur `label.maxPitch` des schémas de style et de couche. Le studio les propose comme toute clé. Rien de ce que la fiche décrit ne change : relu, inchangé.

> ⚠️ **L'estampille `13e55898f` (core 3.28.0) était collatérale** — studio 1.1.1, non publié. Elle régénère le descripteur sur le bloc `map.sky` et ses sept clés du schéma de profil, et sur `basemaps[].sky` du schéma des fonds (objet ou `false`, par le repli JSON). Le studio les propose comme toute clé. Rien de ce que la fiche décrit ne change : relu, inchangé.

> ⚠️ **Ce que l'estampille du 12/12/2026 couvre** — studio 1.1.1. `0326a5426` : seul le tableau de l'inspecteur défile, dans une région focalisable et nommée (§L'inspecteur). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 12/12/2026 couvre (couche image au studio)** — studio 1.1.0, non publié. `50a67973e` : le descripteur dit, pour chaque clé `data.raster.*`, les sortes d'image qui l'acceptent (`when`), tiré des branches du schéma (§Les formulaires de paramètres). `155d7f795` et `ed41bca76` : la famille « Image » de l'onglet Données, la conversion d'une couche et ce qu'elle retire, l'onglet Config d'une couche image (§Une couche image, ST-21). `bbc5c48ab` : la vue « Couches » rangée comme la carte dessine (§Les couches). `f5457994f` : l'adresse d'une image repart vide après déclaration, comme toute adresse ; E2E 134. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille `e176bbc5a` couvre** — studio 1.1.0, non publié. Le contrôle des attributs d'un style compte les champs qu'écrit une jointure spatiale déclarée (`modules.spatial-join`, `aggregates[].as` des jointures dont `contours` est la couche), sauf `enabled: false` ; sans quoi un profil qui déclare une jointure ne faisait plus l'aller-retour. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre (couche raster, core 3.27.0).** `006730133` : une image `.svg` ou `.png` à la racine du dossier d'une couche est gardée à l'octet (§Ouvrir). `d4b01c210` régénère le descripteur sur le bloc `data.raster` du schéma de couche ; le formulaire de la couche raster reste à faire. Le reste de la fiche, relu, reste vrai.

> ⚠️ **L'estampille du 11/12/2026 (core 3.27.0) est collatérale.** `759dfbae5` régénère le descripteur sur le bloc neuf `modules.spatial-join` du schéma de profil ; `d548ee2e6` régénère le descripteur du studio (`profile-kit/src/generated/descriptor.json` depuis la sortie de la boîte à outils) sur les huit clés `proportional.*` du schéma de style ; `dab05cc1b`, sur les onze clés `join.recode.*` du schéma de couche. Le studio les propose comme toute clé. Rien de ce que la fiche décrit ne change : relu, inchangé.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre** — studio 1.1.0. `1c7e5ddd8` : l'import d'un style QGIS (§Importer un style QGIS, ST-20, STM-17) — convertisseur pur, oracle des paires `.qml`/`.json` des profils, geste sous « Tous les styles » qui écrit un style neuf sans en remplacer aucun ; §Ouvrir amendée (un `.qml` n'est lu que sur demande) ; « l'import de styles QGIS » sort de §Ce qu'il ne fait pas. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre** — studio 1.0.1. `5354098d3` : l'écoute de l'action de barre d'outils passe par `onToolbarAction` de `@geoleaf/host-runtime` (1.3.0) au lieu d'un `document.addEventListener` écrit dans le greffon ; même filtre, même effet, abonnement au chargement. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 10/12/2026 couvre** — studio 1.0.0, recette finale conforme après contre-recette. `e7a4c6bce` retire des assertions non nulles de l'aperçu et du contrôleur, sans changement de comportement ; le pair passe à `@geoleaf/core` ^3.26.1 (§Installation du README). `f72e5b1f9` corrige ce que la contre-recette a vu : conditions d'usage traduites dans le résultat de l'ajout d'un fond (§Les fonds de carte), champ éteint sans défaut (§Les formulaires de paramètres), rapport de publication retiré quand la suivante ne démarre pas (§Publier), adresse déclarée effacée du champ (§Une source distante), mise en page de l'inspecteur. La fiche reçoit aussi les exigences, les décisions de conception, les limites (§Périmètre) et le cycle de reprise du brouillon (§Le brouillon dans le navigateur), jusque-là tenus hors du dépôt. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 10/12/2026 couvre** — studio 1.0.0. Les correctifs de la recette finale du 10/12 (`2b0ff6265` à `4f7e3d222`, dix commits), chacun versé à sa section en même temps que le code : brouillon et reprise, id de `profile.json` (§Ouvrir), refus sans exception, archive lue par tranches, stockage éprouvé, profil servi résumé, sprite et fond nommés, aperçu hors de la borne de l'hôte et vue de départ (§L'aperçu sur la carte, §Valider), contrôles complétés, retraits, style de départ, constats de schéma traduits, publication suivie, messages, inspecteur, assistants, aides et champs éteints. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 10/12/2026 couvre.** La revue du code entier : `12a1d8b57` trace les seize menaces (§Menaces traitées) ; `07c8b008d` et `f4d0c1d1c` défont des clones et découpent quatre fonctions, sans changer de comportement, et `close()` ferme puis écrit (§API publique) ; `a4b47e875` donne une étendue à un profil neuf (§Ouvrir) ; `c9f5f0e75` corrige deux comportements que le TSDoc promettait ; `5cf741531` et `2d6445995` changent la bordure de champ et le fond de la fenêtre (§Accessibilité). L'estampille précédente couvrait l'ouverture, la validation, l'export et la publication d'un profil.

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

Il n'importe ni Shapefile, ni GeoPackage, ni fichier raster : il dit pourquoi — une image servie en
ligne se déclare par son adresse (§Une couche image). Il ne publie pas sur un serveur d'une autre
origine que la page : le zip y pourvoit.

Hors de son périmètre : la déclaration d'une couche du greffon `cog` (`plugin: "cog"`), l'édition des entités (c'est `editor`), les formulaires de terrain, le géotraitement, les
comptes du serveur qui reçoit une publication.

Deux limites assumées. Le studio ne voit que la CSP et le CORS de sa page de travail, jamais ceux
de l'application qui chargera le profil : une source qu'il lit peut être refusée ailleurs. Les
plafonds de taille (§Un fichier importé, §Ouvrir) bornent les données téléversées : au-delà, une
donnée se sert à part et se déclare par son adresse.

### Exigences

Chaque exigence renvoie à la section qui dit comment elle est tenue.

| ID    | Exigence                                                                                                                                                                                | Où                               |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| ST-01 | Onglets calqués sur l'arborescence du profil : un onglet par répertoire, un sous-onglet par fichier                                                                                     | §Périmètre, §Accessibilité       |
| ST-02 | Créer un profil complet depuis zéro : `profile.json`, son manifeste, toute l'arborescence                                                                                               | §Ouvrir, §Exporter               |
| ST-03 | Ouvrir un profil existant, en zip ou servi par l'application, le modifier, le republier ou le ressortir en zip                                                                          | §Ouvrir, §Publier                |
| ST-04 | Paramétrer chaque fichier JSON du profil — cœur, plugins, couches, styles — en n'écrivant que ce qui s'écarte du défaut                                                                 | §Les formulaires de paramètres   |
| ST-05 | Téléverser une donnée dans un format que la carte lit, ou que `file-import` convertit                                                                                                   | §Un fichier importé              |
| ST-06 | Dire qu'une donnée exige un plugin : dans l'interface, à la validation, dans le zip                                                                                                     | §Un fichier importé, §Valider    |
| ST-07 | Déclarer une source distante : fichier GeoJSON ou JSON en ligne (dont une réponse WFS en JSON), API tierce par `mapping`, OGC API Features, tuiles vectorielles, FlatGeobuf, temps réel | §Une source distante             |
| ST-08 | Ajouter un fond de carte : préréglages publics, tuiles, style vectoriel, PMTiles, WMS, WMTS par l'assistant ; image, relief et terrain par le formulaire de `basemaps.json`             | §Les fonds de carte              |
| ST-09 | Créer les fichiers d'une couche : sa configuration, son entrée au registre, sa place dans les thèmes                                                                                    | §Les couches                     |
| ST-10 | Un ou plusieurs styles par couche : simple, règles, catégorisé, gradué, étiquettes, échelles, légende                                                                                   | §Les couches                     |
| ST-11 | Voir un style sur la carte, dessiné par le moteur de l'application                                                                                                                      | §L'aperçu sur la carte           |
| ST-12 | Valider avant de sortir : schémas, cohérence des fichiers, plugins requis                                                                                                               | §Valider                         |
| ST-13 | Exporter le profil en zip, ses JSON compilés en un bundle, prêt à déposer                                                                                                               | §Exporter                        |
| ST-14 | Ne pas perdre un brouillon : reprise après fermeture ou rechargement                                                                                                                    | §Le brouillon dans le navigateur |
| ST-15 | Chaque menace a un test qui l'a vue échouer                                                                                                                                             | §Menaces traitées                |
| ST-18 | Publier en un bouton sur le serveur de l'application, à l'endroit d'où elle lit le profil                                                                                               | §Publier                         |
| ST-19 | Suivre le thème clair ou sombre de l'application : jetons du cœur, aucune couleur propre, jamais la préférence du système                                                               | §Accessibilité                   |
| ST-20 | Importer un style QGIS (`.qml`) : symbologies simple, catégorisée et graduée, étiquettes simples, échelles ; ce qui n'est pas repris est listé                                          | §Importer un style QGIS          |
| ST-21 | Créer une couche image (tuiles XYZ, WMS, WMTS, image géoréférencée), la ranger parmi les couches, l'exporter et la rouvrir à l'identique                                                | §Une couche image, §Les couches  |

ST-16 (un code sans doublon ni code mort) se tient par les gardes du dépôt, pas par une section.
ST-17 (une interface éprouvée sur maquette avant le code) a été tenue à la conception. PMTiles
n'est lu que comme fond de carte, jamais comme source de couche.

### Décisions de conception

| Décision               | Retenue                                     | Écartée, et pourquoi                                                            |
| ---------------------- | ------------------------------------------- | ------------------------------------------------------------------------------- |
| Rendu de l'aperçu      | Le moteur de la carte hôte                  | Un rendu propre au studio : un second moteur de styles, qui divergerait         |
| Liste des paramètres   | Un descripteur généré                       | Des formulaires écrits à la main : des centaines de clés tenues en double       |
| État                   | Un brouillon immuable, changé par commandes | Un état mutable : pas d'annulation sans copies complètes                        |
| Conversion des formats | `GeoLeaf.FileImport.convert`                | Importer les convertisseurs : ils ne sont pas exportés, ce serait les dupliquer |
| Champs de formulaire   | `@geoleaf/field-renderer`                   | Un jeu de champs maison                                                         |
| Assainissement SVG     | Celui du cœur                               | Un second assainisseur                                                          |
| Import d'un style QGIS | Un style neuf de la couche                  | Remplacer le style de même nom : un style réglé à la main serait perdu          |
| Plage graduée QGIS     | Des règles `between` figées                 | Un bloc `classes` : le cœur recalculerait des bornes que QGIS a fixées          |

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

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

- **Le domaine n'importe rien.** Le brouillon, ses commandes, l'historique, le descripteur, la
  validation, l'écriture et l'export vivent dans la boîte à outils de profils `@geoleaf/profile-kit`
  (sa [fiche](../libs/profile-kit.md)), lib privée que le studio inline depuis ses
  sources, comme `@geoleaf/profile-bundle`. Elle et `src/domain/` du studio — les onglets dérivés,
  la lecture des styles QGIS, le plan de publication — ne lisent ni la fenêtre, ni la page, ni le
  stockage, ni le cœur : un bloc ESLint de `eslint.config.mjs` le refuse, et leurs tests tournent
  sous Node.
- **Seules les déclarations publiques partent.** Le plugin `publicTypesOnly` de
  `packages/build-config/public-types.mjs` ne garde, des `.d.ts` émis, que ceux qu'atteint
  la déclaration de l'entrée : les autres décrivent l'application, qu'aucun intégrateur n'atteint par
  `exports`, et nomment la lib privée — ce que `scripts/check-shipped-specifiers.cjs` refuse.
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
`profile-kit/src/generated/descriptor.json` (la boîte à outils de profils `@geoleaf/profile-kit`), que `npm run gen:studio-descriptor` produit à partir des sources
qui les déclarent déjà — l'inventaire de configuration
([`inventaire_config_parametres.md`](../../reference/inventaire_config_parametres.md)) pour le
défaut, l'aide et le statut, les schémas de `profiles/schemas/` pour le type, les valeurs permises
et les bornes, le `configSchema` de chaque capacité et la table de défauts de chaque plugin pour les
modules. Deux sources qui se contredisent font échouer la génération au lieu d'être départagées.
La seule saisie à la main est `profile-kit/src/editorial.json` : les clés qui s'appliquent **en direct** et
celles dites **avancées** ; une ligne qui ne désigne plus aucune clé est refusée. Une clé que le
schéma de son fichier refuse — retirée du schéma, ou que seul le code lit — n'a pas de champ : la
génération l'écarte et imprime leur compte, car l'écrire rendrait le profil invalide.
`npm run verify:config-coverage` tient le descripteur égal à ses sources, dans `ci:local` comme
dans la CI.

Une clé neuve d'un schéma entre ainsi dans le studio sans une ligne de son code : le bloc `join`
d'une couche (core 3.25.0) y est entré à la régénération du descripteur — `join.fields` en
collection rangée par nom, `join.where` par le repli JSON, le reste en champs simples. Le bloc `classes` d'un style (style par classes, même version) y est entré de même.

**Une clé qui ne vaut que pour certaines sortes** le dit au descripteur : quand l'objet qui la porte
a un discriminant requis et énuméré, et que le schéma met la clé à `false` dans les branches de
certaines valeurs, la génération écrit `when` — les valeurs qui l'acceptent
(`scripts/lib/studio-descriptor-schema.cjs`). C'est ainsi que les clés de `data.raster` savent
chacune pour quelle sorte d'image elles valent, sans une liste écrite à la main.

- **Un interrupteur par clé.** Allumée, la clé est écrite dans le fichier ; éteinte, elle n'y est
  pas, et le champ montre en lecture seule le défaut que le code applique. Une clé sans défaut
  (`null` au descripteur) montre un champ vide : jamais un « 0 » ni une couleur d'exemple.
- **Le profil reste minimal.** Une clé allumée dont la valeur égale son défaut n'est pas écrite ;
  une clé éteinte est retirée avec les objets qu'elle laisse vides ; une clé que le studio ne
  connaît pas est gardée telle quelle. Un fichier ouvert puis réécrit sans geste est le fichier
  ouvert (`profile-kit/src/materialize.ts`).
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
| `layers/<id>/styles/default.json` | `id` et un `style` lisible sur tout fond : remplissage bleu, contour foncé, rayon 6  |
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
écrit. Sur une couche image, l'onglet montre les réglages de `data.raster` que sa sorte accepte, la
sorte en lecture seule, et aucune clé qui agit sur des entités (§Une couche image).

L'onglet « Couches » de `layers` les range comme la carte les dessine, la plus haute d'abord : par
`zIndex` décroissant (absent, il vaut 0), et dans l'ordre du registre entre égales
(`drawOrder`, `profile-kit/src/layer-files.ts`). Chaque ligne dit son rang, sa nature — données ou image —
et les thèmes qui la listent, masquée le cas échéant. Entre deux couches de même rang, la carte ne
promet rien — la dernière chargée passe dessus — et la vue le signale ; dès qu'une image est
présente, elle rappelle que les étiquettes et les points d'intérêt restent au-dessus. La vue est en
lecture seule : une couche se déplace par son `zIndex`, à son onglet Config.

Les clés qui nomment un attribut proposent, à la frappe, les attributs que l'inspecteur a gardés
des données importées de la couche — une suggestion, jamais une contrainte : une couche à source
distante n'en a pas, et toute saisie reste acceptée. Chaque clé reçoit la forme que la carte lit
pour elle (`profile-kit/src/field-hints.ts`) :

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

| Assistant           | Ce qu'il écrit                                                                                                                                                                                                 | Ce qu'il lit                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Catégorisé          | `styleRules` : une règle `==` par valeur, 50 au plus (au-delà, il le dit), couleur tirée d'une palette de 12, libellé et légende = la valeur ; le champ proposé d'abord est le premier qui a de 2 à 12 valeurs | les valeurs que l'inspecteur a gardées du fichier importé          |
| Gradué              | `classes` : champ, méthode (`quantile`, `jenks`, `equal`), 2 à 9 classes, deux couleurs ; `styleRules` retiré                                                                                                  | les champs numériques de l'inspecteur, ou un nom saisi sans import |
| « Figer en règles » | `styleRules` : « sans valeur » d'abord, puis une règle `between` par classe ; `classes` retiré                                                                                                                 | les octets importés, classés par `GeoLeaf.Join.classify`           |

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

### Importer un style QGIS

L'onglet « Tous les styles » d'une couche importe un style QGIS (`.qml`) : un de ceux que le profil
garde dans le dossier de la couche — ceux d'un zip ouvert ; un profil servi ne les livre pas
(§Ouvrir) —, ou un fichier déposé. Le style importé devient un **style neuf** de la couche, en une
étape que l'annulation défait : son identifiant est tiré du nom du fichier, suivi de `_qgis` (puis
`_qgis_2`…) quand la couche a déjà un style de ce nom ; aucun style existant n'est remplacé. Le
geste ne mène pas au nouvel onglet : l'onglet qui l'a demandé montre le résultat et la liste de ce
qui n'est pas repris.

Le chemin, dans l'ordre (`services/qml-import.ts`) : taille lue avant le contenu ; texte UTF-8 ;
lecture (`domain/qml-read.ts`) ; conversion (`domain/qml-style.ts`, `domain/qml-symbol.ts`) ;
contrôle par le schéma de style du profil, avant toute écriture — un style refusé n'écrit rien.

| QGIS                                           | Style GeoLeaf                                                                                                                                                           |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Symbole unique                                 | `style`                                                                                                                                                                 |
| Catégorisé                                     | une règle `==` par catégorie, libellée comme QGIS la libelle ; valeurs en nombres si le champ en est un                                                                 |
| Catégorie « toutes les autres valeurs »        | `style` ; sans elle, un `style` invisible — QGIS ne dessine pas une valeur qu'aucune catégorie nomme                                                                    |
| Catégorie ou plage non rendue                  | rien, ou une règle invisible quand « toutes les autres valeurs » la dessinerait                                                                                         |
| Gradué                                         | une règle `between` par plage, en ordre croissant ; bornes incluses, première règle gagnante : une valeur sur une borne tombe dans la plage du dessous, comme chez QGIS |
| Remplissage, trait, marqueur simples           | couleurs, opacités (celles du symbole et de la couche multipliées), largeurs et rayon en pixels à 96 ppp                                                                |
| Trame `dense1` à `dense7`, lignes, croisillons | `hatch` : points espacés de 4 à 16 px, ou la direction de la trame                                                                                                      |
| Styles de trait, tirets personnalisés          | `dashArray`, en largeurs de trait, comme Qt compte ses tirets                                                                                                           |
| Trait posé sur un trait plus large             | `casing`                                                                                                                                                                |
| Étiquettes simples                             | bloc `label` (champ, taille, couleur, halo) et `labelScale`                                                                                                             |
| Visibilité par échelle                         | `scaleConfig`, mêmes dénominateurs : le cœur dessine l'échelle vraie, comme QGIS                                                                                        |

**Ce qui n'est pas repris** est listé, chaque entrée nommant ce que QGIS portait : un autre rendu
(par règles, carte de chaleur…), un classement par expression, une couche de symbole non simple
(SVG, police, dégradé…), une couche de symbole en trop, une propriété pilotée par les données, un
décalage, une trame ou un style de trait hors table, une forme de marqueur autre que le cercle
(dessinée en cercle), une taille en unités de carte, un étiquetage autre que simple ou par
expression, la police des étiquettes (celle du fond de carte est employée), leur distance.

Le convertisseur est éprouvé contre les styles des profils de démonstration, dont chaque `.qml` a
son `.json` voisin, écrit hors du dépôt : `src/__tests__/qml-oracle.test.ts` convertit chacun, le
valide par le schéma et le compare au `.json` règle par règle. Ce `.json` n'est pas la vérité :
chaque écart y est nommé avec son motif — libellés réécrits à la main, seuils d'échelle recalés de
moitié par le correctif d'échelle du cœur, tirets écrits en pixels —, et un écart non nommé fait
échouer le test, comme un écart nommé qui ne se montre plus.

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
- Les points sont regroupés comme le brouillon le demande, dessin compris : le bloc `clustering` de la
  couche sur celui du profil (`modules.cluster`), résolus par `effectiveClustering` (`profile-kit`). Toutes
  les clés sont données à la carte, sinon celles de l'application hôte s'appliqueraient. Une source
  est regroupée ou non à sa création : quand ce réglage change, la couche temporaire est recréée.
- Sans données importées (une source distante), l'aperçu n'est pas créé, et l'onglet dit pourquoi.
- Pendant un aperçu, la fenêtre perd son voile et laisse la carte en vue : panneau à gauche sur un
  écran étroit, feuille au bas d'un téléphone (attribut `data-previewing`). Le cadrage évite la place
  qu'elle prend. Gardé par `e2e/212-studio-preview-on-phone.spec.ts`.
- Un identifiant d'aperçu déjà porté par une couche de l'application est refusé, jamais remplacé.
- Fermer le studio, ou quitter la page, retire toutes les couches temporaires.
- Des données hors de l'emprise où l'application laisse naviguer (`maxBounds` du moteur) sont
  invisibles sinon : l'aperçu lève cette borne, cadre les données et le dit ; la borne de l'hôte
  est rendue telle quelle dès qu'aucun aperçu n'est montré, et à la fermeture.

Les appels à la carte passent par `adapters/preview.ts`. `GeoJSON.setLayerStyle` et
`GeoJSON.removeLayer` viennent du type de l'hôte (`GeoLeafHost`, core ≥ 3.26.0) ; l'adaptateur
ne type pour lui seul que ce que ce type laisse à sa traîne (`Layers.create`, `fitBounds`,
`getNativeMap` et ses `getMaxBounds` / `setMaxBounds`). Le
rendu de l'aperçu est celui du profil rechargé : `e2e/126-studio-preview-matches-reload.spec.ts`
le compare, couche moteur par couche moteur, sur la variante `deploy-local`, seule à embarquer le
studio.

## Les données d'une couche

L'onglet **Données** d'une couche montre la source qu'elle déclare, le plugin que cette source
demande, et offre deux façons d'en déclarer une. La carte choisit la source d'une couche selon les
clés présentes, dans un ordre fixe, et la première trouvée l'emporte sans un mot : déclarer une
source écrit **une** famille et retire toutes les autres, en un seul pas de l'historique
(`profile-kit/src/source.ts`, `profile-kit/src/commands/source.ts`).

### Un fichier importé

Choisi ou déposé, le fichier est routé par ce que la carte lit (`services/import.ts`) :

| Fichier                                         | Ce que le studio en fait                                                                                        |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| GeoJSON (`.geojson`, `.json`)                   | Structure vérifiée ; clés `__proto__`, `constructor`, `prototype` retirées à toute profondeur, et comptées      |
| JSON qui n'est pas du GeoJSON                   | Gardé tel quel ; il demande un bloc de `mapping` pour que la carte le lise                                      |
| FlatGeobuf (`.fgb`)                             | En-tête vérifié, gardé octet pour octet ; la couche demande le plugin `flatgeobuf`                              |
| GPX, KML, KMZ, CSV, TSV, TopoJSON               | Converti en GeoJSON par `file-import`, chargé à la demande ; sans lui chez l'hôte, le studio dit de l'installer |
| Shapefile, archive, GeoPackage, raster, PMTiles | Refusé, avec la raison ; un fichier raster renvoie à la couche image (§Une couche image) ou au fond de carte    |

- **Un FlatGeobuf est jugé sur son en-tête**, pas sur ses huit premiers octets : un index annoncé sur
  zéro entité, une taille d'en-tête hors borne ou un en-tête illisible sont refusés avec
  `studio.import.badFlatGeobuf` (`services/flatgeobuf-header.ts`, copie à l'octet près du contrôle
  du greffon flatgeobuf — l'égalité est gardée par
  `packages/core/__tests__/guards/flatgeobuf-header-twin.guard.test.ts`).
- **Une donnée projetée est refusée à l'import**, avec ce qu'il faut faire ; les avis de la conversion
  d'un CSV se lisent dans la langue du studio, à partir des codes que `file-import` rend.
- **Les plafonds se décident avant toute lecture**, sur la taille déclarée par le navigateur :
  `MAX_FILE_BYTES` par fichier et `MAX_PROFILE_BYTES` pour les données du profil
  (`profile-kit/src/assets.ts`). Un fichier converti est mesuré de nouveau : le GeoJSON peut peser plus
  que le fichier déposé.
- Le fichier est écrit sous `layers/<id>/data/`, sous un nom sans accent ni espace, et la couche
  le nomme par `data.directory` et `data.file`. Un FlatGeobuf est nommé depuis la racine du profil,
  comme le plugin le résout.
- **Le sprite d'icônes** s'importe depuis l'onglet `icons`, en SVG seulement, assaini par
  `GeoLeaf.Security.sanitizeSvgContent` — jamais par un second sanitiseur. Sans lui chez l'hôte,
  rien n'est écrit. L'import écrit aussi `icons.spriteUrl` du module taxonomy (créé s'il manque),
  relatif à la page comme le cœur le lit, dans la même étape d'historique. « Retirer le sprite »
  retire le fichier et cette adresse ensemble.
- « Retirer les données de la couche » éteint chaque clé de source de sa configuration et retire
  les fichiers de son dossier `data/`, en une étape qu'Annuler rend entière.

### L'inspecteur

À l'import d'un GeoJSON, et à l'ouverture d'un profil pour chacune de ses données GeoJSON, le
studio en lit une fois le contenu (`profile-kit/src/inspect.ts`) : nombre
d'entités, emprise, types de géométrie, et pour chaque attribut son type, le nombre d'entités qui
le portent et ses premières valeurs distinctes. Chaque compte est borné — attributs décrits,
valeurs gardées, valeurs comptées — et le résumé dit ce qu'il a laissé de côté. Le résumé est gardé
avec le fichier ; un nom d'attribut ou une valeur s'affiche comme texte. Il s'affiche juste sous
la zone d'import, avant les formulaires de source distante. Sur un écran étroit, son tableau
défile, et ses en-têtes ne se coupent pas au milieu d'un mot. Seul le tableau défile, dans une
région nommée d'après lui (`role="region"`) qui prend le focus du clavier (1.1.1) : en 1.1.0, toute la
section défilait sans rien de focalisable, et sans pointeur les colonnes hors du bord restaient
inatteignables (WCAG 2.1.1, gardé par `e2e/129-studio-a11y.spec.ts` à 320 px).

### Une source distante

Le formulaire de source déclare un fichier GeoJSON en ligne, un service GeoJSON (WFS en JSON, API
ouverte), une collection OGC API Features, des tuiles vectorielles, un FlatGeobuf en ligne, ou une
couche vide que l'application remplit. Une source GeoJSON prend deux compléments : un bloc de
`mapping` pour un JSON tiers — le fichier `mapping.json` du dossier `config/core` du profil et le
bloc sont créés dans le même pas —, et un flux temps réel (interrogation, SSE ou WebSocket), qui
demande le plugin `realtime-layer`.

- **Une adresse se juge à la saisie** (`profile-kit/src/url-policy.ts`) : absolue et en `https:`, ou `wss:`
  pour le seul flux WebSocket. Tout autre schéma, un identifiant ou un mot de passe dans l'adresse,
  un espace ou un caractère de contrôle la font refuser, à côté du champ.
- **Une clé dans l'adresse** (`apikey`, `token`…) est acceptée avec un avertissement — elle sera
  publiée avec la carte — et masquée partout où le studio affiche l'adresse. Une fois la source
  déclarée, le champ d'adresse repart vide : la clé ne reste pas en clair à l'écran.
- **Tester la connexion** interroge le service depuis la page hôte (`adapters/http-probe.ts`), sans
  identifiant, sans lire le corps de la réponse, et nomme la cause d'un échec : politique de
  sécurité de la page (CSP), refus du service ou service injoignable (CORS — le navigateur ne les
  distingue pas), statut HTTP, délai. Un échec n'interdit pas la déclaration.

### Une couche image

La famille « Image » de l'onglet Données déclare le bloc `data.raster` d'une couche que la carte
dessine à son rang parmi les autres (capacité `raster-layer` du cœur) : tuiles XYZ ou TMS, service
WMS, service WMTS, ou image géoréférencée par son emprise (`ui/raster-form.ts`). C'est le seul
chemin : une couche naît par l'onglet « + » comme toute couche, puis se convertit.

- **Les adresses** passent par la même politique qu'une source distante (`https:` seul) ; une clé
  dans l'adresse est acceptée avec le même avertissement.
- **WMS et WMTS** sont d'abord lus par le lecteur de GetCapabilities des fonds de carte — aucun
  second lecteur —, pour choisir la couche, le format et la grille. Une déclaration sans service lu,
  ou lu à une autre adresse ou pour une autre sorte, est refusée. Un WMTS garde l'adresse de ses
  capacités (`getCapabilitiesUrl`), que le cœur résout au boot.
- **Une image géoréférencée** prend ses quatre bornes (nord, sud, ouest, est), écrites en quatre
  coins ; des côtés manquants, hors bornes ou croisés sont refusés sous le formulaire.
- **Tester la connexion** vise une tuile de l'adresse pour XYZ (`{z}`, `{x}`, `{y}` à 0, premier
  sous-domaine), l'image elle-même pour une image ; un service WMS ou WMTS ne se teste pas ainsi,
  sa lecture en tient lieu.

**Convertir une couche en image** retire, dans le même pas de l'historique, tout ce que le schéma
refuse à côté de `data.raster` : les autres sources, les blocs d'entités (`styles`, `join`,
`cluster`, `clustering`, `table`, `write`, `offline` de la racine, `realtimeLayer`, `edition`,
`attributes`, `labels`, `searchable`, `geometry`…), les fichiers de style de la couche, et le
`style` de ses entrées de thème. Le rapport nomme ce qui est parti ; Annuler rend l'ensemble. Une
garde compare cette liste au schéma (`raster-keys.guard.test.ts`). Revenir à une autre famille ne
recrée pas de style : l'onglet Styles en ajoute un.

À l'ouverture d'un profil, une couche qui déclare `data.raster` est lue comme une image, et
le contrôle des deux familles de source la compte (§Valider). Deux limites : la légende d'une image se donne par son
adresse (`legendUrl`), sans geste de téléversement ; l'aperçu de style ne s'applique pas à une
image, qui n'a pas de style — elle se voit au rechargement ou à l'export.

### Les fonds de carte

Au-dessus du formulaire `basemaps`, un assistant ajoute une entrée (`ui/basemap-wizard.ts`) :

- **un préréglage** de `providers/providers.json`, montré avec son attribution et ses conditions
  d'usage avant l'ajout, et redit dans le résultat de l'ajout — traduites par le dictionnaire
  (`studio.basemap.licence.<id>`), et sinon le texte du fichier ; aucun fournisseur n'est nommé dans la logique ;
- **ce que l'utilisateur a en main** : un modèle de tuiles devient un fond `tile`, un style un fond
  `maplibre`, une archive PMTiles un fond `tile` préfixé `pmtiles://`, et un service WMS ou WMTS
  est d'abord lu, pour en choisir la couche, le format et la grille.

Le lecteur de GetCapabilities (`services/capabilities.ts`) lit un document non fiable : taille
plafonnée — en octets dès la lecture réseau, même sans longueur annoncée —, type de document et
entités refusés avant l'analyse, seuls les nœuds attendus lus, liste des couches bornée. Il ne
lit que les services d'images, WMS et WMTS : un WFS sert des entités, il se déclare par le
formulaire de source (§Une source distante). Des
couches lues à une adresse ne s'écrivent jamais sous une autre. L'entrée ajoutée se règle ensuite
dans le formulaire, comme toute autre.

---

## Ouvrir, valider, sortir le profil

### Ouvrir

« Ouvrir… » propose une archive zip ou un profil que sert l'application (l'actif, et ceux de
`data.availableProfiles`) ; il remplace le brouillon après confirmation s'il a un historique.

Un profil neuf (`profile-kit/src/draft.ts`, `createEmptyDraft`) part de l'étendue que montre la carte hôte,
écrite en `map.bounds` (`hostViewExtent` de `adapters/preview.ts`), ou à défaut du monde entier en
`map.center` et `map.zoom` : le cœur ne crée aucune carte sans étendue, et le schéma de profil
l'exige.

- **Une archive est une entrée hostile** (`services/open.ts`, `adapters/zip.ts`) : nombre
  d'entrées, taille déclarée **et** réelle de chaque fichier, taux de compression et total
  décompressé sont plafonnés avant d'en lire un octet de plus ; une taille déclarée fausse fait
  refuser l'archive entière. Un profil rangé sous un dossier racine (`<id>/profile.json`) est
  accepté.
- **Seule la structure d'un profil entre** (`profile-kit/src/profile-tree.ts`) : `profile.json`,
  `config/core/`, `config/plugins/`, `layers/<id>/` (configuration, `data/`, `styles/`), `icons/`.
  Les fichiers d'accompagnement `.md`, `.txt` et `.qml` sont gardés à l'octet, jamais lus ni
  rendus à l'ouverture, comptés dans les plafonds et ressortis tels quels. Un `.qml` n'est lu que
  sur demande, par l'import d'un style QGIS (§Importer un style QGIS), et il reste tel quel. Une
  image `.svg` ou `.png` à la racine du dossier d'une couche — la légende d'une couche raster
  (`data.raster.legendUrl`) — est gardée de même, et nulle part ailleurs dans ses dossiers
  (core 3.27.0). Tout autre fichier — `.htaccess`,
  `.html`, `.js`, un chemin hors du profil, un JSON illisible, un doublon — est écarté, et la liste
  des fichiers écartés est montrée avec leur motif. Le bundle compilé n'est jamais lu comme
  source : il se recalcule à l'écriture. Une icône SVG est nettoyée par le cœur ; non nettoyable,
  elle est écartée. Un JSON est relu comme le brouillon (`__proto__` et ses pareils retirés).
- **Les licences des données suivent le profil** : le fichier des licences de données
  (`LICENSE-DATA`), qu'aucun fichier du profil ne nomme, est demandé au serveur et ressort à l'export ; une page servie à sa place n'est pas prise pour
  lui.
- **Un profil servi se lit par ses références** (`adapters/served-profile.ts`) : `profile.json`,
  `Files.*`, configurations de couche, styles, données (`data.file`, et `data.url` relative d'une
  couche FlatGeobuf), table d'une jointure (`join.table.url` relative : lue depuis le dossier du profil, sauf un
  chemin en `profiles/<ce profil>/…`, qui désigne le même dossier), sa table de correspondance
  (`join.recode.table`), l'image de légende d'un raster, sprite. La base et chaque chemin sont résolus comme le cœur les résout ; une
  donnée en `https://` reste une adresse ; une donnée nommée hors de la structure d'un profil
  (`dataFile` hors de `data/`, `../`) n'est pas téléchargée et figure parmi les fichiers écartés.
  ⚠️ Un serveur ne liste pas ses dossiers : les fichiers
  d'accompagnement d'un profil servi, que rien ne référence, ne s'ouvrent qu'avec son zip.

### Valider

« Valider », dans l'onglet **Validation**, juge le profil tel qu'il sera écrit
(`profile-kit/src/validate.ts`, `profile-kit/src/checks.ts`). Chaque constat mène à l'onglet de son fichier, le
focus sur son champ.

- **Erreurs**, qui bloquent la sortie : un fichier non conforme à son schéma de
  `profiles/schemas/` ; une clé de module hors de son type, de sa liste ou de ses bornes ; un
  fichier référencé absent (configuration, style, donnée, sprite) ; deux familles de source dans
  une couche ; un identifiant invalide ou en double ; un attribut de style (étiquette, règle,
  champ d'un bloc gradué) absent des données inspectées, des champs qu'ajoute la jointure de la
  couche et de ceux qu'une jointure spatiale déclarée écrit sur elle, greffon actif
  (une donnée sans entité, qu'un plugin remplit à l'exécution, n'en dit rien) ; une adresse en `javascript:`, `data:` ou `file:`.
- **Avertissements** : un plugin requis ; une clé d'accès dans une adresse (masquée dans le
  constat) ; une adresse en `http:` ; un chemin en `/` vers le serveur de l'application ; un fichier
  lourd ou un profil lourd ; un `attributes.titleField` qu'aucune entrée de `attributes.fields`
  ne déclare (la fiche s'ouvrirait sans titre) ; des paliers de cluster mal ordonnés, que la carte
  ignorerait ; un nombre à moins de 4,5:1 sur un cluster, au profil ou à la couche ; une vue de départ (`map.bounds`) où n'apparaît aucune des données
  importées — l'onglet des données propose alors « Démarrer la carte sur ces données », qui écrit
  leur emprise élargie d'un dixième (0,05° au moins) et retire `center` et `zoom`.

Un bloc `vectorTiles` sans `enabled: true` n'est pas une source, comme pour le cœur ; des tuiles
armées gardent le fichier en repli, et les deux ne comptent que pour une famille. Les identifiants
admettent le tiret bas (`^[a-z0-9][a-z0-9_-]{0,63}$`).

Les schémas sont compilés au build de la boîte à outils par AJV, et le studio l'inline, aux mêmes options que `validate:profiles`
(`profile-kit/tools/validators.mjs`, module virtuel jamais commité), dans un morceau chargé au premier
« Valider » : les deux jugent avec le même code. Poids : `npm run size:plugins`.

Les erreurs d'AJV ne s'affichent pas telles quelles (`profile-kit/src/schema-findings.ts`) : chacune
devient une clé de traduction (champ requis, type attendu, valeurs permises, clé inconnue,
bornes), qui ne garde du validateur que le nom qu'elle cite. Les branches d'un `oneOf` ou d'un
`anyOf` se replient sur leur cause commune : « déclarer l'un de ces champs : display, edit », ou
une seule ligne quand aucune forme ne convient. Un champ requis pointe sur lui-même, et le lien
pose le focus sur son champ.

### Exporter

« Télécharger le zip », dans l'onglet **Export** (`profile-kit/src/compile.ts`, `profile-kit/src/export.ts`),
valide, écrit chaque fichier (`Files.*` dérivé des fichiers présents), compile le bundle par
`@geoleaf/profile-bundle` — le même code que le déploiement — et le nomme par son contenu
(`profile-bundle.<16 hex>.json`, que `profile.json` nomme), ajoute un `README.md` (plugins requis,
où déposer le dossier), et télécharge `<id>.zip`. Bloqué par une erreur, le bouton reste
focalisable et dit pourquoi. Chaque chemin est revérifié au moment d'entrer dans l'archive.

La promesse — un zip déposé sous `profiles/` démarre l'application sans retouche — est tenue par
`e2e/127-studio-export-boots.spec.ts` (le bundle demandé une fois, aucun fichier de la cascade) et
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
  les copies `.gz` que le serveur tient, `profile.json`, puis sa seule copie `.gz` ; un refus
  sur celle-ci est annoncé comme tel. Le profil servi est relu
  d'abord ; une donnée que son bundle lit n'est jamais écrasée : relue et comparée par empreinte,
  elle n'est pas renvoyée si elle est inchangée, et sinon s'écrit sous un nom neuf
  (`<nom>-<8 hex>.<ext>`), la configuration de sa couche réécrite. Arrêt au premier refus, compte
  rendu fichier par fichier. La publication s'annonce au départ avec son nombre de fichiers, puis
  au quart, à la moitié et aux trois quarts quand elle en compte huit ou plus ; le message final
  dit combien de données, déjà à jour sur le serveur, sont restées en place.
- **Un autre profil servi au même endroit** fait demander confirmation. Les fichiers que le
  nouveau profil ne lit plus, et leur `.gz`, sont listés, et supprimés seulement après
  confirmation. Ce que le profil servi référence se connaît en rejouant sur lui l'assemblage du
  bundle (`@geoleaf/profile-bundle`) : configurations, styles et données d'une couche retirée en
  font partie. Sans bundle servi, seuls `Files.*` et le bundle sont connus.
- **Une publication qui ne peut pas démarrer** — le serveur n'a pas pu être lu pour en tirer le
  plan — le dit sur la ligne d'état, rien n'étant écrit, et retire le compte rendu de la
  publication précédente.
- **Chaque chemin est vérifié avant la première requête** : un chemin forgé ou hors de la
  structure d'un profil fait refuser la publication entière, rien n'étant envoyé.
- ⚠️ Un profil servi **sans** bundle (lu en cascade) voit ses sources réécrites en place : une
  coupure entre elles et `profile.json` le laisse mêlé. La garantie tient pour un profil servi
  compilé, le cas de tout profil publié par le studio.

Les menaces que ces gestes traitent sont tracées avec les autres en §Menaces traitées.

---

## Le brouillon dans le navigateur

```mermaid
stateDiagram-v2
    [*] --> Neuf: ouverture, aucun brouillon gardé
    [*] --> Proposition: ouverture, un brouillon gardé
    Proposition --> Repris: « Reprendre ce brouillon »
    Proposition --> Neuf: « Oublier ce brouillon »
    Neuf --> Travail: premier changement
    Repris --> Travail: changement
    Travail --> Neuf: « Nouveau » confirmé
    Repris --> Neuf: « Nouveau » confirmé
    Travail --> Ouvert: « Ouvrir… » confirmé
    Neuf --> Ouvert: « Ouvrir… »
    Ouvert --> Travail: changement
```

**À l'ouverture**, un brouillon gardé est proposé par un bandeau : le reprendre, ou l'oublier.
Tant que le bandeau attend, l'enregistrement est suspendu — ce qui se fait entre-temps sur le
profil neuf ne peut pas écraser le brouillon gardé, seule copie de ce travail. Oublié, il est
effacé, et ce qui a été fait entre-temps devient le brouillon. **« Nouveau » et « Ouvrir… »
demandent confirmation** dès que le brouillon affiché n'est pas un profil neuf intact : un brouillon
repris ou ouvert est un travail en cours avant même son premier changement.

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

## Menaces traitées

Le modèle de menace du studio compte dix-sept entrées ; chacune a un test qui l'a vue rougir sous
mutation de sa parade.

| Menace                                                        | Traitement                                                                                            | Éprouvé par                                                               |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| STM-01 — fichier géant                                        | plafond par fichier et par profil, lu sur la taille avant le contenu                                  | `src/__tests__/input-guards.guard.test.ts`                                |
| STM-02 — archive hostile (bombe, taille mensongère)           | plafonds déclarés et réels avant lecture                                                              | `src/__tests__/open.guard.test.ts`                                        |
| STM-03 — chemin hors du profil dans une archive               | liste blanche de la structure, chemin sûr                                                             | `src/__tests__/open.guard.test.ts`                                        |
| STM-04 — clés de prototype dans un JSON                       | clés retirées à chaque niveau avant tout fusionnement                                                 | `src/__tests__/input-guards.guard.test.ts`                                |
| STM-05 — SVG piégé                                            | `Security.sanitizeSvgContent` du cœur, aucun second assainisseur                                      | `src/__tests__/input-guards.guard.test.ts`                                |
| STM-06 — adresse `javascript:`, `data:`, `file:` ou `http:`   | `https:` seul (`wss:` pour le temps réel), refus à la saisie et à la validation                       | `src/__tests__/input-guards.guard.test.ts`                                |
| STM-07 — libellé hostile rendu                                | texte seul, aucun puits HTML dans le studio : onglets, inspecteur, validation, rapport de publication | `src/__tests__/hostile-label.guard.test.ts`                               |
| STM-08 — `GetCapabilities` hostile                            | `parseXml` du cœur (sous sa policy Trusted Types), plafond de taille, nœuds attendus seuls            | `src/__tests__/input-guards.guard.test.ts`                                |
| STM-09 — clé d'API dans une adresse                           | avertissement, affichage masqué, jamais journalisée                                                   | `src/__tests__/input-guards.guard.test.ts`                                |
| STM-10 — identifiant dans le zip, le brouillon ou une requête | aucun identifiant détenu ; même origine, sans en-tête                                                 | `src/__tests__/publish-http.guard.test.ts`                                |
| STM-11 — publication coupée laissant un profil mêlé           | ordre, noms neufs, `profile.json` en dernier                                                          | `src/__tests__/publish.guard.test.ts`                                     |
| STM-12 — chemin forgé publié                                  | vérification de chaque chemin avant toute requête                                                     | `src/__tests__/publish.guard.test.ts`                                     |
| STM-13 — couche d'aperçu laissée ou en collision              | préfixe réservé, identifiant pris refusé, retrait à la fermeture et au `pagehide`                     | `src/__tests__/preview.guard.test.ts`                                     |
| STM-14 — brouillon lu par une autre application               | base propre au studio, l'instantané du brouillon seul                                                 | `src/__tests__/persistence.test.ts`                                       |
| STM-15 — requête bloquée sans message                         | le test de connexion distingue la CSP de la page d'un refus CORS                                      | `src/__tests__/sources-remote.test.ts`                                    |
| STM-16 — fichier actif publié sur l'origine de l'application  | liste blanche à l'ouverture, à l'export et à la publication                                           | `src/__tests__/open.guard.test.ts`, `src/__tests__/publish.guard.test.ts` |
| STM-17 — style QGIS hostile (entités, taille, noms)           | entités et sous-ensemble interne refusés avant l'analyse, taille lue avant le contenu, noms en texte  | `src/__tests__/input-guards.guard.test.ts`                                |

---

## API publique — `GeoLeaf.Studio`

| Méthode   | Rôle                                                                                                                                                                       |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `open()`  | Ouvre le studio, en le chargeant au premier appel ; un brouillon d'une visite précédente est reproposé. Rend `false` si le profil l'a désactivé ou s'il n'a pu être chargé |
| `close()` | Ferme le studio, puis écrit le brouillon, reproposé à l'ouverture suivante                                                                                                 |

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
