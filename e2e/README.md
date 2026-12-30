# Tests E2E Playwright — variantes de déploiement

**Projets Playwright** — `chromium` (souris, l'immense majorité), `chromium-touch`
(14/08/2026), `webkit` et `webkit-touch` (12/09/2026, bornés). Chaque spec vise **une variante de déploiement**, désignée par son nom logique —
jamais par un port. ⚠️ **Ni le nombre de tests ni le nombre de fichiers ne sont recopiés ici** :
les deux divergent à chaque commit. `npx playwright test --list` les rend, et
`ls e2e/*.spec.* | wc -l` compte les fichiers.

> 🛑 Cette ligne a dit « **un seul projet Playwright** » jusqu'au 14/08/2026, et c'était vrai —
> c'est précisément ce qui a laissé passer deux défauts mobiles jusqu'à la démo publique. Aucun
> `hasTouch`, aucun `page.tap()`, aucun `touchscreen` n'existait dans le dépôt : la classe entière
> était hors de portée de l'instrument.

### Une spec neuve s'écrit en TypeScript

Specs et helpers sont tous en `.ts`, typés en strict (`tsconfig.e2e.json`), sans `any` : un `.js`
sous `e2e/` est refusé, sans gel possible. `104-runtime-metrics.spec.ts` sert de modèle : les
imports gardent l'extension du fichier visé (`./helpers/test.js`), et les membres lus sur `window`
se déclarent par une interface locale.

```bash
npm run check:js-test-debt                  # refuse tout .js sous e2e/, et une spec non collectée
node scripts/check-tooling-typecheck.cjs    # type les .ts en strict
```

⚠️ Un helper importé par une sonde `scripts/probe-*.mjs` s'exécute sous Node nu, sans Playwright pour
le transpiler : vérifier que la sonde se charge encore après toute retouche.

### Le profil de référence, nommé une fois

C'est un **banc**, `profiles/_banc`, et non un profil de démonstration : une couche de chaque sorte, compilée
dans `deploy/bench/` à côté des variantes et absente de tout livrable. Modifier la démo ne casse donc aucune spec.
Les deux cibles le servent à `/profiles/_banc/` (`scripts/e2e-serve-variant.cjs`, `docker/nginx.dev.conf`) ; une spec
qui lit le disque passe par `deployedFile()`.

La suite démarre sur **un** profil, le profil de référence, nommé à un seul endroit :
[`helpers/reference-profile.ts`](helpers/reference-profile.ts). Une spec n'écrit ni nom de profil,
ni identifiant de couche ou de thème, ni coordonnée du profil : elle demande ce dont elle a besoin
et lit ses valeurs attendues dans les fichiers du profil.

```ts
import { layerWith, layerFeatures, themeShowing, titleOf } from "./helpers/reference-profile.js";

const LAYER = layerWith(
    { geometry: "point", localFile: true, titled: true },
    "une couche de points titrée"
);
const THEME = themeShowing(LAYER.id);
const [FIRST] = layerFeatures(LAYER);
// … la fiche ouverte sur FIRST doit montrer titleOf(LAYER, FIRST)
```

- **Une capacité absente fait lever le helper**, qui la nomme : on complète le profil, on ne tord
  pas la spec.
- **La valeur attendue ne vient jamais de ce que le test exerce** : le fichier du profil est
  l'entrée, la page la sortie.
- **Réécrire le bundle servi** passe par `rewriteBundle(context, (bundle) => { … })`, qui rend un
  témoin (`served`) : une spec dont la réécriture n'a pas mordu doit le dire.
- **Une spec dont le sujet est le changement de profil** prend l'autre profil par
  `otherDeliverableProfile()`, ou boucle sur `deliverableProfiles()` (`helpers/profiles.ts`).
- La garde `npm run check:js-test-debt` (règle JTD-05) refuse un profil écrit en dur dans un `.ts`
  de `e2e/` ; ce qu'elle reconnaît est décrit dans `scripts/lib/e2e-profile-literals.cjs`.

### Écrire ou retoucher une spec

1. Aucun `any`, aucun `@ts-expect-error`, aucun `as unknown as`.
2. Ce que la spec lit sur `window` se déclare dans une interface locale, lue par `Win<Api>` ou
   `EarlyWin<Api>` ([`helpers/page-api.ts`](helpers/page-api.ts)) ; la carte du moteur est typée
   par MapLibre (`EngineMap`).
3. Les littéraux du profil passent par le helper du profil de référence (ci-dessus).
4. Vérifier, depuis la racine :

```bash
node scripts/check-tooling-typecheck.cjs        # strict, zéro erreur
npx eslint e2e/<nom>.spec.ts --max-warnings 0
npx prettier --check e2e/<nom>.spec.ts
npm run check:js-test-debt                      # collecte, et profil en dur (JTD-05)
npx playwright test e2e/<nom>.spec.ts
```

⚠️ **Deux copies du dépôt sur le même poste** : `GEOLEAF_E2E_PORT_OFFSET=<n>` décale les trois ports
de la cible `ports`, sans quoi Playwright réutilise le serveur de l'autre copie et juge son `deploy/`.

### Le projet `chromium-touch`

Il ne rejoue **pas** la suite au doigt : son `testMatch` le borne au suffixe `*.touch.spec.ts`.
Trois contraintes, chacune capable de le rendre silencieux si on l'oublie :

- ⚠️ **Un `testIgnore` de projet ÉCRASE celui du niveau config**, il ne s'y ajoute pas. Le
  `**/.claude/**` est donc **recopié** dans les deux projets — sans quoi les copies de worktree
  reviennent et le chargeur casse.
- ⚠️ **Les specs tactiles restent à plat dans `e2e/`.** `scripts/check-e2e-route-glob.cjs` lit le
  répertoire par un `readdirSync` **non récursif** : un `e2e/touch/` échapperait à la gate **en
  silence**. C'est le motif du suffixe plutôt que
  d'un sous-répertoire.
- ⚠️ **`page.touchscreen` n'expose que `tap(x, y)`** — ni drag, ni swipe. Le glissement passe par
  `e2e/helpers/touch.ts`, qui appelle CDP `Input.dispatchTouchEvent` : c'est littéralement le canal
  que Playwright utilise lui-même pour `tap()`, donc des événements `isTrusted` dont le navigateur
  dérive les `pointer*`. Un `new TouchEvent()` dispatché depuis la page n'en dérive **aucun**, et
  ne peut donc pas éprouver un moteur de dessin qui n'écoute que les Pointer Events.

### Les projets `webkit` et `webkit-touch`

WebKit est le moteur de tout navigateur iOS, et aucune spec ne l'avait jamais exécuté : les verdicts
mobiles de la suite étaient des déductions que rien dans le dépôt ne pouvait confirmer. Les deux
projets sont **bornés** — leur `testMatch` NOMME les specs éprouvées sur ce moteur :

- ⚠️ **Une spec n'y entre qu'après y avoir été vue verte**, jamais par motif : la suite a été écrite
  contre Chromium, et un premier passage sous WebKit est une mesure, pas une gate.
- 🛑 **Ils ne tournent que sous la cible `nginx`** — mesuré le 18/09/2026, au premier passage de
  WebKit sur le runner public. La page déclare `upgrade-insecure-requests` : Chromium en exempte le
  bouclage local, WebKit non. Sur la cible `ports`, servie en HTTP, il réécrit chaque sous-ressource
  en `https://localhost`, chacune échoue en TLS, et aucun script ne démarre — `127.0.0.1` compris,
  `bypassCSP` n'y change rien. `nginx` sert en HTTPS. Le runner n'installe donc plus WebKit, et un
  rouge WebKit n'a **pas** de rejeu sur `ports`.
- 🛑 **`launchOptions: {}` est obligatoire.** Le `use.launchOptions` du niveau config porte des
  drapeaux Chromium (SwiftShader, `--host-resolver-rules`), et Playwright fusionne `use` clé par
  clé : sans cette surcharge, WebKit les recevrait.
- ⚠️ **`webkit-touch` prend l'user-agent de Safari desktop**, pas un préréglage iPhone : un UA iOS
  ouvre la bannière d'installation PWA, un tiroir posé sur ce que les specs mesurent.
- ⚠️ **Pas de CDP sous WebKit** : `helpers/touch.ts` refuse tout autre moteur par son nom, donc
  `33-measure-drag.touch.spec.ts` ne peut pas rejoindre `webkit-touch`.
- ⚠️ **Sous la cible `nginx`**, WebKit résout les vhosts par le résolveur système, sans
  `--host-resolver-rules` : `demo.` et `demo.full.` se résolvent sur le poste, `demo.coverage.`
  non. Aucune spec visant `coverage` dans ces projets.
- 🛑 **Hors ligne, ce WebKit ne lit plus AUCUN Blob ni File local** — mesuré le 12/09/2026. Sous
  `context.setOffline(true)`, `FileReader` rejette en `NotReadableError` et `fetch(blob:)` échoue,
  en contexte éphémère comme persistant ; la lecture revient en ligne, et Chromium les lit hors
  ligne comme tout navigateur réel. S'y ajoute un second trait : ses contextes sont non persistants,
  et IndexedDB y refuse les valeurs Blob/File. `39-editor-photo-token.spec.ts`, qui joint sa photo
  hors réseau, est donc **hors** du projet `webkit` — le motif est écrit dans `playwright.config.js`.
- ⚠️ **`(pointer: coarse)` correspond sous `webkit-touch`** (mesuré le 12/09/2026) : `hasTouch` et
  `isMobile` suffisent, la précondition du cas T2 de la spec 42 tient sans rien ajouter.
- ⚠️ **Le service worker s'enregistre sous `nginx` SANS drapeau** : le `ignoreHTTPSErrors` du contexte
  suffit à WebKit, là où Chromium exige `--ignore-certificate-errors` (`helpers/base-url.ts`). Il prend
  la page — mais les requêtes que les specs de l'éditeur interceptent au boot partent avant (mesuré :
  `page.route` voit une fois `profile-bundle.json` et le GeoJSON du polygone). Une interception plus
  tardive lui échapperait : `serviceWorkers: "block"` en est alors le remède.
