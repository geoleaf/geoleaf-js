---
type: spec-plugin
title: navigation — le guidage temps réel, et les quatre adaptateurs qui le rendent portable
plugin_id: navigation
package: "@geoleaf-plugins/navigation"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 386dcc701
date: 2 janvier 2027
---

# navigation — le guidage temps réel, et les quatre adaptateurs qui le rendent portable

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/navigation` ·
**Code :** `packages/plugins/navigation/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (c5971d230).** lecture du profil découpée, comportement inchangé

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (834bd70af).** Le premier relevé peut avoir trente secondes. Relu : §Suivre un circuit. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (e251eb57e).** Un circuit commencé à son autre bout se suit dans ce sens. Relu : §Suivre un circuit. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (77c208441).** Conversions de types remplacées par des vérifications, même comportement. Aucun contrat ne change.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (7a692992c).** 2.1.0 : montée restante, prochaine montée, altitude et crédit ; section relue contre `climb-ahead.ts`, `elevation.ts` et `session-view.ts`.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Version 2.0.2 : une bretelle d'accès ou de sortie dit son côté. Relu : les phrases de manœuvre. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (631d1fad4).** Navigation 2.0.1 : virage dit au bout d'une rue et dans une courbe, phrase d'un mode refusé. Relu : la composition de la phrase. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (7a319e8c8).** Navigation 2.0.1 : la dépendance accepte `routing` 2 et 3 ; aucun code ne change. Relu : les dépendances. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (e2983f2a6).** README du paquet remis d'accord avec le code, version en patch ; aucun code ne change. Fiche relue contre le code le même jour.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (8ed14d139).** `8ed14d139` : la raison `far` de `onPositionFailure()` (§API). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : libellés servis en un fichier par langue (`src/lang/index.ts`), couleurs lues sur les jetons de la nouvelle interface, qui se retire toute pendant le guidage (§Le mode immersif). Toujours aucune fonction de menu : on y entre par l'itinéraire. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 26/12/2026 couvre (b05391965).** Navigation 1.2.3 : l'état d'une session sort de `runtime.ts` vers `guidance-session.ts`, sans changement de comportement (§Le recalcul). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (cff12675d).** Commentaires et documentation : aucun comportement ne change. Corrigé ici aussi : quatre adaptateurs, non trois. Relu et inchangé : le reste.

> ⚠️ **Ce corps a annoncé `f92421820` pendant que le frontmatter disait `3307070d0`** — deux
> attestations contradictoires dans le même fichier, et c'est le frontmatter que la gate lit.
> Les deux sont désormais la même. Une fiche qui se contredit sur SA PROPRE fraîcheur ne peut
> rien attester du reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**.

> ⚠️ **Ce paquet n'est plus le squelette que cette fiche annonçait ici.** L'encadré « il ne guide
> personne » a survécu aux livraisons que les sections ci-dessous datent, à partir du 21/08/2026.
> Mesuré le 04/10/2026 dans Chromium, sur le déployé : une session démarre sur un itinéraire, pose
> son bandeau et sa flèche, tient une veille de position et un verrou d'écran. Les sections
> distinguent toujours ce qui est livré de ce qui est spécifié : une fiche qui ne fait pas cette
> distinction se lit comme un compte rendu et devient un mensonge daté — celle-ci l'a été.

---

## Périmètre

### Ce que le plugin fera

- Il **suit** la position de l'utilisateur le long d'un itinéraire déjà calculé.
- Il **énonce** la manœuvre suivante, dans la langue de l'interface.
- Il **recalcule** lorsque l'écart au tracé dépasse un seuil — avec hystérésis.
- Il **suit un circuit**, une ligne de la carte, sans rien recalculer (§Suivre un circuit).

### Ce qu'il ne fait pas, et ne fera pas

- **Aucun calcul d'itinéraire.** C'est `@geoleaf-plugins/routing`, et la dépendance est déclarée.
- **Aucun accès direct aux capteurs du navigateur hors de ses adaptateurs.** Position, voix,
  verrou d'écran et retour du réseau ne se lisent que dans `src/platform/`. Voir ci-dessous : c'est
  la propriété structurante de ce paquet.
- **Aucun tracé d'itinéraire propre.** Le trait est celui que `routing` publie par la couture du
  cœur ; ce paquet ne dessine que ce qu'une session ajoute — bandeau de manœuvre, pastille du
  conducteur, commandes et ligne d'état (`src/ui/`).

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                            |
| ------------ | --------------------------------- |
| `name`       | `navigation`                      |
| `label`      | `Navigation (guidage temps réel)` |
| `requires`   | `["routing"]`                     |
| `optional`   | `[]`                              |
| `namespace`  | `GeoLeaf.Navigation`              |
| `paquet npm` | `@geoleaf-plugins/navigation`     |

🛑 **`requires` n'est PAS vide, et c'est le seul cas de la flotte.** Aucun autre plugin de ce dépôt
n'en dépend d'un autre. La déclaration est ici parce que la dépendance est **réelle et
asymétrique** : le guidage sans calcul n'a aucun objet. 🛑 **Le registre la stocke et ne l'applique
nulle part** : chargé sans `routing`, le plugin montait `GeoLeaf.Navigation` et se taisait. Elle est
TENUE dans `entry.ts` (1.0.5) : sans `routing` chargé, l'évaluation lève une erreur qui nomme la
dépendance, avant de monter quoi que ce soit, et `plugins.load("navigation")` rejette. Le littéral
`requires: ["routing"]` reste écrit — la garde du manifeste le lit.

⚠️ **Le partage de code entre les deux paquets ne passe QUE par des types.** La spec d'architecture
autorise le partage inter-plugins « via dépendance npm déclarée » ; ses exemples sont des
bibliothèques partagées, et cette arête-ci est la première **plugin → plugin** du dépôt. La
contenir aux `import type` est ce qui la rend sans conséquence à l'exécution : les types sont
effacés au build, donc aucun code de `routing` n'entre dans le bundle de `navigation`.

✅ **L'arête est réelle depuis le 21/08/2026**, et le seul endroit où elle l'est se nomme :
`src/guidance-contract.ts`, qui type `GuidanceRuntime` contre `RouteResult`, `NavProgress` et
`NavState`. 🛑 **Ce n'est pas un détail d'implémentation : c'est ce qui rend la déclaration
LÉGITIME.** Déclarée avant que quoi que ce soit l'importe, la dépendance a été refusée par knip —
et il avait raison : une dépendance que rien n'importe est indiscernable d'un reste laissé par une
suppression. La faire taire par une baseline aurait été un `update-baseline` de défaut.

---

## Les quatre adaptateurs — la seule propriété qui compte structurellement

Le plugin ne touche `navigator.geolocation`, `speechSynthesis` et `navigator.wakeLock` **que depuis
`src/platform/`**. Partout ailleurs, il consomme un adaptateur.

**Ce que cela achète** : un portage natif ultérieur devient un remplacement de quatre fichiers, et
non une relecture du plugin entier. C'est la seule raison de cette contrainte — elle n'est pas une
préférence de style.

Les trois de la table sont livrés le 21/08/2026 ; le quatrième écoute l'événement `online` (§Une quatrième API de plateforme).

| Adaptateur     | Ce qu'il rend                                                             | Le piège qu'il porte                                                                                      |
| -------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `geo.ts`       | `startGeoWatch` — des relevés portant **cap et vitesse**, filtrés du saut | La couture du cœur ne rend ni cap ni vitesse : elle déstructure `latitude`, `longitude`, `accuracy` seuls |
| `voice.ts`     | `createVoiceAnnouncer` — annonces, coupables **en session**               | Couper le son **annule** ce qui parle ; une annonce **remplace** la file                                  |
| `wake-lock.ts` | `createScreenWakeLock` — l'écran reste allumé, **même après un retour**   | 🛑 Le navigateur relâche le verrou dès que le document est caché, et ne le restaure jamais                |

### 🛑 Le verrou d'écran : ré-acquisition INCONDITIONNELLE

Un verrou d'écran est relâché par le navigateur dès que le document cesse d'être visible, et le
retour au premier plan ne le restaure pas. Une implémentation qui demande le verrou une seule fois
**passe tous les tests** et laisse l'écran s'éteindre au premier coup d'œil à un message — le
symptôme arrive des minutes plus tard, en circulation, et ressemble à un réglage système.

