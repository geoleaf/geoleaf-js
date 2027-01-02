# Données et tiers — ce qu'une carte GeoLeaf envoie, et ce qu'elle garde

> Pour l'intégrateur qui doit répondre à deux questions : **à qui la page parle-t-elle sans que je l'aie
> demandé**, et **qu'est-ce qui reste sur l'appareil**. Ce document ne remplace ni votre registre de
> traitements ni votre politique de confidentialité : il vous donne les faits dont ils ont besoin.

**Ce qui est vérifié, et ce qui ne l'est pas.** Les deux tables d'hôtes ci-dessous sont comparées aux
sources à chaque passage de `node scripts/check-third-party-hosts.cjs` : un hôte écrit dans une source
livrée et absent d'ici, ou l'inverse, fait échouer le contrôle. Les colonnes « quand » et « ce qui
part » sont écrites à la main, relues contre le code le 24/12/2026. La table du stockage n'est comparée
à rien : la commande pour la refaire est donnée avec elle.

---

## 1. Ce qui ne dépend pas de GeoLeaf

Une carte demande ses tuiles, ses données et ses fonds aux adresses que **votre profil** déclare. Ces
hôtes-là sont les vôtres : ils ne figurent pas ici, et ce sont les plus nombreux. Chaque requête, vers
eux comme vers les services de la section 2, montre au serveur qui la reçoit l'adresse IP de
l'appareil, son navigateur, et l'origine de votre page selon la `Referrer-Policy` que votre serveur
envoie (les recettes livrées avec un déployé posent `strict-origin-when-cross-origin` : l'origine, sans
le chemin).

Pour borner la liste des hôtes joignables, resserrez `connect-src` et `img-src` :
[guide de sécurité, §2](GUIDE_SECURITE_INTEGRATEUR.md).

---

## 2. Les hôtes écrits dans le code

### 2.1 Ceux qu'une carte peut appeler

Aucun n'est appelé par le core tant que le profil déclare ses fonds. Les autres ne le sont que si le
greffon nommé est chargé **et** que le profil ne déclare pas son propre service.

<!-- TPH:called:start -->

| Hôte                          | Paquets                                                 | Quand                                                                                                                                                         | Ce qui part                                                                       | Pour ne pas l'appeler                             |
| ----------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------- |
| `tile.openstreetmap.org`      | `@geoleaf/core`, `@geoleaf-plugins/studio`              | Core : fond `street` intégré, pris quand le profil ne déclare aucun fond ou nomme `street` sans adresse. Studio : fond proposé, appelé si l'auteur le choisit | Les coordonnées des tuiles regardées                                              | Déclarer ses fonds dans le profil                 |
| `tile.opentopomap.org`        | `@geoleaf/core`                                         | Fond `topo` intégré, dans les mêmes conditions                                                                                                                | Les coordonnées des tuiles regardées                                              | Déclarer ses fonds dans le profil                 |
| `server.arcgisonline.com`     | `@geoleaf/core`                                         | Fond `satellite` intégré, dans les mêmes conditions                                                                                                           | Les coordonnées des tuiles regardées                                              | Déclarer ses fonds dans le profil                 |
| `data.geopf.fr`               | `@geoleaf-plugins/geocoding`, `@geoleaf-plugins/studio` | Geocoding : service par défaut (`provider: "addok"`), à chaque saisie d'au moins `minChars` caractères. Studio : deux fonds proposés                          | Le texte tapé ; le centre de l'emprise configurée, s'il y en a une                | Nommer un autre `provider`, ou une adresse à vous |
| `nominatim.openstreetmap.org` | `@geoleaf-plugins/geocoding`                            | Seulement si le profil nomme `provider: "nominatim"`                                                                                                          | Le texte tapé, la langue du navigateur, les pays et l'emprise configurés          | Ne pas le nommer                                  |
| `photon.komoot.io`            | `@geoleaf-plugins/geocoding`                            | Seulement si le profil nomme `provider: "photon"`                                                                                                             | Le texte tapé, la langue du navigateur, l'emprise configurée                      | Ne pas le nommer                                  |
| `tiles.mapterhorn.com`        | `@geoleaf-plugins/elevation-profile`                    | Tuiles d'altitude de dernier recours (`fallbackDem`) : quand ni le greffon (`dem`) ni le fond actif n'en fournissent                                          | Les coordonnées des tuiles que le tracé traverse, jusqu'au zoom 12 — pas le tracé | `fallbackDem: false`, ou déclarer `dem`           |

<!-- TPH:called:end -->

