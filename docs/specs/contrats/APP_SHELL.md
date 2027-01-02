# GeoLeaf-JS — Contrat du shell applicatif

**Source de vérité :** `apps/geoleaf-app/` (`index.html`, `init.js`, `boot-guard.js`)
**Gardé par :** `scripts/verify-app-template.cjs` (APP-01…APP-14), `scripts/build-deploy.cjs`
**Écrit le :** 09/08/2026

📌 **Ancrage des chemins.** Un chemin cité sans racine se lit depuis `apps/geoleaf-app/` — la
source de vérité ci-dessus. Un chemin qui commence par `packages/`, `scripts/`, `profiles/`,
`docs/` ou `deploy/` est relatif à la **racine du dépôt**.

> `apps/geoleaf-app/` est l'**application déployable** et la source unique des variantes de
> `deploy/`. Elle n'avait aucune fiche : son raisonnement de conception vivait dans les
> commentaires de ses deux fichiers, qui partent verbatim chez le client. Cette fiche est le
> domicile de ce raisonnement ; les fichiers sources n'en gardent qu'une ligne par décision.

---

## Ce que produit `build-deploy.cjs`

Quatre variantes, dont **deux seulement sont livrables** :

| Variante          | Livrable | `offline-ui` | `cog` | `editor` | `studio` | bootstrap de poste |
| ----------------- | -------- | ------------ | ----- | -------- | -------- | ------------------ |
| `deploy-core`     | ✅       | ✗            | ✗     | ✗        | ✗        | ✗                  |
| `deploy-full`     | ✅       | ✓            | ✓     | ✓        | ✗        | ✗                  |
| `deploy-local`    | ✗        | ✓            | ✓     | ✓        | ✓        | ✓                  |
| `deploy-coverage` | ✗        | ✗            | ✗     | ✗        | ✗        | ✗                  |

Les colonnes ne nomment que les greffons de la matrice : ceux dont le descripteur
`package.json#geoleaf` porte un `includeFlag`. Tous les autres partent dans **chaque** variante —
la flotte est découverte, jamais listée, et un greffon neuf la rejoint sans retouche du script.
`deploy-local` porte par construction l'ensemble de `deploy-full` : le bootstrap et `studio` l'en
distinguent. Le nombre de greffons ne s'écrit pas, il se mesure sur l'arbre bâti :
`ls deploy/<variante>/dist/ | grep -c '\.plugin\.js$'`.

`deploy-coverage` est produite par `scripts/build-deploy-coverage.cjs`, copie de `deploy-core` que
ce script déclare non livrable.
⚠️ Ne jamais renommer `deploy/deploy-coverage/` — le nom est verrouillé par des littéraux du
dépôt **et** par un vhost nginx hors dépôt, donc invisible à toute gate.

### Ce qu'une variante livrable emporte EN PLUS de l'application (09/08/2026)

| Fichier              | Contenu                                                                                                                | Gate                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `SERVEUR.md`         | Le contrat serveur : une exigence par section, avec **le symptôme exact** si elle manque et la commande qui le vérifie | `SC-01`                            |
| `nginx.conf.example` | Recette nginx : un bloc `types` et `gzip_static` pour le niveau `http`, puis deux blocs `server`                       | `SC-01`, `SC-02`, `SC-11`, `SC-12` |
| `.htaccess`          | Équivalent Apache, **actif tout seul** si `AllowOverride` le permet                                                    | `SC-01`, `SC-02`, `SC-11`, `SC-12` |

Émis à l'étape **9b** de `scripts/build-deploy.cjs` depuis `scripts/lib/server-contract.cjs` (un seul
corpus), gardés par `scripts/verify-deploy-server-contract.cjs`, câblé des **deux** côtés de la CI.

**Ce que les recettes refusent.** Un 404 pour tout chemin qui passe par un nom en point sauf
`.well-known`, pour `SERVEUR.md` et pour `nginx.conf.example` (`SC-11`) ; chaque texte part avec son jeu
de caractères (`SC-12`). `scripts/probe-server-recipes.cjs` le relit sur de vrais serveurs.