⚠️ **Vérifier que le sentinel est encore vivant avant de redemander a l'air prudent et c'est faux** :
son drapeau `released` est précisément ce qu'une référence périmée rapporte mal sur certains
moteurs, et redemander un verrou déjà tenu est sans effet. Les deux formes — pas de ré-acquisition,
et ré-acquisition conditionnelle — ont été mutées, et le test dédié tombe sur les deux.

### ⚠️ Du filtre de saut, une seule moitié se reprend

Le patron de `packages/plugins/measure/src/tools/tool-gps.ts` filtre deux fois : il rejette une
vitesse invraisemblable, et il **jette** les relevés distants de moins de deux mètres. Seul le
premier rejet a sa place ici. Jeter un relevé ferait cesser d'exister un véhicule arrêté à un feu,
et une approche au pas d'une étape n'entrerait jamais dans le rayon d'arrivée. **Filtrer n'est pas
ne pas mettre à jour.**

Deux cas limites en découlent : le **premier** relevé est accepté — il n'a rien contre quoi être
invraisemblable — et une horloge qui n'avance pas ne borne rien, certains hôtes répétant un
horodatage.

### Ce que la lib DOM dit de faux

`navigator.wakeLock` y est déclaré **non optionnel**. C'est faux à l'exécution : l'API manque à
plusieurs moteurs encore en service, et faire confiance au type ferait planter précisément les
navigateurs où ce confort compte. Le contrôle de présence reste — écrit avec un type, jamais avec
un transtypage, que le cliquet des assertions non-null refuse à raison.

✅ **La règle est GATÉE**, pas seulement écrite : `scripts/check-platform-isolation.cjs`
(`PLATFORM-ISO`), câblée dans `ci-local.cjs` et `ci.yml`.

⚠️ **Le balayage est scopé à ce paquet, jamais au dépôt.** Le cœur porte une capacité de
géolocalisation légitime et `measure` un outil GPS : au dépôt entier, la gate naîtrait rouge sur du
code qu'elle n'a pas à juger — et une gate qui naît rouge se fait désarmer.

⚠️ **Ce que la gate ne voit pas**, et qu'il faut savoir avant de s'y fier : elle lit l'arbre
syntaxique, donc un alias (`const n = navigator; n.geolocation`) ou un accès dynamique la
contournent. C'est un fil de détente sur la forme évidente, pas une preuve d'isolation.

---

## Chargement — paresseux, et c'est le pendant exact du choix inverse pour `routing`

`navigation` se charge **à la demande**. Il est la moitié lourde des deux paquets, et son point
d'entrée n'a pas la contrainte qui force `routing` à être eager : on n'entre dans le guidage
qu'**après** avoir calculé un itinéraire, donc depuis une interface déjà rendue par un plugin déjà
chargé.

---

## Le moteur de guidage — `src/engine/`

Livré le 21/08/2026. Les modules du tableau sont purs, sans état global ni accès au navigateur ;
`runtime.ts` (section suivante) les noue aux adaptateurs de `src/platform/`.

| Module             | Ce qu'il rend                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------- |
| `snap.ts`          | `buildTrack` puis `snapToTrack` — projection, distance au tracé, avancement le long du tracé |
| `heading.ts`       | Cap de la plateforme, avec repli sur le cap entre deux relevés, plié dans `[0, 360)`         |
| `progress.ts`      | Restants **par tronçon ET au total**, simultanément                                          |
| `off-route.ts`     | Détection de sortie à **hystérésis dans les deux sens**, deux compteurs séparés              |
| `state-machine.ts` | Les cinq états et leurs transitions, dont `waypoint-reached`                                 |
| `maneuver.ts`      | `nextManeuver` — la manœuvre suivante et sa distance, lue à la frontière des étapes          |
| `circuit.ts`       | `CircuitTracker` — où l'on est sur une ligne de la carte, et quand sa fin est une arrivée    |
| `climb-ahead.ts`   | `createClimbReader` — altitude, montée restante et prochaine montée, d'après un profil       |

🛑 **La fenêtre de projection est bornée par la VITESSE, pas par un rayon.** Un itinéraire qui
repasse près de lui-même a deux points proches dans l'espace et éloignés le long du tracé : sans
borne, la projection saute de l'un à l'autre. Mesuré sur la trace du dépôt avant que la borne
existe — **+171 m en 1,2 s**, soit 513 km/h, à un coin à 90°, puis 147 m en arrière. Sur l'écran,
c'est un restant qui remonte, et un restant qui remonte fait douter de tout le reste.

⚠️ **Et la projection n'admet aucun RECUL.** On ne dé-parcourt pas un itinéraire ; un bruit qui
tirerait la projection en arrière la laisse en place, et un vrai demi-tour sort du tracé — ce qui
confirme une sortie, demande un recalcul, et relâche l'ancre.

🛑 **Un recalcul DOIT relâcher l'ancre de projection et appeler `OffRouteDetector.reset()`.** Les
compteurs et l'ancre valent pour l'ANCIEN tracé ; les hériter fait rerouter sans fin.

⚠️ **Aucun seuil n'a de valeur par défaut dans ces modules** — rayon d'arrivée, seuil de sortie,
confirmations d'entrée et de retour sont tous des paramètres. Leurs défauts appartiennent au schéma
de configuration, et une valeur écrite à deux endroits diverge de son schéma sans que rien ne
rougisse.

---

## Le recalcul, et ce que « en couverture » veut dire ici

`src/engine/runtime.ts` — `createGuidanceRuntime`, livré le 21/08/2026. Il noue la
veille de position, la projection, la progression, la détection de sortie et la machine à états.
L'état d'une session et ses transitions (route adoptée, ancre oubliée, étape tenue puis quittée)
vivent dans `src/engine/guidance-session.ts`.

🛑 **« En couverture » se découvre en ESSAYANT, jamais en consultant `navigator.onLine`.** Ce
drapeau dit qu'un lien existe, pas que quelque chose répond : un portail captif, un fournisseur
hors service et une barre de réseau s'y lisent tous « en ligne ». Et le modèle de
`@geoleaf-plugins/routing` **nomme déjà** `network` et `timeout` parmi ses causes d'échec — la
réponse est un résultat ordinaire, pas une exception à prédire. Le runtime tente le recalcul et
**espace** ses tentatives en doublant l'attente ; ce faisant, il couvre aussi le cas qu'aucune
détection de couverture ne voit — un fournisseur joignable et cassé.

⚠️ **Quand le recalcul échoue, le guidage CONTINUE sur l'itinéraire qu'il a.** Ce n'est pas un
repli improvisé : le module de calcul hors-ligne a été **retiré en v1.0.0** de la spécification
fonctionnelle, et ce qui l'a remplacé est « guider hors couverture sur un itinéraire préparé en
couverture ». Un runtime qui s'arrêterait faute de pouvoir re-router jetterait la seule chose que
la conception dit de garder. ⚠️ L'exigence F-04.6 renvoie encore à **F-06.4**, qui appartient au
module retiré : le renvoi est mort, et c'est le paragraphe ci-dessus qui fait foi.

🛑 **Un recalcul abouti relâche l'ancre de projection ET réinitialise le détecteur — les deux,
jamais l'un sans l'autre.** Compteurs et ancre valent pour l'ANCIENNE ligne ; en hériter fait
re-confirmer une sortie au premier relevé du tracé neuf, donc redemander un recalcul aussitôt : un
itinéraire qui se recalcule sans fin.

⚠️ **Les étapes restantes se dérivent de l'index de TRONÇON**, jamais d'un décalage constant. Le
tronçon _i_ va de l'étape _i_ à l'étape _i + 1_, donc ce qui reste est `waypoints[i + 1…]`. Couper
à l'index 1 — « tout sauf l'origine » — n'est juste que sur le premier tronçon, et renverrait
silencieusement un conducteur à sa troisième étape par la deuxième.

### Ce que le plugin ne peut PAS faire lui-même

`recompute` et `decodeGeometry` sont **injectés** par l'appelant. Les deux exigent une **valeur**
de `@geoleaf-plugins/routing` — un fournisseur à appeler, un décodeur de polyline à exécuter — et
ce paquet n'en importe que des **types**, ce qui est ce qui rend la première arête plugin→plugin du
dépôt inerte. L'appelant, lui, tient déjà les deux.

---

## Suivre un circuit (1.2.0)

Un circuit est une ligne d'une couche de données. `routing` la remet à `start()` avec
`kind: "circuit"` ; sans `kind`, tout se passe comme avant.