- 📌 **Premier passage vert le 12/09/2026, sous la cible `nginx` seulement.** `ports`, la référence,
  ne l'a pas joué : démarrer un serveur est interdit en session. Le cron E2E du dépôt public, qui
  installe WebKit et lance tous les projets sur `ports`, le jouera une fois ce travail porté.

> 🛑 Cette ligne a annoncé « **41 fichiers de specs** » jusqu'au 08/08/2026, dans la phrase même
> qui refusait de recopier le décompte des tests — mesure du jour : **42**. Le 41 avait été posé le
> 05/08, et `31-offline-second-load.spec.ts` est arrivé le 07/08. Deux jours ont suffi.

| Variante   | Contenu                                         | Servie depuis            | Specs                                                                   |
| ---------- | ----------------------------------------------- | ------------------------ | ----------------------------------------------------------------------- |
| `core`     | core seul                                       | `deploy/deploy-core`     | ~20 fichiers (01, 04, 06, 11→16, 19, `cfg-*`…)                          |
| `full`     | offline-ui + cog + **editor** (édition unifiée) | `deploy/deploy-full`     | `02-storage`, `03-storage-poi`, `09-editor`, `17-cog`, `29`, `30`, `31` |
| `coverage` | copie **instrumentée** de core (istanbul)       | `deploy/deploy-coverage` | `07-boot-sequence`, `20-geocoding`, `21-table`, `22`                    |

