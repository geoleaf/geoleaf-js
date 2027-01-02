# GeoLeaf — Guide complet de toutes les configurations

**Produit :** GeoLeaf Platform 4
**Version :** 2.22.0
**Date :** 30 décembre 2026 — mise en accord avec la version 4 : champs de couche (`attributes`, §7.4 et §9), style plat (§8.5), taxonomie (§4), interface et clés sans effet. Précédemment, 12 décembre 2026 — le ciel et le brouillard se déclarent au profil : `map.sky` (§3.2), le défaut de tous les fonds, et `basemaps.{id}.sky` (§11), qui le remplace sur un fond ou l'éteint (`false`) ; sept clés plates, MapLibre ≥ 6.22. Précédemment, 15 octobre 2026 — le relief (§11) dit qu'un fond préparé hors ligne s'affiche à plat : les tuiles d'élévation ne sont pas préparées. Précédemment, 15 octobre 2026 — les quatre lignes `style.fillExtrusion*` quittent la table des fonds (§11) pour les styles de polygones (§8.6) : elles décrivent un style de couche, pas un fond. Précédemment, 15 octobre 2026 — les plugins routing, navigation et position-share entrent au guide (§13f, §13g, §13h) : leurs trente-trois clés, aux défauts de l'inventaire, vérifiés contre le code. Précédemment, 15 octobre 2026 — le plugin isochrone entre au guide (§13e) : ses douze clés `modules.isochrone.*`, aux défauts de l'inventaire, et ce que le serveur public par défaut accepte. Précédemment, 11 octobre 2026 — la surcouche d'ombrage d'un fond peut SUIVRE LE RELIEF, montrée seulement tant qu'il est posé : `hillshade.onlyWithTerrain` entre au schéma des fonds et à ce guide (§11). Précédemment, 11 octobre 2026 — le relief d'un fond peut SUIVRE L'INCLINAISON de la carte : `terrain.activation`, `terrain.activateFromPitch` et `terrain.deactivateBelowPitch` entrent au schéma des fonds et à ce guide (§11). Précédemment, 11 octobre 2026 — l'ombrage du relief se dessine en SURCOUCHE d'un fond quelconque : `hillshade.overlay` et `hillshade.beforeLayer` entrent au schéma des fonds et à ce guide (§11), avec les neuf clés `hillshade.*` que le schéma portait déjà et que ce guide ne nommait pas. Précédemment, 10 octobre 2026 — un thème peut déclarer la vue sur laquelle il cadre la carte : `themes[].view.bounds`, `themes[].view.center` et `themes[].view.zoom` entrent au schéma des thèmes et à ce guide (§5.2), et le §3.2 dit ce que le thème de départ change au cadrage initial. Précédemment, 4 octobre 2026 — quatre paramètres lus par le code et absents de ce guide y entrent (§19) : `modules.offline.enabled`, `modules.offline.banner.enabled`, `modules.offline.drain.pollIntervalMs`, `modules.pwa.offlineDetector.badgePosition` ; le défaut de `modules.legend.title` s'écrit `"Légende"`, libellé de dictionnaire. Le même jour, `performance.themeBatchSize`, lue par le code, entre au schéma de profil et à ce guide (§3.5) ; les trois lignes `maxConcurrentLayers`, `layerLoadDelay` et `fitBoundsOnThemeChange` du §21, que le §3.5 disait déjà sans lecteur, sortent. Le même jour, `geometry` admet `"mixed"` pour une couche de tuiles vectorielles, et le guide nomme toutes les valeurs que le schéma accepte. Le même jour, six clés de label que rien ne lisait quittent les schémas et ce guide : `label.font.family`, `.weight`, `.bold`, `.italic`, `label.buffer.opacity` (et `label.buffer.noFill`, qui n'avait pas de ligne ici) — un style qui déclare l'une d'elles est désormais refusé par `npm run validate:profiles` ; `label.background.enabled`, que le schéma refusait déjà, sort du guide avec elles. Le même jour, `map.target` et `map.id` sont des IDENTIFIANTS d'élément, pas des sélecteurs CSS (le guide disait le contraire), et entrent au schéma de profil, qui les refusait ; `map.mapOptions`, qu'aucun code ne lit depuis la configuration, sort du guide. Précédemment, 3 octobre 2026 — les **valeurs par défaut** de tout le guide confrontées à l'inventaire et au code, et désormais gardées (`npm run check:doc-config-defaults`) : une vingtaine corrigées, dont le plafond FlatGeobuf (§28, `100 000`) et `data.ogcApi.bbox` (§7.2, §26 — un tableau, pas un booléen) ; §11b, §13b, §13c, §13d, §16, §17 et §18 re-clefées sous `modules.<id>.*`, les clés racine qu'elles enseignaient n'étant plus lues ; §13c (Measure) et §29 (COG) réécrites depuis le code · 28 septembre 2026 — §3.0 et §4 : un champ déclaré et absent de la donnée est dit au chargement, et chaque clé a SA notation ; §4 et §7.1 relus (la taxonomie est opt-out, et l'icône suit les colonnes qu'elle déclare) · plus tôt le même jour : les schémas et types de profil livrés par le paquet (§3.0), `features.json` (§3.3, 13d) et `performance` (§3.5) relus contre le schéma

> **Rôle de ce document :** Référence complète et narrative pour les intégrateurs. Chaque paramètre est accompagné de descriptions longues, d'exemples et de notes contextuelles.

> **📊 Vue tabulaire de référence (source de vérité, code-sourcée + testée par-valeur B1→B7) :** consulter **d'abord** le tableau HTML filtrable [`reference_parametres_config.html`](./reference_parametres_config.html) (régénérable via `npm run gen:config-reference` ; par famille / fichier / statut / recherche) ou son inventaire source [`inventaire_config_parametres.md`](./inventaire_config_parametres.md) — puis ce guide pour les descriptions narratives. _(L'ancien tableau `reference_config_json.md` est **supersédé**.)_

> Ce document recense de manière exhaustive **chaque paramètre**, **chaque option** et **chaque configuration** qu'un utilisateur ou intégrateur peut définir dans GeoLeaf. Il démontre la maturité, la richesse fonctionnelle et la flexibilité du produit.

> **📦 Ce qu'il faut COPIER pour auto-héberger :** l'arbre des artefacts est décrit dans **[`usage-cdn.md` §7](../../packages/core/docs/usage-cdn.md)**, qui distingue depuis le 08/08/2026 **deux arbres différents** — celui du **paquet npm** (`esm/`, `types/`, pas de plugin) et celui de l'**application déployée** (bundles de plugins, chunks paresseux, variantes `.br`/`.gz` **servies en priorité**). ⚠️ Les confondre, ou copier un `dist/` sans son `chunks/`, donne une application qui ne boote pas.

> **🔒 Durcissement déploiement :** pour la mise en production (CSP stricte, anti-clickjacking, re-validation des uploads, échappement du rendu POI côté serveur), voir le **[Guide de sécurité pour l'intégrateur](./GUIDE_SECURITE_INTEGRATEUR.md)**.

---

## Table des matières

1. [Les fichiers de configuration](#1-les-fichiers-de-configuration)
2. [Configuration racine (geoleaf.config.json)](#2-configuration-racine)
3. [Configuration profil (profile.json)](#3-configuration-profil)
4. [Taxonomie (taxonomy.json)](#4-taxonomie)
5. [Thèmes (themes.json)](#5-thèmes)
6. [Registre des couches (layers.json)](#6-registre-des-couches)
7. [Configuration d'une couche (config.json)](#7-configuration-dune-couche)
8. [Configuration d'un style (style.json)](#8-configuration-dun-style)
9. [Configuration popup / tooltip / sidepanel](#9-configuration-popup--tooltip--sidepanel)
10. [Mapping (mapping.json)](#10-mapping)
11. [Configuration basemaps](#11-configuration-basemaps)
    11b. [Configuration ui.json](#11b-configuration-uijson)
12. [Configuration recherche et filtres](#12-configuration-filtre--modulesfilter-capacité-in-core)
13. [Configuration tableau de données](#13-configuration-tableau-de-données--modulestable-plugin)
    13b. [Configuration plugin Print (`@geoleaf-plugins/print`)](#13b-configuration-plugin-print-geoleaf-pluginsprint)
    13c. [Configuration plugin Measure (`@geoleaf-plugins/measure`)](#13c-configuration-plugin-measure-geoleaf-pluginsmeasure)
    13d. [Configuration plugin Editor (`@geoleaf-plugins/editor`)](#13d-configuration-plugin-editor-geoleaf-pluginseditor)
    13e. [Configuration plugin Isochrone (`@geoleaf-plugins/isochrone`)](#13e-configuration-plugin-isochrone-geoleaf-pluginsisochrone)
    13f. [Configuration plugin Routing (`@geoleaf-plugins/routing`)](#13f-configuration-plugin-routing-geoleaf-pluginsrouting)
    13g. [Configuration plugin Navigation (`@geoleaf-plugins/navigation`)](#13g-configuration-plugin-navigation-geoleaf-pluginsnavigation)
    13h. [Configuration plugin Position Share (`@geoleaf-plugins/position-share`)](#13h-configuration-plugin-position-share-geoleaf-pluginsposition-share)
    13i. [Configuration plugin Studio (`@geoleaf-plugins/studio`)](#13i-configuration-plugin-studio-geoleaf-pluginsstudio)
    13j. [Configuration plugin Spatial Join (`@geoleaf-plugins/spatial-join`)](#13j-configuration-plugin-spatial-join-geoleaf-pluginsspatial-join)
    13k. [Configuration plugin Elevation Profile (`@geoleaf-plugins/elevation-profile`)](#13k-configuration-plugin-elevation-profile-geoleaf-pluginselevation-profile)
    13l. [Configuration plugin Timeline (`@geoleaf-plugins/timeline`)](#13l-configuration-plugin-timeline-geoleaf-pluginstimeline)
    13m. [Configuration plugin Guided Tour (`@geoleaf-plugins/guided-tour`)](#13m-configuration-plugin-guided-tour-geoleaf-pluginsguided-tour)
14. [Configuration gestionnaire de couches](#14-configuration-gestionnaire-de-couches)
15. [Configuration légende](#15-configuration-légende--moduleslegend-capacité-in-core)
16. [Configuration POI et clustering](#16-configuration-poi-et-clustering)
17. [Configuration échelle](#17-configuration-échelle)
18. [Configuration branding](#18-configuration-branding)
19. [Configuration storage / offline](#19-configuration-storage--offline)
20. [~~Configuration AddPOI~~ — retirée, le plugin a fusionné](#20-configuration-addpoi--retirée-le-plugin-a-fusionné)
21. [Configuration performance](#21-configuration-performance)
22. [Configuration debug](#22-configuration-debug-et-logging)
23. [Configuration UI complète](#23-configuration-ui-complète)
    23bis. [Configuration géocodage (plugin `@geoleaf-plugins/geocoding`)](#23bis-configuration-géocodage-plugin-geoleaf-pluginsgeocoding)
24. [Récapitulatif](#24-récapitulatif)
25. [Configuration routes](#25-configuration-routes-capacité-modulesroute)
26. [Configuration OGC API Features (couches)](#26-configuration-ogc-api-features-couches)
27. [Plugin file-import](#27-plugin-file-import)
28. [Plugin flatgeobuf](#28-plugin-flatgeobuf)
29. [Plugin COG](#29-plugin-cog)
30. [Sélecteurs d'interface — `profile-switcher`, `language-switcher`, `theme-palette` (capacités in-core)](#30-sélecteurs-dinterface--profile-switcher-language-switcher-theme-palette-capacités-in-core)
31. [Accès clavier à la carte — `modules.map-access` (capacité in-core)](#31-accès-clavier-à-la-carte--modulesmap-access-capacité-in-core)
32. [Autres clés](#32-autres-clés)

---

## 1. Les fichiers de configuration

| Fichier                           | Ce qu'il porte                                                                                        | Section              |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------- |
| `profiles/geoleaf.config.json`    | L'application : profil actif, débogage, journal                                                       | §2, §22              |
| `profile.json`                    | L'identité du profil, la carte, et l'adresse des autres fichiers                                      | §3                   |
| `config/core/themes.json`         | Les thèmes : quelles couches, dans quel style, sous quel cadrage                                      | §5                   |
| `config/core/layers.json`         | Le registre des couches                                                                               | §6                   |
| `config/core/basemaps.json`       | Les fonds de carte                                                                                    | §11                  |
| `config/core/ui.json`             | L'interface : langue, contrôles, sections du gestionnaire de couches                                  | §11b, §23            |
| `config/core/menu.json`           | Les onglets et les fonctions de l'interface ([guide du menu](../../packages/core/docs/MENU_GUIDE.md)) | —                    |
| `config/core/features.json`       | Les options de carte (`mapOptions`)                                                                   | §3.3                 |
| `config/core/mapping.json`        | La correspondance des champs d'une source externe                                                     | §10                  |
| `config/plugins/<module>.json`    | Une capacité du core ou un greffon, un fichier par module                                             | §4, §12 et suivantes |
| `layers/<id>/<id>_config.json`    | Une couche : données, champs montrés, table, jointure                                                 | §7                   |
| `layers/<id>/styles/<style>.json` | Un style de couche : couleurs, étiquettes, règles, légende                                            | §8                   |

La liste complète des paramètres, avec le code qui lit chacun, est dans
[`inventaire_config_parametres.md`](./inventaire_config_parametres.md).

---

## 2. Configuration racine

**Fichier :** `geoleaf.config.json` (à la racine du dossier des profils : `profiles/geoleaf.config.json`)  
**Obligatoire :** Oui, sauf à passer la configuration par l'option `config` ou `configUrl` de `GeoLeaf.boot()` / `GeoLeaf.mount()`

| #   | Section            | Paramètre                 | Type             | Défaut           | Description                                          | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | ------------------ | ------------------------- | ---------------- | ---------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `debug`            | —                         | boolean          | `false`          | Mode debug global                                    | Active un mode verbeux qui affiche dans la console des logs détaillés pour toutes les opérations GeoLeaf (chargement de couches, rendu de POI, application de filtres, etc.). Très utile lors de l'intégration. Il fait aussi DEUX choses qui ne se devinent pas : toute requête de configuration part avec un `?t=<horloge>`, ce qui défait le cache du navigateur ET celui du service worker à chaque chargement ; et le bundle de profil pré-construit est ignoré au profit des fichiers de section. ⚠️ Ce n'est donc PAS la réponse à un profil périmé en production — voir `data.profileVersion` (#7). À désactiver impérativement en production pour ne pas polluer la console ni dégrader les performances.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2   | `data`             | `activeProfile`           | string           | —                | Profil actif à charger                               | **Requis** — sans cette clé aucun profil n'est chargé, et un avertissement le dit dans la console. Indique quel profil métier GeoLeaf doit charger au démarrage. La valeur doit correspondre au nom d'un sous-dossier dans le répertoire des profils (ex. `"reunion"` chargera `profiles/reunion/profile.json`). C'est ce paramètre qui détermine l'ensemble de la configuration : quelles couches, quels thèmes, quelle taxonomie et quelle interface seront présentés à l'utilisateur final. ⚠️ Ce n'est pas le dernier mot : un profil que l'utilisateur a choisi au sélecteur de profils, gardé dans le navigateur pour toute l'origine, l'emporte sur cette clé. Pour imposer un profil, passer l'option `profile` à `GeoLeaf.boot()` ou `GeoLeaf.mount()` (core ≥ 3.18.0).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 3   | `data`             | `profilesBasePath`        | string           | `"profiles"`     | Chemin vers les profils                              | Définit le chemin de base où GeoLeaf cherchera les dossiers de profils : le profil est lu à `<profilesBasePath>/<activeProfile>/profile.json`. Peut être un chemin relatif à la page HTML (`"./profiles"`) ou une URL absolue vers un CDN ou un serveur distant (`"https://cdn.example.com/geoleaf-profiles"`) — le slash final est indifférent. Une base distante sépare le code applicatif des profils : le dossier du profil se copie tel quel, ses couches gardent leurs chemins relatifs. Le serveur distant doit répondre en HTTPS, avec `Access-Control-Allow-Origin` et `application/json` pour les `.json` (contrat complet : §10 du contrat serveur que le déploiement écrit à côté de l'application). Une seule base vaut pour tous les profils, et le dossier distant porte le nom exact de l'identifiant du profil. Pour une base distante, le déploiement garde l'adresse, et ne calcule ni `profileVersion` ni `availableProfiles` : à poser à la main. Dans un profil, un lien de données vers une autre source s'écrit en URL absolue (`data.file` ou `data.dataUrl`), utilisée telle quelle ; un chemin commençant par `/` vise la racine du serveur de l'application. Hors ligne : l'origine du serveur de profils doit figurer parmi les origines déclarées du profil, s'il en déclare.                                                                                                                                                                                                   |
| 4   | `data`             | `enableProfilePoiMapping` | boolean          | `true`           | Active le mapping POI du profil                      | Quand activé, les données POI sont normalisées en utilisant le fichier `mapping.json` défini dans le profil actif. Ce fichier permet de transformer les noms de propriétés des données source vers les noms attendus par GeoLeaf (ex. `"title"` → `"name"`). Indispensable quand les données proviennent de sources externes avec des conventions de nommage différentes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 5   | `data`             | `useProfilePoiMapping`    | boolean          | —                | ⚠️ **Déprécié** — utiliser `enableProfilePoiMapping` | Nom alternatif pour le même paramètre. `enableProfilePoiMapping` est prioritaire si les deux sont définis. Conservé pour compatibilité. Le schéma l'admet comme clé dépréciée, jusqu'à la prochaine version majeure.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 6   | `data`             | `useMapping`              | boolean          | —                | ⚠️ **Déprécié** — utiliser `enableProfilePoiMapping` | Alias le plus court. Vérifié en dernier dans la chaîne de résolution. `enableProfilePoiMapping` > `useProfilePoiMapping` > `useMapping`. Le schéma l'admet comme clé dépréciée, jusqu'à la prochaine version majeure.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 7   | `data`             | `profileVersion`          | string \| number | `0`              | Empreinte de contenu du profil                       | Jeton ajouté en `?t=` à **chaque** requête de ressource de profil : `profile.json`, `mapping.json`, les fichiers de section, les configs de couche et le bundle. ⚠️ **Opaque, et jamais une date** — un hash, un compteur de révision, un identifiant de déploiement : la valeur n'est ni lue ni comparée, seul importe qu'elle change **quand le contenu change**. Une horloge défait le mécanisme, puisqu'elle fait re-télécharger à chaque chargement ce qui n'a pas bougé. **Dans un dossier livré (`deploy/`), vous n'avez rien à écrire : le build la pose**, sous la forme d'une empreinte du contenu de `profiles/`. Elle ne concerne que l'intégrateur qui construit sa configuration lui-même, seul à savoir quand son profil a changé — et l'écrire dans `profile.json` est trop tard, le jeton est résolu avant que ce fichier soit requêté. 🛑 **Servez `profiles/geoleaf.config.json` en `no-cache`** : c'est le fichier qui porte l'empreinte, et on ne peut pas invalider par un jeton le fichier qui porte ce jeton — épinglé, il défait tout le mécanisme. Les recettes `nginx.conf.example` et `.htaccess` livrées avec le dossier posent déjà la règle. **Absent, le jeton vaut `0`, donc une URL fixe** : si votre serveur envoie un `Cache-Control: max-age` long sur ses fichiers statiques, le profil et toutes ses annexes restent épinglés dans un navigateur déjà ouvert pour toute la durée de cet en-tête — ni un vidage de cache serveur ni une régénération n'y changent rien. |
| 8   | `modules.branding` | `enabled`                 | boolean          | `false`          | Afficher le branding                                 | Affiche un texte de marque ou de crédit (nom du client, du projet, de l'éditeur) parmi les crédits de la barre d'état. Utile pour les déploiements professionnels où l'on souhaite identifier la solution utilisée ou créditer l'auteur.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 9   | `modules.branding` | `text`                    | string           | — (libellé i18n) | Texte du branding                                    | Le texte qui sera affiché parmi les crédits de la barre d'état. Par exemple `"Propulsé par GeoLeaf"` ou `"© MonEntreprise 2026"`. Supporte le texte simple uniquement (pas de HTML pour des raisons de sécurité XSS).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 10  | `modules.branding` | `position`                | string           | `"bottomleft"`   | Position du branding                                 | Sans effet dans l'interface livrée : le texte s'affiche dans la barre d'état, quelle que soit la valeur. Valeurs acceptées : `"topleft"`, `"topright"`, `"bottomleft"`, `"bottomright"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 12  | `logging`          | `level`                   | string           | `"info"`         | Niveau de log                                        | Seuil de gravité minimum des messages affichés dans la console : `"debug"` = tout afficher, `"info"` = messages informatifs et plus (défaut), `"warn"` = avertissements et erreurs, `"error"` = erreurs critiques uniquement, `"production"` = aucun message (mode silencieux). Indépendant de `debug` : `logging.level` contrôle la verbosité globale, `debug` active les traces de développement détaillées.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

---

## 3. Configuration profil

**Fichier :** `profiles/{id}/profile.json`  
**Obligatoire :** Oui (chaque profil doit en avoir un)

> **Écrire un profil avec une IA.** Le serveur MCP `@geoleaf/mcp` laisse un assistant d'IA écrire,
> valider, prévisualiser et exporter un profil dans un dossier choisi, contre les schémas de ce
> guide : voir le [README du serveur](../../packages/mcp/README.md). Le profil qu'il écrit suit
> les paramètres décrits ici ; il n'en ajoute aucun.

> **Layout profil v2 (2026-06)** — `profile.json` ne contient plus que l'identité du profil (`id`, `label`, `description`, `version`), la section `map` et le manifeste `Files`. Toute la configuration vit dans deux dossiers :
>
> ```
> profiles/{id}/
> ├── profile.json                  ← identité + map + performance + Files
> ├── config/
> │   ├── core/                     ← themes / layers / basemaps / ui / features / mapping / menu
> │   └── plugins/{module-id}.json  ← un fichier par plugin configuré (taxonomy, offline, editor…)
> ├── layers/{layer-id}/            ← config + styles + data par couche (inchangé)
> ├── icons/                        ← sprites SVG (inchangé)
> └── data/                         ← données partagées (inchangé)
> ```
>
> Les anciens emplacements racine (`profiles/{id}/taxonomy.json`…) ne sont plus utilisés par les profils livrés ; le loader résout les chemins déclarés dans `Files`. En déploiement, `profile-bundle.json` (généré au build) fusionne toutes ces sections en un seul fetch — pour éditer un profil déployé à chaud, supprimer `profile-bundle.json` ou activer `debug: true` (le bundle est alors ignoré).

### 3.0 Valider et typer un profil — les schémas livrés

`@geoleaf/core` livre les onze schémas JSON qui jugent les fichiers d'un profil, à
`@geoleaf/core/schemas/<nom>.schema.json` (octet pour octet ceux de `profiles/schemas/`), et des types
TypeScript générés depuis eux à `@geoleaf/core/schemas` (`GeoLeafProfile`, `GeoLeafLayerConfig`,
`GeoLeafLayerStyle`…). Aucun schéma ne décrit un profil entier : chaque fichier se valide seul,
contre le schéma que sa place désigne. La table fichier → schéma et la recette ajv :
[`packages/core/docs/schema/README.md`](../../packages/core/docs/schema/README.md) ; les niveaux de
validation : [`GUIDE_VALIDATION_PROFILS.md`](GUIDE_VALIDATION_PROFILS.md) §6.2.

⚠️ Les types sont un **majorant** des schémas : tout fichier qu'un schéma accepte se type, l'inverse
n'est pas promis. Le verdict reste aux schémas.

⚠️ **Les schémas jugent la forme, jamais la donnée.** Un profil nomme les propriétés de sa donnée en
texte libre — `categoryField`, `styleRules[].when.field`, `attributes.fields[].field`, `label.field`…
— et un nom que la donnée ne porte pas passe tous les schémas. Le cœur le dit au chargement de la
couche, en un `Log.warn` qui nomme la clé, le champ et, quand seule la casse diffère, le nom que la
donnée porte. Chaque clé se lit avec **sa** notation — nom nu, `properties.x`, chemin pointé — et
la table est dans [`GUIDE_VALIDATION_PROFILS.md`](GUIDE_VALIDATION_PROFILS.md) §9.

### 3.1 Métadonnées

| #   | Paramètre     | Type   | Obligatoire | Description                  | Description longue                                                                                                                                                                                                                                                                                                   |
| --- | ------------- | ------ | ----------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `id`          | string | Oui         | Identifiant unique du profil | Identifiant technique du profil, utilisé en interne par GeoLeaf pour charger les fichiers, émettre des événements et stocker les préférences. Doit être alphanumérique sans espaces (ex. `"reunion"`, `"my-custom-profile"`). C'est cette valeur qui est référencée dans `geoleaf.config.json > data.activeProfile`. |
| 2   | `label`       | string | Oui         | Nom d'affichage              | Nom lisible par un humain, affiché dans les logs, dans l'interface de sélection de profil (si multi-profil) et dans les messages de démarrage. Par exemple `"Profil Tourisme"` ou `"Cartographie Réseau"`.                                                                                                           |
| 3   | `description` | string | Non         | Description détaillée        | Texte libre décrivant l'usage prévu du profil. Principalement documentaire, il peut être affiché dans une interface de sélection de profil ou servir de mémo pour le configurateur. Par exemple `"Profil dédié aux applications touristiques avec 35 couches et 16 thèmes"`.                                         |
| 4   | `version`     | string | Non         | Version SemVer               | Version du profil au format X.Y.Z (ex. `"3.0.0"`), pour suivre ses évolutions. Le chargeur ne s'en sert que si la section `Files` manque : à partir de `1.2`, le profil est lu comme un profil modulaire. Elle n'invalide aucun cache : c'est le rôle de `data.profileVersion` (#7).                                 |

### 3.2 Section `map` (carte)

| #   | Paramètre                 | Type            | Défaut          | Description                      | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------- | --------------- | --------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5   | `map.bounds`              | `[[S,W],[N,E]]` | —               | Emprise géographique initiale    | Définit la zone géographique visible au premier chargement de la carte, au format `[[latitude_sud, longitude_ouest], [latitude_nord, longitude_est]]` en WGS84. Par exemple `[[41.0, -5.5], [51.5, 10.0]]` pour afficher la France métropolitaine. La carte effectuera un `fitBounds()` automatique sur cette emprise. C'est aussi cette emprise qui sert de limite de navigation si `positionFixed` est activé. Quand le thème de départ déclare sa propre vue (`themes[].view`, §5.2), la carte démarre sur cette vue ; l'emprise du profil reste alors la limite de navigation.                                                                                                                                                                                                                                                     |
| 6   | `map.initialMaxZoom`      | number          | —               | Plafond du cadrage initial       | Plafonne le zoom du cadrage INITIAL : quand la carte démarre sur une emprise — `map.bounds`, ou la `view.bounds` du thème de départ (§5.2) —, elle ne cadre jamais plus serré que ce zoom. Une petite emprise (un quartier, une rue) est alors montrée de plus loin au lieu d'ouvrir au niveau rue. Seule une clé DÉCLARÉE plafonne : absente, l'emprise est cadrée aussi serré qu'elle le demande. Ne limite ni le zoom de l'utilisateur (c'est `map.maxZoom`), ni une bascule de thème ultérieure — un thème qui doit ouvrir à un zoom précis déclare `view.center` et `view.zoom`. Sans effet quand la carte démarre sur un centre et un zoom. C'est aussi le zoom auquel la carte est créée, un instant avant le cadrage ; absente, `map.maxZoom` puis `12` en tiennent lieu. Depuis la 3.15.0 — avant, la clé ne plafonnait rien. |
| 7   | `map.padding`             | `[h,v]`         | `[50,50]`       | Marge du fitBounds               | Ajoute une marge en pixels autour de l'emprise, pour éviter que les bords de la zone géographique collent aux bords du conteneur HTML. Ordre `[horizontal, vertical]` : le premier nombre est la marge à gauche et à droite, le second la marge en haut et en bas — `[80, 20]` laisse 80 pixels de chaque côté et 20 en haut et en bas. Appliquée au cadrage initial sur `bounds`, et à chaque cadrage d'un thème sur l'emprise de sa vue (§5.2). Augmenter ces valeurs si des panneaux UI superposés (légende, filtres) risquent de masquer les bords de la carte. Un objet `{ top, right, bottom, left }` est accepté aussi : chaque bord nommé s'applique, un bord omis vaut 0 — au démarrage comme pour la vue d'un thème depuis 3.16.3.                                                                                           |
| 8   | `map.positionFixed`       | boolean         | `false`         | Restreindre la navigation        | Quand activé, l'utilisateur ne peut plus naviguer (pan) au-delà de l'emprise définie dans `bounds`. Il conserve une liberté de mouvement grâce à une marge configurable (`boundsMargin`), mais un effet élastique ("rubber-band") le ramène dans la zone si il s'éloigne trop. Utile pour les applications métier centrées sur un territoire précis (une commune, une région) où il n'y a aucun intérêt à voir le reste du monde.                                                                                                                                                                                                                                                                                                                                                                                                      |
| 9   | `map.boundsMargin`        | number          | `0.3`           | Marge autour des bounds          | Facteur de marge (0 à 1) ajouté autour de l'emprise quand `positionFixed` est activé. `0.3` signifie que l'utilisateur peut dépasser de 30% l'emprise définie dans `bounds` avant d'être rappelé par l'effet élastique. `0` = très restrictif (l'utilisateur ne peut pas du tout dépasser les bounds), `1` = très libre (il peut dépasser de 100%). Ignoré si `positionFixed` est `false`.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 10  | `map.minZoom`             | number          | `3`             | Zoom minimum                     | Empêche l'utilisateur de dézoomer trop et de voir le reste du monde. Appliqué que `positionFixed` soit activé ou non ; le défaut `3` ne vaut que sous `positionFixed` — sans lui et sans cette clé, aucun plancher n'est posé. Une valeur de 3 correspond environ à un zoom continental. Augmenter cette valeur si le territoire est petit (ex. 8 pour une ville).                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 10b | `map.target`              | string          | `"geoleaf-map"` | Identifiant du conteneur         | Identifiant (attribut `id`, sans le `#`) de l'élément HTML dans lequel GeoLeaf initialise la carte au `boot()`. Par exemple `"carte"` pour un élément `<div id="carte">`. ⚠️ Ce n'est PAS un sélecteur CSS : la valeur est résolue par `document.getElementById`, donc `"#carte"` ou `".conteneur"` ne trouvent rien. Prioritaire sur `map.id`. `GeoLeaf.mount()` monte la carte dans l'élément qu'on lui passe et ne lit pas cette clé.                                                                                                                                                                                                                                                                                                                                                                                               |
| 10c | `map.id`                  | string          | —               | Identifiant du conteneur (alias) | Alias de `map.target`, lu seulement quand `target` est absent : même valeur attendue, un identifiant d'élément sans le `#`. `map.target` est prioritaire si les deux sont définis.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 10d | `map.center`              | `[lat, lng]`    | —               | Centre initial de la carte       | Coordonnées `[latitude, longitude]` du centre de la carte au premier chargement, en WGS84. Par exemple `[46.5, 2.3]` pour centrer la France. Si `bounds` est également défini, `fitBounds()` est prioritaire et `center` est ignoré.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 10e | `map.zoom`                | number          | —               | Zoom initial                     | Niveau de zoom de la carte au premier chargement. Valeurs typiques : 5 = vue pays, 10 = agglomération, 14 = quartier, 17 = rue. Ignoré si `bounds` est défini (le zoom est alors calculé par `fitBounds()`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 10f | `map.maxZoom`             | number          | —               | Zoom maximum utilisateur         | Niveau de zoom maximum autorisé pour l'utilisateur. Au-delà, le zoom est bloqué. Complémentaire au `maxZoom` du basemap : la valeur effective est le minimum des deux. Permet de limiter la précision visible selon le contexte métier.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 10g | `map.sky`                 | object          | —               | Ciel et brouillard de la carte   | Le ciel, l'horizon et le brouillard dessinés derrière et sur une carte inclinée, pour **tous** les fonds : un fond qui déclare son propre `sky` le remplace, et `sky: false` sur un fond n'en dessine aucun (§11). Déclaré, il **remplace** le bloc `sky` que le style d'un fond peut porter, et il est reposé après chaque changement de fond — le moteur le perd à chaque reconstruction du style. Absent (et absent du fond), le style garde son propre ciel, et rien n'est écrit. Sept clés plates, toutes facultatives ; une clé absente prend la valeur du moteur. Valeurs constantes seulement : une expression de zoom est refusée par le schéma. ⚠️ Avec un ciel, le moteur (MapLibre ≥ 6.22) dessine aussi un brouillard au sol, même sans relief : `fogGroundBlend: 1` l'éteint. Rien ne se voit sur une carte à plat.      |
| 10h | `map.sky.skyColor`        | string          | —               | Couleur du ciel                  | Couleur du ciel, au format `#rrggbb` (moteur : `sky-color`). Sans elle, la valeur du moteur s'applique : `#88C6FC`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 10i | `map.sky.horizonColor`    | string          | —               | Couleur de l'horizon             | Couleur de l'horizon, au format `#rrggbb` (moteur : `horizon-color`). Sans elle, la valeur du moteur s'applique : `#ffffff`. Elle peint aussi la moitié haute du conteneur de la carte, derrière le canvas : sur un relief, la bande que le moteur laisse vide sous le ciel prend sa couleur plutôt que celle de la page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 10j | `map.sky.fogColor`        | string          | —               | Couleur du brouillard            | Couleur du brouillard, au format `#rrggbb` (moteur : `fog-color`). Sans elle, la valeur du moteur s'applique : `#ffffff`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 10k | `map.sky.fogGroundBlend`  | number          | —               | Départ du brouillard au sol      | Où commence le brouillard au sol, de `0` (dès la caméra : tout le sol est voilé) à `1` (à l'horizon : aucun brouillard au sol). Moteur : `fog-ground-blend`, `0.5` sans elle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 10l | `map.sky.horizonFogBlend` | number          | —               | Brouillard dans l'horizon        | Mélange du brouillard dans l'horizon, de `0` (aucun) à `1` (entier). Moteur : `horizon-fog-blend`, `0.8` sans elle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 10m | `map.sky.skyHorizonBlend` | number          | —               | Ciel dans l'horizon              | Mélange du ciel dans l'horizon, de `0` (aucun) à `1` (entier). Moteur : `sky-horizon-blend`, `0.8` sans elle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 10n | `map.sky.atmosphereBlend` | number          | —               | Atmosphère                       | Mélange de l'atmosphère vue de loin, de `0` (aucune) à `1` (pleine). Moteur : `atmosphere-blend`, `0.8` sans elle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

### 3.3 Section `Files`

| #   | Paramètre                | Type   | Valeur layout v2                                | Description                | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ------------------------ | ------ | ----------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11  | ~~`Files.taxonomyFile`~~ | —      | **retiré**                                      | Fichier taxonomie (retiré) | **Retiré (11/07/2026).** L'ancien fichier `config/core/taxonomy.json` et cette clé ne sont plus chargés. La taxonomie (icônes + catégories) vit désormais dans `config/plugins/taxonomy.json` (bloc `modules.taxonomy`, déclaré via `Files.modules.taxonomy`) — voir §4.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 12  | `Files.themesFile`       | string | `"config/core/themes.json"`                     | Fichier thèmes             | Chemin relatif vers le fichier JSON définissant les thèmes (presets de visibilité des couches). Chaque thème contrôle quelles couches sont visibles ou masquées quand l'utilisateur le sélectionne. Par exemple, un thème "Environnement" masquera les couches administratives et affichera les zones protégées.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 13  | `Files.layersFile`       | string | `"config/core/layers.json"`                     | Registre des couches       | Chemin relatif vers le fichier JSON qui recense toutes les couches GeoJSON disponibles dans ce profil. Ce fichier contient un tableau de références : chaque entrée pointe vers un fichier de configuration de couche individuel. C'est le point d'entrée pour le système de couches.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 13b | `Files.basemapsFile`     | string | `"config/core/basemaps.json"`                   | Fonds de carte             | Chemin relatif vers le fichier JSON listant les fonds de carte proposés. Son contenu est fusionné à la racine du profil consolidé (clé `basemaps`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 13c | `Files.uiFile`           | string | `"config/core/ui.json"`                         | Configuration UI           | Chemin relatif vers le fichier JSON de configuration de l'interface (`ui`, `layerManagerConfig` — et rien d'autre, voir §11b). Son contenu est fusionné à la racine du profil consolidé.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 13d | `Files.featuresFile`     | string | `"config/core/features.json"`                   | Features core              | Chemin relatif vers le fichier JSON des features core : `mapOptions` seul — `features.schema.json` est fermé. `mapOptions` est une liste fermée, pas un passe-plat vers le moteur ; une seule clé aujourd'hui, `mapOptions.preserveDrawingBuffer` (boolean, désactivée tant qu'elle n'est pas déclarée) : demande au moteur de conserver son tampon de dessin, ce qui permet de relire le canevas de la carte (export, capture), au prix d'un coût de rendu — conservé d'office quand le greffon d'impression est enregistré avant la création de la carte. Son contenu est fusionné à la racine du profil consolidé. _(`clusteringConfig`, `performance` et `poiConfig` n'existent plus : le schéma les refuse. `geocodingConfig` a été extrait vers le plugin `@geoleaf-plugins/geocoding` — voir `modules.geocoding`, §23bis.)_ |
| 13f | `Files.menuFile`         | string | `"config/core/menu.json"`                       | Menu de l'interface        | Chemin relatif vers le fichier JSON qui range les fonctions par onglets, dans le volet du bas et dans les réglages. Facultatif : sans lui, un menu par défaut range toutes les fonctions actives. Une faute est nommée dans la console sans bloquer la carte. Guide : `packages/core/docs/MENU_GUIDE.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 13e | `Files.modules`          | object | `{"offline": "config/plugins/offline.json", …}` | Configs plugins            | Dictionnaire id de module → chemin du fichier de configuration du plugin (Plugin Contract v1). Chaque fichier contient le bloc `modules.<id>` correspondant ; le core ne valide pas son contenu (INV-CONFIG). Les fichiers sont chargés en parallèle des sections core ; un bloc `modules.<id>` déclaré inline dans `profile.json` prime sur le fichier (deepMerge, tableaux remplacés). Le bloc ainsi obtenu se **fusionne aussi en profondeur** avec celui de la configuration d'application (`geoleaf.config.json`) : le profil surcharge clé par clé, il n'efface pas (3.20.6 ; jusqu'en 3.20.5 il remplaçait le bloc entier — un profil qui ne donnait que `position` à `branding` perdait son `enabled`).                                                                                                                    |

> 🛑 **Un chemin de `Files` reste dans le dossier du profil** (core 3.32.0). Chaque entrée de `Files`, de `Files.modules`, `bundleFile` et `searchIndexFile` est un chemin relatif au dossier du profil. Un chemin absolu, une adresse (`https://…`, `//hôte/…`), une barre oblique inverse ou un segment `..` — écrit en clair ou encodé `%2e%2e` — est refusé : le fichier n'est pas demandé, la carte se charge sans cette section, et l'événement `geoleaf:profile:failed` le signale comme un fichier absent (fatal pour `themesFile`, `layersFile`, `basemapsFile`, `uiFile`). Au build, le compilateur de bundle s'arrête sur une erreur qui nomme le profil et le chemin. Les chemins de **donnée** d'une couche (`data.url`, un style, `icons.spriteUrl`) ne sont pas concernés : ils peuvent viser un autre dossier ou un autre hôte.
>
> 🛑 **Un profil ne pose à la racine de la configuration que les clés d'un profil** (core 3.32.0) : celles de `profile.json` (§3.1 à §3.3) et celles des fichiers de section (`basemaps`, `ui`, `layerManagerConfig`, `mapOptions`). Toute autre clé racine écrite dans `profile.json` ou dans un fichier de section est **ignorée**, et la console la nomme. `data` (dont l'adresse d'où se chargent les profils), `debug`, `logging` et `profiles` se donnent à l'hôte, dans la configuration de démarrage (`geoleaf.config.json`, `GeoLeaf.mount()`), jamais dans un profil.

### 3.4 Section `ui` (interface utilisateur)

| #   | Paramètre                        | Type              | Défaut                             | Description                                   | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | -------------------------------- | ----------------- | ---------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 14  | `ui.theme`                       | string            | `"auto"`                           | Thème visuel                                  | Définit le thème graphique de l'interface utilisateur au démarrage : `"light"` (fond clair, texte sombre), `"dark"` (fond sombre, texte clair) ou `"auto"` (suit la préférence système `prefers-color-scheme`). L'utilisateur peut ensuite basculer entre les modes par la ligne « Thème clair ou sombre » des réglages, si `modules.theme-toggle.enabled` vaut `true`. Ce choix affecte les panneaux (légende, filtres, gestionnaire de couches), les popups, les notifications et tous les éléments UI — mais pas le fond de carte.                                                                                      |
| 15  | `ui.language`                    | string            | `"fr"`                             | Langue de l'interface                         | Langue des libellés de l'interface, parmi six dictionnaires : `"fr"`, `"en"`, `"es"`, `"pt"`, `"it"`, `"de"` (`"al"` est un alias de l'allemand). Un code inconnu retombe sur le français. Ordre de résolution : `?lang=` → `localStorage['gl-lang']` → `ui.language` → `"fr"`. La langue se fixe au boot, une fois le profil chargé ; la changer ensuite demande un rechargement. ⚠️ Un intégrateur qui choisit la langue par `GeoLeaf.Config.set("ui.language", …)` doit le faire dans le crochet `beforeBoot` : si l'appel a lieu avant `boot()`, la section `ui` du profil la remplace dès qu'elle déclare une langue. |
| 16  | `ui.showBaseLayerControls`       | boolean           | `true`                             | Sélecteur de fonds de carte                   | Permet à l'utilisateur de voir et utiliser un contrôle pour basculer entre les différents fonds de carte disponibles (Street, Satellite, Topographique, etc.). Quand désactivé, le fond de carte par défaut est affiché sans possibilité de changement. Utile à désactiver si l'application n'a qu'un seul basemap ou si le choix se fait via le gestionnaire de couches.                                                                                                                                                                                                                                                  |
| 17  | `ui.showLayerManager`            | boolean           | `true`                             | Gestionnaire de couches                       | Permet à l'utilisateur d'afficher ou masquer sur la carte le panneau du gestionnaire de couches. Ce panneau liste toutes les couches GeoJSON disponibles, organisées en sections, avec des checkboxes pour activer/désactiver chaque couche individuellement, des boutons pour basculer les labels, et un sélecteur de style si la couche en propose plusieurs. C'est le contrôle central pour la navigation dans les données.                                                                                                                                                                                             |
| 18  | `modules.filter.enabled`         | boolean           | `true`                             | Panneau de filtres                            | Active la capacité de filtre (barre de recherche texte, filtres par catégorie/sous-catégorie, tags, proximité GPS). **Ex-`ui.showFilterPanel`** — migré vers la capacité in-core `filter` (`modules.filter.enabled`, opt-out). Voir §12.                                                                                                                                                                                                                                                                                                                                                                                   |
| 19  | `modules.geolocation.enabled`    | boolean           | `true`                             | Géolocalisation GPS                           | Affiche un bouton de géolocalisation sur la carte. Quand l'utilisateur clique dessus, le navigateur demande l'autorisation d'accéder au GPS, puis centre la carte sur la position de l'utilisateur avec un cercle de précision. Le point suit ensuite les déplacements ; la carte, elle, ne se recentre que sur demande, par un bouton qui apparaît quand le centre de la carte s'en éloigne de plus de 50 m. Un second clic arrête la géolocalisation. Indispensable pour les applications mobiles terrain ; peut être désactivé pour les applications bureau pures.                                                      |
| 20  | `modules.coordinates.enabled`    | boolean           | `true` (souris), `false` (tactile) | Affichage coordonnées                         | Affiche dans la barre d'état la latitude et la longitude du curseur, mises à jour au survol de la carte. Utile pour les utilisateurs techniques (géomaticiens, cartographes) ; peut être désactivé pour une interface grand public. Sans valeur déclarée, l'affichage est actif à la souris et inactif sur un écran tactile ; `true` l'active partout.                                                                                                                                                                                                                                                                     |
| 21  | `modules.theme-selector.enabled` | boolean           | `false`                            | Sélecteur de thèmes                           | Offre le choix du thème de carte sous le titre, dans le bandeau : un bouton porte le nom du thème actif et ouvre la liste des thèmes, les primaires d'abord, les secondaires ensuite sous « Autres cartes ». Le bouton n'apparaît qu'à partir de deux thèmes offerts. Permet de basculer entre des contextes métier (ex. Administration, Environnement, Tourisme).                                                                                                                                                                                                                                                         |
| 22  | `modules.legend.enabled`         | boolean           | `true`                             | Légende de la carte                           | Affiche le panneau de légende sur la carte. La légende est générée automatiquement à partir des couches actives et de leurs styles : elle montre les couleurs, les hachures, les symboles et les labels de chaque entrée de légende définie dans les fichiers de style. **Ex-`ui.showLegend`** — migré vers la capacité in-core `legend` (`modules.legend.enabled`, opt-out, voir §15). Elle se met à jour dynamiquement quand l'utilisateur active/désactive des couches ou change de thème.                                                                                                                              |
| 23  | `ui.showCacheButton`             | boolean           | `false`                            | Bouton cache offline                          | Affiche un bouton permettant à l'utilisateur de gérer le cache hors-ligne (téléchargement des données et tuiles pour utilisation sans réseau). Ce bouton ouvre un volet avec les options de cache, la progression des téléchargements et les statistiques de stockage. **Requiert le plugin `@geoleaf-plugins/offline-ui`**, qui déclare le bouton : sans lui, il n'y a pas de bouton. ⚠️ Depuis le 24/08/2026, cette clé ne gouverne QUE la visibilité du bouton : elle ne coupe plus la capture de carte du module cache (`modules.offline-ui.showButton` est la clé canonique, celle-ci reste le repli).                |
| 23a | `ui.showPrint`                   | boolean           | —                                  | Bouton d'impression (alias hérité)            | Alias de `modules.print.showButton` (greffon `@geoleaf-plugins/print`, §13b) : affiche ou masque le même bouton. Lu **seulement quand `modules.print.showButton` est absente** — la clé du module gagne dès qu'elle est présente, un profil déjà migré n'est donc jamais gouverné par l'alias. L'absence des deux vaut visible. Déclaré au schéma depuis le 17/10/2026 : le cœur le lisait déjà, seuls l'outillage du dépôt et l'éditeur d'un intégrateur le disaient invalide. Pour un profil neuf, écrire la clé du module.                                                                                              |
| 23b | `ui.showMeasure`                 | boolean           | —                                  | Bouton de mesure (alias hérité)               | Alias de `modules.measure.showButton` (greffon `@geoleaf-plugins/measure`, §13c) : affiche ou masque le même bouton. Lu **seulement quand `modules.measure.showButton` est absente** — la clé du module gagne dès qu'elle est présente, un profil déjà migré n'est donc jamais gouverné par l'alias. L'absence des deux vaut visible. Déclaré au schéma depuis le 17/10/2026 : le cœur le lisait déjà, seuls l'outillage du dépôt et l'éditeur d'un intégrateur le disaient invalide. Pour un profil neuf, écrire la clé du module.                                                                                        |
| 23c | `ui.showGeocoding`               | boolean           | —                                  | Bouton de recherche d'adresses (alias hérité) | Alias de `modules.geocoding.showButton` (greffon `@geoleaf-plugins/geocoding`, §23bis) : affiche ou masque le même bouton. Lu **seulement quand `modules.geocoding.showButton` est absente** — la clé du module gagne dès qu'elle est présente, un profil déjà migré n'est donc jamais gouverné par l'alias. L'absence des deux vaut visible. Déclaré au schéma depuis le 17/10/2026 : le cœur le lisait déjà, seuls l'outillage du dépôt et l'éditeur d'un intégrateur le disaient invalide. Pour un profil neuf, écrire la clé du module.                                                                                |
| 25  | `modules.table.enabled`          | boolean           | `true`                             | Tableau de données                            | Affiche un tableau tabulaire en bas de la carte listant les entités géographiques (POI, features GeoJSON) de la couche active. L'utilisateur peut trier les colonnes, effectuer une recherche dans le tableau, et cliquer sur une ligne pour zoomer sur l'élément correspondant sur la carte. Le tableau se synchronise avec les filtres appliqués.                                                                                                                                                                                                                                                                        |
| 26  | `ui.interactiveShapes`           | boolean           | `false`                            | Cercle de précision cliquable                 | N'agit que sur le cercle de précision de la géolocalisation. Les couches se règlent par leur clé `interactiveShape` (§7.1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 26b | `ui.lineHitTolerance`            | number \| `false` | `6`                                | Bande de saisie des lignes                    | Largeur, en pixels de part et d'autre de l'axe, où un clic ou un survol atteint encore une ligne. Une bande transparente, deux fois plus large, est posée sous chaque ligne interactive : un câble tracé à 2 px s'ouvre d'un clic posé à 5 px de son axe. Ce qui est dessiné au-dessus (le point d'une autre couche, un polygone) garde le clic qui le touche. Lignes seules : un polygone se clique par son intérieur. `0` ou `false` : seul le trait dessiné se clique. Une couche peut s'en écarter par `interaction.lineHitTolerance`.                                                                                 |

> ⚠️ **Deux anciens emplacements des couches, dépréciés** : `geojsonLayers` et `geojson.layers`, écrits dans
> `profile.json`. Ils sont encore lus, et avant le fichier de couches : un profil neuf déclare ses couches dans le
> fichier nommé par `Files.layersFile`.

### 3.5 Section `performance` — une seule clé

`profile.json > performance` porte une clé, lue par l'applicateur de thèmes :

| #   | Paramètre                    | Type    | Défaut | Description              | Description longue                                                                                                                                                                                                                                                     |
| --- | ---------------------------- | ------- | ------ | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 26a | `performance.themeBatchSize` | integer | `6`    | Taille de lot des thèmes | Nombre de couches d'un thème révélées à la fois quand un thème est appliqué. Une valeur plus basse étale l'apparition des couches ; une valeur plus haute les fait apparaître ensemble. Entier supérieur ou égal à 1 — le schéma refuse `0`, un négatif, une fraction. |

⚠️ **Trois autres clés ont été décrites ici (`performance.maxConcurrentLayers`,
`performance.layerLoadDelay`, `performance.fitBoundsOnThemeChange`) : aucun code ne les lit**, et le
bloc est fermé — `npm run validate:profiles` refuse un profil qui les déclare. Vérifiable :
`grep -rn "maxConcurrentLayers\|layerLoadDelay\|fitBoundsOnThemeChange" packages/core/src` ne rend rien.

---

## 4. Taxonomie

> `Files.taxonomyFile` et `config/core/taxonomy.json` n'existent plus : la taxonomie est la capacité `modules.taxonomy`.

**Fichier :** `profiles/{id}/config/plugins/taxonomy.json` (bloc `modules.taxonomy`, déclaré via `Files.modules.taxonomy`)  
**Obligatoire :** Non — capacité **opt-out** : active tant que `modules.taxonomy.enabled` ne vaut pas `false` (§4.6)

**Les colonnes lues sur la donnée** : `taxonomies.<ref>.categoryField` (obligatoire — sans lui la
liaison est abandonnée, il n'y a aucun repli sur `categoryId`) et `subCategoryField`, surchargeables
par couche (`layers.<id>.categoryField` / `subCategoryField`). Ce sont des noms **nus**, lus sous
`properties`, **sensibles à la casse** : `subcategoryId` ne lit pas `subCategoryId`. Un nom que la
donnée de la couche ne porte pas est dit au chargement (§3.0).

### 4.1 Section `icons`

<!-- geoleaf:docs:key-prefix modules.taxonomy -->

| Paramètre            | Type    | Défaut | Description                                                                                                   |
| -------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------- |
| `icons.spriteUrl`    | string  | —      | Adresse du sprite SVG qui porte toutes les icônes du profil, en un seul fichier                               |
| `icons.symbolPrefix` | string  | `""`   | Préfixe ajouté devant un `svgId` pour trouver le symbole : `"icon-"` et `"hotel"` donnent `icon-hotel` (§4.7) |
| `icons.defaultIcon`  | string  | —      | `svgId` utilisé quand ni la catégorie ni la sous-catégorie n'ont d'icône                                      |
| `icons.iconSize`     | number  | `0.5`  | Échelle des icônes sur la carte                                                                               |
| `icons.showOnMap`    | boolean | `true` | `false` retire les icônes de la carte, pour toutes les couches                                                |

### 4.2 Section `taxonomies`

Une taxonomie porte un nom (`<ref>`), et peut servir à plusieurs couches.

| Paramètre                                             | Type   | Description                                                     |
| ----------------------------------------------------- | ------ | --------------------------------------------------------------- |
| `taxonomies.<ref>.categoryField`                      | string | Propriété de l'entité qui porte l'identifiant de catégorie      |
| `taxonomies.<ref>.subCategoryField`                   | string | Propriété de l'entité qui porte l'identifiant de sous-catégorie |
| `taxonomies.<ref>.categories.<id>`                    | object | Une catégorie ; sa clé est la valeur que porte la donnée        |
| `taxonomies.<ref>.categories.<id>.label`              | string | Nom affiché dans les filtres, les badges et la légende          |
| `taxonomies.<ref>.categories.<id>.svgId`              | string | Symbole du sprite pour cette catégorie                          |
| `taxonomies.<ref>.categories.<id>.subcategories.<id>` | object | Une sous-catégorie, avec les mêmes clés `label` et `svgId`      |

La couleur du symbole et sa pastille se règlent à côté de `svgId` : voir le §4.5.

### 4.3 Section `layers`

`layers.<couche>.use` nomme la taxonomie de la couche. `categoryField` et `subCategoryField` s'y surchargent.

### 4.4 Section `render` — icône de catégorie à côté du titre (`config/plugins/taxonomy.json` → `modules.taxonomy.render`)

Par symétrie avec `showIconsOnMap` (icônes sur la carte, §7.1), le bloc `render` de `modules.taxonomy` active l'affichage de l'**icône du POI à côté du titre** des surfaces d'info (popup, tooltip, sidepanel) — le comportement historique, rétabli. Opt-in : chaque flag vaut `false` par défaut (aucune icône tant qu'un profil ne l'active pas). L'icône affichée est celle du POI, résolue par priorité **sous-catégorie → catégorie → icône par défaut** : `showIconCategory` autorise l'icône de la catégorie, `showIconSubcategory` privilégie celle de la sous-catégorie (plus spécifique) quand elle existe. Prérequis : `modules.taxonomy.enabled`, couche liée (`modules.taxonomy.layers.<id>.use`), capacité feature-info active, et une surface qui affiche un titre.

<!-- geoleaf:docs:key-prefix modules.taxonomy -->

| #   | Paramètre                              | Type    | Description                             | Description longue                                                                             |
| --- | -------------------------------------- | ------- | --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| —   | `render.popup.showIconCategory`        | boolean | Icône catégorie dans le popup           | Autorise l'icône de la catégorie à côté du titre du popup. Défaut `false`.                     |
| —   | `render.popup.showIconSubcategory`     | boolean | Icône sous-catégorie dans le popup      | Privilégie l'icône de la sous-catégorie (au titre du popup) quand elle existe. Défaut `false`. |
| —   | `render.tooltip.showIconCategory`      | boolean | Icône catégorie dans le tooltip         | Affiche l'icône de la catégorie dans le tooltip de survol. Défaut `false`.                     |
| —   | `render.tooltip.showIconSubcategory`   | boolean | Icône sous-catégorie dans le tooltip    | Idem sous-catégorie, tooltip. Défaut `false`.                                                  |
| —   | `render.sidepanel.showIconCategory`    | boolean | Icône catégorie dans le panneau latéral | Affiche l'icône de la catégorie dans le sidepanel. Défaut `false`.                             |
| —   | `render.sidepanel.showIconSubcategory` | boolean | Icône sous-catégorie dans le sidepanel  | Idem sous-catégorie, sidepanel. Défaut `false`.                                                |

```jsonc
// config/plugins/taxonomy.json
"render": {
    "popup":     { "showIconCategory": true,  "showIconSubcategory": false },
    "tooltip":   { "showIconCategory": true,  "showIconSubcategory": false },
    "sidepanel": { "showIconCategory": true,  "showIconSubcategory": true  }
}
```

### 4.5 Le symbole du point — `iconColor`, `marker`, `colorBadges` (taxonomy v3, 14/07/2026)

> **Ce que taxonomy gère, et ce qu'elle ne gère pas.** Elle possède le **symbole** du point : l'icône, sa couleur, sa pastille, et la couleur des badges pill dans les surfaces d'info. Elle ne gère **ni la couleur de la géométrie** (remplissage de polygone, trait de polyligne, couleur métier des points) **ni la taille du point** — cela reste au `styleRules` de chaque couche.
>
> ⚠️ **`categories.{id}.colorFill` / `.colorStroke` / `.color` n'existent plus.** Elles étaient documentées comme colorant polygones et polylignes par catégorie ; en réalité elles ne peignaient rien (le module qui les lisait n'était jamais activé). Pour colorer une géométrie par attribut, utiliser les `styleRules` de la couche — `when.field` accepte n'importe quel attribut, y compris `properties.categoryId`.

**La règle de composition : taxonomy remplace le DÉFAUT.** Les `styleRules` de la couche gardent la priorité ; c'est seulement la valeur _par défaut_ du point qui devient la couleur de la catégorie. Cascade effective :

```
styleRules de la couche  >  sous-catégorie  >  catégorie  >  défaut du style de couche
```

Conséquence à connaître : si les `styleRules` d'une couche couvrent **toutes** les valeurs rencontrées (par ex. une règle par valeur de `fclass`), la branche par défaut n'est jamais atteinte et **la couleur de pastille n'y sera pas visible**. C'est le comportement voulu — le style de la couche gagne.

<!-- geoleaf:docs:key-prefix modules.taxonomy -->

| #   | Paramètre                                                                                  | Type              | Description              | Description longue                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------ | ----------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| —   | `categories.{id}.iconColor`                                                                | string            | Couleur du glyphe        | Couleur de l'icône elle-même. Absent ⇒ **blanc** (le rendu historique). Une sous-catégorie hérite de la couleur de sa catégorie si elle n'en déclare pas.                                                         |
| —   | `categories.{id}.marker`                                                                   | object \| `false` | La pastille sous l'icône | **Absent** ⇒ taxonomy ne surcharge rien, le style de la couche garde la main. **Objet** ⇒ une pastille est peinte. **`false`** ⇒ **icône nue** : ni fond ni bordure.                                              |
| —   | `categories.{id}.marker.fill`                                                              | string            | Fond de la pastille      | Couleur de remplissage du disque (`circle-color`).                                                                                                                                                                |
| —   | `categories.{id}.marker.stroke`                                                            | string            | Bordure de la pastille   | Couleur du contour (`circle-stroke-color`).                                                                                                                                                                       |
| —   | `categories.{id}.marker.strokeWidth`                                                       | number            | Épaisseur de la bordure  | En pixels (`circle-stroke-width`). `0` est une valeur valide (pastille sans bordure).                                                                                                                             |
| —   | `icons.iconSize`                                                                           | number            | Taille de l'icône        | `icon-size` MapLibre de la couche de symboles. Défaut **`0.5`**.                                                                                                                                                  |
| —   | `render.popup.colorBadges` · `render.tooltip.colorBadges` · `render.sidepanel.colorBadges` | boolean           | Colorer les badges pill  | Colore les pills catégorie / sous-catégorie de la surface aux couleurs du `marker` de la catégorie — la pill et le symbole sur la carte se lisent alors comme un même objet. Défaut `false`, surface par surface. |

> **Il n'y a délibérément pas de `marker.radius`.** Un `marker` est déclaré par **catégorie**, or une même catégorie sert plusieurs couches dont les rayons diffèrent : un rayon en taxonomie les uniformiserait toutes. La **taille** du point reste au `styleRules` / `defaultStyle` de la couche.

```jsonc
// config/plugins/taxonomy.json
"categories": {
    "CULTURES": {
        "svgId": "culture-building",
        "iconColor": "#ffffff",                 // glyphe blanc…
        "marker": {                             // …sur une pastille violette
            "fill": "#6a1b9a",
            "stroke": "#38006b",
            "strokeWidth": 2
        },
        "subcategories": {
            "MUSEE": {                          // teinte plus claire, hérite du reste
                "svgId": "culture-building",
                "marker": { "fill": "#8e24aa", "stroke": "#38006b", "strokeWidth": 2 }
            }
        }
    },
    "nature": {
        "svgId": "nature-forest",
        "iconColor": "#00695c",
        "marker": false                          // icône nue : pas de pastille
    }
},
"render": {
    "popup":     { "showIconCategory": true, "colorBadges": true },
    "sidepanel": { "showIconCategory": true, "showIconSubcategory": true, "colorBadges": true }
}
```

### 4.6 La porte `enabled` — opt-out, et totale

`modules.taxonomy.enabled` est **opt-out** : **absent ⇒ activé**. Seul un `false` explicite désactive la capacité — et il la désactive alors **entièrement** : icônes sur la carte, pastille, badges pill colorés, icônes de légende, et options de filtre par catégorie.

> ⚠️ **Changement de comportement.** Jusqu'ici cette clé était opt-in **et ne désactivait rien** : la poser à `false` n'avait aucun effet observable. Un profil qui comptait sur ce non-effet doit désormais **retirer la clé** plutôt que la mettre à `false`.

### 4.7 Piège : ne pas répéter `symbolPrefix` dans `svgId`

`symbolPrefix` est **ajouté** à `svgId` pour former l'identifiant du `<symbol>` dans le sprite. Le répéter produit un identifiant doublé qui n'existe nulle part, et l'icône disparaît **silencieusement**.

```jsonc
"icons": { "symbolPrefix": "guyane-poi-cat-" },
"categories": {
    "tourisme": {
        "svgId": "guyane-poi-cat-tourisme"   // ❌ → "guyane-poi-cat-guyane-poi-cat-tourisme"
        "svgId": "tourisme"                  // ✅ → "guyane-poi-cat-tourisme"
    }
}
```

---

## 5. Thèmes

**Fichier :** `profiles/{id}/config/core/themes.json` (chemin déclaré dans `Files.themesFile`)  
**Obligatoire :** Oui

> **Deux engagements du moteur de thèmes, garantis — ils ne sont pas des détails d'implémentation.**
>
> **① Déclarer `themes` directement dans le profil supprime toute requête HTTP.** Si le profil
> actif porte déjà un objet `themes`, GeoLeaf le lit tel quel : **aucun `fetch` n'est émis** et le
> chemin `Files.themesFile` n'est pas consulté. C'est la voie à suivre quand vos assets ne
> suivent pas la convention de chemin de GeoLeaf — **vous n'avez pas à intercepter
> `window.fetch`** pour servir `themes.json`. La garantie est contractuelle depuis la 3.1.0 :
> réintroduire une requête sur ce chemin serait une rupture majeure, pas un réglage.
>
> **② `GeoLeaf.Config.clearThemesCache(profileId?)` vide ce cache** — un profil, ou tous si
> l'argument est omis, promesses de chargement en cours comprises. Utile après avoir remplacé
> les thèmes à chaud.
>
> ```js
> GeoLeaf.Config.clearThemesCache("mon-profil");
> ```
>
> ⚠️ Ne pas confondre avec `GeoLeaf.ThemeCache`, qui est le cache IndexedDB des **données de
> couche** — un homonyme, sans rapport avec `themes.json`.

### 5.1 Section `config`

| #   | Paramètre                                      | Type    | Description                    | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ---------------------------------------------- | ------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 40  | `config.defautTheme`                           | string  | Thème par défaut               | ID du thème appliqué automatiquement au premier chargement de la carte. Ce thème détermine quelles couches sont visibles et avec quel style au démarrage. Par exemple `"defaut"` pour le thème administratif standard, ou `"tourisme"` pour afficher directement les POI touristiques. ⚠️ C'est la clé **historique** : la clé canonique est `defaultTheme`, à la racine de `themes.json`, lue en premier. Sans l'une ni l'autre — ou si elles ne nomment aucun thème de la liste —, le **premier thème** s'applique, et c'est lui qui décide des couches chargées au démarrage : un profil sans thème par défaut démarre exactement comme s'il déclarait son premier thème (core 3.10.6 ; avant, toutes les couches se chargeaient en arrière-plan et restaient visibles par-dessus le thème appliqué). |
| 41  | `config.primaryThemes.enabled`                 | boolean | Activer les thèmes primaires   | Propose les thèmes de type `"primary"` dans la liste des thèmes, en tête. `false` les retire de la liste ; ils restent applicables par `GeoLeaf.ThemeSelector.setTheme()`. Absent : `true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 42  | `config.primaryThemes.position`                | string  | Position des thèmes primaires  | Dépréciée, sans effet : aucun code ne la lit (voir l'encadré du §6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 43  | `config.secondaryThemes.enabled`               | boolean | Activer les thèmes secondaires | Propose les thèmes de type `"secondary"` dans la liste des thèmes, à la suite des primaires, sous « Autres cartes ». `false` les retire de la liste. Absent : `true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 44  | `config.secondaryThemes.placeholder`           | string  | Placeholder du dropdown        | Sans effet : le schéma accepte la clé, aucun code ne la lit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 45  | `config.secondaryThemes.showNavigationButtons` | boolean | Boutons précédent/suivant      | Sans effet : le schéma accepte la clé, aucun bouton précédent / suivant n'est dessiné. Pour parcourir les thèmes secondaires, l'application appelle `GeoLeaf.ThemeSelector.nextTheme()` et `previousTheme()`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 46  | `config.secondaryThemes.position`              | string  | Position du dropdown           | Dépréciée, sans effet : aucun code ne la lit (voir l'encadré du §6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

### 5.2 Définition d'un thème

| #   | Paramètre                   | Type            | Description                 | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | --------------------------- | --------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 47  | `themes[].id`               | string          | Identifiant unique          | ID technique du thème, utilisé en interne pour l'activer, le stocker en préférence et le référencer dans les événements. Doit être unique dans le fichier themes.json. Par exemple `"defaut"`, `"environnement"`, `"climat_janvier"`.                                                                                                                                                                                                                                                                                                                                                                       |
| 48  | `themes[].label`            | string          | Nom affiché                 | Texte visible par l'utilisateur final dans la liste des thèmes, sous le titre. Par exemple `"Administratif"`, `"Climat — Janvier"`. Doit être court et explicite.                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 49  | `themes[].type`             | string          | Type de thème               | `"primary"` = thème présenté en tête de la liste (grands contextes métier) ; `"secondary"` = thème présenté ensuite, sous « Autres cartes » (variations spécialisées). Absent : `"secondary"`.                                                                                                                                                                                                                                                                                                                                                                                                              |
| 50  | `themes[].description`      | string          | Description du thème        | Texte optionnel qui dit ce que montre le thème. L'interface ne l'affiche pas ; `GeoLeaf.ThemeSelector.getThemes()` le rend.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 51  | `themes[].icon`             | string          | Emoji ou icône              | Emoji ou nom d'icône. La liste des thèmes ne le dessine pas ; `GeoLeaf.ThemeSelector.getThemes()` le rend.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 52  | `themes[].layers[].id`      | string          | ID de la couche             | Identifiant de la couche GeoJSON concernée par ce thème. Doit correspondre à un ID défini dans `layers.json`. Chaque entrée du tableau `layers` dans un thème spécifie si cette couche est visible ou non quand le thème est activé.                                                                                                                                                                                                                                                                                                                                                                        |
| 53  | `themes[].layers[].visible` | boolean         | Visible dans ce thème       | Détermine si cette couche est affichée (`true`) ou masquée (`false`) quand l'utilisateur active ce thème. C'est le cœur du système de thèmes : chaque thème est simplement un preset de visibilité des couches. L'utilisateur peut ensuite ajuster manuellement via le gestionnaire de couches.                                                                                                                                                                                                                                                                                                             |
| 54  | `themes[].layers[].style`   | string          | Style à appliquer           | ID du style (défini dans le fichier config de la couche, section `styles.available`) à appliquer quand ce thème est activé. Permet à un même jeu de données d'être affiché différemment selon le thème. Par exemple, une couche "villes" pourrait utiliser le style "défaut" en thème administratif et le style "population" en thème démographique.                                                                                                                                                                                                                                                        |
| 54b | `themes[].view.bounds`      | `[[S,W],[N,E]]` | Emprise cadrée par le thème | Emprise sur laquelle le thème cadre la carte, écrite comme `map.bounds` : `[[latitude_sud, longitude_ouest], [latitude_nord, longitude_est]]`. Activer le thème y place la caméra, sans animation, avant que ses couches ne se chargent ; quand c'est le thème de départ, la carte démarre dessus. L'emporte sur `view.center` si les deux sont déclarés et qu'elle est exploitable ; une emprise illisible (coins inversés, latitude impossible) à côté d'un `center` et d'un `zoom` valides laisse la place à ces derniers, sans avertissement. La marge autour de l'emprise est `map.padding` du profil. |
| 54c | `themes[].view.center`      | `[lat, lng]`    | Point cadré par le thème    | Point sur lequel le thème place la carte, écrit comme `map.center`. Se lit avec `view.zoom` : un centre sans zoom n'est pas une vue, le schéma le refuse et le chargeur l'écarte en nommant le thème dans la console.                                                                                                                                                                                                                                                                                                                                                                                       |
| 54d | `themes[].view.zoom`        | number          | Zoom de la vue              | Niveau de zoom auquel la carte se place sur `view.center`. Borné, comme toute la navigation, par `map.minZoom` et `map.maxZoom`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

#### La vue d'un thème — `view`

Un thème peut dire **où** il cadre la carte, en plus de dire **quoi** il affiche. Deux écritures, celles du bloc `map` du profil : une emprise (`bounds`), ou un point avec son zoom (`center` et `zoom`).

```json
{
    "defaultTheme": "general",
    "themes": [
        {
            "id": "general",
            "label": "Général",
            "type": "primary",
            "layers": [{ "id": "communes", "visible": true }]
        },
        {
            "id": "secteur-nord",
            "label": "Secteur nord",
            "type": "primary",
            "layers": [{ "id": "communes", "visible": true }],
            "view": {
                "bounds": [
                    [43.2, 1.2],
                    [43.6, 1.6]
                ]
            }
        },
        {
            "id": "hiver",
            "label": "Hiver",
            "type": "secondary",
            "layers": [{ "id": "communes", "visible": true }],
            "view": { "center": [43.7, 1.7], "zoom": 11 }
        }
    ]
}
```

Ce que cela produit :

- **Au démarrage**, la carte s'ouvre sur la vue du thème de départ s'il en déclare une, sinon sur l'emprise du profil (`map.bounds`, ou `map.center` et `map.zoom`). Une adresse partagée qui porte une vue garde la priorité.
- **À la bascule**, activer un thème qui déclare une vue y place la caméra. Un thème **sans** vue ne déplace rien : la carte reste où l'utilisateur l'a laissée. Ici, passer de « Secteur nord » à « Général » garde la carte sur le secteur ; pour qu'un thème ramène à la vue d'ensemble, lui donner `"view": { "bounds": … }` avec l'emprise du profil.
- **Primaire ou secondaire**, la clé se lit de la même façon.
- **La limite de navigation reste celle du profil.** Sous `map.positionFixed`, la caméra ne sort pas de `map.bounds` élargie de `map.boundsMargin` : une vue de thème qui en sort y est ramenée, et le démarrage la nomme dans la console.
- **Thèmes lus après la création de la carte** (ancien `themes.json` à la racine du profil, hors du manifeste `Files`) : leurs vues ne jouent qu'à la bascule, la carte démarre sur l'emprise du profil.

Par programme, `GeoLeaf.ThemeSelector.setTheme(id, { keepView: true })` active un thème sans toucher la caméra.

---

## 6. Registre des couches

**Fichier :** `profiles/{id}/config/core/layers.json` (chemin déclaré dans `Files.layersFile`)

| #   | Paramètre           | Type   | Description             | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ------------------- | ------ | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 55  | `[].id`             | string | ID de la couche         | Identifiant unique de la couche, utilisé partout dans GeoLeaf pour la référencer : thèmes, gestionnaire de couches, filtres, légende, API JavaScript. Doit correspondre au nom du sous-dossier dans `layers/` et au `id` dans le fichier config de la couche. Par exemple `"departements"`, `"hebergements"`, `"pluviometrie_janvier"`.                                                                                                                                                                                                                                                                  |
| 56  | `[].configFile`     | string | Chemin config           | Chemin relatif (par rapport au dossier du profil) vers le fichier JSON de configuration de cette couche. Par exemple `"layers/bati/bati_config.json"`. Ce fichier contient toutes les informations nécessaires pour charger, afficher et interagir avec la couche.                                                                                                                                                                                                                                                                                                                                       |
| 57  | `[].layerManagerId` | string | Section du gestionnaire | ID de la section dans le gestionnaire de couches où cette couche sera rangée. Doit correspondre à un `id` défini dans `layerManagerConfig.sections[]`. Par exemple `"data-administration"` rangera cette couche dans la section "Administration" du gestionnaire. Permet d'organiser visuellement des dizaines de couches en groupes logiques.                                                                                                                                                                                                                                                           |
| 57a | `[].label`          | string | Libellé affiché         | Remplace le `label` du fichier de config de la couche : c'est le libellé de la couche dans le profil actif, celui qu'affiche le gestionnaire de couches. Sert à renommer une couche sans toucher à sa config. Sans `configFile`, l'entrée est elle-même la config de la couche, et son `label` est lu tel quel. ⚠️ Une entrée n'accepte que `id`, `configFile`, `layerManagerId` et `label` : `order` et `defaultVisible`, que le schéma acceptait sans qu'aucun code ne les lise, en sont retirés. L'ordre dans une section suit le `zIndex` des couches, et la visibilité au chargement suit le thème. |

### 6.2 Templates de couches (`layerTemplates[]`)

Les templates permettent de générer N couches identiques à partir d'une config de base — par exemple 12 couches climatiques mensuelles partageant le même style. Chaque instance n'a qu'à déclarer ses variantes (label, fichier de données).

| #   | Paramètre                                  | Type   | Description                        | Description longue                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------ | ------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 57b | `layerTemplates[].templateId`              | string | Identifiant du groupe de templates | ID technique du groupe. Par exemple `"pluviometrie"` pour 12 couches de pluviométrie. ⚠️ **Dépréciée, sans effet** : jamais lue par le loader — c'est une étiquette humaine, pas une clé de résolution, et aucune couche ne « référence » un template par son id. Le schéma l'accepte encore, ne l'exige plus, et la marque `deprecated`. |
| 57c | `layerTemplates[].layerManagerId`          | string | Section du gestionnaire            | ID de la section du gestionnaire de couches, appliqué à **toutes** les instances du template. ⚠️ **Il se déclare par TEMPLATE, jamais par instance** : un template ne sert donc qu'une seule section. Deux couches de sections différentes exigent deux templates.                                                                        |
| 57d | `layerTemplates[].template`                | object | Config de base partagée            | Objet de configuration partagé par toutes les instances (mêmes propriétés que dans un `{layer}_config.json`). Le schéma en déclare six : `zIndex`, `geometry`, `data`, `styles`, `table`, `clustering` — et reste permissif (`additionalProperties: true`) pour les autres.                                                               |
| 57e | `layerTemplates[].template.zIndex`         | number | Ordre d'empilement commun          | `zIndex` partagé par les instances. C'est aussi l'ordre de tri du gestionnaire de couches, décroissant. Souvent la seule différence entre deux templates voisins (`pluviometrie` 93, `temperature` 74).                                                                                                                                   |
| 57f | `layerTemplates[].template.geometry`       | string | Type de géométrie du template      | Type de géométrie commun à toutes les instances. Enum fermé côté schéma : `"point"`, `"polygon"`, `"line"`, `"multipolygon"`.                                                                                                                                                                                                             |
| 57g | `layerTemplates[].template.data.directory` | string | Répertoire des données             | Sous-répertoire des données, **relatif au dossier de l'instance**. Avec `"data"`, le fichier d'une instance se résout en `profiles/<profil>/layers/<id-instance>/data/<dataFile>`. Absent : le répertoire `data`, comme pour `data.directory` d'une couche.                                                                               |
| 57h | `layerTemplates[].template.styles`         | object | Config de styles commune           | Objet styles (même structure que dans un `{layer}_config.json`) partagé par toutes les instances. Les fichiers de style eux-mêmes restent propres à chaque instance, sous son `layers/<id>/styles/`.                                                                                                                                      |
| 57i | `layerTemplates[].template.table`          | object | Config de table commune            | Bloc `table` partagé (`enabled`, `columns`, `defaultSort`, `searchFields`).                                                                                                                                                                                                                                                               |
| 57j | `layerTemplates[].template.clustering`     | object | Config de clustering commune       | Bloc `clustering` partagé (`enabled`, `maxClusterRadius`, `disableClusteringAtZoom`).                                                                                                                                                                                                                                                     |
| 57k | `layerTemplates[].instances`               | array  | Instances générées                 | Tableau d'objets définissant chacune des couches générées. Chaque instance doit déclarer au minimum `id`, `label` et `dataFile`.                                                                                                                                                                                                          |
| 57l | `layerTemplates[].instances[].id`          | string | ID de l'instance                   | Identifiant unique de cette couche générée. Doit être unique dans tout le profil, et égal au nom de son dossier `layers/<id>/`. Par exemple `"pluviometrie_janvier"`.                                                                                                                                                                     |
| 57m | `layerTemplates[].instances[].label`       | string | Label d'affichage de l'instance    | Nom affiché dans le gestionnaire de couches. Par exemple `"Pluviométrie — Janvier"`.                                                                                                                                                                                                                                                      |
| 57n | `layerTemplates[].instances[].dataFile`    | string | Fichier de données de l'instance   | Nom du fichier de données propre à cette instance, cherché sous `template.data.directory`. Par exemple `"pluviometrie_janvier.geojson"`.                                                                                                                                                                                                  |

> ⚠️ **Clés dépréciées, sans effet.** Cinq clés sont encore acceptées par les schémas pour ne refuser aucun profil existant, mais rien ne les lit ; les schémas les marquent `deprecated` et leur description le dit : `layerTemplates[].templateId` (`layers.json`), `encoding` d'un fond (`basemaps.json` — l'encodage des tuiles d'altitude se déclare par `demEncoding`), `data.format` d'une couche (le format d'une source est déduit), `data.mappingFile` d'une couche (le fichier de correspondance se déclare une fois pour le profil, par `Files.mappingFile`, et la couche nomme son bloc par `data.mapping`) et `position` de `primaryThemes` / `secondaryThemes` (`themes.json`). Les retirer d'un profil ne change rien.

**Comment la config d'une instance est assemblée.** `expandLayerTemplates`
(`packages/core/src/kernel/config/profile-loader-helpers.ts`) produit, pour chaque instance :

```
{...template,...surcharges, id, label, data: { directory, file: dataFile } }
```

⚠️ **Trois propriétés de cet assemblage contraignent ce qu'un template peut exprimer**, et la note
qui tenait cette place jusqu'au 06/08/2026 en promettait l'inverse (« `additionalProperties: true`
permet de surcharger n'importe quel champ ») :

- **Les surcharges sont de SURFACE.** Toute clé d'instance autre que `id`/`label`/`dataFile` surcharge
  le template — mais surcharger un **objet le remplace en entier**. Une instance qui redéclare `table`
  perd le `table.enabled` du template. Il n'y a pas de fusion profonde ici, contrairement aux blocs de
  modules.
- **`data` n'est pas surchargeable du tout.** Il est **reconstruit en dernier** : seule
  `template.data.directory` survit, le nom de fichier vient de `dataFile`. **Toute autre clé sous
  `data` est perdue** — donc une couche qui a besoin de `data.vectorTiles`, `data.realtime`,
  `data.mapping`, `data.licence` ou d'une source `data.url` **ne peut pas être une instance de
  template** et doit rester une entrée directe de `layers[]`.
- **Une instance ne porte jamais de fichier de config.** Son `inlineConfig` « skips the fetch
  entirely » : un `layers/<id>/<id>_config.json` posé à côté d'elle ne serait jamais lu, et
  `scripts/check-template-layer-configs.cjs` (**TPL-CFG**) fait échouer le build s'il en trouve un.

---

## 7. Configuration d'une couche

**Fichier :** `profiles/{id}/layers/{layer_id}/{layer_id}_config.json`

### 7.1 Propriétés générales

| #   | Paramètre                      | Type              | Défaut                           | Description                             | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------ | ----------------- | -------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 58  | `id`                           | string            | —                                | Identifiant unique                      | Identifiant technique de la couche, identique à celui déclaré dans `layers.json`. Sert de clé pour toutes les opérations (activation, filtrage, thèmes, légende). Doit être en minuscules avec underscores (ex. `"villes_principales"`, `"eco_regions"`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 59  | `label`                        | string            | —                                | Nom affiché                             | Nom lisible par l'utilisateur, affiché dans le gestionnaire de couches, la légende et les popups. Par exemple `"Villes principales"`, `"Zones de conservation"`. Doit être compréhensible par un non-technicien.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 60  | `geometry`                     | string            | —                                | Type de géométrie                       | Indique la nature géométrique des features dans le GeoJSON : `"point"` (marqueurs, POI), `"polygon"` (zones, régions, bâtiments), `"polyline"` (routes, cours d'eau, itinéraires), `"fill-extrusion"` (polygones 3D extrudés, bâtiments volumiques — v2.2.0+). Détermine comment GeoLeaf rend la couche sur la carte et quels paramètres de style sont applicables. Le schéma admet aussi `"line"`, synonyme de `"polyline"`, et les formes multiples `"multipoint"`, `"multiline"`, `"multipolygon"`. `"mixed"` est réservée à une couche de tuiles vectorielles (`data.vectorTiles.tilesUrl` déclarée) dont la source-layer porte à la fois des points, des lignes et des polygones : la couche dessine alors les trois. Sur toute autre couche, `"mixed"` est refusée par `npm run validate:profiles`. |
| 61  | `zIndex`                       | number            | `0`                              | Ordre d'empilement                      | Contrôle l'ordre de superposition des couches sur la carte (0 = en dessous, 99 = au-dessus). Les couches avec un zIndex élevé sont dessinées par-dessus celles avec un zIndex bas. Par exemple, mettre les points à 90+ et les polygones à 10-50 garantit que les marqueurs ne sont jamais masqués par une zone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 62  | `interactiveShape`             | boolean           | `true`                           | Formes cliquables                       | Active les interactions utilisateur (clic, survol) sur les features de cette couche. Quand activé, un clic sur un polygone ou une ligne ouvre le popup ou le panneau latéral avec les informations de cette feature. Quand désactivé, les features sont purement décoratives : dans la liste des entités de la carte, elles sont lues en texte et ne sont pas des boutons.                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 62b | `interaction.lineHitTolerance` | number \| `false` | `ui.lineHitTolerance`, sinon `6` | Bande de saisie des lignes de la couche | Pixels de part et d'autre de l'axe où un clic ou un survol atteint encore une ligne de cette couche — prioritaire sur `ui.lineHitTolerance`. `0` ou `false` : seul le trait dessiné se clique. Sans effet sur les polygones, et ignoré quand `interactiveShape` vaut `false`. Pour une couche de tuiles vectorielles, ignoré quand `data.vectorTiles.interactive` vaut `false`.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 63  | `showIconsOnMap`               | boolean           | `false`                          | Icônes sur la carte                     | Pour les couches de type `"point"`, affiche des icônes (issues du sprite SVG de la taxonomie) à la place des marqueurs par défaut. L'icône est résolue selon les colonnes que la taxonomie déclare pour la couche (`categoryField`, `subCategoryField` — §4). Permet une carte visuellement riche avec des icônes métier distinctives.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 63b | `showInLayerManager`           | boolean           | `true`                           | Ligne au gestionnaire de couches        | `false` retire la couche du gestionnaire de couches, et de lui seul : elle se charge, suit la visibilité de son thème, garde sa légende et reste pilotable par `GeoLeaf.GeoJSON.showLayer` / `hideLayer`. Sert aux couches qu'on ne propose pas comme une case à cocher, par exemple un support d'accroche ou une couche de calcul. Une section du gestionnaire qui ne contiendrait que de telles couches n'est pas créée, sauf si `layerManagerConfig.sections` la déclare : son titre s'affiche alors sans ligne (§14). Vaut aussi pour une couche posée par `GeoLeaf.Layers.create`. Depuis 3.9.0.                                                                                                                                                                                                     |
| 63c | `defaultVisible`               | boolean           | `true`                           | Visibilité au chargement (FlatGeobuf)   | **Couches `plugin: "flatgeobuf"` seulement.** `false` charge la couche sans l'afficher. Lue par le plugin FlatGeobuf et par lui seul : sur toute autre couche la clé est refusée à la validation, la visibilité y étant décidée par les thèmes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 63d | `cluster`                      | boolean           | `false`                          | Regroupement des points (FlatGeobuf)    | **Couches `plugin: "flatgeobuf"` seulement.** `true` regroupe les points de la couche. Sur toute autre couche la clé est refusée : le regroupement s'y déclare par l'objet `clustering`, que le plugin FlatGeobuf ne lit pas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 63e | `themeable`                    | boolean           | `true`                           | Couche pilotée par les thèmes           | `false` soustrait la couche aux thèmes : appliquer un thème ne la masque pas faute de la lister, et ne change ni sa visibilité ni son style quand il la liste. Sert aux couches techniques dont aucun thème ne décide, par exemple un support de regroupement ou une couche de calcul — le plus souvent avec `showInLayerManager: false`, qui ne laisse aucune case pour la rallumer. Sa visibilité reste pilotable par `GeoLeaf.GeoJSON.showLayer` / `hideLayer`. Depuis 3.19.0.                                                                                                                                                                                                                                                                                                                         |
| 63f | `colorMap`                     | `[r, g, b, a][]`  | —                                | Table de couleurs (COG)                 | **Couches `plugin: "cog"` seulement.** Table de 256 couleurs `[r, g, b, a]`, chaque composante un entier de 0 à 255, appliquée à une image à une seule bande (un relief, une température) : la valeur la plus basse de l'image prend la première couleur, la plus haute la dernière. Absente : niveaux de gris. Même clé et même forme que l'option `colorMap` de `GeoLeaf.COG.addLayer` (§29). Une table d'une autre forme est refusée à la validation, et la couche refusée au chargement ; sur toute autre couche la clé est refusée.                                                                                                                                                                                                                                                                  |

### 7.2 Section `data`

| #   | Paramètre                         | Type      | Défaut                          | Description                      | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | --------------------------------- | --------- | ------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 64  | `data.directory`                  | string    | `"data"`                        | Répertoire des données           | Nom du sous-dossier (relatif au dossier de la couche) contenant le fichier GeoJSON. La convention est `"data"`, ce qui donne un chemin comme `layers/departements/data/departements.geojson`. Permet d'organiser clairement données et styles dans des dossiers séparés. Un chemin qui commence par `../` se lit depuis le dossier du **profil** : `../layers/pays/data` fait partager à plusieurs couches le fichier d'une autre, téléchargé une fois.                                                                                                                                                                                                                                                                                                                                                                        |
| 65  | `data.file`                       | string    | —                               | Fichier GeoJSON                  | Nom du fichier GeoJSON contenant les features de cette couche. Par exemple `"departements.geojson"`. Ce fichier doit être au format GeoJSON standard (FeatureCollection) en WGS84. C'est la donnée brute affichée sur la carte.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 65b | `data.ogcApi.url`                 | string    | —                               | URL de collection OGC            | URL de base du serveur OGC API Features. Exemple : `"https://demo.ldproxy.net/daraa"`. Mutuellement exclusif avec `data.file`. Quand ce paramètre est défini, c'est le loader OGC API qui est utilisé à la place du chargement fichier.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 65c | `data.ogcApi.collectionId`        | string    | —                               | ID de collection                 | Identifiant de la collection de features à charger (segment final de l'URL de collection). Exemple : `"AeronauticSrf"`. Requis si la collection n'est pas déjà incluse dans `data.ogcApi.url`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 65d | `data.ogcApi.bbox`                | number[4] | —                               | Emprise fixe                     | Emprise **fixe** `[ouest, sud, est, nord]` en WGS84, jointe à chaque requête (paramètre `bbox` de l'API). ⚠️ **Ce n'est pas un booléen**, et ce n'est pas l'emprise de la vue : `"bbox": true` est refusé par le schéma et fait échouer la requête. Charger ce que la vue montre est le rôle de `data.ogcApi.autoRefresh`, qui substitue alors l'emprise visible à celle-ci.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 65e | `data.ogcApi.maxFeatures`         | number    | `10000`                         | Limite de features               | Nombre maximum de features chargées, **toutes pages confondues** — à ne pas confondre avec le paramètre `limit` de la requête OGC, qui est la taille d'UNE page (défaut 1000, clé `data.ogcApi.limit`). Limite anti-DoS mémoire : une collection trop grande peut saturer le navigateur. ⚠️ Le plafond **tronque** : au-delà, la collection porte un membre `truncated` et un avertissement est affiché une fois par couche. ⚠️ Ce guide annonçait `5000` et décrivait la clé comme « le paramètre `limit` de l'API » — les deux étaient faux, corrigés par R9 sur `kernel/geojson/loader/ogc-api-loader.ts`.                                                                                                                                                                                                                  |
| 65f | `data.ogcApi.autoRefresh`         | boolean   | `false`                         | Rafraîchissement automatique     | Si `true`, la couche est rechargée automatiquement à chaque fin de déplacement (`moveend`), avec debounce 300 ms (`data.ogcApi.autoRefreshDebounce`). Chaque requête porte alors l'emprise **visible** : c'est la couche « visu dynamique », qui charge les données de la zone affichée — sans avoir à déclarer `data.ogcApi.bbox`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 66  | `data.vectorTiles.enabled`        | boolean   | `true`                          | Tuiles vectorielles              | Autorise le mode tuiles vectorielles pour cette couche au lieu du GeoJSON classique. ⚠️ **Actif dès que le bloc `data.vectorTiles` existe (`false` le coupe), mais le bloc ne suffit PAS : sans `data.vectorTiles.tilesUrl` (#66b), la couche retombe silencieusement en GeoJSON.** Les tuiles vectorielles sont pré-découpées en carreaux et chargées à la demande selon le zoom et l'emprise visible, ce qui est beaucoup plus performant pour les couches à milliers de features (réseau ferroviaire, limites administratives détaillées, cadastre). ⚠️ **La couche perd alors le filtre du panneau et la recherche locale** : aucune entité n'est en mémoire pour les juger. Ses étiquettes, elles, sont dessinées.                                                                                                        |
| 66b | `data.vectorTiles.tilesUrl`       | string    | —                               | **URL des tuiles (obligatoire)** | **La clé porteuse — sans elle, rien ne s'active.** URL **absolue** du service de tuiles : template MVT (`https://.../{z}/{x}/{y}.pbf`), fichier `.pmtiles` ou adresse `pmtiles://https://.../fichier.pmtiles`. Une archive PMTiles est lue par plages d'octets (le serveur doit honorer l'en-tête `Range`) ; sa plage de zoom et son emprise viennent de l'en-tête de l'archive, et `minZoom`, `maxNativeZoom`, `scheme` du bloc ne s'appliquent plus à la source (`minZoom` et `maxZoom` bornent toujours le dessin). Le garde `shouldUseVectorTiles()` (`capabilities/vector-tiles/vector-tiles.ts`) exige une URL absolue (`http`, `//` ou `/`) et **refuse les chemins relatifs** : un `tilesDirectory` seul pointe vers des `.pbf` qui peuvent ne pas exister, donc le module préfère le repli GeoJSON à une couche vide. |
| 66c | `data.vectorTiles.scheme`         | string    | `"xyz"`                         | Schéma de numérotation           | Convention d'indexation des tuiles : `"xyz"` (origine en haut à gauche — le standard web) ou `"tms"` (origine en bas à gauche — convention OSGeo). À aligner sur ce que sert votre tileserver, sans quoi les tuiles s'affichent inversées verticalement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 67  | `data.vectorTiles.tilesDirectory` | string    | `"tiles"`                       | Répertoire des tuiles            | Nom du sous-dossier contenant les fichiers de tuiles vectorielles pré-générés, relatif au dossier de la couche. ⚠️ **Décoratif à lui seul** : le module n'emprunte pas le chemin vector-tiles sur la foi d'un chemin relatif (cf. #66b). Utile pour documenter où vivent les tuiles générées par `scripts/generate-vector-tiles.cjs`, mais c'est `tilesUrl` qui décide.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 68  | `data.vectorTiles.layerName`      | string    | — (repli : l'`id` de la couche) | Nom de couche dans les tuiles    | Identifiant de la couche à l'intérieur du fichier de tuiles vectorielles. Un même fichier de tuiles peut contenir plusieurs couches ; ce paramètre indique laquelle extraire.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 69  | `data.vectorTiles.minZoom`        | number    | `0`                             | Zoom min des tuiles              | Niveau de zoom à partir duquel les tuiles vectorielles sont disponibles. En dessous de ce zoom, la couche n'est pas affichée. Dépend de la granularité des tuiles générées.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 70  | `data.vectorTiles.maxNativeZoom`  | number    | `14`                            | Zoom natif maximum               | Zoom maximum pour lequel des tuiles natives existent réellement. Au-delà, les tuiles du dernier niveau natif sont "sur-zoomées" (étirées) pour combler le rendu.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 71  | `data.vectorTiles.maxZoom`        | number    | —                               | Zoom maximum                     | Zoom maximum auquel la couche est affichée, même en mode sur-zoom. Au-delà de cette valeur, la couche disparaît complètement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 72  | `data.vectorTiles.interactive`    | boolean   | `true`                          | Tuiles interactives              | Permet les interactions (clic, survol) sur les features des tuiles vectorielles. Si activé, GeoLeaf écoute les clics et affiche les popups/tooltips. Si désactivé, les tuiles sont purement visuelles (meilleure performance).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 72b | `data.headers`                    | object    | —                               | En-têtes HTTP (source `dataUrl`) | En-têtes HTTP statiques ajoutés à la requête d'une source GeoJSON distante `data.dataUrl` — typiquement la négociation de contenu `{ "Accept": "application/geo+json" }` pour un endpoint PostGIS/PostgREST. Quand ce paramètre est défini, la couche est chargée sur le thread principal (le web worker ne relaie pas ces en-têtes) ; l'authentification (Bearer) reste centralisée dans le plugin Connector, qui s'ajoute par-dessus.                                                                                                                                                                                                                                                                                                                                                                                        |
| 72c | `inlineData.features`             | array     | —                               | Couche née vide                  | Clé `inlineData` à la racine du fichier de couche, **hors** du bloc `data`. Collection vide `{ "type": "FeatureCollection", "features": [] }` : la couche existe dès le démarrage, sans requête, et l'application écrit ses entités avec `GeoLeaf.Layers.setData`. **Vide seulement** — une collection qui porte des entités est refusée par le schéma : des données ne se figent pas dans un profil (`data.file` ou `dataFile` existent pour cela) ; une charge se passe à l'exécution (`GeoLeaf.Layers.create`). Depuis 3.20.3.                                                                                                                                                                                                                                                                                              |
| 72d | `data.attribution`                | string    | —                               | Crédit de la donnée              | D'où vient la donnée de la couche — producteur, jeu de données : `"© IGN France — BD TOPO"`. Tant que la couche est dessinée, l'attribution de la carte l'affiche, suivie de `data.licence` : « © IGN France — BD TOPO · Licence Ouverte 2.0 ». Vaut pour toute couche de données — GeoJSON, tuiles vectorielles (archive PMTiles comprise), raster, dont `data.raster.attribution`, s'il est donné, prend sa place. HTML nettoyé comme le crédit d'un fond : mise en forme en ligne et liens à URL sûre gardés, tout autre balisage devient du texte. Depuis 3.29.0 ; avant, seuls un fond et une couche image pouvaient créditer leur source.                                                                                                                                                                                |
| 72e | `data.licence`                    | string    | —                               | Licence de la donnée             | Licence de la donnée de la couche (`"Licence Ouverte 2.0"`, `"ODbL"`). Affichée dans l'attribution de la carte après `data.attribution`, seule si la couche ne déclare pas de crédit. Depuis 3.29.0 ; avant, la clé était acceptée par le schéma et lue par rien — un profil qui la déclarait l'affiche désormais.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

#### 7.2.1 Couche raster (`data.raster`)

Une couche dont le bloc `data` porte `raster` est une **image** — tuiles XYZ, WMS, WMTS, ou image
géoréférencée par ses quatre coins — dessinée **à son rang** (`zIndex`) parmi les couches de
données, et non sous elles comme un fond de carte. Elle a sa ligne au gestionnaire de couches,
avec un curseur d'opacité ; les thèmes l'allument et l'éteignent comme une autre ; la légende
montre l'image de `legendUrl` (ou, sur une source WMS, `"auto"` demande `GetLegendGraphic`) ; un
changement de fond la garde à sa place. Elle ne porte aucune entité : ni popup, ni filtre, ni
table, ni étiquette, et le schéma refuse à côté d'elle `styles`, `join`, `cluster`, `table` et
`write`.

Chaque clé, son défaut et le code qui la lit sont dans l'inventaire
(`docs/reference/inventaire_config_parametres.md`, famille B5, `data.raster.*`) ; le comportement,
dans [`specs/capacites/raster-layer.md`](../specs/capacites/raster-layer.md). Trois refus du schéma
portent une décision : `offline` sur une `image` (aucune tuile à préparer), `legendUrl: "auto"`
hors WMS, et `offline: true` sans `offlineBounds`.

<!-- geoleaf:docs:schema layer-config -->

```json
{
    "id": "relief_estompage",
    "label": "Relief (estompage)",
    "zIndex": 61,
    "data": {
        "raster": {
            "kind": "xyz",
            "url": "https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}",
            "opacity": 0.85,
            "blend": "multiply",
            "attribution": "Relief — Sources: Esri, …, and the GIS user community",
            "maxZoom": 13,
            "legendUrl": "profiles/mon-profil/layers/relief_estompage/legend.svg"
        }
    }
}
```

`blend` fusionne l'image avec ce qu'elle recouvre, par la propriété `raster-layer-blend` du moteur
(6.22 ou plus). Sur une image opaque, `multiply` laisse les données intactes sous le blanc et les
assombrit sous le gris, là où `normal` les couvrirait ; `screen` fait l'inverse et éclaircit. Un seul
mode par couche, qui ne varie pas avec le zoom ; sans la clé, l'image se dessine par-dessus
(`normal`). Le schéma n'accepte que les dix-sept modes de la spécification de style.

⚠️ Sur une image **noire et semi-transparente**, où seul l'alpha porte l'ombre, `multiply` rend
exactement la même image que `normal` : c'est le cas de l'estompage WMS de la Géoplateforme
(`ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW`), d'où l'ombrage opaque d'Esri dans l'exemple ci-dessus.
Un mode de fusion ne change le rendu que si l'image porte des valeurs, pas seulement une
transparence.

⚠️ Préparée hors ligne (`offline: true`), une source tuilée l'est dans l'emprise `offlineBounds`,
entre `cacheMinZoom` et `cacheMaxZoom`, à l'adresse exacte que la carte demande. Une image issue
d'un greffon (Cloud Optimized GeoTIFF) se crée par `GeoLeaf.Layers.create` avec une source
`kind: "image"` : voir le README du greffon `cog`.

### 7.3 Section `styles`

| #   | Paramètre                  | Type   | Défaut     | Description           | Description longue                                                                                                                                                                                                 |
| --- | -------------------------- | ------ | ---------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 73  | `styles.directory`         | string | `"styles"` | Répertoire des styles | Nom du sous-dossier contenant les fichiers JSON de style pour cette couche. La convention est `"styles"`, ce qui donne par exemple `layers/departements/styles/default.json`.                                      |
| 74  | `styles.default`           | string | —          | Style par défaut      | Nom du fichier de style appliqué quand la couche est activée pour la première fois. Par exemple `"defaut.json"`. Ce style est aussi utilisé quand un thème ne spécifie pas de style particulier pour cette couche. |
| 75  | `styles.available[].id`    | string | —          | ID du style           | Identifiant unique du style, référencé dans les thèmes (`themes[].layers[].style`) et dans le sélecteur de styles du gestionnaire de couches. Par exemple `"defaut"`, `"population"`, `"densite"`.                 |
| 76  | `styles.available[].label` | string | —          | Nom affiché du style  | Nom lisible affiché dans le sélecteur de style du gestionnaire de couches. Par exemple `"Défaut"`, `"Par population"`, `"Par densité"`. L'utilisateur choisit entre les styles disponibles via ce sélecteur.       |
| 77  | `styles.available[].file`  | string | —          | Fichier du style      | Nom du fichier JSON contenant la définition complète du style (couleurs, opacité, labels, légende, styleRules). Par exemple `"population.json"`.                                                                   |

### 7.4 Section `attributes` — infobulle, bulle et fiche

Une couche déclare **une** liste de champs, `attributes.fields[]`, et chaque champ dit sur quelles surfaces il se montre :
`tooltip` (au survol), `popup` (au clic) et `sidepanel` (la fiche, ouverte depuis la bulle). `attributes.titleField` nomme la
propriété qui sert de titre. Le détail des champs et de leurs widgets est au [§9](#9-configuration-popup--tooltip--sidepanel).

Les anciens blocs `tooltip`, `popup` et `sidepanel` d'une couche ne sont plus lus, et `npm run validate:profiles` les refuse.

### 7.7 Section `searchable`

Rend la couche trouvable par sa référence — par `GeoLeaf.Layers.search`, et par la barre de recherche de la carte quand `modules.geocoding.provider` liste `"layers"` (#283c). La recherche lit ce que la carte tient en mémoire, donc elle fonctionne **sans réseau** pour une couche relue depuis le stockage de l'appareil.

**Les objets des autres thèmes se trouvent aussi** (depuis 4.3.0). La construction du déployé écrit, à côté de `profile.json`, un fichier `search-index.json` qui nomme les objets de chaque couche cherchée, et le déclare par la clé `searchIndexFile`. La page le demande à la première recherche, jamais au démarrage. Un résultat d'un autre thème dit où il est (« Gares de voyageurs · Mobilités ») ; le choisir ouvre ce thème, sans sa vue propre, et cadre l'objet. Ces résultats prennent la moitié de la liste au plus, pour que les adresses restent visibles.

L'index couvre les couches lues d'un fichier du profil, GeoJSON ou FlatGeobuf, et montrées par un thème au moins. Une couche lue d'une adresse, en tuiles ou à travers un `mapping` reste dehors, et la construction la nomme dans son journal : ses objets se trouvent une fois son thème ouvert. Sans index (profil exporté par le studio ou par le MCP, fichier absent) ou sans réseau, la recherche répond avec ce que la carte tient. L'index date de la construction : un objet ajouté depuis ne se trouve qu'une fois sa couche chargée.

Accents, casse et ordre des mots sont ignorés, avec la règle du filtre texte. Choisir un résultat recentre la carte sur l'entité et la sélectionne (`GeoLeaf.Layers.reveal`) ; une entité sans `properties.id` est recentrée, pas sélectionnée. Absente, la couche n'est jamais cherchée. Depuis 3.10.0.

> ℹ️ La clé est `searchable`, et non `search` : l'ancien bloc `search` a été retiré du schéma, et une couche qui le porterait est refusée à la validation.

| #   | Paramètre              | Type     | Défaut | Description                       | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ---------------------- | -------- | ------ | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 96b | `searchable.fields`    | string[] | —      | Champs cherchés                   | Noms des propriétés cherchées en plus de l'identifiant de l'entité, nus (`"ref"`) ou pointés (`"properties.ref"`) ; au moins un, obligatoire dès que le bloc est déclaré. Le premier champ non vide est ce qu'affiche un résultat. Ordre des résultats : identifiant exact, puis valeur exacte, puis identifiant ou valeur qui commencent par la saisie, puis tous les mots trouvés, puis les mêmes sans ceux du libellé de la couche (« gare de Rennes » trouve « Rennes » dans « Gares de voyageurs »). |
| 96c | `searchable.otherMaps` | boolean  | `true` | Cherchée depuis les autres thèmes | `false` laisse la couche hors de l'index écrit à la construction : ses objets ne se trouvent que sur un thème qui la montre. Pour une couche dont les objets n'ont pas de nom propre. Depuis 4.3.0.                                                                                                                                                                                                                                                                                                       |

### 7.8 Section `table`

> ℹ️ Ce bloc `table` **par couche** est **conservé sur la couche** (`layer-config.schema.json` inchangé). Il est désormais lu par le plugin MIT `@geoleaf-plugins/table` (le tableau de données a été extrait du core). Seule la configuration **globale** a migré vers `modules.table` (voir §13).

| #    | Paramètre                  | Type     | Description              | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---- | -------------------------- | -------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 99   | `table.enabled`            | boolean  | Afficher dans le tableau | Active l'affichage des features de cette couche dans le tableau de données. Quand activé et que l'utilisateur ouvre le tableau, les features de cette couche apparaissent en lignes avec les colonnes définies ci-dessous. Quand désactivé, cette couche est absente du tableau même si le tableau global est activé.                                                                                                                                                                |
| 100  | `table.columns[].field`    | string   | Propriété de la colonne  | Chemin vers la propriété GeoJSON affichée dans cette colonne du tableau. Par exemple `"name"` affichera le nom de chaque feature dans cette colonne. Supporte la dot notation pour les propriétés imbriquées.                                                                                                                                                                                                                                                                        |
| 101  | `table.columns[].label`    | string   | En-tête de colonne       | Texte affiché dans l'en-tête de la colonne du tableau. Par exemple `"Nom"`, `"Province"`, `"Population"`. Doit être court et explicite pour que le tableau reste lisible.                                                                                                                                                                                                                                                                                                            |
| 102  | `table.columns[].sortable` | boolean  | Colonne triable          | Permet à l'utilisateur de cliquer sur l'en-tête de cette colonne pour trier le tableau par ordre croissant ou décroissant sur cette colonne. Le tri est local et instantané. Utile pour les colonnes numériques (population, note) ou alphabétiques (nom).                                                                                                                                                                                                                           |
| 103  | `table.columns[].width`    | string   | Largeur de la colonne    | Définit la largeur de cette colonne en pourcentage (`"40%"`) ou en pixels (`"200px"`). Permet de donner plus de place aux colonnes avec du contenu long (noms) et moins aux colonnes courtes (codes, rangs).                                                                                                                                                                                                                                                                         |
| 103b | `table.columns[].type`     | string   | Format de la cellule     | `"number"` affiche le nombre dans la langue active (séparateur de milliers : `17 541 141`), `"date"` une date locale, que la valeur soit une chaîne ISO ou des millisecondes depuis l'époque (`1796008061480`). Le type pilote aussi le tri : une colonne `"number"` trie en nombres des valeurs que la source range en chaînes (`"15"` avant `"118"`). Sans `type`, la valeur s'affiche telle quelle et se trie en texte, sauf entre deux nombres. `"string"` le dit explicitement. |
| 104  | `table.searchFields`       | string[] | Champs de recherche      | Liste des propriétés GeoJSON utilisées pour la recherche dans le tableau. Quand l'utilisateur tape dans le champ de recherche du tableau, seules ces propriétés sont interrogées. Par exemple `["name", "province"]` permet de chercher par nom ou par province.                                                                                                                                                                                                                     |
| 105  | `table.defaultSort.field`  | string   | Tri par défaut           | Propriété GeoJSON utilisée pour le tri initial du tableau au chargement. Par exemple `"name"` pour un tri alphabétique par nom, `"rang"` pour un tri par rang.                                                                                                                                                                                                                                                                                                                       |
| 106  | `table.defaultSort.order`  | string   | Ordre de tri             | Ordre du tri initial : `"asc"` (A→Z, 1→99) ou `"desc"` (Z→A, 99→1). Par exemple `"asc"` avec le champ `"name"` affichera les features triées de A à Z.                                                                                                                                                                                                                                                                                                                               |

### 7.9 Section `clustering`

| #   | Paramètre                            | Type    | Description           | Description longue                                                                                                                                                                                                                                                                                                                                       |
| --- | ------------------------------------ | ------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 107 | `clustering.enabled`                 | boolean | Clustering par couche | Active le regroupement des marqueurs pour cette couche spécifique. Quand deux marqueurs sont trop proches l'un de l'autre au niveau de zoom actuel, ils sont fusionnés en un cluster avec un compteur. Le cluster se "déplie" quand l'utilisateur zoome suffisamment. Essentiel pour les couches avec des centaines de POI pour maintenir la lisibilité. |
| 108 | `clustering.maxClusterRadius`        | number  | Rayon de clustering   | Distance en pixels en deçà de laquelle deux marqueurs sont regroupés dans le même cluster. Une valeur élevée (ex. 120) regroupe plus agressivement, une valeur basse (ex. 40) laisse plus de marqueurs individuels. La valeur optimale dépend de la densité des données et de la taille de la carte.                                                     |
| 109 | `clustering.disableClusteringAtZoom` | number  | Zoom de désactivation | Niveau de zoom à partir duquel le clustering est désactivé et tous les marqueurs sont affichés individuellement. Par exemple `18` signifie qu'au zoom maximum (niveau rue), chaque marqueur est visible. Cela garantit que l'utilisateur peut toujours accéder à chaque POI individuellement en zoomant suffisamment.                                    |

### 7.10 Section `labels`

Les libellés d'une couche se déclarent d'ordinaire dans son fichier de style (§8.4). Ils peuvent
aussi se déclarer **sur la couche elle-même**, par un bloc `labels` : même objet, mêmes clés, même
sens que le `label` d'un style.

```json
{
    "id": "parcels",
    "styles": { "default": "defaut.json" },
    "labels": { "enabled": true, "field": "name", "visibleByDefault": true }
}
```

| #    | Paramètre | Type   | Description           | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---- | --------- | ------ | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 109a | `labels`  | object | Libellés de la couche | Mêmes clés que le `label` d'un style (§8.4) : `enabled` (requis), `field`, `visibleByDefault`, `font`, `color`, `opacity`, `buffer`, `offset`. **Un style qui porte son propre objet `label` reste prioritaire** ; ce bloc s'applique sinon — y compris quand `styles.default` pointe un fichier absent et que la couche s'affiche en style neutre. `visibleByDefault` vaut `false` par défaut, comme dans un style : les libellés existent, et le bouton du gestionnaire de couches les affiche. |

> ⚠️ **Avant 3.7.0, ce bloc ne faisait que déclencher l'initialisation des libellés**, puis n'était
> lu par personne : une couche sans style n'affichait rien, et son bouton de libellés restait
> grisé. L'échelle des libellés (`labelScale`, §8.3) reste une clé de style.

### 7.11 Section `join` — jointure attributaire

> **Prérequis :** capacité in-core `join`, embarquée par le bundle complet. Sans elle, la couche se
> dessine sans les valeurs jointes et la console dit pourquoi.

Joint une **table sans géométrie** (CSV ou JSON) aux entités de la couche par un code partagé —
code de commune, de région, de pays. La table est lue au chargement de la couche ; les champs
joints se lisent ensuite comme des propriétés natives. Le bloc est **fermé** : une clé inconnue est
une erreur de schéma, jamais une option ignorée.

```json
{
    "id": "chomage-departements",
    "data": { "dataUrl": "https://exemple.tld/departements.geojson" },
    "join": {
        "table": { "url": "https://exemple.tld/chomage.csv", "format": "csv", "delimiter": ";" },
        "on": { "feature": "code_insee", "table": "GEO" },
        "where": { "MESURE": "TAUX", "PERIODE": "2024" },
        "keys": { "table": { "stripPrefix": ["2025-DEP-"] } },
        "fields": {
            "taux_chomage": { "column": "VALEUR", "type": "number", "kind": "rate" }
        }
    }
}
```

| Paramètre     | Rôle                                                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `join.table`  | **Où et comment lire** : `url` (`https:`, ou chemin relatif lu depuis le dossier du profil ; lue sans identifiants), `format` (`csv` ou `json`), `delimiter`, `itemsPath`, `decimal`, plafonds `limits` |
| `join.on`     | **Quoi relier** : la propriété des entités (`feature`) et la colonne de la table (`table`) qui portent le code                                                                                          |
| `join.where`  | **Quelles lignes garder**, par égalité sur des colonnes de dimension, avant la jointure. Indispensable pour une table longue (une ligne par territoire, mesure et période)                              |
| `join.keys`   | **Comment rapprocher les formes de code**, par côté : `stripPrefix`, `padStart`, `case`, `unwrap`, `ignore`. Seuls les espaces en tête et en fin sont retirés sans déclaration                          |
| `join.fields` | **Quoi ajouter** : nom du champ (celui du profil, jamais l'en-tête de la source) → `column`, `type` (`number` ou `string`), `kind` (`rate` ou `count`)                                                  |
| `join.recode` | **Codes d'un autre millésime** : une table de correspondance (`table`, `from`, `to`) qui réécrit les codes d'un côté (`apply` : `feature` par défaut, ou `table`) — voir plus bas                       |

Chaque clé, son type et son défaut : inventaire des paramètres (`join.*`).

**Le rapport de jointure.** Chaque jointure émet `geoleaf:join:report` et l'écrit dans la console ;
`GeoLeaf.Join.getReport(id)` rend le dernier. Il dit les entités jointes, les entités sans ligne,
les lignes sans entité, les clés en double et les cellules illisibles, avec un statut `complete`,
`partial`, `empty` ou `table-unavailable`. Il ne se désactive pas.

> ⚠️ **Une clé reste une chaîne.** `01001` ne devient jamais `1001` ; un code dont un tableur a
> retiré le zéro de tête ne se joint pas tant que `keys.table.padStart` ne le restaure pas — le
> rapport le dit `empty` et cite des clés des deux côtés.
>
> ⚠️ **Une clé en double est refusée, jamais choisie.** Plusieurs lignes retenues pour un même
> code : aucune n'est jointe, et le rapport liste la clé. Une table longue se sélectionne par
> `where`.
>
> ⚠️ **Une table illisible ne bloque pas la couche** : les contours se dessinent, chaque champ joint
> vaut `null`, et le rapport nomme la cause (`url`, `network`, `http-status`, `format`,
> `missing-columns`, `limit`). Une source sans en-tête CORS se lit comme une panne réseau : le
> navigateur ne permet pas de les distinguer.

#### Codes d'un autre millésime — `join.recode`

Une commune fusionnée, un code renuméroté : les contours d'une année et la table d'une autre ne
portent plus les mêmes codes, et le rapport le dit `partial` — ou `empty` quand toute la
nomenclature a changé. `join.recode` déclare une **table de correspondance**, fournie par
l'intégrateur et lue comme la table (mêmes clés que `join.table`, sauf `decimal`) : chaque ligne
réécrit un code de la colonne `from` en celui de la colonne `to`.

```json
{
    "id": "population-communes",
    "data": { "dataUrl": "https://exemple.tld/communes-2024.geojson" },
    "join": {
        "table": { "url": "https://exemple.tld/population-2026.csv", "format": "csv" },
        "on": { "feature": "code", "table": "CODE" },
        "fields": {
            "taux_croissance": { "column": "CROISSANCE", "type": "number", "kind": "rate" }
        },
        "recode": {
            "table": { "url": "https://exemple.tld/passage-2024-2026.csv", "format": "csv" },
            "from": "CODE_2024",
            "to": "CODE_2026",
            "apply": "feature"
        }
    }
}
```

- **Un seul côté est réécrit**, après la normalisation des clés (`join.keys`) : `feature` (par
  défaut) quand les contours portent les anciens codes, `table` quand c'est la table. Un code de
  `from` se normalise par la règle du côté réécrit, un code de `to` par celle de l'autre côté.
- **Correspondance exacte**, jamais de motif. Une ligne dont les deux codes sont égaux ne réécrit
  rien : une table de passage publiée liste ainsi tous les codes inchangés.
- **Ce qui ferait deviner est refusé et listé** (`recode.refused`), jamais appliqué : un code
  associé à deux cibles différentes (une scission), une cible elle-même réécrite (une chaîne, un
  cycle).
- **Le rapport porte un bloc `recode`** : `status` (`applied` ou `unavailable`), `cause`,
  `rowsRead`, `recoded` (clés réécrites), `notInTable` (clés que la table ne nomme nulle part —
  normal si elle ne liste que les codes changés), `refused`, `sharedRows`.

> ⚠️ **Une fusion côté `feature` copie les valeurs.** Chaque ancien contour reçoit la ligne du
> territoire fusionné : un taux reste juste, un **effectif est compté autant de fois** qu'il y a
> d'anciens contours. Le rapport compte ces entités (`recode.sharedRows`). Côté `table`, les
> anciennes lignes se rejoignent en doublons, refusés : rien n'est joint pour ce territoire, et le
> rapport le dit.
>
> ⚠️ **Une table de correspondance illisible n'arrête pas la jointure** : aucune clé n'est
> réécrite, la jointure se fait sur les codes tels quels, et le rapport le dit
> (`recode.status: "unavailable"`, `recode.cause`) — en avertissement, même si tout s'est joint.
> Une couche `offline.enabled` range les deux tables au rapatriement.

#### Première carte jointe, pas à pas

Deux profils de démonstration font ce parcours, et leurs fichiers servent de modèle :
`profiles/monde/` sur les pays (couche `pays_esperance_vie` : table longue lue pour une année par
`where`, codes `OWID_` retirés par `keys`, classes calculées) et `profiles/metropole/` sur les
départements (table large, une colonne par mesure). Sources et licences :
`profiles/monde/LICENSE-DATA.md` et `profiles/metropole/LICENSE-DATA.md`.

1. **Les contours.** Une couche de polygones ordinaire (§7.2), qui porte le code de territoire
   dans une propriété : `code_insee`, `ADM0_A3`… Vérifier le nom exact de la propriété dans le
   fichier, et la **forme** de ses valeurs (`"01"` ou `"1"`, `"2A"`).
2. **La table.** Un CSV ou un JSON (tableau d'objets plats) qui porte le même code dans une
   colonne. Ouvrir le fichier, noter le séparateur (`;` pour la plupart des exports français) et
   les colonnes : celle du code, celles des dimensions (mesure, année), celle de la valeur.
3. **`join.table`.** `url`, `format`, `delimiter`. ⚠️ Un chemin relatif se lit **depuis le dossier
   du profil**, pas depuis le dossier de la couche comme `data.directory` : une table rangée dans
   le profil s'écrit `layers/<couche>/data/<fichier>.csv`, et le profil garde ses tables quand il
   est servi sous un autre chemin. L'écriture d'avant, `profiles/<ce profil>/layers/…`, se lit au
   même endroit ; celle qui nomme un autre dossier reste lue depuis la page.
4. **`join.on`.** `feature` = la propriété des contours, `table` = la colonne de la table.
5. **`join.where`.** Une table statistique est presque toujours **longue** : une ligne par
   territoire, mais aussi par mesure et par année. Retenir une valeur par colonne de dimension
   (`{ "year": "2023" }`), sinon chaque code est un doublon, refusé.
6. **`join.keys`**, seulement si les deux formes de code diffèrent : préfixe (`stripPrefix`), zéro
   de tête perdu (`padStart`), casse, valeur en tableau (`unwrap`), sentinelle (`ignore`).
7. **`join.fields`.** Nommer le champ ajouté (le nom que le style et les fiches liront), sa
   colonne, `type: "number"`, et `kind` : `rate` pour un taux, `count` pour un effectif.
8. **Le style.** Un bloc `classes` sur ce champ (§8.11), puis un champ d'attribut pour la fiche,
   avec `display.emptyText` pour dire « pas de donnée » plutôt que rien (§9), et
   `display.presentation.label: true` pour que la fiche dise ce que mesure la valeur.
9. **Lire le rapport**, dans la console ou par `GeoLeaf.Join.getReport("<couche>")`. `partial` est
   normal quand la table ou les contours couvrent plus que l'autre (agrégats, outre-mer) : lire
   les échantillons des deux côtés. `empty` veut presque toujours dire deux formes de code
   différentes : comparer `featuresWithoutRow.sample` et `rowsWithoutFeature.sample`. Si ce sont
   deux millésimes de codes, et non deux formes, c'est `join.recode` qui les rapproche.

> ⚠️ **Lire une source en direct** (`"url": "https://…"`) suppose qu'elle envoie l'en-tête CORS
> `Access-Control-Allow-Origin` : sans lui, le navigateur refuse la lecture et le rapport dit
> `network`. Une vitrine qui part chez un tiers gagne à ranger un **instantané daté** de la table
> dans son profil, comme le font les profils de démonstration.

---

## 8. Configuration d'un style

**Fichier :** `profiles/{id}/layers/{layer}/styles/{style}.json`

### 8.1 Métadonnées

| #   | Paramètre     | Type   | Description          | Description longue                                                                                                                                                                                                                        |
| --- | ------------- | ------ | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 110 | `id`          | string | Identifiant du style | ID technique utilisé pour référencer ce style dans les thèmes et le sélecteur de styles. Doit correspondre au `id` déclaré dans `styles.available[]` du fichier config de la couche. Par exemple `"defaut"`, `"population"`, `"densite"`. |
| 111 | `label`       | string | Nom affiché          | Nom lisible affiché dans le sélecteur de styles du gestionnaire de couches. Par exemple `"Défaut"`, `"Par population"`. Permet à l'utilisateur de comprendre ce que représente visuellement ce style.                                     |
| 112 | `description` | string | Description du style | Texte descriptif expliquant les choix de représentation de ce style. Par exemple `"Coloration des départements selon la population recensée en 2022"`. Principalement à usage documentaire.                                               |

### 8.2 Échelle de la couche

> **⚠️ L'unité est le DÉNOMINATEUR D'ÉCHELLE, pas le niveau de zoom MapLibre.**
> `scaleConfig` attend le `X` de `1:X` — le même nombre que celui affiché par l'échelle
> numérique du contrôle `scale`. **Écrire `6` ou `18` (des niveaux de zoom) masque la
> couche à tous les zooms** : `1:6` demanderait un zoom d'environ 27, que MapLibre
> n'atteint jamais (plafond 24). Depuis la v3.1.0 le validateur **rejette** toute valeur
> `<= 24`, avec un message explicite.
>
> **Contre-intuitif mais logique :** `minScale` est le **plus grand** des deux nombres.
> Le « min » désigne la vue la plus _large_ (le zoom le plus faible) — or un dénominateur
> **augmente** quand on dézoome. `{ "minScale": 4611074, "maxScale": 1126 }` se lit donc :
> « visible entre 1:4 611 074 (vue région) et 1:1 126 (vue rue) ».
>
> **Repères de conversion** (l'échelle dépend de la latitude — ici ~4°N) :
> zoom 5 ≈ 1:9 222 148 · zoom 6 ≈ 1:4 611 074 · zoom 10 ≈ 1:288 192 · zoom 13 ≈ 1:36 024 ·
> zoom 18 ≈ 1:1 126 · zoom 20 ≈ 1:281. Formule : `1:X = 295 829 355 × cos(latitude) / 2^zoom`
> (tuiles de 512 px de MapLibre ; jusqu'en 3.20.5 GeoLeaf comptait le double — diviser par deux
> les seuils écrits avant).

| #   | Paramètre              | Type        | Description                 | Description longue                                                                                                                                                                                                                                                                                                                                   |
| --- | ---------------------- | ----------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 113 | `scaleConfig.minScale` | number/null | Vue la plus large autorisée | Dénominateur au-delà duquel la couche est masquée parce qu'on a **trop dézoomé** — c'est le **plus grand** des deux nombres. Ex. `9222148` : la couche disparaît dès qu'on dézoome au-delà de 1:9 222 148. `null` ou `0` = pas de limite. Sert à masquer les couches détaillées en vue globale (ex. masquer les villes en zoom continental).         |
| 114 | `scaleConfig.maxScale` | number/null | Vue la plus rapprochée      | Dénominateur en deçà duquel la couche est masquée parce qu'on a **trop zoomé** — c'est le **plus petit** des deux nombres. Ex. `2252` : la couche disparaît dès qu'on zoome en deçà de 1:2 252. `null` ou `0` = pas de limite. Sert à masquer les couches à petite échelle en vue rue (ex. masquer les frontières de pays).                          |
| —   | ~~`layerScale.*`~~     | —           | **Supprimé en v3.0.0 (S3)** | Remplacé par `zoomConfig`, lui-même **remplacé par `scaleConfig` en v3.1.0** (le nom `minZoom`/`maxZoom` annonçait des niveaux de zoom alors que le moteur lisait des dénominateurs — 18 couches en ont été masquées ~3 mois). Les valeurs de `layerScale`/`zoomConfig` en dénominateur se reprennent **telles quelles** sous `minScale`/`maxScale`. |

La fenêtre appartient au **style**, pas à la couche : changer de style (thème, sélecteur de style)
applique aussitôt celle du nouveau style, et un style sans `scaleConfig` n'en impose aucune. Seul
`GeoLeaf.GeoJSON.setLayerStyle`, qui reçoit un style aplati, laisse la fenêtre en place.

### 8.3 Échelle des labels

| #   | Paramètre             | Type        | Description            | Description longue                                                                                                                                                                                                                                                                                                                                                                    |
| --- | --------------------- | ----------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 115 | `labelScale.minScale` | number/null | Échelle min des labels | Même logique et **même unité** que `scaleConfig.minScale` (dénominateur d'échelle, garde `<= 24` incluse), mais appliquée uniquement aux labels (libellés texte) de la couche. Typiquement plus restrictive que l'échelle de la couche : la couche est visible mais les labels n'apparaissent qu'à un certain niveau de zoom. Évite la surcharge visuelle avec trop de texte affiché. |
| 116 | `labelScale.maxScale` | number/null | Échelle max des labels | Même logique que `scaleConfig.maxScale` pour les labels. Permet de masquer les labels quand l'utilisateur est trop dézoomé (les textes seraient illisibles ou se chevaucheraient).                                                                                                                                                                                                    |

### 8.4 Configuration des labels

> **⚠️ `label.offset.placement` nomme le côté où l'on VOIT l'étiquette, pas l'ancre MapLibre.**
> Les deux vocabulaires sont opposés : dans MapLibre, `text-anchor: "top"` colle le _haut du
> texte_ au point, donc le texte descend. Le paramètre décrit ici est le côté du **label** —
> `"top"` met bien l'étiquette au-dessus de l'entité. La conversion est faite par le moteur de
> rendu, il n'y a rien à inverser dans le profil.

| #    | Paramètre                 | Type    | Défaut      | Description                      | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---- | ------------------------- | ------- | ----------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 117  | `label.enabled`           | boolean | —           | Activer les labels               | Active la possibilité d'afficher des labels (textes flottants) sur les features de cette couche. Quand activé, un bouton apparaît dans le gestionnaire de couches permettant à l'utilisateur d'activer/désactiver les labels. Quand désactivé, aucun label ne peut être affiché pour cette couche, quelle que soit l'action de l'utilisateur.                                                                                                                                                                                                                                                                                                               |
| 118  | `label.visibleByDefault`  | boolean | `false`     | Visibles au chargement           | Détermine si les labels sont affichés immédiatement quand la couche est activée (`true`) ou si l'utilisateur doit cliquer sur le bouton de labels dans le gestionnaire de couches pour les voir (`false`). Posée, la clé **l'emporte** sur la demande d'un greffon (les numéros d'étapes de `routing`). **Absente**, la couche se comporte comme avec `false` — labels cachés jusqu'au bouton —, sauf si un appelant les demande (`enableLabels(id, cfg, true)`) : c'est alors lui qui décide. `false` est recommandé pour éviter de surcharger la carte par défaut ; un style dont un greffon affiche les labels ne pose pas la clé.                       |
| 119  | `label.field`             | string  | —           | Propriété affichée               | Nom de la propriété GeoJSON dont la valeur sera affichée comme texte du label. Par exemple `"ville"` affichera le nom de chaque ville, `"NAM"` affichera le nom d'un département. Supporte un seul champ ; pour des labels composites, utiliser un template (si pris en charge).                                                                                                                                                                                                                                                                                                                                                                            |
| 121  | `label.font.sizePt`       | number  | —           | Taille de police                 | Seule clé de `font` : la police elle-même (famille, graisse, italique) vient du style de carte chargé, pas du profil. Taille du texte des labels en points typographiques. Une taille de 8-10 est adaptée aux labels cartographiques standard. Des valeurs plus grandes (12-14) peuvent être utilisées pour les titres de villes importantes.                                                                                                                                                                                                                                                                                                               |
| 125  | `label.color`             | string  | `"#000000"` | Couleur du texte                 | Couleur du texte des labels au format hexadécimal (ex. `"#333333"` pour un gris foncé, `"#0055aa"` pour un bleu). Doit contraster avec le fond de carte pour rester lisible.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 126  | `label.opacity`           | number  | `1`         | Opacité du texte                 | Opacité des labels (0 = invisible, 1 = opaque). Une légère transparence (0.8) peut adoucir le rendu et éviter que les labels masquent les éléments en dessous.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 127  | `label.buffer.enabled`    | boolean | `false`     | Halo autour du texte             | Active un halo (contour lumineux) autour du texte des labels pour améliorer la lisibilité sur des fonds chargés. Le halo crée un effet de bordure claire ou sombre autour de chaque lettre, garantissant que le texte reste lisible même sur un fond de couleur variable (photo satellite, polygones colorés). Fortement recommandé.                                                                                                                                                                                                                                                                                                                        |
| 128  | `label.buffer.color`      | string  | `"#ffffff"` | Couleur du halo                  | Couleur du halo autour du texte. Typiquement blanc (`"#ffffff"`) pour un texte sombre ou noir (`"#000000"`) pour un texte clair. Le contraste halo/texte est la clé de la lisibilité des labels.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 130  | `label.buffer.sizePx`     | number  | `2`         | Épaisseur du halo                | Taille du halo en pixels autour du texte. 2 à 4 pixels suffisent généralement. Un halo trop épais devient visuellement lourd.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 132  | `label.offset.distancePx` | number  | `12`        | Écart entre l'entité et le label | Distance en pixels entre l'entité et le **bord le plus proche de la boîte de texte** — c'est donc l'espace blanc réellement visible, pas une distance à son centre. Ignorée quand `placement` vaut `center`. Ordre de grandeur utile : le rayon du marqueur plus 3 px, ou la moitié de la hauteur affichée de l'icône (une icône de 64 px rendue à `icon-size` 0.5 occupe 32 px, donc environ 16 px de demi-hauteur). En dessous d'environ un tiers de la taille du texte, la correction typographique appliquée par le moteur annule le décalage : l'étiquette se recolle à l'entité au lieu de s'en écarter.                                              |
| 132a | `label.offset.placement`  | string  | `"center"`  | Côté où se pose le label         | Côté sur lequel l'étiquette est dessinée par rapport à l'entité. Neuf valeurs : `center` (défaut, comportement historique — le texte se pose sur l'entité), les quatre cardinales `top`, `bottom`, `left`, `right`, et les quatre diagonales `top-left`, `top-right`, `bottom-left`, `bottom-right`. Les diagonales écartent d'autant sur les deux axes que les cardinales sur un seul : la distance est mesurée de la même façon dans les huit directions. Tant que la valeur est `center`, ou que `distancePx` vaut 0, **aucune propriété de placement n'est envoyée au moteur** — le rendu est strictement celui d'avant l'introduction de ce paramètre. |
| 132b | `label.maxPitch`          | number  | —           | Inclinaison max des labels       | Inclinaison de la carte, en degrés (0 à 85), au-delà de laquelle les labels de la couche s'effacent : en vue rasante, des textes posés à plat se chevauchent et masquent le relief. Le moteur évalue la condition à chaque placement (moteur 6.22 ou plus). Absent : labels à toute inclinaison. À ne pas confondre avec `map.maxPitch`, qui borne l'inclinaison de la caméra elle-même. Valable aussi dans le bloc `labels` d'une configuration de couche. Ajouté en 3.28.0.                                                                                                                                                                               |

### 8.5 Style visuel — points, lignes et polygones

Le style est **plat** : ses clés sont directement sous `style`. Un objet imbriqué (`style.fill`, `style.stroke`) est refusé
par le schéma.

| #   | Paramètre           | Type           | Description                                                                                                                              |
| --- | ------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 133 | `style.shape`       | string         | Forme du point : `"circle"` seulement. Aucun code ne lit la clé                                                                          |
| 134 | `style.radius`      | number         | Rayon du point, en pixels                                                                                                                |
| 135 | `style.fillColor`   | string         | Couleur de remplissage d'un point ou d'un polygone, au format hexadécimal. Ignorée pour une ligne                                        |
| 136 | `style.fillOpacity` | number         | Opacité du remplissage, de 0 à 1. Entre 0,2 et 0,5, le fond de carte reste lisible sous un polygone                                      |
| 137 | `style.color`       | string         | Couleur du contour, ou de la ligne                                                                                                       |
| 138 | `style.opacity`     | number         | Opacité du contour ou de la ligne, de 0 à 1                                                                                              |
| 139 | `style.weight`      | number         | Épaisseur du contour ou de la ligne, en pixels                                                                                           |
| 145 | `style.dashArray`   | string \| null | Motif de tirets : longueurs pleines et vides, comptées en **largeurs de trait** et non en pixels. `"4 2"` ; absent, le trait est continu |
| —   | `style.lineCap`     | string         | Bout des lignes : `"butt"`, `"round"` ou `"square"`                                                                                      |
| —   | `style.lineJoin`    | string         | Angle des lignes : `"bevel"`, `"miter"` ou `"round"`                                                                                     |

### 8.6 Style visuel — extrusion

| #    | Paramètre                    | Type           | Description       | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---- | ---------------------------- | -------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 145a | `style.fillExtrusionColor`   | string         | Couleur extrusion | Couleur de surface des volumes extrudés (hex ou CSS valide). Obligatoire pour les couches `geometry: "fill-extrusion"`. Ex : `"#a8dadc"`. Ajouté en v2.2.0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 145b | `style.fillExtrusionOpacity` | number         | Opacité extrusion | Opacité des volumes extrudés (0 = transparent, 1 = opaque). Défaut : `1.0`. Ajouté en v2.2.0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 145c | `style.fillExtrusionHeight`  | number\|string | Hauteur extrusion | Hauteur des volumes en mètres. Valeur numérique fixe (ex. `25`) ou nom de champ feature (ex. `"hauteur"`) — GeoLeaf génère l'expression MapLibre `["get", "hauteur"]` automatiquement. Obligatoire. La validation est assurée par `maplibre-extrusion-validator.ts`. Ajouté en v2.2.0.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 145d | `style.fillExtrusionBase`    | number\|string | Base extrusion    | Hauteur de la base des volumes en mètres. Permet de créer des volumes « flottants ». Accepte une valeur fixe ou un nom de champ feature. Défaut : `0`. Ajouté en v2.2.0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 145e | `style.cornerRadius`         | number         | Coins arrondis    | Arrondit chaque coin des polygones sur la distance donnée, **en mètres** (MapLibre `fill-rounded-corner-distance`, moteur 6.22 ou plus). `0` ou absent : coins vifs, comme avant. ⚠️ Seul le **remplissage** s'arrondit : le moteur n'arrondit pas les lignes, et le contour (`weight`) garde ses angles droits par-dessus — l'arrondi ne se voit qu'avec un contour fin ou `weight: 0`. Le moteur ne prend qu'**une valeur par couche** : un `cornerRadius` posé dans une règle (`styleRules[].style`) est ignoré, un avertissement le signale, et la valeur du style par défaut reste. Une entrée `paint` ou `expressionPaint` de la même propriété l'emporte, ce qui permet par exemple de faire varier le rayon avec le zoom. Ajouté en 3.28.0. |

### 8.7 Hachures (polygones)

| #   | Paramètre                    | Type        | Description            | Description longue                                                                                                                                                                                                                                                                                                                     |
| --- | ---------------------------- | ----------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 146 | `style.hatch.enabled`        | boolean     | Activer les hachures   | Remplace ou complète le remplissage uni d'un polygone par un motif de hachures (lignes répétitives). Les hachures sont une convention cartographique classique pour distinguer des zones sans utiliser de couleurs (utile pour l'impression N&B ou pour les daltoniens). Le motif est dessiné par le navigateur (Canvas).              |
| 147 | `style.hatch.type`           | string      | Type de hachure        | Motif de hachure à appliquer : `"diagonal"` (lignes obliques), `"horizontal"` (lignes horizontales), `"vertical"` (lignes verticales), `"cross"` (croisillons droits), `"x"` (croisillons obliques), `"dot"` (points). Chaque type donne une texture visuelle distincte, permettant de différencier plusieurs catégories sans couleur. |
| 148 | `style.hatch.angleDeg`       | number/null | Angle des hachures     | Angle de rotation des hachures en degrés. Par exemple `45` pour des diagonales à 45°, `0` pour des lignes horizontales. `null` utilise l'angle par défaut du type choisi. Permet de créer des variations supplémentaires (ex. 45° et 135° pour deux types de zones).                                                                   |
| 149 | `style.hatch.spacingPx`      | number      | Espacement             | Distance en pixels entre deux lignes de hachure consécutives. Un espacement faible (4-6 px) donne un rendu dense, un espacement élevé (12-20 px) donne un rendu aéré. L'espacement affecte la perception de "densité" de la zone hachurée.                                                                                             |
| 150 | `style.hatch.stroke.color`   | string      | Couleur des hachures   | Couleur des lignes de hachure au format hexadécimal. Souvent la même couleur que le contour du polygone, ou une couleur contrastée avec le remplissage.                                                                                                                                                                                |
| 151 | `style.hatch.stroke.opacity` | number      | Opacité des hachures   | Transparence des lignes de hachure (0 à 1). À 0.5-0.7 pour un rendu subtil, à 1 pour un rendu marqué.                                                                                                                                                                                                                                  |
| 152 | `style.hatch.stroke.widthPx` | number      | Épaisseur des hachures | Épaisseur de chaque ligne de hachure en pixels. 1-2 px pour un rendu fin et élégant, 3+ pour un rendu très visible.                                                                                                                                                                                                                    |
| 153 | `style.hatch.renderMode`     | string      | Mode de rendu          | `"pattern_only"` = seules les hachures sont affichées (pas de remplissage uni en dessous). `"overlay"` ou non défini = les hachures se superposent au remplissage uni défini par `style.fillColor`. Le mode `pattern_only` est plus lisible car il n'y a pas de double couche visuelle.                                                |

### 8.8 Tracé double / Casing (polylignes et polygones)

| #    | Paramètre                | Type    | Défaut      | Description               | Description longue                                                                                                                                                                                                                                         |
| ---- | ------------------------ | ------- | ----------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 153b | `style.casing.enabled`   | boolean | `false`     | Activer le tracé double   | Active un second trait rendu sous le trait principal, légèrement plus large, pour créer un effet de double bordure (comme les routes sur les cartes topographiques). Uniquement efficace sur les polylignes et les polygones.                              |
| 153c | `style.casing.color`     | string  | `"#000000"` | Couleur du casing         | Couleur du tracé de casing au format hexadécimal. Souvent une couleur plus sombre ou contrastée par rapport au trait principal. Par exemple un trait principal jaune (`"#FFD700"`) avec un casing noir (`"#222222"`) pour représenter une route nationale. |
| 153d | `style.casing.opacity`   | number  | `1`         | Opacité du casing         | Transparence du tracé de casing (0 = invisible, 1 = opaque). Généralement à 1 pour un contour net.                                                                                                                                                         |
| 153e | `style.casing.widthPx`   | number  | `1`         | Épaisseur du casing       | Largeur, en pixels, dont le casing dépasse du trait principal **de chaque côté**. Exemple : trait principal (`weight`) à 4 px et casing à 2 px : le tracé de dessous fait 8 px, soit une bordure de 2 px de chaque côté.                                   |
| 153f | `style.casing.dashArray` | string  | —           | Motif de tirets du casing | Motif de tirets pour le tracé de casing (ex. `"5 3"`) : longueurs pleines et vides, comptées en largeurs de trait. Permet de créer des bordures en tirets indépendamment du motif du trait principal.                                                      |
| 153g | `style.casing.lineCap`   | string  | —           | Terminaison du casing     | Style de terminaison de ligne : `"butt"` (plat), `"round"` (arrondi), `"square"` (carré prolongé). S'applique aux extrémités du tracé de casing.                                                                                                           |
| 153h | `style.casing.lineJoin`  | string  | —           | Jonction du casing        | Style de jonction entre segments : `"miter"` (angle vif), `"round"` (arrondi), `"bevel"` (bisauté). Contrôle le rendu aux angles du tracé de casing.                                                                                                       |

### 8.9 Règles conditionnelles (`styleRules`)

| #   | Paramètre                    | Type   | Description              | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | ---------------------------- | ------ | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 154 | `styleRules[].when.field`    | string | Propriété à tester       | Nom de la propriété GeoJSON sur laquelle porte la condition. Par exemple `"class_id"` pour tester un identifiant de classe climatique, `"population_2008"` pour tester la population. Chaque feature est évaluée individuellement contre cette condition.                                                                                                                                                                         |
| 155 | `styleRules[].when.operator` | string | Opérateur de comparaison | Opérateur logique pour la condition : `==` (égal), `!=` (différent), `>` (supérieur), `>=` (supérieur ou égal), `<` (inférieur), `<=` (inférieur ou égal), `"in"` (la valeur est dans une liste), `"contains"` (la propriété contient la valeur). Permet des conditions simples et expressives.                                                                                                                                   |
| 156 | `styleRules[].when.value`    | any    | Valeur de comparaison    | Valeur à comparer avec la propriété de la feature. Peut être un nombre (`1`, `100000`), une chaîne (`"hotel"`), un tableau (`[1, 2, 3]` pour l'opérateur `in`). Le type doit correspondre au type de la propriété testée.                                                                                                                                                                                                         |
| 157 | `styleRules[].when.all`      | array  | Conditions ET            | Tableau de conditions qui doivent TOUTES être vraies pour que la règle s'applique (logique AND). Permet de combiner plusieurs critères : par exemple `[{"field": "type", "operator": "==", "value": "city"}, {"field": "population", "operator": ">", "value": 100000}]` ne s'applique qu'aux villes de plus de 100 000 habitants. Seule la logique AND est supportée — il n'existe pas d'opérateur OR natif dans les styleRules. |
| 158 | `styleRules[].style`         | object | Style conditionnel       | Objet de style (même format que `style` : `fillColor`, `color`, `weight`, `radius`, `hatch`…) appliqué aux features qui satisfont la condition. Chaque règle peut redéfinir tout ou partie du style. Par exemple, colorer en rouge les zones de pluviométrie élevée et en bleu les zones de pluviométrie faible.                                                                                                                  |
| 159 | `styleRules[].legend.label`  | string | Entrée de légende        | Texte affiché dans la légende pour cette règle conditionnelle. Par exemple `"< 25 mm"`, `"100 000 – 500 000 hab."`. Chaque styleRule génère automatiquement une entrée dans la légende avec la couleur/symbole correspondant et ce label.                                                                                                                                                                                         |

### 8.10 Légende du style

| #   | Paramètre      | Type   | Description             | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | -------------- | ------ | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 160 | `legend.label` | string | Label de légende global | Texte affiché comme titre de cette couche dans la légende quand elle ne contient qu'une seule entrée (pas de styleRules). Par exemple `"Départements"`, `"Routes principales"`. Si des styleRules sont définies, chaque règle génère sa propre entrée avec son propre label, et `legend.label` titre leur section : l'indicateur, l'unité, la date (`"Indice ATMO le 22/12/2026"`) — sauf s'il répète le nom de la couche. Les entités qu'aucune règle ne dessine reçoivent une entrée « Autres », ou « Sans donnée » quand elles ne portent aucune valeur testée. Sur un style à `classes` (§8.11), il nomme l'indicateur en tête de la section, devant la méthode (`"Part des marcheurs (%) — Quantiles, 5 classes"`) ; sur un style à cercles proportionnels sans `classes`, il nomme les cercles. Absent, c'est le `label` du champ dans `attributes.fields` qui sert. |

### 8.11 Classes calculées (`classes`) — style gradué

> **Prérequis :** capacité in-core `join`, embarquée par le bundle complet. Sans elle, la couche se
> dessine avec le style de base du document et la console dit pourquoi.

Une **choroplèthe** sans écrire les bornes à la main : le bloc `classes` découpe les valeurs
**chargées** d'un champ numérique — joint (§7.11) ou natif — en classes, et les dessine comme des
`styleRules` ordinaires : une règle « sans donnée », puis une règle par classe. Le bloc est
**exclusif** de `styleRules` et **fermé** (une clé inconnue est une erreur de schéma).

```json
{
    "id": "quantiles",
    "label": "Quantiles",
    "style": { "fillOpacity": 0.8, "color": "#ffffff", "weight": 0.5 },
    "classes": {
        "field": "taux_pauvrete",
        "method": "quantile",
        "count": 4,
        "colors": ["#fdd49e", "#fc8d59", "#d7301f", "#7f0000"],
        "decimals": 1
    }
}
```

| Paramètre             | Rôle                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `classes.field`       | Le champ numérique classé : le nom de la propriété, sans préfixe `properties.`                                                  |
| `classes.method`      | `quantile` (à peu près autant d'entités par classe), `jenks` (seuils naturels), `equal` (intervalles égaux)                     |
| `classes.count`       | Le nombre de classes demandé, de 2 à 9. Moins sont dessinées quand les valeurs ont moins de valeurs distinctes                  |
| `classes.colors`      | Couleurs hexadécimales du remplissage : une par classe, ou deux arrêts ou plus, interpolés en autant de couleurs que de classes |
| `classes.noDataColor` | Remplissage des entités sans valeur. Défaut : `#cccccc`                                                                         |
| `classes.decimals`    | Décimales des libellés de la légende, de 0 à 6. Absent : 0 si toutes les bornes sont entières, sinon 2                          |

Les bornes sont calculées sur les valeurs de la couche à chaque chargement, changement de style
ou de thème ; un rafraîchissement des données ne les déplace pas. La légende affiche une entrée par classe et une entrée « sans donnée », titrées par la
méthode : **la méthode change le message de la carte**, elle se dit. `GeoLeaf.Join.classify(values,
{ method, count })` rend les mêmes bornes à qui veut les proposer avant d'écrire un style.

> ⚠️ **Classer un effectif brut trompe.** Sur des surfaces, une population ou un nombre d'emplois
> fait paraître importants les grands territoires parce qu'ils sont grands. Un champ joint déclaré
> `kind: "count"` reçoit donc un **avertissement de représentation** (console et rapport de
> jointure), et un champ joint sans `kind` aussi, puisque rien ne dit s'il est un taux. Jamais
> bloquant : classer un taux ou une densité dit la même chose sans tromper, et l'effectif se
> montre par des cercles proportionnels (§8.12).
>
> ⚠️ **La première couleur ne doit pas ressembler au gris « sans donnée »**, surtout en thème
> sombre : une rampe qui part du crème se confond avec lui.

### 8.12 Symboles proportionnels (`proportional`) — effectifs

Un **effectif** (population, nombre d'emplois, d'équipements) se représente par des **cercles
proportionnels**, pas par une choroplèthe : le bloc `proportional` pose un cercle par entité, dont
la **surface** suit la valeur (rayon ∝ √valeur). Il ne demande aucune capacité, et il est
**cumulable** avec `classes` et `styleRules` : les cercles se dessinent au-dessus du remplissage,
ce qui permet de montrer un effectif sur une choroplèthe de taux. Le bloc est **fermé** (une clé
inconnue est une erreur de schéma).

```json
{
    "id": "effectif",
    "label": "Population",
    "style": { "fillColor": "#e8e8e8", "fillOpacity": 0.6, "color": "#ffffff", "weight": 0.5 },
    "proportional": {
        "field": "population",
        "maxRadius": 36,
        "minRadius": 2,
        "fillColor": "#3a6ea5"
    }
}
```

| Paramètre                   | Rôle                                                                                                                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `proportional.field`        | Le champ numérique, joint (§7.11) ou natif : le nom de la propriété, sans préfixe `properties.`                                                                                                                         |
| `proportional.maxRadius`    | Rayon, en pixels, du cercle de la plus grande valeur : de 2 à 80                                                                                                                                                        |
| `proportional.minRadius`    | Rayon plancher, pour que les petites valeurs restent visibles. Défaut : 0                                                                                                                                               |
| `proportional.maxValue`     | La valeur dessinée à `maxRadius`. Absente : le maximum des valeurs chargées                                                                                                                                             |
| `proportional.fillColor`    | Remplissage des cercles. Défaut : `#3a6ea5`                                                                                                                                                                             |
| `proportional.fillOpacity`  | Opacité du remplissage, de 0 à 1. Défaut : 0.6                                                                                                                                                                          |
| `proportional.strokeColor`  | Contour des cercles. Défaut : `#ffffff`                                                                                                                                                                                 |
| `proportional.strokeWidth`  | Épaisseur du contour, de 0 à 10 pixels. Défaut : 1                                                                                                                                                                      |
| `proportional.radiusByZoom` | Rayon du plus grand cercle par niveau de zoom : de 2 à 8 paliers `{ "zoom": 6, "maxRadius": 8 }`, zooms croissants. Interpolé entre deux paliers, tenu au-delà ; remplace `maxRadius`. Absent : `maxRadius` à tout zoom |

Une entité sans valeur, ou de valeur nulle ou négative, ne reçoit pas de cercle ; les petits
cercles se dessinent au-dessus des grands. Sur une couche de **points**, le cercle **remplace** le
symbole du point : un point qui reçoit un cercle ne dessine plus son disque dessous, un point sans
valeur garde le sien. Un contour, lui, garde son remplissage sous le cercle. Sur un **contour**, le cercle se pose au point le plus
éloigné des bords (pôle d'inaccessibilité), qui reste à l'intérieur d'une forme concave ou
découpée — calcul chargé à la demande, hors du bundle de démarrage. Un clic sur un cercle ouvre la
fiche de l'entité. La légende ajoute une section de **trois cercles emboîtés** aux valeurs rondes.

**Des cercles qui suivent le zoom.** Un rayon en pixels est le même à tout zoom : au zoom
d'ensemble d'un téléphone, des cercles lisibles sur un écran de bureau se recouvrent. `radiusByZoom`
donne le rayon du plus grand cercle par niveau de zoom — par exemple
`[{ "zoom": 6, "maxRadius": 8 }, { "zoom": 10, "maxRadius": 32 }]` : petits à l'échelle du
territoire, ils grandissent quand on s'approche. La légende dessine ses cercles au zoom de la carte
et les redessine à la fin de chaque zoom.

> ⚠️ **Déclarer `maxValue` fige l'échelle.** Sans lui, le plus grand cercle vaut le maximum des
> données chargées : deux couches ou deux styles ne se comparent pas à l'œil. Une couche de
> **lignes seules** ou en **tuiles vectorielles** ne reçoit aucun cercle, et la console le dit.

---

## 9. Configuration popup / tooltip / sidepanel

Tout se déclare dans le bloc `attributes` de la couche : une liste de champs, chacun avec les surfaces où il se montre.
La fiche (`sidepanel`) s'ouvre depuis la bulle, dans le volet de droite, ou dans la feuille du bas sur un téléphone.

<!-- geoleaf:docs:schema layer-config -->

```json
{
    "id": "sites",
    "label": "Sites",
    "attributes": {
        "titleField": "properties.name",
        "fields": [
            {
                "field": "properties.name",
                "label": "Nom",
                "primitive": "string",
                "widget": "text",
                "display": {
                    "surfaces": ["tooltip", "popup", "sidepanel"],
                    "presentation": { "emphasis": "title" }
                }
            },
            {
                "field": "properties.description",
                "label": "Description",
                "primitive": "string",
                "widget": "longtext",
                "display": { "surfaces": ["popup", "sidepanel"] }
            },
            {
                "field": "properties.id",
                "label": "Ouvrir la fiche",
                "primitive": "string",
                "widget": "action",
                "options": {
                    "actionId": "host:open-form",
                    "variant": "primary",
                    "payloadFields": ["id", "name"]
                },
                "display": { "surfaces": ["popup"] }
            }
        ]
    }
}
```

### Clés d'un champ

| Clé         | Requise | Description                                                                                                             |
| ----------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| `field`     | oui     | Chemin de la propriété, en notation pointée : `"properties.name"`                                                       |
| `label`     | oui     | Libellé du champ. Il ne s'affiche à côté de la valeur qu'avec `display.presentation.label: true`                        |
| `primitive` | oui     | Ce que la valeur **est** dans la donnée : `string`, `number`, `boolean`, `string[]`, `object`, `object[]`               |
| `widget`    | oui     | Comment elle se montre, parmi les widgets que sa primitive admet (tableau suivant)                                      |
| `computed`  | non     | Remplit la valeur depuis la géométrie : `geometry.length`, `geometry.area`, `geometry.centroid`, `geometry.vertexCount` |
| `options`   | non     | Réglages propres au widget                                                                                              |
| `display`   | (¹)     | La lecture : où et comment le champ se montre                                                                           |
| `edit`      | (¹)     | La saisie, par le greffon `editor` : `required`, et `widget` et `options` quand ils diffèrent de la lecture (§13d)      |

(¹) Un champ déclare `display`, `edit`, ou les deux.

| `display.…`                | Description                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| `surfaces`                 | Requise : une ou plusieurs valeurs parmi `tooltip`, `popup`, `sidepanel`                      |
| `mode`                     | `"rendered"`, ou `"raw"` pour la valeur en texte simple. Absent : `"rendered"`                |
| `emptyText`                | Texte montré quand la valeur est vide. Absent, un champ vide n'apparaît pas                   |
| `presentation.label`       | `true` montre le libellé à côté de la valeur                                                  |
| `presentation.emphasis`    | `"title"`, `"category"` ou `"subcategory"`                                                    |
| `presentation.hero`        | `true` place une image en tête de la fiche                                                    |
| `presentation.accordion`   | `true` range le champ dans une section repliable de la fiche ; en ouvrir une ferme les autres |
| `presentation.defaultOpen` | `true` ouvre cette section dès l'affichage                                                    |

Les champs s'affichent **dans l'ordre du tableau**. L'infobulle joint leurs valeurs par « | ».

### Widgets admis par chaque primitive

| `primitive` | `widget`                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `string`    | `action`, `badge`, `color`, `date`, `dropdown`, `email`, `image`, `link`, `longtext`, `phone`, `price`, `radio`, `text`, `url` |
| `number`    | `metric`, `number`, `rating`                                                                                                   |
| `boolean`   | `checkbox`                                                                                                                     |
| `string[]`  | `checkbox`, `gallery`, `list`, `tags`                                                                                          |
| `object`    | `badge`, `coordinates`, `hours`, `link`, `price`                                                                               |
| `object[]`  | `reviews`, `table`                                                                                                             |

- `metric` montre un nombre avec les `prefix` et `suffix` de ses options ; les autres widgets n'en ont pas.
- `rating` montre cinq étoiles, arrondies à l'unité, et la note sur 5.
- `coordinates` attend un objet `{ lat, lng }` et l'écrit en degrés décimaux.
- `price` attend un objet `{ amount, currency }` ou une chaîne.
- `gallery` attend une liste d'adresses, ou d'objets `{ src, credit, page }`, mêlées ou non : le crédit s'affiche sous la
  photo et dans la visionneuse, avec un lien vers `page` (core 4.1.0).
- Une photo prise par un champ `image` ou `gallery` perd ses métadonnées (position, date, appareil), sur l'appareil comme à
  l'envoi. `options.keepMetadata: true` les garde, sauf quand la photo est réduite. Le type est lu dans le fichier : JPEG,
  PNG, WebP ou GIF, tout autre fichier est refusé.
- `reviews` montre cinq avis ; `options.maxCount` change ce nombre.

### Widget `action` — un bouton qui prévient l'application

Au clic, le core émet l'événement `geoleaf:popup:action`, et rien d'autre : ouvrir une adresse ou appeler une API revient à
l'écouteur. Ses réglages vont dans `options` ; le libellé vient du `label` du champ.

| Option           | Type     | Description                                                                           |
| ---------------- | -------- | ------------------------------------------------------------------------------------- |
| `actionId`       | string   | Requise : identifiant transmis dans l'événement. Sans elle, le bouton n'est pas rendu |
| `labelKey`       | string   | Clé de traduction du libellé, prioritaire sur `label`                                 |
| `confirm`        | string   | Question posée avant d'émettre ; annuler arrête l'action                              |
| `confirmKey`     | string   | Clé de traduction de cette question, prioritaire sur `confirm`                        |
| `requiresPlugin` | string   | Greffon requis : s'il n'est pas chargé, le bouton n'est pas rendu                     |
| `payloadFields`  | string[] | Propriétés jointes à l'événement. Sans cette liste, **aucune** ne l'est               |
| `variant`        | string   | `"primary"`, `"secondary"` ou `"danger"`. Absent : `"primary"`                        |

**Identifiants servis par `@geoleaf-plugins/routing`** — à déclarer avec `"requiresPlugin": "routing"`, à chaque fois : un guidage chargé à la demande n'est pas « chargé » au sens de `requiresPlugin`, et `"navigation"` cacherait toujours le bouton.
Libellés traduits fournis par le greffon dans ses six langues : `"labelKey": "routing.action.destination"` (« Y aller »), `"labelKey": "routing.action.circuit"` (« Suivre le tracé ») et `"labelKey": "routing.action.gpx"` (« GPX »).

| `actionId`            | Effet                                                                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `routing.destination` | Ouvre l'itinéraire avec l'entité pour destination ; sur une ligne, son premier sommet                                                                                                 |
| `routing.circuit`     | Sur une ligne : guide le long d'elle, sans moteur (`navigation` ≥ 1.2.0) ; montée restante et altitude avec `elevation-profile` ≥ 2.1.0. Conditions sur la donnée : README du greffon |
| `routing.gpx`         | Sur une ligne : l'enregistre en fichier GPX, avec l'altitude quand elle est connue (`routing` ≥ 3.2.0)                                                                                |

### Intégration hôte — réagir à un bouton d'action

L'application écoute `geoleaf:popup:action`. La charge porte aussi le bouton (`button`) et deux fonctions, `setBusy(busy)` et
`close()` : elle ne se sérialise donc pas (`JSON.stringify(e.detail)` échoue). Recopier les champs utiles.

```js
GeoLeaf.events.on("geoleaf:popup:action", async (e) => {
    const { actionId, layerId, featureId, properties, lngLat } = e.detail;
    if (actionId !== "host:open-form") return;
    const res = await fetch("/api/poi/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: featureId, layerId }),
    });
    const { url } = await res.json();
    window.open(url, "_blank", "noopener");
});
```

> **Sécurité :** `properties` ne contient que les champs de `payloadFields`, parce que tout script de la page peut écouter cet
> événement. Le libellé est posé en texte, jamais en HTML. L'authentification de l'appel revient à l'écouteur : le core
> n'ajoute aucun en-tête. Derrière le greffon `connector`, le jeton est joint aux requêtes qui visent son `baseUrl`.

---

### La croix de fermeture de la bulle — `modules.feature-info.popup.closeButton`

La bulle est construite **sans croix de fermeture** : `Échap` et le clic sur la carte la ferment. Un profil qui veut la croix de MapLibre l'allume dans `config/plugins/feature-info.json` (bloc `modules.feature-info`) :

```json
{
    "enabled": true,
    "popup": { "closeButton": true }
}
```

Seul un `true` exact l'allume : toute autre valeur, absence comprise, garde le comportement par défaut. Le réglage vaut pour **la bulle**, pas pour une couche — toutes les couches partagent la même bulle MapLibre — et il est relu à chaque ouverture.

### Éteindre et rallumer `feature-info` en cours de session — un seul sens

`modules.feature-info.enabled` est **lu au démarrage** pour décider si la capacité s'installe. Les deux sens ne sont donc pas symétriques :

- **Allumée au démarrage, éteinte ensuite** (`enabled: false` écrit dans la configuration en cours de session) : **honoré**. La porte est relue à chaque clic, à chaque survol et à chaque appel de `GeoLeaf.FeatureInfo.openPopup()` / `openSidePanel()` : plus rien ne s'ouvre.
- **Éteinte au démarrage, rallumée ensuite** : **sans effet**. La capacité ne s'est jamais abonnée aux clics ni aux survols, et la remettre à `true` ne l'y abonne pas. Pour l'avoir, il faut la démarrer allumée — quitte à l'éteindre aussitôt.

## 10. Mapping

**Fichier :** `profiles/{id}/config/core/mapping.json` — normalise des données brutes d'une source externe (API GBIF, CSV OurAirports…) vers le format POI GeoLeaf. **Contrat (Archi S2, 2026-06-25) : toujours multi-source.**

Un `mapping.json` est **toujours** un objet de **blocs nommés par source** `{ "<sourceId>": { … } }` — une seule source = un seul bloc (il n'y a **pas** de forme « à plat » à la racine). Chaque bloc porte un `mapping` **plat** : `{ champNormalisé : "champSource" }`, où le champ normalisé peut être un **chemin pointé** (`location.lat`, `location.lng`, `attributes.<clé>`).

```jsonc
{
    "gbif": {
        "source": "https://api.gbif.org/v1/occurrence/search",
        "mapping": {
            "id": "key",
            "title": "vernacularName",
            "location.lat": "decimalLatitude",
            "location.lng": "decimalLongitude",
            "attributes.species": "species",
        },
    },
}
```

Résolution : `normalizePoiWithMapping(raw, config, sourceKey?)` — bloc auto-sélectionné s'il n'y en a qu'un, sinon précisé par `sourceKey`. Contrat figé dans `profiles/schemas/mapping.schema.json`.

**Activation (runtime).** 1) déclarer le fichier dans le manifeste : `Files.mappingFile: "config/core/mapping.json"`. 2) Sur une **couche GeoJSON**, pointer le bloc source via `data.mapping` (et, si la réponse imbrique le tableau — ex. l'API GBIF sous `results` —, `data.itemsPath`) :

```jsonc
// layers/observations_gbif/observations_gbif_config.json
"data": {
  "dataUrl": "https://api.gbif.org/v1/occurrence/search?country=GF&limit=300",
  "mapping": "gbif",        // ← nom du bloc dans mapping.json
  "itemsPath": "results"    // ← chemin du tableau dans la réponse (optionnel)
}
```

Au chargement, le loader récupère les données brutes, applique le mapping (→ format POI), puis les convertit en features GeoJSON **Points**. Les `id` numériques (ex. `key` GBIF) sont coercés en chaîne.

| #   | Paramètre (par bloc source) | Type          | Description               | Description longue                                                                                                                                                                                                                                       |
| --- | --------------------------- | ------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 175 | `<sourceId>`                | object        | Bloc de source nommé      | Une entrée par source de données (`gbif`, `ourairports`, `inpn`…). Contient `mapping` (requis) + métadonnées optionnelles (`source`, `description`, `coordinateFields`, `filter`, `categoryMapping`, `subcategoryMapping`).                              |
| 176 | `<sourceId>.source`         | string        | Source des données        | URL ou identifiant de la source d'origine des données avant normalisation.                                                                                                                                                                               |
| 177 | `<sourceId>.mapping`        | object (plat) | Correspondances de champs | Objet **plat** `{ champNormalisé : "champSource" }` convertissant les noms de propriétés des données brutes vers le format POI GeoLeaf. Chemins pointés autorisés (`location.lat`, `attributes.kind`). Ex. `{ "title": "name", "location.lat": "lat" }`. |

---

## 11. Configuration basemaps

Défini dans `config/core/basemaps.json` (référencé par `Files.basemapsFile`, fusionné à la racine du profil sous la clé `basemaps`).

| #     | Paramètre                               | Type               | Description              | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----- | --------------------------------------- | ------------------ | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 177   | `basemaps.{id}.id`                      | string             | Identifiant unique       | ID technique du basemap, utilisé pour le référencer dans les thèmes, l'API et les préférences utilisateur. Par exemple `"street"`, `"satellite"`, `"topo"`, `"street-vector"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 178   | `basemaps.{id}.label`                   | string             | Nom affiché              | Nom lisible par l'utilisateur dans le sélecteur de fonds de carte et dans le gestionnaire de couches. Par exemple `"Plan de rue"`, `"Vue satellite"`, `"Topographique"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 179   | `basemaps.{id}.type`                    | string             | Type de basemap          | `"raster"` (ou `"tile"`) = tuiles raster classiques. `"maplibre"` = fond vectoriel MapLibre GL. `"image"` = image géoréférencée statique (4 coins). `"hillshade"` = ombrage terrain raster-dem. `"wmts"` = flux WMTS OGC via GetCapabilities. `"wms"` = flux WMS OGC via GetMap.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 179a  | `basemaps.{id}.wmts.getCapabilitiesUrl` | string             | URL GetCapabilities WMTS | **Requis si `type: "wmts"`**. URL du endpoint GetCapabilities. GeoLeaf télécharge ce XML au premier appel, extrait l'URL de tuile XYZ pour le layer demandé, puis met le résultat en cache par combinaison `(capsUrl, layer, tileMatrixSet, format)`. Ex : `"https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetCapabilities"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 179b  | `basemaps.{id}.wmts.layer`              | string             | Identifiant layer WMTS   | Valeur `<ows:Identifier>` du layer cible dans le GetCapabilities. Si omis, le premier layer trouvé est utilisé. Si le layer demandé est absent du GetCapabilities, la résolution échoue avec une erreur log (aucun fallback silencieux sur un layer aléatoire). Ex : `"ORTHOIMAGERY.ORTHOPHOTOS"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 179c  | `basemaps.{id}.wmts.tileMatrixSet`      | string             | TileMatrixSet WMTS       | Identifiant du TileMatrixSet à utiliser. Supporte les identifiants qualifiés de plage (ex. IGN `"PM_0_19"`) : si le TileMatrixSet du GetCapabilities commence par la valeur demandée, GeoLeaf retourne la valeur exacte demandée. Ex : `"PM"` (Pseudo-Mercator). ⚠️ **Doit désigner une grille Web Mercator** — voir l'encadré ci-dessous.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 179d  | `basemaps.{id}.wmts.format`             | string             | Format tuiles WMTS       | Format MIME des tuiles WMTS. Ex : `"image/jpeg"`, `"image/png"`. Défaut : `"image/png"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 179e  | `basemaps.{id}.wms.url`                 | string             | URL de base WMS          | **Requis si `type: "wms"`**. URL de base du service WMS (sans paramètres). Ex : `"https://example.com/geoserver/ows"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 179f  | `basemaps.{id}.wms.layers`              | string             | Layer(s) WMS             | **Requis si `type: "wms"`**. Nom du ou des layers WMS (séparés par virgule si plusieurs). Injecté comme `LAYERS=` dans la requête GetMap.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 179g  | `basemaps.{id}.wms.version`             | string             | Version WMS              | Version du protocole WMS. Défaut : `"1.3.0"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 179h  | `basemaps.{id}.wms.crs`                 | string             | CRS WMS                  | Système de coordonnées des requêtes GetMap. Défaut : `"EPSG:3857"`. MapLibre injecte la bbox en EPSG:3857 via `{bbox-epsg-3857}`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 179i  | `basemaps.{id}.wms.format`              | string             | Format image WMS         | Format MIME retourné par GetMap. Défaut : `"image/png"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 179j  | `basemaps.{id}.wms.transparent`         | boolean            | Transparence WMS         | Demande des tuiles avec fond transparent (`TRANSPARENT=TRUE`). Défaut : `true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 179k  | `basemaps.{id}.wms.tileSize`            | number             | Taille tuile WMS (px)    | Largeur et hauteur des tuiles pour les requêtes GetMap. Défaut : `256`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 179l  | `basemaps.{id}.wms.styles`              | string             | Styles WMS               | Valeur du paramètre `STYLES=` dans GetMap. Défaut : `""` (style par défaut du serveur).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 180   | `basemaps.{id}.url`                     | string             | URL des tuiles           | Template d'URL pour télécharger les tuiles, avec les placeholders `{z}` (zoom), `{x}` et `{y}` (coordonnées de la tuile). Par exemple `"https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 181   | `basemaps.{id}.style`                   | string             | URL style MapLibre       | URL d'un fichier JSON de style MapLibre GL (pour les basemaps de type `"maplibre"` uniquement). Ce fichier définit le rendu vectoriel complet : couleurs, polices, niveaux de détail. Par exemple `"https://tiles.example.com/styles/bright/style.json"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 182   | `basemaps.{id}.attribution`             | string             | Attribution              | Texte HTML d'attribution du fournisseur, que la plupart exigent à l'écran (OpenStreetMap : « clearly on the map »). **Depuis 3.4.0**, le contrôle d'attribution natif de MapLibre l'affiche parmi les crédits de la barre d'état : replié en bouton sous 640 px de large (déplié au chargement, replié au premier glissé), déplié ailleurs. Pour un fond raster, WMS ou WMTS, il est porté par la source de tuiles ; pour un fond vectoriel (`type: "maplibre"`), il est ajouté aux sources du style qui n'en déclarent aucune — celles qui en portent un gardent le leur. **Depuis 3.16.3**, le HTML est nettoyé avant d'atteindre le contrôle : la mise en forme en ligne (`a`, `span`, `strong`, `em`, `b`, `i`, `br`) et les liens à URL sûre sont gardés — un lien s'ouvre dans un nouvel onglet —, tout autre balisage devient texte. ⚠️ Un profil qui recopiait ce crédit dans `modules.branding.text` l'affiche désormais deux fois. Par exemple `"&copy; <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a>"`. |
| 183   | `basemaps.{id}.minZoom`                 | number             | Zoom minimum             | Niveau de zoom minimum à partir duquel les tuiles de ce basemap sont disponibles. En dessous, le basemap n'affiche rien (tuiles grises). Dépend du fournisseur de tuiles : ne pas le déclarer au-dessus de ce qu'il sert, sinon une carte ouverte plus bas (téléphone, emprise large) reste vide et une vue inclinée perd ses tuiles lointaines.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 184   | `basemaps.{id}.maxZoom`                 | number             | Zoom maximum             | Niveau de zoom maximum disponible pour ce basemap. Au-delà, les tuiles du dernier niveau sont étirées (floues). OSM va jusqu'à 19, certains fournisseurs satellite jusqu'à 20+.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 185   | `basemaps.{id}.defaultBasemap`          | boolean            | Basemap par défaut       | Si `true`, ce basemap sera affiché au premier chargement de la carte. Un seul basemap doit avoir cette valeur à `true`. Si aucun n'est marqué par défaut, le premier de la liste est utilisé.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 186   | `basemaps.{id}.offline`                 | boolean            | Support offline          | Rend ce fond téléchargeable par la préparation hors-ligne : le bouton du plugin `offline-ui` écrit ses tuiles dans IndexedDB pour un usage sans réseau. ⚠️ **Depuis 3.4.0**, ses ressources ne sont téléchargées que depuis l'origine qui sert l'application, ou depuis une origine déclarée `cacheable: true` et `prefetch: true` dans `modules.offline.dataOrigins` (#251b) : un fond tiers non déclaré est sauté, avec un avertissement qui nomme l'origine. Voir « Politique d'usage des tuiles tierces » (§19).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 187   | `basemaps.{id}.offlineBounds.north`     | number             | Limite nord du cache     | Latitude nord de la zone à cacher en mode offline. Seules les tuiles dans cette emprise seront téléchargées. Permet de limiter le volume de données (les tuiles de la planète entière représentent des téraoctets).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 188   | `basemaps.{id}.offlineBounds.south`     | number             | Limite sud du cache      | Latitude sud de la zone à cacher. Combinée avec north, east et west, définit le rectangle de tuiles à télécharger.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 189   | `basemaps.{id}.offlineBounds.east`      | number             | Limite est du cache      | Longitude est de la zone à cacher.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 190   | `basemaps.{id}.offlineBounds.west`      | number             | Limite ouest du cache    | Longitude ouest de la zone à cacher.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 191   | `basemaps.{id}.cacheMinZoom`            | number             | Zoom min à cacher        | Niveau de zoom minimum à inclure dans le cache offline. Les niveaux en dessous ne sont pas téléchargés. Permet de limiter le volume : les zooms faibles couvrent toute la zone avec peu de tuiles, les zooms élevés nécessitent exponentiellement plus de tuiles.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 192   | `basemaps.{id}.cacheMaxZoom`            | number             | Zoom max à cacher        | Niveau de zoom maximum à inclure dans le cache offline. Chaque niveau supplémentaire multiplie par ~4 le nombre de tuiles. Par exemple, cacher du zoom 5 au zoom 14 est raisonnable (~quelques centaines de Mo), mais aller au zoom 18 peut représenter des Go.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 192b  | `basemaps.{id}.fallbackUrl`             | string             | URL raster de repli      | Template de tuiles raster (`{z}/{x}/{y}`) lu quand le fond ne déclare pas `url`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 192c  | `basemaps.{id}.subdomains`              | string \| string[] | Sous-domaines            | Sous-domaines du serveur de tuiles pour la parallélisation des requêtes HTTP. Peut être une chaîne (ex. `"abc"` = sous-domaines `a`, `b`, `c`) ou un tableau (ex. `["a", "b", "c"]`). Le placeholder `{s}` dans l'URL donne une adresse par sous-domaine, entre lesquelles MapLibre répartit les requêtes, ce qui permet de contourner la limite de connexions simultanées par domaine du navigateur.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 192d  | `basemaps.{id}.apiKey`                  | string             | Clé API provider         | Clé API pour les providers qui en nécessitent une. Injectée à la place de `{apikey}` dans les URLs de tuiles raster, ou ajoutée comme paramètre `apikey=` dans `wmts.getCapabilitiesUrl` pour les services WMTS à quota (ex. IGN avec compte dédié). Si absent alors que l'URL contient `{apikey}`, un avertissement est émis dans la console et le basemap est désactivé.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 193a  | `basemaps.{id}.terrain.enabled`         | boolean            | Activer le terrain 3D    | Active le rendu de relief 3D pour ce basemap via MapLibre GL JS. Lu quel que soit le type du fond : tuiles, style vectoriel, WMS, WMTS ou image. Requis dès qu'un bloc `terrain` est déclaré : le schéma refuse le bloc sans lui. Si `false`, le basemap reste en vue 2D classique.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 193b  | `basemaps.{id}.terrain.demUrl`          | string             | URL du DEM               | URL du service de tuiles d'élévation (Digital Elevation Model) avec les placeholders `{z}`, `{x}`, `{y}`. Source validée en production : AWS Terrarium `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` (mondial, résolution ~30m, gratuit). Obligatoire si `terrain.enabled: true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 193c  | `basemaps.{id}.terrain.demEncoding`     | string             | Encodage DEM             | Format d'encodage des valeurs d'élévation dans les tuiles DEM. `"terrarium"` = format Mapzen (R×256 + G + B/256 − 32768). `"mapbox"` = format Mapbox Terrain-RGB. Défaut : `"terrarium"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 193d  | `basemaps.{id}.terrain.demMaxZoom`      | number             | Zoom max DEM             | Niveau de zoom maximum disponible pour les tuiles DEM. MapLibre utilisera le zoom le plus élevé disponible pour les niveaux supérieurs (over-zoom). Défaut : `15`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 193db | `basemaps.{id}.terrain.demAttribution`  | string             | Crédit du DEM            | Crédit des tuiles d'élévation, affiché par la carte tant qu'elles sont dessinées, à côté de l'`attribution` du fond. HTML admis (mise en forme et liens). Sans lui, l'altitude est dessinée sans crédit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 193e  | `basemaps.{id}.terrain.exaggeration`    | number             | Exagération verticale    | Facteur d'amplification du relief. `1.0` = relief réel, `1.5` = relief accentué de 50%, `3.0` = très exagéré. Défaut : `1.5`. Plage admise par le schéma : `0.1`–`10` ; plage recommandée : `1.0`–`3.0`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 193f  | `basemaps.{id}.terrain.default3D`       | boolean            | Activation automatique   | Si `true`, le terrain 3D est activé automatiquement dès que l'utilisateur sélectionne ce basemap. Pas de toggle UI requis. Quand l'utilisateur passe à un basemap sans terrain, le relief 3D est automatiquement désactivé. Sans elle — et sans `activation: "pitch"`, seule autre chose qui pose un relief — un terrain `enabled` n'est jamais dessiné. Non lue avec `activation: "pitch"`, où `true` est refusée par le schéma. Défaut : `false`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 193g  | `basemaps.{id}.terrain.pitch`           | number             | Inclinaison caméra       | Angle d'inclinaison de la caméra en degrés lors de l'activation du terrain 3D (si `default3D: true`). `0` = vue de dessus, `60` = vue oblique prononcée. Doit être ≤ `map.maxPitch`. Refusée par le schéma avec `activation: "pitch"`, qui ne déplace jamais la caméra. Défaut : `45`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 193h  | `basemaps.{id}.terrain.bearing`         | number             | Rotation de la vue       | Rotation de la vue en degrés (sens horaire depuis le nord) lors de l'activation du terrain 3D. `0` = nord en haut, `180` = sud en haut. Refusée par le schéma avec `activation: "pitch"`, qui ne déplace jamais la caméra. Défaut : `0`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

> **Hors ligne.** Les tuiles d'élévation de `terrain.demUrl` ne font pas partie de la préparation hors ligne : un fond préparé (`offline: true`) qui déclare un relief s'affiche à plat quand le réseau manque, et sans ombrage s'il en a un. C'est délibéré : ces tuiles viennent le plus souvent d'un serveur d'élévation tiers, que la préparation n'aspire pas en masse.

#### Relief à l'inclinaison — `terrain.activation`

Ce qui POSE le relief d'un fond se choisit par `activation`, et les deux façons ne se cumulent pas :

| `activation`            | Ce qui pose le relief                                                                                                | La caméra                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| absente, ou `"basemap"` | la sélection du fond, quand `default3D` est `true`                                                                   | posée sur `pitch` et `bearing` à l'arrivée, remise à plat au départ |
| `"pitch"`               | l'inclinaison de la carte : absent à plat, posé quand la caméra s'arrête inclinée, retiré quand elle s'arrête à plat | jamais déplacée                                                     |

Avec `"pitch"`, une carte à plat ne demande **aucune tuile d'altitude** : la source est déclarée à la première pose seulement, et une source que rien ne lit ne demande rien. La décision se prend quand un mouvement **s'achève** — au relâcher d'un geste, à la fin d'une animation —, jamais pendant : le relief vient donc un instant après l'inclinaison, et un guidage qui incline la caméra le pose aussi. Deux seuils et non un : entre les deux, le relief reste ce qu'il était, sans quoi une caméra qui s'arrête autour d'un seuil unique le poserait et le retirerait à chaque mouvement.

⚠️ **Dans les deux modes, aucun relief sous le zoom 6** (3.20.6). Incliné sur un continent (un profil cadré sur une grande emprise s'ouvre vers le zoom 4), le relief du moteur ne dessine rien au-delà d'une distance : une bande de fond vide barrait le haut de la carte, au bureau comme au téléphone. Sous le zoom 6, la carte reste inclinée, sans relief, et couvre l'écran ; le relief vient quand la caméra s'arrête au zoom 6 ou au-delà, et repart quand elle redescend. Ce plancher n'est pas réglable.

Les clés qui décrivent l'autre façon sont **refusées par le schéma**, pas ignorées : `pitch`, `bearing` et `default3D: true` avec `"pitch"` ; les deux seuils sans lui. À l'exécution, le noyau les nomme au journal à l'enregistrement du fond et ne les lit pas.

| #     | Paramètre                                    | Type   | Description       | Description longue                                                                                                                                                                                                                                                                                                                                                                  |
| ----- | -------------------------------------------- | ------ | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 193h1 | `basemaps.{id}.terrain.activation`           | string | Mode d'activation | Ce qui pose le relief : `"basemap"` — la sélection du fond, si `default3D` est `true` — ou `"pitch"` — l'inclinaison de la carte. Toute autre valeur est refusée par le schéma. Défaut : `"basemap"`. Ajouté en 3.15.0.                                                                                                                                                             |
| 193h2 | `basemaps.{id}.terrain.activateFromPitch`    | number | Seuil de pose     | Avec `activation: "pitch"` seulement : inclinaison, en degrés, à partir de laquelle le relief est posé quand la caméra s'arrête. Strictement au-dessus de `0`, au plus `85` — et au plus `map.maxPitch`, sans quoi le relief ne viendrait jamais (un avertissement le dit). Une valeur impossible est signalée au démarrage et remplacée par `12`. Défaut : `12`. Ajouté en 3.15.0. |
| 193h3 | `basemaps.{id}.terrain.deactivateBelowPitch` | number | Seuil de retrait  | Avec `activation: "pitch"` seulement : inclinaison, en degrés, sous laquelle le relief est retiré quand la caméra s'arrête. De `0` à `85`, et strictement sous `activateFromPitch` — ce que le schéma ne sait pas dire : une valeur qui ne l'est pas est signalée au démarrage et remplacée. Absente, le seuil vaut la moitié de `activateFromPitch`. Ajouté en 3.15.0.             |

#### Ciel et brouillard d'un fond — `sky`

Un fond hérite du ciel de la carte (`map.sky`, §3.2). Son propre bloc `sky` — mêmes sept clés — le **remplace** tant qu'il est actif, et remplace aussi le ciel que porte son style ; `sky: false` n'en dessine **aucun** sur ce fond, ni celui de la carte ni celui du style. Un fond qui ne déclare rien prend celui de la carte, ou, à défaut, garde celui de son style. Le ciel déclaré est reposé après chaque changement de fond : le moteur le perd à chaque reconstruction du style.

| #    | Paramètre           | Type              | Description     | Description longue                                                                                                                                                                                                                                                                    |
| ---- | ------------------- | ----------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 193y | `basemaps.{id}.sky` | object \| `false` | Ciel de ce fond | Les sept clés de `map.sky` (§3.2) — `skyColor`, `horizonColor`, `fogColor`, `fogGroundBlend`, `horizonFogBlend`, `skyHorizonBlend`, `atmosphereBlend` —, mêmes formats et mêmes bornes, pour ce fond seulement. `false` éteint le ciel sur ce fond ; `true` est refusé par le schéma. |

#### Ombrage du relief — type de fond, ou surcouche d'un fond

Le bloc `hillshade` se lit de deux façons, et elles ne se cumulent pas :

| Le fond déclare                             | Ce que le bloc produit                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `type: "hillshade"`                         | l'ombrage EST le fond — une seule couche, dans le créneau du fond ; `overlay` y est ignorée |
| un autre type, et `hillshade.overlay: true` | l'ombrage est dessiné PAR-DESSUS ce fond, qui reste vectoriel, en tuiles, WMS ou WMTS       |
| un autre type, sans `hillshade.overlay`     | rien : le bloc n'est pas lu                                                                 |

| #     | Paramètre                                       | Type    | Description             | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----- | ----------------------------------------------- | ------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 193m  | `basemaps.{id}.hillshade.overlay`               | boolean | Ombrage en surcouche    | Si `true`, l'ombrage du relief est dessiné EN SURCOUCHE de ce fond, qui reste ce qu'il est : juste au-dessus de la couche d'un fond en image (tuiles, WMS, WMTS, image géoréférencée), dans le style d'un fond vectoriel (voir `beforeLayer`). Sans elle, un bloc `hillshade` n'est lu que sur un fond `type: "hillshade"`, dont l'ombrage EST le fond ; sur ce type, la clé est ignorée. La surcouche suit le fond : reposée après tout changement de style, retirée quand le fond actif n'en déclare pas. Défaut : `false`. Ajouté en 3.15.0. |
| 193x  | `basemaps.{id}.hillshade.onlyWithTerrain`       | boolean | Suit le relief          | Surcouche seulement : l'ombrage n'est montré que tant qu'un relief 3D est posé sur la carte, et masqué le reste du temps — masqué, il ne demande aucune tuile d'altitude. Avec un `terrain` en `activation: "pitch"`, une carte à plat reste exactement ce qu'elle est sans les deux blocs. Sur un fond sans `terrain` activé, la surcouche ne se montre jamais (un avertissement le dit). Sans elle, la surcouche est toujours dessinée. Ignorée sans `overlay`. Défaut : `false`. Ajouté en 3.15.0.                                           |
| 193n  | `basemaps.{id}.hillshade.beforeLayer`           | string  | Couche d'ancrage        | Fond vectoriel seulement : identifiant de la couche du style du fond AVANT laquelle la surcouche est insérée — la première couche qui doit rester au-dessus de l'ombrage, en général la première couche d'eau ou de route (`waterway_tunnel` dans le style « liberty » d'OpenFreeMap). Absente, ou nommant une couche que le style n'a pas (un avertissement est journalisé) : la surcouche va avant la première couche `symbol` du style. Non lue sur un fond en image. Ajouté en 3.15.0.                                                      |
| 193o  | `basemaps.{id}.hillshade.demUrl`                | string  | URL du DEM              | Gabarit d'URL des tuiles d'élévation (raster-dem) avec `{z}`, `{x}`, `{y}`, en `http:` ou `https:`. Obligatoire sur un fond `type: "hillshade"` et dès que `overlay` vaut `true` : sans elle, une erreur est journalisée et rien n'est dessiné.                                                                                                                                                                                                                                                                                                 |
| 193p  | `basemaps.{id}.hillshade.demEncoding`           | string  | Encodage DEM            | Encodage de l'élévation dans les tuiles : `"terrarium"` ou `"mapbox"`. Défaut : `"terrarium"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 193q  | `basemaps.{id}.hillshade.demMaxZoom`            | number  | Zoom max DEM            | Niveau de zoom maximum des tuiles d'élévation ; au-delà, MapLibre étire le dernier niveau. Défaut : `15`.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 193qb | `basemaps.{id}.hillshade.demAttribution`        | string  | Crédit du DEM           | Crédit des tuiles d'élévation, affiché par la carte tant qu'elles sont dessinées, à côté de l'`attribution` du fond. HTML admis (mise en forme et liens). Sans lui, l'altitude est dessinée sans crédit.                                                                                                                                                                                                                                                                                                                                        |
| 193r  | `basemaps.{id}.hillshade.exaggeration`          | number  | Intensité de l'ombrage  | Intensité de l'ombrage, de `0` (aucun) à `1` (maximal) ; une valeur hors de cet intervalle y est ramenée. Sur une surcouche, `0.45` laisse le fond lisible. Défaut : celui de MapLibre (`0.5`).                                                                                                                                                                                                                                                                                                                                                 |
| 193s  | `basemaps.{id}.hillshade.shadowColor`           | string  | Couleur des ombres      | Couleur des versants à l'ombre (toute couleur CSS). Défaut : celui de MapLibre.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 193t  | `basemaps.{id}.hillshade.highlightColor`        | string  | Couleur des lumières    | Couleur des versants éclairés (toute couleur CSS). Défaut : celui de MapLibre.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 193u  | `basemaps.{id}.hillshade.accentColor`           | string  | Couleur d'accent        | Couleur qui souligne les ruptures de pente (toute couleur CSS). Défaut : celui de MapLibre.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 193v  | `basemaps.{id}.hillshade.illuminationDirection` | number  | Direction de la lumière | Direction de la source de lumière, en degrés dans le sens horaire depuis le nord. Défaut : celui de MapLibre (`335`).                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 193w  | `basemaps.{id}.hillshade.illuminationAnchor`    | string  | Ancrage de la lumière   | `"viewport"` : la lumière suit l'orientation de la vue ; `"map"` : elle reste fixe par rapport à la carte. Défaut : celui de MapLibre (`"viewport"`).                                                                                                                                                                                                                                                                                                                                                                                           |

**Pourquoi une surcouche.** Le bloc `terrain` donne son relief à la carte, pas ses ombres : sur un fond vectoriel incliné, les versants sont des aplats de couleur et seule la ligne de crête se lit. La surcouche ombre les versants sans changer de fond.

```json
{
    "basemaps": {
        "plan-relief": {
            "id": "plan-relief",
            "label": "Plan avec relief",
            "type": "maplibre",
            "style": "https://tiles.openfreemap.org/styles/liberty",
            "attribution": "© OpenFreeMap © OpenMapTiles © OpenStreetMap",
            "terrain": {
                "enabled": true,
                "demUrl": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
                "demEncoding": "terrarium",
                "default3D": true,
                "pitch": 60
            },
            "hillshade": {
                "overlay": true,
                "beforeLayer": "waterway_tunnel",
                "demUrl": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
                "demEncoding": "terrarium",
                "exaggeration": 0.45,
                "shadowColor": "#4a3f35",
                "highlightColor": "#ffffff",
                "accentColor": "#6b5d4f"
            }
        }
    }
}
```

**Où va la surcouche.**

- **Fond en image** : juste au-dessus de la couche du fond, sous toutes les couches de données. `beforeLayer` n'y est pas lue.
- **Fond vectoriel** : avant la couche du style que `beforeLayer` nomme. Pour la trouver, ouvrir le style du fond et prendre la première couche qui doit rester lisible au-dessus de l'ombrage — la première couche d'eau ou de route. Sans `beforeLayer`, ou si le style n'a pas cette couche, la surcouche va avant la première couche `symbol` du style : ce repli garantit des libellés lisibles, pas un ombrage sous l'eau et les routes.

**Ce qu'il faut savoir.**

- **Deux sources d'élévation.** La surcouche ne partage jamais la source du `terrain`, même avec le même `demUrl` : MapLibre impose à la source du relief une taille de tuile doublée, et un ombrage lu sur elle serait un niveau de zoom plus grossier. Le prix est mesuré : sur une même vue de massif, deux fois plus de tuiles d'élévation demandées.
- **Deux fonds sur un même style.** Pour offrir « avec » et « sans » relief, déclarer deux fonds qui portent le même `style` et le même `attribution` ; la bascule de l'un à l'autre est immédiate, le style n'est pas retéléchargé.
- **Hors ligne.** Les tuiles d'élévation ne font pas partie de la préparation hors ligne : un fond préparé s'affiche sans son relief quand le réseau manque.
- **Lisibilité.** L'ombrage n'a pas d'opacité propre : `exaggeration` et la transparence des trois couleurs la règlent.

#### ⚠️ WMTS — la grille doit être Web Mercator, et c'est désormais vérifié

GeoLeaf convertit un flux WMTS en gabarit d'URL XYZ, en transposant `{TileMatrix}` → `{z}`,
`{TileRow}` → `{y}` et `{TileCol}` → `{x}`. **Cette transposition n'est correcte que sur une grille
Web Mercator en quadtree** : `EPSG:3857`, origine au coin du monde, tuiles 256 px, matrices
`2^z × 2^z`. Beaucoup de services publient d'autres grilles à côté — la Géoplateforme IGN en définit
**763**, dont des centaines en Lambert-93 (`EPSG:2154`).

Depuis le 07/08/2026, le résolveur **lit la définition du `<TileMatrixSet>` et refuse** ce qui n'est
pas transposable, au lieu d'afficher des tuiles décalées sans rien dire :

| Situation                                                              | Comportement                                                                  |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Grille conforme (ex. IGN `PM`)                                         | résolution normale                                                            |
| CRS non Web Mercator, origine hors monde, tuiles ≠ 256, matrices ≠ 2^z | **échec avec `Log.error` nommant la cause** — le fond ne s'affiche pas        |
| `tileMatrixSet` demandé absent des liens de la couche                  | repli sur le premier lien, **précédé d'un `Log.warn`** listant les possibles  |
| Définition absente du GetCapabilities (seul le lien est présent)       | résolution poursuivie, **avec un `Log.warn`** — la grille n'a pas pu être lue |

La dernière ligne est un choix délibéré : échouer faute d'information rejetterait des services qui
fonctionnent aujourd'hui. **La garde ne refuse que les grilles qu'elle a réellement lues.**

Si un fond WMTS cesse de s'afficher après cette version, lire le message d'erreur : il nomme la
propriété fautive. Le remède est de désigner un `tileMatrixSet` Web Mercator — pas de contourner la
garde.

### Déclarer les basemaps dans le profil

**Le profil est l'unique source de vérité.** Chaque basemap doit être déclaré explicitement dans `basemaps.json` du profil. GeoLeaf n'inclut aucun catalogue de providers préconfigurés — le gestionnaire de couches affiche exactement les fonds déclarés pour le profil concerné, ni plus ni moins. Les trois fonds intégrés au core (`street`, `topo`, `satellite`) ne servent qu'à un profil qui ne déclare **aucun** fond ; jusqu'à la 3.18, ils s'ajoutaient à ceux du profil. Un profil qui les veut les déclare : une entrée `street` sans `url`, `tiles` ni `style` reprend les tuiles du fond intégré et ne surcharge que ce qu'elle porte (`label`, `apiKey`…).

**Exemple — fonds raster courants (sans clé API) :**

```json
{
    "basemaps": {
        "street": {
            "id": "street",
            "label": "Street",
            "url": "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
            "attribution": "Tiles © Esri",
            "minZoom": 3,
            "maxZoom": 16,
            "defaultBasemap": true,
            "offline": false
        },
        "satellite": {
            "id": "satellite",
            "label": "Satellite",
            "url": "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            "attribution": "Tiles © Esri",
            "minZoom": 5,
            "maxZoom": 18,
            "offline": false
        },
        "topo": {
            "id": "topo",
            "label": "Topographique",
            "url": "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
            "subdomains": "abc",
            "attribution": "© OpenStreetMap contributors, © OpenTopoMap (CC-BY-SA)",
            "minZoom": 5,
            "maxZoom": 17,
            "offline": false
        }
    }
}
```

**Exemple — IGN Géoportail France (WMTS + vecteur, sans clé API) :**

```json
{
    "basemaps": {
        "ign-plan": {
            "id": "ign-plan",
            "label": "IGN Plan",
            "type": "maplibre",
            "style": "https://data.geopf.fr/annexes/ressources/vectorTiles/styles/PLAN.IGN/standard.json",
            "attribution": "© IGN France — Geoportail",
            "defaultBasemap": true
        },
        "ign-satellite": {
            "id": "ign-satellite",
            "label": "IGN Satellite",
            "type": "wmts",
            "wmts": {
                "getCapabilitiesUrl": "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetCapabilities",
                "layer": "ORTHOIMAGERY.ORTHOPHOTOS",
                "tileMatrixSet": "PM",
                "format": "image/jpeg"
            },
            "attribution": "Geoportail France",
            "offline": false
        },
        "ign-cadastre": {
            "id": "ign-cadastre",
            "label": "IGN Cadastre",
            "type": "wmts",
            "wmts": {
                "getCapabilitiesUrl": "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetCapabilities",
                "layer": "CADASTRALPARCELS.PARCELLAIRE_EXPRESS",
                "tileMatrixSet": "PM",
                "format": "image/png"
            },
            "attribution": "Geoportail France",
            "offline": false
        }
    }
}
```

**Exemple — provider avec clé API (Thunderforest) :**

```json
{
    "basemaps": {
        "thunderforest-outdoors": {
            "id": "thunderforest-outdoors",
            "label": "Outdoor",
            "url": "https://{s}.tile.thunderforest.com/outdoors/{z}/{x}/{y}.png?apikey={apikey}",
            "apiKey": "VOTRE_CLE_THUNDERFOREST",
            "subdomains": "abc",
            "attribution": "© Thunderforest, © OpenStreetMap contributors",
            "minZoom": 2,
            "maxZoom": 22,
            "offline": false
        }
    }
}
```

> ⚠️ **Une clé de fond est publique** : elle part dans chaque adresse de tuile, et tout visiteur la lit. Restreignez-la à votre domaine chez le fournisseur, et n'y mettez jamais une clé qui ouvre autre chose que des tuiles.

> **Note IGN :** l'endpoint public `data.geopf.fr` ne nécessite pas de clé API pour les couches standard (Plan IGN, Satellite, Cadastre). Le champ `apiKey` est optionnel — il injecte une clé comme paramètre `apikey=` dans l'URL GetCapabilities pour les comptes IGN à quota élevé.

> **Comportement dégradé :** si `apiKey` est absent pour une URL contenant `{apikey}`, un avertissement est émis dans la console et le basemap n'est pas disponible dans le sélecteur. Aucune erreur silencieuse, aucune tuile brisée.

---

## 11b. Configuration ui.json

**Fichier :** `profiles/{id}/config/core/ui.json` (chemin déclaré dans `Files.uiFile`)
**Obligatoire :** Non (paramètres repris depuis profile.json si absent)

> **Note :** Depuis v1.3.0, les paramètres UI sont externalisés dans `ui.json` (layout v2 : `config/core/ui.json`). Ils restent acceptés inline dans `profile.json` pour la rétrocompatibilité.

| #   | Paramètre            | Type   | Description                                                          |
| --- | -------------------- | ------ | -------------------------------------------------------------------- |
| 1   | `ui`                 | object | Drapeaux d'interface : thème, langue, contrôles affichés (§3.4, §23) |
| 2   | `layerManagerConfig` | object | Sections du gestionnaire de couches (§14)                            |

> ⚠️ **Le fichier n'accepte que ces deux blocs** — son schéma est fermé (`additionalProperties: false`). La recherche et le filtre (`modules.filter`, §12), le tableau (`modules.table`, §13), la légende (`modules.legend`, §15), le regroupement (`modules.cluster`, §16) et l'échelle (`modules.scale`, §17) vivent chacun dans le fichier que déclare `Files.modules.<id>`. Les anciennes clés `search`, `poiConfig` et `scaleConfig` de ce fichier ne sont plus lues.

---

## 12. Configuration filtre — `modules.filter` (capacité in-core)

> ⚠️ **Migration cassante (S5, capacité `filter`).** Le panneau de filtre/recherche ne vit plus sous `config/core/ui.json > searchConfig` (ni le flag `ui.showFilterPanel`) mais sous **`modules.filter`** — fichier `config/plugins/filter.json` référencé par `Files.modules.filter`. **Aucun shim** : un profil conservant `searchConfig` / `ui.showFilterPanel` ne charge plus la configuration du filtre. La capacité `filter` reste **intégrée au core** — ce n'est pas un plugin externe.

Le filtre est désormais **attributaire générique** : géométrie-agnostique (point / ligne / polygone) et multi-sources. Un descripteur déclaratif par champ (`fields[]`) indique quels attributs sont filtrables et comment. Le prédicat est **un seul prédicat JavaScript**. Le seam du kernel pose ensuite son résultat côté GPU, par identifiants d'entités (zéro re-tuilage), ou renvoie les données filtrées quand les identifiants ne le permettent pas (couche en cluster, identifiants absents ou en double).

⚠️ **Une couche de lignes est filtrée comme les autres depuis la 3.10.4.** Jusqu'en 3.10.3, toute couche de lignes échappait au filtre : une recherche texte masquait les polygones et laissait les routes dessinées. Pour garder une couche hors d'un champ, listez les couches que ce champ vise dans son `layers` : un champ sans `layers` filtre **toutes** les couches.

⚠️ **Une couche en tuiles vectorielles (`data.vectorTiles`) n'est pas filtrée.** Le prédicat juge les entités en mémoire, et une couche en tuiles n'en garde aucune : elle reste entière sous le filtre. Voir [`specs/capacites/vector-tiles.md`](../specs/capacites/vector-tiles.md).

**Un filtre qui ne garde aucune entité le dit, depuis la 3.11.1.** Le panneau affiche « Aucune entité ne correspond aux filtres » sous ses contrôles, et l'efface dès qu'une application garde une entité. Le compte porte sur les entités que le filtre a jugées : toutes les couches chargées, y compris une couche éteinte, mais aucune couche en tuiles. Quand rien n'a été jugé (aucune couche chargée, ou des couches en tuiles seulement), le panneau ne dit rien, car ce n'est pas le filtre qui vide la carte. Le message reflète la dernière application du filtre : il n'est pas recalculé quand les données changent ensuite. Son libellé est la clé `ui.filter_panel.no_match`, surchargeable par le bloc `labels` du profil. L'événement `geoleaf:filters:applied` ne porte pas ce compte. **Depuis la 3.16.0 il dit sa cause** : `detail.reason` vaut `"filter"` quand le filtre a été appliqué (Appliquer, Réinitialiser, une saisie, `GeoLeaf.Filter.applyFilter` / `applyNow` / `reset`) et `"data"` quand le même filtre est rejoué parce qu'une couche a été écrite — ce qui arrive depuis la 3.15.0 à chaque `geoleaf:layer:updated` sous un filtre actif. **Ne réécrivez pas une couche en réponse à `"data"`** : l'écriture relance la passe, qui réémet l'événement, et un hôte qui recharge ses données à chaque émission boucle sans fin. Rechargez sur `"filter"`.

| #   | Paramètre                       | Type    | Défaut | Description                                                                                                        |
| --- | ------------------------------- | ------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| 193 | `modules.filter.enabled`        | boolean | `true` | Gate de la capacité (**opt-out** — ex-`ui.showFilterPanel`). Absent ⟹ actif.                                       |
| 196 | `modules.filter.autoTaxonomies` | boolean | `true` | Un filtre par taxonomie reliée à une couche, sans l'écrire dans `fields`. `false` : les champs déclarés seulement. |

**Rien à appliquer, et seulement l'utile (4.0.0).** Chaque réglage agit aussitôt ; « Tout effacer » apparaît quand un filtre est actif. Le panneau ne montre que les filtres qui peuvent agir sur les couches **affichées**, et les valeurs que leurs entités portent ; il se met à jour à chaque changement de carte ou de couche. Au changement de carte, les choix encore utiles restent, les autres s'effacent. Un filtre absent du panneau n'est donc pas une panne : aucune couche affichée ne porte ce qu'il lit.

### Descripteur de champ filtrable (`modules.filter.fields[]`)

Chaque entrée déclare un champ filtrable. **Attributs communs** : `id` (identifiant stable — état / permalink / DOM), `kind` (type de filtre), `label` (libellé affiché), `layers?` (**portée opt-in** : absent ⟹ toutes les couches ; présent ⟹ uniquement ces couches — une couche non listée n'est jamais filtrée par ce champ).

| kind        | Attributs spécifiques                                                                       | Contrôle UI                          | Prédicat                                                                  |
| ----------- | ------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------- |
| `taxonomy`  | `taxonomyRef`, `field?`, `subField?` — par défaut, ceux de la taxonomie                     | arbre catégorie / sous-catégorie     | valeur ∈ catégorie sélectionnée                                           |
| `tag`       | `field`, `options?: "auto" \| string[]`                                                     | badges (liste plate)                 | valeur(s) ∩ tags sélectionnés                                             |
| `range`     | `field`, `min?`, `max?`, `step?`, `bounds?`                                                 | curseur — deux avec `bounds: "both"` | `min ≤ valeur ≤ max`                                                      |
| `text`      | `searchFields[]`, `placeholder?`                                                            | champ de saisie                      | sous-chaîne dans l'un des `searchFields`, insensible casse **et accents** |
| `boolean`   | `field`                                                                                     | case à cocher                        | `field` vrai                                                              |
| `proximity` | `radiusMin` / `radiusMax` / `radiusStep` / `radiusDefault` (**en km, décimales acceptées**) | curseur rayon + point carte          | distance haversine ≤ rayon                                                |

⚠️ **Les six genres sont évalués par le MÊME prédicat JavaScript.** Cette table a porté, jusqu'au
29/07/2026, une colonne distinguant un prédicat « natif GPU » (`taxonomy`, `range`, `boolean`) d'un
prédicat « JS » (`tag`, `text`, `proximity`). **Cette distinction n'existe nulle part dans le code**
— mesuré : la capacité `filter` ne construit **aucune** expression MapLibre. Elle passe un prédicat
JavaScript unique au seam `GeoJSONCore.filterFeatures`, qui applique ensuite son filtre GPU **par
identifiants**, identiquement pour les six. Un chemin natif a bien été écrit et testé, mais il n'a
**jamais été branché** puis a été retiré, avec son motif mesuré dans `taxonomy-options.ts`. La
distinction publiée pouvait orienter un choix de modélisation de données — d'où son retrait
Détail : [`specs/capacites/filter.md`](../specs/capacites/filter.md).

⚠️ **Un filtre `range` n'offre que sa borne BASSE, sauf déclaration** (core 3.15.0). `min` / `max`
/ `step` décrivent le DOMAINE du curseur. `bounds` dit quelles bornes l'utilisateur règle : `"min"`
— le défaut, et ce que vaut toute autre valeur — un curseur, la borne basse ; `"both"` en ajoute un
second pour la borne haute, les deux ne pouvant pas se croiser. Le moteur a toujours appliqué
`min ≤ valeur ≤ max` : c'est le panneau qui n'offrait pas la seconde. Un curseur laissé à son
extrémité du domaine ne contraint rien.

⚠️ **Les quatre `radius*` sont en KILOMÈTRES et acceptent des décimales.** `radiusStep: 0.1`
donne une granularité de 100 m, `radiusDefault: 0.5` un rayon initial de 500 m. Ce n'était pas
vrai avant le 20/08/2026 : la barre de proximité lisait son curseur au `parseInt`, si bien que
tout rayon sous 1 km s'écrasait à **zéro** — cercle invisible, filtre ne gardant rien — et que
1,4 km devenait 1,0 km, **le libellé continuant d'afficher la valeur demandée**. Les bornes
étaient pourtant lues correctement : c'est ce qui en était fait ensuite qui les perdait. Le
défaut in-core reste `{ min: 1, max: 50, step: 1, default: 10 }`, dimensionné pour une carte
touristique ; un profil qui a besoin d'une autre granularité les surcharge, il n'a pas à
s'aligner sur des kilomètres entiers.

**Correspondances de migration** (`searchConfig` → `modules.filter`) : `ui.showFilterPanel` → `enabled` ; `actions` → **retiré** (4.0.0 : les filtres s'appliquent d'eux-mêmes) ; `searchConfig.searchPlaceholder` → **`fields[] kind:"text"` → `placeholder`** (le panneau S5 n'a pas de champ de recherche global : la clé globale `modules.filter.searchPlaceholder` a existé sans jamais être lue, et a été **retirée**) ; `radius{Min,Max,Step,Default}` → un champ `kind:"proximity"` ; `filters[] type:"search"` → `kind:"text"` ; `"proximity"` → `"proximity"` ; `"tree"` (catégories) → `kind:"taxonomy"` (`field` / `taxonomyRef` / `layers` désormais **explicites**) ; `"multiselect-tags"` → `kind:"tag"`. Le filtre catégories n'est migré que si les features portent les identifiants de catégorie (sinon réactivable via `taxonomy.fieldMappings`).

---

## 13. Configuration tableau de données — `modules.table` (plugin)

> ⚠️ **Migration cassante (extraction plugin).** Le tableau de données a été extrait du core vers le plugin MIT `@geoleaf-plugins/table`. La configuration **globale** ne vit plus sous la clé racine `tableConfig` (ni `ui.showTable`) mais sous **`modules.table.*`** — fichier `config/plugins/table.json` référencé par `Files.modules.table`. **Aucun shim** : un profil conservant `tableConfig` à la racine ne charge plus la configuration. Le binding **par couche** `layer.config.table.*` (§7.8) reste, lui, sur la couche. Clés (lues par le plugin) :

| #    | Paramètre                          | Type     | Défaut                                  | Description           | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---- | ---------------------------------- | -------- | --------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 209  | `modules.table.enabled`            | boolean  | `true`                                  | Activer le tableau    | Active le composant de tableau tabulaire qui affiche les features géographiques sous forme de lignes et colonnes en bas de la carte. Quand activé, un bouton ou un panneau permet à l'utilisateur de voir les données sous forme de table, en complément de la vue carte.                                                                                                                                                                                  |
| 210  | `modules.table.defaultVisible`     | boolean  | `false`                                 | Visible au chargement | Détermine si le tableau est affiché dès le chargement de la page (`true`) ou s'il est masqué et doit être ouvert manuellement par l'utilisateur (`false`). Sur mobile, il est recommandé de le masquer par défaut pour économiser l'espace écran.                                                                                                                                                                                                          |
| 211  | `modules.table.pageSize`           | number   | —                                       | Lignes par page       | ⚠️ **Clé dépréciée, sans effet** : le tableau défile sans pages, aucun code ne lit cette clé.                                                                                                                                                                                                                                                                                                                                                              |
| 212  | `modules.table.maxRowsPerLayer`    | number   | `30000`                                 | Max lignes par couche | Limite le nombre total de features affichées dans le tableau pour une couche donnée. Évite de retenir des dizaines de milliers de lignes dans le modèle si une couche contient un très grand nombre de features. Les features au-delà de cette limite sont ignorées dans le tableau (mais restent visibles sur la carte).                                                                                                                                  |
| 213  | `modules.table.enableExportButton` | boolean  | `true`                                  | Bouton export         | Affiche un bouton permettant à l'utilisateur d'exporter les données du tableau en GeoJSON, CSV, KML, GPX ou Excel (`modules.table.exportFormats`). L'export inclut toutes les features visibles (après filtrage) avec les colonnes configurées. Utile pour les utilisateurs qui veulent travailler les données en dehors de l'application.                                                                                                                 |
| 214  | `modules.table.virtualScrolling`   | boolean  | —                                       | Scroll virtuel        | ⚠️ **Clé dépréciée et inerte** — le rendu virtuel se décide sur un SEUIL de lignes, jamais sur cette clé. Elle n'active rien. Autrefois : active le rendu virtuel (seules les lignes visibles dans la fenêtre sont rendues dans le DOM). le rendu virtuel est automatique au-delà du seuil, pour toutes les couches : sans scroll virtuel, le navigateur doit créer des milliers de lignes HTML, ce qui ralentit le rendu et consomme beaucoup de mémoire. |
| 214b | `modules.table.showButton`         | boolean  | `true`                                  | Afficher le bouton    | Affiche ou masque le bouton du tableau dans l'interface.                                                                                                                                                                                                                                                                                                                                                                                                   |
| 214c | `modules.table.exportFormats`      | string[] | `["geojson","csv","kml","gpx","excel"]` | Formats d'export      | Formats offerts par le menu d'export, dans cet ordre. Sans effet si `enableExportButton` vaut `false`.                                                                                                                                                                                                                                                                                                                                                     |
| 214d | `modules.table.csvSeparator`       | string   | `","`                                   | Séparateur CSV        | Séparateur de colonnes de l'export CSV : `","` ou `";"`.                                                                                                                                                                                                                                                                                                                                                                                                   |
| 214e | `modules.table.csvIncludeGeometry` | boolean  | `false`                                 | Géométrie dans le CSV | Ajoute une colonne `__geometry` à l'export CSV.                                                                                                                                                                                                                                                                                                                                                                                                            |
| 214f | `modules.table.exportHeaders`      | string   | `"labels"`                              | Titres du fichier     | Titres des colonnes en CSV et Excel : ceux du tableau (`"labels"`) ou les noms de la source (`"fields"`), pour un fichier lu par un programme.                                                                                                                                                                                                                                                                                                             |

> ⚠️ **Un export ne porte que de la donnée (table 1.2.10).** En CSV, une cellule ou un nom de colonne qui commence par `=`, `+`, `-`, `@`, une tabulation ou un retour chariot est écrit derrière une apostrophe, pour qu'un tableur ne l'exécute pas comme une formule ; un nombre garde son signe (`-5`, `+3.2`), un numéro de téléphone `+33 6 12…` est préfixé. En KML et en GPX, une position qui n'est pas faite de nombres est omise, et un point sans position valide n'écrit pas de géométrie.

---

## 13b. Configuration plugin Print (`@geoleaf-plugins/print`)

Défini dans le `print.json` des plugins du profil — par exemple `profiles/reunion/config/plugins/print.json` (bloc `modules.print`, référencé par `Files.modules.print`). ⚠️ _La clé racine legacy `printConfig` n'est **plus acceptée** depuis la clôture S14 : `modules.<id>` est l'unique forme. Vérifié le 27/07/2026 — `applyModulesCompat`, `LEGACY_ROOT_KEYS` et le repli de `resolveModuleConfig` ont **0 occurrence** dans `packages/core/src/`. Une config posée sur l'ancienne clé est ignorée **en silence**._. Nécessite le chargement du script `@geoleaf-plugins/print` **après** `@geoleaf/core`. Tous les champs sont optionnels ; les valeurs par défaut s'appliquent si la clé est absente.

```jsonc
// config/plugins/print.json
{
    "enabled": true,
    "showButton": true,
    "defaultFormat": "A4",
    "availableFormats": ["A4", "A3"],
    "dpi": 300,
    "exportFormats": ["pdf", "jpg"],
}
```

| N°  | Paramètre                                                                                                                   | Type     | Défaut                 | Titre court            | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 219 | `modules.print.enabled`                                                                                                     | boolean  | `true`                 | Activer le plugin      | Active ou désactive entièrement le plugin d'impression. Quand `false`, le bouton et l'écouteur d'événement ne sont pas enregistrés ; l'API programmatique (`GeoLeaf.Print.*`) reste disponible pour un usage via code.                                                                                                                                                                                                                                                 |
| 220 | `modules.print.showButton`                                                                                                  | boolean  | `true`                 | Afficher le bouton     | Affiche ou masque l'icône imprimante dans l'interface. Repli hérité : `ui.showPrint`, lu seulement quand cette clé est absente.                                                                                                                                                                                                                                                                                                                                        |
| 221 | `modules.print.defaultFormat`                                                                                               | string   | `"A4"`                 | Format par défaut      | Format papier pré-sélectionné à l'ouverture du volet d'impression (ex. `"A4"`, `"A3"`). L'utilisateur peut toujours changer de format dans le volet.                                                                                                                                                                                                                                                                                                                   |
| 222 | `modules.print.availableFormats`                                                                                            | string[] | `["A4","A3"]`          | Formats disponibles    | Liste des formats papier proposés dans le sélecteur du volet d'impression. Ajouter `"A2"`, `"A1"`, `"A0"` ou un format personnalisé en les enregistrant d'abord via `GeoLeaf.Print.registerPageFormat()`.                                                                                                                                                                                                                                                              |
| 223 | `modules.print.dpi`                                                                                                         | number   | `300`                  | Résolution (DPI)       | Résolution d'impression en points par pouce. 300 DPI est le standard « qualité impression » : 1 pouce (25,4 mm) = 300 pixels. Sur mobile, la résolution est automatiquement réduite si la surface canvas dépasse `maxCanvasPxMobile`.                                                                                                                                                                                                                                  |
| 224 | `modules.print.availableDpi`                                                                                                | number[] | `[300]`                | Sans effet             | Clé acceptée et sans effet : le volet d'impression n'a pas de sélecteur de résolution. La résolution d'export se règle par `modules.print.dpi`.                                                                                                                                                                                                                                                                                                                        |
| 225 | `modules.print.margins.top` · `modules.print.margins.right` · `modules.print.margins.bottom` · `modules.print.margins.left` | number   | `10` (mm, chaque côté) | Marges                 | Marges de la planche en millimètres — `{ "top": 10, "right": 10, "bottom": 10, "left": 10 }`. Réduire les marges agrandit la zone carte.                                                                                                                                                                                                                                                                                                                               |
| 226 | `modules.print.includeLegend`                                                                                               | boolean  | `false`                | Légende par défaut     | État par défaut de la case « Légende » dans le volet d'impression. La légende est rendue en ligne sous la carte (même modèle de données que le panneau légende du core). Non disponible si le module legend n'est pas chargé.                                                                                                                                                                                                                                          |
| 227 | `modules.print.includeScale`                                                                                                | boolean  | `true`                 | Échelle par défaut     | État par défaut de la case « Échelle ». La barre d'échelle est incrustée en bas à gauche de la zone carte.                                                                                                                                                                                                                                                                                                                                                             |
| 228 | `modules.print.includeNorthArrow`                                                                                           | boolean  | `true`                 | Flèche nord par défaut | État par défaut de la case « Flèche nord ». La flèche nord SVG est incrustée discrètement en haut à droite de la zone carte.                                                                                                                                                                                                                                                                                                                                           |
| 229 | `modules.print.title`                                                                                                       | string   | `""`                   | Titre pré-rempli       | Titre pré-rempli dans le champ titre du volet d'impression, que l'utilisateur peut modifier avant l'export. Vide, le champ s'ouvre sur le libellé (`label`) du profil actif.                                                                                                                                                                                                                                                                                           |
| 230 | `modules.print.exportFormats`                                                                                               | string[] | `["pdf","jpg"]`        | Formats d'export       | Boutons d'export affichés dans le volet d'impression, dans l'ordre indiqué. Ajouter un format personnalisé (ex. `"png"`) en le déclarant ici et en l'enregistrant via `GeoLeaf.Print.registerExporter()`.                                                                                                                                                                                                                                                              |
| 231 | `modules.print.jpgQuality`                                                                                                  | number   | `0.92`                 | Qualité JPEG           | Qualité de l'export JPEG, passée à `canvas.toBlob` (0 = compression maximale / qualité minimale ; 1 = sans perte). 0.92 offre un bon équilibre taille/qualité.                                                                                                                                                                                                                                                                                                         |
| 232 | `modules.print.serverEndpoint`                                                                                              | string   | —                      | URL repli serveur      | URL de l'endpoint de rendu serveur optionnel. Désactivé par défaut. Quand défini, le plugin bascule automatiquement sur ce serveur si la capture client échoue (canvas contaminé par CORS, WebGL indisponible). Il reçoit tout le style et toutes les entités des sources GeoJSON de la carte, avec leurs attributs ; hors des origines de `GeoLeaf.Sync.setWriteOrigins`, rien ne part. Voir la section « Repli serveur » du README du plugin pour le protocole POST. |
| 233 | `modules.print.serverHeaders`                                                                                               | object   | `{}`                   | En-têtes serveur       | En-têtes HTTP statiques ajoutés à chaque requête vers `serverEndpoint` (ex. la version de votre protocole). 🛑 Jamais de clé ni de jeton dans un profil, que tout visiteur peut lire : le code de l'hôte les pose, avec `serverEndpoint` ([guide de sécurité, §7](GUIDE_SECURITE_INTEGRATEUR.md)) ; ils sont retirés si le profil change l'adresse. Les cookies du navigateur ne partent que vers l'origine de la page.                                                |
| 234 | `modules.print.forceServer`                                                                                                 | boolean  | `false`                | Forcer le serveur      | Sans effet : la clé est déclarée et validée, mais aucun code ne la lit — le repli serveur ne part que si la capture échoue.                                                                                                                                                                                                                                                                                                                                            |
| 235 | `modules.print.maxCanvasPxMobile`                                                                                           | number   | `16 000 000`           | Plafond canvas mobile  | Surface canvas maximale (en pixels) sur les appareils mobiles. Au-delà, le DPI est réduit automatiquement pour rester dans cette limite. 16 Mpx correspond à la limite d'iOS Safari.                                                                                                                                                                                                                                                                                   |

> Pour les détails d'intégration (API programmatique, prérequis CORS, repli serveur, comportement mobile, extensibilité), voir le [README du plugin](../../packages/plugins/print/README.md).

---

## 13c. Configuration plugin Measure (`@geoleaf-plugins/measure`)

Défini dans `config/plugins/measure.json` (bloc `modules.measure`, référencé par `Files.modules.measure`). ⚠️ _La clé racine legacy `measureConfig` n'est **plus acceptée** depuis la clôture S14 : `modules.<id>` est l'unique forme. Vérifié le 27/07/2026 — `applyModulesCompat`, `LEGACY_ROOT_KEYS` et le repli de `resolveModuleConfig` ont **0 occurrence** dans `packages/core/src/`. Une config posée sur l'ancienne clé est ignorée **en silence**._. Nécessite le chargement du script `@geoleaf-plugins/measure` **après** `@geoleaf/core`. Tous les champs sont optionnels ; les valeurs par défaut s'appliquent si la clé est absente.

```jsonc
// config/plugins/measure.json
{
    "enabled": true,
    "showButton": true,
    "defaultDistanceUnit": "km",
    "defaultAreaUnit": "ha",
    "enabledTools": ["distance", "polygon", "circle", "gps"],
    "tooltipDefaultSize": { "width": 160, "height": 80 },
}
```

| #    | Paramètre                                                             | Type     | Défaut                                                              | Libellé court            | Description longue                                                                                                                                                                                                                                                     |
| ---- | --------------------------------------------------------------------- | -------- | ------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 236  | `modules.measure.enabled`                                             | boolean  | `true`                                                              | Activer le plugin        | Active ou désactive entièrement le plugin. Quand `false`, les fonctions et les écouteurs d'événements ne sont pas enregistrés ; l'API programmatique (`GeoLeaf.Measure.*`) reste disponible.                                                                           |
| 237  | `modules.measure.showButton`                                          | boolean  | `true`                                                              | Afficher le bouton       | Affiche ou masque le bouton de mesure dans l'interface. Repli hérité : `ui.showMeasure`, lu seulement quand cette clé est absente.                                                                                                                                     |
| 238  | `modules.measure.position`                                            | string   | `"left"`                                                            | Emplacement du bouton    | Sans effet : la clé est déclarée, mais aucun code ne la lit.                                                                                                                                                                                                           |
| 240  | `modules.measure.defaultDistanceUnit`                                 | string   | `"auto"`                                                            | Unité de distance        | Unité de distance affichée à l'ouverture : `"m"`, `"km"` ou `"auto"`. L'utilisateur peut en changer depuis le sous-menu.                                                                                                                                               |
| 241  | `modules.measure.defaultAreaUnit`                                     | string   | `"auto"`                                                            | Unité de surface         | Unité de surface affichée à l'ouverture : `"m2"`, `"ha"`, `"km2"` ou `"auto"`. L'utilisateur peut en changer depuis le sous-menu.                                                                                                                                      |
| 242  | `modules.measure.snapPx`                                              | number   | `12`                                                                | Tolérance d'accroche     | Tolérance, en pixels, pour refermer un polygone sur son premier sommet (minimum `1`).                                                                                                                                                                                  |
| 243  | `modules.measure.circleSteps`                                         | number   | `64`                                                                | Segments d'un cercle     | Nombre de segments qui approchent un cercle, borné entre `8` et `256`.                                                                                                                                                                                                 |
| 244  | `modules.measure.enabledTools`                                        | string[] | `["distance","rect","circle","polygon","gps","annotation-tooltip"]` | Outils actifs            | Outils proposés dans le sous-menu. Omettre un outil le masque ; un identifiant inconnu est écarté.                                                                                                                                                                     |
| 245  | `modules.measure.tooltipDefaultSize.width`                            | number   | `160`                                                               | Largeur d'une annotation | Largeur, en pixels CSS, d'une annotation à sa création. L'utilisateur peut la redimensionner.                                                                                                                                                                          |
| 246  | `modules.measure.tooltipDefaultSize.height`                           | number   | `80`                                                                | Hauteur d'une annotation | Hauteur, en pixels CSS, d'une annotation à sa création.                                                                                                                                                                                                                |
| 247  | `modules.measure.labelMaxChars`                                       | number   | `120`                                                               | Longueur d'un libellé    | Sans effet : la clé est déclarée, mais aucun code ne la lit.                                                                                                                                                                                                           |
| 248  | `modules.measure.persist`                                             | boolean  | `true`                                                              | Persistance locale       | Recopie les mesures dans `localStorage`. L'écriture est différée (~300 ms) et vidée quand la page est masquée ou quittée : une mesure terminée juste avant un rechargement est conservée.                                                                              |
| 249  | `modules.measure.storageKey`                                          | string   | `"geoleaf.measure.fc"`                                              | Clé de persistance       | Clé `localStorage` sous laquelle les mesures sont conservées. Elle commence par `geoleaf.measure` ; une autre clé `x` devient `geoleaf.measure.x`, et la console le dit. Les mesures gardées sous l'ancienne clé sont encore lues, puis enregistrées sous la nouvelle. |
| 250  | `modules.measure.maxFeatures`                                         | number   | `500`                                                               | Plafond de mesures       | Nombre maximal de mesures conservées (minimum `1`).                                                                                                                                                                                                                    |
| 251  | `modules.measure.gpsCloseThresholdM`                                  | number   | `15`                                                                | Seuil de fermeture GPS   | Distance au point de départ, en mètres, en deçà de laquelle un tracé GPS se voit proposer d'être refermé en polygone.                                                                                                                                                  |
| 252  | `modules.measure.gpsMaxJumpMps`                                       | number   | `25`                                                                | Vitesse maximale GPS     | Vitesse, en mètres par seconde, au-delà de laquelle un point GPS est rejeté comme aberrant.                                                                                                                                                                            |
| 252a | `modules.measure.decimals.distance` · `modules.measure.decimals.area` | number   | —                                                                   | Décimales affichées      | Décimales fixes des distances et des surfaces, chacune à part (entier de 0 à 20). Absentes, la précision suit la grandeur : trois chiffres significatifs (`4,31 km`, `43,1 km`, `431 km`).                                                                             |
| 252b | `modules.measure.exportFileName`                                      | string   | `"mesures.geojson"`                                                 | Nom du fichier exporté   | Nom par défaut du fichier GeoJSON exporté, extension comprise.                                                                                                                                                                                                         |

> Pour les détails d'intégration (API programmatique, intégration print, GPS, annotations), voir le [README du plugin](../../packages/plugins/measure/README.md).

---

## 13d. Configuration plugin Editor (`@geoleaf-plugins/editor`)

Défini dans `config/plugins/editor.json` (bloc `modules.editor`, référencé par `Files.modules.editor`). ⚠️ _La clé racine legacy `editorConfig` n'est **plus acceptée** depuis la clôture S14 : `modules.<id>` est l'unique forme. Vérifié le 27/07/2026 — `applyModulesCompat`, `LEGACY_ROOT_KEYS` et le repli de `resolveModuleConfig` ont **0 occurrence** dans `packages/core/src/`. Une config posée sur l'ancienne clé est ignorée **en silence**._. Nécessite le chargement du script `@geoleaf-plugins/editor` **après** `@geoleaf/core` ; envoi différé hors ligne par la capacité `modules.offline` du core. Tous les champs sont optionnels. Le moteur de dessin **Terra Draw est chargé en lazy** (chunk séparé téléchargé à la 1ʳᵉ activation d'un outil — déployer tous les `dist/*.js` ensemble).

Une couche devient éditable via un bloc `edition` (`create` / `update` / `delete`, chacun **absent ≡ refusé**) + `editableGeometryTypes` + un bloc `write` (la cible d'envoi) dans sa définition de couche. Les **champs saisissables** ne sont plus déclarés à part : ce sont les entrées de `attributes.fields[]` qui portent un bloc `edit`.

🛑 **`write.endpoint` est une adresse http(s) sans requête ni fragment** (core 3.32.0) — absolue, ou relative à l'adresse du document. Une adresse qui porte un `?` ou un `#` est **refusée** : la couche n'est pas inscriptible, rien n'est envoyé, les saisies restent sur l'appareil, mises de côté, et la console nomme la couche et le motif. Le moteur ajoute lui-même à l'adresse le filtre de la ligne qu'il modifie ou supprime ; derrière un `#` ce filtre ne quittait pas le navigateur, et la requête atteignait toute la collection. Un paramètre que le serveur exige ne s'écrit donc pas dans `write.endpoint`. L'hôte peut en outre lister, dans son code, les origines où la page écrit : `GeoLeaf.Sync.setWriteOrigins(["https://api.example.org"])` — avec une liste, une couche dont l'adresse est sur une autre origine n'est pas inscriptible (l'origine de la page reste toujours admise) ; sans liste, toute origine est acceptée et la première écriture hors de l'origine de la page est dite une fois dans la console. Cette liste ne se déclare jamais dans un profil.

⚠️ **La clé `formSchema` n'existe plus, et le schéma la REFUSE** — un profil qui la porte encore échoue à `npm run validate:profiles`. C'était une seconde liste de champs, parallèle à `attributes.fields[]` et réconciliée avec elle par rien. Le modèle est désormais : **une liste, deux projections** — `display` pour lire, `edit` pour capturer.

```json
{
    "field": "properties.statut",
    "label": "Statut",
    "primitive": "string",
    "widget": "badge",
    "display": { "surfaces": ["popup", "sidepanel"] },
    "edit": {
        "widget": "dropdown",
        "options": { "options": [{ "value": "Ouvert", "label": "Ouvert" }] }
    }
}
```

`widget` sert les DEUX projections ; `edit.widget` ne se déclare que là où la lecture et la saisie divergent réellement — ci-dessus, une pastille colorée qui se saisit dans une liste déroulante. `edit.options` est alors typé par `edit.widget`, jamais par le widget d'affichage, et le schéma exige l'un dès que l'autre est là.

**Une liste de choix chargée par URL — `fetchOptions`.** Au lieu de `options`, le bloc d'options d'un champ `dropdown` (sur le champ, ou sur `edit.options`) peut déclarer `"fetchOptions": "https://data.example.org/listes/statut.json"` : une URL qui rend un tableau JSON `[{ "value": …, "label": "…" }]`. **La liste est gardée pour le hors-réseau** (3.10.0) : la préparation hors ligne (le bouton de téléchargement, `CacheManager.cacheProfile`) la récupère avec les couches choisies, et tout formulaire ouvert en ligne la garde aussi ; hors réseau, le menu la lit sur l'appareil, sans requête. Elle est rangée là où le budget de cache n'évince rien, et rafraîchie en ligne derrière l'affichage. Une liste `options` déclarée **à côté** de `fetchOptions` sert de repli quand la liste ne se charge pas. La valeur que l'entité porte reste toujours offerte et sélectionnée, même absente de la liste reçue. La requête part par le `fetch` de la page : un connecteur qui authentifie son origine l'authentifie aussi.

⚠️ **Déclarer `edit` sur un seul champ oblige la couche à déclarer `edition.update: true` ET son bloc `write`** — c'est la règle **A14**, exprimée en JSON Schema pur.

```jsonc
// config/plugins/editor.json
{
    "enabled": true,
    "enabledTools": ["point", "line", "polyline", "polygon", "select", "undo", "redo", "delete"],
    "api": {
        "baseUrl": "https://api.example.com",
        "timeoutMs": 8000,
    },
    "persistence": { "mode": "auto", "dialect": "rest", "conflictResolution": "prompt" },
}
```

| #    | Paramètre                                       | Type           | Défaut                                                                  | Rôle                    | Description                                                                                                                                                                                                                                                                                                                                      |
| ---- | ----------------------------------------------- | -------------- | ----------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 253  | `modules.editor.enabled`                        | boolean        | `true`                                                                  | Activer le plugin       | Active ou désactive entièrement le plugin.                                                                                                                                                                                                                                                                                                       |
| 254  | `modules.editor.showButton`                     | boolean        | `true`                                                                  | Afficher le bouton      | Affiche l'icône « Édition » dans l'interface. Repli hérité : `ui.showEditor`, lu seulement quand cette clé est absente.                                                                                                                                                                                                                          |
| 254a | `modules.editor.poiAddDefaultPosition`          | string         | `"placement-mode"`                                                      | Origine du nouveau POI  | `"geolocation"` ouvre le formulaire à la position de l'utilisateur dès le choix de l'outil Point, quand elle est connue, et **retombe sur la carte** sinon ; `"placement-mode"` demande un tap sur la carte. ⚠️ Absorbé de `modules.addpoi.defaultPosition`, que le core lisait.                                                                 |
| 256  | `modules.editor.enabledTools`                   | string[]       | `["point","line","polyline","polygon","select","undo","redo","delete"]` | Outils affichés         | Sous-ensemble d'outils : `point`, `line`, `polyline`, `polygon`, `select`, `undo`, `redo`, `delete`.                                                                                                                                                                                                                                             |
| 257  | `modules.editor.snapPx`                         | number         | `12`                                                                    | Rayon de snap           | Tolérance (px) pour le raccrochage au 1ᵉʳ sommet d'un polygone.                                                                                                                                                                                                                                                                                  |
| 257b | `modules.editor.poiSnapMeters`                  | number         | `50`                                                                    | Garde-fou de doublon    | Rayon en **mètres** : toucher la carte à moins de cette distance d'une entité existante d'une couche point éditable accroche dessus et remonte son identité, au lieu de créer un doublon. `0` désactive. ⚠️ **Distinct de `snapPx`**, qui est un confort de tracé en pixels.                                                                     |
| 257c | `modules.editor.showExport`                     | boolean        | `true`                                                                  | Bouton d'export session | Affiche le bouton « exporter cette session » — télécharge en GeoJSON les entités créées **depuis le chargement de la page**. ⚠️ Le suivi est en mémoire : un rechargement vide la liste.                                                                                                                                                         |
| 258  | `modules.editor.vertexHandleSize`               | number         | `8`                                                                     | Taille poignée sommet   | Rayon (px) des poignées de sommets. Borné à [4, 24].                                                                                                                                                                                                                                                                                             |
| 259  | `modules.editor.midpointHandleSize`             | number         | `5`                                                                     | Taille poignée milieu   | Rayon (px) des poignées de points milieux. Borné à [3, 20].                                                                                                                                                                                                                                                                                      |
| 260  | `modules.editor.minVerticesLineString`          | number         | `2`                                                                     | Min sommets ligne       | Nombre minimal de sommets d'une LineString (suppression bloquée en deçà).                                                                                                                                                                                                                                                                        |
| 261  | `modules.editor.minVerticesPolygon`             | number         | `3`                                                                     | Min sommets polygone    | Nombre minimal de sommets d'un Polygon.                                                                                                                                                                                                                                                                                                          |
| 262  | `modules.editor.api.baseUrl`                    | string         | —                                                                       | URL backend             | Base des requêtes de persistance : adresse http(s), sans `?` ni `#`, sur une origine que l'hôte admet (`GeoLeaf.Sync.setWriteOrigins`) ; sinon rien n'est envoyé, et l'utilisateur est prévenu. Une redirection n'est pas suivie. Absente : le chemin direct n'a pas de cible et refuse (`no-target`) ; un `""` écrit vaut l'origine de la page. |
| 263  | `modules.editor.api.authHeader`                 | string \| null | `null`                                                                  | En-tête Authorization   | Valeur d'en-tête `Authorization`. 🛑 Jamais dans un profil, que tout visiteur peut lire : le code de l'hôte la pose avec `baseUrl` ([guide de sécurité, §7](GUIDE_SECURITE_INTEGRATEUR.md)) ; elle est retirée si le profil change l'adresse. Pour un jeton par utilisateur, employer le greffon `connector`.                                    |
| 264  | `modules.editor.api.timeoutMs`                  | number         | `8000`                                                                  | Timeout réseau          | Délai (ms) d'une écriture DIRECTE. Une écriture tenue par la file part sous le budget du core.                                                                                                                                                                                                                                                   |
| 265  | `modules.editor.api.geometryProperty`           | string         | `"geom"`                                                                | Clé géométrie           | Nom de la propriété géométrie dans le dialecte `"collection"`.                                                                                                                                                                                                                                                                                   |
| 266  | `modules.editor.persistence.mode`               | string         | `"auto"`                                                                | Stratégie persistance   | `"auto"` : la file dès que ce poste peut tenir les écritures de la couche (capacité hors ligne active et couche portée par le profil), sinon l'adaptateur direct — **être en ligne ou non n'entre pas en compte**, et une écriture ne change jamais de chemin. `"online"` : toujours l'adaptateur direct. `"offline"` : toujours la file.        |
| 267  | `modules.editor.persistence.dialect`            | string         | `"rest"`                                                                | Dialecte backend        | `"rest"` (enveloppe `{feature, layerId}`) ou `"collection"` (corps plat OGC/PostgREST, création seule).                                                                                                                                                                                                                                          |
| 268  | `modules.editor.persistence.conflictResolution` | string         | `"prompt"`                                                              | Résolution conflit 409  | `"client-wins"`, `"server-wins"` ou `"prompt"` (dialogue de fusion), pour une écriture DIRECTE. La file hors ligne suit la politique du core, sans dialogue.                                                                                                                                                                                     |
| 269  | `modules.editor.undoStackSize`                  | number         | `100`                                                                   | Profondeur undo/redo    | Nombre max d'opérations annulables par session.                                                                                                                                                                                                                                                                                                  |
| 270  | `modules.editor.modal.desktopBreakpointPx`      | number         | `768`                                                                   | Seuil modal/drawer      | Largeur (px) : ≥ valeur → modal centré ; < valeur → drawer plein écran.                                                                                                                                                                                                                                                                          |
| 271  | `modules.editor.modal.maxWidthPx`               | number         | `640`                                                                   | Largeur max modal       | Largeur maximale (px) du modal desktop.                                                                                                                                                                                                                                                                                                          |
| 272  | `modules.editor.confirmDelete`                  | boolean        | `true`                                                                  | Confirmer suppression   | Dialogue de confirmation avant suppression d'une entité.                                                                                                                                                                                                                                                                                         |
| 273  | `modules.editor.confirmCancelOnDirty`           | boolean        | `true`                                                                  | Confirmer abandon       | Confirmation à la fermeture d'un formulaire modifié non enregistré.                                                                                                                                                                                                                                                                              |
| 274  | `modules.editor.defaultLayer`                   | string \| null | `null`                                                                  | Couche pré-sélectionnée | ID de couche pré-sélectionnée dans le dropdown (`null` : la seule couche compatible s'il n'y en a qu'une, sinon l'utilisateur choisit).                                                                                                                                                                                                          |
| 275  | `modules.editor.eventNamespace`                 | string         | `"editor"`                                                              | Préfixe events          | Sans effet : la clé est déclarée et validée, mais aucun code ne la lit — les noms des événements émis sont fixes.                                                                                                                                                                                                                                |

> Pour les détails d'intégration (API `GeoLeaf.Editor.*`, dialectes de persistance, note de migration AddPOI, notes de sécurité, budget bundle lazy), voir le [README du plugin](../../packages/plugins/editor/README.md).

---

## 13e. Configuration plugin Isochrone (`@geoleaf-plugins/isochrone`)

Défini dans `config/plugins/isochrone.json` (bloc `modules.isochrone`, référencé par `Files.modules.isochrone`). Affiche les zones atteignables en un temps donné depuis un point de la carte : un **moteur de routage** les calcule, le plugin pose la question, dessine la réponse et crédite la donnée. Nécessite le chargement de `@geoleaf-plugins/isochrone` **après** `@geoleaf/core`. Tous les champs sont optionnels, et **chaque clé retombe seule sur son défaut** : une valeur inutilisable coûte au profil cette clé, et aucune autre.

```jsonc
// config/plugins/isochrone.json
{
    "enabled": true,
    "mode": "foot",
    "durations": [5, 10, 15],
    "zIndex": 70,
}
```

> 🛑 **Un profil est un fichier servi à tout visiteur : aucune clé de moteur ne s'écrit dans ce bloc**, ni dans `endpoint`, ni ailleurs. Une clé se donne à l'exécution, par `GeoLeaf.Isochrone.configure({ endpoint, query })` — voir le README du paquet. **`endpoint` et `query` vont ensemble** (1.0.7) : une `query` non vide donnée sans `endpoint` est refusée (`configure()` rend `false`, la console le dit), parce qu'elle partirait vers l'adresse du profil.
>
> ⚠️ **Une adresse refusée n'est jamais remplacée.** `endpoint` vide ne nomme aucun moteur, et rien ne se calcule ; une valeur qui ne commence pas par `https://`, illisible, ou qui porte un identifiant (`https://user:secret@hôte`) est **refusée**, et le plugin n'a alors aucun moteur. De même, un `provider` inconnu n'est jamais remplacé par un autre moteur.
>
> ⚠️ **Sans `endpoint`, il n'y a pas de moteur** (3.0.0) : la console nomme la clé à poser. Le serveur public de FOSSGIS (`https://valhalla1.openstreetmap.de`) se déclare comme un autre, [sous ses conditions](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/) : 10 requêtes par minute pour toute l'application, un crédit avec lien, pas d'usage commercial essentiel. Il plafonne la durée à 60 minutes ; au-delà, la demande part et revient refusée, avec un message qui le dit. Une application en service déclare son propre moteur.

| #    | Paramètre                       | Type     | Défaut                                                                                     | Libellé court          | Description longue                                                                                                                                                                                                                      |
| ---- | ------------------------------- | -------- | ------------------------------------------------------------------------------------------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 275a | `modules.isochrone.enabled`     | boolean  | `true`                                                                                     | Activer le plugin      | `false` : le plugin reste chargé, `GeoLeaf.Isochrone.open()` rend `false` et n'ouvre rien. Le bouton suit `showButton` seule.                                                                                                           |
| 275b | `modules.isochrone.showButton`  | boolean  | `true`                                                                                     | Afficher le bouton     | Affiche le bouton. Le bouton est visible tant que le profil ne dit pas le contraire : un profil qui ne mentionne pas le module l'a.                                                                                                     |
| 275c | `modules.isochrone.provider`    | string   | `"valhalla"`                                                                               | Moteur interrogé       | `valhalla`, `ign` (France, sans clé, voiture et piéton) ou un fournisseur enregistré. Un nom inconnu est **refusé**, jamais remplacé. Vide ou non textuel : retombe sur le défaut.                                                      |
| 275d | `modules.isochrone.endpoint`    | string   | `""`                                                                                       | Adresse du moteur      | Adresse de base du moteur. Vide : aucun moteur, rien ne se calcule. Hors `https://` : **refusée**, sans repli.                                                                                                                          |
| 275e | `modules.isochrone.timeoutMs`   | number   | `10000`                                                                                    | Délai par requête (ms) | Temps accordé au moteur pour chaque requête. Une valeur nulle, négative ou non finie retombe sur le défaut.                                                                                                                             |
| 275f | `modules.isochrone.mode`        | string   | `"car"`                                                                                    | Mode proposé d'abord   | Mode coché à l'ouverture : `"car"`, `"foot"` ou `"bike"`. Inconnu : `"car"` ; absent de `modes` : le premier proposé.                                                                                                                   |
| 275g | `modules.isochrone.modes`       | string[] | `["car", "foot", "bike"]`                                                                  | Modes proposés         | Modes de déplacement offerts dans la fenêtre. Un nom inconnu est écarté ; liste vide : les trois.                                                                                                                                       |
| 275h | `modules.isochrone.durations`   | number[] | `[5, 10, 15]`                                                                              | Durées proposées       | Durées offertes, en minutes entières et positives, triées et toutes cochées à l'ouverture. Toute autre valeur est écartée ; liste vide : le défaut. Une durée au-delà de ce que le fournisseur accepte est refusée avant toute requête. |
| 275i | `modules.isochrone.maxLayers`   | number   | `8`                                                                                        | Plafond de zones       | Nombre maximal de zones affichées, entier de 1 à 99. Un calcul qui le dépasserait est refusé avant toute requête, avec le plafond dans le message.                                                                                      |
| 275j | `modules.isochrone.zIndex`      | number   | `50`                                                                                       | Rang de base           | Place les zones parmi les couches du profil : elles vivent strictement entre `zIndex` et `zIndex + 1`. Le défaut les pose au-dessus de polygones rangés entre 10 et 50 et sous des points à 90 et plus (§7.1).                          |
| 275k | `modules.isochrone.palette`     | string[] | `["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9", "#e66767"]` | Couleurs des zones     | Couleurs données aux zones, écrites `#rrggbb`. Une zone prend la première qu'aucune autre ne porte, et la garde. Toute autre écriture est écartée ; liste vide : le défaut.                                                             |
| 275l | `modules.isochrone.fillOpacity` | number   | `0.25`                                                                                     | Opacité du fond        | Opacité initiale du fond d'une zone, de 0 à 1. L'utilisateur la règle ensuite zone par zone ; le contour reste opaque.                                                                                                                  |
| 275m | `modules.isochrone.clientId`    | string   | `"geoleaf.dev"`                                                                            | Nom donné au moteur    | Nom envoyé en `X-Client-Id` à `valhalla1.openstreetmap.de`, qui demande aux logiciels de s'identifier, et à aucun autre serveur. Y mettre celui de l'application. Un nom qu'un en-tête ne peut porter retombe sur le défaut.            |

> Pour l'API `GeoLeaf.Isochrone.*`, la porte d'une clé, le fournisseur livré et le branchement d'un autre moteur, voir le [README du plugin](../../packages/plugins/isochrone/README.md).

---

## 13f. Configuration plugin Routing (`@geoleaf-plugins/routing`)

Défini dans `config/plugins/routing.json` (bloc `modules.routing`, référencé par `Files.modules.routing`). Calcule un itinéraire entre deux points ou plus : un **moteur de routage externe** le calcule, le plugin compose les étapes, normalise la réponse quel que soit le moteur et la publie dans une couche du profil. Le panneau d'itinéraire s'ouvre par l'action « Itinéraire vers ici » d'une fiche, ou par le bouton quand `showButton` l'affiche. Nécessite le chargement de `@geoleaf-plugins/routing` **après** `@geoleaf/core`. Tous les champs sont optionnels.

```jsonc
// config/plugins/routing.json
{
    "enabled": true,
    "showButton": true,
    "profile": "car",
    "labelField": ["Name", "NAME"],
}
```

> ⚠️ **Une adresse refusée n'est jamais remplacée.** `endpoint` vide ne nomme aucun moteur, et rien ne se calcule ; une valeur qui ne commence pas par `https://` est **refusée**, jamais remplacée en silence — une requête de routage porte où quelqu'un se trouve et où il va. De même, un `provider` sans adaptateur enregistré ne donne aucun moteur, jamais un autre.
>
> 🛑 **Une clé de moteur ne s'écrit pas dans ce bloc** : elle se donne à l'exécution, par `GeoLeaf.Routing.configure({ endpoint, query })`. `endpoint` et `query` vont ensemble (1.2.1) : une `query` non vide donnée sans `endpoint` est refusée (`configure()` rend `false`, la console le dit), parce qu'elle partirait vers l'adresse du profil.
>
> ⚠️ **`labelField` porte une contrainte qu'aucun schéma n'exprime** : la propriété qu'il nomme doit aussi figurer dans le `payloadFields` du widget `action` de la couche. Sans les deux, la destination arrive sans nom. Il accepte une liste, parce que les couches d'un même profil ne nomment pas toutes leur libellé de la même façon : la première propriété présente et non vide gagne.
>
> ⚠️ **`showButton` est fermé par défaut**, contrairement aux autres plugins : le panneau s'ouvre d'abord depuis une fiche.

| #    | Paramètre                             | Type               | Défaut            | Libellé court           | Description longue                                                                                                                                                                                                           |
| ---- | ------------------------------------- | ------------------ | ----------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 276a | `modules.routing.enabled`             | boolean            | `true`            | Activer le plugin       | Active le plugin.                                                                                                                                                                                                            |
| 276b | `modules.routing.showButton`          | boolean            | `false`           | Afficher le bouton      | Affiche le point d'entrée dans l'interface. Fermé par défaut : le panneau s'ouvre depuis l'action « Itinéraire vers ici » d'une fiche.                                                                                       |
| 276c | `modules.routing.provider`            | string             | `"valhalla"`      | Moteur interrogé        | `"valhalla"`, `"osrm"`, `"ign"` (France, sans vélo), `"brouter"` ou l'id d'un fournisseur enregistré. Un id sans adaptateur enregistré ne donne aucun moteur — **aucune substitution silencieuse**.                          |
| 276d | `modules.routing.endpoint`            | string             | `""`              | Adresse du moteur       | Adresse de base du moteur. Vide : aucun moteur, rien ne se calcule. Hors `https://` : **refusée**, sans repli.                                                                                                               |
| 276e | `modules.routing.timeoutMs`           | number             | `10000`           | Délai par requête (ms)  | Délai avant abandon de la requête. Une valeur nulle, négative ou non finie retombe sur le défaut.                                                                                                                            |
| 276f | `modules.routing.profile`             | string             | `"car"`           | Mode de déplacement     | Mode demandé au moteur : `"car"`, `"foot"`, `"bike"` ou `"hike"` (randonnée). Un mode inconnu retombe sur `"car"` ; il n'est jamais transmis au moteur.                                                                      |
| 276g | `modules.routing.maxWaypoints`        | number             | `10`              | Plafond d'étapes        | Nombre maximal d'étapes, départ et arrivée compris. Au-delà, l'ajout est refusé avec la limite nommée. Sous 2 : retombe sur le défaut.                                                                                       |
| 276h | `modules.routing.layerId`             | string             | `"routing-route"` | Couche du tracé         | Couche du profil où le tracé est publié. Si le profil ne la déclare pas, la publication est refusée, et le dit.                                                                                                              |
| 276i | `modules.routing.labelField`          | string \| string[] | `"name"`          | Propriété du libellé    | Propriété(s) du point portant son libellé, par ordre de préférence. Doit aussi figurer dans le `payloadFields` du widget `action`.                                                                                           |
| 276j | `modules.routing.modes`               | string[]           | `[]`              | Modes proposés          | Modes de déplacement au choix dans le volet, dans cet ordre. Sous deux modes, aucun sélecteur. Si `profile` n'y figure pas, le premier est choisi.                                                                           |
| 276k | `modules.routing.maxHikingDifficulty` | number             | `3`               | Difficulté des sentiers | Sentier le plus difficile accepté en `"hike"`, de 0 à 6 (échelle SAC). Transmis à Valhalla et à BRouter. Hors plage : retombe sur `3`.                                                                                       |
| 276l | `modules.routing.clientId`            | string             | `"geoleaf.dev"`   | Nom donné au moteur     | Nom envoyé en `X-Client-Id` à `valhalla1.openstreetmap.de`, qui demande aux logiciels de s'identifier, et à aucun autre serveur. Y mettre celui de l'application. Un nom qu'un en-tête ne peut porter retombe sur le défaut. |

> Pour l'API `GeoLeaf.Routing.*`, les fournisseurs livrés, leur crédit et le branchement d'un autre moteur, voir le [README du plugin](../../packages/plugins/routing/README.md).

---

## 13g. Configuration plugin Navigation (`@geoleaf-plugins/navigation`)

Défini dans `config/plugins/navigation.json` (bloc `modules.navigation`, référencé par `Files.modules.navigation`). Guide pas à pas sur un itinéraire calculé par `@geoleaf-plugins/routing` : suit la position, annonce la prochaine manœuvre, et recalcule quand l'utilisateur quitte le tracé. Le guidage s'ouvre depuis le panneau d'itinéraire de `routing`. Nécessite le chargement de `@geoleaf-plugins/navigation` **après** `@geoleaf/core`. Tous les champs sont optionnels.

```jsonc
// config/plugins/navigation.json
{
    "enabled": true,
    "voiceEnabled": true,
    "keepScreenAwake": true,
}
```

> ⚠️ **Une valeur hors bornes retombe sur son défaut — ni honorée, ni levée.** `confirmExit: 0` ferait de chaque relevé bruité une sortie confirmée, donc un itinéraire recalculé à chaque seconde ; `arrivalRadiusMetres: -5` rendrait l'arrivée inatteignable.
>
> ⚠️ **`offRouteThresholdMetres` doit rester plus large que `arrivalRadiusMetres`** : un véhicule arrêté à une étape est souvent plus loin de la route que de l'étape, et si les deux seuils se croisent, chaque arrivée se lit comme une sortie de tracé.
>
> ⚠️ **`maxRetryFixes` inférieur à `retryAfterFixes` est relevé à celui-ci** : chaque valeur est valide seule, mais l'attente rétrécirait à chaque échec au lieu de croître.

| #    | Paramètre                                    | Type    | Défaut | Libellé court            | Description longue                                                                                                                                |
| ---- | -------------------------------------------- | ------- | ------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 277a | `modules.navigation.enabled`                 | boolean | `true` | Activer le plugin        | Active le plugin.                                                                                                                                 |
| 277c | `modules.navigation.arrivalRadiusMetres`     | number  | `30`   | Rayon d'arrivée (m)      | Distance sous laquelle une étape compte comme atteinte. Trop petit, on ne l'atteint jamais ; trop grand, on l'annonce tôt. Au moins 1.            |
| 277d | `modules.navigation.offRouteThresholdMetres` | number  | `40`   | Seuil hors tracé (m)     | Distance au tracé au-delà de laquelle un relevé compte comme hors tracé. Au moins 1.                                                              |
| 277e | `modules.navigation.confirmExit`             | number  | `3`    | Confirmer une sortie     | Relevés consécutifs hors tracé avant de confirmer une sortie et de recalculer. `1` : aucune confirmation.                                         |
| 277f | `modules.navigation.confirmReturn`           | number  | `2`    | Confirmer un retour      | Relevés consécutifs sur le tracé avant de confirmer un retour — plus bas que la sortie, délibérément.                                             |
| 277g | `modules.navigation.retryAfterFixes`         | number  | `2`    | Première attente         | Relevés d'attente avant la première nouvelle tentative de recalcul après un échec.                                                                |
| 277h | `modules.navigation.maxRetryFixes`           | number  | `8`    | Attente maximale         | Plafond de l'attente, qui double à chaque échec. Sous `retryAfterFixes`, relevé à celui-ci.                                                       |
| 277i | `modules.navigation.voiceEnabled`            | boolean | `true` | Annonces vocales         | État de départ des annonces. Reste commutable en cours de guidage ; couper interrompt ce qui parle.                                               |
| 277j | `modules.navigation.voiceAnnounceAtMetres`   | number  | `200`  | Distance d'annonce (m)   | Distance à laquelle une manœuvre est annoncée une première fois. Au moins 1.                                                                      |
| 277k | `modules.navigation.keepScreenAwake`         | boolean | `true` | Écran allumé             | Maintient l'écran allumé pendant le guidage. Un confort, jamais un prérequis : un refus du navigateur est sans effet sur le guidage.              |
| 277l | `modules.navigation.followZoom`              | number  | `17.5` | Zoom de suivi            | Zoom tenu pendant le suivi, de 1 à 22. Réappliqué à chaque relevé : un zoom manuel est ramené au cadrage en moins d'une seconde.                  |
| 277m | `modules.navigation.followPitch`             | number  | `60`   | Inclinaison de suivi     | Inclinaison tenue pendant le suivi, de 0 à 80 — la limite du moteur de rendu.                                                                     |
| 277n | `modules.navigation.cameraMaxTransitionMs`   | number  | `1000` | Transition maximale (ms) | Plafond d'une transition de caméra, de 1 à 5000 ms. Au-delà de l'écart entre deux relevés, chaque mouvement arrive en retard et la caméra traîne. |

> Pour l'API `GeoLeaf.Navigation.*`, l'entrée dans le guidage et les annonces vocales, voir le [README du plugin](../../packages/plugins/navigation/README.md).

---

## 13h. Configuration plugin Position Share (`@geoleaf-plugins/position-share`)

Défini dans `config/plugins/position-share.json` (bloc `modules.position-share`, référencé par `Files.modules.position-share`). Envoie la position GPS de l'utilisateur à un serveur, par un transport interchangeable, et peut afficher celle des autres utilisateurs. Nécessite le chargement de `@geoleaf-plugins/position-share` **après** `@geoleaf/core`.

```jsonc
// config/plugins/position-share.json
{
    "enabled": true,
    "mode": "manual",
    "transport": "http",
    "endpoint": "https://example.invalid/positions",
}
```

> 🛑 **`enabled` ET `mode` sont fermés par défaut, et la redondance est voulue.** Ce plugin transporte la position d'une personne : aucun profil à moitié rempli ne doit pouvoir déclencher une émission. Il faut `enabled: true` **et** un `mode` autre que `"off"`.
>
> ⚠️ **Rien ne part page masquée** (onglet en arrière-plan, téléphone verrouillé) depuis la 1.1.0, sans réglage : la page qui revient envoie aussitôt. L'arrêt efface la dernière position : une reprise n'envoie jamais celle d'un tour précédent.
>
> ⚠️ **`endpoint` et `channel` n'ont aucun défaut** : chacun est requis par exactement un transport — `endpoint` pour `"http"`, `channel` pour `"websocket"`. Un `transport` inconnu n'est pas une erreur de configuration — un transport tiers s'enregistre à l'exécution — : il n'émet rien, et un message le nomme.

| #    | Paramètre                                    | Type     | Défaut      | Libellé court                       | Description longue                                                                                                                                                                                                                                                                                                              |
| ---- | -------------------------------------------- | -------- | ----------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 278a | `modules.position-share.enabled`             | boolean  | `false`     | Activer le partage                  | Opt-in dur. Sans lui, rien n'est jamais émis. ⚠️ `false` dans la configuration de l'hôte n'empêche pas un profil de le rallumer : `GeoLeaf.PositionShare.configure({ autoStart: false })` interdit tout départ sans geste.                                                                                                      |
| 278b | `modules.position-share.mode`                | string   | `"off"`     | Mode d'émission                     | `"auto"` émet dès le démarrage, `"manual"` au clic sur le bouton, `"off"` jamais.                                                                                                                                                                                                                                               |
| 278c | `modules.position-share.transport`           | string   | `"http"`    | Transport                           | `"http"`, `"websocket"` ou la clé d'un transport enregistré. Une clé inconnue : aucune émission, avec un message qui la nomme.                                                                                                                                                                                                  |
| 278d | `modules.position-share.endpoint`            | string   | —           | Adresse du POST                     | URL à laquelle chaque position est postée. **Requise** si `transport` vaut `"http"`. Elle commence par `https://` et ne porte aucun identifiant (`user:pass@`) ; sinon l'émetteur ne démarre pas (1.3.0). Hors des origines de `GeoLeaf.Sync.setWriteOrigins`, rien ne part. Une redirection n'est pas suivie.                  |
| 278e | `modules.position-share.channel`             | string   | —           | Canal WebSocket                     | Canal sur lequel les positions sont publiées : 256 caractères au plus, sans `#`, `+` ni caractère de contrôle. **Requis** si `transport` vaut `"websocket"`.                                                                                                                                                                    |
| 278f | `modules.position-share.intervalMs`          | number   | `30000`     | Cadence (ms)                        | Intervalle entre deux émissions, 1 000 au moins ; une valeur nulle, négative ou non numérique donne le défaut.                                                                                                                                                                                                                  |
| 278g | `modules.position-share.minDistanceM`        | number   | `10`        | Déplacement minimal (m)             | Sous ce déplacement depuis la dernière émission, la position n'est pas émise. `0` désactive la garde.                                                                                                                                                                                                                           |
| 278h | `modules.position-share.showButton`          | boolean  | `true`      | Afficher le bouton                  | Affiche le bouton.                                                                                                                                                                                                                                                                                                              |
| 278i | `modules.position-share.receive.enabled`     | boolean  | `false`     | Voir les autres                     | Affiche les positions des autres utilisateurs dès le démarrage, par une couche temps réel (`@geoleaf-plugins/realtime-layer`).                                                                                                                                                                                                  |
| 278j | `modules.position-share.receive.layerId`     | string   | —           | Couche de réception                 | Couche du profil qui reçoit les positions des autres. Absente : la réception est refusée, avec un message.                                                                                                                                                                                                                      |
| 278k | `modules.position-share.longitudeField`      | string   | `"lng"`     | Nom de la longitude                 | Nom de la longitude dans ce que les transports intégrés envoient : `"lng"` ou `"lon"`, jamais les deux (1.1.0).                                                                                                                                                                                                                 |
| 278l | `modules.position-share.sendClientId`        | boolean  | `true`      | Envoyer l'identifiant               | `false` : la position part sans `clientId`, pour un serveur qui refuse un membre qu'il ne connaît pas (1.1.0) ; depuis la 1.2.0, aucun identifiant n'est alors créé ni gardé dans le navigateur.                                                                                                                                |
| 278m | `modules.position-share.resendAfterMs`       | number   | —           | Renvoi d'une position immobile (ms) | Renvoie la dernière position, horodatée à l'envoi, passé ce délai sans déplacement au-delà de `minDistanceM` ; vérifié à chaque cycle. Absent : une position immobile part une fois (1.1.0).                                                                                                                                    |
| 278n | `modules.position-share.stopOnRefusal`       | string[] | —           | Codes de refus qui arrêtent         | Un refus d'un statut de `stopOnRefusalStatus` (`403` par défaut) dont le corps déclare l'un de ces codes (au chemin `refusalCodePath`, ou `code`, ou `error`) arrête l'émetteur et émet `geoleaf:position-share:refused` ; aucune nouvelle tentative ensuite. Absent : un refus perd l'échantillon, comme toute erreur (1.1.0). |
| 278o | `modules.position-share.stopOnRefusalStatus` | number[] | `[403]`     | Statuts qui arrêtent                | Statuts HTTP (400 à 599) auxquels `stopOnRefusal` s'applique : un serveur qui refuse durablement en `422` l'ajoute, `[403, 422]` (1.2.0).                                                                                                                                                                                       |
| 278p | `modules.position-share.refusalCodePath`     | string   | —           | Chemin du code de refus             | Chemin pointé du code dans un corps imbriqué : `"error.code"` lit `{"error": {"code": "…"}}`. Essayé avant `code` et `error` ; même lecteur borné (16 Ko, 3 s) (1.2.0).                                                                                                                                                         |
| 278q | `modules.position-share.positionSource`      | string   | `"control"` | Source de la position               | `"control"` : le contrôle de géolocalisation du core, démarré par un clic qui centre aussi la carte. `"watch"` : une veille `navigator.geolocation` propre au greffon, démarrée et arrêtée avec l'émission, sans toucher au contrôle ni à la carte ; un refus de permission arrête l'émetteur (1.2.0).                          |
| 278r | `modules.position-share.showBadge`           | boolean  | `true`      | Afficher le badge                   | `false` : ni badge « partage en cours » ni annonce, pour un hôte qui montre l'état lui-même (1.2.0). Honoré en mode `manual` seulement : en mode `auto` le badge s'affiche quoi que dise le profil (1.3.0).                                                                                                                     |
| 278s | `modules.position-share.showMessages`        | boolean  | `true`      | Afficher les messages               | `false` : aucune notification du greffon (départ refusé, refus du serveur) ; les journaux restent (1.2.0).                                                                                                                                                                                                                      |

> L'état de l'émetteur — `idle`, `waiting`, `sending`, `hidden`, `stopped` et sa raison — et l'heure du dernier envoi réussi sont émis par `geoleaf:position-share:status` et lus par `GeoLeaf.PositionShare.getStatus()` (1.2.0) : un hôte qui coupe `showBadge`, `showMessages` et `showButton` montre l'état à sa façon.
>
> 🛑 **Deux réglages n'appartiennent qu'au code de l'hôte, jamais au profil** (1.3.0) : `GeoLeaf.PositionShare.configure({ showBadge: false })` éteint le badge dans tous les modes, mode `auto` compris ; `configure({ clientIdLifetimeMs })` fixe la durée pendant laquelle le navigateur garde le même identifiant — trente jours par défaut, après quoi un identifiant neuf est frappé. `clearClientId()` arrête l'émetteur qui envoyait l'identifiant.
>
> Pour l'API `GeoLeaf.PositionShare.*`, les transports et la réception, voir le [README du plugin](../../packages/plugins/position-share/README.md).

---

## 13i. Configuration plugin Studio (`@geoleaf-plugins/studio`)

Bloc `modules.studio`, référencé comme les autres greffons par `Files.modules.studio`. Le studio est un éditeur de profil qui s'ouvre dans l'application : il écrit un profil dans un brouillon gardé par le navigateur (base IndexedDB `geoleaf-studio`). Nécessite le chargement de `@geoleaf-plugins/studio` **après** `@geoleaf/core`. Dans l'application du dépôt, seule la variante de poste `deploy-local` l'embarque : les livrables n'en ont ni le bundle ni la référence.

| #   | Paramètre                   | Type    | Défaut | Libellé court      | Description longue                                                                                      |
| --- | --------------------------- | ------- | ------ | ------------------ | ------------------------------------------------------------------------------------------------------- |
| 297 | `modules.studio.enabled`    | boolean | `true` | Activer le studio  | `false` : ni bouton, ni fenêtre — `GeoLeaf.Studio.open()` rend `false`. Le bundle reste chargé, inerte. |
| 298 | `modules.studio.showButton` | boolean | `true` | Afficher le bouton | Affiche ou masque le bouton, lu par le registre du cœur à travers la `profileKey` du créneau.           |

> Pour l'API `GeoLeaf.Studio.*` et le brouillon, voir le [README du plugin](../../packages/plugins/studio/README.md).

---

## 13j. Configuration plugin Spatial Join (`@geoleaf-plugins/spatial-join`)

Bloc `modules.spatial-join`, référencé comme les autres greffons par `Files.modules.spatial-join`. Le greffon compte les points d'une couche dans chaque polygone d'une autre — ou en somme, ou en moyenne, un champ —, et **écrit le résultat sur les polygones** : un style par classes ou par symboles proportionnels le lit comme n'importe quel champ. L'application le précharge quand le profil déclare au moins une jointure ; il recalcule après toute écriture de l'une des deux couches.

```jsonc
// config/plugins/spatial-join.json
{
    "enabled": true,
    "joins": [
        {
            "id": "sites-par-zone",
            "points": "sites",
            "contours": "zones",
            "aggregates": [
                { "op": "count", "as": "nb_sites" },
                { "op": "mean", "field": "capacite", "as": "capacite_moyenne" },
            ],
        },
    ],
}
```

> ⚠️ **Une jointure invalide est refusée, jamais écartée en silence** : couches absentes ou identiques, aucun agrégat, `op` inconnu, `sum` ou `mean` sans `field`, un même `as` écrit deux fois, un `as` qui n'est pas un identifiant (lettres sans accent, chiffres, `_`, sans chiffre en tête) ou qui nomme un membre de `Object.prototype` (`toString`, `constructor`…), ou des points qui sont les polygones d'une autre jointure. Le refus part en avertissement de console et dans le rapport (`GeoLeaf.SpatialJoin.getReport(id)`).
>
> ⚠️ **Le calcul part dans un worker construit en `blob:`.** Une CSP sans `worker-src blob:` le refuse ; le greffon calcule alors sur le fil principal, par tranches, avec le même résultat.

| #   | Paramètre                         | Type    | Défaut | Libellé court      | Description longue                                                                                                                                |
| --- | --------------------------------- | ------- | ------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 299 | `modules.spatial-join.enabled`    | boolean | `true` | Activer le greffon | `false` : chargé, il ne calcule rien.                                                                                                             |
| 300 | `modules.spatial-join.joins`      | array   | `[]`   | Jointures          | `{ id, points, contours, aggregates: [{ op, field?, as }] }`. `op` : `count`, `sum`, `mean`. Un polygone sans point : `0`, ou `null` pour `mean`. |
| 301 | `modules.spatial-join.worker`     | boolean | `true` | Calcul en worker   | `false` : fil principal, par tranches.                                                                                                            |
| 302 | `modules.spatial-join.debounceMs` | number  | `150`  | Délai de recalcul  | Calme attendu, en millisecondes, après une écriture d'une des deux couches. Négatif ou non fini : le défaut.                                      |

> Pour l'API `GeoLeaf.SpatialJoin.*` et le rapport, voir le [README du plugin](../../packages/plugins/spatial-join/README.md).

---

## 13k. Configuration plugin Elevation Profile (`@geoleaf-plugins/elevation-profile`)

Bloc `modules.elevation-profile`, référencé comme les autres greffons par `Files.modules.elevation-profile`. Le greffon affiche le profil altimétrique d'une ligne en bas de l'écran, depuis un bouton de sa fiche (widget `action`, `actionId: "elevation-profile.open"`). Sans aucun bloc, il lit les tuiles d'altitude du fond actif, puis le repli.

```jsonc
// config/plugins/elevation-profile.json
{
    "enabled": true,
    "dem": {
        "url": "https://altitude.example.com/{z}/{x}/{y}.png",
        "encoding": "terrarium",
        "maxZoom": 14,
        "attribution": "© Exemple",
    },
    "fallbackDem": false,
}
```

> ⚠️ **Des tuiles déclarées sans `attribution`, ou hors `https://`, sont refusées** : aucun profil n'est calculé, repli compris, et la console dit lesquelles. Les licences des données d'altitude exigent le crédit.
>
> ⚠️ **L'hôte doit accepter les lectures d'une autre origine (CORS)**, et la CSP de la page le nommer dans `connect-src`.

| #   | Paramètre                                           | Type    | Défaut                                                            | Libellé court      | Description longue                                                                                                                            |
| --- | --------------------------------------------------- | ------- | ----------------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 303 | `modules.elevation-profile.enabled`                 | boolean | `true`                                                            | Activer le greffon | `false` : tout appel rend `disabled`.                                                                                                         |
| 304 | `modules.elevation-profile.dem`                     | object  | `null`                                                            | Tuiles d'altitude  | `{ url, encoding, maxZoom, attribution }`. `encoding` : `terrarium` ou `mapbox`. `null` : celles du fond actif (`terrain`, puis `hillshade`). |
| 305 | `modules.elevation-profile.fallbackDem.url`         | string  | `"https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"`                 | Tuiles de repli    | Pour les points que les premières tuiles ne couvrent pas. `fallbackDem: false` : pas de repli.                                                |
| 306 | `modules.elevation-profile.fallbackDem.encoding`    | string  | `"terrarium"`                                                     | Encodage du repli  | `terrarium` ou `mapbox`.                                                                                                                      |
| 307 | `modules.elevation-profile.fallbackDem.maxZoom`     | number  | `12`                                                              | Zoom du repli      | Le plus fin demandé à l'hôte.                                                                                                                 |
| 308 | `modules.elevation-profile.fallbackDem.attribution` | string  | `"<a href='https://mapterhorn.com/attribution'>© Mapterhorn</a>"` | Crédit du repli    | À afficher avec le profil. Absent, le repli est refusé.                                                                                       |
| 309 | `modules.elevation-profile.slopeClasses`            | array   | `[5, 10, 15, 20]`                                                 | Classes de pente   | Quatre bornes croissantes, en pour cent. Une liste d'une autre forme donne le défaut.                                                         |
| 310 | `modules.elevation-profile.sampling.stepMetres`     | number  | `10`                                                              | Pas                | Distance entre deux points, en mètres, de 1 à 1 000.                                                                                          |
| 311 | `modules.elevation-profile.sampling.maxPoints`      | number  | `2000`                                                            | Points au plus     | De 2 à 10 000. Sur une longue ligne, le pas s'allonge.                                                                                        |

> Pour l'API `GeoLeaf.ElevationProfile.*`, voir le [README du plugin](../../packages/plugins/elevation-profile/README.md).

---

## 13l. Configuration plugin Timeline (`@geoleaf-plugins/timeline`)

Les dates se déclarent sur **les couches et les fonds**, dans un bloc `time` ; le bloc `modules.timeline`, référencé par `Files.modules.timeline`, ne règle que la barre et la lecture, et il est facultatif. Une couche datée allumée suffit pour que la barre paraisse, en haut de la carte.

Une couche prend **une seule** de ces formes :

| Forme             | Cas                                       | Exemple                                                          |
| ----------------- | ----------------------------------------- | ---------------------------------------------------------------- |
| `field`           | Chaque entité porte sa date               | `"time": { "field": "annee" }`                                   |
| `start` et `end`  | Chaque entité paraît, puis disparaît      | `"time": { "start": "ouverture", "end": "fermeture" }`           |
| `from` et `to`    | La couche entière vaut pour une période   | `"time": { "from": "1950", "to": "1965" }`                       |
| `columns` et `as` | Mêmes contours, une propriété par date    | `"time": { "as": "foret", "columns": { "1990": "foret_1990" } }` |
| `dates`           | Date dans l'adresse d'un service d'images | `"time": { "dates": ["1990", "2000"], "param": "TIME" }`         |

Avec `columns`, le style, la légende et la fiche s'écrivent sur le nom donné par `as`. Une date vaut pour toute la période qu'elle nomme : `2010` est l'année entière. Clés détaillées : [inventaire des paramètres](inventaire_config_parametres.md), sections `time.*`.

Une date peut s'écrire **à partir de maintenant** : `now`, `now-P7D` (il y a sept jours), `now+PT6H` (dans six heures). Elle se lit à chaque ouverture de la carte et tombe au début du pas, en temps universel. Arrêtez-vous à la dernière date que le service possède : beaucoup ont un jour ou quelques heures de retard.

```json
{ "time": { "dates": { "from": "now-P7D", "to": "now-P1D", "step": "P1D" }, "hold": false } }
```

Six exemples complets, dans les profils de démonstration :

| Carte                                  | Forme             | Couches                                    | À y prendre                                                                                                                |
| -------------------------------------- | ----------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Incendies de 2016 à 2025               | `field`           | `profiles/europe/layers/feux_historique/`  | Des dates au jour, une frise au mois (`dates` à côté de `field`), des cercles proportionnels plutôt que de petits contours |
| Évolution des températures             | `columns` et `as` | `profiles/monde/layers/pays_temperature/`  | Une table jointe, une colonne par année, et des contours partagés avec une autre couche (`data.directory`)                 |
| Forêt depuis 1990                      | `columns` et `as` | `profiles/monde/layers/pays_foret/`        | Un écart avec la première date : la carte part du neutre, et l'évolution se voit                                           |
| Nantes vue du ciel, 1950               | `from` et `to`    | `profiles/metropole/layers/photos_1950/` … | Une couche d'images par période, les récentes au-dessus                                                                    |
| Crues au Paraguay, décembre 2026       | `dates`           | `profiles/monde/layers/crues_eau/` …       | Deux séries d'images au jour, à dates fixes : la carte reste vraie                                                         |
| Pluie : 7 jours passés, 5 jours prévus | `dates`           | `profiles/monde/layers/pluie_prevue/` …    | Des dates à partir de maintenant, et `"hold": false` : l'observé s'efface quand le prévu commence                          |

```json
// config/plugins/timeline.json
{
    "stepSeconds": 2,
    "fadeSeconds": 0.5
}
```

| N°  | Paramètre                         | Type    | Défaut    | Titre                   | Description                                                                                                                                                                                                 |
| --- | --------------------------------- | ------- | --------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 312 | `modules.timeline.enabled`        | boolean | `true`    | Activer la frise        | `false` : ni barre, ni filtre ; chaque couche se dessine entière                                                                                                                                            |
| 313 | `modules.timeline.initialDate`    | string  | `"first"` | Date d'ouverture        | `first`, `last` ou une date ; `now` ouvre sur le présent                                                                                                                                                    |
| 314 | `modules.timeline.step`           | string  | `null`    | Pas régulier            | Échelle de la frise : `P1D` jour, `P1W` semaine, `P1M` mois, `P3M` trimestre, `P6M` semestre, `P1Y` année, ou une durée d'une seule unité comme `PT1H`. Sans elle, la frise s'arrête à chaque date déclarée |
| 315 | `modules.timeline.stepSeconds`    | number  | `2`       | Temps par date          | Secondes passées sur une date à ×1, fondu non compris ; de 0,5 à 60                                                                                                                                         |
| 316 | `modules.timeline.fadeSeconds`    | number  | `0.5`     | Durée du fondu          | De 0 à 5 secondes, au plus la moitié du temps passé sur une date ; `0` : aucun                                                                                                                              |
| 317 | `modules.timeline.maxWaitSeconds` | number  | `10`      | Attente maximale        | De 1 à 60 secondes. Au-delà, la date suivante paraît sans la source lente                                                                                                                                   |
| 318 | `modules.timeline.loop`           | boolean | `false`   | Boucle                  | Reprend à la première date après la dernière                                                                                                                                                                |
| 319 | `modules.timeline.start`          | string  | `null`    | Première date           | Date de début de l'axe, comprise ; sans elle, celle des données                                                                                                                                             |
| 320 | `modules.timeline.end`            | string  | `null`    | Dernière date           | Date de fin de l'axe, comprise : `2020` va jusqu'au 31 décembre ; sans elle, celle des données                                                                                                              |
| 321 | `modules.timeline.showSettings`   | boolean | `false`   | Réglage par le visiteur | Affiche dans la barre le bouton au calendrier : le visiteur change lui-même l'échelle, le début et la fin                                                                                                   |
| 322 | `modules.timeline.showNow`        | boolean | `true`    | Présent et prévision    | Marque « Maintenant » sur la frise et écrit « Prévision » sous une date à venir, dès que l'axe en a une ; `false` masque les deux                                                                           |

L'échelle, le début et la fin se règlent **dans le profil**. Le visiteur n'y a pas accès, sauf avec `showSettings` à `true` : son choix ne vaut alors que pour sa visite.

> Pour la barre, l'API `GeoLeaf.Timeline.*` et les limites, voir le [README du plugin](../../packages/plugins/timeline/README.md).

---

## 13m. Configuration plugin Guided Tour (`@geoleaf-plugins/guided-tour`)

Bloc `modules.guided-tour`, référencé comme les autres greffons par `Files.modules.guided-tour`. Le greffon fait visiter la carte : il pose une question à la première visite, puis montre chaque fonction par chapitres. Sans aucun bloc, il est allumé dès que l'application le charge.

| #   | Paramètre                     | Type     | Défaut | Libellé court    | Description longue                                                                                                                                                                                                                                                                                   |
| --- | ----------------------------- | -------- | ------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 323 | `modules.guided-tour.enabled` | boolean  | `true` | Offrir la visite | `false` : ni question à la première visite, ni fonction dans les réglages ; `GeoLeaf.GuidedTour.start()` rend `false`.                                                                                                                                                                               |
| 324 | `modules.guided-tour.steps[]` | object[] | —      | Étapes du profil | Remplace (`replace`, par défaut), ajoute (`add`), retire (`remove`) ou place en tête du court chapitre (`open`) les étapes d'une fonction, nommée par `function`. `title` et `text` sont écrits dans la langue du profil, sans balisage ; `chapter` range une fonction que la visite ne connaît pas. |

> ⚠️ **Une application qui ajoute ce greffon montre la question à tous ses visiteurs**, ceux qui connaissent déjà la carte compris. Elle ne revient pas après la réponse, gardée sur l'appareil.
>
> ⚠️ **Un profil qui écrit son menu cite lui-même `guided-tour.summary`** dans ses réglages, sinon la visite ne se relance que par l'API.
>
> Pour l'API `GeoLeaf.GuidedTour.*`, voir le [README du plugin](../../packages/plugins/guided-tour/README.md).

---

## 14. Configuration gestionnaire de couches

Défini dans `config/core/ui.json > layerManagerConfig` (fusionné à la racine du profil).

### Sections

| #   | Paramètre                       | Type    | Description        | Description longue                                                                                                                                                                                                                                                                   |
| --- | ------------------------------- | ------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 221 | `sections[].id`                 | string  | ID de la section   | Identifiant technique de la section, référencé dans `layers.json > layerManagerId` pour assigner chaque couche à une section. Par exemple `"data-poi"`, `"data-climate"`, `"data-administration"`, `"basemap"`.                                                                      |
| 222 | `sections[].label`              | string  | Nom de la section  | Texte affiché comme titre de cette section dans le gestionnaire de couches. Par exemple `"Tourisme"`, `"Climat"`, `"Administration"`, `"Fonds de carte"`. Permet de regrouper visuellement les couches par thématique pour faciliter la navigation quand il y a beaucoup de couches. |
| 223 | `sections[].order`              | number  | Ordre d'affichage  | Position de cette section dans le gestionnaire de couches (les sections sont triées par `order` croissant). Par exemple 1 pour les basemaps (en haut), 2 pour les données touristiques, 3 pour le climat, etc.                                                                       |
| 224 | `sections[].collapsedByDefault` | boolean | Repliée par défaut | Détermine si cette section est repliée (fermée) au premier affichage. Utile pour masquer les sections secondaires (ex. climat) tout en laissant ouvertes les sections principales (ex. tourisme). L'utilisateur peut déplier manuellement chaque section en cliquant sur son titre.  |

> Une couche dont le fichier de configuration déclare `showInLayerManager: false` (§7.1, #63b) n'a pas de ligne dans le gestionnaire. Une section déclarée ici dont aucune couche n'est listée garde son titre, sans ligne ; une section non déclarée n'est créée que si elle reçoit au moins une couche listée.

---

## 15. Configuration légende — `modules.legend` (capacité in-core)

> ⚠️ **Migration cassante (S10/F2, capacité `legend`).** La légende ne vit plus sous le flag `ui.showLegend` ni le bloc `config/core/ui.json > legendConfig` mais sous **`modules.legend`** — fichier `config/plugins/legend.json` référencé par `Files.modules.legend`. **Aucun shim** : un profil conservant `legendConfig` / `ui.showLegend` ne charge plus cette configuration. La légende reste **intégrée au core** — ce n'est pas un plugin externe. La façade publique `GeoLeaf.Legend` est **inchangée** ; la capacité est introspectable via `GeoLeaf.Introspection.getCapabilitySchema("legend")`.

> **Événement DOM :** au premier montage du contrôle, la légende émet une fois `geoleaf:legend:ready` (payload `{ layerCount }`).

Défini dans `config/plugins/legend.json` (bloc `modules.legend`, référencé par `Files.modules.legend`).

| #    | Paramètre                | Type    | Défaut | Description        | Description longue                                                                                                                                    |
| ---- | ------------------------ | ------- | ------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 224b | `modules.legend.enabled` | boolean | `true` | Activer la légende | Gate de la capacité (**opt-out** — ex-`ui.showLegend`). Absente ⟹ la légende est active ; passer à `false` masque complètement le panneau de légende. |

---

## 16. Configuration POI et clustering

Défini dans `config/plugins/cluster.json` (bloc `modules.cluster`, référencé par `Files.modules.cluster`). ⚠️ **Les clés racine `poiConfig` et `clusteringConfig` ne sont plus lues** : une configuration posée dessus est ignorée **en silence**. Le regroupement des points se règle sous `modules.cluster.*` ; ce qui relève d'une couche — son propre regroupement (`clustering`, ci-dessous), ses icônes (`showIconsOnMap`), sa source (`data.dataUrl`), sa bulle (`attributes.fields`) — se règle sur la couche (§7, §9).

| #    | Paramètre                                 | Type    | Défaut      | Description             | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---- | ----------------------------------------- | ------- | ----------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 228  | `modules.cluster.enabled`                 | boolean | `true`      | Activer le regroupement | Porte de la capacité, en opt-out : à `false`, aucune couche de points n'est regroupée, quelle que soit sa propre déclaration.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 229  | `modules.cluster.clusterStrategy`         | string  | `"unified"` | Stratégie de clustering | Quelles couches de points sont regroupées quand la couche ne dit rien : `"unified"` = toutes (recommandé pour la plupart des cas), `"by-layer"` = aucune, seules les couches qui le demandent le sont, `"by-source"` = toutes, sauf si `clusterStrategies["by-source"].sources.geojson` vaut `false`, `"json-only"` = aucune, sauf si `clusterStrategies["json-only"].geojsonClustering` vaut `true`. Une couche qui demande le regroupement l'obtient quelle que soit la stratégie. Chaque couche regroupée a sa propre source : aucun cluster n'est partagé entre couches. Une valeur inconnue produit un avertissement et retombe sur `"unified"`. |
| 230  | `modules.cluster.clustering`              | boolean | `false`     | Regroupement par défaut | Défaut global des couches de points. ⚠️ À `false`, une couche n'est regroupée que si elle le demande elle-même (`"clustering": { "enabled": true }`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 231  | `modules.cluster.clusterRadius`           | number  | `80`        | Rayon de clustering     | Distance en pixels en deçà de laquelle deux points fusionnent dans un même cluster. `80` est un bon compromis. Augmenter (120+) pour un regroupement plus agressif sur les jeux de données denses, diminuer (40-60) pour conserver plus de points individuels. Une couche peut le surcharger (`clustering.maxClusterRadius`).                                                                                                                                                                                                                                                                                                                         |
| 232  | `modules.cluster.disableClusteringAtZoom` | number  | `14`        | Désactivation au zoom   | Niveau de zoom à partir duquel le regroupement cesse et tous les points sont affichés individuellement. Borné au zoom maximal de la source moins un. Une couche peut le surcharger (`clustering.disableClusteringAtZoom`).                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 235b | `modules.cluster.clusterStrategies`       | object  | `{}`        | Options par stratégie   | Options propres à une stratégie. Lu **seulement** sous `"by-source"` et `"json-only"` — détail ci-dessous.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

Options par stratégie — `modules.cluster.clusterStrategies` :

| #    | Paramètre                                                          | Type    | Description                            | Description longue                                                                                                                    |
| ---- | ------------------------------------------------------------------ | ------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 235c | `modules.cluster.clusterStrategies["by-source"].sources.geojson`   | boolean | Inclure les GeoJSON dans le clustering | Sous la stratégie `"by-source"`, décide si les points des couches GeoJSON sont regroupés. Défaut : `true` — seul `false` les écarte.  |
| 235d | `modules.cluster.clusterStrategies["json-only"].geojsonClustering` | boolean | Clustering GeoJSON en mode json-only   | Sous la stratégie `"json-only"`, regroupe aussi les points des couches GeoJSON. Défaut : `false` — seuls les POI JSON sont regroupés. |

Par couche — le bloc `clustering` d'une définition de couche (§7) surcharge le réglage global. `"clustering": true` est l'écriture courte de `{ "enabled": true }`.

| #    | Paramètre                            | Type    | Description               | Description longue                                                                                                                                            |
| ---- | ------------------------------------ | ------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 236  | `clustering.enabled`                 | boolean | Regrouper cette couche    | `true` regroupe la couche même quand `modules.cluster.clustering` vaut `false` ; `false` l'exclut du regroupement. Absent : la couche suit le réglage global. |
| 238  | `clustering.maxClusterRadius`        | number  | Rayon propre à la couche  | Surcharge `modules.cluster.clusterRadius` pour cette couche.                                                                                                  |
| 239  | `clustering.disableClusteringAtZoom` | number  | Zoom propre à la couche   | Surcharge `modules.cluster.disableClusteringAtZoom` pour cette couche.                                                                                        |
| 240b | `clustering.style`                   | object  | Dessin propre à la couche | Surcharge `modules.cluster.style` clé par clé, pour cette couche.                                                                                             |

Dessin des clusters — `modules.cluster.style`, et `clustering.style` sur une couche (core 3.30.0). Sans ces clés, un cluster garde l'aspect des versions précédentes. Sur une couche, les mêmes clés s'écrivent sous `clustering.style`.

| Paramètre                                    | Type    | Défaut      | Description                                                                                                                                                                   |
| -------------------------------------------- | ------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modules.cluster.style.steps`                | array   | —           | Paliers selon le nombre de points. Le premier part de 0, les suivants montent ; une liste mal ordonnée est ignorée en entier. Absent : trois paliers, à 0, 100 et 750 points. |
| `modules.cluster.style.steps[].from`         | number  | —           | Nombre de points à partir duquel le palier s'applique.                                                                                                                        |
| `modules.cluster.style.steps[].fillColor`    | string  | —           | Couleur du disque (hexadécimal).                                                                                                                                              |
| `modules.cluster.style.steps[].radius`       | number  | —           | Rayon du disque en pixels, contour non compris (2 à 80).                                                                                                                      |
| `modules.cluster.style.steps[].color`        | string  | —           | Couleur du contour sur ce palier. Absent : `modules.cluster.style.color`.                                                                                                     |
| `modules.cluster.style.fillOpacity`          | number  | `1`         | Opacité du disque (0 à 1).                                                                                                                                                    |
| `modules.cluster.style.blur`                 | number  | `0`         | Flou du disque et de son contour (0 à 1) : un contour large et flou fait un halo.                                                                                             |
| `modules.cluster.style.color`                | string  | `"#ffffff"` | Couleur du contour, pour les paliers qui n'en déclarent pas.                                                                                                                  |
| `modules.cluster.style.weight`               | number  | `2`         | Largeur du contour en pixels (0 à 30).                                                                                                                                        |
| `modules.cluster.style.opacity`              | number  | `1`         | Opacité du contour (0 à 1).                                                                                                                                                   |
| `modules.cluster.style.label.color`          | string  | `"#333333"` | Couleur du nombre.                                                                                                                                                            |
| `modules.cluster.style.label.font.sizePt`    | number  | `9`         | Taille du nombre en points (1 à 72) ; 9 pt valent 12 px.                                                                                                                      |
| `modules.cluster.style.label.buffer.enabled` | boolean | `false`     | Dessine un halo autour du nombre.                                                                                                                                             |
| `modules.cluster.style.label.buffer.color`   | string  | `"#ffffff"` | Couleur de ce halo.                                                                                                                                                           |
| `modules.cluster.style.label.buffer.sizePx`  | number  | `2`         | Largeur de ce halo en pixels (0 à 10).                                                                                                                                        |

La couche l'emporte sur le profil, clé par clé ; `steps` se remplace en entier. Une valeur fausse est ignorée avec un avertissement dans la console, et le niveau au-dessous s'applique. La validation d'un profil avertit quand le nombre se lit mal sur un palier (contraste sous 4,5:1). La police n'est pas réglable : elle vient du serveur de glyphes du fond de carte.

---

## 17. Configuration échelle

Défini dans le fichier que déclare `Files.modules.scale` (bloc `modules.scale`). ⚠️ **La clé `scaleConfig` de `ui.json` n'est plus lue** : le schéma de `ui.json` la refuse, et une configuration posée dessus est ignorée.

| #   | Paramètre                            | Type    | Défaut         | Description                | Description longue                                                                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------ | ------- | -------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 240 | `modules.scale.scaleGraphic`         | boolean | `true`         | Échelle graphique          | Affiche l'échelle graphique : une petite barre horizontale graduée en mètres ou en kilomètres, dans la barre d'état. Se met à jour automatiquement quand l'utilisateur zoome. C'est la représentation la plus intuitive de l'échelle pour le grand public.                                                                          |
| 241 | `modules.scale.scaleNumeric`         | boolean | `true`         | Échelle numérique          | Affiche l'échelle sous forme numérique (ex. `1:250 000`). Calculée automatiquement en fonction du zoom et de la latitude du centre de la carte. Plus précise que l'échelle graphique et préférée par les professionnels (géomaticiens, cartographes, urbanistes).                                                                   |
| 242 | `modules.scale.scaleNumericEditable` | boolean | `true`         | Échelle éditable           | Rend l'échelle numérique éditable : l'utilisateur peut cliquer sur la valeur, saisir une échelle cible (ex. `1:100 000`) et la carte zoomera automatiquement au niveau correspondant. Formats acceptés : `"1:250000"`, `"1:250 000"`, `"1: 250000"`. Fonctionnalité avancée pour les professionnels. Requiert `scaleNumeric: true`. |
| 243 | `modules.scale.scaleNivel`           | boolean | `true`         | Afficher le niveau de zoom | Affiche le niveau de zoom actuel de la carte (ex. `Z: 12`). Information technique utile pour les développeurs et configurateurs, moins pour les utilisateurs finaux. Se met à jour en temps réel quand l'utilisateur zoome.                                                                                                         |
| 244 | `modules.scale.position`             | string  | `"bottomleft"` | Position de l'échelle      | Sans effet dans l'interface livrée : l'échelle s'affiche dans la barre d'état, et dans les réglages sur téléphone. Valeurs acceptées : `"bottomleft"`, `"bottomright"`, `"topleft"`, `"topright"`.                                                                                                                                  |

---

## 18. Configuration branding

Défini dans `geoleaf.config.json`, bloc `modules.branding`. ⚠️ **La clé racine `branding` n'est plus lue** : le schéma de `geoleaf.config.json` la refuse. Le texte de marque est en opt-in — inerte tant que `modules.branding.enabled` ne vaut pas `true`.

| #   | Paramètre                   | Type    | Description         | Description longue                                                                                                                                               |
| --- | --------------------------- | ------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 245 | `modules.branding.enabled`  | boolean | Activer le branding | Affiche un texte de marque parmi les crédits de la barre d'état. Permet d'identifier la solution utilisée, de créditer l'éditeur ou d'afficher le nom du projet. |
| 246 | `modules.branding.text`     | string  | Texte affiché       | Texte affiché parmi les crédits de la barre d'état. Par exemple `"Propulsé par GeoLeaf"`, `"© MonEntreprise 2026"`. Texte simple uniquement (pas de HTML).       |
| 247 | `modules.branding.position` | string  | Position du bandeau | Sans effet dans l'interface livrée : le texte s'affiche dans la barre d'état, quelle que soit la valeur.                                                         |

---

## 19. Configuration storage / offline

Le **cache offline** est piloté par `config/plugins/offline.json` (bloc **`modules.offline`**, référencé par `Files.modules.offline`) — capacité **in-core** (`@geoleaf/core`, gate `modules.offline.enabled` **opt-in**, dépend de `modules.pwa`), moteur chargé en `import()` dynamique. ⚠️ **`pwa` doit être embarquée ET allumée** : un bundle qui embarque `offline` sans `pwa` est refusé au démarrage, avec une erreur en console (3.20.6) — sans service worker, l'application ne se rouvrirait pas hors ligne. Le **détecteur réseau** et le **Service Worker** relèvent de **`modules.pwa`**. Le plugin **`@geoleaf-plugins/offline-ui` (MIT)** ne fournit que l'**UI de sélection offline** (optionnelle) ; le moteur (IndexedDB / cache / download / sync) est in-core.

| #    | Paramètre                                   | Type    | Description                     | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---- | ------------------------------------------- | ------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 248  | `modules.pwa.offlineDetector.enabled`       | boolean | Détection online/offline        | Active la détection automatique de l'état de connexion réseau. Quand activé, GeoLeaf signale la perte de connexion dans la barre d'état et adapte son comportement (utilise les données en cache au lieu de tenter des téléchargements réseau qui échoueraient). Des événements sont émis à chaque changement d'état pour que l'application puisse réagir.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 248a | `modules.pwa.offlineDetector.badgePosition` | string  | Coin du badge de connexion      | Sans effet dans l'interface livrée : l'état de la connexion s'affiche dans la barre d'état, et le badge posé sur la carte est masqué. Défaut : `"topleft"`. Valeurs acceptées : `topleft`, `topright`, `bottomleft`, `bottomright`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 249  | `modules.pwa.enabled`                       | boolean | Service Worker (PWA)            | Active le Service Worker qui intercepte les requêtes réseau pour servir les ressources depuis le cache quand elles sont disponibles. Selon la ressource, il répond depuis le cache en le rafraîchissant en arrière-plan (fichiers statiques, profil), depuis le réseau avec repli sur le cache, ou depuis un cache de tuiles borné en nombre d'entrées. Indispensable pour un vrai mode offline où l'application fonctionne sans aucune connexion. Requiert HTTPS en production. **Désactivé** (absent ou différent de `true`) : GeoLeaf désinscrit **son propre** Service Worker (`sw-core.js`), au démarrage comme au démontage, pour qu'un visiteur qui revient n'en garde pas de résiduel — **sauf si un autre profil de la même origine l'active encore** : chaque profil qui active la PWA s'inscrit dans `localStorage['gl-pwa-holders']`, et le worker reste tant qu'il y en a un. 🛑 **Les Service Workers de l'application hôte ne sont jamais touchés** : le filtre porte sur le dernier segment de leur `scriptURL`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 289  | `modules.pwa.installPrompt.enabled`         | boolean | Bannière d'installation         | Affiche la bannière d'installation personnalisée de GeoLeaf. Sur Android/Chrome/Edge elle s'appuie sur l'événement `beforeinstallprompt` ; sur iOS Safari, qui n'émet jamais cet événement, elle affiche des instructions manuelles (« Ajouter à l'écran d'accueil »). ⚠️ **Ce flag arme aussi le listener interrogé par `GeoLeaf.PWA.isInstallable()`** : avec `false`, cette méthode répond `false` même sur un navigateur Android installable (iOS n'est pas concerné, son test ne dépend d'aucun listener). Laissez-le à `true` si vous affichez votre propre bouton d'installation via `isInstallable()`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 290  | `modules.pwa.name`                          | string  | Nom de l'application            | Fusionné dans le `manifest.json` généré au déploiement (`scripts/build-deploy.cjs`) — nom complet affiché dans les dialogues d'installation **du système** ; cette partie exige de régénérer le déploiement (`npm run build:deploy`). **Depuis CAPACITÉS S7, aussi lu au runtime** : la bannière d'installation **intégrée** (`modules.pwa.installPrompt.enabled`) affiche ce nom (priorité à `short_name`, repli « GeoLeaf ») et le traduit — cette partie prend effet sans rebuild.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 291  | `modules.pwa.short_name`                    | string  | Nom court                       | Nom court affiché sous l'icône de l'écran d'accueil, où la place est contrainte (~12 caractères selon la plateforme) — build-time côté manifeste (idem #290). **Depuis CAPACITÉS S7, c'est aussi le nom prioritaire affiché au runtime par la bannière d'installation intégrée** (sinon `name`, repli « GeoLeaf »).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 292  | `modules.pwa.description`                   | string  | Description                     | **Build-time uniquement** (idem #290). Description de l'application dans le manifeste.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 293  | `modules.pwa.theme_color`                   | string  | Couleur du navigateur           | **Build-time uniquement** (idem #290). Couleur hexadécimale (ex. `"#2d6a4f"`) appliquée à la barre du navigateur et à l'écran de démarrage. Sans rapport avec les thèmes cartographiques (`config/core/themes.json`) ni avec le thème UI clair/sombre.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 294  | `modules.pwa.background_color`              | string  | Couleur de l'écran de démarrage | **Build-time uniquement** (idem #290). Couleur hexadécimale du fond de l'écran de démarrage affiché pendant le chargement de l'application installée.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 250  | `modules.offline.cache.enableProfileCache`  | boolean | Cache du profil                 | Active la sauvegarde complète du profil (fichiers JSON de configuration, taxonomie, thèmes, couches) dans IndexedDB. Au prochain chargement, si les fichiers sont en cache et que l'utilisateur est offline, GeoLeaf utilise les données cachées au lieu de les télécharger. Réduit aussi le temps de chargement en mode online (cache-first).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 251  | `modules.offline.cache.enableTileCache`     | boolean | Cache des tuiles                | Autorise le téléchargement, dans IndexedDB, des tuiles des fonds `offline: true` et des couches tuilées lors de la préparation hors-ligne, sur l'emprise `offlineBounds` et les zooms `cacheMinZoom`/`cacheMaxZoom`. **C'est un veto** : `false` l'emporte sur toute sélection de l'utilisateur. À `true` (défaut), une ressource n'est téléchargée que depuis l'origine qui sert l'application, ou depuis une origine déclarée `cacheable: true` et `prefetch: true` dans `modules.offline.dataOrigins` (#251b) — jamais depuis un tiers non déclaré. Le volume dépend de la zone et des niveaux de zoom. Sans effet sur le cache opportuniste du Service Worker (#296).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 251b | `modules.offline.dataOrigins`               | array   | Origines déclarées              | Origines que le profil déclare, chacune avec `origin`, `roles` (`tiles`, `glyphs`, `sprites`, `layerData`, `api`), `cacheable` **explicite**, et en option `authenticated` et `prefetch`. Le Service Worker n'achemine vers un cache que les origines déclarées — l'origine de l'application exceptée, pour ses ressources de profil et ses fichiers statiques. **`prefetch: true`** (3.4.0) affirme que les conditions de l'origine autorisent le **téléchargement avant usage** : sans lui, la préparation hors-ligne ne rapatrie rien de cette origine, même `cacheable`. `cacheable` seul permet de garder ce qui a déjà été servi ; `prefetch` est ignoré sans `cacheable: true` et sur une origine `authenticated`. C'est une déclaration de l'intégrateur, pas une vérification : GeoLeaf ne connaît pas vos droits. **Entités d'une couche** (`offline.source.url`, 3.15.0) : dès qu'une origine est déclarée ici, une couche n'est rapatriée que depuis une origine déclarée ou celle de l'application — ni `cacheable` ni `prefetch` ne sont lus, une origine `authenticated` est rapatriable ; sinon `refused: "originUndeclared"`. La même règle vaut pour les pages suivantes du rapatriement (lien `next` ou curseur `cursorPath` : une origine non déclarée arrête la pagination, `cursorRefused: true`, rien n'est retiré de l'appareil) et pour trois ressources que la préparation hors-ligne télécharge telles que le profil les nomme : l'`url` directe d'une couche, une liste `fetchOptions`, le sprite `icons.spriteUrl` — refusées, elles sont nommées dans `preparation.refusedOrigins`. Sans aucune déclaration, rien ne change. Exemple : `{ "origin": "https://tiles.example.com", "roles": ["tiles"], "cacheable": true, "prefetch": true }`. |
| 251c | `modules.offline.enabled`                   | boolean | Porte de la capacité            | Charge le moteur hors-ligne — IndexedDB, téléchargement d'un profil, file d'écritures — défaut : `false`. Exige `modules.pwa.enabled` : sans elle, le moteur n'est pas chargé.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 251d | `modules.offline.banner.enabled`            | boolean | Bandeau de synchronisation      | Monte le bandeau de synchronisation en tête de l'application, affiché quand il a quelque chose à dire (écriture due, saisie mise de côté, réseau absent) : réseau, écritures dues, dernière acceptation du serveur, saisies mises de côté — défaut : `true`. `false` ne monte rien ; l'envoi des écritures n'est pas affecté.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 251e | `modules.offline.drain.pollIntervalMs`      | number  | Période de relance des envois   | Période, en millisecondes, du tic qui relance l'envoi des écritures en file — défaut : `60000`. `0` coupe ce tic : le retour du réseau, le réveil de l'onglet et la disponibilité du stockage déclenchent toujours un envoi, mais une saisie différée par le délai de reprise attend alors l'un d'eux.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 295  | `modules.offline.cache.maxCacheBytes`       | number  | Budget IndexedDB                | Plafond, **en octets**, du cache de couches et de tuiles d'IndexedDB (défaut : `262144000`, soit 250 Mo). Après chaque téléchargement de profil, les enregistrements les moins récemment mis en cache sont évincés jusqu'à ce que le magasin tienne dans ce budget, et l'événement `geoleaf:cache:evicted` est émis. `0` désactive l'éviction. Les entités portant du travail local non synchronisé ne sont **jamais** évincées.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 296  | `modules.offline.cache.maxTileCacheEntries` | number  | Budget du cache opportuniste    | Plafond, **en nombre d'entrées**, du cache de tuiles du Service Worker (Cache API, `geoleaf-data-tiles`) — celui que remplit le simple fait de se déplacer sur la carte, sans rien télécharger. Défaut : `2000` (≈ 38 Mo — ~19,8 Ko la tuile en moyenne, mesuré, mais avec un facteur 10 de dispersion). Au-delà, les entrées les plus anciennes partent en premier ; au-delà de 80 % du quota du navigateur, la taille devient bien plus agressive et l'utilisateur en est averti. `0` désactive le bornage. ⚠️ **En entrées et non en octets** parce que la Cache API n'expose la taille d'aucune entrée. ⚠️ **Distinct de `maxCacheBytes`** : les deux budgets s'additionnent contre le **même quota d'origine**, et les navigateurs évincent par origine — un cache de tuiles non borné peut donc coûter des saisies terrain non synchronisées. Rien ici ne peut évincer une zone que vous avez explicitement téléchargée : celle-là vit dans IndexedDB.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

### Politique d'usage des tuiles tierces

La préparation hors-ligne télécharge **à l'avance** les tuiles d'une emprise — des milliers de requêtes émises depuis votre application. Ce geste n'est pas la consultation : plusieurs fournisseurs gratuits l'interdisent ou le limitent, et c'est l'origine qui émet les requêtes qui en répond.

- **OpenStreetMap** (`tile.openstreetmap.org`) : « Offline use is not permitted on tile.openstreetmap.org » ([politique d'usage des tuiles](https://operations.osmfoundation.org/policies/tiles/)). La consultation relève des autres règles de la même politique, dont l'attribution visible (#182).
- **OpenTopoMap** : l'usage est permis « sofern unser Server z.B. durch Massendownloads nicht zu stark beansprucht wird » — tant que le serveur n'est pas surchargé, par exemple par des téléchargements de masse ([à propos](https://opentopomap.org/about)).
- **Fournisseurs commerciaux** (imagerie Esri, CARTO, MapTiler…) : leurs conditions et votre clé décident de l'usage hors-ligne.

GeoLeaf refuse donc par défaut. Les trois fonds par défaut du core (OpenStreetMap, OpenTopoMap, imagerie Esri) servent la **consultation** et n'entrent jamais dans la préparation. Un fond préparable est un fond servi par l'origine de l'application, ou un fond dont vous exploitez l'origine ou dont les conditions l'autorisent : déclarez alors cette origine avec `prefetch: true` (#251b). Un fond refusé est sauté au téléchargement, avec un avertissement qui nomme son origine.

### Appareil partagé — ce qui ne se règle par aucun paramètre

Rien de ce qui suit ne s'écrit dans un profil : ce sont des comportements du cœur (3.32.0) et des gestes du **code de l'hôte**.

- **Une saisie part sous la session qui l'a faite.** Quand le détenteur de la session peut être nommé — le connector le nomme en mode `auth.endpoint` —, une saisie d'une couche `write.auth: "bearer"` faite sous une autre session n'est pas envoyée : elle attend dans la file et repart quand sa session est rouverte. La passe la compte dans `heldForOwner` (détail de `geoleaf:offline:outbox-drained`), et la bande de synchronisation le dit. Une photo suit la même règle. La saisie d'un objet pour lequel celle d'une autre personne est retenue est refusée, avec un message ; la saisie retenue peut être abandonnée, sous confirmation. Sans session ouverte, personne n'est distingué : la modification rejoint la saisie qui attend.
- **`GeoLeaf.Storage.forgetDevice()`** efface ce que GeoLeaf garde sur l'appareil : la base hors ligne, les caches sauf celui de la coquille, les choix d'affichage, l'enregistrement du journal, et la part des greffons inscrits (toutes les sessions du connector, identifiant de `position-share`, mesures de tous les profils de `measure`, tuiles d'altitude d'`elevation-profile`, réponse et chapitres vus de `guided-tour`, saisie interrompue de l'`editor`, brouillon du `studio`). 🛑 Il **refuse tant que des saisies ou des photos attendent d'être envoyées**, et rend leurs nombres (`unsent`, `unsentImages`) : `forgetDevice({ discardUnsent: true })` les efface aussi. Il garde la coquille de l'application, l'enregistrement du service worker et ce que la page hôte a stocké elle-même. Un effacement refusé par le navigateur est nommé dans `failed`. Recharger la page avant de rendre l'appareil.
- **Le cache d'exécution du service worker** ne garde pas une réponse de l'origine de la page demandée avec les cookies de cette origine (le défaut de `fetch`), et tient 200 entrées au plus. Les recherches d'adresse, les itinéraires et les isochrones n'y entrent pas : leurs requêtes partent en `no-store`.

Détail : [`GUIDE_SECURITE_INTEGRATEUR.md`](GUIDE_SECURITE_INTEGRATEUR.md) §8.

---

## 20. ~~Configuration AddPOI~~ — RETIRÉE (le plugin a fusionné)

🛑 **`@geoleaf-plugins/addpoi` a fusionné dans `@geoleaf-plugins/editor` le 05/08/2026.** Le bloc
`modules.addpoi` et son fichier `config/plugins/addpoi.json` **n'existent plus**, et
`GeoLeaf.AddPOI` a disparu **sans alias**, par décision. Le paquet npm est **déprécié, pas
dépublié** : une version installée continue de fonctionner, sans correctif à venir.

⚠️ **Les 9 paramètres `poiAddConfig.*` de cette section étaient déjà inopérants avant la fusion** :
la clé racine `poiAddConfig` n'était plus acceptée depuis la clôture S14, et le bloc était ignoré
**en silence**. Les retirer ne perd donc aucune capacité réglable.

**Où va chaque réglage désormais** — voir la [§13d Configuration plugin Editor](#13d-configuration-plugin-editor-geoleaf-pluginseditor) :

| Avant                            | Après                                                                                        |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| `ui.showAddPoi`                  | aucune clé : un point se saisit par l'outil Dessiner (4.0.0)                                 |
| `modules.addpoi.defaultPosition` | `modules.editor.poiAddDefaultPosition`                                                       |
| `ui.showPoiExport`               | `modules.editor.showExport`                                                                  |
| les champs du formulaire         | `layer.attributes.fields[].edit`, **par couche** (`layer.formSchema` jusqu'à 7.2, supprimée) |
| l'endpoint d'envoi               | `modules.editor.api.baseUrl`                                                                 |

---

## 21. Configuration performance

Deux réglages, dans deux fichiers : la taille de lot des thèmes (`profile.json > performance`, §3.5) et la normalisation des données de points (`geoleaf.config.json > data`).

| #   | Paramètre                 | Fichier             | Type    | Description           | Description longue                                                                     |
| --- | ------------------------- | ------------------- | ------- | --------------------- | -------------------------------------------------------------------------------------- |
| 265 | `enableProfilePoiMapping` | geoleaf.config.json | boolean | Mapping POI du profil | Active la normalisation des données POI via le fichier `mapping.json` du profil actif. |

---

## 22. Configuration debug et logging

Définis dans `geoleaf.config.json`.

### 22.1 Debug

| #   | Paramètre | Type    | Défaut  | Description       | Description longue                                                                                                                                                                                                                                                                           |
| --- | --------- | ------- | ------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 267 | `debug`   | boolean | `false` | Mode debug global | Active un mode verbeux qui affiche des logs détaillés dans la console pour toutes les opérations GeoLeaf : chargement de fichiers, initialisation de modules, rendu de couches, application de filtres, etc. Indispensable pendant l'intégration. À désactiver impérativement en production. |

### 22.2 Logging

| #   | Paramètre       | Type   | Défaut   | Description   | Description longue                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | --------------- | ------ | -------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 268 | `logging.level` | string | `"info"` | Niveau de log | Seuil de gravité minimum des messages affichés dans la console : `"debug"` = tout afficher, `"info"` = messages informatifs et plus (défaut), `"warn"` = avertissements et erreurs, `"error"` = erreurs critiques uniquement, `"production"` = aucun message (mode silencieux). Complémentaire à `debug` : `logging.level` contrôle la verbosité globale, `debug` active les traces de développement détaillées. |

> ⚠️ **Ce que la console reçoit est rédigé (core 3.32.0).** Une ligne du journal est expurgée à l'écriture, pour la console comme pour l'enregistrement (`GeoLeaf.Log.getEntries()`) : identifiants d'une adresse, paramètre ou segment de chemin dont le nom dit « secret », valeur d'un en-tête `Cookie` ou `Set-Cookie`, jetons `Bearer`, JWT et adresses de courriel deviennent `[redacted]`. Un **objet** passé au journal arrive tel quel dans la console. Depuis `realtime-layer` 1.0.15, les messages de ce greffon suivent `logging.level` : sous `"error"`, ses avertissements ne s'affichent plus.

---

## 23. Configuration UI complète

Récapitulatif de tous les paramètres `ui.*` de `profile.json` :

| #    | Paramètre                         | Type    | Défaut   | Composant contrôlé                | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | --------------------------------- | ------- | -------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 270  | `ui.theme`                        | string  | `"auto"` | Thème visuel                      | Définit l'apparence de tous les composants d'interface : `"light"` (fond clair), `"dark"` (fond sombre) ou `"auto"` (suit `prefers-color-scheme`). Panneaux, popups, notifications, boutons. L'utilisateur peut basculer par la ligne « Thème clair ou sombre » du bouton des réglages, offerte quand `modules.theme-toggle.enabled` vaut `true` (défaut : `false`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 271  | `ui.language`                     | string  | `"fr"`   | Langue de l'interface             | Langue des libellés de l'interface (six dictionnaires). Elle est résolue au boot, après le chargement du profil. Un hôte la surcharge dans `beforeBoot` avec `GeoLeaf.Config.set("ui.language", …)`. Détail à l'entrée n° 15.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 272  | `ui.showBaseLayerControls`        | boolean | `true`   | Sélecteur de fonds de carte       | Permet à l'utilisateur de choisir entre les différents fonds de carte (Street, Satellite, Topo) via un contrôle dédié sur la carte.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 273  | `ui.showLayerManager`             | boolean | `true`   | Gestionnaire de couches           | Permet à l'utilisateur d'afficher le panneau listant toutes les couches avec checkboxes d'activation, boutons labels et sélecteur de style.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 274  | `modules.filter.enabled`          | boolean | `true`   | Panneau de filtres                | Active la capacité de filtre (recherche texte, filtres catégorie/tags, proximité GPS). **Ex-`ui.showFilterPanel`** — migré vers la capacité in-core `filter` (`modules.filter.enabled`, opt-out). Voir §12.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 275  | `modules.geolocation.enabled`     | boolean | `true`   | Bouton géolocalisation            | Affiche un bouton GPS qui centre la carte sur la position de l'utilisateur avec un cercle de précision ; le point suit ses déplacements jusqu'au second clic.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 276  | `modules.coordinates.enabled`     | boolean | `true`   | Indicateur de coordonnées         | Affiche dans la barre d'état les coordonnées (lat/lng) du curseur. Sans valeur déclarée : actif à la souris, inactif sur un écran tactile. Détail à l'entrée n° 20.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 277  | `modules.theme-selector.enabled`  | boolean | `false`  | Sélecteur de thèmes               | Offre le choix du thème de carte, sous le titre, pour basculer entre des contextes métier différents.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 278  | `modules.legend.enabled`          | boolean | `true`   | Légende                           | Affiche la légende dynamique générée automatiquement depuis les styles des couches actives (couleurs, hachures, symboles). **Ex-`ui.showLegend`** — migré vers la capacité in-core `legend` (`modules.legend.enabled`, opt-out). Voir §15.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 279  | `ui.showCacheButton`              | boolean | `false`  | Bouton cache offline              | Affiche le bouton de gestion du cache hors-ligne (téléchargement, progression, statistiques). Requiert le plugin `@geoleaf-plugins/offline-ui`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 281  | `modules.table.showButton`        | boolean | `true`   | Tableau de données                | Affiche le bouton du tableau tabulaire des features géographiques (tri, recherche, export, synchronisation carte). **Ex-`ui.showTable`** — migré vers le plugin `@geoleaf-plugins/table` (`modules.table.showButton`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 281a | `modules.permalink.share.enabled` | boolean | `true`   | Bouton « Partager la vue »        | Affiche un bouton qui ouvre un volet avec le lien complet de la vue courante (centre, zoom, couches, filtres, thème — déjà synchronisés dans l'URL via `permalink`) et, à la demande, un QR code. La lib QR (`qrcode-generator`, ~4 KB) est lazy-loadée au premier clic « Afficher le QR ». **Ex-`ui.showShareButton`** — porté par la capacité in-core `permalink`, sous `modules.permalink.share` (opt-out, S12).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 282  | `ui.interactiveShapes`            | boolean | `false`  | Cercle de précision cliquable     | N'agit que sur le cercle de précision de la géolocalisation. Les couches se règlent par leur clé `interactiveShape` (§7.1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 282c | `ui.openPanel`                    | string  | —        | Volet ouvert au démarrage         | À partir de 1100 px : `"filters"`, `"layers"`, `"legend"`, ou l'identifiant d'un volet de greffon. Absent : aucun volet ouvert.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 282d | `ui.showBars`                     | boolean | `true`   | Barres autour de la carte         | `false` : ni bandeau, ni ruban, ni barre d'état, pour une carte posée dans une page qui a ses propres boutons et ouvre les volets par `GeoLeaf.UI.openPanel()`. Restent le zoom, les crédits et les options d'un outil en marche.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 282b | `ui.syncDocumentLang`             | boolean | `true`   | Attribut `<html lang>` de la page | Publie la langue résolue dans l'attribut `lang` de la balise `<html>`, pour qu'un lecteur d'écran annonce le contenu avec la bonne phonétique. Mettre `false` quand GeoLeaf est **intégré dans une application hôte qui possède déjà cet attribut** : il est à l'échelle de la PAGE, donc une carte montée dans un formulaire réécrirait la locale de tout ce qui l'entoure. ⚠️ Ne change **pas** la langue de la carte : `?lang=`, la préférence stockée et `ui.language` résolvent exactement pareil — seule l'écriture de l'attribut est supprimée. 🛑 Ne dispense pas l'hôte de poser `<html lang>` lui-même : l'opt-out retire une écriture, il n'en ajoute aucune. Le conteneur de la carte, lui, reçoit toujours l'attribut `lang` (depuis 3.23.0), quelle que soit la valeur : c'est l'élément de la carte, et c'est lui qui dit sa langue quand la page en parle une autre. L'attribut ne s'écrit qu'une fois, au boot, après le chargement du profil, et jamais au chargement du bundle : l'hôte a donc le temps de poser `false`, y compris dans `beforeBoot`. |

---

## 23bis. Configuration géocodage (plugin `@geoleaf-plugins/geocoding`)

> ⚠️ **Extrait du core vers un plugin — migration cassante.** Le géocodage est désormais le plugin MIT **`@geoleaf-plugins/geocoding`** (npmjs.org public), plus une feature core. La configuration a migré de la clé racine `geocodingConfig` vers le bloc **`modules.geocoding`** — déclaré dans `config/plugins/geocoding.json` et référencé par `Files.modules.geocoding` du profil. **Aucun shim de compatibilité** : un profil conservant `geocodingConfig` à la racine ne charge plus la configuration géocodage. Charger le script du plugin **après** `geoleaf.esm.js`. Référence complète : README du plugin (`packages/plugins/geocoding/README.md`).

Défini dans `config/plugins/geocoding.json` (bloc `modules.geocoding`), référencé par `Files.modules.geocoding`. Active une barre de recherche d'adresses sur la carte.

| #     | Paramètre                        | Type               | Défaut                                           | Description                      | Description longue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----- | -------------------------------- | ------------------ | ------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 283b  | `modules.geocoding.enabled`      | boolean            | `false`                                          | Activer la recherche d'adresses  | Active le contrôle de géocodage sur la carte. Quand activé, une barre de recherche apparaît permettant à l'utilisateur de trouver une adresse et de centrer la carte dessus. Désactivé par défaut car optionnel selon les cas d'usage.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 283b2 | `modules.geocoding.showButton`   | boolean            | — (visible)                                      | Afficher la recherche            | `false` retire la recherche d'adresses de l'interface. Repli hérité : `ui.showGeocoding`, lu seulement quand cette clé est absente.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 283c  | `modules.geocoding.provider`     | string \| string[] | `"addok"`                                        | Fournisseur(s) de géocodage      | Service interrogé : `"addok"` = BAN française, servie par la Géoplateforme `data.geopf.fr` (sans clé API), `"nominatim"` = OpenStreetMap mondial, `"photon"` = Photon par Komoot, `"layers"` = les entités que la carte tient, dans les couches qui déclarent `searchable` (§7.7) — **sans réseau** —, une URL `https://` rendant une collection GeoJSON, ou un nom ajouté par `GeoLeaf.Geocoding.registerProvider`. **Depuis 1.1.0, une liste ordonnée** : `["layers", "nominatim"]` propose les entités de la carte avant les adresses ; hors réseau, les services qui en ont besoin ne sont pas interrogés. ⚠️ **Valeur inconnue** (faute de frappe, URL `http://`) : **refusée**, seule comme dans une liste — rien n'est interrogé pour elle — avec un avertissement qui la nomme (1.3.0 ; jusqu'en 1.2.x, seule, elle retombait sur `"addok"`, donc sur le réseau). |
| 283d  | `modules.geocoding.debounceMs`   | number             | `300`                                            | Délai de debounce (ms)           | Durée en millisecondes entre la dernière frappe et le déclenchement de la requête de géocodage. Un debounce de 300 ms évite d'envoyer une requête à chaque touche et attend que l'utilisateur ait fini de saisir. Réduire pour une réponse plus rapide (au prix de plus de requêtes).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 283e  | `modules.geocoding.minChars`     | number             | `3`                                              | Caractères minimum               | Nombre minimum de caractères dans le champ de recherche avant de déclencher la requête. Évite les recherches trop courtes qui retourneraient des milliers de résultats non pertinents.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 283f  | `modules.geocoding.resultLimit`  | number             | `5`                                              | Nombre max de résultats          | Limite le nombre de suggestions affichées dans la liste déroulante. Un nombre trop élevé surcharge visuellement l'interface ; 5 est un bon compromis entre pertinence et lisibilité.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 283h  | `modules.geocoding.placeholder`  | string             | — (libellé i18n `geocoding.control.placeholder`) | Placeholder du champ             | Texte affiché en grisé dans le champ de recherche quand il est vide. Personnaliser selon le contexte : `"Rechercher une commune\u2026"` ou `"Saisir une adresse\u2026"`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 283i  | `modules.geocoding.flyToZoom`    | number             | `15`                                             | Zoom sur le résultat choisi      | Niveau de zoom appliqué quand la carte se centre sur le résultat sélectionné. 15 correspond à un zoom rue. Réduire si les résultats sont des communes (zoom 12) ou des régions (zoom 8).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 283j  | `modules.geocoding.bbox`         | number[4]          | —                                                | Emprise géographique (filtre)    | Restreint les résultats à une zone rectangulaire. Format : `[west, south, east, north]` en degrés WGS84. Exemples : France métro `[-5.2, 41.3, 9.6, 51.1]`, La Réunion `[55.2, -21.4, 55.9, -20.8]`, Guyane `[-54.6, 2.1, -51.6, 5.8]`. Comportement par provider : Addok = centre du bbox (`lat/lon`), Nominatim = `viewbox` avec `bounded=1`, Photon = `bbox`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 283k  | `modules.geocoding.countrycodes` | string             | —                                                | Filtre pays (ISO 3166-1 alpha-2) | Restreint les résultats à un ou plusieurs pays. Codes séparés par virgule, ex. `"fr"`, `"ar"`, `"fr,be,ch"`. Supporté par Nominatim (`countrycodes=`) et ignoré silencieusement par Addok (France only) et Photon. Pour Photon, utiliser `bbox` à la place.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

---

## 24. Récapitulatif

Le tableau des fichiers est au §1. Les paramètres de chaque domaine, leur défaut et le code qui les lit sont dans
[`inventaire_config_parametres.md`](./inventaire_config_parametres.md), et leur type dans
[`PROFILE_SCHEMA_REFERENCE.md`](./PROFILE_SCHEMA_REFERENCE.md), généré depuis les schémas.

---

## 25. Configuration routes (capacité `modules.route`)

> **Depuis v3.0.0 (S11)** — le module `route` est devenu une **capacité in-core** (`capabilities/route`). Ce n'est plus un pipeline de données autonome : la capacité **décore** une couche de polylignes existante avec des **marqueurs de départ et d'arrivée** dérivés automatiquement de la géométrie de chaque feature. Le **tracé lui-même reste une couche GeoJSON `line` ordinaire** (rendue par le moteur générique, cf. §7) ; la capacité n'ajoute que les extrémités. **BREAKING** : la façade impérative `GeoLeaf.Route` (`init` / `loadFromConfig` / `loadGPX` / `loadGeoJSON` / `show` / `hide` / `filterVisibility`) et le tableau `routes[]` de premier niveau ont été **supprimés**.
>
> **Lecture de fichiers GPX / KML / KMZ** : ce n'est **pas** le rôle de cette capacité — utiliser le plugin **`@geoleaf-plugins/file-import`** (§27), qui convertit ces formats en couches GeoJSON.

### 25.1 Activation & binding (`config/plugins/route.json` → `modules.route`)

La capacité est **opt-in** : absente ou `enabled:false`, les couches lignes s'affichent normalement (aucun marqueur — dégradation gracieuse). Activée, elle décore les couches listées dans `layers` (binding par couche, comme `modules.taxonomy.layers`).

```json
{
    "enabled": true,
    "layers": {
        "routes": {
            "start": { "fillColor": "#2b7cff", "color": "#ffffff", "radius": 6, "weight": 2 },
            "end": { "fillColor": "#ff7b32", "color": "#ffffff", "radius": 6, "weight": 2 },
            "showStart": true,
            "showEnd": true
        }
    }
}
```

| #   | Paramètre                             | Type            | Défaut            | Description                                                                                                                 |
| --- | ------------------------------------- | --------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 283 | `modules.route.enabled`               | boolean         | `false`           | Gate opt-in. Absent/`false` → capacité inactive, les couches lignes s'affichent sans marqueurs.                             |
| 284 | `modules.route.layers`                | object (opaque) | `{}`              | Bindings par couche : `layerId → { start?, end?, showStart?, showEnd? }`. Une couche non listée ne reçoit pas de marqueurs. |
| 285 | `modules.route.layers.<id>.start`     | object          | — (cercle bleu)   | Style du marqueur de **départ** (cercle) : `fillColor`, `color` (contour), `radius`, `weight`, `fillOpacity`.               |
| 286 | `modules.route.layers.<id>.end`       | object          | — (cercle orange) | Style du marqueur d'**arrivée** (cercle), mêmes propriétés que `start`.                                                     |
| 287 | `modules.route.layers.<id>.showStart` | boolean         | `true`            | Affiche le marqueur de départ (1er vertex de chaque feature ligne de la couche).                                            |
| 288 | `modules.route.layers.<id>.showEnd`   | boolean         | `true`            | Affiche le marqueur d'arrivée (dernier vertex ; `MultiLineString` = dernier point du dernier segment).                      |

### 25.2 Comportement

- La capacité s'abonne à `geoleaf:layer:added` (par couche) et `geoleaf:map:ready` (balayage initial). Sur une couche **bindée** à géométrie ligne, elle lit les features via `GeoLeaf.Layers.getFeatures`, dérive les points départ/arrivée et les rend dans **une seule** sous-couche dédiée (`gl-route-<id>-endpoints`). Les deux extrémités y coexistent, distinguées par `properties.role` (`"start"` / `"end"`) : le style de départ est le style de base de la couche, celui d'arrivée est appliqué par une règle `styleRules` sur `role`. _(Auparavant deux couches `-start` / `-end`, donc deux sources MapLibre par itinéraire.)_
- **Itinéraire dynamique** (ex. calculé par un backend) : injecter la polyligne dans une couche via `GeoLeaf.Layers.setData(layerId, featureCollection)` — la capacité re-dérive automatiquement les marqueurs (idempotent).
- **Points intermédiaires (étapes)** : non gérés.

---

## 26. Configuration OGC API Features (couches)

> **Prérequis :** Aucun plugin requis — fonctionnalité native du core `@geoleaf/core` depuis v2.1.0.

La config `data.ogcApi` remplace `data.file` pour charger une couche depuis un serveur OGC API Features (standard OGC, ex. ldproxy, pygeoapi, GeoServer OGC API). Les paramètres sont définis dans le fichier `{layer}_config.json` de la couche.

**Exemple minimal :**

```json
{
    "data": {
        "ogcApi": {
            "url": "https://demo.ldproxy.net/daraa",
            "collectionId": "AeronauticSrf",
            "maxFeatures": 2000
        }
    }
}
```

**Exemple avec rafraîchissement automatique par emprise :**

```json
{
    "data": {
        "ogcApi": {
            "url": "https://api.example.com/collections/pois",
            "maxFeatures": 1000,
            "autoRefresh": true
        }
    }
}
```

| Paramètre                  | Type      | Défaut  | Description                                                                                                                                                                                                       |
| -------------------------- | --------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data.ogcApi.url`          | string    | —       | URL racine ou de collection OGC API Features                                                                                                                                                                      |
| `data.ogcApi.collectionId` | string    | —       | ID de collection (ajouté à l'URL si non inclus)                                                                                                                                                                   |
| `data.ogcApi.bbox`         | number[4] | —       | Emprise **fixe** `[ouest, sud, est, nord]` (WGS84) — l'emprise de la vue relève de `autoRefresh`                                                                                                                  |
| `data.ogcApi.maxFeatures`  | number    | `10000` | Plafond d'entités toutes pages confondues ; au-delà, la collection est tronquée et signalée. `10000` est aussi le maximum : une valeur plus grande est lue comme `10000`, et `limit` ne dépasse jamais ce plafond |
| `data.ogcApi.autoRefresh`  | boolean   | `false` | Rechargement à chaque `moveend` (debounce 300 ms)                                                                                                                                                                 |

### Rapatriement hors-ligne par couche (`offline`)

> **Prérequis :** capacité in-core `modules.offline` activée (elle-même dépendante de `modules.pwa`).

Déclare qu'une couche peut vivre **hors réseau** : ses entités sont rapatriées une fois dans la base
locale, puis relues de là au lieu d'être refetchées.

| Paramètre                              | Type    | Défaut                          | Description                                                                                                                                                                                                                                              |
| -------------------------------------- | ------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `offline.enabled`                      | boolean | `false`                         | Le chargeur lit les entités du magasin local au lieu de refetcher. Un magasin vide retombe sur le réseau                                                                                                                                                 |
| `offline.maxFeatures`                  | integer | — (**requis dès `enabled`**)    | Plafond **dur** d'entités rapatriées : au-delà, le lot est tronqué, le rapport pose `capped: true` et l'utilisateur est averti. Obligatoire depuis R9 — sans lui le chargeur retombe sur 10 000 et une couche plus grande est servie tronquée en silence |
| `offline.maxAgeMs`                     | integer | —                               | Seuil de péremption. Au-delà, `GeoLeaf.Storage.getSyncReport()` rapporte la couche `pulledStale`                                                                                                                                                         |
| `offline.source.url`                   | string  | —                               | URL du service OGC API Features où `GeoLeaf.Storage.pullLayer()` va chercher les entités                                                                                                                                                                 |
| `offline.source.collectionId`          | string  | — (repli : l'`id` de la couche) | Collection à rapatrier                                                                                                                                                                                                                                   |
| `offline.source.versionProperty`       | string  | `updated_at`                    | Propriété portant l'horodatage de fraîcheur, relevé par entité pour rendre un conflit détectable                                                                                                                                                         |
| `offline.source.delta`                 | object  | —                               | Déclare que la source sert les CHANGEMENTS et les SUPPRESSIONS. Absent : chaque rapatriement est complet. Voir sous la table                                                                                                                             |
| `offline.source.delta.freshness`       | string  | — (requis dans le bloc)         | `datetime`, seule valeur : le paramètre `datetime=<marque>/..` d'OGC API Features partie 1, intervalle fermé à son début. Le serveur doit filtrer `datetime` sur la propriété `versionProperty`                                                          |
| `offline.source.delta.deletedProperty` | string  | — (requis dans le bloc)         | Propriété qui marque une entité servie comme SUPPRIMÉE (pierre tombale) : posée — ni absente, ni `null`, ni `false` —, l'entité n'est jamais écrite et sa copie synchronisée quitte l'appareil                                                           |

⚠️ **`offline.enabled` déclare une LECTURE, jamais un droit d'écriture.** L'éditabilité reste décidée
par les drapeaux d'édition de la couche : télécharger une couche ne la rend pas modifiable.

⚠️ **La source de rapatriement n'est pas `data.ogcApi`, et ce n'est pas interchangeable.** `data.*`
est la source d'**affichage** ; `offline.source` la source de **rapatriement**. Après un
rapatriement, c'est le magasin local qui sert la couche, et `data.*` devient le repli.

⚠️ **`offline.maxAgeMs` n'a délibérément AUCUN défaut.** Absent, une couche rapatriée est rapportée
`pulled` indéfiniment, jamais périmée. Un seuil par défaut ferait lever au rapport des alertes de
péremption qu'aucun intégrateur n'a demandées et qu'aucun ne pourrait faire taire — un statut qu'on
ne peut pas calculer ne se devine pas.

```json
{
    "offline": {
        "enabled": true,
        "maxFeatures": 5000,
        "source": { "url": "https://exemple.tld/ogc" }
    }
}
```

Le rapatriement s'appelle depuis l'application : `await GeoLeaf.Storage.pullLayer("ma_couche")`, avec
une emprise optionnelle `{ bbox: [ouest, sud, est, nord] }`. Le téléchargement du volet hors ligne
l'appelle avec l'emprise de la zone qui y est choisie, et sans emprise quand aucune zone ne l'est. Il ne
jette pas — il rend un rapport
`{ fetched, written, preserved, unchanged, removed, skipped, capped, aborted, mode, refused }`, où
`refused` nomme le motif quand rien n'a été écrit.

**Un rapatriement converge sur sa source.**

- Une entité servie sous le marqueur de fraîcheur déjà rangé n'est pas réécrite (`unchanged`). Une
  entité servie sans marqueur l'est toujours.
- Un rapatriement **complet** retire de l'appareil les entités synchronisées qu'il n'a pas rendues
  (`removed`), c'est-à-dire supprimées côté serveur ou sorties de l'emprise. Avec une emprise, la
  dernière zone rapatriée remplace donc la précédente.
- Le travail local n'est jamais retiré.
- Un rapatriement coupé par `maxFeatures`, abandonné ou en échec ne retire rien.

**Avec `offline.source.delta`**, le premier rapatriement est complet. Les suivants, pour la même
source et la même emprise, ne demandent que `datetime=<marque>/..` (`mode: "delta"`). La marque est
le plus grand marqueur déjà servi. Ils retirent les pierres tombales, et ne retirent rien d'autre.
La marque s'efface, et le rapatriement suivant redevient complet, dans quatre cas :

- une purge du cache local ;
- un changement de zone ou de source ;
- un delta coupé par le plafond ;
- un marqueur qui n'est pas un instant lisible.

Ce que le serveur doit garantir pour que cela tienne — marqueur, visibilité, pierres tombales — est
écrit dans [le contrat serveur](../../packages/core/docs/SERVER_CONTRACT.md).

### En-têtes HTTP personnalisés (`data.headers`)

> **Prérequis :** Aucun plugin requis — natif core.

Pour une couche chargée depuis un `data.dataUrl` distant (endpoint renvoyant directement du GeoJSON, ex. PostgREST/PostGIS), `data.headers` permet d'attacher des en-têtes HTTP statiques — typiquement la négociation de contenu (`Accept`). Quand `data.headers` est présent, la couche est récupérée **sur le thread principal** (le chemin worker ne forwarde pas les en-têtes par couche). L'en-tête `Authorization` n'a pas à être déclaré ici : il reste centralisé dans le plugin Connector (patch `fetch` global sur le `baseUrl` configuré).

```json
{
    "data": {
        "dataUrl": "https://qgis.example.com/demo_qgis",
        "headers": {
            "Accept": "application/geo+json"
        }
    }
}
```

| Paramètre      | Type                     | Défaut | Description                                                           |
| -------------- | ------------------------ | ------ | --------------------------------------------------------------------- |
| `data.headers` | `Record<string, string>` | —      | En-têtes HTTP statiques pour un `dataUrl` distant (fetch main-thread) |

⚠️ **Une source qui déclare des en-têtes ne suit aucune redirection.** Le navigateur rejouerait ces en-têtes à l'adresse vers laquelle la source le renvoie, autre origine comprise. La lecture échoue alors avec une erreur qui nomme l'adresse demandée : déclarer l'adresse finale (`https`, barre finale, hôte définitif). La règle vaut aussi pour `data.ogcApi.headers`.

---

## 27. Plugin file-import

> **Package :** `@geoleaf-plugins/file-import` — MIT — `registry.npmjs.org`
> **Namespace public :** `GeoLeaf.FileImport`
> **Chargement :** `<script type="module" src="dist/geoleaf-file-import.plugin.js"></script>`

Le plugin file-import permet de convertir des fichiers géospatiaux (GPX, KML, KMZ, CSV, TopoJSON) en GeoJSON et de les importer directement comme couches sur la carte via `GeoLeaf.FileImport.importAsLayer()`.

### API publique

| Méthode                                                | Description                                                                                  |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `GeoLeaf.FileImport.convert(file)`                     | Convertit un `File` ; rend `{ data, warnings }`, `data` étant la `FeatureCollection` GeoJSON |
| `GeoLeaf.FileImport.importAsLayer(file, options?)`     | Convertit un `File` et ajoute la couche sur la carte ; rend l'id de la couche                |
| `GeoLeaf.FileImport.getSupportedFormats()`             | Retourne la liste des formats supportés                                                      |
| `GeoLeaf.FileImport.registerConverter(ext, converter)` | Enregistre un converter personnalisé                                                         |

### Formats supportés

| Format   | Extensions  | Notes                                                   |
| -------- | ----------- | ------------------------------------------------------- |
| GPX      | `.gpx`      | Waypoints, tracks, routes, élévation, extensions Garmin |
| KML      | `.kml`      | Placemarks, styles, dossiers hiérarchiques, TimeSpan    |
| KMZ      | `.kmz`      | Archive ZIP contenant un `.kml` (décompression fflate)  |
| CSV      | `.csv`      | Colonnes lat/lng ou WKT (heuristique automatique)       |
| TopoJSON | `.topojson` | Conversion via `topojson-client.feature()`              |

---

## 28. Plugin flatgeobuf

> **Package :** `@geoleaf-plugins/flatgeobuf` — MIT — `registry.npmjs.org`
> **Namespace public :** `GeoLeaf.FlatGeobuf`
> **Chargement :** `<script type="module" src="dist/geoleaf-flatgeobuf.plugin.js"></script>`

Le plugin flatgeobuf charge des fichiers FlatGeobuf (format binaire géospatial à accès aléatoire efficient, basé sur FlatBuffers). Supporte le filtrage spatial par bbox via l'index R-tree du format.

### API publique

| Méthode                                           | Description                                                     |
| ------------------------------------------------- | --------------------------------------------------------------- |
| `GeoLeaf.FlatGeobuf.load(url, options)`           | Charge un fichier FlatGeobuf et retourne un `FeatureCollection` |
| `GeoLeaf.FlatGeobuf.loadAsLayer(url, options)`    | Charge et ajoute la couche sur la carte                         |
| `GeoLeaf.FlatGeobuf.loadBbox(url, bbox, options)` | Chargement filtré spatialement via bbox R-tree                  |

### Options principales

<!-- geoleaf:docs:default maxFeatures packages/plugins/flatgeobuf/src/internal.ts DEFAULT_MAX_FEATURES -->
<!-- geoleaf:docs:default maxBytes packages/plugins/flatgeobuf/src/fgb-guards.ts DEFAULT_MAX_BYTES -->

| Option        | Type        | Description                                                                                                                                                                                                                                                                                                                             |
| ------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `maxFeatures` | number      | Limite anti-DoS mémoire (défaut : 100 000)                                                                                                                                                                                                                                                                                              |
| `maxBytes`    | number      | Plafond d'octets lus, fichier entier ou cumul des plages (défaut : `52428800`, soit 50 Mo) ; au-delà, `FgbRefusedError` de code `too-large`. Les sommets sont plafonnés à 5 000 000 ; un `maxBytes` au-dessus de 80 Mo relève ce plafond, d'un sommet pour 16 octets. Option de l'API seulement : une couche de profil ne la relève pas |
| `signal`      | AbortSignal | Contrôle d'annulation de la requête streaming                                                                                                                                                                                                                                                                                           |

---

## 29. Plugin COG

> **Package :** `@geoleaf-plugins/cog` — npmjs.org, accès public
> **Namespace public :** `GeoLeaf.COG`
> **Chargement :** `<script type="module" src="dist/geoleaf-cog.plugin.js"></script>`

Le plugin COG (Cloud Optimized GeoTIFF) permet d'afficher des fichiers GeoTIFF optimisés directement sur la carte via des HTTP range requests. Utilise `geotiff.js` pour le décodage et injecte le résultat comme source `type: "image"` MapLibre.

### API publique

| Méthode                                    | Description                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `GeoLeaf.COG.addLayer(url, map, options?)` | Charge et affiche un COG sur la carte MapLibre native `map` ; rend une poignée `{ id, remove(), update(options) }` |
| `GeoLeaf.COG.removeLayer(map, id)`         | Supprime la couche COG de la carte                                                                                 |
| `GeoLeaf.COG.getInfo(url)`                 | Retourne les métadonnées du COG (bounds, résolution, bandes, projections)                                          |

### Options `addLayer`

| Option     | Type                  | Description                                                                                                                                                                                     |
| ---------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`       | string                | Identifiant de la source et de la couche MapLibre. Absent : `cog-layer-{horodatage}`.                                                                                                           |
| `opacity`  | number                | Opacité de la couche, de 0 à 1 (défaut : `1`).                                                                                                                                                  |
| `overview` | `"auto"` \| number    | Niveau de vue d'ensemble à rendre : `"auto"` choisit d'après la largeur de la vue, un nombre force un niveau (`0` = pleine résolution) (défaut : `"auto"`).                                     |
| `bands`    | `[n]` ou `[r, g, b]`  | Bandes à rendre, numérotées **à partir de 1** : trois bandes pour une composition colorée, une seule pour un rendu en niveaux de gris. Absent : les trois premières bandes, ou la bande unique. |
| `colorMap` | `Array<[r, g, b, a]>` | Table de 256 couleurs appliquée au rendu d'une seule bande. Absent : niveaux de gris.                                                                                                           |
| `nodata`   | number                | Valeur rendue transparente. Absent : celle que déclarent les métadonnées du fichier.                                                                                                            |
| `maxBytes` | number                | Garde mémoire : plafond, en octets, des données raster chargées — au-delà, le chargement est refusé (défaut : `52428800`, soit 50 Mo).                                                          |
| `signal`   | AbortSignal           | Annule un chargement en cours.                                                                                                                                                                  |

### Couche déclarée dans un profil

Une couche dont le fichier de configuration porte `"plugin": "cog"` est chargée sans code : l'image
devient une couche de la carte, à son rang et sous son libellé. Clés lues par le plugin :

| Clé        | Type             | Description                                                                                                                                                                                           |
| ---------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`       | string           | Identifiant de la couche.                                                                                                                                                                             |
| `label`    | string           | Libellé au gestionnaire de couches. Absent : l'identifiant.                                                                                                                                           |
| `zIndex`   | number           | Rang parmi les couches de la carte.                                                                                                                                                                   |
| `data.url` | string           | Adresse absolue (http ou https) du fichier.                                                                                                                                                           |
| `colorMap` | `[r, g, b, a][]` | Table de 256 couleurs d'une image à une seule bande, de même forme que l'option `colorMap` de `addLayer` (§7.1, #63f). Absente : niveaux de gris. Une table d'une autre forme fait refuser la couche. |

Les autres options de `addLayer` (`opacity`, `overview`, `bands`, `nodata`) ne se déclarent pas au profil.

---

## 30. Sélecteurs d'interface — `profile-switcher`, `language-switcher`, `theme-palette` (capacités in-core)

Trois capacités **opt-in** qui offrent à l'utilisateur final un choix que l'intégrateur, sinon,
fige en configuration. Elles se déclarent dans **`profiles/geoleaf.config.json`** (bloc racine, et
non par profil : un sélecteur qui disparaît selon le profil affiché serait un piège).

Contrat commun : `modules.<id>.enabled` — `false` ou absent → **aucun sélecteur**, la valeur reste
celle du JSON ; `true` → le sélecteur s'affiche. Non déclarée, une capacité n'embarque ni son code
ni son CSS (tree-shaking).

### 30.1 `modules.profile-switcher` — sélecteur de profil de données

Affiche un bouton **à droite du logo**, avant celui des thèmes, sur ordinateur et tablette ; une ligne
des réglages sur téléphone. Changer de profil
recharge la page sur le jeu de données choisi.

```json
{ "modules": { "profile-switcher": { "enabled": true } } }
```

<!-- geoleaf:docs:key-prefix modules.profile-switcher -->

| Clé       | Type      | Défaut  | Description                                                        |
| --------- | --------- | ------- | ------------------------------------------------------------------ |
| `enabled` | `boolean` | `false` | Affiche le sélecteur. Requiert **au moins 2 profils** disponibles. |

⚠️ **La liste des profils ne se configure pas ici.** Elle est **récoltée au déploiement** par
`scripts/build-deploy.cjs`, qui lit chaque `profiles/<id>/profile.json` et écrit
`data.availableProfiles` dans le `geoleaf.config.json` livré. Ajouter un dossier de profil suffit :
il n'y a aucune liste à tenir à jour. Un navigateur ne pouvant pas énumérer un répertoire serveur,
la découverte **doit** se faire au build ; servie directement depuis les sources (sans étape de
déploiement), l'application n'affiche simplement pas de sélecteur.

Des champs **optionnels** de `profile.json` règlent la liste :

| Champ          | Type      | Rôle                                                                                                                                                                                                |
| -------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `displayLabel` | `string`  | Libellé court du sélecteur. Absent → repli sur `label`, puis `id`.                                                                                                                                  |
| `icon`         | `string`  | Emoji du profil, rendu par `GeoLeaf.ProfileSwitcher.list()`. Le sélecteur ne le dessine pas : une option ne tient que du texte, et un lecteur d'écran épelait l'emoji.                              |
| `listed`       | `boolean` | `false` : le profil est déployé et démarre (choix mémorisé, option `profile` du boot), mais n'apparaît pas dans la liste. Le profil actif (`data.activeProfile`) doit rester listé. Absent → listé. |
| `listOrder`    | `integer` | Place dans la liste, croissante. Absent → après les profils qui en ont un, par identifiant.                                                                                                         |

Le choix est mémorisé (`localStorage`). `sessionStorage['gl-selected-profile']` reste prioritaire et
**one-shot** : c'est le canal pour forcer un profil le temps d'un chargement.

### 30.2 `modules.language-switcher` — sélecteur de langue

Ligne « Langue » du bouton des réglages : chaque langue y est écrite dans sa propre langue. Le changement
recharge la page avec `?lang=<code>`.

```json
{ "modules": { "language-switcher": { "enabled": true, "languages": ["fr", "en"] } } }
```

<!-- geoleaf:docs:key-prefix modules.language-switcher -->

| Clé         | Type       | Défaut                              | Description                                                                |
| ----------- | ---------- | ----------------------------------- | -------------------------------------------------------------------------- |
| `enabled`   | `boolean`  | `false`                             | Affiche le bouton de langue.                                               |
| `languages` | `string[]` | `[]` (vide : les six dictionnaires) | Restreint la liste offerte, ex. `["fr","en"]`. Un code inconnu est ignoré. |

Ordre de résolution de la langue : **`?lang=`** → `localStorage['gl-lang']` → `ui.language` → `fr`.
Le paramètre d'URL reste prioritaire pour qu'un **lien partagé affiche la même langue chez son
destinataire que chez son auteur**. La langue se fixe au boot, une fois le profil chargé. Un
libellé demandé plus tôt suit la configuration du moment, sans rien figer ni écrire dans la page.

Un profil est écrit dans **une** langue : la traduction porte sur l'interface (boutons, panneaux,
messages), pas sur les textes du profil. Une seule langue est téléchargée, celle qui s'affiche.

### 30.3 `modules.theme-palette` — couleur d'accent

Ligne « Couleur » du bouton des réglages, qui ouvre un choix de palettes. Le changement est
**immédiat, sans rechargement**.

```json
{
    "modules": {
        "theme-palette": {
            "enabled": true,
            "default": "default"
        }
    }
}
```

<!-- geoleaf:docs:key-prefix modules.theme-palette -->

| Clé        | Type      | Défaut                                  | Description                                                                                  |
| ---------- | --------- | --------------------------------------- | -------------------------------------------------------------------------------------------- |
| `enabled`  | `boolean` | `false`                                 | Affiche le **bouton**. Requiert au moins 2 palettes.                                         |
| `default`  | `string`  | `"default"`                             | Palette appliquée sans choix mémorisé — **et palette fixe quand `enabled` vaut `false`**.    |
| `palettes` | `array`   | `[]` (vide : les cinq palettes du cœur) | Palettes offertes : `{ id, label, swatch }`. Une palette du cœur se nomme par son seul `id`. |

💡 **Le cas le plus fréquent en production est `enabled: false`** : l'intégrateur fixe sa couleur de
marque via `default` et n'offre aucun choix. La palette configurée s'applique quand même — seul le
bouton disparaît. ⚠️ Vrai depuis 3.20.6 : jusqu'en 3.20.5, `enabled: false` empêchait aussi la
capacité de démarrer, et l'interface gardait sa couleur d'origine. Sur une version antérieure, **omettre**
`enabled` plutôt que l'écrire à `false`.

⚠️ **Trois réglages portent le mot « thème » et sont indépendants :**

| Réglage                        | Ce qu'il change                                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `modules.theme-palette`        | La couleur d'accent de l'interface (cette section)                                 |
| `modules.theme-toggle.enabled` | La ligne « Thème clair ou sombre » du bouton des réglages (opt-in, défaut `false`) |
| `modules.theme-selector`       | Les thèmes de **carte** (jeux de couches, `themes.json`), sous le titre            |

Le cœur livre cinq palettes, nommées dans la langue affichée : `default` (ardoise), `green`, `blue`,
`violet` et `orange`. Le choix de l'utilisateur est mémorisé (`localStorage['gl-palette']`) et
appliqué avant le premier rendu, sans clignotement.

**Une palette tient en deux couleurs**, une par thème ; tout le reste s'en déduit (bandeau, onglet
actif, ruban, boutons principaux, sélections). Pour ajouter la vôtre, déclarez-la dans le profil et
écrivez ses deux couleurs dans votre feuille de style :

```json
{
    "modules": {
        "theme-palette": {
            "default": "corp",
            "palettes": [
                { "id": "corp", "label": "Maison", "swatch": "#0f766e" },
                { "id": "default" }
            ]
        }
    }
}
```

```css
:root[data-gl-palette="corp"] {
    --gl-palette-light: #0f766e; /* porte un texte blanc : 4,5:1 au moins */
    --gl-palette-dark: #5eead4; /* porte un texte foncé */
}
```

## 31. Accès clavier à la carte — `modules.map-access` (capacité in-core)

Capacité **active par défaut** : un profil qui ne dit rien est accessible au clavier. Elle ajoute
l'action de barre « Entités de la carte » (liste des entités dessinées dans la vue, ouverture d'une
fiche au clavier), le pointeur clavier que les outils appellent pour désigner un point, une emprise
ou une suite de points (`GeoLeaf.MapAccess.pickPoint`, `pickExtent`, `startPointSession`), et la
boussole qui apparaît quand la vue est tournée ou inclinée.

```json
{ "modules": { "map-access": { "maxListed": 300, "panStepPx": 80 } } }
```

<!-- geoleaf:docs:key-prefix modules.map-access -->

| Clé         | Type      | Défaut | Description                                                                                  |
| ----------- | --------- | ------ | -------------------------------------------------------------------------------------------- |
| `enabled`   | `boolean` | `true` | `false` retire l'action de barre, le pointeur et la boussole.                                |
| `maxListed` | `number`  | `200`  | Entrées montrées au plus ; au-delà, la liste dit combien elle en tait et invite à zoomer.    |
| `panStepPx` | `number`  | `100`  | Pas d'une flèche du pointeur, en pixels ; Maj le multiplie par quatre. Non positif → défaut. |

⚠️ **Éteindre la capacité retire l'accès clavier à la carte.** Un service qui le fait doit offrir
une autre voie d'accès aux entités, sans quoi il n'est plus conforme.

Le libellé d'une entité est le premier champ non vide parmi `attributes.titleField`, les champs de
recherche (`searchable.fields`), les colonnes du tableau, puis `name` ou `title` : déclarer un
`titleField` par couche donne une liste lisible.

## 32. Autres clés

Clés acceptées par les schémas, absentes des tableaux ci-dessus ou seulement citées.

### Modules du cœur

Sans fichier de configuration, chacun de ces modules est actif.

| Clé                                       | Type    | Défaut   | Description                                                |
| ----------------------------------------- | ------- | -------- | ---------------------------------------------------------- |
| `modules.labels.enabled`                  | boolean | `true`   | Étiquettes de texte des couches                            |
| `modules.scale.enabled`                   | boolean | `true`   | Échelle de la carte                                        |
| `modules.coordinates.decimals`            | number  | `6`      | Nombre de décimales des coordonnées affichées              |
| `modules.permalink.enabled`               | boolean | `true`   | Garde l'état de la carte dans l'adresse de la page         |
| `modules.permalink.mode`                  | string  | `"hash"` | Écriture de cet état : `"hash"`, `"query"` ou `"compact"`  |
| `modules.permalink.share.enabled`         | boolean | `true`   | Fonction de partage                                        |
| `modules.toast-renderer.enabled`          | boolean | `true`   | Affiche les notifications. Éteint, elles vont à la console |
| `modules.toast-renderer.showThemeApplied` | boolean | `true`   | Annonce le changement de thème                             |

`modules.permalink.fields` choisit les éléments de l'état écrits dans l'adresse.

### Profil et interface

| Clé                       | Fichier               | Description                                                             |
| ------------------------- | --------------------- | ----------------------------------------------------------------------- |
| `Files.mappingFile`       | `profile.json`        | Correspondance d'une source qui n'est pas du GeoJSON                    |
| `map.maxPitch`            | `profile.json`        | Inclinaison la plus forte de la carte, de 0 à 85 degrés                 |
| `map.sky`                 | `profile.json`        | Ciel, horizon et brume de la carte inclinée                             |
| `ui.showCredentialButton` | `config/core/ui.json` | Bouton de connexion du greffon `connector`                              |
| `ui.showEditor`           | `config/core/ui.json` | Ancien nom de `modules.editor.showButton`, lu quand celui-ci est absent |
| `data.profileBundle`      | `geoleaf.config.json` | Profil donné en mémoire : aucune requête n'est faite pour le charger    |
| `data.availableProfiles`  | `geoleaf.config.json` | Liste du sélecteur de profil, écrite par la construction du déployé     |

### Fond de carte

| Clé                         | Description                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------- |
| `basemaps.<id>.tiles`       | Liste d'adresses de tuiles, à la place de `url`                                     |
| `basemaps.<id>.tileSize`    | Taille des tuiles, en pixels                                                        |
| `basemaps.<id>.imageSource` | Image posée sur la carte (type `image`) : `url`, `coordinates` des coins, `opacity` |
| `basemaps.<id>.time`        | Dates du fond, lues par le greffon `timeline`                                       |

### Couche

| Clé                                               | Description                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `geometryType`                                    | Autre nom de `geometry`                                                                     |
| `plugin`                                          | Greffon qui charge la couche                                                                |
| `data.dataUrl`                                    | Adresse d'un GeoJSON distant                                                                |
| `data.url`                                        | Adresse lue par le greffon nommé dans `plugin`                                              |
| `data.realtime`                                   | Couche rafraîchie, lue par le greffon `realtime-layer`                                      |
| `data.ogcApi.limit`                               | Entités par page                                                                            |
| `data.ogcApi.autoRefreshDebounce`                 | Attente après un déplacement de la carte avant une nouvelle lecture, en millisecondes       |
| `data.ogcApi.headers`                             | En-têtes ajoutés à la requête. Un profil est public : aucun secret ici                      |
| `data.ogcApi.cursorPath`                          | Chemin de la page suivante dans la réponse, quand le serveur ne donne pas de lien `next`    |
| `write.enabled`, `.endpoint`, `.dialect`, `.auth` | Où partent les modifications de la couche                                                   |
| `write.geometryProperty`, `.properties`           | Nom de la géométrie, et propriétés envoyées                                                 |
| `edition.accuracyField`                           | Propriété qui reçoit la précision du GPS, en mètres. Elle doit être dans `write.properties` |
| `time.cumulative`                                 | Ce qui est apparu reste montré jusqu'à la dernière date                                     |

### Style

| Clé                               | Description                                                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| `style.paint`, `.expressionPaint` | Propriétés de dessin de MapLibre, transmises telles quelles                                        |
| `styleRules[].style.extends`      | `"base"`, seule valeur lue : la règle garde les propriétés du style de base qu'elle ne déclare pas |
| `style.lineCap`, `.lineJoin`      | Bouts et angles d'une ligne                                                                        |
| `styleRules[].label`              | Nom de la règle                                                                                    |
| `styleRules[].legend.order`       | Place de la règle dans la légende                                                                  |
