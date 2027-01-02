---
type: spec-server
title: mcp — le serveur MCP de GeoLeaf, qui écrit, valide et montre un profil
server_id: mcp
package: "@geoleaf/mcp"
statut: stable — se met à jour en même temps que le code qu'il décrit
verifie_contre: 386dcc701
date: 2 janvier 2027
---

# mcp — le serveur MCP de GeoLeaf, qui écrit, valide et montre un profil

**Type :** serveur Node **publié** · **Paquet :** `@geoleaf/mcp` · **Commande :** `geoleaf-mcp` ·
**Code :** `packages/mcp/` · **Vérifié contre :** voir `verifie_contre` en tête.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (8ac30354f).** Libellé par défaut du bouton qui suit un sentier. Relu : `set_circuits`.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (0cfee5603).** L'aperçu sert `guided-tour` et répond d'avance à sa question de première visite, qui couvrirait les captures ; un site exporté la pose normalement.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (08dfcbb0b).** Version 0.8.0 : action `export` de `set_circuits`. Relu : le paragraphe de cet outil. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Mcp 0.7.1 : schémas et descripteur embarqués régénérés. Le code du serveur ne change pas.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (36c8cb786, 8cca9e00a et c2315e569).** Mcp 0.7.0 : `set_itinerary` retiré, `set_circuits` sans « Y aller » et autonome pour le guidage, `opens` de `set_fields`. Relu : §Outils et ressources, sur ces trois points. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (b46fd97fa, mcp 0.7.0).** `validate_profile` décrit les couches, refus `no-layer` de `find_photos`. Relu : §Outils et ressources, sur les photos, et §Modèle de menace, étendu aux photos et aux étapes d'un voyage. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (5b99c68cb, 98bceb064).** mcp 0.7.0 : liste de photos dans `rows`, `gallery` dans `set_fields`. Relu : §Outils et ressources, sur les photos. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (347e7ce0c et 570b62925, mcp 0.7.0).** `find_photos`, plusieurs images par réponse, hôtes de photos dans la politique de l'aperçu et du site, section « Photos » du README d'un export. Relu : §Outils et ressources, sur ces points. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (24a409dbf, mcp 0.7.0).** `rows` de `prepare_data` et de l'étape `join`, champ `usage` du guide, parcours « voyage en étapes », lecture d'un trajet Valhalla. Relu : §Outils et ressources, sur `prepare_data`, et §Plugin pour Claude. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (e2983f2a6).** mcp 0.6.2 : les textes d'aide des réglages suivent l'inventaire corrigé, sans autre changement. Le reste de la fiche a été relu le même jour.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (7a673be9f).** mcp 0.6.1 : le contrôle embarqué trouve une donnée partagée entre couches (`data.directory` en `../`). Aucun outil ne change.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (44440c43d).** `set_menu` accepte les fonctions à côté des onglets et des onglets sans nom. Relu : le menu.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : `set_menu` compose le menu d'un profil, et `describe_params` rend les fonctions qu'il peut placer (§Outils et ressources). Le reste de la fiche n’a pas été relu à cette occasion : le code du serveur, hors ces deux outils, n’a pas changé.

> ⚠️ **Ce que l'estampille du 27/12/2026 couvre (mcp 0.6.0, ce304a78e).** `set_timeline`, étape `dates`, série de jeux (`more`), dates d'une source, source `wms` d'`add_layer`, recherche par période, un seul avertissement par greffon requis. `cbc81cc4f` : `set_timeline` règle aussi `start`, `end` et `showSettings`, et dit qu'une date montre tout ce que sa période contient ; USGS, NOAA et NASA portent la licence « Domaine public », que l'export reconnaît. Dates à partir de maintenant (`now-P7D`), `showNow`, sources WMS au guide avec leur couche (`layers`) et leurs dates (`dates`). Relu : §Outils, §Préparer une donnée et §Guide des sources, sur ces points. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (cff12675d).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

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

| Exigence                                                                                                                                                                | Où elle se tient                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Tout client MCP (stdio, HTTP local) décrit, écrit, valide et exporte un profil                                                                                          | `packages/mcp/src/tools/registry.ts`, `packages/mcp/src/server.ts` |
| Aucun profil invalide n'atteint le disque ni la carte : chaque écriture compile le profil entier d'abord, un refus nomme sa cause                                       | `packages/mcp/src/profile/save-profile.ts`                         |
| Une seule logique de profil, partagée avec le studio                                                                                                                    | `@geoleaf/profile-kit`                                             |
| Une couche qui ne s'affiche pas a une cause nommée (schéma, greffon absent, CORS, CSP, type MIME, table de jointure, couche vide)                                       | `packages/mcp/src/tools/diagnose-boot.ts`, `boot-checks.ts`        |
| Un guide des sources généré, daté, à trois niveaux, gardé contre la péremption                                                                                          | `packages/mcp/guide/`, `scripts/gen-sources-guide.cjs`             |
| Licence et crédit portés par chaque couche (`data.licence`, `data.attribution`), exigés à l'export, récapitulés au README généré                                        | `packages/mcp/src/export/`                                         |
| Lier ou embarquer, couche par couche ; l'embarqué borné en taille, réservé aux licences ouvertes de la liste ou à la confirmation de l'utilisateur (`licenceConfirmed`) | `packages/mcp/src/export/embed.ts`, `licences.ts`                  |
| Un aperçu local en même origine ; profil appliqué par rechargement, style retouché à chaud                                                                              | `packages/mcp/src/preview/`                                        |
| Écritures sous la racine désignée seulement ; aucune commande, aucune écriture vers un serveur distant                                                                  | `packages/mcp/src/profile-root.ts`                                 |
| Utilisable par un modèle local : surface d'outils filtrable (`--tools`), schémas typés jusqu'aux éléments, réponses courtes plafonnées                                  | `packages/mcp/src/launch-args.ts`, `server.ts`                     |

## Outils et ressources

La liste des outils, leur rôle et leurs refus sont au [README du paquet](../../../packages/mcp/README.md)
(§Tools), qui fait foi pour l'intégrateur ; la liste exécutable est `ALL_TOOLS` de
`packages/mcp/src/tools/registry.ts`. Un outil vit dans `packages/mcp/src/tools/`, un fichier par
outil. Les ressources (`geoleaf://rules`, `guide`, `schema`, `sources`) sont déclarées dans
`packages/mcp/src/resources.ts` ; elles sont copiées dans le paquet au build depuis la version de
GeoLeaf qui le construit, jamais lues sur le réseau, et un document trop long est servi en index de
sections.

**Aucun outil n'écrit de calculateur d'itinéraire.** Le trajet d'un voyage est calculé une fois, à la fabrication, et la carte en
garde le tracé : elle n'appelle aucun moteur. Un profil écrit à la main peut en porter un ; la couche où le greffon
`routing` dessine son calcul y est déclarée **vide** et remplie par la carte : elle ne doit pas de crédit, et
`packages/mcp/src/profile/run-time-layer.ts` le dit à la validation, à l'export et au diagnostic. Une
couche qui porte ce nom et contient une entité redoit un crédit.