> ⚠️ **Il y avait une QUATRIÈME variante, `addpoi`, retirée le 05/08/2026** avec le
> plugin du même nom, fusionné dans `editor`. La note qui vivait ici — « `addpoi` et `full` sont
> exclusives, c'est pourquoi ARCHI S8 a consolidé à 3 variantes et non 2 » — décrivait une
> exclusivité qui **n'existe plus** : il n'y a qu'un plugin d'édition, donc plus rien à exclure.
> Les specs qui visaient `addpoi` sont sur `full`, la seule variante portant à la fois l'édition
> et le hors-ligne.
> `coverage` est un **axe** distinct, pas une variante de plugins.

## Les deux cibles — `E2E_TARGET`

Les URLs ne sont plus écrites dans les specs : elles sont résolues par
[`helpers/base-url.ts`](helpers/base-url.ts), qui expose `baseURL('core' | 'full' | 'coverage')` — et qui **jette** sur toute autre valeur.

| Cible                | URLs                                                | Serveurs                                        | Usage                                     |
| -------------------- | --------------------------------------------------- | ----------------------------------------------- | ----------------------------------------- |
| `ports` **(défaut)** | `http://localhost:8766 / 8768 / 8769`               | **Démarrés par Playwright** (bloc `webServer`)  | CI, et run de **référence** — sans WebKit |
| `nginx`              | `https://demo[.full\|.coverage].geoleaf.local.test` | **Aucun** — le nginx de dev sert déjà `deploy/` | Boucle de développement                   |

```bash
npm run test:e2e                                   # cible ports (référence)
E2E_TARGET=nginx npx playwright test               # cible nginx — AUCUN serveur lancé
E2E_TARGET=nginx npx playwright test e2e/19-permalink.spec.ts
```

