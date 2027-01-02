# GeoLeaf — Guide de sécurité pour l'intégrateur

**Produit :** GeoLeaf Platform
**Version :** 1.0.0
**Date :** 20 juin 2026

> **Rôle de ce document :** recommandations de durcissement à appliquer **côté hébergeur/intégrateur** lors du déploiement de GeoLeaf. Le cœur applique déjà une défense en profondeur (échappement HTML, validation des URL au sink, aucune origine tierce au chargement, filtrage anti-prototype-pollution) ; ce guide couvre ce qui relève de **votre infrastructure** et de **votre back-office**, hors du contrôle de la bibliothèque.
>
> Référence : l'audit sécurité interne (modèle de menace « profil non fiable »).

---

## Table des matières

1. [Modèle de menace](#1-modèle-de-menace)
2. [Content-Security-Policy stricte](#2-content-security-policy-stricte)
3. [En-têtes que SEUL le serveur peut poser](#3-en-têtes-que-seul-le-serveur-peut-poser)
4. [Intégrité du CDN (SRI)](#4-intégrité-du-cdn-sri)
5. [Re-validation des fichiers importés côté serveur](#5-re-validation-des-fichiers-importés-côté-serveur)
6. [Échappement du rendu POI côté serveur](#6-échappement-du-rendu-poi-côté-serveur)
7. [Intégrité des profils non fiables](#7-intégrité-des-profils-non-fiables)
8. [Appareil partagé](#8-appareil-partagé)
9. [Checklist de déploiement](#9-checklist-de-déploiement)

---

## 1. Modèle de menace

GeoLeaf est configuré par des **profils JSON** (couches, styles, taxonomie POI, thèmes). Le modèle de menace de référence considère qu'un profil — et les données POI qu'il référence — peut être **partiellement non fiable** (édité par un tiers, importé, servi par une API externe). Le cœur valide donc les sorties sensibles au point d'injection (sink) : `href`/`src` validés par `validateUrl`, texte POI échappé, URL de sprite validée avant `fetch` et sprite nettoyé avant d'entrer dans la page, clés `__proto__`/`constructor`/`prototype` écartées du bag `modules`, et — depuis le core 3.32.0 — seules les clés racine d'un profil recopiées dans la configuration (§7).

Ce que la page envoie à des services que vous n'avez pas choisis, et ce qu'elle garde sur l'appareil, est dans [Données et tiers](DONNEES_ET_TIERS.md).

Cette défense protège le **rendu navigateur**. Elle ne remplace pas les contrôles que vous devez poser sur **votre serveur** : en-têtes HTTP, validation des uploads, échappement si vous pré-rendez du HTML côté serveur, intégrité des profils que vous stockez.

---

## 2. Content-Security-Policy stricte

L'application (`apps/geoleaf-app/index.html`) expose une CSP de référence en `<meta http-equiv>`. En production, **servez-la en en-tête HTTP** (prioritaire sur la balise meta, et seule forme prise en compte pour `frame-ancestors`).

⚠️ **Ce document a recommandé jusqu'au 08/08/2026 une politique PLUS PERMISSIVE que celle qui est livrée**, et il portait deux énoncés faux : une origine `https://unpkg.com` que le document ne charge plus (MapLibre est auto-hébergé), deux domaines Google que rien ne consomme (Google Fonts supprimé), et un `'sha256-…'` présenté comme « le hash du bootstrap inline » **alors qu'`index.html` n'a aucun script inline** — ses `<script>` sont tous externes, et le document le dit lui-même en commentaire. Un guide de durcissement plus laxiste que le produit qu'il durcit se fait suivre à la lettre, et élargit la surface au lieu de la réduire.

Politique recommandée (durcie — `style-src` **sans** `unsafe-inline` : GeoLeaf applique ses styles dynamiques via le CSSOM, non soumis à `style-src`) :

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  style-src 'self';
  img-src 'self' data: blob: https:;
  connect-src 'self' https: wss:;
  font-src 'self' data:;
  worker-src 'self' blob:;
  child-src blob:;
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  frame-ancestors 'self';
  upgrade-insecure-requests;
```

Points d'attention :

- **`style-src` sans `'unsafe-inline'`** : depuis la roadmap sécurité **B.5**, GeoLeaf n'a **plus besoin** de `'unsafe-inline'`. Tous les styles dynamiques sont posés via le **CSSOM** (`element.style.setProperty`, helper `GeoLeaf.Helpers.applyCssText`) — non soumis à `style-src` — ou via des **classes CSS** ; les styles inline résiduels (string-emitters du content-builder, attribut `style` du sprite SVG, `<style>` de la démo) ont été refactorés. Un test e2e gardien (`18-security`) valide **0 violation `style-src`** sous CSP stricte. Conservez `style-src` **sans** `'unsafe-inline'`.
- **`script-src`** : `'self'` seul, sans aucune origine tierce — MapLibre est servi depuis votre propre origine (`vendor/maplibre-gl/`). Aucun hash n'est requis : le document ne porte aucun script inline. `blob:` n'y figure pas : sous MapLibre GL JS v6, le worker du moteur est un module `.mjs` same-origin chargé par son URL, jamais par un `blob:` — cela relève de `worker-src` (présent), avec `child-src` en repli CSP2. Le retrait a été vérifié en navigateur sur les deux variantes livrables, et la valeur est gatée par `APP-09`.
- **`'wasm-unsafe-eval'` non requis** : le plugin `realtime-layer` charge son décodeur GTFS-RT — et sa dépendance `protobufjs`/`long`, dont l'initialisation sonde WebAssembly — par **import dynamique à la première utilisation**. La sonde ne s'exécute donc jamais au boot : sans couche GTFS-RT active, **0 violation**. Conservez `script-src` **sans** `'wasm-unsafe-eval'`. Même avec une couche GTFS-RT, la sonde est rattrapée et le décodage bascule sur un chemin JS pur (fonctionnel sans WebAssembly) ; ne l'ajoutez que si vous voulez supprimer la violation `wasm-eval` purement cosmétique à la première utilisation d'une telle couche — c'est un assouplissement **étroit** (n'autorise que la compilation WebAssembly, **pas** `eval()`/`new Function()`).
- **`frame-ancestors`** : n'a d'effet qu'en **en-tête HTTP** (ignoré en `<meta>`). Voir §3.

### Trusted Types

Si votre page impose `require-trusted-types-for 'script'`, deux politiques sont à nommer dans `trusted-types`, et elles n'ont pas le même propriétaire. Celle du core s'appelle `geoleaf-core` : il la crée lui-même, il suffit de l'autoriser ([SECURITY §1](../../packages/core/docs/SECURITY.md)). **Celle du moteur de carte est la vôtre** : MapLibre démarre son propre worker, et sous Trusted Types l'adresse de ce worker est refusée tant que l'hôte ne lui a pas remis une politique par `setTrustedTypesPolicy(...)`, exporté par `maplibre-gl`, **avant de créer la carte**. GeoLeaf ne le fait pas à votre place : la règle qui dit quelles adresses de script sont admises dans votre page vous revient.

### Mode strict optionnel — resserrer `connect-src` / `img-src`

La politique de référence garde `connect-src 'self' https: wss:` et `img-src 'self' data: blob: https:` **large en `https:` à dessein** (`wss:` sert les couches temps réel et le transport `websocket` ; retirez-le si vous n'en utilisez aucun) : GeoLeaf est piloté par profils, et les origines de tuiles, de données et de photos POI sont déclarées **à l'exécution** — ce sont les VÔTRES, inconnues au build de la bibliothèque. Comme `script-src` reste `'self'` (aucun `'unsafe-inline'`/`'unsafe-eval'`, gaté par `APP-09`), une injection de script est impossible : un `connect-src` large n'est donc **pas** un amplificateur d'XSS, et le resserrer est une **défense en profondeur** (contre l'exfiltration), pas une correction.

Si vous voulez néanmoins restreindre à vos seules origines :

1. **Servez une CSP en en-tête HTTP** énumérant vos origines. Elle **s'intersecte** avec le `<meta>` de la page (les deux s'appliquent, la plus étroite l'emporte — voir le contrat serveur livré avec le déployé), donc la plus étroite des deux vaut :

    ```
    connect-src 'self' https://tuiles.example https://data.example;
    img-src 'self' data: blob: https://tuiles.example https://photos.example;
    ```

    Gardez `data:` (sprites inline) et `blob:` (photo tenue sur l'appareil, affichée avant son envoi). Le plugin `cog` n'en a pas besoin : il remet ses rasters au moteur par un protocole enregistré, sans requête.

2. **Où trouver vos origines** : les champs `url`/`tiles`/`sprite`/`glyphs` de vos basemaps, `url`/`endpoint` de vos couches, `offline.source.url`, plus les hôtes des photos POI de vos données. Une connexion en direct compte aussi : l'`url` passée à `GeoLeaf.Ws.init()`, en `wss://` — et en `https://` de plus avec `socket.io` si vous autorisez les requêtes longues.

3. ⚠️ **Profile-switcher** : si vous livrez plusieurs profils, l'en-tête doit couvrir l'**union** de leurs origines — la CSP est parsée une fois et ne se relâche pas après un changement de profil à l'exécution.

4. **Vérifiez au navigateur** (console + événement `securitypolicyviolation`) qu'aucune violation ne casse tuiles ou données, sur **chaque** profil livré.

---

## 3. En-têtes que SEUL le serveur peut poser

Posez ces trois en-têtes au niveau du serveur web (HTTP, **pas** en `<meta>`) :

```
X-Frame-Options: SAMEORIGIN
Content-Security-Policy: frame-ancestors 'self'
X-Content-Type-Options: nosniff
```

`frame-ancestors` est l'équivalent CSP moderne ; `X-Frame-Options` couvre les navigateurs anciens. **Les deux doivent dire la même règle** : ici « le même site seulement ». Ce guide a écrit jusqu'au 24/12/2026 `X-Frame-Options: DENY` à côté de `frame-ancestors 'self'` — deux règles contraires, dont le navigateur applique l'une ou l'autre selon son âge. Pour interdire tout cadre, écrivez `DENY` **et** `frame-ancestors 'none'`.

Un livrable (`deploy-core`, `deploy-full`) emporte ces en-têtes dans ses recettes (`nginx.conf.example`, `.htaccess`), avec la politique de la page **en en-tête**, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` et `Cross-Origin-Resource-Policy` : sa notice serveur, livrée à côté des recettes, dit pourquoi chacun est là et lequel desserrer quand un autre site lit vos fichiers.

Ces recettes refusent aussi (404) tout chemin qui passe par un nom commençant par un point, sauf `.well-known` : un dossier déposé par `git clone` porte un `.git`, donc tout l'historique. Elles annoncent `charset=utf-8` sur chaque texte. Si vous écrivez la vôtre, vérifiez que `curl -sI https://votre-domaine/.git/HEAD` rend 404 ou 403. ⚠️ Une recette déjà posée sur un serveur ne change pas seule : reprenez celle du nouveau livrable.

`nosniff` empêche le navigateur de deviner un type MIME contre celui que vous déclarez — un fichier servi en `text/plain` mais interprété comme `text/html` ou `application/javascript` est un vecteur d'exécution. Il compte pour votre application **et** pour tout ce que vous servez à côté (uploads, exports, tuiles).

> 🛑 **Ces trois en-têtes ne sont JAMAIS honorés en balise `<meta http-equiv>`.** C'est vrai depuis toujours pour `frame-ancestors`, et c'est **aussi** vrai pour `X-Content-Type-Options` — un point qui se trompe facilement, puisque la syntaxe `<meta http-equiv>` existe et que rien n'avertit. L'application du dépôt a porté un `<meta http-equiv="X-Content-Type-Options">` jusqu'au 08/08/2026 : il n'a jamais rien protégé, et il faisait **croire** le contraire à toute relecture. Une protection qui a l'air posée est pire qu'une protection absente. Le seul contrôle qui vaut est de **regarder la réponse** :
>
> ```bash
> curl -sI https://votre-domaine/ | grep -i "x-content-type-options\|x-frame-options\|content-security-policy"
> ```

**nginx** :

```nginx
add_header X-Frame-Options "SAMEORIGIN" always;
add_header Content-Security-Policy "frame-ancestors 'self'" always;
add_header X-Content-Type-Options "nosniff" always;
```

> ⚠️ **nginx n'hérite pas `add_header`** : dès qu'un bloc (`server`, `location`) déclare son propre `add_header`, il **perd tous ceux du niveau parent**. Répétez les trois en-têtes dans chaque bloc qui en déclare un, ou passez par un fichier inclus. Un oubli sur un seul `location` est un trou complet, et parfaitement silencieux.

**Traefik** (middleware headers) :

```yaml
http:
    middlewares:
        geoleaf-security:
            headers:
                customFrameOptionsValue: "SAMEORIGIN"
                contentTypeNosniff: true
                contentSecurityPolicy: "frame-ancestors 'self'"
```

> La conf de dev du dépôt (`docker/nginx.dev.conf`) pose ces en-têtes sur chaque variante de déploiement — reprenez-les en production. Elle est gardée par **NGINX-01** (`scripts/verify-app-template.cjs`), qui dérive le nombre de vhosts du fichier plutôt que de l'écrire : un vhost ajouté sans en-tête fait rougir.

---

## 4. Intégrité du CDN (SRI)

**GeoLeaf auto-héberge MapLibre depuis le 08/08/2026** : `build-deploy.cjs` le copie dans `vendor/maplibre-gl/` en le résolvant par `require.resolve`, donc la version servie **est** celle qui est installée — il n'y a plus de numéro de version écrit à la main qui puisse diverger du `peerDependencies`. Le document livré ne porte donc **ni `integrity` ni `crossorigin`**, et c'est délibéré : une SRI same-origin ne protège de rien (elle garde contre un tiers qui n'existe plus) et son hash en dur casse à chaque montée de version — c'est un piège à maintenance, pas une garantie.

Si **vous** choisissez de servir MapLibre depuis un CDN, alors oui : posez `integrity` (SRI `sha384`) et `crossorigin="anonymous"`, régénérez le hash à chaque montée de version, et ajoutez l'origine à `script-src`/`style-src`.

---

## 5. Re-validation des fichiers importés côté serveur

Le plugin `file-import` convertit les fichiers (GeoJSON, GPX, KML, KMZ…) **dans le navigateur**. Cette conversion **n'est pas** un contrôle de sécurité serveur : un client malveillant peut poster n'importe quoi à votre API.

Si vous persistez les fichiers importés, **re-validez côté serveur** :

- Taille maximale et type MIME réels (pas seulement l'extension).
- Parsing strict du contenu (rejeter le XML avec entités externes — XXE — pour GPX/KML).
- Décompression bornée pour KMZ (ZIP) : limiter le ratio et la taille décompressée (anti zip-bomb).
- Ré-échappement de toute propriété texte avant un éventuel rendu serveur (voir §6).

---

## 6. Échappement du rendu POI côté serveur

Le cœur échappe le texte POI et valide `href`/`src` **au moment du rendu navigateur**. Si vous **pré-rendez** des POI côté serveur (SSR, génération de pages statiques, export HTML, e-mails), vous quittez ce périmètre : **échappez vous-même** chaque valeur injectée dans du HTML (texte, attributs, URL) avec l'outillage de votre stack serveur.

En particulier, pour tout `href`/`src` provenant d'une propriété POI : n'autorisez que les schémas `https:` (et `data:image/*` si nécessaire) ; rejetez `javascript:`, `vbscript:`, `data:text/html`.

---

## 7. Intégrité des profils non fiables

Si vous stockez ou éditez des profils via un back-office, traitez-les comme des **entrées non fiables** :

- Validez les profils contre le schéma (`npm run validate:profiles`, `npm run verify:config-coverage`).
- Confinez toute opération fichier dérivée d'un chemin issu d'un profil : vérifiez que le chemin résolu reste sous le répertoire cible (prévention du path traversal). Au build, `scripts/build-deploy.cjs` confine les suppressions au dossier du profil, et le compilateur de bundle (`scripts/lib/bundle-profiles.cjs`) refuse de **lire** un chemin — ou un lien — qui en sort : ce qu'il lit est écrit dans un fichier servi. La copie des fichiers refuse tout lien symbolique et tout fichier spécial.
- N'exposez jamais un endpoint qui écrit un fichier à un emplacement dérivé sans normalisation d'une valeur contrôlée par le profil.

### Ce qu'un profil tiers peut décider, et ce qui reste à votre code

Depuis le core 3.32.0, la bibliothèque borne elle-même l'autorité d'un profil. Ce que vous devez en savoir :

- **Clés racine.** Un profil ne pose dans la configuration que les clés d'un profil. L'adresse d'où se chargent les profils (`data`), `debug`, `logging` et `profiles` appartiennent à votre configuration de démarrage : écrites dans un profil, elles sont ignorées et la console les nomme.
- **Fichiers.** Un chemin de `Files`, de `Files.modules`, `bundleFile` ou `searchIndexFile` qui sort du dossier du profil (`..`, chemin absolu, adresse) ou qui porte une contre-oblique ou un caractère de contrôle, en clair ou encodé, n'est pas demandé. Les chemins de **donnée** (`data.url`, styles, sprite) ne sont pas bornés : un profil tiers peut faire charger une donnée depuis l'hôte de son choix — c'est votre `connect-src` qui le limite (§2, mode strict).
- **Sprite.** Le sprite SVG d'un profil n'entre dans la page que nettoyé : éléments et attributs de dessin gardés, le reste retiré. Ses classes, ses attributs `data-` et ses identifiants sont retirés aussi, sauf ceux des `<symbol>` et des éléments que le dessin cite. Un symbole ne peut pas s'appeler `gl-…` ni `geoleaf…`.
- **Taille et délai.** Un fichier de profil (configuration, liste de couches, style, sprite) est abandonné quand l'hôte met plus de 30 secondes à répondre, ou plus de deux minutes à l'envoyer ; il est refusé au-delà de 20 Mio (5 Mio pour un sprite).
- **Adresse d'écriture.** Le `write.endpoint` d'une couche vient du profil. Une adresse portant une requête ou un fragment est refusée. Si votre page écrit, **déclarez dans votre code les origines où elle écrit** :

    ```js
    GeoLeaf.Sync.setWriteOrigins(["https://api.example.org"]);
    ```

    Sans cette liste, toute origine qu'un profil nomme est acceptée — la console le dit à la première écriture hors de l'origine de la page. Avec elle, une couche dont l'adresse est ailleurs n'est pas inscriptible. L'origine de la page est toujours admise. Depuis le core 3.33.0, la même liste vaut pour l'envoi des photos (`uploadEndpoint` d'un champ : la photo reste sur l'appareil) et pour le rendu serveur de l'impression (`modules.print.serverEndpoint`, ce qu'il reçoit est listé plus bas). Elle vaut aussi pour l'écriture directe de l'éditeur (`modules.editor.api.baseUrl`) et pour le partage de position en `http` (`modules.position-share.endpoint`).

    ⚠️ Ces envois ne suivent pas une redirection, même vers votre propre origine (barre finale ajoutée, `307`, `308`) : l'écriture directe, l'impression et le partage échouent, et le connector refuse la connexion. Une saisie en file et une photo la refusent aussi **dès que vous avez posé la liste d'origines** : l'adresse nommée par la redirection n'a été jugée par personne. Sans liste, elles la suivent. Déclarez l'adresse finale.

- **Secret et adresse.** Un secret écrit dans votre configuration (`authHeader`, `serverHeaders`, `token`…) n'est pas transmis si le profil change l'adresse qui l'accompagne ; la console nomme la clé retirée, jamais sa valeur. Seule l'adresse d'un service compte (`url`, `endpoint`, `host`…), pas une adresse affichée (`logoUrl`, `helpUrl`…). Chaque profil est fusionné sur ce que votre code a écrit, jamais sur le profil précédent. Écrivez les deux au même endroit, dans votre code.

    🛑 **Un secret ne s'écrit jamais dans un profil**, ni dans un autre fichier servi : tout visiteur peut le lire, `geoleaf.config.json` compris. Un jeton par utilisateur vient du connector, qui le joint aux requêtes placées sous sa `baseUrl`. Une valeur obtenue de votre serveur à l'exécution se pose dans le hook `beforeBoot`, avec son adresse :

    ```js
    GeoLeaf.boot({
        beforeBoot: async () => {
            const session = await openSession(); // votre code
            GeoLeaf.Config.set("modules.editor.api.baseUrl", "https://api.example.org");
            GeoLeaf.Config.set("modules.editor.api.authHeader", session.header);
        },
    });
    ```

    Ce que le navigateur envoie, l'utilisateur de la page peut le lire : donnez une valeur courte et propre à lui, jamais la clé de votre service.

- **Clé de moteur.** Une clé de routage ou d'isochrone ne s'écrit jamais dans un profil. Donnez-la par `configure({ endpoint, query })`, **avec son adresse** : une `query` seule est refusée, elle partirait vers l'adresse que nomme le profil.
- **Partage de position.** Avec `mode: "auto"`, le badge « partage en cours » s'affiche quoi que dise le profil ; seul votre code peut l'éteindre (`GeoLeaf.PositionShare.configure({ showBadge: false })`), et vous devez alors montrer l'état vous-même. L'adresse du transport `http` doit être en `https://`.

    🛑 `enabled: false` dans votre configuration ne suffit pas à l'interdire : un profil peut le rallumer. `GeoLeaf.PositionShare.configure({ autoStart: false })` interdit tout départ sans geste de l'utilisateur. Avec `transport: "websocket"`, le canal reste choisi par le profil : c'est votre serveur qui dit sur quels canaux un utilisateur publie.

- **Temps réel.** Un flux qui porte un identifiant passe par `wss://` (ou `https://`) : en clair, `GeoLeaf.Ws.init()` le refuse, sauf vers la machine elle-même. Les jokers d'un canal écrit dans un profil (`+`, `#`, `$share/`) sont refusés tant que votre code ne les admet pas par `allowProfileWildcards: true`.

### Ce qui part de la page à cause d'un profil ou d'une donnée

- **Adresses tapées et positions.** Le moteur d'itinéraire, d'isochrone ou de géocodage que nomme un profil reçoit ce que l'utilisateur saisit : texte cherché, départ, arrivée, étapes, et sa position quand il la prend pour départ. Un profil tiers choisit donc qui les reçoit. Limitez `connect-src` aux services que vous avez choisis ([Données et tiers](DONNEES_ET_TIERS.md) liste ceux par défaut).
- **Images d'une donnée.** L'image qu'une entité nomme est demandée en `GET` dès l'ouverture de sa fiche. Une adresse **relative** est acceptée, c'est un usage courant : la requête part alors vers votre origine, avec les cookies de session. Une donnée tierce peut ainsi faire appeler n'importe quelle adresse `GET` de votre serveur. 🛑 **Aucune action ne doit répondre à un `GET`** (déconnexion, suppression, validation) : réservez-les à `POST`, avec un jeton anti-CSRF.
- **Impression par le serveur.** Quand `modules.print.serverEndpoint` est déclaré et que le navigateur ne peut pas lire l'image de la carte, ce serveur reçoit :
    - le style entier : couches, adresses du sprite, des polices et de chaque source, avec la clé que porte une adresse de tuiles ;
    - **toutes les entités des sources GeoJSON tenues par la carte, avec tous leurs attributs**, hors de l'emprise imprimée et masquées comprises, ainsi que ce que l'utilisateur a dessiné, mesuré ou importé ;
    - le centre, le zoom et l'emprise, le format, l'orientation, la résolution et les marges, le titre, la description et les options de composition ;
    - les en-têtes de `serverHeaders`.

    Les tuiles ne sont pas envoyées, ni une source GeoJSON donnée par son adresse : leur adresse l'est.

---

## 8. Appareil partagé

Une tablette de terrain passe de main en main. Ce que GeoLeaf garde sur l'appareil n'est pas chiffré ([SECURITY §8](../../packages/core/docs/SECURITY.md)) : ce qui suit dit ce qui reste d'un utilisateur pour le suivant, et ce que votre code doit faire.

**Ce que le produit fait seul (core 3.32.0, connector 1.8.0)**

- **La déconnexion atteint tous les onglets.** `GeoLeaf.Connector.logout()` efface le jeton et prévient les autres onglets de l'application, qui abandonnent leur copie ; un renouvellement en cours ailleurs ne réécrit pas la session fermée. ⚠️ Un onglet gelé par le navigateur garde son jeton en mémoire jusqu'à son échéance, sans pouvoir le renouveler : gardez des jetons d'accès courts.
- **Une saisie part sous la session qui l'a faite.** Une saisie hors ligne d'une couche `write.auth: "bearer"` est estampillée de qui tient la session. Si quelqu'un d'autre se connecte avant qu'elle soit envoyée, elle **attend** : elle ne part pas sous son jeton, et votre serveur ne l'enregistre pas à son nom. ⚠️ Cela vaut quand le détenteur peut être nommé — le connector le fait en mode `auth.endpoint`, par une empreinte de l'identifiant saisi, jamais l'identifiant. En mode `getToken`, votre lecteur de session (`GeoLeaf.Sync.registerSessionReader`) doit rendre un `subject`, sans quoi rien n'est retenu. Une couche qui ne déclare pas `"bearer"` n'est pas concernée.
- **Une photo suit la règle de sa saisie** : sur une couche `"bearer"`, elle part sous la session qui l'a prise et attend sans session ; ailleurs elle part. Un lecteur de session qui ne nomme personne ne retient ni l'une ni l'autre. Une photo gardée par une version antérieure part sous la session ouverte.
- **Deux personnes ne se mélangent pas sur un objet.** Tant que la saisie d'une personne est retenue pour sa session, celle d'une autre sur le même objet est refusée, avec un message. Elle se refait une fois la première partie, ou abandonnée : le volet hors ligne et la liste de l'éditeur le proposent, sous une confirmation qui dit que c'est le travail de quelqu'un d'autre. Une saisie **mise de côté** ne bloque personne : la nouvelle est gardée à côté, et chacune part avec les valeurs de son auteur.
- ⚠️ **Sans session ouverte, personne ne peut être distingué.** Une modification faite alors rejoint la saisie qui attend déjà, quel qu'en soit l'auteur, et part sous le nom de ce dernier. C'est voulu : hors réseau, une session expirée est presque toujours celle de la même personne, et refuser arrêterait le travail de terrain. Si l'appareil change de main, rendez-le par `forgetDevice()` (ci-dessous).
- **Ce que le serveur retire quitte le cache.** Un fichier auquel le serveur répond 403, 404 ou 410 est effacé du cache du service worker. Un 401 n'efface rien : il dit que la session est fermée, l'état ordinaire d'un appareil qui revient du terrain. La copie est servie une dernière fois, pendant que la vérification se fait.
- **Une photo part sans ses métadonnées** : position, date, appareil et certificats de contenu (C2PA) sont retirés, sur l'appareil comme à l'envoi, sauf `keepMetadata: true` sur le champ.
- **Ce que l'utilisateur tape ne reste pas en cache.** Les recherches d'adresse, les itinéraires et les isochrones partent en `no-store` : le service worker ne les garde pas.
- **Le service worker ne garde pas une réponse portée par les cookies.** Son cache d'exécution refuse une réponse à une requête qui porte un en-tête `Authorization` ou `credentials: "include"`, une réponse marquée `private` ou `no-store`, et une réponse de l'origine de la page demandée avec les cookies de cette origine. Il tient 200 entrées au plus. Marquez tout de même `private` les réponses d'un serveur qui authentifie par cookie : c'est la seule règle qui vaille aussi pour les caches que vous ne contrôlez pas.
- **Le journal est rédigé à l'écriture**, console comprise. ⚠️ Un objet passé au journal arrive tel quel dans la console : ne journalisez pas un objet qui porte un secret.

**Ce que votre code doit faire : rendre l'appareil**

`logout()` ferme la session et n'efface rien d'autre : les données préparées, les saisies et les photos restent. ⚠️ **La saisie interrompue de l'éditeur aussi** : après un `logout()` seul, l'utilisateur suivant se la voit proposer dans le même onglet, avec sa position et ses valeurs. `forgetDevice()` l'efface. Pour rendre un appareil, appelez :

```js
const report = await GeoLeaf.Storage.forgetDevice();
if (!report.forgotten) {
    // Des saisies ou des photos n'ont jamais été envoyées : `report.unsent` et
    // `report.unsentImages` les comptent (`null` : illisible).
    // Les envoyer d'abord, ou les abandonner en connaissance de cause :
    // await GeoLeaf.Storage.forgetDevice({ discardUnsent: true });
}
```

- 🛑 **Il refuse tant que des saisies ou des photos attendent.** Ce qu'aucun serveur n'a reçu n'existe nulle part ailleurs. ⚠️ Une photo prise dans un champ sans `uploadEndpoint` n'est jamais envoyée : elle compte toujours. Une photo que plus rien ne cite (ni entité, ni saisie, ni brouillon) ne compte pas. `discardUnsent: true` est une décision à faire confirmer à l'utilisateur, pas un défaut.
- **Ce qu'il efface** : la base hors ligne (entités, file, conflits, photos locales, données préparées), les caches de tuiles, de profil et d'exécution, les choix d'affichage, l'enregistrement du journal, et la part de chaque greffon inscrit — le connector ferme sa session et efface toutes celles que l'appareil gardait, `position-share` arrête le partage et efface son identifiant, `measure` efface les mesures de tous les profils, `studio` efface son brouillon et ses fichiers, `elevation-profile` efface les tuiles d'altitude gardées, `guided-tour` oublie la réponse à sa question et les chapitres suivis, `editor` efface la saisie interrompue qu'il garde pour la session.
- **Ce qu'il n'efface pas** : la coquille de l'application et l'enregistrement du service worker (la page s'ouvre encore hors réseau) ; ce que votre page a stocké elle-même ; les données d'un greffon qui n'a pas inscrit d'étape. Un greffon à vous inscrit la sienne par `GeoLeaf.Storage.registerForgetStep(id, step)`.
- **Le compte rendu** nomme ce qui a été fait (`erased`) et ce qui a échoué (`failed`) : une part en échec n'arrête pas les autres, et l'appel ne lève jamais. Un effacement que le navigateur refuse y figure, comme un greffon attendu qui n'a pas inscrit d'étape. Lisez `failed` avant d'annoncer que l'appareil est propre.
- **Rechargez la page ensuite** : les vues déjà dessinées montrent encore ce qu'elles avaient chargé.

⚠️ **Ce que cela ne remplace pas.** Un appareil perdu ne se déconnecte pas lui-même : sa session se ferme sur votre serveur. Et un appareil non chiffré se lit sans passer par l'application.

---

## 9. Checklist de déploiement

- [ ] CSP servie en **en-tête HTTP**, `style-src` sans `unsafe-inline`, `script-src 'self'` **sans hash** — le document ne porte aucun script inline, ses `<script>` sont tous externes.
- [ ] `X-Frame-Options: SAMEORIGIN` + `frame-ancestors 'self'` (une seule règle de cadre, dite deux fois) + `X-Content-Type-Options: nosniff` en en-tête HTTP — **vérifiés sur la réponse** (`curl -sI`), pas dans la conf : c'est la conf qui ment quand un bloc redéclare `add_header`.
- [ ] SRI (`integrity` + `crossorigin`) posé **si et seulement si** vous servez MapLibre depuis un CDN tiers ; hash régénéré à chaque montée de version. Sans objet sur le déployé standard, qui l'auto-héberge.
- [ ] Uploads re-validés côté serveur (taille, type réel, parsing strict, anti zip-bomb).
- [ ] Échappement explicite de tout rendu POI côté serveur.
- [ ] Profils validés contre le schéma ; opérations fichier confinées au répertoire cible.
- [ ] Aucun secret dans un profil ni dans un fichier servi ; un secret et son adresse posés ensemble par votre code.
- [ ] Aucune action de votre serveur ne répond à un `GET`.
- [ ] Moteurs d'itinéraire et de géocodage choisis par vous, et rendus à l'utilisateur dans votre information sur les données : ils reçoivent ses adresses et ses positions.
- [ ] Si l'impression passe par un serveur : ce serveur est habilité à recevoir toutes les entités de la carte, avec leurs attributs.
- [ ] Adresses d'écriture, d'authentification, d'impression et de partage déclarées **finales**, sans redirection.
- [ ] Partage de position : `configure({ autoStart: false })` si rien ne doit partir sans geste.
- [ ] Temps réel avec identifiant : `wss://` ; jokers de canal admis seulement si les profils sont les vôtres.
- [ ] Si la page écrit : origines déclarées par `GeoLeaf.Sync.setWriteOrigins` (elles valent aussi pour les photos, l'impression et le partage de position), et `connect-src` resserré si vous chargez des profils que vous n'avez pas écrits.
- [ ] Si l'appareil change de main : `GeoLeaf.Storage.forgetDevice()` appelé par votre geste de fin de service, son refus (`forgotten: false`) et son `failed` lus ; en mode `getToken`, un `subject` rendu par votre lecteur de session.
- [ ] `npm audit` exécuté sur l'arbre livré ; vulnérabilités résiduelles documentées (le runtime livré ne dépend pas du tooling de dev — vitepress/nyc/esbuild).
- [ ] `og:image` **préfixé de l'origine de déploiement** — la spécification Open Graph exige une URL absolue, et une URL relative n'est résolue par aucun robot d'aperçu (Slack, WhatsApp, LinkedIn). C'est un défaut d'aperçu, pas de sécurité, mais il se règle au même moment que le reste de l'en-tête.

⚠️ **La dernière puce a été ajoutée le 08/08/2026 parce qu'`index.html` la citait déjà.** Son commentaire (`apps/geoleaf-app/index.html`, bloc Open Graph) renvoyait l'intégrateur à « la checklist du guide de sécurité » pour cette instruction — qui ne s'y trouvait pas. Un renvoi vers un item inexistant est pire qu'une consigne absente : il envoie chercher, et la relecture conclut que l'instruction n'existe plus.

🛑 **Et la première puce a demandé « `script-src` avec le hash du bootstrap » jusqu'au 08/08/2026**, alors que le §2 de ce même document réfute ce hash à deux endroits (`:38` et le point d'attention `script-src`). Le commit de clôture a réécrit l'item **immédiatement suivant** — celui sur la SRI — et sauté celui-là : l'édition a procédé item par item, donc corriger un seul item ne prouve rien sur ses voisins.
