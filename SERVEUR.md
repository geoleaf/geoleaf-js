# Servir ce dossier — contrat serveur

> Émis automatiquement par `build-deploy.cjs` avec la variante. Ne pas éditer sur place :
> le prochain déploiement écrase le dossier.

Ce dossier est une application statique. Il n'exige **aucun** runtime, aucune base de données et
aucun processus — mais il exige **quatre choses de son serveur**, dont deux sans lesquelles rien
ne s'affiche. Chaque section dit le symptôme exact si l'exigence manque, parce qu'aucune ne
produit de message qui la nomme.

Recettes prêtes à coller, dans ce même dossier :

| Serveur | Fichier | Actif tout seul ? |
| --- | --- | --- |
| nginx | `nginx.conf.example` | non — à recopier dans votre vhost |
| Apache | `.htaccess` | **oui**, si `AllowOverride` le permet (voir §9) |

---

## 1. 🛑 Le type MIME de `.mjs` — BLOQUANT

**L'exigence.** Le serveur doit rendre les fichiers `.mjs` avec un type MIME JavaScript.

**Pourquoi.** Le moteur cartographique (MapLibre GL JS 6, version 6.22 au moins) est *ESM-only* :
il est livré sous forme de modules `.mjs`, dans `vendor/maplibre-gl/`. Or la table de types par défaut de nginx
ne connaît que `.js` — un `.mjs` part donc en `application/octet-stream`, et les navigateurs
**refusent d'exécuter un module servi sous un type non-JavaScript**. C'est une règle stricte de
la spécification HTML, pas une préférence : il n'y a pas de repli, pas d'avertissement, et
`X-Content-Type-Options: nosniff` (§7) la rend définitive.

**Le symptôme.** La page se charge, le fond et le styles s'affichent, **le spinner tourne
indéfiniment**. En console :

```
global.mjs:1  Failed to load module script: Expected a JavaScript-or-Wasm module script
              but the server responded with a MIME type of "application/octet-stream".
```

**Et le type de `.geojson`.** Les données des couches sont des fichiers `.geojson`, que la table
par défaut de nginx ne connaît pas non plus : ils partent en `application/octet-stream`. Les deux
recettes fournies les déclarent en `application/json` ; une recette écrite à la main doit le faire
aussi.

⚠️ Les erreurs suivantes — `maplibregl is not defined`, `MapLibre adapter not found`,
`Failed to load layer` répété, `map is not ready` — sont toutes des **conséquences**. Ne pas les
instruire : elles disparaissent toutes avec celle-ci.

**La vérification**, avant même de recharger la page :

```bash
curl -sI https://VOTRE-HOTE/vendor/maplibre-gl/global.mjs | grep -i content-type
```

Attendu : `content-type: text/javascript`. Tant que la réponse est `application/octet-stream`,
inutile d'aller plus loin — rien d'autre ne peut fonctionner.

---

## 2. 🛑 HTTPS — BLOQUANT

**L'exigence.** Servir en HTTPS, avec un certificat reconnu par le navigateur.

**Pourquoi.** Trois raisons indépendantes, dont la première suffit :

1. La politique de sécurité de la page déclare `upgrade-insecure-requests`. Sur un serveur en
   HTTP nu, le navigateur réécrit **toutes** les sous-ressources en `https://` ; si le port 443
   n'écoute pas, chacune échoue en `ERR_CONNECTION_REFUSED`.