**Les recettes s'éprouvent dans un navigateur.** `scripts/probe-server-recipes-browser.mjs` sert
`deploy-full` par un nginx et un Apache jetables configurés par les deux recettes livrées, en HTTPS,
à la racine et sous un chemin. Elle vérifie dans Chromium que la carte démarre sans refus de
politique, que chaque réponse porte ses en-têtes, son type et son jumeau compressé, qu'un autre site
ne peut ni encadrer la page ni en charger les fichiers, que le service worker prend la page, puis,
serveur **arrêté**, que la carte redémarre. `scripts/probe-server-recipes.cjs` juge les mêmes
recettes sans navigateur, redirection derrière un mandataire comprise. Les deux demandent Docker :
elles se lancent à la main, pas en CI.

**Le cache s'accorde par DOSSIER, pas par extension.** Un an, `immutable`, pour `dist/` seul — le
seul dossier dont chaque fichier est nommé par son contenu ou demandé avec son jeton. Le moteur
(`vendor/`) est revalidé à chaque visite, les icônes (`icons/`) tenues une journée, les données de
profil une heure, sprites compris : ces trois familles gardent leur nom d'une version à l'autre, et
rien ne peut les invalider. La table (`SERVEUR.md` §8) partage ses valeurs avec `declaredCacheControl()`,
et la gate tient les deux recettes à cette fonction, fichier servi par fichier servi. Dans `dist/`, l'année
ne vaut que pour les scripts, feuilles, polices et images ; un fichier d'une autre extension part sans
`Cache-Control`.

🛑 **Le motif, parce qu'il se reproduira ailleurs.** Le 09/08/2026, un `deploy-full` copié tel quel
sur un serveur nginx de production a rendu un spinner infini : la table `mime.types` de nginx ne
connaît que `js`, les `.mjs` du moteur MapLibre partaient en `application/octet-stream`, et le
navigateur refuse d'exécuter un module sous ce type. **Le dépôt SAVAIT** — `docker/nginx.dev.conf`
porte la directive sous « SANS CETTE LIGNE, RIEN NE BOOTE », et admet dans la foulée : « ⚠️ Cette
contrainte VIT HORS DU DÉPÔT pour l'intégrateur — aucune gate ne peut la voir chez lui ».

Ce n'était donc **pas un trou de connaissance mais de DIFFUSION** : le fait était écrit, dans un
fichier de développement qui ne part pas avec le dossier. Le correctif n'est pas de mieux
documenter, c'est de faire **voyager** la recette avec l'artefact qu'elle concerne.

⚠️ Aucun des trois n'entre dans l'allowlist de pré-compression — pas de jumeau `.gz`/`.br`, et
c'est voulu : ils sont lus une fois, par un humain, avant que quoi que ce soit ne soit servi.

### Ce qu'une variante livrable N'emporte PAS

Le **backend de preuve** — l'hôte déclaré dans `DEV_BACKEND_HOSTS` (`scripts/lib/dev-backend.cjs`),
monté par `docker-compose.dev.yml` et résolu par le seul fichier `hosts` du poste. ⚠️ **Le nom de
cet hôte n'est pas écrit ici, et c'est délibéré** : cette fiche part dans le dépôt public, et
`scripts/lib/dev-backend.cjs` est la source unique — l'y recopier créerait une seconde liste qui divergerait,
et ferait de surcroît nommer une infrastructure de développement dans un document publié. Ses
liaisons — `offline.source`, `write.endpoint`,
`options.uploadEndpoint` de la couche de preuve — sont retirées à l'étape **9a**, par
`scripts/lib/dev-backend.cjs`, et l'absence est gardée par `DNS-05`.

- **Le discriminant est `includeDevConnector`**, le même que pour le jeton : la liaison et le
  jeton sont les deux moitiés d'une même chose, on n'écrit pas sur ce backend sans le second.
- **La règle nomme les hôtes de dev, jamais une allowlist de fournisseurs.** Une allowlist
  supprimerait en silence le backend de production d'un profil client — faux positif invisible
  jusqu'à l'exploitation. Un hôte de dev oublié, lui, se voit au premier essai.
- **L'affichage n'est pas touché** : la couche garde son `data.file` local. Seuls le rapatriement
  et l'écriture deviennent inertes, et `write.enabled` passe à `false` — jamais un `true` sans
  cible, qui promettrait une écriture impossible et ferait perdre sa saisie à l'utilisateur.