Sous `E2E_TARGET=nginx`, le bloc `webServer` de `playwright.config.js` vaut `[]` : c'est ce qui
rend la suite exécutable là où démarrer un serveur est interdit. Un `E2E_TARGET` inconnu
**jette** au chargement de la config — un repli silencieux sur `ports` redémarrerait les quatre
serveurs, c'est-à-dire exactement ce que la cible existe pour éviter.

⚠️ **Les deux cibles ne sont pas isomorphes.** Sous nginx : pas de `Access-Control-Allow-Origin: *`
(le `--cors` de `http-server`), `X-Frame-Options: SAMEORIGIN` et `Content-Security-Policy:
frame-ancestors 'self'` ajoutés, `Cache-Control: no-store`, HTTP/2, origine HTTPS. Un test qui
assertionne sur les en-têtes, le framing ou le temps peut légitimement diverger.
**Un rouge vu seulement sous nginx est une piste, pas un verdict** — le re-jouer sur `ports`
avant de conclure. `ports` est la cible contre laquelle les assertions ont été écrites. Seule
exception : un rouge WebKit, qui n'a pas de cible `ports` (voir les projets WebKit, plus haut).

## Prérequis — les TROIS commandes vont ensemble, et la première n'est pas optionnelle

```bash
npx turbo run build && npm run build:deploy:all && node scripts/build-deploy-coverage.cjs
```

WebKit demande en plus ses **bibliothèques système**, une fois par poste :

```bash
sudo npx playwright install-deps webkit
```

Sans elles, WebKit est téléchargé mais ne démarre pas. `scripts/verify-playwright-browsers.cjs`, le
préambule de `ci:local --e2e`, lance chaque navigateur déclaré et lui demande un contexte WebGL2 :
il refuse — sortie 2 — en nommant cette commande.

🛑 **Ce bloc a omis `turbo run build` jusqu'au 08/08/2026, et l'omission ne se voit pas : elle sort
en code 0.** `build-deploy.cjs` **assemble** depuis les `dist/` existants et n'en rebâtit qu'une
partie — après une modification de source, l'enchaîner seul produit un déployé **périmé**, et tout
E2E lancé ensuite éprouve l'ancien bundle **en se croyant vert**. Mesuré, et ça a coûté un cycle de
vérification entier. C'est le protocole de régénération en QUATRE temps du dépôt ;
`scripts/ci-local.cjs` l'applique déjà dans ses étapes E2E.

⚠️ `build:deploy` **vide `deploy/`** et ne reconstruit **pas** `deploy-coverage`. L'oublier fait
échouer au démarrage les 4 specs de la cible `coverage`. Sous la cible `nginx`, un dossier absent
rend un **503 qui nomme la commande à lancer** (`docker/nginx.dev.conf`, location `@missing`).

Après un rebuild, la cible nginx est servie immédiatement (le conteneur monte `./deploy` en
lecture seule) ; seul l'ajout ou le renommage d'un **vhost** demande `npm run demo:up`.

## Rouges de référence, et le jeu instable — à lire AVANT de conclure que tout est cassé

🛑 **La suite complète ne sort pas verte, et c'est un état connu, pas une panne.** Sans cette
section, quiconque lance l'E2E voit des dizaines de rouges et en conclut que le dépôt est
cassé — ce qui coûte une demi-journée à chaque fois.

**Relevé du 24/08/2026** — trois passes consécutives sur machine au repos, déployé régénéré en
quatre temps avant la première : **28 / 27 / 27 rouges**, dont **26 aux TROIS passes**. Le
relevé sépare donc **26 rouges systématiques** d'un **jeu instable de 3 tests sur 2 fichiers**,
là où une lecture globale les confondait. Re-confirmé à l'identique le 26/08 : _26 rouges,
exactement le compte de la référence, 229 verts._

⚠️ **Les 26 ne sont imputables à aucun chantier récent** — c'était la conclusion du relevé, tirée
du diff, pas d'une impression. Ils ne se réparent pas au fil de l'eau : ils constituent la
**référence** contre laquelle un rouge nouveau se classe en _régression_ ou en _préexistant_.

**Deux verdicts attendus qui ne sont PAS des rouges** : le spec de cycle hors-ligne **saute** sur
un déployé construit normalement, avec son motif nommé ; et `[SWRegister] Registration failed …`
est un artefact de `serviceWorkers:'block'`.