**Aucun recalcul d'itinéraire.** Hors du circuit, le chemin du retour est le circuit : le runtime
n'appelle jamais `recompute`. `NavState` n'a pas de valeur neuve — l'état reste `rerouting` —,
parce qu'une valeur de plus casserait les `switch` exhaustifs des intégrateurs.

🛑 **Une boucle était « arrivée » au premier relevé.** Son départ et sa fin sont au même endroit :
à 15 m du départ, le point le plus proche du tracé était la fin, et `arrived` ne se quitte qu'en
arrêtant. Même défaut pour qui démarre loin du tracé avec sa fin pour point le plus proche. Deux
règles, dans `engine/circuit.ts` :

- **la position se pèse**, elle ne se prend pas au plus proche : distance au tracé, écart le long du
  tracé avec le dernier endroit connu (le départ, au premier relevé), et sens de marche. Le sens
  compte pour l'**aller-retour**, dont chaque point est deux endroits : sans lui, le restant
  remontait après le demi-tour et l'arrivée n'était jamais atteinte. Il se lit sur un déplacement
  au moins égal au seuil de sortie, pas d'un relevé au suivant, où il ne serait que du bruit ;
- **la fin n'est une arrivée qu'après un relevé sur le circuit, avant sa fin.**

**Le bandeau** (`ui/circuit-banner.ts`) remplace celui de manœuvre, qui se cache faute de manœuvre :
restant et parcouru sur le circuit ; hors du circuit, flèche, distance et point cardinal vers son
point le plus proche. La flèche tient compte de l'orientation de la carte. La sortie et le retour sont
dits une fois chacun par la région polie (clé `navigation:circuit`), jamais à chaque relevé.

**Hors du circuit, la carte suit le marcheur**, pas sa projection : à 500 m du tracé, il ne se serait
pas vu. Sans cap de la plateforme, la caméra ne tourne plus, la projection ne disant rien de sa marche.

**Le départ choisit le sens.** Bien des sentiers sont tracés depuis leur sommet. Au premier relevé, à moins
de 200 m de la fin de la ligne et plus loin de son début, le circuit se suit dans l'autre sens, et l'altitude
est redemandée dans ce sens : distance et montée restantes comptent jusqu'à l'autre bout
(`setsOffFromTheEnd`, `onTurnedRound`). Une boucle a ses deux bouts au même endroit : son sens reste celui de
la donnée.

**Le premier relevé peut avoir trente secondes** (`platform/geo.ts`). Quand la carte montre déjà la position d'un
appareil immobile, le navigateur n'a rien de neuf à dire : refuser tout relevé récent laissait le guidage en attente.

⚠️ **Limites.** Parti du milieu, ou d'une boucle prise à l'envers, le sens est celui de la donnée : le restant
augmente, sans arrivée. Faire demi-tour loin du bout d'un aller-retour n'est pas l'avoir fini : le
restant remonte.

Gardes : `src/__tests__/circuit-runtime.test.ts`, `ui-circuit-banner.test.ts`,
`e2e/143-circuit-guidance.spec.ts`.

### L'altitude et ce qu'il reste à monter (2.1.0)

L'appelant remet la ligne d'origine, altitudes comprises, par `elevationLine` : le tracé du guidage,
lui, n'en porte pas. `src/elevation.ts` demande le profil à `GeoLeaf.ElevationProfile.compute()`,
**après** le départ : le guidage ne l'attend jamais. La demande est abandonnée à l'arrêt. Sans le
greffon, sans réseau ou sans source, aucun message : le bandeau reste celui du restant et du parcouru.

Une fois le profil connu, le bandeau montre trois chiffres : restant, montée restante (↗), altitude
(▲). Une seconde ligne n'existe que pour une montée d'au moins 20 m de dénivelé : annoncée à partir de
200 m, puis suivie jusqu'à son sommet. Elle se dit une fois par la région polie (clé `navigation:climb`).

- **Le départ affiche le dénivelé du panneau de profil** : mêmes points, même boucle
  (`elevation-profile`, `climbsOf`), jamais un second calcul.
- **La montée restante ne remonte pas** : la plus petite valeur est gardée. Un recul de plus de 100 m
  le long du circuit la rend à nouveau juste, faute de quoi un faux relevé lointain l'effacerait pour
  toute la sortie.
- **Hors du circuit, aucune altitude** : elle serait celle du tracé, pas celle du marcheur.
- **Le crédit** de la source (`ui/elevation-credit.ts`) est dans le coin bas droit tant que dure le
  guidage, et part avec lui.

⚠️ **Sous 640 px, le bandeau se range à gauche** : centré, ses trois chiffres passaient sur la boussole.

⚠️ **L'altitude est celle du modèle de terrain sous le tracé**, pas celle du téléphone : entre deux
points du profil, l'écart mesuré atteint 14 m sur un versant raide.

⚠️ **Sur un très long circuit, le profil est moins fin** : son nombre de points est plafonné. Écart mesuré sur la
montée totale : 0,5 % à 28 km, 6,5 % à 74 km. Le panneau lit le même profil, donc le même chiffre.

Gardes : `src/__tests__/climb-ahead.test.ts`, `ui-circuit-banner.test.ts`, `session-wiring.test.ts`,
`e2e/238-circuit-climb.spec.ts`, `e2e/147-circuit-offline-journey.spec.ts`.

---

## API publique — `GeoLeaf.Navigation`

| Membre                | Signature                                                                                                                                                                                                                                                                                    | État                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `getConfig()`         | `(): PluginConfig`                                                                                                                                                                                                                                                                           | ✅ livré             |
| `start()`             | `(route, line, deps): void` — `deps` porte `recompute`, `decodeGeometry` et, depuis la 1.2.0, `kind` (`"route"` par défaut)                                                                                                                                                                  | ✅ livré             |
| `stop()`              | `(): void` — définitif : un recalcul en vol qui aboutit après lui est ignoré (1.1.0)                                                                                                                                                                                                         | ✅ livré, idempotent |
| `onPositionFailure()` | `(listener): () => void` — refusé, absent ou muet : la raison du capteur (`PositionFailure`), ou `far` quand la position est à plus de 5 km d'un tracé jamais rejoint et qu'aucun recalcul n'y mène ; puis `null` au relevé qui peut être suivi ; la ligne d'état du greffon l'écrit (1.1.0) | ✅ livré             |
| `isGuiding()`         | `(): boolean` — une session tourne                                                                                                                                                                                                                                                           | ✅ livré             |
| `onProgress()`        | `(listener): () => void` — un échantillon de progression par relevé accepté                                                                                                                                                                                                                  | ✅ livré             |
| `setVoiceEnabled()`   | `(on): void` — coupe ou rend les annonces de la session en cours ; couper fait taire ce qui parle                                                                                                                                                                                            | ✅ livré             |
| `isVoiceEnabled()`    | `(): boolean` — `false` quand aucune session ne tourne                                                                                                                                                                                                                                       | ✅ livré             |
| `isVoiceAvailable()`  | `(): boolean` — la plateforme sait parler ; une interface cache sa bascule sur `false`                                                                                                                                                                                                       | ✅ livré             |

Le paquet publie aussi son **contrat de types** — `GuidanceRuntime`, `GuidanceListener`,
`PositionFailure` et `PositionFailureListener`, ré-exportés depuis l'entrée. Déclarations effacées
au build, elles ne coûtent aucun octet, et ce sont elles qui typent contre le modèle de `routing`.

⚠️ **`start()` prend la ligne DÉCODÉE en second paramètre**, et ce n'est pas un confort d'appelant.
`RouteResult.geometry` est une polyline encodée ; la décoder demanderait une **valeur** de
`@geoleaf-plugins/routing`, or ce paquet n'en importe que des **types** — c'est ce qui rend la
première arête plugin→plugin du dépôt inoffensive. Recopier le décodeur ici serait un fork, ce dont
ce dépôt a une gate et une cicatrice. L'appelant a déjà la ligne décodée : c'est ce qu'il a dessiné.

⚠️ La surface reste étroite **à dessein** : chaque membre délègue à `session.ts`, sans logique
(`public-api.ts`, `INV-FACADE`), et le guidage s'entre par l'itinéraire, jamais par un bouton du
menu.

---

## Configuration

Le plugin lit **`modules.navigation`**, et cette branche est la seule (INV-CONFIG).