- **Porte de sortie**, pour éprouver le cycle hors-ligne complet sur `deploy-full` :
  `GEOLEAF_BACKEND_BASE_URL=https://<votre-backend> npm run build:deploy` — la recette vaut pour
  n'importe quel hôte, et c'est pourquoi elle n'en nomme aucun. Éprouvée de bout en bout le jour de
  sa pose, et de nouveau le 20/09/2026 : sans elle, `e2e/30-sync-cycle.spec.ts` et
  `e2e/31-delta-contract.spec.ts` sautent **avec un motif nommé** ; avec elle, ils passent. Le
  décompte se mesure, il ne se recopie pas —
  `E2E_TARGET=nginx npx playwright test e2e/30-sync-cycle.spec.ts e2e/31-delta-contract.spec.ts`.
  ⚠️ Ce paragraphe a porté « repasse 9/9 » jusqu'au 20/09/2026, pour un fichier qui en compte dix. ⚠️ Ne **jamais** faire dépendre ce défaut d'un fichier présent sur la machine
  qui construit : ce serait un livrable dont le contenu varie selon qui lance le build.

---

## Le voile `#gl-loader` — surface de chargement, et d'échec

`index.html` déclare `<div id="gl-loader"></div>`, et `packages/core/src/css/geoleaf-loader.css` le
dessine plein écran. Trois chemins du core le touchent, et eux seuls :

- **la révélation** (`packages/core/src/app/init-reveal.ts`) le masque quand l'application est
  prête ;
- **l'abandon du démarrage** (`packages/core/src/app/boot-core.ts`) le masque aussi : un hook
  `beforeBoot` qui rejette, ou une carte détruite par l'hôte pendant le démarrage, émet
  `geoleaf:boot:aborted` et rend la page à l'hôte (`hideBootVeil`). Chaque démarrage remet en place
  le voile que le core avait masqué (`showBootVeil`) ;
- **l'échec du démarrage** (`packages/core/src/app/boot-failure-screen.ts`) le transforme en écran
  d'échec — Recharger, un diagnostic à copier ou télécharger, et « Continuer quand même » quand des
  ressources déclarées du profil manquent, ou qu'un module hors de la chaîne d'interface a échoué,
  alors qu'une carte peut s'afficher.

Ces trois chemins supposent que la bibliothèque est là. Quand elle ne l'est pas — un fichier absent
du serveur, un morceau du bundle refusé, `init.js` muet —, `apps/geoleaf-app/boot-guard.js` parle à
sa place : script classique, chargé avant tout module et qui n'importe rien. Il affiche dans le
voile un message et « Recharger », dans la langue demandée (`?lang=`, choix gardé, puis celle de la
page), dès que la page a fini de charger si un script a manqué, sinon après 20 s sans qu'aucun fichier
n'arrive : une ligne lente n'est pas une panne. Sa balise n'est pas `async` : exécutée après
l'échec qu'elle guette, elle ne l'entendrait pas (WebKit). `init.js` pose
`data-gl-boot="started"` sur le voile juste après `GeoLeaf.boot()` : la garde se retire alors, et
retire son message si le démarrage arrive en retard. Les deux gestes sont liés, `APP-14` le vérifie.

🛑 **Ne jamais renommer l'id.** Il est écrit dans `init-reveal.ts`, dans `boot-failure-screen.ts` et dans la feuille de style ; un
id renommé ne casse rien au build — le spinner tourne, et un démarrage en échec redevient muet.

Une application qui dessine sa propre interface d'échec annule `geoleaf:boot:failed` — et, pour
l'écran d'attention, `geoleaf:profile:failed` et `geoleaf:module:failed` — par `preventDefault()` ;
une page sans voile ne reçoit jamais de DOM du core. Détail et table des
raisons : [`INITIALIZATION_FLOW.md`](INITIALIZATION_FLOW.md) §Gestion d'erreurs.

---

## Les marqueurs fonctionnels — à garder au caractère près

`scripts/build-deploy.cjs` patche ces deux fichiers par regex `/gm` **sans** `/s` côté HTML, et par
`indexOf` côté JS. Un marqueur supprimé ou reformaté **ne casse pas le build : il cesse
silencieusement de matcher**. C'est la classe de faux vert que tout ce dispositif existe pour
empêcher.