**Re-mesure — trois passes consécutives, machine au repos.** Une seule passe ne distingue pas un
rouge systématique d'un rouge instable, et c'est exactement la confusion que ce relevé a levée :

```bash
npx turbo run build && npm run build:deploy \
  && node scripts/build-deploy-coverage.cjs && npm run build:deploy:local
for i in 1 2 3; do npx playwright test > "/tmp/e2e-passe-$i.log" 2>&1; done
```

⚠️ **Ne pas recopier ces comptes** : ils sont datés, et c'est ce qui leur permet de se périmer
visiblement au lieu de se fossiliser. Un chiffre sans date se fait croire indéfiniment.

📌 **Une instance du jeu instable était déterministe à 2 cœurs et intermittente à 24** — un test
de navigation hors-ligne recevait seize appels réseau là où il en attendait un. Elle est close
depuis. La leçon survit : **reproduire un instable sous `taskset -c 0,1`** avant de le déclarer
irreproductible.

🛑 **Une spec dont le sujet n'est pas le fond de carte en sert les tuiles localement** —
`serveBasemapTilesLocally(context, profil)` ([`helpers/basemap.ts`](helpers/basemap.ts)), dans un
`beforeEach` déclaré AVANT toute navigation. Le fond par défaut du profil de démonstration vient
d'un serveur de tuiles tiers ; quand il ralentit, le premier rendu attend, et Terra Draw ne pose
pas ses couches dans les 20 s que lui laisse l'éditeur. Mesuré le 18/09/2026, sous Chromium comme
sous WebKit : rouge avec des tuiles à 25 s, vert avec les mêmes tuiles servies localement. Les
huit specs qui arment l'éditeur l'appellent. Le relief (`terrain.demUrl`) reste au réseau : une
fausse altitude déplacerait ce que les specs cliquent.

🛑 **La suite démarre son profil de banc, pas le profil par défaut de la démo.** Le `test` de
[`helpers/test.ts`](helpers/test.ts) écrit `localStorage['gl-profile']` (le profil de référence,
`REFERENCE_PROFILE`) avant tout script de la page : le magasin du sélecteur de profil, que le boot lit
au-dessus de `data.activeProfile`. Le profil par défaut de la démo est une décision de produit
qui bouge ; la moitié des specs lit les couches, les thèmes et l'emprise du banc. Sans
l'épingle, déplacer le défaut rougirait la suite entière sans rien dire du produit.

- ⚠️ L'épingle n'écrit que dans un magasin **vide**. Un script d'init rejoue à chaque chargement :
  une spec qui pose un autre profil puis recharge (`24` par le sélecteur ; `90`, `126`, `127`,
  `128`, `134`, `142`, `149` par le magasin) démarre son profil, pas le banc. Le magasin à usage
  unique `sessionStorage['gl-selected-profile']` reste au-dessus.
- ⚠️ Elle n'atteint que le `context` du test. Un contexte ouvert par la spec appelle
  `pinBenchProfile(context, profil)`, le profil étant toujours nommé, avant sa première navigation (`06`, `07`, `75`, `147`).
- Une spec dont le SUJET est le profil par défaut de la démo s'en passe :
  `test.use({ benchProfile: false })`.
- `150-bench-profile-pinned` tient les deux propriétés sur le livrable.

🛑 **Le relief 3D est ÉTEINT au boot dans la suite, sauf dans une spec qui le demande.** Les
specs importent `test` et `expect` de [`helpers/test.ts`](helpers/test.ts), pas de
`@playwright/test`. Ce `test` réécrit, dans la page, chaque `profile-bundle.json` reçu :
`terrain.default3D` y passe à `false`. Le fond par défaut du profil de démonstration déclare un
relief incliné à 60°, que le cœur applique au boot depuis la 3.6.1. Sous GL logiciel, son premier
rendu occupait la page 12 à 19 s par chargement sur un runner 4 cœurs (cron public du 23/09/2026) ;
toute attente de la carte le payait, et l'étape E2E était passée d'environ 56 min à plus d'une
heure. Le relief reste déclaré : une spec peut encore l'activer.

- Une spec dont le SUJET est le relief le garde : `test.use({ relief: true })` (le test
  « terrain 3D » de `cfg-c3`).
- ⚠️ La réécriture n'atteint que le `context` du test. Une page ouverte autrement
  (`browser.newPage()`, `launchPersistentContext()`) démarre avec le relief, sauf appel de
  `turnReliefOff(context)` avant sa première navigation — c'est ce que fait `06` §6.2.10. La page
  de couverture de `07-boot-sequence` (`afterAll`) le garde exprès : elle mesure le boot réel.