`set_circuits` (`packages/mcp/src/tools/set-circuits.ts`) écrit la fiche d'une ligne à parcourir : le profil altimétrique par
défaut, et le guidage le long du tracé sur demande (`follow`), qui allume `routing` et `navigation` sans moteur ni
bouton d'itinéraire, et l'export GPX (`export`, 0.8.0), qui n'allume que `routing`. Les boutons d'un circuit viennent
d'une **liste fermée** (`packages/mcp/src/profile/circuit-fields.ts`) : un identifiant d'action mal
écrit dessine un bouton qui ne fait rien. Chacun envoie le nom du circuit (`payloadFields`) : sans identifiant,
c'est ce qui départage deux circuits superposés. Chaque fait porte son nom (« 450 m » seul ne dit pas de quoi), et la
popup n'en montre que quatre : au-delà, les boutons passaient sous le pli, sans rien pour le signaler.

`set_timeline` (`packages/mcp/src/tools/set-timeline.ts`) met la carte sur une frise : il écrit le
bloc `time` des couches et des fonds, plusieurs en un appel, et les réglages de `modules.timeline`.
Sa forme (`by`) suit les quatre façons de dater de la [fiche du greffon](../plugins/CDC_timeline.md).
Il refuse à l'écriture ce que la carte tairait ensuite : une colonne dont aucune valeur ne se lit, des
tuiles sans liste de dates, une adresse sans place pour la date, plus de 5 000 dates, un fond de style
vectoriel. Trois outils l'aident : `inspect_source` rend `timeline` (colonnes de dates, colonnes
nommées d'après une date) et les couches datées d'un GetCapabilities WMS ou WMTS
(`packages/mcp/src/net/capabilities.ts`, lu balise par balise, sans analyseur XML ni entité résolue) ;
`prepare_data` réécrit les dates (étape `dates`, `packages/mcp/src/data/steps-dates.ts`) ;
`recommend_sources` cherche par période (`years`). L'ordre du jour et du mois ne se devine jamais : la
colonne le dit dès qu'un jour dépasse douze, sinon l'étape refuse et demande `order`. Le nom donné par
`as` compte parmi les propriétés connues de la couche : `set_style` et `set_fields` l'acceptent.
Dater une couche la rend visible dans tous les thèmes : la frise ne suit que les couches allumées, et
un modèle ajoute volontiers éteintes celles qu'elle doit montrer tour à tour.