| Fichier      | Marqueur                                         | Gate                           | Exigence                                                    |
| ------------ | ------------------------------------------------ | ------------------------------ | ----------------------------------------------------------- |
| `index.html` | `<!-- __GEOLEAF_MODULEPRELOAD__ -->`             | APP-08                         | présent **et sur UNE ligne**                                |
| `index.html` | `<!-- Optional plugins — variant-gated: … -->`   | APP-04                         | présent **et sur UNE ligne**                                |
| `index.html` | `GEOLEAF-DEPLOY:DEV-CONNECTOR ─── START` / `END` | APP-11                         | la **paire** présente                                       |
| `index.html` | balise `<script src="connector.local.js">`       | APP-11                         | **sur UNE ligne**                                           |
| `init.js`    | `GEOLEAF-DEPLOY:GATED-BLOCK editor` START/END    | APP-07 + `stripGatedInitBlock` | la **paire** présente                                       |
| `init.js`    | `GEOLEAF-DEPLOY:GATED-BLOCK cog` START/END       | APP-07 + `stripGatedInitBlock` | la **paire** présente                                       |
| `init.js`    | `GEOLEAF-DEPLOY:GATED-BLOCK studio` START/END    | APP-07 + `stripGatedInitBlock` | la **paire** présente                                       |
| `init.js`    | `// __GEOLEAF_WORKER_URL__`                      | APP-13 + `stampInitScript`     | **une fois**, seule sur sa ligne, **avant** `GeoLeaf.boot(` |
| `init.js`    | `// __GEOLEAF_APP_LANGS__`                       | APP-14 + `stampAppLangs`       | **une fois**, seule sur sa ligne, **avant** `GeoLeaf.boot(` |

Les deux gardes se complètent et aucune ne peut sortir verte en ne contrôlant plus rien :
`stripGatedInitBlock` **jette** quand il ne trouve pas une paire, et APP-07 tient la direction
inverse — une référence à un bundle gaté posée **hors** des marqueurs fait rougir.

⚠️ **APP-06 cherche les spécificateurs d'import par expression régulière sur le TEXTE BRUT**,
sans distinguer code et commentaire. Ne jamais écrire un appel d'import en toutes lettres dans
un commentaire d'`init.js` : la gate rougira, et elle aura raison — un commentaire n'est pas
une exemption.

---

## Les mots de la page — évitement, titre, langue

La page doit à l'utilisateur au clavier et au lecteur d'écran ce qu'aucun composant ne peut lui
donner, parce que c'est la **page** : un lien d'évitement, un titre, un titre de niveau 1 et un
repère principal nommé. `index.html` les porte ; un intégrateur qui monte la carte dans sa propre
page les écrit dans la sienne.

La page ne porte aucun bouton ni aucun conteneur de l'interface : le core la bâtit autour de `<main class="gl-main">`,
dans son élément parent (`.gl-page`), et n'attend d'elle que la carte.

| Élément                                           | Où                         | Valeur initiale (`index.html`) | Valeur servie                                          |
| ------------------------------------------------- | -------------------------- | ------------------------------ | ------------------------------------------------------ |
| Lien d'évitement `.gl-skip-link` → `#geoleaf-map` | premier élément du `body`  | « Aller à la carte »           | traduit par `init.js` (`app.skip_to_map`, six langues) |
| `<h1 id="gl-app-title" class="gl-sr-only">`       | premier enfant de `<main>` | « GeoLeaf »                    | titre du profil (`displayLabel`, sinon `label`)        |
| `<main aria-labelledby="gl-app-title">`           | —                          | nommé par le `<h1>`            | idem                                                   |
| `<title>`                                         | `<head>`                   | « GeoLeaf »                    | « <titre du profil> — GeoLeaf »                        |

- **Les valeurs initiales sont en français**, comme `<html lang="fr">` : elles tiennent la fenêtre
  de démarrage, JavaScript absent compris. `init.js` les remplace à `geoleaf:app:ready`, une fois
  la langue et le profil résolus ; changer de langue recharge la page (`packages/core/src/capabilities/language-switcher/language-switch.ts`).
- **Le titre se lit comme le nom du canevas de la carte** (`packages/core/src/adapters/maplibre/maplibre-locale.ts` → `_profileTitle`) :
  la page et la carte nomment la même chose.
- `#geoleaf-map` porte `tabindex="-1"` : c'est la cible du lien d'évitement, qui doit pouvoir
  recevoir le focus sans entrer dans l'ordre de tabulation.
- Le style (`.gl-skip-link`, `.gl-sr-only`) est celui du core (`packages/core/src/css/geoleaf-a11y.css`), à la
  disposition de toute page hôte.
- Gardé par `e2e/117-app-shell.spec.ts`.

---

## Politique de sécurité du contenu