| Clé                       | Type      | Défaut | Rôle                                                                                                                        |
| ------------------------- | --------- | ------ | --------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                 | `boolean` | `true` | `false` : « Démarrer le guidage » n'est pas offert, `startSession` refuse                                                   |
| `arrivalRadiusMetres`     | `number`  | `30`   | sous cette distance, une étape compte comme atteinte                                                                        |
| `offRouteThresholdMetres` | `number`  | `40`   | au-delà, un relevé compte comme hors tracé                                                                                  |
| `confirmExit`             | `number`  | `3`    | relevés consécutifs avant de confirmer une sortie                                                                           |
| `confirmReturn`           | `number`  | `2`    | relevés consécutifs avant de confirmer un retour                                                                            |
| `retryAfterFixes`         | `number`  | `2`    | attente avant la première nouvelle tentative de recalcul                                                                    |
| `maxRetryFixes`           | `number`  | `8`    | plafond de l'attente, qui double à chaque échec                                                                             |
| `voiceEnabled`            | `boolean` | `true` | état de **départ** des annonces — reste commutable en session                                                               |
| `voiceAnnounceAtMetres`   | `number`  | `200`  | distance à laquelle une manœuvre est annoncée une première fois                                                             |
| `keepScreenAwake`         | `boolean` | `true` | maintient l'écran allumé pendant le guidage                                                                                 |
| `followZoom`              | `number`  | `17.5` | zoom tenu pendant le suivi — réappliqué à **chaque** relevé ; un **plafond**, borné au `maxZoom` du fond actif (ci-dessous) |
| `followPitch`             | `number`  | `60`   | inclinaison tenue pendant le suivi, en degrés                                                                               |
| `cameraMaxTransitionMs`   | `number`  | `1000` | plafond d'une transition de caméra, en millisecondes                                                                        |

🛑 **C'est le SEUL endroit où un seuil de guidage reçoit une valeur.** `snap.ts`, `off-route.ts`,
`state-machine.ts` et `runtime.ts` prennent tous les leurs en paramètres et n'en défaussent aucun :
un défaut écrit ici ET dans le module qui le lit diverge sans que rien ne rougisse, sur une quantité
que personne ne re-mesure parce que les deux côtés ont l'air de faire foi. **Un test lit les sources
du moteur et refuse toute valeur par défaut posée sur un paramètre de seuil.**

⚠️ **Une valeur hors bornes retombe sur son défaut — ni honorée, ni levée.** `confirmExit: 0` n'est
pas une confirmation plus courte, c'est son ABSENCE : chaque relevé bruité deviendrait une sortie
confirmée, donc une requête, donc un quota vidé en minutes. `arrivalRadiusMetres: -5` rendrait
l'arrivée inatteignable. Lever emporterait la carte pour une coquille dans un réglage de confort.

🛑 **Les trois clés de caméra sont arrivées le 27/08/2026, et deux d'entre elles CORRIGENT un
défaut, elles n'ajoutent pas un réglage.** `ui/camera.ts` portait `DEFAULT_PITCH = 50` et
`DEFAULT_MAX_TRANSITION_MS = 1000` en dur — dans le paquet dont cette fiche dit, quelques lignes
plus haut, qu'un seuil s'y déclare **ici et nulle part ailleurs**. Et le zoom était pire qu'en
dur : `CameraOptions.zoom` était **optionnel sans défaut**, et le seul appelant —
`ui/session-view.ts` — n'en passait aucun. **Le guidage ne cadrait donc rien** : il suivait le
point et tournait avec le cap, au zoom où l'utilisateur se trouvait, monde compris.

⚠️ **Le test-garde existait et il était VERT**, parce que son balayage s'arrêtait à `engine/`.
Il lit désormais `engine/` **et** `ui/`, et un second refuse tout membre optionnel dans
`CameraOptions` — les deux ont été vus rougir avant d'être crus. _Une garde n'est jamais plus
large que ce qu'elle lit._

