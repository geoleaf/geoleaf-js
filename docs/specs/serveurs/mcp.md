---
type: spec-server
title: mcp — le serveur MCP de GeoLeaf, qui écrit, valide et montre un profil
server_id: mcp
package: "@geoleaf/mcp"
statut: stable — se met à jour en même temps que le code qu'il décrit
verifie_contre: ae21ccafa
date: 22 décembre 2026
---

# mcp — le serveur MCP de GeoLeaf, qui écrit, valide et montre un profil

**Type :** serveur Node **publié** · **Paquet :** `@geoleaf/mcp` · **Commande :** `geoleaf-mcp` ·
**Code :** `packages/mcp/` · **Vérifié contre :** voir `verifie_contre` en tête.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (dépendances à jour).** `ae21ccafa` : montée de version de dépendances, aucune source du paquet modifiée ; rien de ce que la fiche décrit ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (FlatGeobuf 4.8.0, mcp 0.4.0).** `b243c5972` : le paquet demande `flatgeobuf` ^4.8.0, dont la lecture prend ses options dans un objet ; `flatGeobufColumns` suit. Aucun outil ne change de contrat. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (mcp 0.4.0, sources européennes).** `ce427c76b` : quatre entrées au guide des sources (API Eurostat en JSON-stat, surfaces brûlées d'EFFIS, OurAirports, centrales du WRI) ; aucun outil ne change. Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (mcp 0.4.0, quatre sources de plus).** `c33e434be` : quatre entrées au guide des sources (éCO2mix régional, open data SNCF, indice ATMO, DATAtourisme par région) ; aucun outil ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (mcp 0.4.0, guide des sources).** `acec0d831` : une entrée GBIF au guide des sources, des mots-clés pour le WFS de la Géoplateforme et Melodi ; aucun outil ne change. Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 21/12/2026 couvre (mcp 0.4.0, descripteur).** `96b18f4c9` collatérale : le descripteur embarqué décrit `listed` et `listOrder` de `profile.json`, et la plage du core passe à `^3.32.0` ; aucun outil ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre (mcp 0.4.0, PapaParse).** `79c9d0384` : PapaParse relevé à `^5.7.1`, sans changement d'outil. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre (mcp 0.3.1, couche raster).** `aa37bbf80` : `diagnose_boot` rend une couche raster `image: true`, sans compte ni constat `empty` (§Aperçu). Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 21/12/2026 couvre (mcp 0.3.0, encodage).** `6f85e002b` : lecture d'une source en Windows-1252 quand ses octets ne sont pas de l'UTF-8, copie embarquée et fichier préparé réencodés en UTF-8 (§Outils et ressources, « Encodage des sources » ; §Ce qui ne se devine pas). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (mcp 0.3.0, sobriété).** `077cff017` : instructions du serveur et réponses de rechargement qui réduisent le nombre de tours (§Outils et ressources, « Sobriété en tours »). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (mcp 0.3.0, cartes).** De `f964dfd73` à `8be4cfc81`, `1985920e3` (README du paquet), `e5300eb49` (TSDoc) `906f28db9` (types des tests, surface d'API) et `92a0de1e8` (commentaire) : `set_fields`, rappel `no-fields` et `no-title`, module `print` des profils neufs et `set_map`, étiquettes de `set_style`, `set_basemap`, accessibilité du contenu, corrections de la relecture adverse (§Outils et ressources, §Modèle de menace). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (mcp 0.3.0, diagnostic).** `a192c544e` : la page relaie les erreurs que le core journalise sans lever, dit si son onglet est masqué et quel fond elle tient ; constats `tab-hidden` et `no-basemap` (§Aperçu). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (recette finale, mcp 0.2.0).** `f7cc3010f` : le README d'un export sans couche de données. `89103ff66` : faits nommés, quatre dans la popup, nom du circuit envoyé. `750284e57` : `uncoloured` et le texte des boutons dans les réponses. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (mcp 0.2.0).** `c59ceddb2` : `set_itinerary`, `set_circuits`, les tuiles d'altitude du guide des sources. `bee811ca0` : changer de moteur retire l'adresse de l'ancien, `label` renomme la couche, un circuit n'a qu'un titre, une propriété inconnue de `details` est refusée.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (mcp 0.1.3).** `177488500` : l'aperçu sert aussi `elevation-profile`, dépendance neuve du paquet — elle doit être sur npm avant lui. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre (reprise de `main`, mcp 0.1.3).** `ef5f95d5a` collatérale : le descripteur embarqué porte les clés de la randonnée, absentes de la 0.1.2 publiée. Le code du serveur est inchangé.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre (fusion de `main`, core 3.30.0).** `8b496b559` réunit mcp 0.1.2 sur les deux lignes ; le descripteur embarqué porte les clés des clusters et celles de `routing`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre (mcp 0.1.2).** Collatérale : `3aec7bc37` ne pose que le numéro de version et les plages des paquets embarqués. Les clés du style des clusters arrivent à `describe_params` par le descripteur, et les deux avertissements neufs à `validate_profile` par `profile-kit` ; aucun outil ne change.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande ou la constante qui le porte est
>    citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Les chemins de cette fiche sont relatifs à la racine du dépôt.**

## Rôle

GeoLeaf ne branche pas d'IA : il **s'expose à n'importe quel client d'IA** par le protocole MCP. Le
client apporte son modèle et ses autres serveurs ; les serveurs de données publiques **cherchent**,
`@geoleaf/mcp` **écrit, valide, montre et exporte** un profil, dans un seul dossier désigné au
lancement. GeoLeaf n'a ni clé d'API à garder ni fournisseur d'IA à maintenir.

Ce n'est **pas un greffon** : il tourne sous Node, à côté du client qui le lance, et le contrat de
plugin ne le juge pas. Il déclare sa nature au manifeste (`"geoleaf": { "kind": "server" }`), que
`scripts/lib/packages.cjs` lit (`servers()`) ; une gate qui ne sait pas traiter cette nature jette
au lieu de la sauter. Il obéit aux conventions ESM du dépôt et au partage public.

La logique de profil — brouillon, commandes, descripteur, validation, compilation, export — n'est
pas recodée ici : elle vient de la bibliothèque privée `@geoleaf/profile-kit`
([sa fiche](../libs/profile-kit.md)), inlinée au build, la même que le studio.

| Audience               | Ce qu'elle veut                                                     | Parcours type                                                                                   |
| ---------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Utilisateur d'IA       | Voir une donnée publique sur une carte, sans connaître GeoLeaf      | « Montre-moi … » → le client cherche → le serveur écrit et valide → l'aperçu s'ouvre → export   |
| Intégrateur GeoLeaf    | Écrire ou corriger un profil plus vite, comprendre un échec de boot | « Pourquoi ma couche ne s'affiche pas ? » → `diagnose_boot` → cause nommée → correction validée |
| Éditeur d'une instance | Publier le résultat sur son serveur                                 | Export → dépôt dans `profiles/` du serveur, geste humain : le serveur MCP ne publie jamais rien |

## Exigences

| Exigence                                                                                                                               | Où elle se tient                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Tout client MCP (stdio, HTTP local) décrit, écrit, valide et exporte un profil                                                         | `packages/mcp/src/tools/registry.ts`, `packages/mcp/src/server.ts` |
| Aucun profil invalide n'atteint le disque ni la carte : chaque écriture compile le profil entier d'abord, un refus nomme sa cause      | `packages/mcp/src/profile/save-profile.ts`                         |
| Une seule logique de profil, partagée avec le studio                                                                                   | `@geoleaf/profile-kit`                                             |
| Une couche qui ne s'affiche pas a une cause nommée (schéma, greffon absent, CORS, CSP, type MIME, table de jointure, couche vide)      | `packages/mcp/src/tools/diagnose-boot.ts`, `boot-checks.ts`        |
| Un guide des sources généré, daté, à trois niveaux, gardé contre la péremption                                                         | `packages/mcp/guide/`, `scripts/gen-sources-guide.cjs`             |
| Licence et crédit portés par chaque couche (`data.licence`, `data.attribution`), exigés à l'export, récapitulés au README généré       | `packages/mcp/src/export/`                                         |
| Lier ou embarquer, couche par couche ; l'embarqué borné en taille, refusé pour une licence qui interdit la redistribution              | `packages/mcp/src/export/embed.ts`, `licences.ts`                  |
| Un aperçu local en même origine ; profil appliqué par rechargement, style retouché à chaud                                             | `packages/mcp/src/preview/`                                        |
| Écritures sous la racine désignée seulement ; aucune commande, aucune écriture vers un serveur distant                                 | `packages/mcp/src/profile-root.ts`                                 |
| Utilisable par un modèle local : surface d'outils filtrable (`--tools`), schémas typés jusqu'aux éléments, réponses courtes plafonnées | `packages/mcp/src/launch-args.ts`, `server.ts`                     |

## Outils et ressources

La liste des outils, leur rôle et leurs refus sont au [README du paquet](../../../packages/mcp/README.md)
(§Tools), qui fait foi pour l'intégrateur ; la liste exécutable est `ALL_TOOLS` de
`packages/mcp/src/tools/registry.ts`. Un outil vit dans `packages/mcp/src/tools/`, un fichier par
outil. Les ressources (`geoleaf://rules`, `guide`, `schema`, `sources`) sont déclarées dans
`packages/mcp/src/resources.ts` ; elles sont copiées dans le paquet au build depuis la version de
GeoLeaf qui le construit, jamais lues sur le réseau, et un document trop long est servi en index de
sections.

Deux outils règlent un module plutôt qu'une couche : `set_itinerary` et `set_circuits`
(`packages/mcp/src/tools/set-itinerary.ts`, `set-circuits.ts`). La couche où le greffon `routing`
dessine son calcul est déclarée **vide** et remplie par la carte : elle n'a ni source ni crédit, et
`packages/mcp/src/profile/run-time-layer.ts` le dit à la validation, à l'export et au diagnostic. Une
couche qui porte ce nom et contient une entité redoit un crédit. Rappelés, les deux outils gardent ce
qu'on ne redonne pas, à une exception : changer de moteur sans donner d'adresse retire celle de l'ancien. Les boutons d'un circuit viennent
d'une **liste fermée** (`packages/mcp/src/profile/circuit-fields.ts`) : un identifiant d'action mal
écrit dessine un bouton qui ne fait rien. Chacun envoie le nom du circuit (`payloadFields`) : sans identifiant,
c'est ce qui départage deux circuits superposés. Chaque fait porte son nom (« 450 m » seul ne dit pas de quoi), et la
popup n'en montre que quatre : au-delà, les boutons passaient sous le pli, sans rien pour le signaler.

Quatre outils écrivent ce qu'un lecteur de la carte voit d'elle sans rien cliquer de plus :
`set_fields` (la fiche d'une entité), l'option `label` de `set_style` (les étiquettes), `set_map` (le
titre et le bouton d'export), `set_basemap` (le fond). La fiche de `set_fields` et celle de
`set_circuits` s'écrivent par un socle commun (`packages/mcp/src/profile/attribute-fields.ts`) :
chacun garde ce que l'autre a posé, et un champ éditable n'est jamais retiré en silence. Un nom de
propriété y est **nu** pour une étiquette (le moteur lit `["get", nom]`) et préfixé de `properties.`
pour un champ de fiche ; les deux sont contrôlés contre la donnée embarquée par la même fonction, et
la donnée liée est écrite sans contrôle, avec une note. Une couche dont un clic n'affiche rien, ou
dont les entités n'ont pas de nom, est rappelée par `add_layer`, `validate_profile` et
`diagnose_boot` (`no-fields`, `no-title`) : c'est un rappel, jamais des champs par défaut.

Un profil **neuf** reçoit le module `print` (`EXPORT_MODULE` de
`packages/mcp/src/profile/open-profile.ts`) : le bouton qui télécharge la carte en PDF ou en JPG.
Un profil existant n'est pas touché ; `set_map` l'ôte ou l'ajoute. Le PDF est une image : la fiche
d'accessibilité du core le déclare (RGAA 13.3), et le README d'un export le répète.

Le core n'affiche ses fonds intégrés que **tant qu'un profil n'en déclare aucun** : le premier fond
que `set_basemap` déclare les remplace, et la réponse le dit.

L'aperçu charge les greffons **un par un**, dans l'ordre de `requiredPlugins`
(`packages/mcp/src/tools/boot-checks.ts`) : `navigation` refuse de se charger avant `routing`, et la
carte entière ne démarrait pas. Le README d'un export donne le même ordre.

`prepare_data` ne transforme une donnée que par des **étapes typées d'une liste fermée**
(`packages/mcp/src/data/steps.ts`) : jamais de code fourni par le client. Les étapes sur les lignes
(`filter`, `extract`, `pivot`) sont dans `steps-rows.ts`, celles sur la géométrie (`simplify`, `clip`,
`track`) dans `steps-geometry.ts`. Elle lit un CSV, un GeoJSON, le JSON d'une API
(`packages/mcp/src/data/api-json.ts` : une liste d'enregistrements à la racine, en `[page, lignes]`
ou sous `results`, `records`, `data`, `lines`, `observations`, `items`, les objets imbriqués aplatis
en colonnes pointées) et un jeu JSON-stat, lu en table longue (`json-stat.ts`). Un GTFS se lit par
`entry` (`stops.txt`, `shapes.txt`), sans lecteur à part : `shapes.txt` devient des lignes par
`track`. Ces lieux sont fixes ; le client ne nomme jamais un chemin dans le document.

**Simplifier sans ouvrir de trou.** `simplify` passe par une topologie (topojson) : une frontière
commune à deux polygones est un seul arc, simplifié une fois, et les voisines restent jointives.
L'algorithme est Visvalingam, au poids sphérique, le seuil étant (tolérance / rayon terrestre)² ;
un anneau devenu plus petit que ce seuil disparaît. Le filtre de topojson **retire** de la
collection une géométrie disparue : une entité retrouve sa ligne par l'identifiant donné à
l'entrée, jamais par son rang (le rang décalait toutes les entités suivantes). `clip` garde entière
une entité qui touche l'emprise : la découper casserait la topologie.

**FlatGeobuf.** Une sortie `.fgb` (`packages/mcp/src/data/write-fgb.ts`) passe par la couche basse
de `flatgeobuf`, épinglée en 4.4.0 : le sérialiseur public type les colonnes sur la première
entité, et une valeur nulle en tête donnait une colonne texte. Les types sont calculés sur toutes
les lignes. `add_layer` embarque un `.fgb` préparé en couche `flatgeobuf` locale et lit ses colonnes
dans l'en-tête. Mesuré le 21/12/2026 sur les communes des Pyrénées-Atlantiques (ADMIN EXPRESS,
tolérance 30 m) : 12,1 Mo bruts, 1,75 Mo en GeoJSON, 1,30 Mo en FlatGeobuf.

**Ce que dit `inspect_source`.** Le fetcher garde chaque saut de redirection (`hops` de
`packages/mcp/src/net/fetch-contract.ts`) : une page suit les redirections sous CORS, donc un saut
sans l'en-tête l'arrête, quoi que dise la dernière réponse. La réponse nomme ce saut (`lostAt`) et
l'adresse à écrire à sa place (`useInstead`) ; sur data.gouv, `/fr/datasets/r/` redirige sans
l'en-tête vers `/api/1/datasets/r/`, qui l'a. La sonde envoie une origine qu'aucune page n'a
(`PROBE_ORIGIN`, `https://probe.geoleaf.invalid`) : un serveur qui la renvoie renvoie n'importe
quelle origine (`reflects`). Avec `null`, un tel serveur se lisait « restricted ». Un 410 se dit
service migré (`gone`), un 403 client refusé (`forbidden`). Un GeoJSON dont le membre `crs` nomme
un autre système, ou dont les coordonnées sortent de ±180 / ±90, est signalé hors WGS 84. L'en-tête
d'un GeoTIFF est lu dans les octets déjà reçus (`packages/mcp/src/net/tiff.ts`) : dimensions,
système EPSG, emprise, tuiles, aperçus, COG ou non. Un document coupé à la lecture est dit trop
gros, plus illisible.

**Encodage des sources.** Le GeoJSON est en UTF-8 par définition, mais des portails servent encore
des fichiers en Windows-1252 sans le déclarer (Lannion-Trégor sur datarmor, mesuré le 21/12/2026).
`readSourceText` (`packages/mcp/src/data/source-text.ts`) lit une source en UTF-8 quand ses octets en
sont, en Windows-1252 sinon, et rend le texte réencodé en UTF-8 : `inspect_source`, `prepare_data`,
l'embarqué de `export_profile` et la couverture d'une jointure passent tous par lui. La réponse le dit
(`encoding`), et la copie embarquée est en UTF-8, donc la carte lit juste les accents. Une couche
restée liée lit les octets de la source : la carte y affiche des caractères de remplacement, d'où la
consigne d'embarquer.

**Sobriété en tours.** Chaque tour renvoie toute la conversation au modèle : mesuré le 20/12/2026 sur
huit sessions de recette, environ 50 000 tokens relus par tour, dont la liste des outils pour près
d'un cinquième, quand les réponses des outils ne pèsent qu'environ 2 000 tokens par session. Le levier
est donc le nombre de tours. Les instructions du serveur (`SERVER_INSTRUCTIONS`, `packages/mcp/src/server.ts`) disent de grouper
dans un même tour les appels indépendants (les écritures d'un profil passent l'une après l'autre par
`serialized`), de ne pas rappeler `validate_profile` après un outil d'écriture, qui valide déjà tout le
profil, et de n'appeler `show_profile` qu'une fois après un groupe de changements. Chaque réponse qui
demande un rechargement de l'aperçu le redit (`ONE_RELOAD`). Le skill `make-a-map` porte les mêmes
consignes.

## Modules

| Famille   | Où                                                              | Ce qui s'y tient                                                                                                                                                      |
| --------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entrée    | `packages/mcp/src/index.ts`, `cli.ts`, `launch-args.ts`         | `startServer`, la commande, les arguments de lancement                                                                                                                |
| Protocole | `packages/mcp/src/server.ts`, `tool.ts`, `local-http.ts`        | le serveur du SDK, la forme commune d'un outil, le transport HTTP local et son jeton                                                                                  |
| Racine    | `packages/mcp/src/profile-root.ts`, `packages/mcp/src/profile/` | lecture et écriture sous la racine, file d'écriture par dossier, constats                                                                                             |
| Données   | `packages/mcp/src/data/`                                        | analyse des tables (CSV, GeoJSON, JSON d'API, JSON-stat) sous plafonds, étapes de préparation (lignes, géométrie), écriture FlatGeobuf, couverture d'une jointure     |
| Réseau    | `packages/mcp/src/net/`                                         | le seul accès au réseau (`guarded-fetch.ts`, son contrat dans `fetch-contract.ts`), les plages d'adresses refusées, le reniflage d'une source, l'en-tête d'un GeoTIFF |
| Export    | `packages/mcp/src/export/`                                      | embarqué, licences, README généré, préparation hors ligne                                                                                                             |
| Aperçu    | `packages/mcp/src/preview/`                                     | serveur `127.0.0.1`, accès, canal, messages, page                                                                                                                     |
| Guide     | `packages/mcp/src/guide/`, `packages/mcp/guide/`                | lecture du guide des sources généré et de son schéma                                                                                                                  |

## Protocole et transports

- **SDK** : `@modelcontextprotocol/server`, ligne 2 (`zod` 4). Le serveur répond à la révision
  courante du protocole **et** aux révisions 2025, celle que demande le client.
- **stdio** par défaut : le client lance `geoleaf-mcp --root <dossier>`.
- **HTTP local** (`--http [port]`) : Streamable HTTP lié à `127.0.0.1` seulement. Une requête qui
  porte un `Origin`, ou un `Host` autre que `127.0.0.1` ou `localhost`, est refusée ; chaque requête
  porte le jeton du serveur en `Authorization: Bearer`. Le jeton est lu dans `GEOLEAF_MCP_TOKEN`,
  sinon tiré au lancement et écrit **une fois** sur la sortie d'erreur, jamais rendu par un outil ni
  journalisé ; les règles qui refusent un jeton faible sont dans `packages/mcp/src/launch-args.ts`.
- Aucun transport hébergé : le serveur est un paquet local.

## Aperçu

- `show_profile` ouvre, au premier appel, un serveur sur `127.0.0.1`, port éphémère. Il sert une
  page, une **liste fermée** de fichiers des `dist/` du core, du moteur et des greffons dont le
  paquet dépend (`SERVED_PLUGINS` de `packages/mcp/src/preview/assets.ts`, un test gardant l'égalité
  avec les dépendances), et les données du profil affiché, sous CSP `sandbox`. **La version de
  l'aperçu est celle des dépendances du paquet** ; un profil qui exige un greffon que la page ne
  détient pas est refusé avant l'envoi, motif nommé.
- **Canal** : flux d'événements du serveur vers la page, lu par `fetch`, et `POST` de la page vers
  le serveur ; même origine, aucune dépendance de plus. Un profil s'applique par rechargement
  (`data.profileBundle` dans la configuration de `GeoLeaf.boot`) ; un style écrit par `set_style`
  repeint la page à chaud.
- **Ouverture** : l'adresse rendue au client porte dans son fragment un code à usage unique et de
  courte durée ; la page l'échange contre un secret de session gardé **en mémoire** et envoyé en
  en-tête. **Aucun cookie** : un navigateur enverrait ceux de `127.0.0.1` à tout autre serveur local.
  La session la plus récente tient la page ; un rechargement à la main délie la page, et
  `show_profile` rend un lien neuf.
- **Messages** : un schéma par type aux deux bouts, plafonds de taille et de profondeur, clés
  `__proto__`, `constructor`, `prototype` refusées (`packages/mcp/src/preview/messages.ts`). Le texte
  de la page rendu au client est **cité** (`pageText`, `pageErrors`), nettoyé et borné, jamais sous
  une clé que le modèle lirait comme la parole du serveur.
- `diagnose_boot` lit la carte en marche : entités par couche, rapport de jointure, erreurs, et une
  capture prise une fois les tuiles arrivées. Les erreurs comprennent celles que le core journalise
  sans lever (`GeoLeaf.Log.getEntries()`, niveau `error`, déjà expurgé par le core, clé de session
  masquée par la page). La page dit aussi si son onglet est masqué et quel fond elle tient :
  constats `tab-hidden` (seul constat rendu, aucune capture demandée — un onglet masqué ne
  dessine aucune image, et la capture attendrait le délai du canal puis délierait la page) et
  `no-basemap` (un fond déclaré dont le style ne dessine rien). Une couche de tuiles image
  (`rasterTiles`) ne porte aucune entité : elle est rendue `image: true`, sans compte, et aucun
  constat n'en est tiré — son 0 se lisait comme un échec (0.3.1).
- Safari n'est pas visé.

## Guide des sources

Le guide est **généré**, jamais écrit à la main, par `npm run gen:sources-guide` (geste de
l'éditeur, jamais au démarrage : aucune requête réseau implicite) ; `gen:sources-guide:check` le
tient égal à ses sources. Il a deux parties : les **points d'accès directs**, utilisables dans un
profil sans autre serveur (fournisseurs publics déclarés en données par le studio, services de
données), avec licence et attribution ; et les **serveurs MCP à brancher** pour chercher, depuis une
liste publique tenue par un tiers, filtrée, à un sha épinglé, et un complément tenu dans
`packages/mcp/guide/sources.json`.

Seuls des champs choisis sont recopiés (nom, adresse, état, accès, licence), jamais une description
libre d'un tiers. Chaque entrée porte des **mots-clés** (minuscules, sans ponctuation) et, pour un
point d'accès français, `overseas` : couvre-t-il les départements d'outre-mer (gaté par le
générateur, mesuré sur les tuiles). `recommend_sources` cherche par thème, emprise et mots
(`query`, 64 caractères et 8 mots au plus) : un mot de la requête rencontre un mot du nom ou des
mots-clés à l'identique, ou par son début dès 4 lettres, accents et casse ignorés ; rien n'est
évalué. **Trois niveaux** : « recommandé » ne se dit que d'une source essayée, et seulement
pendant un nombre de jours après l'essai, décidé au moment de l'appel ; « officiel », de ce que
publie le producteur sans essai de notre part ; le reste est « listé ». Le client cherche dans cet
ordre, puis sur le web s'il en a l'outil ; le serveur ne cherche jamais sur le web, et une source
trouvée ailleurs passe par `inspect_source` et est marquée au README de l'export.

## Modèle de menace

Un serveur MCP exécute du code chez l'utilisateur, lit des textes qu'il ne maîtrise pas et ouvre un
canal vers une page. **Biens protégés** : le poste (ses fichiers, ses autres services locaux), la
page d'aperçu, le profil produit, le secret du canal, la confiance de l'utilisateur dans ce que
l'IA lui montre. Chaque parade a un test **vu rouge** ; les tests ne citent pas de numéro de
menace, ils se nomment par ce qu'ils refusent.

| Menace                                                                               | Parade                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Tests                                                                                         |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Injection de consignes par un texte tiers (source, colonne, nom de fichier, page)    | Un texte tiers n'entre jamais dans une phrase du serveur : il va dans un champ de donnée, nettoyé (contrôles, invisibles, bidi) et borné ; réponse d'outil plafonnée (`MAX_RESULT_BYTES`) ; exception inattendue rendue en refus fixe. Vaut pour les noms de propriétés que rendent `add_layer`, `set_fields` et `set_style`, pour les erreurs que la page relaie du journal du core, pour une valeur que `pivot` ferait nom de colonne, pour les clés d'une API et pour l'adresse d'un saut de redirection | `injection.guard.test.ts`, `preview-attacks.test.ts`                                          |
| Nom de propriété employé comme chemin ou comme clé                                   | Schéma d'entrée : ni point, ni `__proto__`, `constructor`, `prototype`, ni caractère de contrôle ou invisible ; aucun pointeur JSON bâti d'un nom tiers                                                                                                                                                                                                                                                                                                                                                     | `set-fields.test.ts`, `set-style-label.test.ts`                                               |
| Texte du profil exécuté dans la page (libellé, titre, valeur, lien, crédit)          | Rendu en texte par le core ; un lien `javascript:` ne devient pas un lien ; crédit d'un fond en texte seul, balise refusée au schéma ; libellés et titres sans caractère de contrôle                                                                                                                                                                                                                                                                                                                        | `scripts/probe-mcp-preview.mjs` (popup, panneau, feuille d'impression), `set-basemap.test.ts` |
| Fond de carte qui lit le poste du visiteur ou publie une clé                         | Adresse contrôlée à l'écriture, jamais lue : `https:` seul, ni nom local (point final compris) ni nom sans domaine ni IP interne, aucun gabarit dans l'hôte hors `{s}.` en tête (`127.0.0.{z}` vaut 127.0.0.1 une fois rempli), ni identifiant ni clé dans la requête ; refus qui rend l'adresse sans identifiant ni clé (`shownAddress`)                                                                                                                                                                   | `set-basemap.test.ts`                                                                         |
| Écriture ou lecture hors de la racine (traversée, lien symbolique ou physique, FIFO) | Chemins construits depuis l'arbre du profil ; fichier jugé sur ce qui est ouvert ; écriture dans un temporaire renommé ; aucune suppression récursive ; noms de périphériques Windows refusés. Les deux gardes échouent si un outil qui écrit n'est pas dans leur liste                                                                                                                                                                                                                                     | `write-outside.guard.test.ts`, `root-files.guard.test.ts`, `root-integrity.guard.test.ts`     |
| Commande ou code exécuté par le serveur                                              | Aucun outil n'exécute de commande ; ni `eval` ni `new Function` ; validateurs précompilés au build                                                                                                                                                                                                                                                                                                                                                                                                          | `no-command.guard.test.ts`                                                                    |
| Profil invalide qui atteint la carte                                                 | Toute écriture et tout envoi à la page passent par la validation complète                                                                                                                                                                                                                                                                                                                                                                                                                                   | `write-tools.test.ts`, `show-profile.test.ts`                                                 |
| Page étrangère ou autre programme du poste qui pilote le serveur ou l'aperçu         | Liaison à `127.0.0.1`, `Host` vérifié, `Origin` refusé, secret en en-tête, jeton sur HTTP ; refus avant lecture du corps                                                                                                                                                                                                                                                                                                                                                                                    | `preview-attacks.test.ts`, `local-http.test.ts`                                               |
| Fuite du secret du canal ou du jeton                                                 | Jamais dans un cookie, une adresse, un journal, un profil, un export ni une réponse d'outil                                                                                                                                                                                                                                                                                                                                                                                                                 | `token-leak.guard.test.ts`                                                                    |
| Le serveur comme relais vers le réseau de l'utilisateur, ou comme sonde              | `https:` seul, ports 443 et 8443, sans identifiants ; adresse vérifiée après résolution et à chaque redirection (privée, bouclage, lien local, IPv4 portée par IPv6) ; proxy d'environnement ignoré ; budgets par hôte ; erreur réseau uniforme                                                                                                                                                                                                                                                             | `guarded-fetch.test.ts`, `guarded-fetch-proxy.test.ts`                                        |
| Donnée redistribuée hors de sa licence, clé publiée                                  | Licence lue par mots entiers ; embarqué refusé sans licence ouverte ; adresse à clé refusée à l'export et masquée dans toute réponse                                                                                                                                                                                                                                                                                                                                                                        | `write-paths.test.ts`, `write-tools.test.ts`                                                  |
| Déni de service par une donnée tierce (bombe de décompression, JSON géant, ReDoS)    | Décompression et téléchargement plafonnés ; table et JSON mesurés avant analyse (`MAX_ROWS`, `MAX_CELLS`, `MAX_DEPTH` de `packages/mcp/src/data/data-table.ts`) ; cube JSON-stat, colonnes d'un `pivot` et sommets d'une géométrie comptés avant d'être construits ; en-tête TIFF lu dans le tampon seul, chaîne de répertoires bornée et sans retour ; une écriture à la fois par dossier                                                                                                                  | `parsers.fuzz.test.ts`, `prepare-data.test.ts`                                                |
| Chaîne d'approvisionnement                                                           | `npm run audit:ci` ; licences tierces dérivées des source maps (`THIRD_PARTY_LICENSES.txt`) ; liste fermée des fichiers servis                                                                                                                                                                                                                                                                                                                                                                              | `preview-assets.test.ts`                                                                      |

Les tests sont sous `packages/mcp/src/__tests__/`.

**Limites connues.** Une clé portée dans le **chemin** d'une adresse ne se voit pas. L'export juge
les noms de clé par la liste du kit (`hasKeyParam` de `@geoleaf/profile-kit`) ; `set_basemap`
refuse en plus `app_code`, `app_id`, `client_id`, `subscription_key` et `access_key`. Un style
MapLibre nomme ses propres tuiles, que le serveur ne lit pas : la réponse le dit.

**Relecture adverse du 20/12/2026** (mcp 0.3.0) : faite par un agent sans les conclusions de
l'auteur ; les constats confirmés sont corrigés, chacun avec son test vu rouge (`8be4cfc81`).

**Hors du modèle, assumé.** Le serveur ne protège pas l'utilisateur contre son propre client d'IA
ni contre les autres serveurs qu'il branche ; il ne juge pas l'exactitude d'une donnée, seulement sa
provenance déclarée. Node n'ayant pas `openat`, la vérification de la racine réduit une course sans
la fermer : **la racine ne doit être écrite par personne d'autre pendant que le serveur tourne**
(README, §Tools).

## Ce qui ne se devine pas

- **Les validateurs sont compilés au build**, par le plugin de `@geoleaf/profile-kit`
  (`@geoleaf/profile-kit/tools/validators`), jamais à l'exécution.
- **La version de l'aperçu est celle des dépendances du paquet.** Publier une version du core ou
  d'un greffon servi sans republier le serveur ne change pas l'aperçu d'une installation existante ;
  un profil qui exige une version plus récente se voit refusé, motif nommé.
- **Un nom lu dans un fichier est une donnée tierce**, même dans la racine de l'utilisateur : un
  champ `plugin`, un nom de fichier ou un `_comment` d'un profil sur disque n'entre jamais dans une
  phrase du serveur.
- **Toute source qui n'est pas en UTF-8 est lue en Windows-1252**, qui donne un caractère à chaque
  octet : un fichier dans un troisième encodage (cyrillique, japonais) sort faux sans erreur. C'est
  pourquoi la réponse nomme toujours l'encodage lu.
- **macOS n'a pas été éprouvé.** Les trois clients de la v1 (Claude Code, Claude Desktop, un modèle
  local par Goose) l'ont été sous Linux, Desktop sous Windows avec le serveur lancé dans WSL. Sous
  Windows sans WSL, l'installation, l'écriture d'un profil et le serveur d'aperçu ont été éprouvés en
  ligne de commande le 19/12/2026, sans client.
- **Sous Windows, le client lance `cmd /c geoleaf-mcp`**, pas `geoleaf-mcp` : npm installe un fichier
  `.cmd`, que Node refuse de lancer directement (`EINVAL`).

## Tests

`packages/mcp/src/__tests__/` : chaque outil, le protocole sous ses deux régimes par un client du
SDK, le transport HTTP, l'aperçu et son canal attaqués, les gardes de sécurité (`*.guard.test.ts`)
et le fuzzing des analyseurs, à graine fixe et sans dépendance. Seuils de couverture dans
`packages/mcp/vitest.config.ts` ; mesure : `npm run test:coverage` dans le paquet.

## Publication

Publié sur npm en accès public, MIT, depuis le dépôt public, comme les autres paquets. La première
version se publie à la main, faute d'éditeur de confiance déclarable sur un paquet qui n'existe pas
encore ; les suivantes passent par le workflow de publication, avec provenance.

`packages/mcp/server.json` est la fiche du **registre MCP officiel**, publiée par
`.github/workflows/mcp-registry.yml`, lancé à la main sur le dépôt public **après** le paquet npm : le registre lit `mcpName` dans le tarball et refuse un nom ou
une version qui diffère. Elle n'entre pas dans le tarball ; `registry-manifest.test.ts` la tient égale
au manifeste du paquet.

## Plugin pour Claude

`integrations/claude-plugin/` réunit le serveur et un mode d'emploi, la compétence `make-a-map`. Le
registre MCP n'alimente pas Claude : un serveur local n'entre dans l'annuaire d'Anthropic que par un
plugin. `.claude-plugin/marketplace.json`, à la racine, permet de l'installer depuis le dépôt public
sans attendre cet annuaire.

- **Le plugin lance `server.mjs`, pas `npx`.** Claude installe les paquets du plugin depuis son
  `package-lock.json`, mais `npx` les ignore et les réinstalle au premier lancement. Mesuré sous
  Windows le 19/12/2026 : 17 s par `npx`, 0,4 s par le fichier ; et une session fermée pendant cette
  réinstallation a laissé un cache qui ne démarrait plus.
- **Les cartes vont dans `GeoLeaf`, dans le dossier personnel**, créé au premier lancement par
  `server.mjs`. L'annuaire refuse toute variable autre que la racine du plugin dans une commande, donc
  la configuration ne peut pas nommer ce dossier. Le serveur, lui, garde `--root` obligatoire.
- **Portée** : Claude Code et Cowork sur l'ordinateur. Le chat web et mobile ignore un serveur local.
- **Un connecteur de données n'est jamais branché par le plugin** : la compétence utilise ceux que
  l'utilisateur a déjà, et peut lui en proposer un.

La compétence `make-a-map` nomme `set_fields`, `set_map` et `set_basemap`, et porte les consignes de
sobriété en tours, depuis le plugin 0.1.3 ; le plugin 0.1.5 installe le serveur 0.4.0.

**À chaque version du serveur**, après npm : monter la dépendance et la version du plugin (Claude
garde l'ancienne copie si elle ne bouge pas), réécrire le verrou par
`npm install --package-lock-only --workspaces=false`, accorder son README. `claude-plugin.test.ts`
tient ces fichiers accordés ; `PUB-06` rougit tant que le plugin installe une version dépassée.