La CSP d'`index.html` est validée pour **MapLibre GL JS v6**, sans `unsafe-eval` et sans aucune
origine tierce : le moteur est auto-hébergé et il n'y a plus de police web.

**Pourquoi `worker-src` et non `script-src blob:`** — tranché en navigateur, pas par
raisonnement. Sous MapLibre 6, le worker est chargé par `new Worker(url, {type:"module"})` sur
un `.mjs` same-origin : `page.workers()` liste bien `maplibre-gl-worker.mjs` chargé par son URL,
jamais un `blob:`. Cela relève de `worker-src` (conservé), avec `child-src` en repli CSP2. Le
code du moteur garde un repli `Blob → Worker` qui n'est emprunté sur aucun chemin mesuré ; s'il
le devenait, c'est `worker-src blob:` qui le couvrirait.

⚠️ **APP-09 compare une DÉCLARATION, pas un comportement.** Elle confronte la politique à
`EXPECTED_CSP` dans les deux sens et interdit `'unsafe-eval'`, `'unsafe-inline'` et `*` par une
seconde couche que la mise à jour de la constante ne lève pas. Toute modification se vérifie
**aussi** à la main, console ouverte, sur les deux variantes livrables.

**`X-Content-Type-Options` n'a pas sa place en `<meta>`.** Aucun navigateur ne l'honore hors
en-tête de réponse HTTP ; la balise ne produisait qu'une fausse assurance, ce qui est pire
qu'une absence. Le serveur le pose (`docker/nginx.dev.conf`), gardé par NGINX-01. En revanche
`<meta name="referrer">` **est** valide en balise — ne pas le retirer en croyant appliquer la
même leçon.

---

## MapLibre : auto-hébergement et ordre d'exécution

`scripts/build-deploy.cjs` copie le moteur depuis `node_modules` via `require.resolve`, donc **la
version servie est celle qui est installée** — aucun numéro écrit à la main ne peut diverger du
peerDep.

**Pas de SRI** : un hash ne protège que d'un tiers, qui n'existe plus en same-origin, et il
casserait à chaque montée de version.

`vendor/maplibre-gl/global.mjs` est un **shim de deux lignes** émis par le build : la v6 est
ESM-only et ne publie plus le global `maplibregl`, que l'adaptateur et plusieurs plugins lisent
pourtant. Il l'importe et le repose.