⚠️ **`followPitch` et `followZoom` ont un PLAFOND, et ce n'est pas de la symétrie** : 80° est ce
que le moteur accepte (`maxPitch` de l'adaptateur), pas une préférence. Une valeur au-delà n'est
pas une inclinaison plus forte, c'est un nombre que le rendu refuse. Un pitch de **0 reste
honoré** : à plat est une inclinaison.

⚠️ **`followZoom` est un plafond, pas une promesse (1.2.1).** Sur un fond qui déclare un `maxZoom`
plus bas, la caméra tient ce niveau : au-delà, le moteur étire la dernière tuile servie — suivi à
17,5 sur des tuiles qui s'arrêtent à 16, l'écran était un aplat flou. Le niveau est lu à **chaque**
relevé (le fond peut changer en cours de trajet) par l'accès public
`GeoLeaf.Baselayers.getActiveLayer()` : `maxZoom` de la définition du fond, ou l'ancien
`options.maxZoom` d'un préréglage de fournisseur (`ui/camera.ts`). Sans hôte, sans fond actif, ou sur
un fond qui n'en déclare aucun — un style vectoriel, net à tout zoom —, `followZoom` s'applique tel
quel.

⚠️ **`maxRetryFixes` sous `retryAfterFixes` n'est PAS hors bornes** : chaque valeur est
individuellement valide, seule leur **relation** est fausse — laissée telle quelle, l'attente
rétrécirait à chaque échec au lieu de croître. Le plafond est relevé au plancher, **après** le
contrôle des bornes ; l'inverse comparerait une valeur qu'on allait jeter.

⚠️ **`offRouteThresholdMetres` doit rester plus large que `arrivalRadiusMetres`.** Un véhicule garé
à une livraison est couramment plus loin de la route que de l'étape ; si les deux se croisent,
chaque arrivée se lit comme une sortie de tracé.

🛑 **Pas de `showButton`, ni de fonction de menu.** Le guidage s'ouvre depuis le panneau d'itinéraire
de `routing`. `enabled: false` y retire « Démarrer le guidage », et
`startSession` refuse aussi pour un appel d'API.

---

## L'interface — bandeau de manœuvre et caméra suivie

📱 **Au téléphone (≤ 40 rem), le bandeau se lit (1.0.5).** La distance et son unité sont insécables
(« 250 m » se coupait en deux lignes), la rue passe sur sa propre ligne, et les commandes avec la
ligne d'état descendent en bas, au-dessus des crédits : à une hauteur fixe, elles
chevauchaient un bandeau dont la hauteur dépend du nom de rue.

`src/ui/{maneuver-banner,maneuver-labels,camera}.ts`, livrés le 21/08/2026,
**câblés le 22/08/2026** par `src/ui/session-view.ts`.

### 🛑 Ils ont été écrits, testés, publiés en types — et INJOIGNABLES pendant un jour

Entre les deux dates, **rien n'importait ces trois fichiers**. Ni `session.ts`, ni la façade, ni
un hôte : le manifeste n'expose qu'un point d'entrée, donc aucun sous-chemin ne pouvait les
atteindre non plus. Une session démarrait, le moteur tournait, la progression s'émettait, et
**rien n'était dessiné**.

⚠️ **Trois instruments étaient verts dessus, et c'est la partie qui se généralise.** La suite de
bout en bout n'interrogeait que l'API — `state.guiding`, les états traversés —, donc son oracle ne
pouvait pas distinguer « le guidage marche » de « le guidage marche et n'affiche rien ». Knip tient
pour utilisé tout ce qui est atteignable depuis les `exports` du manifeste, et les `.d.ts` en font
partie. Et une tâche de revue nommée « code mort, doublons, **code non câblé** » avait été marquée
faite. **Le défaut a été trouvé en comptant des importeurs** — le seul des trois angles qui pouvait
le voir.

Ce qui a été ajouté avec le câblage, parce qu'il en avait besoin :

| Pièce                                  | Ce qu'elle rend                                                                               |
| -------------------------------------- | --------------------------------------------------------------------------------------------- |
| `src/engine/maneuver.ts`               | la manœuvre **à venir** et sa distance — la borne du pas SUIVANT, jamais celle du pas courant |
| `GuidanceView` + `onView`              | un second canal, distinct de `onProgress` : position projetée, cap, secondes écoulées         |
| `src/ui/session-view.ts`               | le montage — ancre dans le conteneur de carte, abonnement, démontage                          |
| `src/ui/session-controls.ts`           | ce que le conducteur commande — arrêt, reprise, voix, ligne d'état                            |
| `src/__tests__/session-wiring.test.ts` | **le test qui manquait** : `session.ts` n'en avait aucun                                      |

🛑 **`NavProgress.stepIndex` était un `0` littéral** aux deux points d'émission du runtime. Un champ
toujours nul est indiscernable d'un champ que personne ne lit — jusqu'au jour où quelque chose le
lit. Câbler le bandeau est ce qui l'a lu.

⚠️ **Pourquoi un second canal plutôt que quatre champs de plus sur `NavProgress`** : ce type
appartient à `@geoleaf-plugins/routing` et voyage avec le modèle d'itinéraire. Une position
projetée et un cap résolu sont l'état de travail d'un moteur de guidage, pas des propriétés d'un
trajet — les y mettre imposerait l'interne d'un rendu à tout consommateur d'une route. Le partage
garde aussi `onProgress` stable : un intégrateur qui écoute l'avancement n'est jamais touché par ce
dont le bandeau a besoin.

### 🛑 Aucun markup n'est produit, et c'est plus fort qu'échapper

Le contenu vient d'un fournisseur : nom de route, manœuvre, modifier. `GeoLeaf.Security.escapeHtml`
existe et est monté — mesuré, pas supposé. Mais échapper sert à rendre une chaîne sûre **dans du
markup**, et ce module n'en produit aucun : chaque chaîne venue du fournisseur est écrite en
`textContent`. Une chaîne assignée ainsi ne peut pas devenir un élément, un attribut ni un
gestionnaire, quoi qu'elle contienne — c'est une propriété de l'assignation, pas d'un appel qu'il
faut penser à faire. **Un test lit la source des deux modules et refuse tout `innerHTML`.**

### La phrase est composée LOCALEMENT, jamais reprise du fournisseur

`RouteStep.instruction` est optionnel, et l'instance publique d'OSRM n'émet **aucun narratif** — un
bandeau bâti dessus serait vide pour tout utilisateur de ce moteur. ⚠️ Et quand un fournisseur en
donne un, il est dans la langue qu'on lui a demandée, pas celle de l'interface : l'afficher ferait
changer le bandeau de langue selon le moteur qui a répondu. La manœuvre et le modifier forment un
vocabulaire clos ; composer depuis eux donne une seule voix sur tous les moteurs. Le nom de route
vient bien du fournisseur, comme **donnée**, sur sa propre ligne.

🛑 **Ce qu'un moteur nomme à part, le conducteur le fait comme un virage.** OSRM et l'IGN disent
`end of road` au bout d'une rue et `continue left` quand la voie tourne en gardant son nom. Le bandeau
disait « Poursuivez » au premier, « Continuez tout droit » au second. `maneuver-labels.ts` les dit comme
`turn`, dit `turn straight` tout droit, `uturn` comme un demi-tour, et `fork slight left` comme
`fork left`. Une bretelle (`on ramp`, `off ramp`) dit son côté de la même façon, et « tout droit » se dit
« Continuez tout droit ».

⚠️ Le nom de voie dépend du moteur : BRouter n'en donne aucun, et la ligne reste vide.

### ⚠️ Les jetons sont normalisés avant d'indexer quoi que ce soit

Un modifier d'OSRM contient un **espace** — `slight left`. Dans un nom de classe, l'espace en crée
une seconde ; dans une clé i18n, il empêche la résolution. Et c'est le cas grave : l'utilisateur lit
alors le **repli** et le croit juste. **Une phrase générique qu'on prend pour la bonne est pire
qu'un blanc, qui se voit.** Le repli est donc nommé (« Poursuivez »), jamais le jeton brut — et
« la clé rendue telle quelle » compte comme une absence, certains hôtes répondant la clé.

### 🛑 La caméra est cadencée sur les RELEVÉS, jamais sur la boucle de rendu

Un `requestAnimationFrame` réveillerait le GPU soixante fois par seconde pendant tout le trajet, sur
un appareil qui tient déjà un verrou d'écran et une veille GPS, souvent débranché. Les positions
arrivent à ~1 Hz : **tout ce qui est entre deux relevés est inventé**, il n'y a aucune information
nouvelle à rendre. Un test lit la source pour refuser `requestAnimationFrame` et `setInterval` —
l'économie n'est gratuite que si personne ne remet la boucle « pour la fluidité ».

⚠️ La transition est **plafonnée** : un mouvement qui dure plus que l'intervalle tourne encore quand
le suivant commence, donc chacun arrive en retard et la caméra traîne de plus en plus.

⚠️ **`bearing` est OMIS quand il n'y a pas de cap, jamais mis à zéro.** L'appareil retire `heading`
précisément à l'arrêt ; mettre 0 ferait pivoter la carte plein nord à chaque feu rouge.

### 🛑 Le mode immersif — et pourquoi il appartient au CŒUR

`src/ui/immersive.ts`, posé et retiré par `attachSessionView` / `detach`. Livré le 27/08/2026.

Le guidage prend l'écran : il demande `GeoLeaf.UI.setImmersive(true, { fullscreen: true })`, et le
cœur retire l'en-tête, le ruban, les volets et la barre d'état, et demande le plein écran sur
`document.documentElement`. Le bandeau de manœuvre garde ainsi le haut de la carte.

⚠️ **Le z-index du bandeau reste sous celui du badge de partage de position**
(`.gl-position-share-badge`, même parent, même coordonnée), dont le rôle est de ne pas pouvoir être
manqué pendant que des données de localisation quittent le navigateur. Le bandeau **descend** quand
un badge est là.

⚠️ **Le plein écran est un BEST-EFFORT et le guidage n'en dépend jamais.** Le geste qui démarre
une session est un clic, mais le bundle se charge paresseusement entre les deux : un import plus
lent que la fenêtre d'activation transitoire fait refuser la demande. Masquage du chrome et plein
écran sont **deux mécanismes**, et le premier est déjà acquis quand le second échoue.

⚠️ **Un cœur sans `setImmersive`** laisse le guidage se dérouler, son interface à l'écran : l'absence
est **journalisée une fois**, jamais avalée par un `?.()`.

### 🛑 Le tracé se voit à travers les bâtiments 3D du fond (1.1.1)

`src/ui/see-through-buildings.ts`, posé et retiré par `attachSessionView` / `detach`.

Avec un relief, le moteur drape les couches au sol, traits compris, puis les teste contre la
profondeur écrite par les bâtiments : un tracé rangé AU-DESSUS d'eux reste caché par ceux qui se
dressent devant. Sous une caméra inclinée, le trait s'arrêtait juste après l'angle. Sans relief, le
moteur dessine le trait par-dessus les bâtiments : il n'y a rien à corriger, et rien n'est touché.

**Deux gestes, et aucun ne suffit seul.** Un bâtiment transparent écrit quand même sa profondeur :
baisser l'opacité ne rend pas le trait (vérifié sur capture). Les couches extrudées du fond sont
donc aussi dessinées APRÈS la dernière couche au sol ; le tracé est dessous, et se voit au travers.

- **Le fond seulement.** Une couche extrudée déclarée par l'intégrateur garde son rang et sa
  peinture, que le cœur tient ; elle peut donc encore cacher le tracé.
- **Aucune couche d'itinéraire n'est nommée** : ce paquet ne dessine pas de tracé et ne sait pas
  quelle couche le porte. La règle « après toute couche au sol » n'a pas besoin de le savoir.
- **Tout est rendu** à la fin de la session et quand le relief s'éteint : opacité déclarée et place
  dans l'ordre. Un changement de fond efface ce qui était écrit ; le `styledata` suivant le réécrit,
  et retient les valeurs du nouveau fond.

**Écartés** : masquer les bâtiments (la 3D du fond disparaît pour tout le trajet) et un second trait
de rappel (ce paquet ne dessine pas de tracé, et un trait drapé serait caché comme le premier).

### 🛑 Les crédits restent lisibles pendant le guidage (1.1.1)

`src/ui/credit-clearance.ts` publie la hauteur du coin bas-droit du moteur sur le conteneur de la
carte, dans `--gl-nav-credit-clearance`, tenue par un `ResizeObserver`. L'avertissement de début de
session et, au téléphone, les commandes se placent au-dessus : six lignes de crédit dépassaient les
6 rem où se tenaient « Annonces vocales » et « Arrêter le guidage ». C'est le COIN qui est mesuré et
non un crédit : il porte celui du fond et celui de l'itinéraire.

### La flèche du conducteur — la rotation est DÉLÉGUÉE au moteur

`src/ui/position-arrow.ts`, livré le 27/08/2026. Jusque-là, **une session ne dessinait aucun
marqueur de position** : la position de l'utilisateur était le centre de la carte, implicitement.

Le marqueur passe par la couture d'adaptateur du cœur (`createMarker` / `updateMarkerPosition` /
`removeMarker` / `setMarkerRotation`), celle qu'utilise déjà la capacité `geolocation` — aucune
source MapLibre n'est créée ici, la frontière tient.