Quatre outils écrivent ce qu'un lecteur de la carte voit d'elle sans rien cliquer de plus :
`set_fields` (la fiche d'une entité, et avec `columns` les colonnes de la couche dans le tableau), l'option `label` de `set_style` (les étiquettes), `set_map` (le
titre et le bouton d'export), `set_basemap` (le fond). La fiche de `set_fields` et celle de
`set_circuits` s'écrivent par un socle commun (`packages/mcp/src/profile/attribute-fields.ts`) :
chacun garde ce que l'autre a posé, et un champ éditable n'est jamais retiré en silence. Un nom de
propriété y est **nu** pour une étiquette (le moteur lit `["get", nom]`) et préfixé de `properties.`
pour un champ de fiche ; les deux sont contrôlés contre la donnée embarquée par la même fonction, et
la donnée liée est écrite sans contrôle, avec une note. `opens` choisit ce que le clic ouvre : la bulle, ou le panneau latéral aussitôt. Le core ouvre le panneau quand aucun
champ, titre compris, n'est déclaré pour la bulle : le choix se relit donc dans les champs, sans clé de plus, et `set_circuits` le suit. Une couche dont un clic n'affiche rien, ou
dont les entités n'ont pas de nom, est rappelée par `add_layer`, `validate_profile` et
`diagnose_boot` (`no-fields`, `no-title`) : c'est un rappel, jamais des champs par défaut.

Un profil **neuf** reçoit le module `print` (`EXPORT_MODULE` de
`packages/mcp/src/profile/open-profile.ts`) : le bouton qui télécharge la carte en PDF ou en JPG.
Un profil existant n'est pas touché ; `set_map` l'ôte ou l'ajoute. Le PDF est une image : la fiche
d'accessibilité du core le déclare (RGAA 13.3), et le README d'un export le répète.

`set_menu` (`packages/mcp/src/tools/set-menu.ts`) compose le menu : les onglets et leurs fonctions, celles
qui se tiennent à côté des onglets (`main`), le volet du bas, les réglages. Le core écarte sans un mot une fonction inconnue ou placée deux fois : l'outil
la refuse avant d'écrire. Le menu place des fonctions, il n'en active aucune : celles dont le greffon
manque au profil, ou dont l'option est éteinte (langue, thème sombre…), sont nommées dans la réponse, et
`addPlugins` ajoute ces greffons et allume ces options. Sans onglets, la
carte reprend son menu par défaut et le fichier part. La liste des fonctions vient du même catalogue
généré que le studio (`packages/libs/profile-kit/src/menu.ts`), rendue par `describe_params`.

Le core n'affiche ses fonds intégrés que **tant qu'un profil n'en déclare aucun** : le premier fond
que `set_basemap` déclare les remplace, et la réponse le dit.

L'aperçu charge les greffons **un par un**, dans l'ordre de `requiredPlugins`
(`packages/mcp/src/tools/boot-checks.ts`) : `navigation` refuse de se charger avant `routing`, et la
carte entière ne démarrait pas. Le README d'un export donne le même ordre.

`prepare_data` ne transforme une donnée que par des **étapes typées d'une liste fermée**
(`packages/mcp/src/data/steps.ts`) : jamais de code fourni par le client. Les étapes sur les lignes
(`filter`, `extract`, `recode`, `pivot`) sont dans `steps-rows.ts`, le regroupement (`aggregate` :
somme, maximum, minimum, moyenne, première, dernière, compte) dans `steps-groups.ts`, celles sur la
géométrie (`simplify`, `clip`, `track`, `centroid`) dans `steps-geometry.ts`. Pour un CSV, les
filtres qui ouvrent la liste s'appliquent à la lecture : le plafond de lignes compte ce qu'ils
gardent. Une série de jeux de même forme, un par année, se lit en une seule table (`more`) : les
filtres d'ouverture s'appliquent à chacun, et `rowsByDataset` dit ce que chacun apporte. Un seul jeu
refusé arrête l'appel : rien n'est écrit.

**Des lignes écrites dans l'appel** (`rows`, `packages/mcp/src/data/given-rows.ts`) remplacent l'adresse, pour
ce qu'aucune source ne porte : les étapes d'un voyage, une liste dictée. `rows` et `url` s'excluent. Les bornes
(`MAX_GIVEN_ROWS`, `MAX_GIVEN_COLUMNS`, `MAX_GIVEN_TEXT`, `MAX_GIVEN_CHARS`) sont très en dessous de celles
d'un téléchargement : un jeu de données ne se recopie pas par le modèle. Un nom de colonne et un texte suivent
les règles des outils qui les affichent (`fieldNameSchema`, `shownTextSchema`). L'étape `join` les accepte aussi :
les tracés d'un voyage, un par jour (`url` et `more`), reçoivent leur texte par le nom de la journée, sans
jointure à l'ouverture de la carte. Le rapport compte alors `unused`, les lignes écrites qui n'ont trouvé aucune
entité : une clé mal écrite se voit. Pour une table téléchargée, ce compte n'aurait pas de sens et n'est pas rendu.

**La réponse d'un moteur Valhalla** (`packages/mcp/src/data/route-json.ts`) devient une ligne par tronçon : `name`
(le nom donné à l'étape atteinte, sinon son rang), `from`, `leg`, `km`, `minutes`. Rien dans la réponse ne dit
combien de décimales portent ses tracés, et cinq lues comme six placent la ligne ailleurs sans erreur : chaque
tracé est donc tenu dans l'emprise que son propre résumé annonce, sinon `bad-route`. Le serveur public de
FOSSGIS demande aux logiciels publiés de se nommer : `prepare_data` lui envoie `X-Client-Id: geoleaf.dev`, à lui
seul (`CLIENT_IDS`), et jamais rien sur l'utilisateur.

Dans une série, un refus dit **quel** jeu a échoué (`dataset`) et ce que le service a répondu (`answer`, nettoyé et
borné) : « Exceeded max locations: 10 » se corrige, un `400` nu ne se corrige pas.

**Une photo par lieu** (`packages/mcp/src/tools/find-photos.ts`). `find_photos` interroge Wikimedia Commons
(`photos-commons.ts`), puis Panoramax (`photos-panoramax.ts`) là où Commons ne suffit pas, et rend les vignettes en
images : le modèle regarde et choisit, le serveur ne choisit jamais. Commons d'abord, parce que ses photos sont
celles des lieux ; celles de Panoramax sont surtout prises d'un véhicule. L'ordre : les titres qui nomment le lieu,
puis la distance, une photo par auteur ou par trajet d'abord (`spread`, `packages/mcp/src/data/photo.ts`), les vues à
360° en dernier. Sans auteur ni licence, une photo n'est pas proposée ; une date impossible est rendue inconnue ; ni
EXIF ni numéro d'appareil ne sort. « Aucune photo » et « service en panne » sont deux réponses.

Rien n'est écrit : la photo gardée devient trois colonnes, son adresse, son crédit et sa page (`photo`,
`photo_credit`, `photo_page`, celle-ci montrée en lien), d'une couche ou d'une table
jointe. L'aperçu et le site exporté n'autorisent que les hôtes des champs montrés en image
(`packages/mcp/src/profile/photo-fields.ts`), dans `img-src` seulement. Une photo que son instance sert par une
redirection est inscrite à son adresse finale, sinon la page la refuserait. Une couche liée ou en FlatGeobuf n'est pas
lue : ses photos ne s'affichent pas dans l'aperçu. À l'export, le README crédite chaque photo et donne sa page, et
`photo.no-credit` signale celles qui n'ont pas de crédit.

**Une carte que la conversation n'a pas écrite.** `set_fields` remplace toute une fiche, et chaque outil demande
l'identifiant d'une couche : sans les connaître, le modèle devinait un nom, puis renonçait. `validate_profile` décrit
donc chaque couche (`packages/mcp/src/profile/layer-inventory.ts`) : identifiant, libellé, propriétés (`dataFields`,
absentes quand elles ne sont pas toutes connues), titre et champs de sa fiche, sous les clés que `set_fields` prend.
Rendre ces champs tels quels réécrit la même fiche. `find_photos` refuse une couche absente par `no-layer`, avec la
liste de celles du profil.

**Plusieurs photos par lieu.** Une seule colonne porte alors une liste d'objets `{ src, credit, page }`, écrite dans
les `rows` de `prepare_data` (une à dix photos par ligne, adresses https, crédit en texte simple) et montrée par
`set_fields` en `gallery`, dans le panneau de détail seulement par défaut. La liste ne tient que dans un GeoJSON : une
sortie `.csv` ou `.fgb` est refusée (`photos-need-geojson`). Les hôtes autorisés et les crédits du README se lisent
dans la galerie comme dans une image seule.

Les images d'une réponse sont plafonnées en nombre et en poids (`MAX_IMAGES`, `MAX_IMAGES_CHARS` de
`packages/mcp/src/server.ts`), et la coupe est dite. Les requêtes suivent le budget par hôte du fetcher gardé.

Un fichier d'entités a ses colonnes de nombres typées à l'écriture
(`packages/mcp/src/data/typed-columns.ts`), un CSV écrit n'a aucune cellule qu'un tableur
exécuterait. Elle lit un CSV, un GeoJSON, le JSON d'une API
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
dans l'en-tête. Le sérialiseur n'écrit pas l'emprise du fichier dans cet en-tête : une projection
oubliée se refuse à la préparation, pas à la relecture du `.fgb`. Mesuré le 21/12/2026 sur les communes des Pyrénées-Atlantiques (ADMIN EXPRESS,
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

**Coordonnées projetées.** `prepare_data`, `add_layer` et `set_view` refusent une donnée hors des
degrés avec `projected`, et disent quoi faire (demander `EPSG:4326` au service, ou convertir le
fichier) ; `validate_profile` rend le même constat sur un profil écrit ailleurs. Rien n'est reprojeté.
Une étape `points` écarte la ligne fautive et la compte.

**Ordre de dessin.** `add_layer` range une couche selon ce qu'elle dessine : images, surfaces, lignes,
points, quel que soit l'ordre des appels. Pour une source liée, il lit les 64 premiers Ko du fichier.
L'argument `zIndex` prime, et la réponse rend le rang écrit. Une couche écrite avant cette règle, sans
`zIndex`, reste au rang 0.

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

| Famille   | Où                                                                | Ce qui s'y tient                                                                                                                                                      |
| --------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entrée    | `packages/mcp/src/index.ts`, `cli.ts`, `launch-args.ts`           | `startServer`, la commande, les arguments de lancement                                                                                                                |
| Protocole | `packages/mcp/src/server.ts`, `tool.ts`, `local-http.ts`          | le serveur du SDK, la forme commune d'un outil, le transport HTTP local et son jeton                                                                                  |
| Racine    | `packages/mcp/src/profile-root.ts`, `packages/mcp/src/profile/`   | lecture et écriture sous la racine, file d'écriture par dossier et verrou entre serveurs, constats                                                                    |
| Données   | `packages/mcp/src/data/`                                          | analyse des tables (CSV, GeoJSON, JSON d'API, JSON-stat) sous plafonds, étapes de préparation (lignes, géométrie), écriture FlatGeobuf, couverture d'une jointure     |
| Réseau    | `packages/mcp/src/net/`                                           | le seul accès au réseau (`guarded-fetch.ts`, son contrat dans `fetch-contract.ts`), les plages d'adresses refusées, le reniflage d'une source, l'en-tête d'un GeoTIFF |
| Export    | `packages/mcp/src/export/`                                        | embarqué, licences, README généré, préparation hors ligne                                                                                                             |
| Aperçu    | `packages/mcp/src/preview/`                                       | serveur `127.0.0.1`, accès, canal, messages, page                                                                                                                     |
| Site      | `packages/mcp/src/site/`, `packages/mcp/src/preview/page/site.ts` | assemblage du dossier d'un site exporté, clôture de ses modules, page d'entrée et son script, adresses lues par la page                                               |
| Guide     | `packages/mcp/src/guide/`, `packages/mcp/guide/`                  | lecture du guide des sources généré et de son schéma                                                                                                                  |

## Protocole et transports

- **SDK** : `@modelcontextprotocol/server`, ligne 2 (`zod` 4). Le manifeste nomme **une version
  exacte** du SDK, de `zod`, de `papaparse` et de `fflate`, celle du verrou du dépôt : une
  installation par `npx` résout ce que le paquet a éprouvé (`runtime-dependencies.guard.test.ts`).
  Le serveur répond à la révision
  courante du protocole **et** aux révisions 2025, celle que demande le client.
- **stdio** par défaut : le client lance `geoleaf-mcp --root <dossier>`.
- **HTTP local** (`--http [port]`) : Streamable HTTP lié à `127.0.0.1` seulement. Une requête qui
  porte un `Origin`, ou un `Host` autre que `127.0.0.1`, est refusée (`localhost` peut résoudre
  vers `::1`, qu'un autre programme du poste peut tenir) ; une connexion qui n'envoie rien est
  coupée (`SILENT_TIMEOUT_MS` de `packages/mcp/src/net/loopback.ts`) ; chaque requête
  porte le jeton du serveur en `Authorization: Bearer`. Le jeton est lu dans `GEOLEAF_MCP_TOKEN`,
  sinon tiré au lancement et écrit **une fois** sur la sortie d'erreur, jamais rendu par un outil ni
  journalisé ; les règles qui refusent un jeton faible, motif court répété compris, sont dans
  `packages/mcp/src/launch-args.ts`.
- **Annotations** : `readOnly`, `destructive` et `openWorld` de chaque outil disent ce qu'il fait
  vraiment (`packages/mcp/src/tool.ts`). `show_profile` n'est pas en lecture seule : il ouvre un
  serveur et change ce que la page montre ; `remove_layer` et `export_profile` suppriment. Ce sont
  des indications pour le client, jamais une parade.
- Aucun transport hébergé : le serveur est un paquet local.

## Aperçu

- `show_profile` ouvre, au premier appel, un serveur sur `127.0.0.1`, port éphémère. Il sert une
  page, une **liste fermée** de fichiers des `dist/` du core, du moteur et des greffons dont le
  paquet dépend (`SERVED_PLUGINS` de `packages/mcp/src/preview/assets.ts`, un test gardant l'égalité
  avec les dépendances), et les fichiers du profil affiché — eux seuls sous CSP `sandbox` ; la page porte
  la politique du point suivant. **La version de
  l'aperçu est celle des dépendances du paquet** ; un profil qui exige un greffon que la page ne
  détient pas est refusé avant l'envoi, motif nommé. C'est le cas de `cog` (`plugin-missing`) : une
  couche GeoTIFF écrite hors du serveur se valide et s'exporte, mais ne se montre pas ici. Le README
  le dit.
- **Adresses lues par la page** : elle vit sous `/s/<clé>/`, au-dessus de `profiles/`, et reçoit le
  sprite et les légendes à image du profil nommés `profiles/<id>/…` (`withPreviewAddresses`, la
  règle d'un site exporté) ; les fichiers du profil sur le disque ne changent pas.
- **Politique de contenu** : toute réponse du serveur d'aperçu la porte, scripts compris — un
  worker chargé par adresse prend la politique de **sa propre** réponse, pas celle de la page qui
  le lance. `connect-src` et `img-src` nomment les hôtes que le profil déclare, ceux des styles
  MapLibre qu'il cite (lus par le fetcher gardé, `packages/mcp/src/preview/style-hosts.ts`) et les
  fonds intégrés du core ; jamais un schéma seul (`packages/mcp/src/preview/page-policy.ts`). Un
  hôte refusé à la page est rendu par `diagnose_boot` : constat `host-not-declared`, l'hôte cité.
  Une réponse qui n'est pas un fichier de la page porte `default-src 'none'`.
- **Canal** : flux d'événements du serveur vers la page, lu par `fetch`, et `POST` de la page vers
  le serveur ; même origine, aucune dépendance de plus. Un profil s'applique par rechargement
  (`data.profileBundle` dans la configuration de `GeoLeaf.boot`) ; un style écrit par `set_style`
  repeint la page à chaud.
- **Ouverture** : l'adresse rendue au client porte dans son fragment un code à usage unique et de
  courte durée ; la page l'échange contre un secret de session gardé **en mémoire** et envoyé en
  en-tête. **Aucun cookie** : un navigateur enverrait ceux de `127.0.0.1` à tout autre serveur local.
  La session la plus récente tient la page ; un rechargement à la main délie la page, et
  `show_profile` rend un lien neuf. Une réponse de la page n'est acceptée que du rang attaché au
  flux : une session plus ancienne encore ouverte ne répond pas à sa place.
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

## Site exporté

`export_profile` avec `site: true` écrit sous `_export/<id>/` un dossier qui ouvre la carte une fois
déposé chez n'importe quel hébergeur statique, sans application GeoLeaf déjà en place :

```
index.html  site.js  site.css     la page d'entrée
engine/  core/  plugins/<id>/     le code de la carte, tel qu'installé à côté du serveur
profiles/<id>/                    le profil, comme l'export sans site l'écrit
SERVER.md  nginx.conf.example  .htaccess    ce que le dossier demande à son serveur
THIRD_PARTY_LICENSES.txt          les licences du code copié
README.md  .geoleaf-export.json
```

Les deux recettes répondent 404 aux chemins qui passent par un nom en point (sauf `.well-known`), à
la notice du serveur et à `nginx.conf.example`, et annoncent UTF-8 sur chaque texte.

- **Liste fermée, partagée avec l'aperçu.** `servedListing` (`packages/mcp/src/preview/assets.ts`)
  énumère les fichiers du moteur, du core et des greffons par les motifs mêmes que `servedFile`
  applique à une requête de l'aperçu : un site tient ce que l'aperçu a montré, et rien qu'il ne
  servirait pas — ni carte de source, ni type, ni build de développement. Les greffons copiés sont
  ceux que le profil demande (`requiredPlugins`), aucun autre ; aucun chemin n'est construit depuis
  un nom venu du profil.
- **Clôture vérifiée avant d'écrire.** `missingImports` (`packages/mcp/src/site/closure.ts`) lit
  chaque script et chaque feuille du dossier à écrire : un import relatif (statique, dynamique,
  ré-export) dont la cible manque, un import nu, le worker que le moteur nomme par une chaîne, un
  `url()` de feuille absent — l'export est refusé (`site-incomplete`) et rien n'est écrit. Un
  greffon demandé et non installé est refusé de même (`plugin-missing`). ⚠️ Un spécificateur bâti
  à l'exécution n'est pas vu : c'est la sonde au navigateur qui dit que la carte démarre.
- **Versions.** Celles des paquets **installés**, lues dans le manifeste à côté de chaque `dist/`
  copié ; la réponse (`site.packages`) et le README les nomment.
- **Page d'entrée.** `sitePage` (`packages/mcp/src/site/site-page.ts`) l'écrit à chaque export :
  squelette de la page de l'aperçu, adresses toutes relatives, politique de contenu en `<meta>`
  (`metaPolicy` : celle de l'aperçu, bornée aux hôtes que le profil et ses styles déclarent, moins
  `frame-ancestors` qu'un navigateur ignore dans une page), langue du profil (`ui.language`,
  sinon `en`), titre du profil nettoyé, borné et échappé — seul texte du profil que la page porte.
- **Script sans canal.** `packages/mcp/src/preview/page/site.ts` est bâti à part de la page de
  l'aperçu et n'en importe rien : ni session, ni flux, ni réponse. Il lit sur l'élément de la carte
  le profil et les greffons (identifiants vérifiés), résout toute adresse contre la sienne, et
  nomme lui-même le dossier des profils : laissé au core, celui-ci le devinerait au chemin de la
  page (`../profiles/` dès que le chemin contient `/demo/`).
- **Contrat serveur, une source pour deux recettes.** `siteContract`
  (`packages/mcp/src/site/server-contract.ts`) écrit le fichier d'exigences du dossier (SERVER, en Markdown) et deux recettes, nginx et
  Apache. Les faits — type de `.mjs` et de `.geojson`, en-têtes que seul un serveur pose
  (`X-Content-Type-Options`, `X-Frame-Options` et `frame-ancestors` qui disent la même règle — le
  même site seulement —, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`,
  `Cross-Origin-Resource-Policy`) — sont dans `packages/mcp/src/site/server-contract.json`, que
  `scripts/lib/server-contract.cjs` lit aussi pour les livrables de l'atelier : un fichier de
  données est la seule forme qu'un serveur bâti et un script CommonJS lisent sans rien construire.
  Les recettes du site sont jugées par les contrôleurs de l'atelier (`declaresMjsType`,
  `missingSecurityHeaders`). Le fichier d'exigences dit aussi qu'une page ouverte en `file://` reste vide, et
  comment la regarder sur son poste.
- **La politique de la page part aussi en en-tête.** Un worker prend la politique de la réponse de
  son propre fichier, jamais celle de sa page : écrite dans la page seule, elle laisserait libres
  le worker du moteur et celui du core. Les deux recettes envoient donc, sur tous les fichiers, la
  politique de la page suivie de `frame-ancestors`. Elles typent aussi les fichiers du profil
  qu'aucun serveur ne connaît (`.qml`, `.md` en texte, `.fgb` en octets ; `.txt` est connu de tout serveur) : un navigateur
  laissé à deviner y lirait du balisage.
- **Ce qui ne part pas avec un site**, gardé sur les fichiers écrits
  (`packages/mcp/src/__tests__/export-site.guard.test.ts`) : rien du canal de l'aperçu (secret,
  code d'ouverture, adresse du serveur local, chemin du poste), pas la page de l'aperçu, aucun mot
  du canal dans le script du site ; un titre hostile reste du texte ; aucune source `'unsafe-*'`.
  Le greffon d'édition (`studio`) n'entre pas dans un site, même configuré par le profil : la
  réponse le nomme dans `site.leftOut`.
- **Un fichier de l'utilisateur n'est jamais remplacé.** Un fichier que le serveur n'a pas écrit, à
  un chemin où l'export écrit le sien, arrête l'export (`unknown-files`) ; le manifeste ne fait
  retirer aucun fichier caché ; un lien parmi les fichiers exportés est refusé avant tout
  déplacement.
- **Le sprite et les légendes à image se nomment depuis la page.** Le module `taxonomy` d'un profil
  (`icons.spriteUrl`) et une couche raster (`data.raster.legendUrl`) portent une adresse que la page
  lit telle quelle, écrite pour une page voisine de `profiles/` ; celle d'un site est au-dessus : à la
  racine d'un hôte les deux adresses se valent, dans un sous-dossier l'image était cherchée un étage
  trop haut. `withSiteAddresses` (`packages/mcp/src/site/page-address.ts`) écrit `profiles/<id>/…`
  dans un site ; un profil exporté seul garde ses adresses, une image d'un autre hôte aussi.
- **Pas de service worker, donc pas de réouverture hors ligne.** Un site ne contient que le code de
  la carte. Avec l'option `offline`, ses couches se téléchargent, mais la page ne se rouvre pas sans
  réseau : le README et les avertissements de la réponse le disent, et renvoient à l'application
  GeoLeaf, qui porte un service worker.
- **Éprouvé sous de vrais serveurs, avec les recettes du dossier.**
  `scripts/probe-server-recipes-browser.mjs` dépose un site exporté dans un nginx et dans un Apache
  jetables, en HTTPS, à la racine et sous un chemin, puis l'ouvre dans Chromium : carte dessinée,
  aucun refus de politique, en-têtes et types relevés sur les réponses, cadre refusé à un autre site
  et accepté au même. Elle joue aussi la variante `deploy-full`.
- **Éprouvé au navigateur et sous nginx.** `scripts/probe-mcp-site.mjs` exporte une carte par les
  outils, ferme le serveur, puis ouvre le dossier à la racine d'un hôte et sous un sous-chemin :
  démarrage, clic sur une entité, export PDF, téléphone émulé, avec les en-têtes de la recette du
  dossier. Avec `--folder` et `--host`, elle vise un dossier déposé sur un hôte réel : joué le
  23/12 sous nginx, configuré par la recette du dossier. Première visite sur téléphone : 17
  fichiers, 2,6 Mo stockés, 0,7 Mo une fois compressés.
- **Licences du code copié.** `THIRD_PARTY_LICENSES.txt` joint, paquet par paquet, les fichiers de
  licence que chaque paquet installé porte à côté de son `dist/` (la sienne, puis celles de ce
  qu'il embarque). Un paquet sans fichier de licence fait refuser l'export (`site-incomplete`) :
  son code ne pourrait pas être redistribué. Les crédits des **données** restent au README.
- **Poids.** `site.bytes` et `site.files` dans la réponse, et au README : le dossier sans son
  README ni son manifeste. Mesuré le 23/12 : 3,8 Mo pour une couche et le greffon `print`.
- **Mêmes refus, par construction.** Le site s'assemble à partir des fichiers que l'export allait
  écrire, après le dernier de ses refus : crédit manquant, licence, clé, identifiants, adresse
  qu'aucun visiteur ne joint, profil invalide rendent la même réponse avec et sans `site`, et les
  paquets installés ne sont alors pas même résolus.
- **Passer d'un export à l'autre.** Le manifeste `.geoleaf-export.json` liste les fichiers écrits :
  un export en site sur un export du profil seul, ou l'inverse, retire ce que l'autre avait posé.
- **Sonde.** `node scripts/probe-mcp-site.mjs` : le dossier écrit par l'outil, serveur arrêté,
  servi depuis le disque par une route de Chromium, sous la racine d'un hôte et sous un sous-chemin.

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

Une source d'intérêt historique porte `years` (première et dernière année, mesurées), `timeline` (la
forme de `set_timeline` qui la date) et, quand le producteur publie une adresse par période, `series`.
Avec `years`, `recommend_sources` ne rend que les sources qui **disent** couvrir la période.

## Modèle de menace

Un serveur MCP exécute du code chez l'utilisateur, lit des textes qu'il ne maîtrise pas et ouvre un
canal vers une page. **Biens protégés** : le poste (ses fichiers, ses autres services locaux), la
page d'aperçu, le profil produit, le secret du canal, la confiance de l'utilisateur dans ce que
l'IA lui montre. Chaque parade a un test **vu rouge** ; les tests ne citent pas de numéro de
menace, ils se nomment par ce qu'ils refusent.

| Menace                                                                                                                                            | Parade                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Tests                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Injection de consignes par un texte tiers (source, colonne, nom de fichier, page)                                                                 | Un texte tiers n'entre jamais dans une phrase du serveur : il va dans un champ de donnée, nettoyé (contrôles, invisibles, bidi ; `<` d'ouverture de balise écrit `‹`, cible Markdown `](` écrite `] (`) et borné ; un refus d'arguments du protocole cite la clé fautive nettoyée et bornée elle aussi (`quietSchema` de `packages/mcp/src/server.ts`) ; ce que la page d'aperçu nomme (couche, jointure, fond) n'est répété que si le profil le déclare, un code qu'elle rapporte est un mot ou `unreadable` ; la description de chaque outil qui peut rendre un texte tiers le dit ; réponse d'outil plafonnée (`MAX_RESULT_BYTES`) ; exception inattendue rendue en refus fixe. Vaut pour les noms de propriétés que rendent `add_layer`, `set_fields` et `set_style`, pour les erreurs que la page relaie du journal du core, pour une valeur que `pivot` ferait nom de colonne, pour les clés d'une API et pour l'adresse d'un saut de redirection, pour les libellés et les fiches que décrit `validate_profile`, pour l'auteur, le titre et la licence d'une photo        | `third-party-text.guard.test.ts` (générée : chaque outil du registre × chaque argument texte de son schéma, même oracle), `injection.guard.test.ts`, `preview-attacks.test.ts` |
| Nom de propriété employé comme chemin ou comme clé                                                                                                | Schéma d'entrée : ni point, ni `__proto__`, `constructor`, `prototype`, ni caractère de contrôle ou invisible ; aucun pointeur JSON bâti d'un nom tiers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `set-fields.test.ts`, `set-style-label.test.ts`                                                                                                                                |
| Texte du profil exécuté dans la page (libellé, titre, valeur, lien, crédit)                                                                       | Rendu en texte par le core ; un lien `javascript:` ne devient pas un lien ; crédit d'un fond en texte seul, balise refusée au schéma ; libellés et titres sans caractère de contrôle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `scripts/probe-mcp-preview.mjs` (popup, panneau, feuille d'impression), `set-basemap.test.ts`                                                                                  |
| Adresse écrite dans un profil qui lit le poste du visiteur ou publie une clé (couche, table jointe, fond, moteur d'itinéraire, tuiles d'altitude) | Un seul contrôle (`packages/mcp/src/net/published-address.ts`), avant toute lecture et toute écriture ; un profil venu d'ailleurs qui lit une adresse `http:` est en erreur, jamais montré. Adresse contrôlée à l'écriture, jamais lue : `https:` seul, ni nom local (quels que soient ses points finaux, `.test` compris) ni nom sans domaine ni IP interne ni nom de `nip.io`, `sslip.io` ou `localtest.me`, aucun gabarit dans l'hôte hors `{s}.` en tête (`127.0.0.{z}` vaut 127.0.0.1 une fois rempli), ni identifiant ni clé (requête, fragment, chemin) ; refus qui rend l'adresse sans identifiant ni clé (`shownAddress`)                                                                                                                                                                                                                                                                                                                                                                                                                                               | `set-basemap.test.ts`, `local-address.guard.test.ts` (table outil × adresse, dérivée du registre)                                                                              |
| Page d'aperçu employée comme relais vers un service du poste ou de l'intranet                                                                     | Politique de contenu sur toute réponse, workers compris, bornée aux hôtes déclarés ; profil à adresse `http:` refusé avant l'envoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `preview-assets.test.ts`, `preview-policy.test.ts`, `scripts/probe-mcp-preview.mjs`                                                                                            |
| Écriture ou lecture hors de la racine (traversée, lien symbolique ou physique, FIFO)                                                              | Chemins construits depuis l'arbre du profil ; fichier jugé sur ce qui est ouvert ; écriture dans un temporaire renommé ; un dossier de travail ou un export précédent se retire entrée par entrée, jamais d'un `rm` récursif, et le serveur ne retire que les dossiers qui portent le nom tiré au sort qu'il donne aux siens (`.geoleaf-<id>-<hex>.next`, `.old`), ceux d'un arrêt brutal compris — un `.old` seulement s'il est vide de fichiers ou si des fichiers se trouvaient à sa place au début de l'écriture ; noms de périphériques Windows refusés. Les deux gardes échouent si un outil qui écrit n'est pas dans leur liste                                                                                                                                                                                                                                                                                                                                                                                                                                           | `write-outside.guard.test.ts`, `root-files.guard.test.ts`, `root-integrity.guard.test.ts`, `left-folders.guard.test.ts`                                                        |
| Dossier de la racine qui n'est pas un profil, réécrit ou vidé par un outil                                                                        | Un dossier n'est un profil que s'il porte un `profile.json` lisible (`packages/mcp/src/profile/open-profile.ts`) : sinon refus `not-a-profile`, sans lecture ni liste de ses fichiers ; création dans un dossier absent ou vide seulement, écrite à côté puis renommée ; une modification qui échoue remet les fichiers touchés ; `removed` rendu par tout outil qui supprime ; racine d'un disque, dossier personnel et dossiers du système refusés au lancement ; un export ne retire que ce que le manifeste de l'export précédent liste (`packages/mcp/src/export/export-folder.ts`) — interrompu en route, il a inscrit d'avance ce qu'il écrivait, avec l'empreinte de chaque fichier : le suivant ne prend pour sien qu'un fichier de cette empreinte ; une copie gardée à la main (`<id>.old`, `<id>.next`) reste ; un dossier qu'une écriture arrêtée entre ses deux renommages avait mis de côté est remis en place sous le verrou, avant toute lecture (`restoreFolder`), et la réponse le dit (`restored`) ; un outil de lecture seule le signale sans rien déplacer | `foreign-folder.guard.test.ts`, `save-profile.guard.test.ts`, `left-folders.guard.test.ts`, `launch-args.test.ts`, `write-tools.test.ts`                                       |
| Commande ou code exécuté par le serveur                                                                                                           | Aucun outil n'exécute de commande ; ni `eval` ni `new Function` ; validateurs précompilés au build                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `no-command.guard.test.ts`                                                                                                                                                     |
| Profil invalide qui atteint la carte                                                                                                              | Toute écriture et tout envoi à la page passent par la validation complète                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `write-tools.test.ts`, `show-profile.test.ts`                                                                                                                                  |
| Page étrangère ou autre programme du poste qui pilote le serveur ou l'aperçu                                                                      | Liaison à `127.0.0.1`, `Host` vérifié, `Origin` refusé, secret en en-tête, jeton sur HTTP ; refus avant lecture du corps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `preview-attacks.test.ts`, `local-http.test.ts`                                                                                                                                |
| Fuite du secret du canal ou du jeton                                                                                                              | Jamais dans un cookie, une adresse, un journal, un profil, un export ni une réponse d'outil                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `token-leak.guard.test.ts`                                                                                                                                                     |
| Le serveur comme relais vers le réseau de l'utilisateur, ou comme sonde                                                                           | `https:` seul, ports 443 et 8443, sans identifiants ; adresse vérifiée après résolution et à chaque redirection (privée, bouclage, lien local, IPv4 portée par IPv6) ; proxy d'environnement ignoré ; budgets par hôte ; erreur réseau uniforme                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `guarded-fetch.test.ts`, `guarded-fetch-proxy.test.ts`                                                                                                                         |
| Donnée redistribuée hors de sa licence, clé ou identifiant publié                                                                                 | Licence reconnue par son nom entier (`packages/mcp/src/export/licences.ts`) : un nom allongé n'est pas sur la liste ; hors liste, une couche n'est copiée que nommée dans `licenceConfirmed`, et le README le dit ; adresse à clé refusée à l'écriture et à l'export, masquée dans toute réponse, par une seule règle, celle du kit (nom dans la requête, le fragment ou le chemin, forme publiée) ; adresse à nom d'utilisateur ou mot de passe : profil invalide (`address.credentials`), export refusé (`credentials-in-address`), jamais répétée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `write-paths.test.ts`, `write-tools.test.ts`                                                                                                                                   |
| Contenu actif servi depuis l'origine de publication (SVG d'un profil)                                                                             | Un SVG est lu comme un texte, à partir de ses octets et en UTF-8 strict (un autre encodage, déclaré ou non, ou un caractère que XML interdit est refusé : le navigateur y lirait autre chose), avant l'ouverture du profil (`packages/mcp/src/profile/svg-check.ts`) : une liste d'autorisation (`packages/mcp/src/profile/svg-names.ts`) dit les éléments, les attributs, les fonctions et les règles de style d'un dessin, et les espaces de noms des éditeurs ; tout le reste, une adresse hors du fichier, une animation d'un lien, une entité, une contre-oblique ou un commentaire dans un style, un XML mal formé ⇒ refus `active-svg` de tous les outils, export compris. Le serveur n'a pas d'analyseur de document : il refuse, il ne nettoie pas, et le fichier exporté est, à l'octet près, celui qui a été jugé                                                                                                                                                                                                                                                     | `svg-check.test.ts`, `svg-editors.test.ts`                                                                                                                                     |
| Texte affiché qui change ce que le lecteur voit, ou crédit porteur d'un lien                                                                      | Un seul schéma pour libellé, titre, légende, unité, licence et crédit de tous les outils (`shownTextSchema`, `creditTextSchema` de `packages/mcp/src/profile/attribute-fields.ts`) : une ligne, ni contrôle, ni inversion de sens, ni balise ; aucun chevron dans un crédit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `shown-text.guard.test.ts`                                                                                                                                                     |
| Déni de service par une donnée tierce (bombe de décompression, JSON géant, ReDoS)                                                                 | Décompression et téléchargement plafonnés ; table et JSON mesurés avant analyse (`MAX_ROWS`, `MAX_CELLS`, `MAX_DEPTH` de `packages/mcp/src/data/data-table.ts`) ; cube JSON-stat, colonnes d'un `pivot` et sommets d'une géométrie comptés avant d'être construits ; en-tête TIFF lu dans le tampon seul, chaîne de répertoires bornée et sans retour ; une écriture à la fois par dossier, entre serveurs compris                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `parsers.fuzz.test.ts`, `prepare-data.test.ts`                                                                                                                                 |
| Photo tierce qui ouvre la page à un hôte étranger, ou publiée sans son auteur                                                                     | Adresse `https:` publiable, contrôlée comme celle d'une donnée ; vignette jugée à ses premiers octets (JPEG ou PNG), plafonnée ; l'aperçu et le site n'autorisent que les hôtes des champs montrés en image, dans `img-src` seulement ; ni auteur ni licence : pas proposée ; à l'export, `photo.no-credit` nomme celles sans crédit, et ni EXIF ni numéro d'appareil ne sort                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `find-photos.test.ts`, `photo-fields.test.ts`, `preview-policy.test.ts`                                                                                                        |
| Chaîne d'approvisionnement                                                                                                                        | `npm run audit:ci` ; licences tierces dérivées des source maps (`THIRD_PARTY_LICENSES.txt`) ; liste fermée des fichiers servis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `preview-assets.test.ts`                                                                                                                                                       |

Les tests sont sous `packages/mcp/src/__tests__/`.

**Limites connues.** Un **nom public qui résout vers une adresse interne** n'est pas vu à
l'écriture : l'adresse d'un profil est jugée sur son nom, jamais résolue (le serveur ne la lit
pas), et c'est le navigateur du visiteur qui la résoudra. Tout nom de `nip.io`, de `sslip.io` et de
`localtest.me`, un nom qui épelle ailleurs une adresse IPv4 interne en décimal, et les suffixes
locaux courants sont refusés ; un enregistrement DNS choisi par un tiers ne l'est pas, ni un autre
service du même genre sous une autre écriture (hexadécimale, IPv6). Le fetcher gardé, lui, juge
l'adresse **après** résolution.
`inspect_source` et `prepare_data` lisent une adresse que le modèle choisit : un modèle détourné
par une consigne cachée peut y coder ce qu'il a lu, dans le chemin ou la requête. Le serveur ne le
voit pas ; ces outils sont annoncés `openWorld`, et c'est au client de demander l'accord de
l'utilisateur. Les descriptions d'outils et leurs annotations sont du texte que le client lit :
elles n'empêchent rien. Les outils qui écrivent une adresse et
l'export jugent une clé par la même fonction du kit (`carriesKey` de `@geoleaf/profile-kit`) : le nom
d'un paramètre ou sa terminaison (`…token`, `…signature`, `…credential`, `…apikey`), le segment de
chemin qui suit un nom de clé, la place où NASA FIRMS, seul fournisseur du guide dans ce cas, met la
sienne, ou la forme publiée des clés d'un fournisseur ; une autre clé sans nom ni forme connue ne se
voit pas. Un style
MapLibre nomme ses propres tuiles, que le serveur ne lit pas : la réponse le dit.

Une **photo** est montrée au modèle telle quelle : une consigne peinte dans l'image n'est pas filtrée, seul son texte
d'accompagnement l'est. Les **étapes d'un voyage** partent au moteur d'itinéraire, et les positions des lieux aux
services de photos : la description des outils, le guide et la réponse finale le disent, le serveur ne demande pas
d'accord. Une photo reste chez qui la publie : le visiteur de la carte lui donne son adresse IP, et la photo peut y
changer ou disparaître.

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
- **Le crédit d'une table jointe est noté dans le bloc `join`**, sous une clé de commentaire
  (`_comment_tableCredit`) que le schéma admet et que la carte ne lit pas : c'est ce que le
  prochain `add_join` retire du crédit de la couche. Une jointure écrite avant, ou à la main, n'a
  pas cette note : son crédit reste, et se corrige à la main.
- **Une colonne de codes sans zéro de tête est typée en nombres** (`75001`) dans un fichier
  d'entités, sauf nommée dans `text`. La jointure du core compare ses clés comme du texte : elle
  n'en souffre pas ; un style par catégorie lit alors des nombres.
- **Un CSV écrit n'est plus octet pour octet la source** : une cellule qui commence par `=`, `@`,
  une tabulation, ou un `+`/`-` qui n'est pas un nombre, reçoit une apostrophe.
- **Les deux délais** : 15 s pour une sonde, 60 s pour un jeu lu en entier. Un téléchargement
  lent occupe une des quatre places d'échange pendant ce temps.
- **Une valeur rendue nettoyée n'est plus la valeur de la donnée.** `‹5 ans` s'écrit `<5 ans` dans
  le fichier, et une valeur longue est coupée : ce que `set_style` liste sous `uncoloured`, ce
  qu'`inspect_source` montre, se lit, et ne se recopie pas tel quel comme valeur de catégorie quand
  la coupe ou la réécriture l'a touché.
- **Une clé sans nom ni forme connue n'est pas vue.** Dans le chemin, le segment qui suit `key`,
  `token`, `secret`, `signature`, `api-key` ou `access-token` est jugé s'il a l'air tiré au sort
  (seize caractères, un chiffre et une lettre, sans point) ; partout, les formes publiées le sont
  (JWT, Mapbox, Google, AWS, ArcGIS). L'heuristique d'entropie sur les valeurs est écartée, sur
  mesure (24/12/2026) : elle refuserait 32 des 1 526 adresses des profils livrés et du guide, dont
  les jeux de data.gouv.fr et d'EDF, quand la règle retenue n'en refuse aucune
  (`packages/libs/profile-kit/src/__tests__/key-shapes.test.ts`).
- **Le contrôle des SVG refuse plus qu'il ne faudrait** : toute référence qui n'est ni un fragment
  du fichier ni une image ou une police en ligne, un `<a>` de documentation compris ; un
  `foreignObject`, que draw.io et Mermaid emploient pour leurs textes ; un nom mal orthographié, que
  le navigateur ignore. Écarté : exporter une copie réécrite. Sans analyseur de document sous Node,
  il en faudrait un de plus, et le fichier perdrait ses métadonnées, licence comprise ; une grammaire
  stricte donne la même assurance sur les octets reçus.
- **Un export d'avant le manifeste est refusé une fois.** `_export/<id>/` écrit par une version qui
  ne posait pas `.geoleaf-export.json` tient des fichiers que rien ne dit être ceux du serveur :
  le refus `unknown-files` demande de déplacer ou retirer le dossier. Le manifeste est lu comme un
  texte tiers : un chemin qu'il liste n'est retiré que si la structure d'un profil pouvait le nommer.
- **La taille qu'une archive déclare est sa parole.** `prepare_data` ouvre un zip en flux et compte
  ce qui sort (`packages/mcp/src/data/unzip-bounded.ts`) ; un lecteur qui se fie à la déclaration
  parcourt tout le flux avant de couper sa sortie.
- **Deux serveurs lancés sur la même racine s'attendent par un fichier**
  (`packages/mcp/src/profile/folder-lock.ts`) : `.geoleaf-mcp-<empreinte>.lock`, posé dans la racine
  le temps d'une écriture, un par dossier. La file d'écriture reste celle d'un processus. Un appel qui
  attend plus de 30 s rend `busy` sans rien écrire. Le verrou d'un serveur arrêté net est écarté
  15 s après son dernier signe si son processus a disparu, 2 min après sinon. Il n'ordonne que des
  serveurs : un fichier enregistré à la main pendant un appel n'est pas vu.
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
  `server.mjs` : lisible par son seul propriétaire (`0700`, à la création seulement), et refusé si un
  lien ou autre chose qu'un dossier occupe sa place (`maps-folder.mjs`, depuis le plugin 0.1.6). L'annuaire refuse toute variable autre que la racine du plugin dans une commande, donc
  la configuration ne peut pas nommer ce dossier. Le serveur, lui, garde `--root` obligatoire.
- **Portée** : Claude Code et Cowork sur l'ordinateur. Le chat web et mobile ignore un serveur local.
- **Un connecteur de données n'est jamais branché par le plugin** : la compétence utilise ceux que
  l'utilisateur a déjà, et peut lui en proposer un.

Le parcours « voyage en étapes » de la compétence demande `rows`, donc le serveur 0.7.0 : le plugin ne se
republie qu'une fois cette version sur npm, dépendance montée. Les étapes sont une proposition du modèle,
jamais une source : le crédit de leur couche le dit sur la carte. La frise est proposée, jamais imposée.

La compétence `make-a-map` nomme `set_fields`, `set_map` et `set_basemap`, et porte les consignes de
sobriété en tours, depuis le plugin 0.1.3 ; le plugin 0.1.11 installe le serveur 0.8.0.

**À chaque version du serveur**, après npm : monter la dépendance et la version du plugin (Claude
garde l'ancienne copie si elle ne bouge pas), réécrire le verrou par
`npm install --package-lock-only --workspaces=false`, accorder son README. `claude-plugin.test.ts`
tient ces fichiers accordés ; `PUB-06` rougit tant que le plugin installe une version dépassée.