⚠️ **L'ordre ne tient plus à `defer` mais à la spécification HTML** : deux `<script
type="module">` non-`async` du même document s'exécutent dans l'ordre du document. Ajouter un
`async` sur l'une des deux balises casserait la garantie, et silencieusement. Gardé par APP-10.

---

## Le partage eager / lazy

**Un plugin paresseux n'exécute rien tant qu'il n'est pas chargé — y compris ses
`addEventListener`.** C'est ce fait, et non une préférence de performance, qui décide la forme
du bloc d'enregistrement d'`init.js` : chaque entrée doit nommer **ce qui la charge**.

`offline-ui` reste **eager**, et ce n'est pas un oubli : son `wireEngineSignals()` remonte
`QuotaExceededError` et l'éviction de cache jusqu'à l'utilisateur. Chargé paresseusement,
l'écouteur n'existerait jamais et l'avertissement ne partirait pas — une régression silencieuse
qui ne coûte pas du temps mais des **données de terrain non synchronisées**.

`routing` reste **eager** lui aussi, pour une garde et non pour la performance : son point d'entrée
est un widget `action` de feature-info dont la visibilité ne lit que `GeoLeaf.plugins.isLoaded()`.
Paresseux, il masquerait son propre point d'entrée, et rien ne déclencherait jamais le chargement
qui le révèle (commentaire de sa balise dans `index.html`). `elevation-profile` l'est pour la même raison :
son bouton est un widget de fiche, et le calcul comme le volet ne se chargent qu'au premier profil demandé.

`guided-tour` l'est parce qu'il pose sa question à la première visite, avant tout clic. Seules cette lecture et sa ligne
des réglages se chargent là ; la visite et ses textes attendent que quelqu'un la suive.

Tout le reste est paresseux, en cinq familles de déclencheur ; un plugin peut relever de deux :

| Famille             | Plugins                                                                                                        | Ce qui les charge                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| API pure            | `cog`, `file-import`, `websocket`                                                                              | `plugins.load(id)` explicite par le consommateur                                  |
| Couche déclarative  | `flatgeobuf`                                                                                                   | la couture `ensurePluginLoaded` du core                                           |
| Fonction de menu    | `table`, `print`, `measure`, `isochrone`, `editor`, `position-share`, et `studio` sur le poste                 | `registerLazyForAction`, qui déclare la fonction AVANT le bundle                  |
| Dépendant du profil | `realtime-layer`, `connector`, `geocoding`, `websocket`, `position-share`, `spatial-join`, `timeline`, `table` | le hook `beforeBoot`                                                              |
| Volet de `routing`  | `navigation`                                                                                                   | le bouton « Démarrer le guidage » du volet d'itinéraire ; aucune fonction de menu |

Un créneau est ce que `registerLazyForAction` déclare : les **fonctions de menu** du plugin (`functions`), à
l'identique de son module. Le menu les range et les dessine avant que le bundle n'arrive. La gate SLOT tient les
deux déclarations égales.

`geocoding` n'a **pas de créneau**, et ce n'est pas un oubli : son contrôle se monte sur
`geoleaf:map:ready`, il ne fonctionne donc que préchargé. `beforeBoot` le charge quand le profil
pose `geocoding.enabled: true`, et le plugin déclare alors son propre créneau. `websocket` est
préchargé pour une couche `realtime` de `source: "websocket"` ou un `position-share` de
`transport: "websocket"` ; `position-share` l'est en mode `auto` (`enabled: true`), dont
l'émission attend `geoleaf:app:ready` — un bundle chargé au premier clic ne l'entendrait jamais. `table` l'est quand il
s'ouvre de lui-même, sur `defaultVisible: true` au profil. `timeline` l'est pour une couche datée, et
`spatial-join` pour une jointure spatiale.

`navigation` n'a pas de créneau non plus : le guidage n'a rien à suivre tant qu'aucun itinéraire
n'existe. `routing` teste sa disponibilité par `isLazyAvailable`, **jamais** `isLoaded`, puisque le
seul geste qui le chargerait est précisément ce bouton.

**`beforeBoot` est le seul point du cycle** qui court après le chargement et la fusion du profil
et avant la création de la carte. Il court donc **après** `geoleaf:profile:loaded`, émis pendant le
chargement du profil, et **avant** `geoleaf:map:ready` et `geoleaf:app:ready`, les signaux auxquels
ces plugins s'abonnent **à l'import**. Les charger plus tard n'aurait servi à rien : l'écouteur
serait posé après l'événement. `connector` écoute aussi `geoleaf:profile:loaded`, qu'il manque
préchargé ainsi : il lit le drapeau, déjà fusionné, dès son import, et `geoleaf:map:ready` sert
encore de filet.

⚠️ **La détection des besoins du profil est un PARCOURS DE L'OBJET, pas une lecture de chemin.**
Un drapeau écrit `ui.showCredentialButton` dans une source de profil vit à
`ui.ui.showCredentialButton` une fois fusionné. Un chemin en dur rendrait `false` pour toujours,
le plugin ne serait jamais chargé, et la fonctionnalité disparaîtrait sans aucune erreur —
indiscernable d'un plugin légitimement non requis. On cherche la **clé**, pas le chemin
(`_scanProfileNeeds`).

---

## Les libellés des créneaux paresseux

🛑 **Aucun texte n'est écrit dans `init.js`.** `labelKey` est résolu **quand
le bouton est dessiné**, au démarrage, pour devenir son nom, alors que le dictionnaire du
plugin n'est chargé qu'au premier clic — et `I18n.getLabel` rend **la clé brute** quand il ne la
connaît pas. Un libellé qui ne vit que dans le paquet produit donc un bouton dont le **nom
accessible est la clé**.

L'application porte donc ces noms, mais le build les **lit** dans le `src/lang/` du plugin qui
possède chaque clé (`scripts/lib/app-langs.cjs`). Il y joint les mots de la page
(`apps/geoleaf-app/src/lang/`), écrit un fichier par langue dans `dist/chunks/`, et remplace la
ligne `// __GEOLEAF_APP_LANGS__` par leur déclaration (`registerLang("app", …)`). La page n'en
télécharge qu'un. Un texte que le plugin n'a pas traduit y est en français. APP-14 refuse une table
recopiée dans `init.js` et une clé que nul plugin n'écrit.

---

## Les clés de visibilité des créneaux paresseux

Une fonction déclarée par `registerLazyForAction` est dessinée au boot, **avant** que le bundle du
plugin ne soit chargé. Elle ne peut donc pas s'appuyer sur la configuration que le plugin lira
plus tard : ce qu'elle déclare ici est tout ce qui gouverne son bouton.