🛑 **`rotationAlignment: "map"`, et l'angle passé est le cap BRUT.** L'implémentation évidente lit
le cap de la carte à chaque relevé et écrit `rotate(heading − bearing)`. Elle est fausse, et
démontrablement : le moteur réapplique déjà cette expression **à chaque frame rendue** pour un
marqueur aligné sur la carte, son `_update` étant abonné à `move`. La calculer une fois par relevé
fige la flèche pendant que la caméra tourne encore — **dans un virage à 90°, elle pointe à 90° du
vrai pendant tout le virage**, c'est-à-dire au seul moment où on la regarde. Déléguer respecte
aussi la règle du paquet : ni `requestAnimationFrame`, ni intervalle.

⚠️ **L'icône est du SVG PUR, jamais un `<div>` d'enveloppe.** L'adaptateur assainit `icon` contre
une liste blanche SVG qui ne contient pas `div` ; l'enveloppe serait retirée en silence, en
emportant la forme. La rotation ne touche pas non plus la racine du marqueur : c'est le nœud sur
lequel le moteur écrit sa propre `transform` de placement.

⚠️ **Sans cap, la rotation est laissée telle quelle**, jamais remise à zéro — même piège que le
`bearing` de la caméra, même remède.

⚠️ Le disque bleu de la capacité `geolocation` **s'efface** pendant le guidage : deux marqueurs de
position au même pixel se lisent comme un défaut d'affichage.

### 🛑 L'icône de manœuvre peignait un CARRÉ PLEIN

`css/geoleaf-navigation.css` déclarait `mask-size`, `mask-repeat` et `mask-position` sur
`.gl-nav-banner__icon` — et **aucun `mask-image`**, ni générique, ni par manœuvre. Sans masque, la
règle `background: currentcolor` peint le bloc entier : un carré de 2 rem, à la place de la flèche.
Rien ne pouvait le voir — les classes sont assemblées à l'exécution, donc invisibles à toute
analyse statique.

⚠️ **L'ORDRE DE DÉCLARATION des masques porte du comportement.** `maneuver-banner.ts` pose deux
classes de **même** spécificité (`--turn` ET `--left`) ; à spécificité égale, c'est la dernière
déclarée **dans la feuille** qui gagne, jamais la dernière écrite dans l'attribut. Les
modificateurs sont donc déclarés **d'abord** — ils portent la direction et servent de défaut aux
manœuvres qui n'ont volontairement pas de masque (`turn`, `continue`, `new-name`, `end-of-road`, et les bretelles
`on-ramp` et `off-ramp`, dont le masque propre dessinait une sortie à droite avec une flèche à gauche) —
et les manœuvres qui se décrivent seules **ensuite**, pour qu'un `arrive` + `left` rende un point
d'arrivée et non une flèche à gauche.

---

## Ce que le conducteur commande — `src/ui/session-controls.ts`

🛑 **Une session prenait l'écran sans rendre la main.** Aucune interface n'appelait `stop()` : à
l'arrivée, le conducteur restait sous un bandeau « 0 m » jusqu'au rechargement de la page. La
recette contre un vrai moteur l'a montré, parce que l'E2E appelait `stop()` par l'API.

| Commande         | Quand                                          | Effet                                         |
| ---------------- | ---------------------------------------------- | --------------------------------------------- |
| Arrêter          | toute la session                               | `stopSession()`                               |
| Terminer         | `arrived`, même bouton                         | `stopSession()` : l'arrivée attend le geste   |
| Continuer        | `waypoint-reached` uniquement                  | `continueToNextLeg()` sur le runtime          |
| Annonces vocales | toute la session, si la plateforme sait parler | coupe ou rend la voix, état en `aria-pressed` |

🛑 **`waypoint-reached` n'avait aucune sortie.** `continueToNextLeg` n'avait d'appelant que dans les
tests : dès la première étape intermédiaire, plus d'arrivée et plus de détection de sortie de
tracé, le bandeau continuant d'avancer comme si de rien n'était. Deux sorties existent désormais,
et la seconde compte autant que la première, puisqu'on ne demande pas de toucher un écran en
conduisant : le bouton, et `releaseLeftStop` dans le runtime, qui libère l'étape quand le relevé
s'en éloigne de plus de trois rayons d'arrivée. Le seuil laisse garé un véhicule au bruit du GPS.

🛑 **La pastille du conducteur (1.1.0, décidé le 02/12/2026).** Chevron bleu sur disque blanc ombré,
44 px, couché à plat sur la carte inclinée (`pitchAlignment: "map"`, core ≥ 3.23.0), couleur
propre au greffon (`--gl-nav-position-color`, bleu `#1a73e8` par défaut) et non l'accent du thème :
la flèche de 28 px d'avant prenait le brun d'un thème brun et se réduisait à un trait à 60°.
Rendu vérifié en clair, sombre et Pixel 7 (`ui/position-arrow.ts`, `css/geoleaf-navigation.css`).

🛑 **Une attente survit à l'écran caché (1.1.0).** Un retour au premier plan ne restaure jamais la
progression — l'application a pu dormir vingt minutes, et le relevé suivant reprojette tout. Mais
`waypoint-reached` et `arrived` ne sont pas une progression : ils attendent le geste, ou, pour une
étape, que le véhicule s'en éloigne, ce que le relevé suivant voit encore. Jusqu'à la 1.1.0, un écran
éteint à une étape la libérait, et une arrivée redevenait `navigating` (`state-machine.ts`, `suspend`).

⚠️ Une étape quittée hors du tracé reste projetée sur le tronçon terminé. `session.nextLeg` empêche
le recalcul de renvoyer vers l'étape qu'on vient de servir.

⚠️ Chaque tronçon finit par un `arrive`, y compris avant la dernière étape. `session-view.ts` le
renomme `stop` (« Étape ») sur un tronçon intermédiaire : lu « Arrivée » à mi-parcours, le mot est
faux. `GuidanceView.finalLeg` porte l'information.

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Les comportements propres au lecteur d'écran sont décrits dans la sous-section qui suit.

- **Annonces.** La manœuvre est dite une fois, quand elle change, par la région polie partagée —
  jamais la distance qui décompte ; le bandeau n'est pas une région vivante (ci-dessous).
- **Voix.** La bascule « Annonces vocales » n'est posée que si la plateforme sait parler ; son nom
  est constant, son état est porté par `aria-pressed` (ci-dessous).
- **Clavier.** Les commandes de session sont des boutons ordinaires (§Ce que le conducteur
  commande) ; l'avertissement de début de session est une région, pas un `alertdialog`, et ne
  bloque pas le guidage (§L'avertissement de début de session).
- **Focus.** Le bouton qui lance la session part avec l'interface. S'il l'avait, le focus va à
  « J'ai compris », puis à « Arrêter le guidage » ; à la fin, il revient à ce bouton, sinon à la
  carte. Un focus resté visible n'est pas déplacé.
- **Langue.** Chaque libellé vient du dictionnaire du paquet ; la phrase de manœuvre est composée
  localement, jamais reprise du fournisseur (§La phrase est composée LOCALEMENT).
- **Gardes.** `e2e/112-a11y-surfaces.spec.ts` (bandeau ouvert, scanné par axe),
  `e2e/118-reflow-and-spacing.spec.ts` ; `src/__tests__/ui-announcer.test.ts`,
  `ui-session-controls.test.ts`, `ui-banner-camera.test.ts`.

### Ce que le lecteur d'écran entend — la manœuvre, une fois (05/12/2026)

🛑 **Le bandeau n'est plus une région vivante.** Il était `role="status"` / `aria-live="polite"`,
et il est redessiné à chaque relevé : la distance qui décompte le faisait relire en entier chaque
seconde. Il reste visuel ; `ui/maneuver-banner.ts` dit la manœuvre **une seule fois**, quand elle
change, par la région polie partagée de la page (`announce` de `@geoleaf/host-runtime`, clé
`navigation:maneuver`) — la manœuvre et le nom de la voie quand il y en a un, jamais la distance,
périmée une seconde plus tard. La manœuvre se reconnaît, comme pour la voix, à la RÉFÉRENCE de son
`RouteStep`.

⚠️ **D'où une condition sur le renommage en « Étape ».** `session-view.ts` copiait l'`arrive`
intermédiaire en un objet neuf à chaque relevé : la voix comme l'annonce, qui reconnaissent une
manœuvre à sa référence, la redisaient relevé après relevé. La copie est désormais mémorisée par
étape (une `WeakMap`), et la même étape rend le même objet.

**La bascule « Annonces vocales »** (`navigation.session.voice`) est posée dans les commandes de
session seulement quand la plateforme sait parler (`available` de `ui/announcer.ts`) : une commande
qui ne ferait rien est pire qu'aucune. Son nom est constant, son état est porté par `aria-pressed` —
et barré à l'écran quand la voix est coupée ; un nom qui basculerait entre « couper » et « rétablir »
dirait l'état deux fois, la seconde à l'envers. Elle part de l'état de la session (`voiceEnabled`,
défaut inchangé) et suit `GeoLeaf.Navigation.setVoiceEnabled()`.