⚠️ **Ces services sont publics et gratuits, chacun sous ses conditions d'usage** : volume, mention
d'attribution, usage commercial. Une carte en production qui s'appuie sur eux sans les avoir lues est
votre risque, pas celui de leur exploitant. Les recherches d'adresse, les itinéraires et les isochrones
partent en `no-store` : le service worker ne les garde pas.

**Les greffons `routing` et `isochrone` n'appellent aucun moteur par défaut** : sans `endpoint`, rien ne
se calcule. Le moteur que votre profil nomme reçoit le départ, l'arrivée, les étapes et le mode de
déplacement, ou le point et les durées d'une isochrone, et **la position de l'appareil** quand elle sert
de départ ou qu'un guidage recalcule. Au serveur public `valhalla1.openstreetmap.de`, et à lui seul, ils
envoient aussi un nom de logiciel (`X-Client-Id`, clé `clientId`, `geoleaf.dev` par défaut) : jamais rien sur le visiteur. Deux services connus : celui de l'IGN (`data.geopf.fr`), et
`brouter.de`, qui dit garder l'adresse du visiteur et les coordonnées deux semaines, puis dix jours en
sauvegarde.

⚠️ **Rien dans l'interface ne dit à l'utilisateur que son texte ou sa position part chez un tiers.**
C'est à votre page de le dire, si votre cadre l'exige.

### 2.2 Ceux qui sont nommés et jamais appelés

Un hôte peut être écrit dans une source sans qu'aucune requête ne lui soit faite : un espace de noms
XML est un identifiant, pas une adresse.

<!-- TPH:named:start -->

| Hôte                         | Paquets                                                                                                                                                                                                                                                   | Pourquoi il est écrit                                                                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `www.w3.org`                 | `@geoleaf/core`, `@geoleaf/host-runtime`, `@geoleaf-plugins/connector`, `@geoleaf-plugins/editor`, `@geoleaf-plugins/elevation-profile`, `@geoleaf-plugins/navigation`, `@geoleaf-plugins/offline-ui`, `@geoleaf-plugins/print`, `@geoleaf-plugins/table` | Espaces de noms SVG, XLink et XML des éléments que le code construit                                                                                               |
| `www.opengis.net`            | `@geoleaf-plugins/table`                                                                                                                                                                                                                                  | Espace de noms des fichiers KML exportés                                                                                                                           |
| `www.topografix.com`         | `@geoleaf/host-runtime`                                                                                                                                                                                                                                   | Espace de noms des fichiers GPX exportés                                                                                                                           |
| `schemas.openxmlformats.org` | `@geoleaf-plugins/table`                                                                                                                                                                                                                                  | Espaces de noms des classeurs exportés                                                                                                                             |
| `mapterhorn.com`             | `@geoleaf-plugins/elevation-profile`                                                                                                                                                                                                                      | Lien du crédit des tuiles d'altitude de dernier recours — suivi sur un clic                                                                                        |
| `geoleaf.dev`                | `@geoleaf-plugins/geocoding`                                                                                                                                                                                                                              | Texte de l'en-tête `User-Agent` envoyé à Nominatim                                                                                                                 |
| `valhalla1.openstreetmap.de` | `@geoleaf-plugins/routing`                                                                                                                                                                                                                                | Reconnu, comme par `isochrone`, pour lui envoyer l'en-tête `X-Client-Id`, qu'il demande aux logiciels ; appelé seulement si votre profil le nomme comme `endpoint` |

<!-- TPH:named:end -->

### 2.3 Hors de cette liste

- **Les profils de démonstration du dépôt** déclarent leurs propres hôtes : ce sont des profils, pas des
  défauts de la bibliothèque.
- **Le serveur `@geoleaf/mcp`** ne tourne pas dans le navigateur du visiteur ; ce qu'il joint est dans
  son README.
- **Les photos d'une carte** restent chez qui les publie : le navigateur du visiteur les y lit, et ce service
  reçoit son adresse IP. Une carte illustrée par l'outil `find_photos` du serveur MCP les prend sur Wikimedia
  Commons ou sur une instance Panoramax ; le README de son export nomme ces hôtes.