### `profileKey` + `legacyProfileKey` — toujours les deux

🛑 **Chaque fonction déclare `modules.<id>.showButton` en `profileKey`, avec l'ancien drapeau
`ui.show<Nom>` en `legacyProfileKey`.** La paire doit être identique à celle que le `entry.ts`
du paquet déclare de son côté — les deux déclarations gouvernent le même bouton, l'une quand le
plugin est paresseux, l'autre quand un intégrateur charge le bundle lui-même, et un profil ne
peut pas savoir à laquelle il s'adresse.

Un plugin né après les drapeaux `ui.show*` — `table`, `position-share`, `isochrone`, `studio` — n'en a
aucun : il déclare `profileKey` seul, comme son `entry.ts`. Ce qui oblige, c'est l'identité des
deux déclarations, et SLOT-01 la vérifie créneau par créneau.

⚠️ **Quatre créneaux ont porté l'ancienne clé SEULE**, sans repli — `print`, `measure`, `editor`,
`geocoding`. Conséquence mesurée sur un profil servi : `modules.print.showButton: false` laissait
le bouton dessiné, alors que c'est la seule clé que la configuration du paquet lit. Le drapeau
que le plugin documente et celui auquel le bouton obéit n'étaient pas le même drapeau.

`resolveUISlotVisibility` essaie la clé canonique et ne consulte l'héritée **que** si la première
est absente : déclarer les deux rend la clé canonique opérante sans changer le sort d'un profil
qui écrit encore l'ancienne.

📌 **Le type porte ces champs** : `PluginLazyUI` (`packages/core/src/kernel/api/api-types.ts`) reprend la liste
`functions` du contrat publié `IModuleUISlot`. `mobileIcon` et `desktopTabButton` y restent, pour un plugin écrit
avant le menu.

📌 **L'ancienne clé est `ui.showPrint`, pas `showPrint`.** Le fichier `uiFile` d'un profil
enveloppe sa charge dans un objet `"ui"`, que le chargeur étale ensuite à la racine du profil —
le drapeau retombe donc sous `ui.`. Une sonde qui écrit un niveau trop haut lit `undefined` et
fait passer une clé vivante pour une clé morte.

### `gateOnModuleEnabled` — opt-in, jamais uniforme

Ce drapeau masque le créneau paresseux quand `modules.<plugin>.enabled` vaut explicitement
`false`. Il n'est posé que sur les créneaux des plugins pour qui `enabled` veut dire « fonction
absente » : la table ci-dessous dit, plugin par plugin, ce que la clé gouverne, et le code la tient
(tranché au tri des écarts de la recette des plugins, 26/11/2026).

| Plugin           | Ce que `enabled: false` gouverne                                      | Où le code le tient                                                                                                   |
| ---------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `print`          | le créneau est masqué                                                 | `gateOnModuleEnabled` (`init.js`) · condition de l'`entry.ts`                                                         |
| `measure`        | le créneau est masqué                                                 | `gateOnModuleEnabled` · condition de l'`entry.ts`                                                                     |
| `editor`         | ses deux créneaux sont masqués                                        | `gateOnModuleEnabled` · condition de l'`entry.ts`                                                                     |
| `table`          | le créneau est masqué                                                 | `gateOnModuleEnabled` · `isAvailable()` du créneau eager                                                              |
| `isochrone`      | le créneau est masqué                                                 | `gateOnModuleEnabled` · `isAvailable()` du créneau eager                                                              |
| `studio`         | le créneau est masqué                                                 | `gateOnModuleEnabled` · `isAvailable()` du créneau eager                                                              |
| `geocoding`      | le champ de recherche n'existe pas — **opt-in**                       | préchargé par `beforeBoot` seulement si `enabled: true` ; `isAvailable()` en `=== true` ; aucun créneau paresseux     |
| `routing`        | ni créneau ni volet ; un profil sans couche du tracé non plus         | `isAvailable()` du créneau et du volet (`offered.ts`), lu au rendu — le plugin est eager et s'inscrit avant le profil |
| `navigation`     | « Démarrer le guidage » n'est pas offert ; `start()` refuse           | `guidanceHandler` de `routing` · `startSession` ; le plugin n'a pas de créneau                                        |
| `position-share` | l'**émission au démarrage** (`auto`) ; le bouton reste l'interrupteur | `startEmission` : le geste de l'utilisateur passe outre `enabled`, `mode: "off"` refuse tout                          |