## Ce que le guidage DIT quand il ne peut pas recalculer

Livré le 22/08/2026. `NavProgress` porte `rerouteFailure` — la cause de la dernière
tentative refusée, parmi celles que nomme le modèle de `@geoleaf-plugins/routing`.

🛑 **« Hors trajet » et « hors trajet, et je ne peux pas recalculer faute de réseau » étaient le
MÊME état à l'écran.** Ils appellent pourtant l'inverse l'un de l'autre : dans le premier cas on
attend quelques secondes que le nouvel itinéraire arrive ; dans le second on n'attend rien, et
mieux vaut revenir sur ses pas pendant qu'on sait encore où l'on est.

⚠️ Le champ est **omis** plutôt que mis à `null` quand il n'y a rien à signaler —
`rerouteFailure: null` se lit « il y a eu un échec, sans cause », ce qui n'est l'état de personne.
Et il est **effacé** dès qu'un recalcul aboutit : un motif qui survit à sa cause laisse un
avertissement permanent sous un guidage qui remarche depuis vingt minutes.

🛑 **Jusqu'au 31/10/2026, cet écart restait le même à l'écran.** Le motif était émis et ses phrases
(`navigation.reroute.*`) étaient au dictionnaire, mais aucune interface ne les lisait. La ligne
d'état de `session-controls.ts` les affiche, en `rerouting` seulement : revenu sur le tracé, le
conducteur n'a plus rien à lire même si le motif subsiste.

### 🛑 `online` est un INDICE, jamais un PRÉDICAT

`navigator.onLine` dit qu'un **lien** existe, pas que quelque chose répond : un portail captif, un
fournisseur hors service et une barre de réseau s'y lisent tous « en ligne ». Le runtime ne
l'interroge donc **jamais** pour décider s'il tente un recalcul — il tente, et lit la réponse.

Ce que l'événement `online` apporte est autre chose : _quelque chose vient de changer, ça vaut la
peine de réessayer maintenant_. Il **raccourcit l'attente en cours**, il n'autorise ni ne refuse
une tentative.

Un moteur qui **lève**, ou dont le tracé porte une position hors de la Terre, compte comme un échec
ordinaire : l'itinéraire suivi reste, et l'attente s'allonge (`engine/runtime.ts`).

L'arbitrage se décide sur ce que coûte une erreur : un faux positif coûte une requête, qui échouera
et relancera l'espacement ; un faux négatif aurait coûté une attente **entière** alors que le
réseau était revenu — et c'est le seul des deux que l'utilisateur ressent, assis à un carrefour à
attendre un itinéraire.

⚠️ **L'espacement n'est PAS remis à son plancher.** Sur un réseau qui va et vient — un tunnel, une
vallée, une zone blanche traversée par intermittence —, chaque bascule remettrait le compteur à
zéro et l'espacement ne s'appliquerait plus jamais : on retrouverait exactement les rafales qu'il
existe pour éviter, et précisément là où la couverture est la pire.

### Une quatrième API de plateforme, et où elle vit

`window.addEventListener("online")` vit dans **`src/platform/`**, avec les trois autres, bien que
`PLATFORM-ISO` ne la garde pas nommément. La propriété que cette gate protège n'est pas sa liste :
c'est « un portage natif remplace ces fichiers et rien d'autre ». Une API touchée ailleurs la casserait
sans qu'aucune gate ne le dise — et la gate resterait **verte**, ce qui est pire que si elle
n'existait pas.

---

## Le point d'entrée — et son garde est l'ABSENCE du handler

Livré le 21/08/2026. `navigation` est enregistré **paresseux** dans l'`init.js` de
l'application ; le bouton qui le charge vit dans le panneau de `@geoleaf-plugins/routing`.

🛑 **Aucun `registerLazyForAction`, délibérément.** Un guidage n'a rien à suivre tant qu'aucun
itinéraire n'existe : un bouton du menu serait un contrôle qui ne fait rien la plupart du
temps, et c'est pour exactement cette raison que `navigation` ne déclare aucune fonction. Le point
d'entrée vit là où vit l'itinéraire.

🛑 **Le panneau ne crée AUCUN bouton quand le handler n'est pas fourni** — plus fort qu'un bouton
caché ou désactivé. « Ça existe, mais pas pour vous » est faux : un intégrateur qui n'a pas installé
le plugin n'a pas cette fonctionnalité, et sa forme grisée l'enverrait chercher un réglage qui
n'existe pas.

🛑 **Une session s'arrête avec l'application** (`scripts/probe-remount-other-plugins.mjs`).
`registerPluginModule` (`@geoleaf/host-runtime`) inscrit un
`destroy` qui appelle `GeoLeaf.Navigation.stop()` — lu sur le namespace, idempotent, sans effet
quand aucune session ne tourne — sur les deux chemins de chargement ; sur le chemin tardif, qui est
celui de l'application livrée, il faut un core ≥ 3.14.2. Le montage suivant **ne reprend pas** la
session : un guidage se relance par le geste qui l'a lancé. Gardé par
`src/__tests__/entry-lifecycle.test.ts` et `e2e/75-remount-plugins.spec.ts`.