2. Le *service worker* (mode hors-ligne, mise en cache) n'existe pas hors contexte sécurisé.
3. `crypto.randomUUID()` (identifiants des photos de l'éditeur) et
   `navigator.storage.persist()` (protection du stockage local), non plus.

⚠️ `localhost` est exempté par les navigateurs — c'est pourquoi un dossier qui fonctionne en
local peut échouer une fois déployé, sans que rien n'ait changé dans le dossier.

**Le symptôme.** Page blanche, console pleine de `net::ERR_` sur des URL en `https://` alors que
la barre d'adresse affiche `http://`.

Un certificat **auto-signé** produit un symptôme voisin mais distinct : la navigation passe après
acceptation de l'exception, et l'enregistrement du service worker échoue quand même.

---

## 3. Le slash final, et le fichier d'index

**L'exigence.** `index.html` doit être servi pour le répertoire, et une URL de répertoire sans
slash final doit être redirigée vers la même avec slash.

**Pourquoi.** Tous les chemins de `index.html` sont **relatifs** — c'est délibéré, cela rend le
dossier déployable dans un sous-répertoire sans le reconstruire. Mais un chemin relatif se résout
contre l'URL du document : servi à `https://hote/carte` (sans slash), le document a pour base
`https://hote/`, et **toutes** les références partent vers le parent.

**Le symptôme.** `403 Forbidden` ou un listing de répertoire s'il manque la directive d'index ;
une page blanche et une console pleine de 404 s'il manque le slash.

---

## 4. `gzip_static` — non bloquant, mais tout est déjà là

**L'exigence.** Activer le service des fichiers pré-compressés.

**Pourquoi.** Chaque artefact texte de ce dossier est accompagné d'un jumeau `.gz` **déjà
produit**. Sans la directive, ces fichiers existent et ne sont **jamais servis** : l'original part
sur le fil. Le plus gros module du moteur est plus de quatre fois plus léger compressé.

**Le symptôme.** Aucun — c'est précisément le problème. Rien ne casse, le transfert est simplement
quatre fois plus lourd que ce que le dossier permet.

⚠️ Des jumeaux `.br` (Brotli) sont également produits. Les servir demande `ngx_brotli`, un module
tiers qui exige une recompilation de nginx. **Ces fichiers n'ont jamais été éprouvés** par le
projet, qui ne dispose pas de ce module : ne pas les supposer servis au motif qu'ils existent.

---

## 5. Ne pas installer de repli « SPA »

**L'exigence.** Un fichier absent doit rendre un vrai **404**. Ne PAS écrire
`try_files $uri /index.html;`.

**Pourquoi.** Ce n'est pas une application à routes côté client : elle n'a rien à rattraper. Et un
repli global est activement nuisible ici — le service worker pré-cache une liste d'URL avec
`cache.addAll()`, qui est **tout-ou-rien**. Avec un repli, une URL manquante rend du HTML avec un
code 200 : le pré-cache **réussit** en enregistrant du HTML à la place d'un script, et le mode
hors-ligne est silencieusement corrompu. Sans repli, il échoue franchement et l'application
continue en ligne.

**Le symptôme, avec le repli** : tout fonctionne en ligne, et l'application est cassée hors ligne
— le pire ordre de découverte possible. En console : `Uncaught SyntaxError: Unexpected token '<'`.

---

## 6. Ne pas normaliser les chaînes de requête

**L'exigence.** `dist/geoleaf.esm.js?v=71b6e192` doit rester distinct de `dist/geoleaf.esm.js`.

**Pourquoi.** Le suffixe `?v=` est une empreinte de contenu, et le service worker met en cache
**avec** la clé exacte. Un CDN ou un proxy qui retire ou réordonne la chaîne de requête produit un
raté de cache permanent.

**Le symptôme.** L'application fonctionne en ligne, ne démarre jamais hors ligne, et le journal du
service worker signale un pré-cache en échec à chaque chargement.

---

## 7. En-têtes de sécurité

Aucun n'empêche le boot ; tous sont recommandés, et **seul le serveur peut les poser** — pour la
plupart, une balise `<meta>` ne fonctionne pas. Les deux recettes les envoient sur chaque
réponse.

| En-tête | Valeur | Ce qu'il tient |
| --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | le navigateur ne devine pas le type d'un fichier |
| `X-Frame-Options` | `SAMEORIGIN` | qui peut afficher la page dans un cadre (navigateurs anciens) |
| `Content-Security-Policy` | `<politique de la page>; frame-ancestors 'self'` | ce que la page et ses workers peuvent charger et joindre, et qui peut l'encadrer |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | l'adresse complète de la page ne part pas vers un autre site |
| `Permissions-Policy` | `geolocation=(self), fullscreen=(self), camera=(), microphone=(), payment=(), usb=()` | position et plein écran pour la page seule ; caméra, micro, paiement, USB coupés |
| `Cross-Origin-Opener-Policy` | `same-origin` | une fenêtre d'un autre site ne garde aucune prise sur celle-ci |
| `Cross-Origin-Resource-Policy` | `same-origin` | un autre site ne charge pas vos fichiers par une balise |
| `Strict-Transport-Security` | `max-age=31536000` | n'a d'effet qu'en HTTPS ; voir la mise en garde ci-dessous |

🛑 **Piège nginx, qui a déjà coûté.** `add_header` **ne s'hérite pas** : un bloc `location` ou
`server` qui déclare son propre `add_header` perd **tous** ceux du bloc parent. Un oubli sur un
seul bloc est donc un trou complet, et parfaitement silencieux.

### Ce que le serveur ne rend pas, et le jeu de caractères

Les deux recettes répondent **404** à tout chemin qui passe par un nom commençant par un point
(`.git`, `.env`, `.htaccess`), sauf `.well-known`, et aux deux fichiers écrits pour vous,
`SERVEUR.md` et `nginx.conf.example`. 🛑 Un dossier déposé par `git clone` porte un `.git` :
sans ce refus, l'historique entier du dépôt se télécharge, et parfois le jeton inscrit dans son
adresse. À vérifier, surtout si vous écrivez votre recette :
`curl -sI https://VOTRE-HOTE/.git/HEAD` → 404 ou 403.

Elles annoncent aussi le **jeu de caractères** de chaque texte (`charset=utf-8`) : sans lui, un
navigateur peut en deviner un autre, et lire dans un fichier ce qui n'y est pas.

### La politique de contenu, en en-tête

La page porte sa politique de contenu en `<meta>`. Les recettes l'envoient **aussi** en en-tête,
à l'identique, suivie de `frame-ancestors 'self'`, pour deux raisons :

- **un worker prend la politique de la réponse de SON fichier, jamais celle de la page.** Sous une
  balise seule, les workers de la carte et le service worker (mode hors-ligne) ne sont tenus par
  aucune politique ;
- `frame-ancestors` est ignoré dans une balise.

Politique envoyée :

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https:; connect-src 'self' https: wss:; font-src 'self' data:; worker-src 'self' blob:; child-src blob:; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests; frame-ancestors 'self'
```

🛑 **Elle est large, et c'est à vous de la resserrer.** `connect-src 'self' https: wss:` et
`img-src … https:` laissent la page joindre **n'importe quel** hôte en HTTPS : l'application ne
peut pas connaître d'avance les hôtes que nomment vos profils. Si un script était injecté dans la
page, rien ne l'empêcherait d'envoyer ce qu'il lit où il veut. Une fois vos hôtes connus,
remplacez la politique par le gabarit que chaque recette porte en commentaire :

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://VOS-FONDS.example https://VOS-DONNEES.example; connect-src 'self' https://VOS-FONDS.example https://VOS-DONNEES.example wss://VOTRE-TEMPS-REEL.example; font-src 'self' data:; worker-src 'self' blob:; child-src blob:; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests; frame-ancestors 'self'
```

- `VOS-FONDS`, `VOS-DONNEES`, `VOTRE-TEMPS-REEL` sont des emplacements : listez-y les hôtes
  des fonds de carte, des données et des services (itinéraire, recherche d'adresse, relief, flux
  temps réel) que vos profils et les greffons activés nomment. Un hôte oublié se voit tout de
  suite : la console nomme la directive et l'adresse refusée.
- **Les deux politiques s'appliquent, et c'est leur intersection qui vaut** : resserrer l'en-tête
  suffit, la balise de la page n'a pas à changer. Pour la même raison, un en-tête qui RETIRE une
  directive de la page ne l'élargit pas.
- Il n'y a **qu'une ligne à changer** par recette : nginx tient la politique dans une variable
  (`$geoleaf_csp`) que chaque bloc renvoie.

### Qui peut afficher la page dans un cadre

**Le même site, et lui seul** : `X-Frame-Options: SAMEORIGIN` et `frame-ancestors 'self'` disent
la même règle, le premier pour les navigateurs anciens. Les deux se changent **ensemble** : deux
en-têtes qui se contredisent donnent une réponse par navigateur. Pour afficher la carte dans une
page d'un AUTRE site, élargissez `frame-ancestors` à l'adresse de ce site et **retirez**
`X-Frame-Options`, qui ne sait pas nommer un site.

### Deux en-têtes qui demandent un regard

- `Cross-Origin-Resource-Policy: same-origin` interdit à la page d'un autre site de charger vos
  fichiers par une balise. ⚠️ Si ce serveur sert ses profils à une application hébergée ailleurs
  (§10), passez-le à `cross-origin` sur `profiles/` : une image de légende demandée par une
  balise serait refusée.
- `Permissions-Policy` laisse à la page la position de l'appareil et le plein écran, et coupe
  caméra, micro, paiement et USB, que l'application ne demande jamais.

🛑 **HSTS engage — mesurez sa portée avant de servir.** Les recettes posent
`Strict-Transport-Security: max-age=31536000` (un an, **sans** `includeSubDomains` ni `preload`).
Une fois reçu, le navigateur refuse tout accès HTTP à cet hôte pendant `max-age` : c'est la
protection recherchée, mais elle est **difficile à défaire** si le certificat expire ou si l'hôte
doit repasser en HTTP. Ne le servez donc **qu'une fois le HTTPS confirmé stable** — sinon retirez
la ligne jusque-là. Le renforcement (`; includeSubDomains`, qui couvre TOUS les sous-domaines,
puis `; preload`, quasi irréversible) se décide séparément et après coup.

---

## 8. Cache-Control

| Ressource | En-tête | Motif |
| --- | --- | --- |
| `dist/**` — scripts, feuilles, polices, images (`.mjs`, `.js`, `.css`, `.woff`, `.woff2`, `.png`, `.svg`) | `public, max-age=31536000, immutable` | chaque fichier est nommé par son contenu, ou demandé avec son jeton (`?v=`) — et c'est le SEUL dossier dans ce cas |
| `vendor/**` | `no-cache` | le moteur de carte : noms STABLES, importés l'un par l'autre — revalidé à chaque visite (un `304` s'il n'a pas changé), sans quoi une montée de version n'arrive pas |
| `icons/**` | `public, max-age=86400` | icônes de l'application : noms stables, changent rarement |
| `index.html`, `init.js`, `manifest.json` | `no-cache` | référencent les artefacts empreintés |
| `sw-core.js` | `no-cache` | le navigateur doit voir les mises à jour du worker |
| `profiles/geoleaf.config.json` | **`no-cache`, obligatoire** | il porte `data.profileVersion` — voir l'encadré |
| `profiles/**` (autres) | `public, max-age=3600` (ou `no-cache`) | données métier, selon votre fréquence — sprites d'icônes compris |

⚠️ **Un an ne s'accorde qu'à ce qui est demandé par son contenu.** Une règle écrite par
EXTENSION (`\.(js|css|png|svg)$`) épingle aussi le moteur, les icônes et le sprite de vos
profils, qui gardent leur nom d'une version à l'autre : un visiteur déjà venu garde l'ancien
jusqu'à l'échéance, et `curl` rend le nouveau. Les deux recettes fournies épinglent par
DOSSIER ; si vous écrivez la vôtre, ne revenez pas à l'extension.

🛑 **Le fichier racine des profils ne se met JAMAIS en cache longtemps, et ce n'est pas une
préférence.** `profiles/geoleaf.config.json` porte `data.profileVersion`, l'empreinte qui
déclenche le rafraîchissement de tout le reste du profil. **On ne peut pas invalider par un jeton
le fichier qui PORTE ce jeton** : s'il est épinglé, la nouvelle empreinte n'arrive jamais et
l'ensemble du mécanisme est défait — profil, sections, configs de couche et bundle restent servis
depuis le cache du navigateur aussi longtemps que dure votre en-tête.

⚠️ **Mesuré, et le symptôme ne ressemble pas à sa cause** : chez un intégrateur dont le serveur
envoyait `max-age=604800` sur ses fichiers statiques, un réglage modifié était servi
correctement par le serveur — vérifié au `curl` — et restait invisible dans la page **sept
jours**. Ni un vidage de cache serveur ni une régénération n'y changeaient rien ; seule la
navigation privée montrait la vérité. Les deux recettes fournies posent la règle ; si vous
écrivez la vôtre, ne l'omettez pas.

⚠️ Ne pas reprendre le `no-store` du serveur de développement du projet : il est délibéré, et
local.

---

## 9. Spécificités Apache

Le `.htaccess` fourni couvre les mêmes points. Quatre réserves :

- **Il est inerte si `AllowOverride None`** — le cas par défaut de nombreuses configurations.
  Le fichier est alors présent, lu par personne, et l'application échoue comme s'il était absent.
  À vérifier dans le vhost avant de conclure.
- **Désactiver `MultiViews`.** Avec `Options +MultiViews`, la présence de `fichier.js.gz` à côté
  de `fichier.js` peut faire servir l'archive sans l'en-tête `Content-Encoding` correspondant.
  Symptôme : `Uncaught SyntaxError: Invalid or unexpected token`. Le `.htaccess` fourni la
  désactive explicitement.
- 🛑 **Sans `mod_headers`, AUCUN en-tête de sécurité ne part, et rien ne le dit.** Leur bloc est
  sous `<IfModule mod_headers.c>` pour que le dossier démarre partout ; le module absent, le bloc
  est sauté en silence — ni sécurité d'en-têtes, ni `Cache-Control`, ni jumeaux `.gz`. À
  vérifier sur la réponse, pas dans la configuration :
  `curl -sI https://VOTRE-HOTE/ | grep -i x-content-type-options` — une sortie vide = module
  absent (`a2enmod headers`, ou la case équivalente chez votre hébergeur).
- **La redirection vers HTTPS est active** (elle demande `mod_rewrite`). Elle laisse passer
  `localhost`, et une requête qu'un proxy ou un CDN a déjà reçue en HTTPS
  (`X-Forwarded-Proto: https`). Si votre amont termine le TLS **sans** poser cet en-tête, la
  redirection tourne en boucle (`ERR_TOO_MANY_REDIRECTS`) : retirez ce bloc, la redirection
  appartient alors à l'amont.

---

## 10. Profils servis par un autre serveur — optionnel

Les profils peuvent vivre ailleurs que l'application : un dossier de profil se copie tel quel sur
un autre serveur, et `profiles/geoleaf.config.json` (ici) le désigne par une adresse absolue :

```json
{ "data": { "activeProfile": "amerique", "profilesBasePath": "https://profils.example.org/geoleaf" } }
```

Le profil est alors lu à `<profilesBasePath>/<activeProfile>/profile.json` : le dossier distant
porte **le nom exact de l'identifiant du profil**, et **une seule base** vaut pour tous les profils
de l'application. Les chemins des couches restent relatifs, rien n'est à réécrire. Le slash final de
la base est indifférent.

Ce que le serveur **distant** doit tenir :

- 🛑 **CORS** : `Access-Control-Allow-Origin` sur **tous** ses fichiers, avec l'origine de
  l'application (ou `*`). Sans lui, le navigateur refuse la réponse et le profil échoue au
  démarrage, écran d'échec à l'appui.
- 🛑 **HTTPS** : la politique de contenu de la page n'autorise que `connect-src 'self' https:`.
  Un serveur de profils en `http:` est refusé.
- **`Cross-Origin-Resource-Policy: cross-origin`** (ou pas d'en-tête) sur ses fichiers : les
  recettes de CE dossier posent `same-origin`, ce qui convient à l'application et pas à un
  serveur dont le métier est d'être lu d'ailleurs.
- **`application/json`** pour les `.json` : un autre type est refusé, pour qu'une page HTML
  servie à la place d'un JSON ne passe jamais pour une configuration.
- **Le cache** : `data.profileVersion` n'est pas calculé pour une base distante — le déploiement
  ne connaît pas ces fichiers. Posez-le vous-même dans ce fichier à chaque modification du profil
  (une empreinte, un numéro de révision), ou servez les fichiers du profil en `no-cache`. Sinon,
  un `max-age` long fige le profil dans les navigateurs déjà ouverts.
- **Le sélecteur de profils** : la liste `data.availableProfiles` n'est pas récoltée pour une
  base distante. Écrivez-la ici à la main si le sélecteur doit proposer un choix.
- **Hors ligne** : si le profil déclare ses origines de données, l'origine du serveur de profils
  doit y figurer, sinon le service worker ne met pas ses fichiers en cache.

Un lien de données vers une autre source s'écrit en URL absolue dans `data.file` ou
`data.dataUrl` : il est utilisé tel quel. Un chemin commençant par `/` vise la racine du
serveur **de l'application**, pas celle du serveur de profils.

---

## Ordre de diagnostic recommandé

Si l'application ne démarre pas, dans cet ordre — chaque étape rend la suivante lisible :

1. `curl -sI https://VOTRE-HOTE/` → 200, et `content-type: text/html`.
2. `curl -sI https://VOTRE-HOTE/vendor/maplibre-gl/global.mjs` → `content-type: text/javascript`
   (§1). **C'est la cause la plus fréquente, de très loin.**
3. Console du navigateur, **première ligne rouge seulement** — les suivantes en découlent presque
   toujours.
4. Onglet réseau, filtre sur les échecs : un 404 nomme le chemin qui manque.