- **Un greffon qui écrit vers un serveur** (`connector`, `position-share`, `websocket`, `realtime-layer`,
  l'impression côté serveur) n'a aucune adresse par défaut : sans adresse déclarée, il n'émet rien.

---

## 3. Ce qui reste sur l'appareil

Rien de ce qui suit n'est chiffré, et rien ne quitte l'appareil par ce seul fait. Ce que
`GeoLeaf.Storage.forgetDevice()` efface, et ce qu'il laisse, est décrit dans le
[guide de sécurité, §8](GUIDE_SECURITE_INTEGRATEUR.md).

| Où                                 | Nom                                                                                               | Paquet                | Ce qui y est                                                                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `localStorage`                     | `gl-profile`                                                                                      | core                  | Le profil choisi                                                                                                                                                                                                     |
| `localStorage`                     | `gl-lang` · `geoleaf_theme` · `gl-palette`                                                        | core                  | La langue, le thème clair ou sombre, la palette                                                                                                                                                                      |
| `localStorage`                     | `gl_pwa_install_dismissed` · `gl_pwa_ios_dismissed` · `gl-pwa-holders`                            | core                  | Le refus de l'invite d'installation, et les profils qui gardent le service worker sur cette origine                                                                                                                  |
| `localStorage`                     | `gl-forget-steps`                                                                                 | core                  | Le nom des greffons qui ont une part à effacer quand l'appareil est rendu                                                                                                                                            |
| `localStorage` ou `sessionStorage` | `geoleaf_performance_baseline`                                                                    | core                  | Des mesures de performance, si la référence (`baseline.enabled`) est activée                                                                                                                                         |
| `localStorage`                     | `geoleaf.position-share.clientId` · `…clientIdMintedAt`                                           | position-share        | Un identifiant aléatoire de l'appareil et sa date : renouvelé au bout de 30 jours par défaut (`clientIdLifetimeMs`)                                                                                                  |
| `localStorage`                     | `geoleaf.measure.fc` (réglable : `storageKey`, toujours préfixée `geoleaf.measure`)               | measure               | Les mesures sauvegardées                                                                                                                                                                                             |
| `localStorage`                     | `gl-guided-tour`                                                                                  | guided-tour           | La réponse à la question de la première visite, et les chapitres suivis                                                                                                                                              |
| `sessionStorage`                   | `gl-guided-tour-resume` · `gl-guided-tour-plain`                                                  | guided-tour           | L'étape en cours et l'état de la carte à remettre, le temps d'un rechargement ; l'arrivée sans vue partagée                                                                                                          |
| `sessionStorage`                   | `gl-selected-profile`                                                                             | core                  | Le profil demandé, le temps d'un rechargement                                                                                                                                                                        |
| `sessionStorage`                   | `gl-editor-draft:<profil>` (`#2`, `#3`…)                                                          | editor                | Une saisie interrompue, jusqu'à sa reprise ou la fermeture de l'onglet                                                                                                                                               |
| IndexedDB                          | `geoleaf-db`                                                                                      | core                  | Entités préparées pour le hors ligne, file d'envoi, conflits, photos locales et une empreinte de qui les a prises, tables jointes, listes d'options                                                                  |
| IndexedDB                          | `geoleaf-connector`                                                                               | connector             | La session ouverte par le greffon : son jeton, son échéance et une empreinte de l'identifiant — en mode `pair`, le seul jeton de renouvellement                                                                      |
| IndexedDB                          | `geoleaf-elevation-profile`                                                                       | elevation-profile     | Les tuiles d'altitude déjà lues                                                                                                                                                                                      |
| IndexedDB                          | `geoleaf-studio`                                                                                  | studio                | Le brouillon du profil en cours d'écriture                                                                                                                                                                           |
| Cache du navigateur                | `geoleaf-v<version>-static` · `-assets` · `-profile-<profil>` · `-runtime` · `geoleaf-data-tiles` | core (service worker) | La coquille de l'application, les images, polices et scripts rencontrés que son build n'a pas listés (`-assets`), les fichiers de chaque profil ouvert, les réponses gardées à l'exécution (200 au plus), les tuiles |

Trois canaux entre onglets (`BroadcastChannel`), qui ne gardent rien : `geoleaf-connector` et
`geoleaf-connector-token`, par lesquels une déconnexion atteint les autres onglets, et `geoleaf-outbox`, qui leur
dit que la file d'envoi a changé.

Pour refaire cette table :

```bash
grep -rnE "(localStorage|sessionStorage)\.(get|set|remove)Item\(|indexedDB\.open\(|caches\.open\(|new BroadcastChannel\(" \
  packages/core/src packages/plugins/*/src packages/libs/*/src --include="*.ts" --include="*.js" | grep -v __tests__
```

⚠️ **Le jeton du connector est lisible par tout script de la page** : c'est vrai de tout jeton qu'un
navigateur présente. La politique de contenu livrée (`script-src 'self'`) est ce qui empêche un script
étranger d'y être ; desserrez-la, et cette phrase devient votre risque.