⚠️ **La disponibilité se teste par `isLazyAvailable`, JAMAIS par `isLoaded` seul** (`isLoaded`
ne fait qu'admettre en plus un plugin déjà chargé). Un plugin paresseux n'entre au registre qu'après
son chargement, et le seul geste qui le chargerait est ce bouton : gater sur `isLoaded` cacherait le
point d'entrée derrière la condition qu'il sert à satisfaire. C'est le piège que la section
« Chargement » de [`CDC_routing.md`](CDC_routing.md) décrit pour `routing`, rencontré depuis l'autre
côté.

### `recompute` et `decodeGeometry` sont des FERMETURES de l'appelant

Les deux exigent une **valeur** de `@geoleaf-plugins/routing` — un fournisseur à appeler, un codec
de polyline à exécuter — et ce paquet n'en importe que des **types**. Les lire sur
`GeoLeaf.Routing` fonctionnerait, c'est le canal sanctionné, mais cette surface ne porte ni codec ni
« calcule ceci » : il aurait fallu l'y ajouter pour un seul appelant. Le panneau, lui, tient déjà
les deux.

⚠️ **L'état de session vit dans `src/session.ts`, pas dans la façade** (`INV-FACADE`). Une façade
qui tient un état est une façade qu'on ne peut plus lire pour apprendre ce qu'est la surface : la
surface et sa machinerie s'y entremêlent.

## 🛑 Deux adaptateurs sur trois n'étaient reliés à RIEN

Câblés le 27/08/2026. Jusque-là, `platform/wake-lock.ts` et `platform/voice.ts` n'étaient importés
par **aucun fichier de production** — seulement par leurs tests. Donc `keepScreenAwake: true` et
`voiceEnabled: true`, documentés dans cette fiche et présents dans les deux profils du dépôt,
**ne faisaient rien** : l'écran s'éteignait en roulant, aucune manœuvre n'était annoncée.

⚠️ **C'est exactement le défaut que le §L'interface raconte avoir corrigé pour la caméra et le
bandeau** — écrits, testés, publiés en types, et injoignables. Deux modules y sont restés six jours
de plus, sous les mêmes instruments verts : knip tient pour utilisé tout ce qui est atteignable
depuis les `exports` du manifeste, et une suite qui interroge l'API ne distingue pas « le guidage
marche » de « le guidage marche et se tait ». **Le seul angle qui l'a vu, les deux fois, est de
compter les importeurs.**

### Où chaque moitié est câblée, et pourquoi pas ailleurs

| Moitié         | Domicile          | Motif                                                                                                                                                                                                                               |
| -------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verrou d'écran | `session.ts`      | Ce n'est pas ce qu'une session **dessine**, c'est ce qu'elle **tient** — au même titre que le runtime à côté. Et il doit survivre à une vue qui n'a jamais pu s'attacher : l'écran doit rester allumé qu'il y ait un bandeau ou non |
| Annonces       | `ui/announcer.ts` | Même cadence, mêmes échantillons et **mêmes deux composeurs de libellés** que le bandeau. Le poser près du module d'état aurait imposé un second abonnement à `onView` pour des données que la vue tient déjà                       |

🛑 **Le verrou de l'ancienne session est relâché AVANT d'en prendre un neuf.** Il installe un
écouteur `visibilitychange` ; un redémarrage qui sauterait la libération laisserait un écouteur
vivant **par session** pour la vie de la page, chacun redemandant un verrou pour un trajet fini, et
aucun d'eux joignable pour l'arrêter.

⚠️ **L'acquisition n'est jamais attendue.** Un verrou est refusé sur une origine non sûre, sur
batterie faible, sous une politique — tout cela est ordinaire. Un guidage qui attendrait, ou même
qui avertirait, serait pire qu'un écran qui s'éteint.

### 🛑 L'identité d'une étape est son OBJET, jamais son index

Une manœuvre s'annonce **exactement une fois**. La clé évidente est l'index de l'étape, et elle est
fausse dans le seul cas qui compte : après un recalcul, l'index 0 désigne une **autre** étape d'un
**autre** itinéraire, et s'y fier laisserait muette la première manœuvre du tracé neuf — celle qui
compte le plus, puisqu'on vient d'annoncer au conducteur qu'il est hors trajet.

Le moteur passe `ahead.step` à la vue, c'est-à-dire l'objet `RouteStep` pris tel quel dans le
tronçon : la référence est stable tant que l'itinéraire l'est, et change à l'instant où il est
remplacé. **Les deux moitiés de la règle en découlent gratuitement.**

⚠️ **Une manœuvre est marquée annoncée MÊME quand la voix est coupée.** Ne la marquer qu'après une
parole réussie ferait dire la manœuvre à l'instant où quelqu'un rétablit le son, si loin après le
virage soit-il.

⚠️ Une étape **plus courte que le seuil** est déjà dedans quand elle devient la suivante : elle est
donc annoncée immédiatement. Ce n'est pas un cas limite, c'est le comportement juste — attendre un
franchissement qui n'aura pas lieu la laisserait silencieuse.

### Les unités PARLÉES ne sont pas celles du bandeau

`navigation.voice.unit.metres` vaut « mètres » là où `navigation.unit.metres` vaut « m ». Ce n'est
pas une duplication : **un synthétiseur lit « m » comme la lettre**, et « dans deux cents m » n'est
pas une phrase. Deux sorties, deux jeux de libellés. La phrase se compose par un motif
(`navigation.voice.ahead`, `{0}` et `{1}`) plutôt que par concaténation, parce que l'ordre de la
distance et de la manœuvre change d'une langue à l'autre.

⚠️ **L'annonce ne porte PAS le nom de la voie.** Le bandeau l'affiche, comme donnée, sur sa propre
ligne. Le dire exigerait un second motif par langue — « tournez à gauche SUR x » ne se compose pas
avec tout le vocabulaire clos — pour un gain que la distance et la manœuvre rendent déjà.

---

---

⚠️ **Le README du paquet est la surface la plus LUE, et aucune gate ne la compare à la
configuration réelle.** Il part dans le tarball npm, il est immuable une fois publié, et
`check-config-coverage` ne le regarde pas — elle compare le schéma, l'inventaire et le code, trois
surfaces internes. Mesuré le 22/08/2026 : il documentait **2 clés sur 11**. La table y est
désormais complète ; c'est une relecture qui l'a corrigée, pas un instrument, et rien n'empêche la
divergence de revenir.

---

## 🛑 L'avertissement de début de session — et sa seconde phrase n'est pas juridique

`src/ui/session-notice.ts`, posé par `attachSessionView` à chaque session.

La première phrase est celle qu'on attend : la route et ses conditions réelles priment sur
l'itinéraire proposé. Elle se dit brièvement. Sur un circuit, elle parle du terrain et du balisage : le code de la
route n'y dit rien d'utile.

Jusqu'au premier relevé, la ligne d'état dit que la position est attendue : sans elle, « Suivre le tracé » ne
changeait rien à l'écran et passait pour un échec.

**La seconde est celle pour laquelle ce bandeau existe.** La géolocalisation en arrière-plan est
**impossible en navigateur** — iOS l'interrompt au verrouillage, Android gèle les onglets — donc le
guidage s'arrête dès que l'application cesse d'être ce que l'écran montre. ⚠️ **Un opérateur qui ne
le sait pas met son téléphone en poche et le découvre EN ROULANT**, au moment précis où il ne peut
pas y répondre. La limite était écrite dans cette fiche ; elle n'était dite **à l'utilisateur**
nulle part.

### Pourquoi il ne BLOQUE pas le guidage

La construction évidente conditionne `start()` à un accusé de réception. Elle est fausse : la veille
de position ne s'ouvrirait qu'après un tapotement, donc **le premier relevé — celui qui place le
conducteur sur le tracé — serait celui que personne n'a attendu.** Le moteur tourne derrière
l'avertissement ; l'accusé congédie le bandeau, pas la session.

### Pourquoi `role="region"` et non `alertdialog`

`alertdialog` piège le focus et exige une réponse avant tout le reste. Un piège à focus au moment
où quelqu'un s'apprête à conduire est le pire endroit possible pour en poser un. `region` avec un
nom l'annonce à un lecteur d'écran dans l'ordre du document et laisse la carte utilisable derrière.

### Il reste au-dessus des messages de la carte (19/12/2026)

Le cœur affiche ses messages au bas de l'écran, par-dessus tout. Relevé par un crédit de deux lignes,
l'avertissement tombait dans leur place et son bouton, focalisable, disparaissait dessous (WCAG 2.4.11).
Sa position a donc un plancher (`.gl-nav-notice`, `geoleaf-navigation.css`) : un message tient sous lui.
Gardé par `e2e/145-guidance-credits-and-buildings.spec.ts`, à toutes les hauteurs de crédit.

### 📱 Au téléphone, les commandes se posent AU-DESSUS de l'avertissement (05/12/2026)

Sous 40 rem, les commandes de session descendent en bas de la carte, là où l'avertissement
s'affiche aussi : il couvrait « Annonces vocales » et « Arrêter le guidage », et un focus clavier
posé sur eux était masqué. Tant qu'il est affiché, `ui/session-notice.ts` publie sa hauteur sur le
conteneur de la carte, dans la variable `--gl-nav-notice-height`, tenue à jour par un
`ResizeObserver` (un téléphone tourné, une traduction plus longue) ; `.gl-nav-controls` se place à
cette hauteur plus 0.5rem au-dessus du bas de l'avertissement. Au retrait de l'avertissement, la variable
est retirée et les commandes descendent à sa place : `max(8.25rem, 5.25rem + la hauteur des crédits)`, donc
**au-dessus de l'échelle**, qui repose sur les crédits (§ Les crédits restent lisibles pendant le guidage).
À une demi-ligne des crédits, elles en coupaient le zoom ; à 4.5rem, la ligne des coordonnées que l'échelle
prend en plus sous 768 px quand le profil les montre. Le jeton posé à l'exécution est déclaré dans
`scripts/verify-css-tokens.cjs`.

### Pourquoi à chaque SESSION et non une fois par page

La spécification le dit, et le motif survit à la répétition : la limite d'arrière-plan est
exactement le genre de fait qu'on lit une fois, qu'on approuve, et qu'on a oublié au troisième
trajet. Un avertissement montré une fois par installation est montré à celui qui a installé.

## Frontières

- **Vers le cœur** : par `globalThis.GeoLeaf.*` uniquement (INV-NS).
- **Vers `routing`** : dépendance npm déclarée, **types seulement**. Aucune valeur importée.
- **Vers le navigateur** : par `src/platform/` uniquement, gaté par `PLATFORM-ISO`.
- **Vers le rendu** : par la couture du cœur. Aucune source MapLibre créée ici.
- **Vers le CHROME de l'hôte** : par `GeoLeaf.UI.setImmersive` uniquement. Ce paquet ne vise
  **aucun** sélecteur du cœur ni du shell d'application depuis sa feuille — sauf
  `.gl-user-location-marker`, nommé sur place avec son motif : un plugin qui masquerait lui-même une
  pièce de l'interface le ferait sans que celle-ci puisse le savoir ni le tester.