- ⚠️ Seul `default3D` est éteint. Un fond dont le relief suit l'inclinaison
  (`terrain.activation: "pitch"`, le fond `satellite` du profil de démonstration) n'est pas
  réécrit, et n'a pas à l'être : à plat il ne pose aucun relief et ne demande aucune tuile
  d'altitude. Une spec qui INCLINE la carte sur un tel fond pose le relief — c'est le sujet de
  `83-terrain-follows-pitch`, qui sert elle-même ses tuiles d'altitude
  ([`helpers/dem-tile.ts`](helpers/dem-tile.ts)).
- ⚠️ La réécriture se fait **dans la page**, pas par une route : une spec qui intercepte elle-même
  le bundle (`page.route` puis `route.fetch()`) contournerait une route posée avant la sienne.
  Mesuré : la réécriture d'une route de contexte n'atteignait plus la page. La réécriture dans la
  page compose avec toutes les routes, dans tous les ordres.
- Témoin : `window.__glReliefOff` compte les fonds éteints. `cfg-c3` vérifie, une fois le fond
  actif et la caméra posée, qu'il est positif, que le fond actif ne demande plus le relief, et
  que la caméra est à plat sans relief.

🛑 **Une spec qui télécharge le cache tourne dans son propre navigateur** :
`test.use({ ownBrowser: "<nom du fichier>" })`, option de [`helpers/test.ts`](helpers/test.ts). Le
téléchargement laisse environ 28 Mo dans le contexte ; la création du contexte SUIVANT dans le
même navigateur prenait alors 7 à 37 s, et le test qui venait après — sans rapport avec le
téléchargement — dépassait ses 60 s sur le runner, nuit après nuit. L'option, à portée worker,
donne au fichier son propre worker : le coût se paie à l'arrêt de ce worker, sans délai, et plus
par un test. Mesuré le 16/10/2026 : le test suivant repasse de 37-42 s à 3 s, le run entier dure
autant. Posée par `54`, `55` et `61` — toute spec neuve qui clique `#gl-cache-download` la pose.
⚠️ La valeur est le nom du fichier, pas `true` : Playwright regroupe dans un même worker les
fichiers dont les options sont égales, et avec `true` partout `55` retardait `61` de 27 s.

## Débogage

```bash
npx playwright test e2e/01-core-only.spec.ts       # un seul fichier
npx playwright test --headed                        # navigateur visible
npx playwright test --debug                         # Playwright Inspector
npx playwright show-report                          # rapport HTML du dernier run
```

## Pannes courantes

| Symptôme                                     | Cause probable                                | Solution                                                                     |
| -------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------- |
| `ECONNREFUSED 127.0.0.1:876X`                | Cible `ports`, serveur non démarré            | `npm run test:e2e` les démarre ; vérifier que `deploy/` est bâti             |
| **503** « deploy/deploy-… absent »           | Cible `nginx`, variante non bâtie             | La réponse **nomme** la commande exacte à lancer                             |
| **404 Traefik** (`text/plain`, 19 o.)        | vhost non routé (labels du conteneur périmés) | `npm run demo:up`                                                            |
| `E2E_TARGET="…" is not a known target`       | Faute de frappe sur la variable               | `ports` ou `nginx` — le garde est volontaire                                 |
| Tests WebGL en échec                         | Pas de GPU (CI, WSL)                          | `helpers/launch-options.ts` force SwiftShader ; `E2E_HW_GL=1` pour l'inverse |
| `[SWRegister] Registration failed … 'scope'` | `serviceWorkers: 'block'`                     | **Artefact de test**, pas une régression                                     |

## Voir aussi

- [`helpers/README.md`](helpers/README.md) — axe, launch-options, perf-gate, web-vitals, base-url
- la table de vérification navigateur (interne) — les 46 scénarios que
  la suite unitaire ne peut pas décider.
  ⚠️ **Cité, pas lié, et le motif tient à ce fichier-ci.** Ce rapport est interne : il ne part pas
  dans le dépôt public, alors que ce README, lui, y part. Un lien markdown résoudrait donc ici et
  mourrait là-bas — et **aucune gate de ce dépôt ne peut le voir**, puisque la cible existe tant
  qu'on mesure depuis l'atelier. Mesuré le 10/08/2026 sur le clone public : c'était le seul lien
  de cette classe, et il y sortait `check-dead-links` en rouge. Ne pas le re-lier.