🛑 **Ne pas en faire une règle uniforme.** Les profils livrés déclarent
`position-share: { enabled: false, showButton: true }` : pour ce plugin, `enabled` gouverne
l'**émission**, et le bouton **est** l'interrupteur qui l'allume. Une garde appliquée à tous masque
un bouton que le profil demande explicitement, et retire le seul moyen d'activer la fonction.
Mesuré : le bouton avait disparu des quatre variantes. Le défaut inverse existait aussi : le bouton
offert ne faisait rien, parce que l'émetteur refusait dès que `enabled` n'était pas vrai.

⚠️ **La garde est OPT-OUT une fois posée** (`enabled === false`, pas `!== true`) : un profil qui
ne déclare pas le module garde son bouton. Un profil qui ne déclare ni `print`, ni
`measure`, ni `editor` garde leurs trois boutons, et ils sont légitimes. `geocoding` est l'exception, et
c'est pourquoi il n'a pas de créneau paresseux : son contrôle se monte sur `geoleaf:map:ready`,
il ne fonctionne que préchargé, et un créneau paresseux n'était dessiné que lorsqu'il ne l'avait
pas été.

⚠️ **Un plugin eager ne peut pas poser la garde à la déclaration** : il s'inscrit avant la fusion
du profil. Son créneau porte `isAvailable()` (`IModuleUISlot`, core ≥ 3.21.0), que le cœur lit au
rendu — et `routing` le pose aussi sur son volet (`PanelPane.isAvailable`).

📌 **Pourquoi au rendu et non à la déclaration** : `registerLazyForAction` s'exécute avant le
chargement du profil. `init.js` ne peut pas lire `enabled` au moment de déclarer le créneau —
la garde est donc évaluée quand le menu est dessiné, seul moment où la configuration fusionnée existe.

---

## Le bootstrap de poste

`connector.local.js` porte un jeton à privilège d'écriture. Il n'existe que dans `deploy-local`.
Le retrait de sa balise par marqueur est ce qui rend son absence **structurelle** plutôt que
disciplinaire : une variante livrable n'a ni le fichier, ni la balise qui le charge.

🛑 **Ne pas revenir à un `import()` depuis `init.js`.** C'est ce qu'il y avait, et c'était un
import **obligatoire** d'un fichier **optionnel** : il forçait un talon inerte dans chaque
variante, une entrée dans le `required` du build, une exemption nommée dans la gate, et un
fichier à la racine de ce qui part chez un client. Le chargement par balise gatée supprime les
quatre. Ne pas réintroduire de talon « par sécurité » non plus : il rendrait de nouveau
indiscernables « aucun bootstrap » et « un bootstrap qu'on n'a pas su lire ».

⚠️ Une garde sur `location.hostname` ne remplace pas ce retrait : elle borne l'**exécution**, or
**un secret se lit**. `curl https://<hôte>/connector.local.js` le rendait en clair. Gardé par
`scripts/verify-deploy-no-secrets.cjs` (DNS-01…04) et APP-11.

⚠️ **`deploy-local` vieillit sans que rien ne la rebâtisse.** `ci:local` reconstruit les deux
variantes livrables à chaque run et jamais celle-ci — le mode `local` se tape à la main, par
décision — et la gate des secrets l'écarte par nom, par décision aussi. Son URL de dev répond
alors pour le bundle précédent, sans rien signaler. Sa fraîcheur est donc **jugée, pas
supposée** : `scripts/verify-deploy-local-fresh.cjs` (DLF-00…07) exige qu'elle soit **le même
build que `deploy-full`**, aux seules différences que ce bootstrap et le greffon `studio` entraînent — la balise, le
fichier, les liaisons au backend de preuve, le contrat serveur. Chacune est re-dérivée par la
fonction de `scripts/build-deploy.cjs` qui la produit. Un rouge se solde par
`npm run build:deploy:local`, à lancer avant `ci:local`.

---

## Ce qui ne se documente pas ici

L'**historique** des décisions ci-dessus — quand elles ont changé, quel sprint, quelle ligne de
registre les a soldées. Il vit dans le journal et les registres du dépôt de travail, et dans les
messages de commit — pas dans ce dépôt-ci.
Le recopier ici recréerait le doublon que cette fiche existe pour retirer.
