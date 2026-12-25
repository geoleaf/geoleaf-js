---
type: spec-capacite
title: offline — le moteur hors ligne, et la façade que pilote son interface
capability_id: offline
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 51cbde73b
date: 25 décembre 2026
---

# offline — le moteur hors ligne, et la façade que pilote son interface

**Type :** capacité in-core · **Code :** `packages/core/src/capabilities/offline/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (952824b34, 51cbde73b).** Une passe d'envoi qui remplace une version écrite ailleurs le dit par un seul avertissement (OF-39, §Le remplacement se dit à l'écran). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (a7f999478).** Une opération coupée pendant son envoi compte parmi les dues et se dit en attente ; la file la reprend passé le délai de grâce. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (3e5f5f34b).** La bande dit « 1 attend une autre session » quand la dernière passe n'a retenu qu'une saisie (`ui.sync.other_session_one`). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (a442e66ca, e6c767098, 3386681d8).** Une file illisible se dit (`SyncStatus.unread`) ; le cache liste une table `profiles/<ce profil>/…` à l'adresse du profil. `3386681d8` : réécriture de typage, sans effet sur le comportement. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (b2c46b8ef, 6dc5cc1a4).** `c979f1f91` : la préparation lit `describedLayers` et prend la configuration et les styles, sans la donnée, des couches lues en ligne quand le profil n'a pas de paquet (OF-05). `02ff9f39f` : la liste des origines d'écriture devient lisible d'un greffon (OF-32). `b2c46b8ef` : TSDoc. Relu et inchangé : le reste. `6dc5cc1a4` : découpage de fonctions internes, aucun comportement décrit ici ne change.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (dc1f67c0a).** La lecture de la file par la restauration a sa fonction (`_readActiveEntries`) ; aucun comportement ne change. Relu : OF-37.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (a6776923b).** Un enregistrement dit s'il vient de l'appareil (`FeatureRecord.device`, `db/device-record.ts`) : tant qu'aucun rapatriement n'est conclu, la source de la couche fait foi, et la restauration remet dessus les saisies en file puis ce qui a été envoyé. OF-37 et l'abandon d'une saisie sont réécrits. Non relu : le téléchargement, le cache de tuiles et l'éviction, que ce commit ne touche pas.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (clôture du couloir core).** La passe d'envoi de la file (`write/push-engine.ts`) est découpée en étapes nommées, et son décompte passe dans `write/push-drain-tally.ts` (journal de la passe, rapport rendu) ; aucun changement de comportement, l'horloge reste lue après la file. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (c70843d22, 4db8d9cc3).** Membre neuf `GeoLeaf.Storage.getWriteAddressRefusal(layerId)` : le motif du refus de l'adresse d'écriture d'une couche, demandé avant toute saisie. La bande de synchronisation dit combien de saisies la dernière passe a retenues pour une autre session (`ui.sync.other_session`). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (11569c911).** Le cache hors ligne liste une table de jointure à l'adresse où le moteur la lit : chemin relatif placé dans le dossier du profil (`placeTableInProfile`). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fusion de main).** `9a94909a1` est une fusion : elle réunit, sans rien y ajouter, les commits des deux branches, chacun déjà couvert par une estampille ci-dessous. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Un comportement change : un rejet sans message pendant la mise en cache d'un profil rend l'erreur enrichie (`isQuotaError: false`) et non plus un TypeError. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (JSON reçu lu membre par membre).** `bc40286eb` : la préparation hors ligne lit un style de carte, un TileJSON, un fichier de taxonomie et une config de couche membre par membre ; une source ou un calque `null` n'arrête plus l'énumération, un bloc `icons` en liste ne déclare aucun sprite, une config de profil dont le corps n'est pas un objet est dite telle. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lecteurs qui vérifient).** `99124d6a8` : le calculateur de cache n'étend l'emprise qu'avec des positions de deux nombres finis (`[null, null]` tirait l'emprise vers 0, 0) et saute un anneau, une partie ou une entité `null`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (contre-recette des profils de démonstration).** `fc9fa171e` : copie sans jeton rendue à un fichier de profil sur échec réseau (OF-38) ; liste différée élargie aux modules chargés à la demande (OF-28). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (magasin de saisies seules, core 3.32.0).** `d23cbd511` : un magasin qui ne porte que des saisies non envoyées, sans rapatriement conclu, se lit comme jamais rapatrié — OF-37. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (réunion de deux lignes de travail).** `0ded85168` réunit dans le sujet deux séries de changements menées à part, chacune décrite par son paragraphe ci-dessous ; aucune ne défait l'autre. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (adresse d'écriture, core 3.32.0).** `26553969d` : `write.endpoint` est jugé avant toute requête — ni requête ni fragment, origine admise par l'hôte — et ses filtres sont construits par `URL` ; membre public neuf `Sync.setWriteOrigins` (OF-32). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (couche tardive, fichiers d'à côté, core 3.32.0).** `41601a28d` : les saisies en attente sont restaurées sur une couche chargée après le démarrage, à `geoleaf:layer:added` — OF-18 ; la préparation d'un profil prend les tables d'une jointure et le FlatGeobuf d'une couche à greffon lue en entier, type `binary` stocké en octets — OF-36. Le reste de la fiche, relu, reste vrai.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre** — `31071be50` ne touche du sujet que des commentaires : des citations de suites de test passées de `.js` à `.ts`, dont les treize dernières. Le code ne change pas.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre** — `5fac634b7` ne touche du sujet que des commentaires : les citations de suites de test passées de `.js` à `.ts`. Le code ne change pas.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre (couche raster, core 3.27.0).** `d4b01c210` : les tuiles d'une couche raster qui déclare `offline` — OF-31. Le reste de la fiche, relu, reste vrai.

> ⚠️ **Ce que l'estampille du 08/12/2026 couvre (jointure, core 3.25.0).** `f51b17e3b` : la table d'une jointure est rangée par le rapatriement de sa couche — OF-30. Le reste de la fiche, relu, reste vrai : le rapport du rapatriement ne change pas.

> ⚠️ **Ce que l'estampille du 06/12/2026 couvre (revue finale de la recette, core 3.23.1).** `3c74e841a` : sous réseau muet, le report monte (30 s, 2 min, 8 min) sans entamer le budget, compteur en mémoire par entrée (§budget) ; `72333168d` : une entrée réarmée repart du premier palier. Relu et inchangé : le reste.

> ⚠️ **Puis, le même jour** — deux correctifs du lot suivant. `3abdd4a7d` : « Arrêter » pendant le
> rapatriement n'écrit plus de manifeste, et `geoleaf:cache:completed` part de `cacheProfile` à la
> fin du geste (OF-07, §Événements). `8528742de` : une page rapatriée traverse le worker sans borne
> de 10 s (§règle des origines). Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 02/12/2026 couvre** — six correctifs de la recette finale, core 3.23.0,
> chacun vu rouge avant son correctif. `9fcb48b10` : un réseau muet n'entame plus le budget de rejeu
> (§budget). `4d14e8e10` : `applyEdit` ne lève plus quand la base échoue. `eac45ff3d` : la relecture
> d'un conflit porte la marque `write.auth` (OF-22). `be860bd70` : une création sous une clé nue de
> l'hôte n'a pas d'identité serveur. `e448eb754` : `requeueAll` ne relance que le profil actif
> (OF-24). `38175c888` : après un 401, « Synchroniser » reste offert (`banner`). `1e1a67885` ne
> retire qu'un tag `@module` de l'en-tête de `write-auth-mark.ts`. Relu et inchangé :
> le reste.

> ⚠️ **L'estampille du 30/11/2026 est collatérale, à un texte près.** `13bfe26b1` met en anglais les messages d'erreur et de journal de la capacité. Un seul se voit : l'échec de délai d'un profil, affiché tel quel par `offline-ui`, passe par le libellé `storage.error.profileTimeout` (six langues) au lieu d'un texte français en dur. Relu : le reste est inchangé.

> ⚠️ **Ce que la dernière estampille du 20/10/2026 couvre — trois commits du core 3.18.0.** `2295b12c2`
> resserre le type d'un paramètre de `pull/source-key.ts`, sans effet ; `6e2357b23` :
> le cache rapatrié et l'état de rapatriement portent leur source — une couche ne lit, et un
> rapatriement ne balaie, que ce que sa propre source a servi — ligne OF-26. `103d90a6a` : un conflit
> archivé porte le profil de son écriture, et `listConflicts` / `clearConflicts` ne couvrent que le
> profil actif sauf `{ allProfiles: true }` — ligne OF-27. Aucune montée de schéma. OF-25 corrigée :
> elle disait ces trois magasins hors périmètre. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille précédente du 20/10/2026 couvrait — un commit du core 3.18.0.** `1a3902f22` : une
> saisie ne se dessine que sous son profil — la restauration du boot ne lit que les entrées du profil
> actif, et la lecture locale écarte une entité que seul un autre profil réclame ; `pendingDeletions`
> devient `layerQueueView` — ligne OF-25. Aucune montée de schéma. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille précédente du 20/10/2026 couvrait — un commit du core 3.18.0.** `b494a12b1` : une
> écriture en file porte son profil, et le vidage, les compteurs, le bandeau, `listPendingEdits()` et
> la sortie de quarantaine ne lisent que le profil actif ; un verrou Web Locks sérialise le vidage
> entre onglets — ligne OF-24. Aucune montée de schéma : la base reste en v7. Relu et inchangé : le
> reste.

> ⚠️ **Ce que la dernière estampille du 04/10/2026 couvre — un commit du core 3.15.0.** `f5f75621e` :
> une saisie de la SESSION porte le liseré « en attente », plus seulement ce que le boot restaure —
> ligne OF-23. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille précédente du 04/10/2026 couvrait — un commit du core 3.15.0.** `eae92b293` :
> en fin de rapatriement, la couche affichée qui déclare `offline.enabled` est relue du magasin —
> écrit sous `pullLayer()`, « La couche affichée suit ». Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 04/10/2026 couvre — quatre commits du core 3.15.0.** `dc3032fe3` :
> la règle d'origine de la préparation lit les déclarations AVANT d'admettre l'origine de la page —
> écrit dans « La règle ». `6b0d3c00a` : les relais de `Storage.DB` sont typés par le registre des
> modules, trois relais corrigés, et le téléchargeur ne stocke plus un corps JSON `null` ou
> primitif — écrit sous `updateImageUploadStatus`. `1bba2c8b1` : `listPendingEdits()` rend le motif
> d'une saisie mise de côté, et les trois sorties de quarantaine émettent
> `geoleaf:offline:quarantine-exited`, une remise en file demandant sa passe — écrit sous
> `requeueAll()`, au retour de session et à §Événements. `5182488ac` : `Storage.prefetchVerdict(url)`
> et `preparation.refusedOrigins` — écrit dans « La règle » et à la table du contrat exposé. Relu
> et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 01/10/2026 couvre — quatre commits.** `6f2ad8f54` : la migration v3
> des images sort d'`indexeddb.ts` (`db/local-images-v3.ts`) et ne peut plus faire avorter la
> montée ; ses gardes sont partagées avec la réparation v7 (`db/upgrade-guards.ts`) — écrit dans
> la section de la montée. `f4ad0a07f` : une saisie en
> échec est tentée QUATRE fois (`MAX_REPLAY_ATTEMPTS`), le palier de 8 minutes est enfin attendu.
> `08015cf6a` : une création acquittée par un tableau sans sa ligne est relue par son identité
> cliente au lieu d'être déclarée synchronisée sans identité serveur. Les deux sont écrits dans
> les sections concernées, avec leur commit. `089cfb6d2` touche
> `write/outbox-drain-triggers.ts` : les deux causes manuelles — `banner`, le bouton du bandeau,
> et `cache-modal`, celui de la fenêtre hors ligne — entrent dans `DrainCause` et passent la
> pause qui suit un 401. « Un envoi demandé à la main n'est jamais retenu » n'était vrai que de
> `Storage.pushOutbox()` ; ce l'est désormais de ces deux boutons. Sur une session toujours
> morte, chaque appui écarte une saisie de plus en `authRequired`, que la reconnexion remet en
> file. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 28/09/2026 couvre.** `3977a152b` ne touche de cette capacité que
> trois `@example` : celui de `discardQuarantined` (`write/quarantine-api.ts`), qui listait par un
> `Storage.listPendingEdits` inexistant et lisait `id` au lieu d'`entryId` ; celui de
> `requeueableReasons`, qui lisait un motif qu'aucune liste publique ne rend ; celui de
> `listPendingEdits` (`db/indexeddb.ts`), qu'a fait mordre le typage des membres du cycle
> d'écriture dans `global.d.ts`. Aucun comportement ne bouge. Relus et inchangés : les sections
> de `requeueableReasons()` et de `discardQuarantined()`, qui ne recopient aucun exemple. La
> projection publique du cycle d'écriture est désormais `packages/core/docs/OFFLINE_WRITE_CYCLE.md`.

> ⚠️ **Ce que l'estampille du 26/09/2026 ajoute.** La **session d'écriture au pré-vol** —
> §`preflight()` (le champ `session`, le paragraphe qui disait « la session n'y est pas », réécrit),
> la ligne OF-21 et §`GeoLeaf.Sync` : la couture où le détenteur du jeton s'inscrit, la borne de
> temps du lecteur, l'effet sur le verdict. Adossée à `preflight.test.ts` et
> `session-reader-seam.test.ts`, vus rougir par mutation, et prouvée sur le bundle livré
> (`e2e/66`). Relus et inchangés : le reste de §`preflight()`, §Événements (aucun événement neuf).

> ⚠️ **Ce que l'estampille du 19/09/2026 ajoute.** La **convergence du rapatriement** et le **delta
> déclaré** — §`pullLayer()` et ses cinq propriétés, §Le branchement dans le TÉLÉCHARGEMENT (la zone
> qui borne), §La convergence et le delta déclaré — et la **fusion d'une édition partielle**
> (§`local_images`). Chacun est adossé à un test vu rouge avant son correctif —
> `pull-converges.test.ts`, `partial-edit-keeps-feature.test.ts`,
> `cache-manager-orchestration.test.ts`, `offline-delta-opposability.test.ts` —, les gardes neuves
> re-vues rouges par mutation, et prouvé sur le bundle livré (`e2e/53`, `e2e/54`). Relues et
> inchangées : §Configuration (aucune clé de `modules.offline` ne bouge ; la clé neuve est une clé
> de COUCHE), §Événements (aucun événement neuf), §Le schéma de la base locale (aucune montée de
> version : la marque vit dans `offline.pullState`, un magasin existant). Ré-estampillée sur
> `694377e8c`, un correctif de typage sans effet de comportement : la relecture de `mark` et de
> `scope` sans `as unknown`, le `@param tombstones` de l'écriture d'une page. Ré-estampillée sur
> `3bb6da6c4` : « Arrêter » atteint le rapatriement — §Le branchement dans le TÉLÉCHARGEMENT et la
> ligne OF-07 le disent, prouvé à la souris par `e2e/55`. Ré-estampillée sur `d8615d59d` : une
> couche qu'un rapatriement complet laisse vide s'affiche vide au lieu de retomber sur `data.*`
> — §La convergence et le delta déclaré le dit, et le contrat de `null` change avec.

> ⚠️ **Ce que cette estampille couvre, et ce qu'elle ne couvre pas.** Elle couvre le
> **rapatriement par tranches** de R9 (06/09/2026) et les sections qui le décrivent — §`pullLayer()`
> et ses trois propriétés, §Le rapatriement par TRANCHES, §Le branchement dans le TÉLÉCHARGEMENT, la
> ligne `pulledPartial` de la table des statuts et la ligne `geoleaf:offline:pull-progress` de la
> table des signaux. **Deux phrases de cette fiche y sont devenues fausses et ont été reprises** :
> le pull ne consomme plus `fetchOgcApiFeatures`, et la coupe locale « conservée à dessein » a été
> retirée avec son motif. 22 mutations vues rouges ; la suite qui les porte est
> [`layer-pull.test.ts`](../../../packages/core/__tests__/capabilities/offline/layer-pull.test.ts),
> section ⑩.
>
> Elle couvre aussi les **cinq mécanismes du drain** réécrits le 02/09/2026 — les quatre trous bouchés, plus la session
> morte qui prend son propre motif et arrête le drain — et les sections qui les décrivent — budget de rejeu
> et report, reprise des entrées `inFlight`, lecture d'un 409, vérification du second envoi, et la
> ligne `requeueAll()` du §Contrat exposé. Chacun est adossé à un test **vu rouge avant le
> correctif puis re-vu rouge par mutation du correctif** — la suite qui les porte est
> [`push-engine.test.ts`](../../../packages/core/__tests__/capabilities/offline/push-engine.test.ts),
> section ⑧.
>
> Elle ne couvre **pas** le reste de la fiche : les **cinq** énoncés drapeautés de la table
> §Fonctionnalités ont été re-vérifiés au commit `fab770b1` (01/09/2026) — OF-04, OF-05, OF-07,
> OF-17, OF-18, **les cinq étaient périmés** (voir le bloc dédié) —, et le reste remonte à la
> vérification du **28/07/2026** (`1a8f7137`). Une estampille qui prétendrait couvrir 900 lignes
> relues serait exactement le genre d'énoncé que ce champ existe pour empêcher.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Ce système se lit en DEUX fiches, et la coupure suit une frontière de PAQUET, pas de
> commodité.** Celle-ci décrit le **moteur** — base locale, cache, téléchargement, synchronisation,
> éviction — et la façade `GeoLeaf.Storage` que pose `packages/core/src/kernel/storage/facade.ts`.
> Son **unique interface utilisateur** est publiée séparément :
> [`CDC_offline-ui.md`](../plugins/CDC_offline-ui.md).
>
> **Le core ne connaît pas ce plugin, et ne le connaîtra pas.** Mesuré : les seules mentions de
> `offline-ui` sous `capabilities/offline/` sont des **commentaires** — comptés par `grep -rn "offline-ui" packages/core/src/capabilities/offline/`, jamais recopiés ici —, zéro import, zéro
> référence d'exécution, zéro condition sur sa présence. C'est la règle `no-plugin-in-core`, tenue.

---

## Périmètre

### Ce que la capacité fait

Elle **télécharge un profil pour un usage hors réseau** — couches, tuiles, sprites, icônes — dans une
base locale du navigateur, en suit la progression, **évince** ce qui dépasse le budget, et **rejoue**
les objets créés hors ligne quand le réseau revient.

### Ce qu'elle ne fait pas

- **Elle n'a pas de fenêtre.** Sa seule interface est la bande de synchronisation posée en tête de
  la carte (`ui/sync-banner.ts`, clé `banner`) ; la fenêtre de cache, ses tableaux et ses boutons
  sont dans l'autre fiche.
- **Elle n'a ni `config.ts`, ni `public-api.ts`, ni `module.ts`** — trois absences du patron, toutes
  motivées. Voir §Une capacité sans trois de ses six fichiers.
- **Elle ne connaît aucun plugin pour rejouer.** Le rejeu est dans le cœur : `write/push-engine.ts`
  envoie la file, et `write/outbox-drain-triggers.ts` le déclenche. Le **gestionnaire déposé** par
  [`editor`](../plugins/CDC_editor.md) au travers du seam `Sync` ne sert que le bouton de rejeu
  manuel d'`offline-ui` (OF-17).
- **Elle n'est pas chargée au démarrage.** Son moteur arrive par **import dynamique**, hors du
  chemin de boot.
- **Elle ne prépare pas les tuiles d'élévation.** Un fond `offline: true` qui déclare un relief
  (`terrain`) ou un ombrage (`hillshade`) est préparé sans elles, et s'affiche à plat hors réseau.
  Décidé le 15/10/2026 : ces tuiles viennent le plus souvent d'un serveur d'élévation tiers, et
  la préparation ne l'aspire pas en masse — la démo publique refuse déjà, pour la même raison, un
  cache de tuiles actif. Le guide des configurations (§11) et le README des fonds le disent.

---

## Une capacité sans trois de ses six fichiers

Le patron du dépôt compte six fichiers d'échafaudage. Celle-ci en a **trois**, et chaque absence a
son motif — inscrit dans le code, pas ici.

| Fichier                 | Présent | Ce qui tient sa place                                                                                                                |
| ----------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `offline-capability.ts` | ✅      | —                                                                                                                                    |
| `install.ts`            | ✅      | —                                                                                                                                    |
| `lifecycle.ts`          | ✅      | —                                                                                                                                    |
| `config.ts`             | ❌      | `config-seam.ts` — un **lecteur générique par chemin**, pas un porteur de défauts. La configuration est **poussée** par l'installeur |
| `public-api.ts`         | ❌      | La surface publique est `GeoLeaf.Storage`, posée par le **kernel**, pas par la capacité                                              |
| `module.ts`             | ❌      | Pas de `createModule` : la capacité s'exécute comme une **étape du cycle de vie partagé**                                            |

⚠️ **Le motif de l'absence de `config.ts` n'est PAS redupliqué ici.** Il vit dans
`NO_CONFIG_ACCESSOR` (`__tests__/capabilities/scaffold-taxonomy.test.ts`), qui est la liste que la
gate d'échafaudage lit. Conséquence directe : le garde de cette fiche **saute** sa vérification du
défaut _appliqué_, faute de lecteur à interroger — seul le défaut _annoncé_ est confronté.

---

## Fonctionnalités

| ID    | Fonctionnalité                                                                                           | Entrée                                                                                                                                     | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Code                                                                                                                                                                                                    |
| ----- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OF-01 | Chargement **dynamique** du moteur                                                                       | Gate ouvert                                                                                                                                | Le moteur arrive par `import()`, hors du chemin de démarrage — c'est ce qui rend la capacité gratuite quand elle est éteinte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `offline-capability.ts` → `loader`, `offline-engine-entry.ts`                                                                                                                                           |
| OF-02 | Étape de cycle de vie partagé, **rang libre**                                                            | Configuration fusionnée                                                                                                                    | 🛑 Cette ligne disait « **après `pwa`** / Position au manifeste / L'ordre est un contrat » jusqu'au 08/08/2026 — **réfuté** par `packages/core/__tests__/presets/shared-lifecycle-order.test.ts` (7.4). Le gate qui tient la dépendance est `modules.pwa.enabled`, lu dans le sac fusionné : disponible quel que soit le rang. Le sous-motif produit (« sans l'ouvrier de service, le cache n'aurait rien pour servir ») est vrai au niveau **produit** et ne justifie pas la position — l'enregistrement du SW est de toute façon différé de 3 s                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `install.ts` → `sharedLifecycle`                                                                                                                                                                        |
| OF-03 | Double gate : la capacité **et** `pwa`                                                                   | Configuration fusionnée                                                                                                                    | Les deux doivent être actives. La dépendance est vérifiée **à la main**, pas par le registre — voir §Dépendances. `pwa` **absente du bundle** : refus au boot, avec une erreur (3.20.6). `Introspection.getCapabilityStatus()` le reflète : `offline` y vaut `enabled: false` tant que `pwa` est absente ou éteinte (3.20.6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `install.ts`, `lifecycle.ts`                                                                                                                                                                            |
| OF-04 | Téléchargement d'un profil complet                                                                       | `cacheProfile(profileId)`                                                                                                                  | ✅ **RÉSOLU.** Tuiles, sprites, glyphes, icônes **et GeoJSON de couche** en base locale. Le chemin de donnée est résolu par `layerDataPath()`, qui accepte la forme **brute** (`data.directory` + `data.file`, celle des configs sur le disque) comme la forme **normalisée** (`dataFile`, produite par `packages/core/src/kernel/config/profile-loader.ts`) — la dérivation est centralisée là et non refaite sur place, précisément pour n'avoir pas deux endroits libres de diverger. Le fichier est ensuite placé sous le profil par `resolveProfileDataPath()` (`utils/general/profiles-base-path.ts`), la règle du chargeur de démarrage : la clé mise en cache est l'adresse que la carte demande, URL absolue et `../` compris (03/12/2026). ⚠️ Cette ligne a dit « **PAS les couches** […] jamais mis en cache » jusqu'au 08/08/2026 : vrai à sa date, périmé à la clôture de `collecte-terrain-offline`. La tâche **8.9** a ajouté la branche manquante — une instance de `layerTemplates` porte sa config **en ligne**, n'a donc aucun `configFile`, et traversait l'énumérateur sans produire une seule ressource                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `cache/cache-manager.ts`, `cache/downloader.ts`, `utils/general/layer-data-path.ts`                                                                                                                     |
| OF-05 | Énumération des ressources avant téléchargement                                                          | Profil                                                                                                                                     | ✅ **RÉSOLU.** La liste est calculée d'abord et **inclut les couches** : le volume annoncé et la barre de progression portent la donnée métier. ⚠️ Cette ligne a dit le contraire — « exclut les couches », volume « systématiquement sous-évalué » — jusqu'au 08/08/2026, par simple dérivation d'OF-04 : elle était fausse **parce que** celle du dessus l'était, pas pour une cause propre. La racine `mapping.json` n'entre dans la liste que là où le chargeur de profil la demande lui-même (profil légacy avec une couche `normalized: false`) ; demandée sans condition jusqu'à 3.20.5, elle coûtait à tout profil modulaire un 404 retenté à chaque préparation. D'une couche que la sélection nomme dans `describedLayers` (lue en ligne seulement ou par emprise), seuls la configuration et les styles sont pris, et rien quand le profil est servi avec son paquet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `cache/resource-enumerator.ts`, `cache/calculator.ts`                                                                                                                                                   |
| OF-06 | Progression, en deux régimes                                                                             | Téléchargement, purge                                                                                                                      | Deux signaux distincts — un pour le remplissage, un pour le vidage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `cache/progress-tracker.ts`, `db/layers.ts`                                                                                                                                                             |
| OF-07 | Annulation d'un téléchargement en cours                                                                  | `cancelDownload()`                                                                                                                         | ✅ **RÉSOLU (clôture de S3c), ÉLARGI le 19/09/2026 au geste entier** — voir §Le branchement dans le TÉLÉCHARGEMENT : l'arrêt atteint aussi le rapatriement des entités, et la confirmation de la fenêtre est cliquable. Un arrêt n'émet **que** `geoleaf:cache:cancelled`, le résultat dit `cancelled`, et aucun manifeste n'est écrit par-dessus celui d'un téléchargement antérieur (3.20.6 pour les ressources ; pour un arrêt pendant le rapatriement des entités, depuis 3.23.0 seulement — `geoleaf:cache:completed` part désormais de `cacheProfile`, à la fin du geste ; jusqu'en 3.20.5, les ouvriers sortaient par `break` sans lever, et le téléchargeur émettait ensuite `geoleaf:cache:completed` avec un résumé complet — deux signaux contraires). Le téléchargement s'arrête **et** l'interface en est informée : l'émetteur de production vit dans `packages/core/src/capabilities/offline/cache/cache-manager.ts`, aux côtés du commentaire qui raconte son ajout. ⚠️ Cette ligne a dit « **deux écouteurs et zéro émetteur de production** — le seul `dispatchEvent` du dépôt est dans un **test** » jusqu'au 08/08/2026, alors que le §Annulation de cette même fiche décrivait déjà l'ajout : **la fiche se contredisait elle-même**, et c'est la table qui avait tort                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `cache/cache-manager.ts`, `cache/fetch-manager.ts`                                                                                                                                                      |
| OF-08 | Reprise sur erreur réseau                                                                                | Échec ponctuel                                                                                                                             | Nouvelle tentative avec temporisation croissante plutôt qu'abandon                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `cache/retry-handler.ts`                                                                                                                                                                                |
| OF-09 | Garde d'URL                                                                                              | Ressource à récupérer                                                                                                                      | Les URL sont filtrées avant d'être demandées                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `cache/url-guard.ts`                                                                                                                                                                                    |
| OF-10 | Budget d'octets, avec **éviction**                                                                       | `maxCacheBytes`                                                                                                                            | Après chaque téléchargement, les enregistrements les moins récemment mis en cache sont évincés jusqu'à tenir dans le budget                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `cache/cache-manager.ts`                                                                                                                                                                                |
| OF-11 | Budget désactivable                                                                                      | `maxCacheBytes: 0`                                                                                                                         | Aucune éviction — c'est la valeur qui **éteint** le mécanisme, pas un budget nul                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `cache/cache-manager.ts`                                                                                                                                                                                |
| OF-12 | Sélection de couches persistée                                                                           | Choix de l'utilisateur                                                                                                                     | La sélection survit d'une session à l'autre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `cache/storage.ts`                                                                                                                                                                                      |
| OF-13 | Résolution du style et des tuiles                                                                        | Style du fond                                                                                                                              | Les tuiles nécessaires sont déduites du style, pas déclarées à la main                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `cache/style-resolver.ts`, `cache/tile-math.ts`                                                                                                                                                         |
| OF-14 | Base locale en modules enregistrés                                                                       | —                                                                                                                                          | Images, couches, préférences — et depuis la **v4** `features` (une entité par enregistrement) et `outbox` (la file d'écritures qui a remplacé `sync_queue`, retiré depuis) : un module par entrée de `DBModulesRegistry`, un registre **interne** (plus de global)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `db/db-modules-registry.ts`                                                                                                                                                                             |
| OF-15 | Signal de dépassement de quota navigateur                                                                | Écriture refusée                                                                                                                           | Un signal dédié, distinct d'une erreur générique                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `db/layers.ts`                                                                                                                                                                                          |
| OF-16 | File de synchronisation                                                                                  | Objets créés hors réseau                                                                                                                   | ✅ **RÉSOLU le 02/08/2026.** La charge utile atterrit. Le défaut n'était pas dans `db/sync.ts` (retiré depuis avec `sync_queue`) — ses `?? null` sont des filets — mais dans la **façade** `packages/core/src/capabilities/offline/db/indexeddb.ts`, qui remappait `operation.data` vers `poiData` alors qu'aucun des trois appelants n'utilisait cette forme, et qui n'avait **aucun slot pour `payload`**, lu par `editor-sync-replay`. La façade est devenue un passe-plat ; les trois appels étaient corrects tels quels. ⚠️ La ligne de roadmap disait d'aligner le PLUGIN sur l'implémentation : la mesure l'a inversée                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `db/outbox.ts`, `db/local-edit.ts`                                                                                                                                                                      |
| OF-17 | Rejeu par gestionnaire **déposé**                                                                        | `Sync.registerHandler(id, handler)`                                                                                                        | 🛑 **RÉ-OUVERTE PUIS REFERMÉE AUTREMENT le 05/09/2026 (R7).** Cette case a dit « RÉSOLU — le drain est AUTONOME et vit dans `editor` » : le FAIT était juste, le MOTIF ne tenait pas. « Le rejeu exige le plugin qui a créé les entités, ce qui est acquis par construction » suppose deux choses fausses — `Storage.applyEdit` est **publique**, donc l'outbox a des écrivains que l'éditeur ne connaît pas ; et le plugin est chargé **paresseusement**, donc une session rouverte avec des saisies dues ne drainait qu'au retour de l'éditeur. Une application sans lui ne vidait **jamais** sa file. **Le déclenchement est désormais in-core** : `write/outbox-drain-triggers.ts` arme quatre déclencheurs — `online` natif, `visibilitychange`, l'initialisation du stockage (l'armement lui-même) et un tic périodique —, et `initSyncReplay`/`destroySyncReplay` ont été **supprimés du plugin dans le même commit**, faute de quoi le dépôt aurait porté deux armeurs du même drain. ⚠️ Le fait d'origine reste vrai : `getHandler` n'a toujours aucun appelant in-core, et le seam `Sync` ne sert que le bouton de rejeu manuel d'`offline-ui` — plus, depuis R7, le registre **distinct** des étapes pré-drain (`registerBeforeDrain`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `kernel/shared/sync-handler-seam.ts`, `kernel/shared/drain-hooks-seam.ts`, `api/geoleaf.sync.ts`, `write/push-engine.ts`, `write/outbox-drain-triggers.ts`                                              |
| OF-18 | Restauration des objets locaux au démarrage                                                              | Couches chargées **et** application prête                                                                                                  | ✅ **RÉSOLU (3.3 puis 4.7).** La cause principale est tombée avec OF-16 : `poiData` n'est plus `null`. Et **4.7 a supprimé le filtre par vocabulaire de producteur** — le module lit l'`outbox`, qui ne parle qu'un seul vocabulaire entity-generic : « il n'y a plus rien à filtrer, ni personne à écarter ». Une géométrie tracée hors réseau avec l'éditeur est donc réaffichée. La charge utile vient du magasin `features`, plus de l'entrée. ⚠️ Cette ligne a annoncé « PARTIELLEMENT résolu » avec `POI_KINDS` écartant l'éditeur comme « étranger » jusqu'au 08/08/2026 — **`POI_KINDS` n'existe plus**, il ne survit que dans un commentaire. ⚠️ Le nom `poi-restore` est un abus depuis 4.7 : il restaure des **entités**, quel que soit le plugin qui les a saisies. **Une couche chargée après le démarrage est restaurée à son chargement (3.32.0)** — changement de thème, couche allumée : la passe du démarrage ne voit que les couches déjà là, et une saisie faite sur une couche d'un autre thème restait en file et hors de la carte après rechargement. **Un moteur hors ligne arrivé après le démarrage a sa passe (24/12/2026)** : la restauration ne s'accrochait qu'aux deux événements du démarrage, et la saisie restait comptée sans être dessinée jusqu'au rechargement ; une passe part aussi à `whenReady()`. Chaque `geoleaf:layer:added` reçoit une passe bornée à cette couche, jouée quand le magasin des couches la tient (l'événement part pendant la construction, avant l'enregistrement des entités : cherchée environ trois secondes, puis abandonnée — tuiles, raster, chargement en échec) ; des couches prêtes ensemble partagent une passe, donc une lecture de la file, et une couche déjà restaurée n'est ni réécrite ni annoncée de nouveau 🛑 **L'identité aussi — 27/09/2026.** Une création est stockée comme le formulaire l'a soumise, sans `id` ni `properties.id` : sa seule identité est la CLÉ de son enregistrement. La restauration la fusionnait sans identité, et `mergeFeatures` ne dédoublonne jamais une entité sans id : une copie de plus par passe — deux copies mesurées sur le bundle livré (`e2e/68`) —, introuvables par `getFeatureById`, non éditables. Elle porte désormais `serverId ?? localId` de son enregistrement (`db/features.ts`, `presentRecordFeature`), comme la lecture locale d'une couche (`getLayerFeatureCollection`) : l'id serveur d'abord, sans quoi une création poussée puis modifiée hors réseau s'afficherait à côté de la ligne du serveur. La lecture locale est prouvée jusqu'au bout sur le bundle livré : relue depuis l'appareil au rechargement, une création en file se sélectionne, et son déplacement rejoint la création (`e2e/68`, vu rouge en retirant le tampon du bundle servi). 🛑 **La pastille « en attente » quitte l'entité poussée — 27/09/2026.** La restauration cuit `_syncStatus: "pending"` dans l'entité qu'elle remet sur sa couche (le contour orange) ; la poussée n'écrivait la réponse du serveur que dans l'ENREGISTREMENT, et la pastille restait jusqu'au rechargement. Le drain appelle désormais `clearRestoredStatus` (le module qui la pose la retire), sur l'identité que la restauration a donnée — calculée sur l'enregistrement ENVOYÉ, donc la clé client d'une création poussée —, sauf si l'entité a été modifiée pendant l'envoi : elle reste due, et garde sa pastille | `poi-restore/poi-restore-boot.ts`, `poi-restore/poi-restore.ts`                                                                                                                                         |
| OF-19 | Signal de disponibilité                                                                                  | Base ouverte                                                                                                                               | `_markReady()` débloque l'attente côté interface — c'est le rendez-vous des deux paquets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `lifecycle.ts`                                                                                                                                                                                          |
| OF-20 | Démontage                                                                                                | Fin de cycle partagé                                                                                                                       | Exécuté **avant** celui de `pwa`, en ordre inverse du montage. ⚠️ Le **mécanisme** est réel (`packages/core/__tests__/config/s15-modules-storage-init.test.ts` l'asserte) ; sa **conséquence** ne l'est pas — SLO-06 mesure le démontage invariant sous les deux ordres. Symétrie, pas dépendance                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `install.ts` → `sharedTeardown`                                                                                                                                                                         |
| OF-21 | La session d'écriture, **dite par son détenteur** (3.11.0)                                               | `Sync.registerSessionReader(reader)`                                                                                                       | `Storage.preflight()` porte `session` — `valid`, `expired` ou `absent`, l'expiration quand elle est connue et, depuis 3.32.0, `subject` quand le lecteur nomme qui la tient (OF-33) — et une session `expired` ou `absent` rend le verdict `degraded`. Le cœur n'authentifie rien : le connecteur s'inscrit quand il tient la session (`auth.endpoint`), un hôte `getToken` s'inscrit lui-même. Un emplacement, la dernière inscription gagne ; un lecteur qui jette ou ne répond pas en deux secondes laisse `session` à `null` sans retenir le reste                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `kernel/shared/session-reader-seam.ts`, `api/geoleaf.sync.ts`, `report/preflight.ts`                                                                                                                    |
| OF-22 | Ce qu'une couche dit de l'authentification de ses écritures — `write.auth` (3.15.0)                      | `write.auth: "none"` ou `"bearer"` sur la couche                                                                                           | `none` : chaque requête de l'écriture porte la déclaration — la relecture d'un conflit comprise, depuis le 02/12/2026 —, membre `geoleafWriteAuth` de son `init` — le cœur ne peut pas nommer qui tient le jeton, il le dit donc SUR la requête, et le connecteur n'y pose aucun jeton. `bearer` : tant que le lecteur de session (OF-21) répond `absent`, la saisie n'est pas envoyée — elle reste `pending`, hors de `attempted`, budget intact — et la passe la COMPTE dans `heldForSession` puis continue : une saisie d'une couche `none`, derrière elle dans la file, part. Dès le premier refus, toute saisie `bearer` de la passe est retenue, même si la session s'ouvre en cours de passe — c'est ce qui garde l'ordre des écritures d'une entité, dont la clé `(layerId, localId)` ne traverse pas deux couches. Une retenue ne suspend PAS les déclencheurs automatiques : la saisie repart seule au retour de la session. Lecteur absent, muet, en échec, ou session `expired` : la saisie part. Clé absente ou valeur inconnue : rien ne change, aucune marque. Preuve de la chaîne entière sur le bundle livré, drain du cœur → requête reçue, bandeau compris : `e2e/80-write-auth-chain.spec.ts` (backend routé, mode `auth.endpoint` — le banc réel tourne en `getToken`, qui n'enregistre aucun lecteur de session).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `write/push-engine.ts` (`resolveWriteTarget`, `heldForSession`), `write/write-auth-mark.ts` (`authMark`)                                                                                                |
| OF-23 | Le liseré « en attente » d'une saisie de la session (3.15.0)                                             | Mise en file d'une création ou d'une modification                                                                                          | La restauration du boot (OF-18) était seule à poser `_syncStatus: "pending"` : une saisie de la session était dessinée comme les autres jusqu'au rechargement. `registerSessionBadge` (`poi-restore/poi-restore-boot.ts`) le pose. 🛑 **L'ordre est le sujet**, mesuré sur le bundle livré : `geoleaf:offline:outbox-queued` part AVANT que la saisie soit sur sa couche — l'éditeur écrit la couche une fois l'écriture en sûreté. Une entité mise en file est donc retenue, puis marquée à la première `geoleaf:layer:updated` de sa couche qui l'y trouve ; une entité déjà sur sa couche l'est aussitôt. Elle est adressée par son identité SUR LA COUCHE, lue de son enregistrement (`layerIdentityOf`) : une entité nommée par le serveur n'y porte plus la clé de la file. La pose est une écriture de la couche, donc annoncée : l'entité quitte la liste d'attente avant d'être marquée. Une suppression ne marque rien ; une création annulée cesse d'attendre ; la liste est bornée. La levée à la livraison (`clearRestoredStatus`) lève l'un comme l'autre, et une relecture de la couche après rapatriement le reporte. Le trait d'une ligne et le contour d'un polygone le lisent désormais (`adapters/maplibre/maplibre-sync-badge.ts`). Preuve sur le bundle livré : `e2e/78-session-pending-badge.spec.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| OF-24 | Une écriture en file reste à son profil (3.18.0)                                                         | Bascule de profil avec des écritures en file                                                                                               | La cible d'une écriture se résout au vidage, depuis le profil ACTIF ; une bascule recharge la page, et son premier vidage rejouait ce que la précédente laissait : vers la couche homonyme de l'autre profil, avec son authentification et sans signal, ou en mise à l'écart `layerNoLongerWritable` sans homonyme. Chaque entrée porte désormais `profileId`, posé à la saisie (`landEdit`) ; un prédicat unique, `belongsToActiveProfile` (`config-seam.ts`), est lu par le vidage, `getSyncCounts`, le bandeau (`readSyncStatus`), `listPendingEdits` et la sortie de quarantaine, unitaire comme groupée (`requeueAll`, depuis le 02/12/2026). Une entrée d'un autre profil est sautée intacte — ni envoyée, ni marquée, budget entier — et un seul avertissement par page la signale. Une entrée sans `profileId` (antérieure à 3.18.0) garde l'ancien comportement ; aucune montée de schéma. `listPendingEdits({ allProfiles: true })` rend tout, pour l'export. Un verrou Web Locks (`geoleaf-outbox-drain`) sérialise le vidage entre onglets, repli à l'identique sans `navigator.locks`. Preuves : `__tests__/capabilities/offline/outbox-profile-routing.test.ts`, `e2e/90-outbox-profile-switch.spec.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `db/local-edit.ts`, `write/push-engine.ts`, `config-seam.ts`                                                                                                                                            |
| OF-25 | Une saisie ne se dessine que sous son profil (3.18.0)                                                    | Bascule vers un profil à couche homonyme                                                                                                   | Le magasin `features` est clé `[layerId, localId]`, partagé par tous les profils de l'origine ; la file sait de qui est le travail qu'une entité porte. La restauration du boot (`restorePendingPois`) ne lit que les entrées du profil actif : elle fusionnait les créations et rejouait les suppressions de l'autre profil sur la couche homonyme. La lecture locale (`getLayerFeatureCollection`) écarte une entité non `synced` que seule une entrée d'un autre profil réclame, AVANT le test de vacuité : une couche que ce seul travail remplit se lit comme jamais rapatriée et retombe sur le réseau. Une seule lecture de la file, `layerQueueView(layerId)` du module `LocalEdit`, rend les suppressions du profil actif et ces entités étrangères ; une couche vide ne la paie pas. Prédicat unique, `belongsToActiveProfile` (OF-24) ; une entrée sans `profileId` vaut pour tous les profils. ⚠️ **Limite connue, gelée par un test** : une entité que l'autre profil a éditée ou supprimée reste hors de la couche de ce profil tant que l'édition est en file — une suppression passe l'enregistrement en `pending`, et il n'en existe qu'un par clé. Le cache `synced` et l'état de rapatriement sont cloisonnés par source (OF-26), le magasin `conflicts` par profil (OF-27). Preuves : `__tests__/capabilities/offline/local-view-profile.test.ts`, `e2e/90-outbox-profile-switch.spec.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `poi-restore/poi-restore.ts`, `db/local-edit.ts`, `db/indexeddb.ts`                                                                                                                                     |
| OF-26 | Ce qu'un rapatriement apporte appartient à sa source (3.18.0)                                            | Deux profils, une couche homonyme sur deux sources                                                                                         | Le magasin `features` et `offline.pullState` sont partagés par les profils de l'origine, clés par identifiant de couche. Chaque enregistrement rapatrié porte sa source (`FeatureRecord.sourceKey` : URL et collection, `pull/source-key.ts`), et chaque entrée de l'état de rapatriement aussi. La lecture locale écarte un `synced` d'une autre source avant le test de vacuité ; le balayage d'un rapatriement complet ne retire que les enregistrements de sa source ; une copie d'une autre source n'est jamais « inchangée » (réécrite, réétiquetée), un tombstone ne la retire pas, et le jumeau d'identité se cherche dans la même source ; l'état ne se lit que pour la source de la couche active, et un rapatriement d'une autre source le remplace — le suivant est complet. Par SOURCE et non par profil : deux profils sur une même source partagent cache et marque, comme avant. ⚠️ **Limite** : deux sources qui servent la même identité partagent une case ; la dernière copie reste, l'autre couche la retrouve à son prochain rapatriement, complet. Un enregistrement ou un état d'avant 3.18.0 n'a pas de source et vaut partout. Preuve : `__tests__/capabilities/offline/pull-source-scope.test.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `pull/source-key.ts`, `pull/layer-pull.ts`, `db/features.ts`, `db/indexeddb.ts`, `report/pull-state.ts`                                                                                                 |
| OF-27 | Un conflit archivé reste à son profil (3.18.0)                                                           | `listConflicts()` / `clearConflicts()` après une bascule                                                                                   | Le magasin `conflicts` est clé `[layerId, localId]` et partagé par les profils de l'origine. `recordConflict` pose `ConflictRecord.profileId` depuis l'écriture en file ; `listConflicts` et `clearConflicts` ne couvrent que le profil actif (`belongsToActiveProfile`, OF-24), `{ allProfiles: true }` tous — la purge du profil actif retire un à un ses conflits. Un conflit d'avant 3.18.0 n'a pas de profil et vaut partout. ⚠️ Même limite de clé : deux profils en conflit sur une même entité d'une même couche partagent une case. Preuve : `__tests__/capabilities/offline/conflict-profile.test.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `write/conflict-store.ts`, `kernel/storage/facade.ts`                                                                                                                                                   |
| OF-28 | La préparation garde le code des plugins chargés à la demande (3.21.0)                                   | Préparation d'une zone, plugin jamais ouvert en ligne                                                                                      | Au terme d'une préparation, la page demande au worker de garder les fichiers de chaque plugin que l'application charge à la demande (`PRECACHE_LAZY_PLUGINS`, `capabilities/offline/cache/plugin-code.ts`) : la liste est dérivée au build du `init.js` déployé et des scripts chargés au démarrage — l'entrée et les chunks du core, les greffons chargés au démarrage —, dont une part se charge au premier usage (`scripts/lib/lazy-plugin-assets.cjs`), jamais pré-cachée à l'installation. Elle contient donc aussi **les modules que le core charge à la demande** (classes de valeurs, symboles proportionnels, moteurs de jointure et hors ligne), que nulle autre liste ne nommait : un thème jamais ouvert en ligne se dessinait à plat une fois le réseau parti, profil téléchargé. Les scripts du démarrage eux-mêmes n'y sont pas, étant déjà pré-cachés. Sans elle, un plugin que l'utilisateur n'avait pas ouvert en ligne ne s'ouvrait pas hors ligne : la zone était prête, le bouton de l'éditeur ne faisait rien. Le résumé porte `pluginCode` (`{ cached, failed }`, ou `null` sans worker). Un échec de chargement d'un plugin se dit à l'écran, hors ligne avec la marche à suivre. Gardé par `e2e/106-offline-lazy-plugins.spec.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| OF-29 | Une zone préparée dit sa taille réelle, et « déjà à jour » (3.21.0)                                      | Préparation d'une zone que l'appareil tient déjà, en tout ou partie                                                                        | La taille déjà tenue se lit dans les enregistrements du magasin `layers` du profil, par son index `profileId` (`readCachedBytes`, `cache/storage.ts`) : chaque enregistrement porte sa `size`. Jusqu'en 3.20.6, elle se sommait sur les ressources du manifeste, qui ne portent aucune taille, et valait 0 : une première préparation sur des ressources déjà mises en cache annonçait « 0.00 MB ». Le résumé porte `downloadedThisRun` (ce que ce geste a téléchargé) et `upToDate` (`true` quand il n'y avait rien à télécharger) ; l'interface en tire « Zone déjà à jour ». Preuves : `__tests__/capabilities/offline/downloader-flow.test.ts`, `__tests__/capabilities/offline/cache-storage-idb.test.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `cache/storage.ts`, `cache/downloader.ts`                                                                                                                                                               |
| OF-30 | La table d'une jointure suit le rapatriement de sa couche (3.25.0)                                       | Rapatriement d'une couche qui déclare `join`                                                                                               | En fin de course qui a atteint la source, avant la relecture de la couche, `pullLayer` demande à l'emplacement d'enrichissement du noyau (`keepLayerDataOffline`) de garder ce que la couche lit. La capacité `join` relit la table, la valide (plafonds, colonnes déclarées) et la range dans `preferences` sous `offline.joinTable:<URL absolue>` — même geste que `offline.optionList:`, aucune montée de schéma. Une couche `offline.enabled` lit cette table d'abord : ses champs joints suivent le même instantané que ses entités, hors réseau compris, et le texte relu repasse les plafonds. Course échouée : rien n'est rangé, la table précédente reste. Une table non rangée est dite en console, le rapport du rapatriement ne change pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `pull/layer-pull.ts` → `pullLayer` ; `kernel/shared/layer-data-enricher-slot.ts` → `keepLayerDataOffline` ; `capabilities/join/table-keep.ts`                                                           |
| OF-31 | Les tuiles d'une couche raster sont préparées si elle le déclare (3.27.0)                                | Couche `data.raster` tuilée (xyz, wms, wmts) portant `offline: true` et `offlineBounds`                                                    | Ses tuiles de l'emprise, entre `cacheMinZoom` (défaut `minZoom`, sinon 1) et `cacheMaxZoom` (défaut `maxZoom`, sinon 15), entrent dans l'énumération de la préparation, sous l'adresse exacte que la carte demande : gabarit choisi par x + y, ligne retournée en TMS, `{bbox-epsg-3857}` calculée comme le moteur. Une `image` n'en a aucune (et le schéma lui refuse `offline`). Bornes et plafonds du calculateur, tri `_keepPrefetchable` inchangés                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `cache/raster-layer-tiles.ts` → `enumerateRasterLayerTiles` ; `cache/resource-enumerator.ts` → `_addRasterLayerTiles`                                                                                   |
| OF-32 | L'adresse d'une écriture est jugée, puis construite (3.32.0)                                             | `write.endpoint` d'une couche, au vidage et à la relecture d'un conflit                                                                    | `judgeWriteAddress` refuse une adresse qui n'est pas http(s), qui porte une requête (`?`) ou un fragment (`#`) : la couche n'est pas inscriptible, **rien n'est envoyé**, ses saisies restent en file et sont mises de côté sous `layerNoLongerWritable` ; l'avertissement nomme la couche et le motif, jamais l'adresse. Collé en texte, le filtre d'une suppression ou d'une modification partait dans le fragment, et la requête atteignait toute la collection. Les filtres (`id`, colonne de version, identifiant client) passent par `URL.searchParams` (`filteredUrl`). Une adresse relative se résout contre l'adresse du document. `Sync.setWriteOrigins(origins \| null)` : la liste des origines où la page écrit, dite par le **code de l'hôte**, jamais par le profil — sans liste, toute origine est acceptée et la première écriture hors de l'origine de la page est dite une fois au journal, par origine ; avec une liste, même vide, une adresse hors liste est refusée, l'origine de la page restant toujours acceptée. Depuis la 3.33.0, `Sync.isWriteOriginAllowed(adresse)` rend la même liste lisible d'un greffon : l'éditeur la consulte avant d'envoyer une photo, l'impression avant son rendu serveur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `write/write-address.ts` → `judgeWriteAddress`, `filteredUrl` ; `write/push-engine.ts` → `resolveWriteTarget` ; `write/conflict-store.ts` → `readServerVersion` ; `kernel/shared/write-origins-seam.ts` |
| OF-33 | Une saisie part sous la session qui l'a faite (3.32.0)                                                   | Une saisie d'une couche `write.auth: "bearer"`, quand le lecteur de session nomme qui tient la session (`subject`)                         | La saisie est estampillée à l'enregistrement (`OutboxEntry.owner`, lu AVANT l'ouverture de la transaction). Au vidage, une saisie dont l'`owner` n'est pas le `subject` nommé maintenant n'est pas envoyée : elle reste `pending`, sans tentative comptée ni budget dépensé, la passe la compte dans `heldForOwner` et continue. Les saisies suivantes de la même entité attendent derrière elle, quel qu'en soit l'auteur. Le sujet est demandé une fois par passe, et seulement si une saisie porte un `owner`. Rien n'est retenu quand personne ne peut être nommé : pas de lecteur, lecteur sans `subject`, saisie antérieure au champ, couche sans `"bearer"`. Une entrée qui absorbe une modification ultérieure garde l'`owner` de sa première saisie. Le tic périodique reste armé tant que `heldForOwner > 0`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| OF-34 | « Oublier cet appareil » (3.32.0)                                                                        | `Storage.forgetDevice(options?)` ; `Storage.registerForgetStep(id, step)`                                                                  | Efface, dans l'ordre : la part de chaque greffon inscrit, tous les magasins de `geoleaf-db` (vidés dans une seule transaction, la base n'est pas supprimée), les caches `geoleaf-…` sauf celui de la coquille, les clés `localStorage` et `sessionStorage` du cœur, l'anneau du journal. **Refuse tant qu'une saisie attend** (`forgotten: false`, `unsent` : leur nombre, `null` si la file est illisible), sauf `{ discardUnsent: true }`. Rend `{ forgotten, unsent, erased, failed }`, ne lève jamais, une part en échec n'arrête pas les autres. Fonctionne sans le moteur hors ligne : le module vit dans `kernel/storage/forget-device.ts` et ne l'importe pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| OF-35 | Le cache d'exécution du service worker est borné, et fermé aux réponses portées par les cookies (3.32.0) | Une réponse que la stratégie « réseau d'abord » garderait dans le cache d'exécution                                                        | Une réponse de l'origine de la page demandée avec `credentials: "same-origin"` — le défaut de `fetch`, qui joint les cookies de l'origine sans qu'aucun en-tête le dise — n'y entre pas (`ridesAmbientCredentials`) ; la même demande vers une AUTRE origine n'envoie aucun cookie et reste gardée. Après chaque écriture, au-delà de 200 entrées, les plus anciennes sortent. La coquille, les ressources de profil et les fichiers statiques, de même origine eux aussi, sont routés vers leurs propres caches avant d'atteindre celui-ci                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| OF-36 | La préparation prend les fichiers qu'une couche lit à côté de sa donnée (3.32.0)                         | Couche qui déclare `join`, ou couche à greffon dont `data.url` nomme un `.fgb`                                                             | L'énumération ajoute la table d'une jointure (`join.table.url`) et celle de son recodage (`join.recode.table.url`), en ressource `data`, et le fichier FlatGeobuf d'une couche à greffon lue en entier, en ressource `binary` — stockée en octets, comme une image de sprite : lue en texte, elle serait rangée abîmée. Seul entre ce qu'une requête simple lit EN ENTIER : une couche qui déclare `data.bbox` lit son fichier par plages d'octets, qu'une copie entière ne sert pas, et reste dehors ; tout autre format de greffon est laissé à son greffon. L'URL d'une table se résout contre la page, comme la jointure la résout ; celle du fichier, contre le dossier du profil. Chacune est jugée sur son origine par `_keepPullable`. Ajout fait sur les **deux** branches (`configFile` et `layerTemplates`). Motif : une couche annoncée préparée revenait sans ces fichiers — une ressource non énumérée n'est pas une ressource en échec, rien ne le disait                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `cache/resource-enumerator.ts` → `_addCompanionResources` ; `cache/fetch-manager.ts` (type `binary`)                                                                                                    |
| OF-37 | Ce que l'appareil a écrit ne tient pas lieu de couche (3.32.0, étendu en 3.33.0)                         | Couche à `offline.enabled` qu'aucun rapatriement n'a conclue — liée à aucun serveur, par exemple                                           | `getLayerFeatureCollection` rend `null` quand le magasin ne porte que ce que l'appareil a écrit et qu'aucun rapatriement de la source n'a conclu : le chargeur prend la source de la couche, et la restauration (`poi-restore/`) remet dessus les saisies en file, suppressions comprises, puis ce qui est déjà ENVOYÉ et que cette source peut ne pas montrer — une création, une retouche, une suppression —, sans liseré. Une retouche partielle se pose sur l'entité que la source montre. En 3.32.0 seule une création non envoyée y échappait : modifier ou supprimer une entité du fichier rangeait un enregistrement porteur d'un `serverId`, pris pour le cache d'un rapatriement, et le reste de la couche partait au rechargement ; l'envoi ou l'abandon rendait le défaut permanent. L'enregistrement dit maintenant d'où il vient : `FeatureRecord.device`, posé par la saisie quand aucune source n'a servi l'entité, gardé à l'envoi (`accepted`, et `deleted` pour une suppression acceptée), effacé dès qu'un rapatriement ou un hôte la sert (`db/device-record.ts`). Un enregistrement sans cette marque se lit comme avant : un hôte qui remplit le magasin par `putLayerFeatures`, avec ou sans `sourceKey`, reste servi, et une course ratée ou coupée ne renvoie pas une couche déjà rapatriée à un fichier périmé ; après un rapatriement complet, le magasin est la couche, vide compris. Ce qu'un autre profil a envoyé ne se dessine pas sur la couche homonyme. ⚠️ **Limites** : la dernière saisie de l'appareil couvre l'état de la source jusqu'au premier rapatriement, même si le serveur a changé l'entité depuis ; « vider le cache » retire aussi ce qui a été envoyé ; la trace d'une suppression envoyée compte pour une entité dans le rapport de synchronisation jusqu'à ce rapatriement ; une retouche rangée par une version antérieure n'a pas de marque et garde l'ancien comportement. Preuves : `__tests__/capabilities/offline/unpulled-layer-source.test.ts`, `e2e/155-unsent-capture-keeps-layer-whole.spec.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `db/indexeddb.ts` ; `__tests__/capabilities/offline/unsent-work-only-store.test.ts` ; `e2e/155-unsent-capture-keeps-layer-whole.spec.ts`                                                                |
| OF-38 | L'application démarre hors ligne sitôt le profil téléchargé (3.32.0)                                     | Réseau en échec, requête de même origine vers un fichier de profil portant le jeton `t` du démarrage, sans copie sous cette adresse exacte | Le démarrage ajoute `?t=<jeton>` à chaque fichier de configuration du profil, quand le téléchargement du profil range chaque fichier sous son adresse nue ; `cache.match` compare la requête, paramètres compris : un appareil qui avait téléchargé son profil et perdu le réseau avant un nouveau démarrage sous le worker tenait chaque fichier et n'en lisait aucun. La stratégie « cache d'abord » du worker répond alors par la copie rangée **sans** le paramètre `t`. ⚠️ **Sur échec réseau seulement** : en ligne, un jeton que le cache ne tient pas doit atteindre le réseau — c'est ce à quoi il sert. Et seul `t` est retiré, jamais toute la requête : `ignoreSearch` répondrait à une requête de données par les lignes d'une autre. Sans copie nue, l'échec réseau est rendu tel quel. Tenu par `packages/core/__tests__/storage/sw-core-profile-token.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `kernel/storage/sw-core.js` → `cacheFirstStrategy`, `matchProfileFileWithoutToken`                                                                                                                      |
| OF-39 | Le remplacement d'une version écrite ailleurs se dit à l'écran (3.33.1)                                  | Une passe d'envoi qui tranche un conflit dont la ligne relue ne porte plus le marqueur de départ, ou qu'on n'a pas pu relire               | Un seul avertissement par passe, avec le nombre de versions remplacées (`toast.sync.replaced`). Rien quand le serveur n'a plus la ligne, quand le renvoi est refusé, ou quand le marqueur n'a pas bougé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

Les tests qui couvrent ces lignes vivent sous `packages/core/__tests__/`, et le périmètre exact se
mesure — il ne se recopie pas.

### 🛑 Six sorties observables étaient FAUSSES — corrigées le 02/08/2026

Elles ne l'étaient pas « un peu » : chacune décrivait un comportement que le code **n'a pas**, et
les six se tiennent par **deux causes** seulement.

| Énoncé        | Ce qu'il annonçait                            | La cause réelle                                                                       |
| ------------- | --------------------------------------------- | ------------------------------------------------------------------------------------- |
| OF-04 · OF-05 | les couches sont téléchargées, volume annoncé | une clé lue qui n'existe dans **aucune** des 48 configs — ✅ **levée par 4.2**        |
| OF-16 · OF-18 | file conservée, objets restaurés              | la charge utile est écrasée par `?? null` à l'écriture — ✅ **levée par 3.3 et 4.7**  |
| OF-07         | l'interface est informée de l'annulation      | un événement à **deux écouteurs et zéro émetteur** de production — ✅ **levée à S3c** |
| OF-17         | le **moteur** rejoue                          | ✅ levée par le motif en 08/2026, puis **VRAIE au fait** depuis R7 (05/09/2026)       |

⚠️ **Ce que cet épisode enseigne, et qui dépasse cette fiche** : les six énoncés étaient dans la
colonne « Sortie observable », c'est-à-dire **exactement** la colonne qu'aucune gate ne vérifie. Les
tables **gatées** de ce dépôt (`## Configuration` d'une capacité, `## Manifeste` d'un plugin) sont
justes ; c'est la prose adjacente qui dérive. _Généré ≠ vrai ; généré = structurellement vrai._

**Aucune de ces six lignes ne se corrige par de la documentation seule.** Chacune pointe une tâche
de la roadmap `collecte-terrain-offline` — 4.2 pour la clé d'énumération, 3.3 pour la charge utile,
4.7 pour la restauration, 3.10 pour le rejeu. La fiche dit désormais **ce qui est**, et nomme ce qui
la rendra à nouveau positive.

🛑 **ET C'EST ARRIVÉ POUR LES SIX, SANS QUE CETTE FICHE LE DISE PENDANT DIX JOURS.** Relevé le
08/08/2026 en pré-volant les cinq énoncés encore drapeautés : **les cinq étaient périmés.** 3.3
avait soldé OF-16, **4.2 a soldé OF-04 et OF-05**, **4.7 a soldé OF-18** — le filtre par
vocabulaire de producteur est supprimé, pas contourné —, **S3c a soldé OF-07**, dont l'émetteur
existe, et **OF-17 est tombée par son MOTIF** (voir ci-dessous). Le bloc est intégralement levé.

**Le coût est réel** : ces lignes ont servi à annoncer un bloquant fonctionnel qui n'existait plus.
**Le mode d'échec est le n° 4 du pré-vol** du dépôt — « le travail a été fait entre-temps »,
celui qui **ne se voit pas au grep** : `packages/core/src/capabilities/offline/cache/resource-enumerator.ts` contient toujours la chaîne
`dataFile`, et `packages/core/src/capabilities/offline/poi-restore/poi-restore.ts` toujours le mot `foreign`, mais dans des **commentaires qui
racontent la correction**. Il se voit en relisant le JOURNAL, ou en ouvrant le fichier.

🛑 **OF-17 EST TOMBÉE AUTREMENT, ET C'EST LE MODE N° 6 — le plus discret.** Son FAIT est resté
vrai : `getHandler` n'a toujours aucun appelant in-core. C'est son MOTIF qui est mort — on en
déduisait « donc le rejeu exige un plugin d'UI », or `editor` draine tout seul sur l'événement
`online`. Un pré-vol qui ne cherche que la cible la déclare vivante et **conclut à l'envers** :
c'est arrivé ici même, une première fois, avant que le motif soit vérifié. La règle de pré-vol le dit en
une ligne — « **re-vérifier le motif, pas seulement la cible** » — et c'est le seul des six modes
qu'un grep ne peut pas trancher, puisque le grep confirme l'énoncé.

🛑 **ET LA SUITE DE CETTE HISTOIRE, LE 05/09/2026, LA RETOURNE UNE TROISIÈME FOIS.** La levée par le motif était honnête et elle était **temporaire** : « le rejeu n'exige rien de tel — `editor` draine tout seul sur `online` » décrit un dépôt où l'éditeur est chargé. Ce que le raisonnement ne pesait pas : le plugin est **paresseux**, `Storage.applyEdit` est **publique**, et une application qui ne l'embarque pas ne vide jamais sa file. Le motif n'était donc pas tombé — il avait été **remplacé par un plus étroit**, et la fiche l'a porté un mois. R7 ferme la ligne sur son fait : le core arme lui-même le drain. ⚠️ La leçon de méthode se redouble à son tour — **« re-vérifier le motif » ne dit pas « croire le motif de remplacement »**. Un énoncé levé par requalification mérite la même défiance qu'un énoncé neuf, et il en reçoit moins parce qu'il porte déjà une ✅.

⚠️ **Et OF-07 était réfutée PAR CETTE FICHE ELLE-MÊME** : le §Annulation décrit l'ajout de
l'émetteur pendant que la table le déclarait absent. Une fiche peut donc se contredire d'une
section à l'autre sans qu'aucune gate ne s'en aperçoive — la prose n'est comparée à rien, pas même
à elle-même.

La leçon du bloc ci-dessus se redouble donc : la colonne « Sortie observable » ne dérive pas
seulement quand le code change — **elle dérive aussi, et plus discrètement, quand le code est
réparé.** Un 🛑 ne se périme pas tout seul : rien ne le rouvre, et il survit à sa cause.

---

## Le schéma de la base locale, et ce que le Service Worker en fait

_Posé le 02/08/2026. Tout ce qui suit est gaté par
`__tests__/capabilities/offline/schema-v4.test.ts` et `__tests__/storage/sw-core.test.ts`._

**Les magasins se comptent, ils ne se recopient pas** :
`grep -c 'createObjectStore(' packages/core/src/capabilities/offline/db/indexeddb.ts`. Quatre
hérités — `layers`, `preferences`, `metadata`, `local_images` —, les deux de la v4, `routes`
depuis la **v5** (22/08/2026), et `conflicts` depuis la **v6** (17/09/2026) :

⚠️ **Il y en avait HUIT jusqu'au 04/08/2026.** `sync_queue` et `sync_backups` sont retirés à la
tâche **4.11** ; le décompte est gardé dans les deux sens — `packages/core/__tests__/capabilities/offline/indexeddb-init.test.ts` compte ce qui
existe, `packages/core/__tests__/capabilities/offline/schema-v4.test.ts` refuse ce qui reviendrait.

| Store       | Clé                                   | Ce qu'il porte                                                                                  |
| ----------- | ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `features`  | `[layerId, localId]`                  | Une **entité** par enregistrement (contrat `FeatureRecord`)                                     |
| `outbox`    | `seq` (**autoIncrement**)             | La file d'écritures (contrat `OutboxEntry`)                                                     |
| `routes`    | `id`, index `timestamp`               | Un itinéraire persisté, sa **ligne DÉCODÉE**, et l'identité du corridor téléchargé (v5)         |
| `conflicts` | `[layerId, localId]`, **aucun index** | Ce qu'un conflit tranché a écrasé — un enregistrement par entité (contrat `ConflictRecord`, v6) |

### La v7 : aucun magasin, une réparation de données (27/09/2026)

_Gaté par `__tests__/capabilities/offline/schema-v7-twins.test.ts`, qui ouvre une base **v6
réelle** portant des jumeaux._

🛑 **LE STOCK QU'ELLE RÉPARE.** Jusqu'à la 3.4.0, modifier une entité EXISTANTE par la file
écrivait un SECOND enregistrement — clé nue (l'id serveur), `serverId: null` — à côté de celui
que le rapatriement range sous `srv:<id>`. Le producteur est fermé depuis le 17/09/2026 (une
édition résout l'entité à sa clé de magasin), mais un appareil qui a édité avant garde la paire,
et la couche dessine l'entité deux fois. Aucun rapatriement ne les fusionne : `null` n'est pas
une clé que l'index `serverId` tient, donc le rapatriement ne trouve jamais le jumeau, et le
balayage d'un rapatriement complet le saute comme travail non synchronisé.

C'est un stock, pas un flux : une passe à la montée suffit, et sa transaction couvre `features`
**et** `outbox` — ce qu'un rapatriement ne fait pas, alors que la question qui tranche est
« quel jumeau la file nomme-t-elle ? » (`db/identity-twins.ts`). La règle, arbitrée le
27/09/2026 : le jumeau qui porte du travail (non `synced`, ou nommé par une entrée de file) reste
et reprend son identité serveur, l'autre part ; aucun des deux : celui du rapatriement reste ;
les deux : rien n'est retiré — deux saisies ne se fusionnent pas à l'aveugle —, et c'est
journalisé. Une base neuve, ou d'avant la v4, ne paie rien. La réparation v7 ne fait jamais
avorter la montée : une lecture ou une écriture qui échoue est journalisée ET son événement d'erreur annulé
(`preventDefault`), une exception de la réparation reste dans son gestionnaire — l'un comme
l'autre, laissé filer, fait avorter la transaction de montée, donc l'ouverture, et le moteur
retombe sur un magasin sans persistance. La base s'ouvre, avec les jumeaux qu'elle n'a pas pu
fusionner. Jusqu'à la revue d'avant publication, la phrase était vraie des intentions et fausse du
code : les lectures journalisaient sans annuler. La migration v3 (`local_images`,
`db/local-images-v3.ts`), qui ne tourne que pour une base d'avant la v3, tient la même promesse
depuis le 01/10/2026, par les mêmes deux gardes (`db/upgrade-guards.ts`) : la lecture du curseur et
chaque réécriture sont épargnées, le gestionnaire de succès est gardé. Jusque-là son commentaire le
promettait et son curseur journalisait une erreur sans l'annuler. ⚠️ Une exception à la
réécriture ARRÊTE la migration sans faire avorter la montée : les images restantes restent hors
de l'index jusqu'à leur prochaine écriture.

### La v6 : `conflicts`, et pourquoi sa clé EST son bornage (17/09/2026)

_Gaté par `__tests__/capabilities/offline/schema-v6-migration.test.ts`, qui ouvre une base
**v5 réelle** et vérifie ce que la montée préserve._

🛑 **PREMIÈRE MONTÉE FAITE ALORS QU'UN APPAREIL POUVAIT DÉJÀ PORTER DES DONNÉES.** Les deux
stores de la v4 arrivaient dans une base que personne n'avait ; celui-ci arrive **à côté**
d'enregistrements qui doivent lui survivre. Le dépôt n'avait **aucun test unitaire de
migration** — mesuré au pré-vol du 17/09 —, le seul chemin éprouvé étant l'E2E depuis le dump
v3, qui prouve que la montée tourne et rien de ce qu'elle PRÉSERVE. La base v5 du test est
écrite à la main plutôt que lue d'un dump : ce qui est sous test est la **forme** que la v5
laisse, pas les données d'un appareil.

🛑 **LA CLÉ EST LE BORNAGE, et il est DÉRIVÉ, pas inventé.** `db/eviction.ts` ne connaît qu'un
nom de store (`layers`) : `conflicts` lui est **inatteignable**, exactement comme `features`,
donc rien ne le purgera jamais. Une clé par entité le plafonne à une ligne par entité, soit à
la taille de la couche. Un journal aurait exigé un plafond, et un plafond ici aurait été un
chiffre posé dans la bande de bruit — le dépôt l'a payé deux fois. **Le coût s'écrit plutôt
qu'il ne se cache** : une entité qui conflicte deux fois ne garde que la version écrasée la
plus récente.

⚠️ **AUCUN index, et pas même un index de zone** (décision du 17/09/2026). Lire une couche
depuis le disque coûte 0,45 à 0,8 s à 30 000 entités — mesuré avant d'ouvrir le chantier —, ce qui n'en
justifie pas un ; et la clé composée donne déjà le parcours par couche en plage de clé
(`IDBKeyRange.bound([layerId], [layerId, []])`), le raisonnement que `db/features.ts` porte en
entier. Un index compagnon serait une seconde source de vérité pour la même question.

⚠️ **La seule purge est manuelle** (`Storage.clearConflicts`), et c'est délibéré : c'est la
contrepartie exacte de la propriété qui met le travail non synchronisé hors d'atteinte de
l'éviction. `getStats()` compte donc ce magasin — rien ne l'évince, c'est le second dont
aucun mécanisme de quota ne rapportera jamais la croissance, et **un store que rien ne compte
est un store que personne ne voit se remplir**.

### `local_images` porte désormais une ADRESSE DE RETOUR (04/09/2026)

Le magasin hérité gagne quatre champs non indexés — `endpoint`, `layerId`, `localId`, `fieldPath` —
et deux méthodes, `bindLocalImage(id, {layerId, localId})` et `getLocalImage(id)`.
**Aucune montée de version** : ce sont des champs sur un magasin existant, sans index.

**Un enregistrement porte son image sous UNE de deux formes (04/10/2026)** : `blob`, tant que le
moteur accepte d'en stocker un ; `bytes` — un `ArrayBuffer`, avec le `type` que l'enregistrement
portait déjà — quand il l'a refusé, ce que WebKit fait pour une session éphémère. `storeImageLocally`
écrit en deux temps, chacun dans **sa** transaction : une écriture refusée fait avorter la sienne, le
second temps ne peut pas la réutiliser. Aucune migration, aucune montée de version non plus ; un
lecteur du magasin accepte les deux formes. Quand les octets sont refusés aussi, la promesse est
rejetée et l'appelant garde son propre repli.

**Le second temps se demande (06/10/2026)** : `acceptBytes: true` dans l'argument. Sans lui, un
`Blob` refusé rejette la promesse, comme avant le second temps. Le motif est le lecteur : un appelant
écrit avant les octets ne lit que `blob`, et un enregistrement gardé en octets lui laisserait un jeton
pour une photo qu'il ne saurait ni envoyer ni afficher — le rejet lui rend son repli. Le membre n'est
pas écrit dans l'enregistrement.

🛑 **Le motif est un défaut mesuré, pas un enrichissement.** `storeImageLocally` reconstruisait
l'enregistrement **champ par champ**, si bien qu'`endpoint` — que le plugin d'édition passait
pourtant — était **jeté en silence**. Sa boucle de reprise commence par `if (!img.endpoint)
continue` : elle sautait donc **toutes** les images, et rapportait un succès sans rien avoir tenté.
Aucun enregistrement ne référençait l'entité non plus, de sorte qu'un téléversement réussi n'avait
**nulle part** où renvoyer l'URL obtenue — c'est précisément pour cela qu'elle était jetée.

⚠️ **L'adresse est écrite APRÈS COUP, et elle ne peut pas l'être autrement** : une photo est prise
pendant que le formulaire est ouvert, donc **avant** que l'entité existe — hors réseau son identité
cliente n'est frappée que par `applyEdit`. L'image est donc stockée avec son seul chemin de champ,
puis liée à son entité au moment de l'enregistrement. Une liaison sur une image inconnue est un
**non-événement**, pas une erreur : un jeton pointant vers un enregistrement déjà purgé est une
issue ordinaire d'une longue session, et la faire remonter ferait échouer une sauvegarde.

⚠️ **`getLocalImage` avait été RETIRÉ le 08/08/2026**, comme redondant avec la data-URL que
`storeImageLocally` écrivait aussi dans les données du POI. Cette data-URL a disparu — elle était le
défaut, puisqu'elle mettait la photo entière dans l'attribut de l'entité. La lecture n'est donc plus
un second chemin vers les octets : **c'est le seul**, et sans elle le magasin redevient exactement
l'écriture-sans-lecture que le motif de conservation d'alors interdisait.

🛑 **L'URL renvoyée ne remplace plus l'entité — 19/09/2026.** La réconciliation écrit l'URL par un
`update` dont le `feature` ne porte que ce champ. `db/local-edit.ts` gardait
`input.feature ?? current.feature` : absent, l'entité survivait ; présent mais PARTIEL, il la
remplaçait. L'enregistrement local perdait sa position et ses autres attributs. Et comme le hook
d'avant-drain envoie les photos AVANT le drain, la réconciliation fusionnait dans la création encore
en file, qui partait avec l'URL et `local_id`, rien d'autre — observé sur le bundle livré
(`e2e/53`), une fois l'instrument corrigé : une route Playwright répond même sous `setOffline(true)`,
et la première version de la spec avait mesuré l'ordre inverse. `mergeEdit` fusionne désormais un
`feature` partiel : les `properties` clé par clé, et la géométrie stockée gardée quand l'édition n'en
porte pas.

🛑 **La clé client ne se stocke pas comme attribut — 27/09/2026.** La couche tient une entité créée
sur l'appareil sous sa clé client (`loc:…`), dans `id` et `properties.id` : c'est ce que lisent la
carte, `getFeatureById` et l'édition suivante. Une modification de cette entité renvoie ses
propriétés, la clé avec elles ; stockée comme attribut, elle partait au serveur en `id: "loc:…"` sur
toute couche sans liste blanche de propriétés. `landEdit` la retire avant la fusion
(`withoutClientKey`), comparée à la clé RÉSOLUE et seulement quand celle-ci est client : l'`id` d'une
entité serveur jamais tirée (`PT-42`, résolue en `srv:PT-42`) est un attribut que le serveur lui a
donné, et il reste.

🛑 **`updateImageUploadStatus` prend un OBJET, et son relais le disait `string`.** Le module lit
`status.uploaded` et `status.url` ; l'appelant passait la chaîne littérale `"uploaded"`, dont la
propriété `uploaded` vaut `undefined` : l'enregistrement était réécrit **encore en attente**, l'URL
n'était jamais rangée, et `cleanUploadedImages` — un curseur sur l'index à `1` — ne trouvait rien à
récupérer, indéfiniment. La même photo repartait à chaque retour de réseau et à chaque démarrage.
Trois couches déclaraient le paramètre trop large et aucune ne pouvait protester : le relais, la
redéclaration côté plugin, et la signature d'index sous laquelle chaque module était typé.

✅ **La troisième est fermée depuis la 3.15.0.** `_modules` et `_ensureModule` sont typés par le
registre (`DBModuleInstances`, dérivé de `DBModulesRegistry`) : chaque relais d'`indexeddb.ts` est
vérifié contre la signature réelle du module qu'il sert. Le compilateur en a refusé trois sur le
champ — `cacheLayer` et `storeImageLocally`, dont le paramètre était `unknown`, et
`getStorageStats`, qui typait une promesse comme sa valeur. Un nom de module inconnu rend toujours
`null` : un appelant hors TypeScript peut passer n'importe quelle chaîne.

✅ **La deuxième l'est aussi, pour ce que le namespace nomme.** `GeoLeafStorageDB` (l'ambiant du
core) nomme douze relais typés depuis le moteur, et un lecteur hors du moteur en prend un `Pick`
au lieu d'écrire sa vue : le magasin d'images de l'éditeur, le bloc de quarantaine d'`offline-ui`,
et dans le kernel le cache de thèmes et la façade de stockage. Trois écarts en sont sortis le
jour du repli — `cacheLayer` déclarait un `profileId: string` alors que le cache de thèmes lui
passe `null` (la déclaration dit désormais `string | null` : un enregistrement sans profil est
dans le magasin et HORS de l'index `profileId`), `getLayer` rendait `unknown`, et l'éditeur
passait à `storeImageLocally` un drapeau et un horodatage que le module n'a jamais lus.
Depuis le 07/10/2026 (`702a86fe3`), les douze lecteurs qui passaient par `StorageContract.DB`
avec un cast — dont huit ré-effaçaient `_ensureModule` — sont jugés contre le moteur : le contrat
est typé par lui, et chaque lecteur assigne. Deux vues d'enregistrement en sont sorties refusées,
pour une signature d'index que le type réel n'a pas : l'API de quarantaine lit l'enregistrement du
contrat, la restauration lit sa ligne de file sans index. ⚠️ **Ce qui reste libre** : les vues
écrites à la main par `editor` et `offline-ui`, qui ne peuvent pas importer les sources du cœur.

🛑 **`routes` garde la ligne DÉCODÉE, et c'est le point du magasin.** `RouteResult.geometry` est
une polyline encodée : un magasin du cœur qui n'en garderait que la forme encodée obligerait
chaque lecteur à posséder un décodeur — qui vit dans un plugin. La ligne décodée coûte des octets
et aucun couplage. ⚠️ **Le corridor est identifié mais PAS stocké ici** : ses tuiles vivent dans le
cache HTTP, et les dupliquer en base doublerait le coût en quota de la seule fonctionnalité dont
tout l'intérêt est de tenir dans un quota.

🛑 **`features` n'est pas « protégé » de l'éviction, il lui est INATTEIGNABLE.** `db/eviction.ts`
ne connaît qu'un seul nom de store (`layers`). La règle dure du contrat — « ce qui porte du
travail non synchronisé n'est jamais évincé » — tient donc **sans dépendre d'aucun champ
correctement écrit**, ce qui est la forme la plus solide disponible. Une garde rougit le jour où
l'éviction apprend un second nom.

🛑 **La collision d'horodatage est corrigée DANS LA CLÉ, et le correctif est un RETRAIT — sur les DEUX files.** En
`autoIncrement` (outbox), le générateur vit dans la base et sa monotonie est celle de l'ordre de
validation des transactions, la seule horloge que deux onglets partagent. L'index `id` y est
`unique`, ce qui fait _lever_ une collision qui, sur `keyPath: "id"`, faisait disparaître une
saisie en silence. **Il n'y a donc plus de tri à corriger : il y a un tri supprimé.**

⚠️ **Mais l'outbox n'a longtemps eu AUCUN producteur, et c'est ce qui a fait durer le
défaut** : `sync_queue` — le chemin vivant — a continué de frapper `sync_<ms>_<random>` jusqu'à
la tâche **3.10**. À milliseconde égale c'était donc le hasard qui ordonnait, et le tri par
horodatage — stable depuis ES2019 — ne faisait que **transporter** cet ordre. La clé y est
désormais `sync_<ms>_<seq zéro-paddé>_<tag de session>` :

- **changement de FORMAT de valeur, pas de forme du store** — `keyPath` reste `"id"`, donc aucun
  bump de version et aucune migration (A16) ;
- la part aléatoire **n'a pas disparu, elle a changé de rôle** : placée _après_ le compteur, elle
  ne décide plus de l'ordre mais départage toujours deux onglets écrivant dans la même
  milliseconde. Un compteur nu les aurait laissés frapper le même id ;
- l'écriture passe de `put()` à **`add()`** : une collision **lève** au lieu d'écraser une
  capture en silence.

🛑 **`sync_queue` EST RETIRÉ, et le chemin par lequel il l'a été mérite d'être lu.**
Cette ligne a dit « il SURVIT à la v4, et pas au titre du legacy : il est encore le chemin vivant »
— et c'était vrai à la date où elle a été écrite. Le cycle v4 a déplacé ses quatre usages
(`addpoi`, `editor`, `poi-restore`, `offline-ui`), et il n'est resté que la
restauration de sauvegarde.

⚠️ **Elle annonçait aussi son retrait à une étape qui ne l'a jamais porté.** Le commentaire
du schéma le lui attribuait, le plan de travail ne le listait pas : deux documents, deux vérités,
aucun lecteur commun. C'est la vérification de clôture qui a établi l'écart ; le retrait est
venu ensuite — avec la chaîne de sauvegarde, son dernier usage.

### Ce que la file offre au rejeu — et ce qu'elle met de côté

_Gaté par
`__tests__/guards/sync-facade-surface.guard.test.ts` et `e2e/28-offline-queue.spec.ts`._

🛑 **`getPendingSyncQueue()` N'EXISTE PLUS**, et cette section a continué de la décrire au présent.
Elle est partie avec le magasin `sync_queue` à la tâche **4.11**, avec les six autres relais que
nomme le commentaire de `db/indexeddb.ts` — le 🛑 qui ouvre cette même section l'annonce, quatre
paragraphes plus haut. **La fiche se contredisait donc elle-même**, exactement comme elle le
consigne pour OF-07.

**Ce que la propriété est devenue**, et elle tient : le drain lit l'`outbox` **en entier**
(`outbox.list()`) et retient `pending` **ET** `failed` — `REPLAYABLE`, dans
`write/push-engine.ts`. Le défaut d'origine est réel et vaut d'être gardé en mémoire : la file
n'interrogeait que `index("status").getAll("pending")`, donc une saisie qui échouait une fois ne
revenait **jamais**. Sur un appareil de terrain c'est le mode de perte le plus probable de la chaîne —
une capture n'a ni copie serveur ni export, donc une entrée que la file cesse d'offrir est du
travail perdu, en silence.

⚠️ **Il n'y a plus DEUX lectures d'index à fusionner : il y en a UNE, et c'est le correctif.** Le
drain faisait `[...listByState("pending"),...listByState("failed")]` — deux lectures bout à bout,
donc **tout `pending` avant tout `failed`**, ce qui inverse l'ordre d'insertion dès qu'une entrée
`failed` de rang N précède une `pending` de rang N+1. Il lit désormais `outbox.list()`, l'ordre
d'insertion **global**, filtré sur `REPLAYABLE`. ✅ Et ce drain était le SEUL à concaténer :
`poi-restore.ts`, l'autre lecteur de l'outbox, a toujours appelé `list()`. Un tri sur un autre
champ serait une seconde autorité d'ordre, c'est-à-dire la forme même de la collision.

| Budget                                          | Où il vit                                | Ce qui se passe au bout                                                                              |
| ----------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `MAX_REPLAY_ATTEMPTS` (**4**)                   | `write/push-engine.ts`, constante unique | l'entrée passe `quarantined` — **retirée du rejeu, jamais du store**, et **comptée** au résumé       |
| `RETRY_BACKOFF_BASE_MS` · `_FACTOR` · `_MAX_MS` | idem                                     | chaque échec écrit `nextAttemptAt` sur l'entrée ; le drain la **passe** tant qu'il n'est pas atteint |

🛑 **LE BUDGET COMPTAIT DES GESTES, PAS DU TEMPS — corrigé le 02/09/2026.** Trois essais TOTAUX —
le budget d'alors — est un nombre défendable pour un réseau qui revient ; c'en est un absurde pour
trois drains lancés dans la même minute. Or le drain se déclenche au retour du réseau **et** sur le bouton « Réessayer », et
`attempts` est persistant : trois clics d'opérateur pendant une fenêtre de maintenance suffisaient à
écarter une saisie de terrain. Chaque échec écrit désormais une **date de prochaine tentative** sur
l'entrée — 30 s, puis ×4 à chaque essai, plafonnée à 8 min.

🛑 **ET LE TROISIÈME DÉLAI N'ÉTAIT JAMAIS ATTEINT — corrigé le 01/10/2026 (core 3.13.1).** Avec trois
essais TOTAUX, le troisième échec ÉTAIT la mise de côté : seuls 30 s et 2 min se produisaient, le
plafond de 8 min ne bornait rien, et un serveur indisponible deux minutes et demie mettait toute la
file de côté, jusqu'à un geste. Arbitré par Mattieu le 30/09/2026 : **quatre** essais. Les trois
délais sont attendus ; une saisie n'apparaît bloquée qu'après une dizaine de minutes d'échecs.

🛑 **UN RÉSEAU MUET N'ENTAME PLUS LE BUDGET — décidé le 01/12/2026, corrigé le 02/12 (core 3.23.0).**
Hors réseau, chaque saisie lance une passe : quatre échecs en une dizaine de minutes écartaient une
saisie pendant que l'opérateur marchait encore. Seule une **réponse** du serveur consomme un essai ;
une erreur réseau ou un délai dépassé reporte l'entrée (`nextAttemptAt`) sans toucher
`attempts`, et ne la met jamais de côté (`markFailure`, `push-engine.ts`).

⚠️ **Le report, lui, monte aussi sous réseau muet (core 3.23.1)** : 30 s, 2 min, puis 8 min. Calculé
sur le budget épargné, il restait à 30 s toute une tournée devant un serveur mort — un terminal
réveillé deux fois par minute. Le rang vient d'un compteur d'échecs réseau consécutifs par entrée,
**en mémoire** (`_networkFailures`) et non sur `OutboxEntry`, type publié : un rechargement repart
de 30 s, ce qui coûte un essai précoce et jamais une saisie. Toute autre issue le remet à zéro, et
une entrée **réarmée** (`nextAttemptAt` remis à 0 par une ré-édition ou « Réessayer ») repart du
premier palier : sinon, une création ré-éditée pendant une panne attendait 8 min un serveur revenu
en une (vu rouge par `e2e/74-gallery-photo-token.spec.ts`).

🛑 **UN GESTE EXPLICITE N'ATTEND PAS LE REPORT (24/12/2026).** « Synchroniser » dans la bande et dans
la fenêtre du cache, « Réessayer maintenant » dans l'éditeur passent par `pushOutboxNow`
(`NOW_CAUSES`, `write/outbox-drain-triggers.ts`) : une passe de plus, sur tout ce qui est dû, délai
ou non. Elle attend la fin d'une passe ordinaire en cours ; deux appuis rapprochés n'en
font qu'une, et un second onglet attend que la première soit finie (`write/drain-lock.ts`). **Son échec ne dépense ni ne déplace rien** : ni
`attempts`, ni `nextAttemptAt` ne bougent — sinon dix appuis pendant une panne écarteraient une
saisie. Les déclencheurs automatiques et `pushOutbox()` gardent leurs délais.

⚠️ **Le report vit sur l'ENTRÉE, jamais dans le transport.** `fetchBounded` ne réessaie
délibérément pas (deux autorités de rejeu se compteraient l'une l'autre) ; attendre dans l'envoi
bloquerait la file au lieu de la parcourir. Le drain **lit** `nextAttemptAt` et passe outre.

⚠️ **Et une entrée passée n'est pas un échec** : elle est rendue à part dans `deferred`. Sans ce
membre, un drain qui ne fait rien est indiscernable d'une file vide — les deux rendent
`attempted: 0`, et l'opérateur qui appuie sur « Réessayer » pendant une fenêtre de report ne peut
pas distinguer « rien à envoyer » de « pas encore ».

✅ **Ré-éditer une saisie en échec remet son budget à zéro** (`db/local-edit.ts`, `_rearmAbsorber`).
L'entrée qui absorbe une édition neuve gardait les `attempts` de ses échecs précédents : un
opérateur qui corrigeait sa saisie la voyait écartée un essai plus tard, pour des échecs
**antérieurs à la correction** — que la correction pouvait précisément avoir levés.

#### Une entrée `inFlight` n'est plus un cul-de-sac

_Gaté par `__tests__/capabilities/offline/push-engine.test.ts` §⑧._

🛑 **`inFlight` s'écrit avant l'appel et se lève à son issue ; entre les deux, une session qui meurt
laissait l'entrée dans un état que RIEN ne rejoue** — `REPLAYABLE` ne tient que `pending` et
`failed` — et dont aucun geste ne sort. Sur un téléphone qui se met en veille pendant une synchro,
c'est le cas ordinaire, pas le cas rare. La saisie n'était pas perdue (`features` la garde), ce qui
est le pire : l'opérateur voyait un compteur de saisies dues qui ne redescendait plus, sur une file
dont le bouton « Réessayer » ne faisait rien pour cette entrée-là.

Le drain reprend désormais en tête de passe toute entrée `inFlight` **abandonnée**, et c'est son
ÂGE qui décide — `inFlightAt`, écrit dans la même écriture que l'état :

| Ce qu'on lit                      | Ce qu'on en conclut                                            |
| --------------------------------- | -------------------------------------------------------------- |
| `inFlightAt` absent               | une session **antérieure** à ce champ — donc abandonnée        |
| `inFlightAt` de plus d'une minute | plus rien n'est en vol : `fetchBounded` coupe à 15 s           |
| `inFlightAt` récent               | **on n'y touche pas** — un autre onglet est en train d'envoyer |

Cette règle est une seule fonction, `isAbandonedInFlight` (`db/outbox.ts`), lue par la passe qui
reprend l'entrée **et** par `countDue`, qui réveille cette passe. Tant que l'entrée est trop jeune,
la passe la compte **différée** : la minuterie reste armée, l'entrée repart seule au premier tic
après sa minute, et le bandeau dit « nouvel essai prévu ». Ni due ni différée, elle endormait la
minuterie : une saisie coupée par un rechargement attendait qu'on appuie sur « Synchroniser ».

⚠️ **La troisième ligne est la raison pour laquelle ce n'est pas « rejouer tout `inFlight` ».** Deux
onglets partagent cette base, pas leur réseau : reprendre une entrée qu'un autre onglet a sur le fil
enverrait un `DELETE` deux fois, et le second reçoit un 404 — c'est-à-dire une quarantaine immédiate
sur une opération qui avait réussi.

⚠️ **La reprise ne consomme PAS le budget et n'écrit aucun report** : l'entrée n'a pas échoué,
personne ne sait ce que le serveur a répondu, et une session interrompue n'est pas le fait de
l'opérateur. Le risque qu'elle rouvre — un envoi que le serveur avait bien appliqué — est celui que
l'identité cliente couvre, et qui est traité juste en dessous.

⚠️ **Les deux colonnes de droite ont été fausses jusqu'au 09/08/2026, et par deux mécanismes
différents.** La première situait le budget dans `db/sync.ts` et son application dans
`updateSyncQueueStatus` — tous deux partis avec le magasin v3, soit dans le
paragraphe 🛑 qui ouvre cette même section. La seconde annonçait `rejectedByServer` comme motif
unique, ce qui n'a plus été vrai dès `retryBudgetExhausted` puis la classe des statuts HTTP. Deux
énoncés dont la cible avait été supprimée ou réécrite sous eux — le mode d'échec n°3 du pré-vol,
dans une fiche qui décrit le module.

🛑 **Le plafond est appliqué au POINT DE SORTIE D'ÉCHEC** — `markFailure`, dans `packages/core/src/capabilities/offline/write/push-engine.ts`
: les quatre chemins d'échec du drain écrivaient chacun leur `failed` sans toucher
`attempts`. Un compteur que personne n'incrémente ne plafonne rien, et un plafond réparti sur
quatre sites se serait désynchronisé au premier cinquième chemin.

#### La classe du statut HTTP décide du sort de la saisie

_Gaté par `__tests__/capabilities/offline/push-engine.test.ts` §①quater._

| Réponse                                    | Budget             | Motif au plafond                          | Rejouable par l'opérateur |
| ------------------------------------------ | ------------------ | ----------------------------------------- | ------------------------- |
| réseau muet, délai dépassé                 | **épargné**        | — (report croissant, jamais écarté)       | —                         |
| 408, 429, 500, 502, 503, 504               | consommé           | `retryBudgetExhausted`                    | ✅                        |
| **501**                                    | **court-circuité** | `notImplementedByServer`                  | ✅                        |
| **401**                                    | **court-circuité** | **`authRequired`**                        | ✅                        |
| autres 4xx (400, 403, 405, 422…)           | consommé           | `rejectedByServer`                        | ❌                        |
| 404 sur `update`/`delete`                  | court-circuité     | `deletedOnServer`                         | ❌                        |
| couche sans cible d'écriture               | court-circuité     | `layerNoLongerWritable`                   | ✅                        |
| **409 sur `create`, ligne retrouvée**      | —                  | — (succès, identité réconciliée)          | —                         |
| **409 sur `create`, aucune ligne**         | consommé           | `rejectedByServer` (409)                  | ❌                        |
| **`2xx []` sur `create`, ligne retrouvée** | —                  | — (succès, identité relue par `local_id`) | —                         |
| **`2xx []` sur `create`, aucune ligne**    | consommé           | `rejectedByServer` (statut du 2xx)        | ❌                        |
| **`200 []` sans filtre sur `update`**      | court-circuité     | `deletedOnServer`                         | ❌                        |

#### Une session morte n'est pas un refus — et elle ARRÊTE le drain

🛑 **Ajouté le 02/09/2026.** Un 401 tombait dans la branche par défaut, c'est-à-dire
`rejectedByServer` — le seul motif que le contrat définit comme « ce que le rejeu ne peut pas
réparer », et que `REQUEUEABLE` exclut. Un jeton expiré est exactement l'inverse : le rejeu le
répare dès que l'opérateur se reconnecte. La saisie de terrain partait donc en quarantaine avec la
destruction pour seule sortie contractuelle, pour une cause qui se lève d'elle-même.

Le motif `authRequired` nomme un **état de la session**, pas un refus du serveur — et la nuance est
mesurable : en mode jeton du connecteur, le 401 que voit le drain est **synthétique** dès qu'un
renouvellement a été tenté et manqué — refusé, ou injoignable —, fabriqué par l'intercepteur ; sans
session stockée, c'est celui du serveur. Même code de statut, sens opposés.

⚠️ **403 n'y est PAS, et l'exclusion est la moitié intéressante.** Une première rédaction l'y
mettait, au motif que « les deux se lèvent avec une session qui porte le droit ». C'est faux : 401
dit que la session est finie — se reconnecter la répare, et c'est un geste que l'opérateur possède ;
403 dit que l'identité est connue et qu'elle n'a pas le droit, ce qu'aucune reconnexion ne change.
Élargir aurait de plus **détruit la contre-épreuve** posée le 09/08/2026 (« un 403 épuisé RESTE un
refus »), dont tout le travail est de prouver que `rejectedByServer` n'a pas été trop resserré. Un
motif qui avale sa propre contre-épreuve n'est plus vérifiable.

🛑 **Et c'est le seul échec qui ARRÊTE le drain.** Tout ce qui est en file derrière rencontrera la
même session morte : le rejouer dépense un budget pour rien — et en mode jeton, les requêtes qui
suivent présentent le jeton que le serveur vient de refuser, ou plus aucun si le renouvellement a été
refusé et le jeton effacé. La session revient par le connecteur, qui retente le renouvellement aux
moments que le drain arrêté n'écoute plus. ⚠️ Une saisie retenue faute de session (`heldForSession`)
est l'inverse sur ce point : les déclencheurs continuent, **tic périodique compris depuis le
06/10/2026** — une passe qui retient tout ne fait aucune requête, elle rend `attempted: 0` et
`deferred: 0`, ce que le tic lisait comme « rien de rejouable » : il s'endormait sur une file non
vide, et un lecteur de session n'annonce rien quand la session s'ouvre. Il en va de même d'une
saisie retenue pour la session qui l'a faite (`heldForOwner`, OF-33). Un réseau muet est le cas opposé : chaque entrée doit être tentée puis différée, c'est ce qui ramène
une tournée entière au drain suivant. Le rapport porte donc `haltedBy`, sans quoi un drain arrêté
est indiscernable d'un drain qui a fini — et `attempted` est désormais **compté dans la boucle** :
un chiffre dérivé du filtre annoncerait comme tentées des entrées jamais touchées.

Une session ABSENTE n'est pas un arrêt (OF-22, 3.15.0) : la passe passe outre les saisies d'une
couche `write.auth: "bearer"`, les compte dans `heldForSession`, n'envoie RIEN pour elles, et
continue avec le reste de la file. Elle ne suspend pas les déclencheurs — une saisie retenue ne
coûte ni requête ni mise de côté, et c'est ce qui la laisse repartir seule.

Une saisie faite sous UNE AUTRE session n'est pas un arrêt non plus (OF-33, 3.32.0) : même régime,
comptée dans `heldForOwner`. ⚠️ La bande de synchronisation ne le dit pas : elle lit
`heldForSession`, pas `heldForOwner` ; le compte se lit dans le rapport de la passe et dans le
détail de `geoleaf:offline:outbox-drained`.

#### Un 409 dit « je l'ai déjà » — il ne dit pas LAQUELLE

🛑 **Corrigé le 02/09/2026.** Le drain lisait le 409 comme un succès plein, si bien que l'entrée
quittait la file avec `FeatureRecord.serverId` toujours `null` : l'entité était alors réputée
synchronisée **localement** et injoignable **côté serveur**, chaque mise à jour ultérieure filtrant
sur `id=eq.null`. La saisie n'était pas perdue — pire, elle était silencieusement orpheline, et seul
un rapatriement complet de la couche la réparait.

Une création qui reçoit 409 **relit** donc l'identité par la clé que les deux côtés partagent —
`local_id`, celle-là même que la contrainte UNIQUE vient de refuser :

- **ligne trouvée** → `serverId` réconcilié, la file se vide, c'est le chemin nominal ;
- **tableau vide** → le serveur n'a **aucune** ligne sous notre identité cliente : le 409 venait
  d'une autre contrainte, donc rien n'a été écrit. Déclarer un succès viderait la file sur une
  écriture qui n'a pas eu lieu ;
- **relecture inexploitable** (réseau, refus) → on ne sait pas, donc **on ne tranche pas** :
  l'entrée reste rejouable plutôt que déclarée poussée ou refusée.

⚠️ **La relecture n'a lieu QUE sur une création dont l'identité manque** — un `update` ou un
`delete` nomme une ligne que l'enregistrement identifie déjà. Sur ces deux-là, le 409 garde sa
lecture historique, plus étroite que la vérité (une violation d'unicité sur une colonne métier
signifie elle aussi que rien n'a été écrit) : ce cas n'a **aucune mesure contre un vrai backend**,
il est donc nommé plutôt que deviné.

#### Le SECOND envoi n'est plus cru sur parole

🛑 **`lastWriteWins` renvoie sans le filtre de fraîcheur, et ce second envoi n'était pas vérifié.**
La garde de « zéro ligne touchée » exigeait `conditional` : la ré-émission tombait donc dans le
chemin de succès, et un `200 []` — la forme même dans laquelle ce serveur dit « rien ne
correspond » — vidait la file alors que rien n'avait été écrit.

Sans filtre, la requête ne porte plus que `id=eq.<serverId>` : zéro ligne dit alors que la ligne
**n'est plus là**, pas qu'elle est périmée. C'est le fait qu'un 404 porte, dit dans les mots de ce
serveur — d'où le même motif, `deletedOnServer`.

⚠️ **C'est un TABLEAU JSON qui fait la preuve**, jamais un corps vide : un `null` (204, absence de
représentation) ne prouve rien, et le lire comme un zéro ferait inventer un conflit à chaque mise à
jour d'une entité créée hors réseau, qui n'a pas de marqueur.

🛑 **Cette table n'existait pas, et son absence n'était pas une lacune de documentation : le code
n'avait qu'UNE branche.** Tout ce qui n'était ni 409 ni 404 sortait en `rejectedByServer` — motif
que le contrat définit comme « replay cannot fix » et que `REQUEUEABLE` exclut. Une maintenance
serveur épuisait donc le budget d'une saisie de terrain puis la rendait **non rejouable**, sa
seule sortie restante étant `discardQuarantined`, c'est-à-dire la destruction. Le drain se
déclenche au retour du réseau **et sur le bouton « Réessayer »**, et `attempts` est persistant en
base : trois clics d'opérateur pendant une fenêtre de maintenance suffisaient.

✅ **Le statut HTTP EST persisté depuis le 16/08/2026.** `markFailure` (`write/push-engine.ts`)
écrit `quarantineStatus` sur l'entrée mise en quarantaine — le motif reste une classe, le statut
est désormais l'observation qui l'accompagne.

⚠️ **Et il n'est écrit que lorsqu'il EXISTE.** Une quarantaine qui ne vient pas d'une réponse
serveur — `layerNoLongerWritable`, réseau muet au plafond — reste sans le champ. Un `0` aurait dit
« le serveur a répondu 0 », c'est-à-dire une observation fausse et indiscernable de « pas de
réponse » : ici, l'**absence** du champ porte l'information.

⚠️ Cette ligne a dit « le statut HTTP n'est **pas persisté** […] le champ toucherait le magasin,
donc une décision de forme » jusqu'à cette relecture. Le fait était vrai à sa date ; le motif, lui,
était faux dès l'écriture — **ajouter un champ à un enregistrement ne touche pas la FORME du
magasin**, ni son `keyPath`, ni sa version. A16 n'a jamais interdit ce champ.

⚠️ **Coalescence et idempotence ne sont PAS ici, et c'est délibéré.** Elles exigent un `localId`
**indexé** que `sync_queue` n'a pas ; les poser dessus imposerait d'inférer une identité
d'entité **par vocabulaire d'opération** — le code que le contrat existe pour retirer. Elles
appartiennent à 4.4/4.5, avec les producteurs de l'outbox.

⚠️ **Aucune migration de données** — décision **A16** : l'application n'a pas d'utilisateurs.
Cette décision se périme au premier déploiement terrain et doit être relue à ce moment-là.

### L'identité, le marqueur et la session — cinq défauts fermés le 17/09/2026

_Série de correctifs du 17/09/2026 sur le cycle d'écriture. Prouvés avant correctif par
`__tests__/capabilities/offline/write-cycle-defects.test.ts`, et sur le bundle livré par
`e2e/44-editor-update-reaches-row.spec.ts`._

🛑 **L'ÉCRIVAIN NE CONNAÎT PAS LES CLÉS DU MAGASIN, et rien ne les lui traduisait.** Un plugin
d'édition nomme une entité existante par l'identifiant que la carte affiche — `properties.id`,
l'identité SERVEUR —, alors que le rapatriement range l'enregistrement sous `properties.local_id`
ou `srv:<id>`. `applyLocalEdit` créait donc un SECOND enregistrement, sans identité serveur, et
l'envoi partait en `?id=eq.null`. Le moteur tenant toute écriture en file, cela manquait la ligne
pour **toute** modification et **toute** suppression d'une entité existante — rapatriée ou non.

`db/local-edit.ts#resolveEntity` résout l'identité AVANT toute lecture par clé, dans la même
transaction : clé du magasin, sinon enregistrement de la même couche portant cet identifiant
serveur, sinon `srv:<id>` — la clé que le rapatriement lui donnerait. L'identité `loc:` d'une
entité que le magasin ne tient plus reste telle quelle, et le drain **n'envoie rien** quand
l'enregistrement ne connaît aucune ligne serveur.

⚠️ **Conséquences visibles fermées avec lui** : une entité modifiée n'est plus dessinée deux fois
hors ligne (un seul enregistrement), et une entité supprimée quitte la carte (la suppression est
rangée sous la clé que la lecture locale filtre).

⚠️ **Ce qu'un appareil déjà passé par le défaut garde** : un enregistrement de trop par entité,
celui que le défaut a écrit, et son entrée en quarantaine `rejectedByServer` — non rejouable.
Rééditer l'entité envoie une écriture qui, elle, atteint la ligne.

🛑 **UNE SUPPRESSION EN CONFLIT PASSAIT POUR UN SUCCÈS.** Le test « zéro ligne touchée » ne visait
que les modifications : un `DELETE` filtré auquel le serveur répond `200 []` sortait en succès,
l'entrée quittait la file, et la ligne serveur revenait au rapatriement suivant. La lecture vaut
désormais pour les deux verbes, et le conflit est réglé par la politique déclarée —
`lastWriteWins`, donc la suppression repart sans filtre et l'emporte (arbitré le 17/09/2026).

🛑 **LE MARQUEUR DE FRAÎCHEUR NE SUIVAIT PAS L'ÉCRITURE.** L'enregistrement gardait celui d'avant
l'envoi, quand le serveur le déplace à chaque écriture : la modification suivante partait filtrée
sur un marqueur périmé et comptait l'écriture de l'appareil pour celle d'un autre — un faux
conflit, qu'un journal de conflits enregistrerait comme réel. L'enregistrement prend le marqueur
rendu avec la ligne écrite, et une entrée empilée pendant l'envoi est recalée sur lui.

🛑 **ET L'ENVOI RÉÉCRIVAIT CE QU'IL AVAIT LU AVANT.** Une correction faite pendant la requête
était écrasée par la copie d'avant, marquée `synced`, puis renvoyée telle quelle au serveur par
l'entrée empilée : la correction était perdue des deux côtés. L'enregistrement est relu après la
réponse, et ce qui a changé entre-temps reste dû.

🛑 **LE DIALECTE `rest` USAIT LE BUDGET D'UN TROU DU CORE.** Refusé par son nom mais rendu comme un
échec ordinaire, il épuisait le budget d'essais puis tombait sous `retryBudgetExhausted` — « le
serveur n'a jamais répondu », alors qu'aucune requête n'était partie. Le motif `dialectNotSupported`
le dit, la mise à l'écart est immédiate, et le rejeu n'est accepté que si la couche ne déclare plus
ce dialecte. Le défaut du schéma passe à `collection`.

🛑 **UNE SESSION MORTE COÛTAIT UNE SAISIE PAR MINUTE.** Le drain s'arrête au premier 401 et écarte
CETTE saisie ; chaque déclencheur suivant rencontrait la même session morte et écartait la
suivante. Les déclencheurs automatiques — `online`, réveil d'onglet, tic périodique — se taisent
tant qu'une passe s'est arrêtée ainsi, et repartent à la première passe qui ne s'arrête plus —
l'état se lit dans l'annonce de fin de passe, donc les passes lancées ailleurs comptent aussi. Ne
sont jamais retenus : un envoi demandé à la main, la passe qui suit une remise en file, et la passe
d'armement d'une page neuve — l'état ne survit pas au rechargement.

⚠️ **Le retour de session appartient au connecteur**, et le contrat le disait déjà : le cœur ne
sait pas ce qu'est une connexion. `@geoleaf-plugins/connector` appelle
`Storage.requeueAll("authRequired")` puis `Storage.pushOutbox()` — les deux gestes publics qu'une
application qui se connecte par ses propres moyens fait aussi. Depuis la 3.15.0 le premier suffit :
une remise en file demande elle-même sa passe (cause `requeue`, rangée parmi les causes manuelles,
donc non retenue par la pause de session morte). Le second appel du connecteur reste, et le verrou
de `pushOutbox` l'absorbe.

### Le conflit RELIT ce qu'il écrase, et le garde — 17/09/2026

_Gaté par `__tests__/capabilities/offline/conflict-store.test.ts`, et sur le bundle livré par
`e2e/45-conflict-keeps-losing-version.spec.ts`._

🛑 **LA POLITIQUE ÉTAIT DÉCLARÉE ET AVEUGLE.** `lastWriteWins` est devenue observable le
17/09 : le drain détecte le conflit, le journalise, puis renvoie l'écriture sans filtre. Ce
qu'aucune partie du cycle ne faisait était **REGARDER** la ligne qu'elle allait détruire. Après
une modification tranchée le serveur porte encore une ligne ; après une **suppression**
tranchée il n'en porte plus, et rien d'autre non plus — la seule perte irrécupérable de tout le
cycle d'écriture.

`write/conflict-store.ts` relit la ligne par son identité serveur, puis `settleByLastWrite`
envoie l'écriture non filtrée, puis — **et seulement si elle a atterri** — archive ce qui vient
d'être détruit. Un conflit consigné pour une écriture qui n'a pas eu lieu serait une
observation sur rien, et l'entrée est encore en file à ce moment-là : elle reviendra et sera
tranchée à nouveau.

🛑 **LA RELECTURE NE DÉCIDE JAMAIS SI L'ÉCRITURE A LIEU.** Un serveur qui accorde `UPDATE` sans
`SELECT` est un partage de droits ordinaire : conditionner l'écrasement à cette lecture ferait
dépenser le budget de tout conflit puis le mettrait en quarantaine — c'est-à-dire **abroger en
silence** la politique arbitrée le 17/09. Ce que la lecture n'établit pas est CONSIGNÉ comme
non établi, jamais inventé :

| `readOutcome` | Ce qu'il dit                                             | `serverFeature` |
| ------------- | -------------------------------------------------------- | --------------- |
| `read`        | la ligne a été lue — c'est elle qui a été écrasée        | la ligne        |
| `absent`      | le serveur ne portait AUCUNE ligne : rien n'a été écrasé | `null`          |
| `unreadable`  | la relecture n'a pas conclu, et l'écrasement a eu lieu   | `null`          |

C'est l'idiome que `quarantineStatus` applique déjà : **l'absence porte l'information**, un
`null` posé « pour remplir » dirait quelque chose de faux.

⚠️ **La ligne serveur est une PREUVE, jamais une source.** Rien ne la réécrit dans `features` :
le faire écraserait ce que l'opérateur a saisi — le défaut corrigé le 17/09/2026 sous « l'envoi
réécrivait ce qu'il avait lu avant », revenu ailleurs. Une garde le tient, vue rouge sur la mutation — « expected 'vu du bureau' to
be 'relevé sur le terrain' ».

⚠️ **`markerOf` a DÉMÉNAGÉ** de `write/push-engine.ts` vers `write/conflict-store.ts`. Le drain
lit le marqueur que le serveur rend après une écriture, ce module celui qu'il rend avant d'être
écrasé : deux copies auraient été deux définitions de « ce qui compte comme marqueur », et la
moitié du cycle qui dérive comparerait contre ce que l'autre n'écrit jamais. La dépendance est
à sens unique — le drain importe ce module, jamais l'inverse.

### Côté Service Worker

- **Il ne porte AUCUNE version**. `indexedDB.open("geoleaf-db")` sans
  second argument : la désynchronisation devient **inexprimable**, pas seulement difficile. Le
  contrôle de version est remplacé par une **détection de capacité**. Vérifié au passage en v4 :
  le worker a suivi **sans qu'une ligne change**.
- **Il ne retient aucune connexion** (`withIndexedDB`, fermeture en `finally`). Une connexion
  vivante est la seule chose qui bloque une montée de schéma — et ce risque **n'existait pas**
  avant que 3.1 ne fasse aboutir l'ouverture.
- **Le cache de tuiles survit au déploiement** : `geoleaf-data-tiles`, sans version
  dans le nom. `activate` ne purge que les caches **versionnés** d'une autre version — ce qui
  survit, survit **par son nom**, pas par une liste d'exceptions.
- **Il route sur les origines DÉCLARÉES**, plus par sous-chaîne de hostname, ni par
  reniflage de chemin, ni sur une blacklist `/api/`. Les heuristiques restantes sont un chemin
  d'**amorçage** explicite, jamais emprunté par un profil qui déclare.
- **Une réponse opaque n'entre pas en cache, et on le DIT**. La décision est
  inchangée — une opaque est invérifiable et coûte au quota bien plus que sa taille —, mais une
  origine déclarée `cacheable: true` qui répond en opaque est désormais journalisée.
- **Une réponse authentifiée n'entre pas dans un cache PARTAGÉ — mais deux signaux seulement le
  décident** : l'en-tête `Authorization` (ce que pose le connecteur, capté par `carriesCredentials`)
  et `Cache-Control: private`/`no-store` (honoré par `refusesSharedCache`). ⚠️ **Ce que la requête
  ne dit PAS** : une API authentifiée par **cookie same-origin** est appelée avec le mode
  credentials `same-origin` — le DÉFAUT de `fetch()`, indiscernable d'un chargement de données de
  profil légitimement cachable. Durcir `carriesCredentials` à `credentials !== 'omit'` rejetterait
  le `same-origin` (les données de profil) ET le `include` (navigations et sous-ressources
  `<script>`/`<link>`/`<img>` sans `crossorigin`) — presque tout le same-origin : ce serait la fin
  du hors-ligne, pas un durcissement. **La protection est donc un CONTRAT SERVEUR, à porter par
  l'intégrateur** : une API authentifiée par cookie same-origin DOIT répondre `Cache-Control: private`
  (ou `no-store`), ou être déclarée `cacheable: false`. Les deux voies d'application existent déjà ;
  seul l'écrit du contrat manquait.

## Configuration

Bloc `modules.offline` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre     | Type      | Défaut  | Où c'est lu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------- | --------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dataOrigins` | array     | `[]`    | `capabilities/offline/install.ts` → `lifecycle.ts` → `data-origins.ts` (normalisation), publié dans le store `preferences` et **relu par le Service Worker**. Remplace le routage par devinette : sous-chaînes de hostname, reniflage de chemin, domaine en dur et exclusion `/api/`. La forme d'un élément est `DataOriginDeclaration` (`contracts/sync.contract.ts`) — figée là, jamais dupliquée ici. Depuis 3.4.0 un élément peut porter `prefetch` : **la préparation hors-ligne ne rapatrie une origine tierce que déclarée `cacheable: true` ET `prefetch: true`** (`cache/resource-enumerator.ts` → `prefetchVerdict`, voir « La préparation ne rapatrie qu'une origine qui l'autorise »)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `banner`      | `object`  | —       | `capabilities/offline/install.ts` → `lifecycle.ts` → `ui/sync-banner.ts`. Une seule clé, `enabled` (défaut **`true`**) : la bande posée en tête de `.gl-main`, **en surimpression de la carte** (3.23.0, décidé le 02/12/2026 : dans le flux, elle poussait la carte de 21 à 27 px à son apparition) — sa hauteur publiée dans `--gl-map-top-inset`, que lisent les surfaces ancrées en haut (contrôles du moteur, recherche, barre mobile, thèmes) ; sous 600 px ses informations passent à la ligne plutôt que d'être coupées, et ses deux boutons prennent ensemble une ligne à eux, sans `sticky` (sous WebKit, l'action se posait sur la dernière information et la croix partait seule) — réseau, profondeur de la file, dernière synchro acceptée, quarantaine, un bouton « Synchroniser » et un bouton de renvoi. **Elle dit aussi « connexion requise » (06/10/2026)** tant que la dernière passe a retenu une saisie faute de session (`heldForSession > 0`) et qu'une écriture reste due — lu dans le `detail` de `geoleaf:offline:outbox-drained`, comme la pause des déclencheurs, parce que les passes à lire comprennent celles que la bande n'a pas demandées ; la mention tombe à la passe suivante qui ne retient rien, et l'apprendre ramène une bande acquittée. Sans elle l'opérateur lisait « 1 en attente », en ligne, appuyait sur « Synchroniser » et relisait « 1 en attente ». 🛑 Elle le DIT et n'offre aucun bouton de connexion : qui tient la session — un plugin, l'hôte — n'est pas au core de le savoir. **Au même emplacement, « nouvel essai programmé » (3.20.6)** quand la dernière passe n'a rien tenté parce que toute écriture due était encore dans son délai de reprise (`attempted === 0`, `deferred > 0`) : le drain passe devant, il n'attend pas, et « Synchroniser » ne changeait rien à l'écran sans un mot. La session l'emporte — c'est celle sur laquelle l'utilisateur peut agir. **Rien de dû mais une quarantaine : « Rien en attente »** (3.20.6), et non plus « Tout est envoyé » à côté de « 1 bloquée(s) » — une saisie mise à l'écart n'est pas partie, et c'est le cas de toute couche éditable d'un livrable. **Rien de dû et aucune synchronisation passée : « Rien en attente » aussi** (3.21.0) — « Tout est envoyé » exige une synchronisation passée et aucune quarantaine ; il s'affichait à côté de « jamais synchronisé ». **La file qui ne se lit pas : « File d'envoi illisible »** (3.33.0, `SyncStatus.unread`), bande affichée et « Synchroniser » offert — elle se taisait comme sur une file vide. **Trois mentions de plus (24/12/2026)** : « refusée par le serveur » quand une saisie due porte un refus 4xx (`SyncStatus.refused`), qu'une simple « en attente » cachait et que la correction de la saisie efface ; « gardée sur cet appareil », en texte neutre, pour la saisie d'une couche à laquelle le profil ne donne aucun serveur (`SyncStatus.kept`), qui comptait comme « bloquée » et n'attend rien ; et tous les comptes s'accordent au singulier (`getCountLabel`). La file est la même pour tous les onglets : un changement fait dans l'un repeint la bande des autres (`write/queue-channel.ts`, `BroadcastChannel`). 🛑 **Elle est montée en permanence et ABONNÉE en permanence, mais ne s'AFFICHE que lorsqu'elle porte une information** — file non vide, entrée mise à l'écart, ou réseau tombé. Motif mesuré : sur un profil de consultation elle ne quittait jamais l'état « En ligne · Tout est envoyé · jamais synchronisé », pour ~43 px de chrome par-dessus les pastilles de thème ; et sur un livrable c'est le SEUL état atteignable, `build-deploy` retirant les cibles d'écriture. `enabled: false` ne monte rien du tout, écouteurs compris. ⚠️ **Le renvoi acquitte ce qui a été VU, pas ce qui arrivera** : la bande revient dès que la situation empire — une écriture due de plus, une mise à l'écart de plus, ou le réseau qui tombe. Rien n'est persisté : un acquittement d'hier ne dit rien de la file d'aujourd'hui. ⚠️ **La copie permanente, elle, vit dans la modale du cache** (`@geoleaf-plugins/offline-ui`, au-dessus de l'accordéon STATUT) : c'est là qu'on vient poser la question quand la bande s'est tue, donc elle répond même au repos et n'a pas de bouton de renvoi. ⚠️ **La bande publie son encombrement** dans `--gl-map-top-inset`, mesuré et non supposé : la carte est `inset: 0` dans `.gl-main`, donc la bande la RECOUVRE au lieu de la pousser, et les surfaces ancrées en haut ajoutent ce jeton à leur `top`. Le remède est d'EMPILER, jamais de monter un z-index — la bande n'y nomme personne. ⚠️ **Le détail entrée par entrée n'y est PAS**, et c'est une frontière : cette liste est la modale du plugin `editor`, donc une surface de plugin. Le core la reproduire serait la dupliquer, l'atteindre serait le faire dépendre d'un plugin — l'appui fait donc ce qui n'a pas d'autre domicile, demander un drain. **Une saisie mise à l'écart faute de session (`authRequired`) garde le bouton offert (02/12/2026)** : après un 401 rien n'est plus dû, et le bouton se grisait sur le seul cas où l'appuyer, reconnecté, est le remède ; l'appui la remet alors en file (`requeueAll("authRequired")`, qui demande la passe). Le décompte vient de la même lecture que l'état (`readSyncStatusForStrip`), hors de `SyncStatus`, forme publiée. ⚠️ La bande **prend un arrêt de tabulation** (`tabindex="0"`) : elle ne se replie jamais sur deux lignes, donc elle défile sur un écran étroit, et le scan axe classe « serious » une région qui défile sans jamais prendre le focus — un utilisateur au clavier ne peut pas en lire la fin |
| `drain`       | `object`  | —       | `capabilities/offline/install.ts` → `lifecycle.ts` → `write/outbox-drain-triggers.ts`. Une seule clé, `pollIntervalMs` (défaut **60 000**, `0` désactive) : la période du tic de réessai. Une valeur qui n'est pas un nombre fini (texte, `NaN`) garde le défaut et le journal le dit. ⚠️ Elle ne gouverne **pas** les trois autres déclencheurs (`online`, réveil d'onglet, stockage prêt), qui ne sont pas optionnels. Le défaut est **dérivé** de l'échelle de recul du drain (30 s de base, ×4, plafond 8 min) : deux fois le pas de base et un huitième du plafond, ce qui borne à une minute le retard sur `nextAttemptAt` à n'importe quel barreau 🛑 **Le tic ne LIT la base que s'il peut y avoir quelque chose.** Ses trois portes étaient `navigator.onLine` puis `countDue()`, si bien qu'une application à file vide — la quasi-totalité du temps — ouvrait une transaction IndexedDB par minute et par onglet pour apprendre à chaque fois qu'il n'y avait rien à faire. Un drapeau tenu par les faits que le core connaît déjà (une passe qui n'a rien tenté ET rien laissé de côté ; l'événement `geoleaf:offline:outbox-queued` qui le rallume) rend le tic gratuit au repos. ⚠️ `deferred > 0` le garde ALLUMÉ — ces entrées attendent leur délai, et le tic est ce qui reviendra pour elles ; et le drapeau démarre à VRAI, « je ne sais pas » devant vouloir dire « regarde ».                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `enabled`     | `boolean` | `false` | `install.ts` → étape de cycle de vie partagé. **Opt-in**, et conditionné à `modules.pwa.enabled`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `cache`       | `object`  | —       | Passé tel quel au cycle de vie. Le schéma n'annonce **aucun** défaut à ce niveau — voir ci-dessous                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

⚠️ **`enableWhenAbsent: false` — c'est un VRAI opt-in**, et le seul de ce lot. Le contraste avec
[`legend`](legend.md), [`filter`](filter.md) et [`permalink`](permalink.md) est délibéré : celles-là
sont opt-out parce qu'un opt-in lirait `undefined` au démarrage et disparaîtrait en silence. Ici,
**disparaître en silence est le comportement voulu** — une capacité qui remplit la base locale du
navigateur ne doit pas s'activer par accident.

### Les sous-clés de `cache`

⚠️ **Cette table n'est PAS gatée**, et c'est structurel : le garde ne lit que les clés de **premier
niveau** du `configSchema`. `cache.enableTileCache` y serait rejeté comme « paramètre documenté
absent du configSchema ». L'en-tête dit `Sous-clé` et non `Paramètre` pour cette raison exacte —
c'est ce mot qui décide quelle table est lue.

| Sous-clé              | Type      | Défaut | Effet                                                                                                                                     |
| --------------------- | --------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `enableProfileCache`  | `boolean` | `true` | Mettre en cache les couches du profil                                                                                                     |
| `enableTileCache`     | `boolean` | `true` | Télécharger les tuiles des fonds hors-ligne et des couches tuilées — un **veto** ; une origine tierce seulement déclarée `prefetch: true` |
| `maxCacheBytes`       | `number`  | 250 Mo | Budget d'octets. **`0` désactive l'éviction**, il ne la rend pas immédiate                                                                |
| `maxTileCacheEntries` | `number`  | 2 000  | Plafond, en **entrées**, du cache opportuniste de tuiles du Service Worker — voir §Les DEUX budgets. `0` le désactive                     |

⚠️ **Le défaut de `maxCacheBytes` est une duplication DÉLIBÉRÉE** d'une constante de
`cache/cache-manager.ts`, qui n'est pas exportée — précisément pour que le gestionnaire de cache
reste hors de la clôture de démarrage. L'égalité des deux valeurs est **épinglée** par
`__tests__/capabilities/config-schema-coverage.test.ts`. C'est pour cela que la valeur est écrite
ici en prose et non en littéral : le chiffre a un propriétaire, et ce n'est pas ce document.

---

## Contrat exposé

### `GeoLeaf.Storage` — posée par le KERNEL, pas par la capacité

C'est le point le plus important de cette fiche, et le moins évident : la façade que tout le monde
appelle est montée par `packages/core/src/kernel/storage/facade.ts`, **qui s'auto-monte**. La
capacité, elle, y **injecte** ses modules quand son moteur arrive.

| Membre                             | Ce que c'est                                                                                                   |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `DB`                               | La base locale et ses modules enregistrés — `db/db-modules-registry.ts` les liste, le compte ne se recopie pas |
| `CacheManager`                     | Téléchargement, état, quota, annulation                                                                        |
| `Cache`                            | Persistance de la sélection, et le sélecteur de couches                                                        |
| `isAvailable()`                    | Le moteur est-il injecté                                                                                       |
| `isPluginLoaded()` · `whenReady()` | **Délégués au contrat partagé** — voir ci-dessous                                                              |
| `pullLayer(layerId, options?)`     | **Rapatriement borné** — voir ci-dessous                                                                       |
| `getSyncReport()`                  | **Rapport par couche** — voir ci-dessous                                                                       |
| `getStats()`                       | Décomptes agrégés — `layers`, les deux magasins **v4**, et `conflicts` (v6)                                    |
| `requeueAll(reason?)`              | **Sortie de quarantaine groupée** (02/09/2026) — voir ci-dessous                                               |
| `requeueableReasons()`             | **Les motifs qu'un geste d'opérateur lève** (17/09/2026) — voir ci-dessous                                     |
| `discardQuarantined(id, localId)`  | **Destruction confirmée**, qui rend l'entité à la vérité du serveur (25/09/2026) — voir ci-dessous             |
| `listConflicts(layerId?)`          | **Les versions qu'un conflit tranché a écrasées** (v6, 17/09/2026)                                             |
| `clearConflicts(layerId?)`         | La purge de ce magasin — **la seule, et manuelle à dessein**                                                   |
| `resolveOptions(url)`              | **La liste d'un menu déroulant, gardée hors réseau** (3.10.0) — voir ci-dessous                                |
| `preflight()`                      | **« Puis-je partir ? » en une lecture** (3.10.0) — voir ci-dessous                                             |
| `prefetchVerdict(url)`             | **Le verdict de la règle d'origine, demandé AVANT le téléchargement** (3.15.0) — voir « La règle » plus bas    |

#### `preflight()` — « puis-je partir ? », lu avant la coupure

Chaque fait avait déjà sa porte — le rapport par couche (`getSyncReport`, qu'aucune surface produit
n'appelait), la file (`getSyncStatus`), le quota (`getStats`), la dernière préparation (le
manifeste du cache) — sauf un : **le navigateur garde-t-il les données de cette origine ?** La PWA
demande la persistance au démarrage et **journalisait** seulement la réponse ; rien ne la relisait.
`report/preflight.ts` la relit (`navigator.storage.persisted()`, projeté sur
`StoragePersistenceRegime`, type du contrat qui attendait son implémenteur) et assemble le tout.

| Champ         | Ce qu'il dit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `verdict`     | `notReady` : l'appareil n'a jamais été préparé (`preparation` à `null` : sans son profil, l'application ne démarre pas hors réseau), ou une couche qui déclare une source n'est pas sur l'appareil (`declaredNeverPulled`, `pullFailed`) · `degraded` : départ possible, mais rapatriement incomplet ou ancien, entrées écartées, origine évinçable (`bestEffort`, `unsupported`), zooms non préparés, plafond de tuiles atteint, ressources en échec, session d'écriture expirée ou absente · `ready` sinon |
| `persistence` | `persistent`, `bestEffort` ou `unsupported` — **lu**, jamais supposé ; Chromium sans tête refuse                                                                                                                                                                                                                                                                                                                                                                                                             |
| `quota`       | la forme de `getStats().storage`, ou `null` quand le navigateur ne dit rien                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `layers`      | le rapport des seules couches qui déclarent une source (`notDeclared` exclues)                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `queue`       | `getSyncStatus()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `preparation` | `cachedAt`, nombre de ressources en échec, et la **trace** de l'énumération des tuiles — `null` sur un appareil jamais préparé                                                                                                                                                                                                                                                                                                                                                                               |
| `session`     | la session d'écriture telle que son détenteur la dit — `{ state, expiresAt }`, `state` valant `valid`, `expired` ou `absent` — ou `null` quand personne ne la dit (3.11.0)                                                                                                                                                                                                                                                                                                                                   |

- **La trace de préparation est neuve.** Un zoom sauté parce qu'il portait trop de tuiles, ou une
  énumération arrêtée au plafond total, n'était que **journalisé** (`cache/calculator.ts`) : la
  console d'un appareil sur le terrain ne se lit pas. `CacheManager.cacheProfile` crée désormais
  une `TilePreparationTrace`, la fait descendre jusqu'au calculateur (énumérateur, résolveur de
  style) et l'écrit au manifeste. Trouvé en chemin : `getCacheStatus().cachedAt` valait **toujours
  `null`** — il lisait un champ que le manifeste n'écrivait pas ; il est écrit, et un manifeste
  antérieur retombe sur son `generatedAt`.
- **Ne jette jamais.** Chaque fait est lu seul : illisible, il est rapporté absent (`null`), sans
  emporter les autres. Une file illisible porte
  `queue.unread: true` et rend au mieux `degraded` (3.33.0). Un rapport par couche illisible rend
  `notReady` — on ne peut rien garantir ;
  un manifeste illisible aussi, comme un appareil jamais préparé.
  Sans moteur câblé : `null`.
- **La session d'écriture, le cœur ne la lit pas : on la lui DIT** (3.11.0). Le jeton appartient
  à son détenteur — le connecteur quand il gère la session, l'hôte quand il donne le sien
  (`getToken`) —, et le cœur n'authentifie rien. Le détenteur s'inscrit par
  `Sync.registerSessionReader` (OF-21) ; le cœur ne lit jamais le namespace d'un plugin, ce qui
  l'aurait fait dépendre d'une propriété de ce plugin. Le lecteur ne doit rien renouveler : la
  lecture du connecteur qui présente un jeton (`resolveSession`) le renouvelle, la sienne lit le
  magasin tel qu'il est. **Borné dans le temps** : c'est du code étranger, et un lecteur qui ne
  répond pas laisse la session inconnue, jamais le pré-vol sans réponse.
- **Une session valide ne fait pas le verdict.** L'heure d'expiration est un fait ; qu'elle tombe
  dans la tournée n'en est pas un — personne ici ne sait combien de temps elle dure. Et une session
  manquante ne rend jamais `notReady` : aucune entité ne quitte l'appareil avec elle, et les
  saisies attendent en file une connexion (la reprise du connecteur les remet en route).

La fenêtre d'`offline-ui` l'affiche à côté du téléchargement (`CDC_offline-ui.md`). Preuve sur le
bundle livré : `e2e/61-preflight-flags-unpulled-layer.spec.ts` ; pour la session, le lien entre le
bundle du connecteur et celui du cœur : `e2e/66-preflight-reports-write-session.spec.ts`.

#### `resolveOptions(url)` — une saisie hors réseau n'est complète qu'avec ses listes

Un champ `dropdown` qui charge ses choix par URL (`fetchOptions`, sur le champ ou sur son bloc
`edit`) les refaisait venir du réseau à chaque rendu : hors réseau, il n'offrait que son invite. Le
moteur garde désormais ces listes, **dans le magasin `preferences`** — clé `offline.optionList:<URL
absolue>`, même geste que `offline.pullState`, aucune montée de schéma — et **pas dans `layers`**,
où la préparation range ses autres ressources : `layers` est le magasin que le budget de cache
évince, les plus anciens d'abord, et les ressources de configuration sont téléchargées les
premières. Une liste rangée là serait la première à partir.

- **Deux écrivains.** La préparation (`CacheManager.cacheProfile`) : l'énumérateur liste chaque
  `fetchOptions` des couches choisies, sur ses **deux** branches (`configFile` et `layerTemplates`)
  et sous ses **deux** clés, en ressource `optionList` que le téléchargement ne voit jamais ; puis
  toute résolution en ligne — un formulaire ouvert une fois en ligne fonctionne ensuite hors réseau.
- **Cache d'abord.** Une liste tenue répond aussitôt ; en ligne, elle est rafraîchie DERRIÈRE la
  réponse. Hors réseau sans liste tenue : `null`, et aucune requête.
- **Authentifiée comme la page.** La requête est le `fetch` de la page, borné : un connecteur qui
  authentifie son origine l'authentifie aussi — le cas que le service worker ne sait pas garder.
- **Ne jette jamais.** `null` quand rien ne peut répondre — sans moteur, hors réseau sans liste,
  ou liste injoignable — et l'appelant va chercher lui-même. Ce qui n'est pas une liste de
  `{ value, label }` n'est pas gardé.

Le seul appelant du dépôt est `editor`, qui la branche dans `@geoleaf/field-renderer`
(`setOptionsResolver`). Preuve sur le bundle livré : `e2e/60-option-list-offline.spec.ts`.

#### `requeueAll()` — parce qu'une sortie qu'on répète quarante fois n'est prise par personne

`requeueQuarantined(id)` prend un identifiant de contrat, **valeur que rien n'affiche** : la seule
manière de s'en servir était de lister la file dans une console et d'y coller un identifiant. C'est
ce qui explique qu'elle n'ait eu **aucun appelant** hors de la façade. Or ce qui produit des
quarantaines n'est jamais une entrée isolée — un jeton expiré, une fenêtre de maintenance ou un trou
de couverture en écarte une tournée entière d'un coup.

⚠️ **Elle DÉLÈGUE à `requeueQuarantined`, elle ne réimplémente rien** : la règle qui décide — motif
rejouable, cause observée comme levée — garde exactement un auteur. Un traitement par lot qui
déciderait pour lui-même serait une seconde autorité, libre de diverger sur le point même que
l'arbitrage du 07/08/2026 a tranché. Ce que la règle refuse est **compté** (`skipped`), jamais avalé.

⚠️ **Depuis la 3.15.0 les deux partagent `_requeueOne`, et le motif est le signal.** Les trois
sorties (`requeueQuarantined`, `requeueAll`, `discardQuarantined`) émettent
`geoleaf:offline:quarantine-exited` — **une fois par geste** : quarante saisies remises en file sont
un événement et une passe, pas quarante. Si `requeueAll` avait continué de boucler sur la sortie
unitaire, elle aurait annoncé et demandé une passe à chaque entrée. Un geste qui ne déplace rien
— un refus, un lot vide — n'annonce rien. Une sortie `requeued` est entendue par
`outbox-drain-triggers.ts`, qui rallume le tic et demande la passe ; une sortie `discarded` ne
demande rien, il ne reste rien à envoyer.

`Storage.DB.listPendingEdits()` rend désormais `quarantine` et `quarantineStatus` sur une entrée
mise de côté : le motif n'était lisible que par l'interne `_ensureModule("Outbox")`.

#### `requeueableReasons()` — parce qu'un bouton qui ne fait rien apprend à ne plus l'enfoncer

🛑 **LA RÈGLE DU REJEU DOIT GARDER UN SEUL AUTEUR.** Une interface qui offre « tout réessayer
(motif X) » doit savoir **avant le clic** pour quels motifs cette phrase est vraie. Sans cette
lecture, chaque surface coderait la liste en dur — et un plugin ne peut pas importer le cœur
(`INV-NS`), donc sa copie serait libre de diverger sur le point même qu'a tranché l'arbitrage
du 07/08/2026, sans qu'aucune gate puisse confronter les deux.

⚠️ **Elle ne promet PAS qu'une entrée reviendra** : `requeueQuarantined` vérifie toujours que
la cause est OBSERVÉE comme levée là où c'est vérifiable. Elle dit quels motifs ont une sortie
**du tout** — les deux autres sortent par `discardQuarantined`, c'est-à-dire par la
destruction.

#### `discardQuarantined()` — la saisie détruite rend l'entité à la vérité du serveur

La destruction ne part que sur confirmation : l'appelant rend le `localId` de l'entrée, qu'il ne
connaît qu'en l'ayant listée. Puis l'enregistrement local de l'entité revient à la vérité du
serveur, **sauf si une autre entrée de la file la nomme encore**, auquel cas c'est du travail vivant
et rien n'y touche :

- **sans identité serveur** (une création jamais arrivée) **ou `deletedOnServer`** : l'enregistrement
  est retiré, puisque le serveur n'a rien à rendre ;
- **entité que seule la source propre de la couche a montrée** — aucun rapatriement ne l'a servie,
  aucune écriture n'en a été acceptée (`FeatureRecord.device`, OF-37) : l'enregistrement est retiré
  lui aussi, et le prochain chargement la dessine telle que cette source la donne (3.33.0) ;
- **sinon** (modification ou suppression refusée, budget épuisé…) : il repasse `synced`. Le prochain
  rapatriement le remplace par la version du serveur, et un rapatriement complet qui ne la sert plus
  le balaie. Jusque-là, le contenu local reste affiché.

🛑 **La couche AFFICHÉE suit le geste, tout de suite (06/10/2026).** L'abandon rendait
l'enregistrement à la vérité du serveur et ne touchait pas la couche : une création abandonnée
restait dessinée, une modification gardait le liseré « en attente » d'une saisie qui ne partirait
plus, jusqu'au rechargement — mesuré en navigateur, `e2e/63`. Désormais, dans le premier cas
ci-dessus l'entité **quitte la couche** (`removeAbandonedFeature`, `poi-restore/poi-restore.ts`) ;
dans le second elle **perd son liseré** (`clearRestoredStatus`). L'identité de l'entité sur sa
couche — celle du serveur avant la clé cliente — est lue sur l'enregistrement **avant** son
retrait : l'événement de sortie ne porte que la clé cliente, qui ne nomme pas une entité servie.
La couche a son état final quand `geoleaf:offline:quarantine-exited` part.

⚠️ **Ce que le geste ne rend pas** : le CONTENU d'une modification abandonnée reste dessiné jusqu'au
prochain rapatriement qui porte l'entité. Le magasin ne tient pas d'autre version de l'entité que
celle de la saisie, et rien ne recharge une couche depuis le réseau. ⚠️ **Un rechargement de la
page ne suffit pas** sur une couche qui lit l'appareil avant le réseau : mesuré le 07/10/2026 dans
Chromium, l'enregistrement repasse `synced` avec la géométrie saisie, et l'entité est encore
dessinée après rechargement. Sur une couche sans source de rapatriement, l'état était permanent ;
il ne l'est plus depuis 3.33.0, sauf pour une entité dont le serveur avait déjà accepté une écriture.

🛑 **Avant le 25/09/2026, la destruction ne retirait que l'entrée de file.** La quarantaine s'écrit
sur l'entrée, pas sur l'enregistrement, qui gardait son `pending`. Il restait donc un enregistrement
« en attente » que rien ne pousserait, et que le rapatriement préserve puisqu'il n'est pas `synced`.
Une couche qui lit l'appareil avant le réseau le dessinait à chaque chargement, en ligne aussi.
L'opérateur voyait rester à l'écran ce qu'il venait de détruire. Mesuré par lecture du code ; la
preuve est dans `__tests__/capabilities/offline/quarantine-api.test.ts`.

#### `listConflicts()` et `clearConflicts()` — un magasin sans lecteur EST le défaut

⚠️ **Le précédent est dans cette fiche**, plus haut : `local_images` a passé un mois en écriture
seule, sa lecture ayant été retirée comme « redondante » avec une data-URL qui était elle-même
le défaut — et un téléversement réussi n'avait **nulle part** où renvoyer son URL. Une archive
de conflits que rien ne peut énumérer serait la même forme : la version écrasée serait gardée
et inatteignable, ce qui est indiscernable de ne pas la garder.

⚠️ **La purge est manuelle, et c'est la contrepartie exacte** de la propriété qui met le travail
non synchronisé hors d'atteinte de l'éviction : `db/eviction.ts` ne nomme qu'un store, donc rien
ne reprend celui-ci tout seul. La clé le borne à une ligne par entité ; ceci le vide une fois
que l'opérateur a regardé ce qui a été écrasé.

#### Le remplacement se dit à l'écran (3.33.1)

L'archive et l'événement servaient un hôte qui écoute ; la personne, elle, ne voyait rien. Déplacer
un point remplaçait aussi le titre changé entre-temps au bureau, en silence. La passe d'envoi se
termine désormais par **un** avertissement qui compte les versions remplacées
(`toast.sync.replaced`, `notifyReplaced` dans `write/push-drain-tally.ts`), par la primitive
`notify` et non par la bande : celle-ci se masque justement quand tout est parti.

Trois cas où rien n'est dit, parce que personne n'a rien perdu : le serveur n'a plus la ligne ; le
renvoi sans filtre est refusé ; la ligne relue porte le marqueur de départ, à l'écriture près de
l'instant. Ce dernier est celui des serveurs qui comparent le marqueur comme du texte ou répondent
à vide à une suppression douce : l'archive garde leur conflit, l'écran n'accuse personne. Une ligne
qu'on n'a pas pu relire est dite. Le message ne promet pas que la version est gardée : elle ne l'est
pas quand la relecture est refusée, et aucun écran du cœur n'ouvre l'archive.

#### `pullLayer()` — le premier ÉCRIVAIN du store `features`

Posé le 04/08/2026. Le store `features` existait déjà et avait reçu son
lecteur : `DBFeatures.put` comptait **zéro appelant** dans les sources.

Il applique `PullGranularity = "bboxCapped"` du contrat de synchronisation — emprise plus plafond —
et **n'écrit aucun code de transport** : le chargeur portait déjà la pagination par lien `next`, le
`bbox`, `maxFeatures` et l'`AbortSignal`. ⚠️ **Depuis R9 il consomme `streamOgcApiFeatures` et non
plus `fetchOgcApiFeatures`** — la marche plutôt que l'accumulateur ; voir §Le rapatriement par
TRANCHES ci-dessous. ⚠️ **« Emprise plus plafond » n'a été vrai du téléchargement qu'à partir du
19/09/2026** : `pullLayer` acceptait une `bbox` depuis le 04/08, et aucun appelant ne la lui passait
— voir §Le branchement dans le TÉLÉCHARGEMENT. Cinq propriétés qui ne se lisent pas dans le code et
qui sont chacune tenues par un test **vu rougir** — les deux dernières datent du 19/09/2026, voir
§La convergence et le delta déclaré :

- **Le plafond est DUR — et il a CHANGÉ DE CÔTÉ le 19/08/2026.** `ogc-api-loader` coupait _après_
  avoir accumulé une page entière et ne tronquait jamais : `pull/layer-pull.ts` compensait, **seul**,
  pendant que le chemin d'**affichage** recevait le dépassement sans le savoir. La coupe est donc
  passée à la source, ce qui sert les deux appelants ; le chargeur coupe à la borne exacte et pose
  un membre `truncated` sur la collection. La coupe de l'orchestrateur est alors devenue
  **redondante et non fausse**, et elle a été conservée « pour le cas où la collection viendrait
  d'un autre chemin ».
  🛑 **R9 l'a retirée, parce que ce cas a cessé d'exister.** Ce module ne reçoit plus de collection
  du tout : il consomme une marche qu'il démarre lui-même, depuis le seul marcheur qui existe. Une
  moitié de prédicat gardée au cas où et qu'aucun chemin n'atteint n'est pas de la redondance, c'est
  une branche qu'aucun test ne peut couvrir — `capped` lit désormais **une** source,
  `outcome.truncated`, au lieu de deux.
  ⚠️ **Ce que la clause de 2026-08 avait bien vu reste vrai** : déduit de la seule comparaison
  locale, `capped` ne pouvait plus jamais être vrai — le rapport aurait cessé de dire qu'un
  rapatriement était partiel **le jour même où la coupe est devenue fiable**. C'est le témoin qu'il
  fallait garder, pas la comparaison. De même, `fetched` rapporte ce que la **source** a rendu avant
  la coupe et non ce qui a survécu, sans quoi le rapport dirait que la source tenait exactement dans
  la borne, l'inverse de ce qu'il constate.
  🛑 **Et `truncated.fetched` n'est PAS la taille de la collection**, ce que R9 a dû mesurer pour
  écrire un message honnête : c'est l'accumulé au moment de l'arrêt, au plus une page au-dessus de
  la borne. Le vrai total est `numberMatched`, servi par la source, capté sur la première page et
  reporté dans `truncated.matched` — **absent quand le serveur ne le sert pas**, parce qu'un total
  qu'on ne peut pas mesurer ne s'invente pas.
- **Une saisie locale n'est jamais écrasée.** La décision vit dans `db/features.ts`
  (`putManyPreservingLocal`), dans **une** transaction : un enregistrement dont `syncState` n'est pas
  `synced` est sauté et compté `preserved`. Lire l'état dans l'orchestrateur puis écrire aurait laissé
  une fenêtre où l'écriture optimiste de 4.4 se glisse — la propriété n'aurait tenu que par le timing.
  🛑 **Le découpage de R9 ne l'a PAS relâchée, et la lire comme « une transaction pour tout le
  rapatriement » ferait passer le changement pour un risque.** Ce que ce module tient, c'est que la
  lecture de l'état d'un enregistrement et l'écriture qui la suit sont dans la **même** transaction.
  Cela vaut **par appel** : N appels le tiennent N fois. Ce que le découpage abandonne est
  l'atomicité **entre** les pages — qui n'a jamais été une propriété énoncée, ni vraie en aval :
  un rapatriement abandonné laissait déjà le magasin à moitié rempli, il n'avait simplement aucun
  moyen de le dire.
- **L'invariant S6 tient.** Les enregistrements sortent en `syncState: "synced"`, et rien n'est écrit
  dans l'`outbox` : le rapatriement ne confère jamais l'éditabilité.
- **Ce qui n'a pas changé n'est pas réécrit** (`unchanged`) — le marqueur rangé est relu, dans la
  même transaction que la règle de préservation.
- **Ce que la source ne sert plus quitte l'appareil — après une course COMPLÈTE seulement**
  (`removed`).

#### Le rapatriement par TRANCHES (06/09/2026)

Avant R9, `pullLayer` consommait la source comme **un tableau** : `fetchOgcApiFeatures` accumulait
toutes les pages en mémoire, l'orchestrateur en construisait une seconde copie intégrale sous forme
d'enregistrements, et écrivait le tout dans **une seule** transaction IndexedDB. Sur une couche
de 30 000 entités, cela fait de l'ordre de 90 000 requêtes sérialisées d'un bloc, sans progression,
et rien de conservé en cas d'interruption.

**Une page OGC est désormais un lot, une transaction et un tic de progression.** La taille de tranche
n'est pas une constante inventée ici : c'est `DEFAULT_LIMIT`, la taille de page du chargeur, à 1 000.

- **La marche est séparée de l'accumulation.** `streamOgcApiFeatures` (`kernel/geojson/loader/`)
  rend page par page ; `fetchOgcApiFeatures` est devenu un mince accumulateur par-dessus. Une seule
  autorité sur la pagination, donc le chemin d'affichage ne peut pas diverger de celui du pull.
  Le `onPage` est **attendu** : la boucle sérialise lecture → écriture → lecture, ce qui borne le pic
  mémoire que le découpage existe pour couper.
- **La coupe passe par page**, là où elle était un `slice` final sur un tableau entièrement construit.
  Le compte `fetched` reste **brut** : c'est lui qui dit de combien la source a été manquée.
- **La progression est un événement**, `geoleaf:offline:pull-progress`, typé au contrat. Un rappel
  aurait exigé un paramètre de plus sur la façade **et** sur `cacheProfile` ; un événement atteint
  `offline-ui` sans toucher ni l'une ni l'autre, et sur `deploy-core` il ne coûte qu'un dispatch que
  personne n'écoute.
- **Le marqueur est écrit à CHAQUE page**, pas seulement à la fin (`outcome: "partial"`), et c'est
  tout l'intérêt d'écrire en avançant : un onglet tué en cours de route n'exécute aucun épilogue.
  Ce que le magasin contient à cet instant est ce que la session suivante lira.

🛑 **Et le point de reprise n'est PAS un curseur — la clause est délibérée et mesurée.** Persister le
lien `next` non suivi pour repartir de là ressemble à l'achèvement naturel du découpage, et c'est
**faux** : sur la plupart des déploiements ce lien est un `offset`, donc une ligne insérée avant lui
entre deux exécutions pousse des entités hors de la fenêtre et elles ne sont **jamais** rapatriées,
en silence. C'est exactement le défaut que ce sous-système existe pour empêcher, réintroduit par la
réparation. Ce qui rend un re-rapatriement bon marché n'est pas un curseur mais l'**idempotence** —
`putManyPreservingLocal` écrit par identité. La reprise honnête est donc : reprendre depuis le début,
et laisser le marqueur dire que la dernière course n'est pas allée au bout.

#### La couche affichée suit — 3.15.0

Le rapatriement écrivait le magasin et la carte ne bougeait pas : une couche qui déclare
`offline.enabled` lit son magasin une fois, à son chargement. Une entité supprimée côté serveur
quittait l'appareil et restait dessinée ; un premier téléchargement laissait à l'écran le fichier
d'affichage. En fin de course, `pullLayer` demande au chargeur de relire la couche
(`refreshDisplayedLayer` → `rereadOfflineLayer`, par le baril `kernel/geojson` qu'il importe déjà
dynamiquement).

- **Après toute course qui a atteint la source**, échec et abandon compris : les pages écrites sont
  au magasin, la couche les montre. Une course qui n'a rien écrit est relue aussi — un premier
  rapatriement concluant sur une collection vide change ce que le magasin répond (« vide », là où il
  répondait « jamais rapatrié »), et un rechargement montrerait une couche vide.
- **Après l'écriture de l'état de la course** (`writePullState`) : c'est lui que
  `getLayerFeatureCollection` consulte pour distinguer une couche vide d'une couche jamais lue.
- **Jamais dans le verdict** : une relecture qui jette est journalisée, le rapport du rapatriement
  ne change pas — même motif que l'annonce de troncature, hors du `try`.
- Ce que la relecture fait de chaque couche est l'affaire du chargeur (fiche du kernel) : elle laisse
  une couche non affichée, ou dessinée depuis le réseau.

Preuve sur le bundle livré : `e2e/54-pull-converges.spec.ts`, « la carte montre ce que le
rapatriement vient d'écrire, sans rechargement ».

#### Le branchement dans le TÉLÉCHARGEMENT

`pullLayer` n'avait **aucun appelant de production**. La façade le relayait, l'E2E l'appelait, les
sondes aussi — et le bouton « Télécharger » d'`offline-ui` remplissait le magasin `layers` sans
jamais toucher `features`. Un profil pouvait donc déclarer `offline.source`, l'utilisateur voir une
barre monter à 100 %, et repartir sans une entité. Pire : l'interface savait déjà **purger**
`features`, en justifiant le geste par « toute entité `synced` se re-rapatrie via `pullLayer()` » —
une prémisse fausse tant qu'aucun chemin d'interface ne l'appelait.

`cache/pull-declared-layers.ts` ferme cela **dans le core** : `cacheProfile()` rapatrie, après les
ressources et avant le manifeste, les entités de chaque couche sélectionnée déclarant `offline.source`.
Le motif du placement est celui d'`eviction-notice.ts` — un branchement côté plugin serait absent de
`deploy-core`, la variante qui part chez un client.

- Le prédicat est `offline.source`, **pas** `offline.enabled` : le premier dit d'où les entités
  viennent, le second dit que le chargeur lit le magasin local.
- Un `refused` **ne fait jamais échouer** le téléchargement : perdre des dizaines de mégaoctets de
  tuiles parce qu'une source OGC a répondu 503 serait pire que l'état partiel dont on protégerait.
- Un profil qui n'est pas le profil **actif** ne rapatrie rien, et le dit : `pullLayer` résout ses
  couches sur le profil actif tandis que `cacheProfile` reçoit un identifiant.
- 🛑 **La zone de la fenêtre borne le rapatriement — depuis le 19/09/2026.** La sélection que
  `cacheProfile` reçoit porte la zone tracée (`vectorZone`) ; elle ne bornait que les tuiles
  vectorielles, et chaque couche partait en collection entière sous son seul `maxFeatures`.
  `zoneBbox()` la passe désormais en `bbox: [ouest, sud, est, nord]` à chaque `pullLayer`. Sans zone,
  ou avec une zone dont les bornes ne sont pas des nombres finis, rien ne se devine : pas de `bbox`.
  Le bouton « emprise du profil » de la fenêtre propose l'emprise DÉCLARÉE (`map.bounds`) — voir
  OU-13 de [`CDC_offline-ui.md`](../plugins/CDC_offline-ui.md).
- 🛑 **« Arrêter » arrête le geste ENTIER — depuis le 19/09/2026.** `cancelDownload()` ne levait
  que le contrôleur du téléchargeur de ressources, qui naît avec elles et meurt avec elles : un
  arrêt pressé pendant le rapatriement n'atteignait rien, et un rapatriement complet retire ce
  qu'il n'a pas rendu — la zone qu'on venait de tracer remplaçait quand même l'ancienne.
  `cacheProfile` ouvre désormais un contrôleur par geste, que `cancelDownload()` lève et qui part
  avec `pullDeclaredLayers` : la course en cours finit à sa page, garde ce qu'elle a écrit et ne
  balaie rien ; aucune couche n'est tentée après l'arrêt ; un arrêt pressé avant les ressources ne
  télécharge rien et n'écrase pas le manifeste d'avant. Le résultat de `cacheProfile()` porte
  `cancelled: true`. Prouvé à la souris sur le bundle livré (`e2e/55`).

⚠️ **L'attente du moteur est BORNÉE à 3 s**, comme la lecture de 4.3 — `whenReady()` ne résout jamais
quand `modules.offline` est désactivé. Elle n'est payée que si le moteur **peut venir** : `offline` et
`pwa` embarquées et allumées (`kernel/api/offline-engine-expected.ts`) ; sinon le refus, et le repli
réseau de la lecture, sont immédiats (3.20.6 ; jusqu'en 3.20.5, 3 s par couche, par rapatriement et
par saisie). Mais contrairement à la lecture, il n'y a **aucun repli
réseau** : un rapatriement sans moteur _se dit_ (`refused: "engineUnavailable"`) plutôt que de rendre
un zéro que rien ne distingue d'une couche vide.

#### La convergence et le delta déclaré — 19/09/2026

Le marqueur de fraîcheur était rangé sur chaque enregistrement dès le premier rapatriement — pour le
filtre de conflit du drain — et **jamais relu par le rapatriement** : toute entité `synced` était
réécrite à chaque passage. Et le rapatriement n'écrivait que dans un sens : une entité supprimée
côté serveur restait sur l'appareil pour toujours. Le contrat arrêté le 13/09 : un socle imposé (pagination
OGC, `bbox`), fraîcheur et suppressions **déclarées par couche**, repli sur le rapatriement complet.

**Le repli — tout rapatriement.**

- Un enregistrement `synced` servi sous le marqueur déjà rangé (même nature, même valeur, non nul)
  n'est pas réécrit : `unchanged`. Un marqueur absent n'égale rien, pas même lui-même.
- Une course **complète** — ni coupée par le plafond, ni abandonnée, ni en échec — retire les
  enregistrements `synced` à identité serveur qu'aucune de ses pages n'a nommés : `removed`
  (`db/features.ts` `sweepSynced`, une transaction, clés d'abord, état relu). Le travail local
  n'est jamais retiré, ni ce qui n'a pas d'identité serveur.
- 🛑 **La zone remplace** (décision du 19/09/2026) : bornée par une `bbox`, une course complète
  définit le contenu synchronisé de la couche — ce qui est hors zone part aussi. Des rapatriements
  successifs de zones différentes ne s'additionnent plus. Le coût écrit : changer de zone retire les
  entités de l'ancienne, ses tuiles restant en cache.

**Le delta — une couche qui déclare `offline.source.delta: { freshness: "datetime",
deletedProperty }`.** Les deux clés ensemble, le schéma refusant l'une sans l'autre.

- La première course est complète, et pose une **marque** dans `offline.pullState` : le plus grand
  marqueur servi (`Date.parse`, gardé tel que le serveur l'a écrit), avec son `scope` — source,
  propriété de marqueur, emprise.
- Les suivantes, même scope, n'envoient que `datetime=<marque>/..` et rapportent `mode: "delta"`. Un
  delta **ne balaie jamais** : ce qu'il ne rend pas n'a simplement pas changé.
- Une entité servie dont `deletedProperty` est posée — ni absente, ni `null`, ni `false` — est une
  **pierre tombale**, en delta comme au complet : jamais écrite, sa copie `synced` retirée dans la
  transaction de la page, une copie qui porte du travail local gardée.
- La marque s'efface — et la course suivante est complète — par `purgeCachedFeatures`
  (`clearPullMarks`), un autre scope, un delta coupé, ou un marqueur qui n'est pas un instant
  lisible. Une course abandonnée ou en échec la laisse telle quelle.

✅ **Le banc de preuve parle le delta depuis le 20/09/2026.** Il porte une colonne `deleted_at`, une
vue à pierres tombales et un `time_field` sur le marqueur (`docker/backend/01-schema.sql`,
`pygeoapi.config.yml`) ; `e2e/31-delta-contract.spec.js` éprouve contre pygeoapi + PostgREST ce
qu'aucun faux ne peut infirmer : que `datetime` filtre bien sur le marqueur, que le lien `next` le
reporte, et que le marqueur fait l'aller-retour à l'octet entre les deux serveurs. Ce que le serveur
doit garantir est écrit dans
[la page du contrat serveur](../../../packages/core/docs/SERVER_CONTRACT.md).

✅ **Et elle tourne en CI publique depuis le 20/09/2026** — `scripts/run-backend-contract.cjs` monte
le banc sur le runner (`docker-compose.ci.yml`) et joue les deux specs : 17 verts, mesuré sur le
run `35526748990` de `geoleaf/geoleaf-js`. Coût de l'étape : **3 min 17** sur un run de 1 h 22.

⚠️ **Ce que cette preuve ne couvre pas.** Aucun backend métier n'est éprouvé — ce qu'un backend
donné expose comme horodatage de synchronisation, et la façon dont il découpe ses collections, ne
se voient pas ici. Le banc prouve que le CYCLE tient, jamais que l'intégration tient.

🛑 **Trouvé par cette preuve, et sur le chemin d'ÉCRITURE plutôt que sur le delta :** un serveur qui
supprime en douceur doit répondre la ligne à la suppression. S'il répond un corps vide, §2.2 du
contrat lit un **conflit** là où la suppression a eu lieu — la file relit la ligne, garde la pierre
tombale sur l'appareil comme une entité vivante, et renvoie sans filtre. La suppression finit par
passer, après un détour qu'on ne distingue pas d'une course. La clause manquait au contrat ; elle y
est désormais (§2.3).

⚠️ **Trouvé en chemin : une coupe qui tombait pile sur une fin de page n'était pas signalée.** La
marche s'arrêtait sur une page qui annonçait une suite et se disait complète — `capped: false` sur un
sous-ensemble, que le balayage aurait vidé de ce qu'il n'avait jamais demandé. Corrigé dans la marche
(`_capVerdict`, voir [`CDC_kernel.md`](../CDC_kernel.md)) avant que le balayage existe.

🛑 **Une couche que le balayage vide s'affiche VIDE — depuis le 20/09/2026.** `getLayerFeatureCollection`
rendait `null` sur un magasin vide, et le chargeur lisait ce `null` comme « jamais rapatriée » : il
retombait sur `data.*`, un fichier d'affichage statique peut-être vieux de plusieurs mois, présenté
comme les entités de l'utilisateur, en silence. La classe préexistait — un rapatriement de zéro
entité faisait déjà de même — et le balayage l'a rendue ORDINAIRE. La distinction vivait déjà dans
`offline.pullState` : seule une course **complète** (`outcome: "ok"`) parle pour le contenu de la
couche, vide compris ; une course en échec ou coupée garde le repli réseau, son magasin étant vide
parce qu'elle s'est arrêtée. `null` ne signifie donc plus « rien en magasin » mais « aucune course
conclue ».

#### `getSyncReport()` — rendre observable le cas qui ne l'était pas

Posé le 04/08/2026. Il implémente `LayerSyncReport` / `LayerOfflineStatus` du
contrat de synchronisation, qui les déclaraient depuis l'Étape 1bis **sans aucun implémenteur**.

🛑 **Le cas qu'il existe pour rendre visible, et que rien ne pouvait montrer** : une couche
déclarée hors-ligne mais **jamais rapatriée**. Le contrat le dit sans détour — elle « ressemble
exactement à une couche rapatriée, jusqu'à l'instant où le réseau tombe ». C'est le seul défaut de
cette famille qui ne se voit pas en marchant : tout fonctionne, jusqu'au terrain.

⚠️ **Et il ne se dérive PAS du décompte d'entités.** Une couche rapatriée dont la source a rendu
zéro entité compte 0, exactement comme une couche jamais rapatriée. Les deux situations sont
opposées et le magasin ne les distingue pas. Il a donc fallu un **marqueur persisté** :
`report/pull-state.ts`, clé unique `offline.pullState` du store `preferences` — même patron que
`offline.dataOrigins`, aucun store neuf, aucun bump de schéma.

⚠️ **`updatedAt` du `FeatureRecord` ne pouvait pas en tenir lieu** : il a été délibérément
gardé **local**, donc une saisie hors réseau le fait avancer sans qu'aucun rapatriement n'ait eu
lieu. Il daterait l'édition, pas le rapatriement.

| Statut                | Dérivé de                                                             |
| --------------------- | --------------------------------------------------------------------- |
| `notDeclared`         | la couche ne déclare pas de source à rapatrier (`offline.source.url`) |
| `declaredNeverPulled` | source déclarée, **aucune entrée** dans `offline.pullState`           |
| `pullFailed`          | dernière tentative en `outcome: "failed"`                             |
| `pulledPartial`       | dernière tentative en `outcome: "partial"` — R9                       |
| `pulledStale`         | `outcome: "ok"` **et** `now - at > offline.maxAgeMs` **déclaré**      |
| `pulled`              | `outcome: "ok"`, sinon                                                |

🛑 **« Déclarée » se juge sur la SOURCE, depuis le 25/09/2026 (3.10.0).** Le rapport lisait
`offline.enabled`, et le rapatriement `offline.source.url` : une couche relue depuis le magasin local
mais **sans source** — donc servie par son fichier de données, et que `pullLayer` refuse
`noSource` — sortait `declaredNeverPulled` **pour toujours**, puisque rien ne pouvait écrire son
marqueur. Mesuré sur les deux bundles livrés : deux couches rouges à vie, dont une parce que le
build retire la source de preuve. Un pré-vol qui l'aurait lu aurait signalé, sur chaque appareil,
une couche que rien ne pouvait réparer. Le rapport emploie désormais le prédicat du rapatriement
(`declaresPullSource`, `cache/pull-declared-layers.ts`) : une seule définition. L'union des statuts
n'a pas changé.

⚠️ **`pulledPartial` passe AVANT la péremption, et l'ordre n'est pas arbitraire.** Une course
inachevée est un fait plus fort qu'une course ancienne : elle a laissé des trous dans le magasin, et
la dire `pulledStale` décrirait son âge en cachant sa forme. Le statut est né avec le découpage de
R9 — avant lui, un rapatriement était atomique en pratique (une transaction, donc tout ou rien) et
deux statuts suffisaient.

⚠️ **`pulledStale` ne se devine pas.** Sans `offline.maxAgeMs` déclaré, une couche rapatriée reste
`pulled` indéfiniment. Un seuil par défaut ferait lever des alertes de péremption qu'aucun
intégrateur n'a demandées et qu'aucun ne pourrait faire taire — un statut qu'on ne peut pas
calculer ne s'invente pas.

L'échec se persiste au même titre que le succès : sans cela, une couche dont la source est tombée
retomberait sur `declaredNeverPulled`, c'est-à-dire le **même** statut qu'une couche qu'on n'a
jamais tentée. « On a essayé et la source a dit non » est actionnable ; « on n'a jamais essayé »
ne l'est pas.

#### `getStats()` — et ce qu'il ne voyait pas

`db/preferences.ts` ouvrait sa transaction sur `["layers", "sync_queue"]` — les deux magasins
**v3**. Tant que `features` n'avait aucun écrivain, ce zéro était **vrai** ; il est devenu faux le
jour où 4.1 a écrit 27 entités, et `offline-ui` affichait ce zéro. La transaction porte désormais
les trois magasins qui portent de la donnée, et `getStats()` expose `features.count` et
`outbox.count`.

⚠️ `layersCount` **reste** : le défaut était l'omission, pas sa présence.

🛑 **`syncQueueCount` part avec le magasin (4.11)**, et le bloc `sync: { pending, failed }` de
`Storage.getStats()` avec lui : sa seule source était ce compteur, donc il rapportait **0 en toutes
circonstances** depuis 4.4b, et `failed` n'était jamais assigné. La ventilation par état est
`getSyncCounts()`, qui rend `pendingCount` et `quarantinedCount` par couche.

⚠️ **La source de rapatriement se déclare dans `offline.source`, JAMAIS dans `data.ogcApi`** — et
c'est mesuré : l'early-exit `data.ogcApi` de `packages/core/src/kernel/geojson/loader/single-layer.ts` rend la main **avant** la
branche de lecture locale, donc court-circuiterait en silence le store que ce rapatriement remplit.
`data.*` est la source d'**affichage**, `offline.source` la source de **rapatriement** ; après un
pull, la source d'affichage EST le store local. Le court-circuit a été fermé au passage (la branche
OGC lit le store d'abord quand la couche le déclare, et n'arme pas `autoRefresh`, qui refetcherait
le réseau au premier `moveend`).

**Mesures navigateur** (`scripts/probe-offline-pull.mjs`, contre le pygeoapi de `docker/backend/`) :
store vide → **27 écrites**, toutes avec `serverId`, `VersionMarker` et `synced` ; emprise
discriminante → **11** ; plafond à 15 sur des pages de 10 → store **15**. ⚠️ **Le relevé portait
aussi « chargeur **20** », et il ne se rejouerait plus ainsi** : depuis le 19/08/2026 le chargeur
coupe lui-même à la borne, donc la sonde rendrait 15 des deux côtés. La sonde se relance, elle ne
se recopie pas.

⚠️ **Les deux derniers ont été ajoutés pour une raison précise, et elle vaut d'être connue.** Le
plugin d'interface importait auparavant le contrat partagé **directement**. Or un plugin chargé comme
module a **son propre graphe** : la copie qu'il embarquait n'était jamais initialisée, donc
`isAvailable()` rendait `false` pour toujours et l'attente ne se résolvait jamais — **toute
l'interface hors ligne était morte dans le paquet livré**. Déléguer depuis la façade a permis au
plugin de ne plus importer que le namespace.

### `GeoLeaf.Sync` — le seul namespace que l'installeur monte

`install.ts` → `registerGlobals(gl)` ne pose **qu'un** membre : `Sync`. Il expose
`registerHandler` / `getHandler` — l'accesseur pluriel `getHandlers` a été retiré le 25/08/2026
(BREAKING sous la fenêtre de pré-adoption, cf. `packages/core/docs/VERSIONING_POLICY.md` et le CHANGELOG) —,
`registerBeforeDrain`, les étapes à finir avant un drain (OF-17), `registerSessionReader`, la
session d'écriture que son détenteur dit au pré-vol (OF-21, 3.11.0), et `setWriteOrigins`, la liste
des origines où la page écrit (OF-32, 3.32.0). Une couture par rôle, sous `kernel/shared/`.

⚠️ **La façade `packages/core/src/api/geoleaf.sync.ts` s'auto-monte AUSSI**, à l'import. L'import statique de l'installeur
est donc ce qui garde ce module dans la clôture livrée ; la réaffectation est idempotente.

⚠️ **La capacité n'importe PAS le seam de gestionnaire.** Seule la façade le fait. Le moteur, lui,
n'a aucun consommateur de ce seam — c'est le plugin d'interface qui va chercher le gestionnaire pour
le rejouer.

**Il n'y a pas de façade `geoleaf.offline.ts`.**

### Événements — ce qui est émis, et ce qui est typé au contrat

| Signal                              | Émis par                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `geoleaf:storage:quota-exceeded`    | Écriture refusée                                                                                                                                                                                                                                                                                                                                                                     |
| `geoleaf:cache:progress`            | Progression du remplissage                                                                                                                                                                                                                                                                                                                                                           |
| `geoleaf:offline:pull-progress`     | Progression du RAPATRIEMENT des entités — seconde phase d'un même téléchargement, canal distinct parce que `ProgressTracker` est un singleton déjà à 100 % quand le pull démarre                                                                                                                                                                                                     |
| `geoleaf:offline:write-conflict`    | Un conflit tranché par `lastWriteWins` — il NOMME l'entrée et porte la ligne écrasée (v6, 17/09/2026)                                                                                                                                                                                                                                                                                |
| `geoleaf:offline:quarantine-exited` | Des saisies mises de côté sont SORTIES — remises en file ou détruites sur confirmation ; une fois par geste, jamais pour un geste sans effet (3.15.0)                                                                                                                                                                                                                                |
| `geoleaf:cache:completed`           | Fin de la préparation : ressources, entités et manifeste. Jamais après un arrêt. Émis par `CacheManager.cacheProfile` depuis le 02/12/2026 (core 3.23.0) ; avant, par le téléchargeur à l'arrivée des ressources, et un arrêt pendant les entités donnait `completed` puis `cancelled` ; `@geoleaf-plugins/elevation-profile` l'écoute pour garder les profils des circuits préparés |
| `geoleaf:cache:cleared`             | Cache vidé                                                                                                                                                                                                                                                                                                                                                                           |
| `geoleaf:cache:clear-progress`      | Progression du vidage                                                                                                                                                                                                                                                                                                                                                                |
| `geoleaf:cache:evicted`             | Éviction par budget                                                                                                                                                                                                                                                                                                                                                                  |
| `geoleaf:cache:cancelled`           | Téléchargement interrompu                                                                                                                                                                                                                                                                                                                                                            |
| `geoleaf:offline:outbox-queued`     | Une écriture touche la file — mise en file, fusion ou annulation par `applyEdit` (`write/local-edit-api.ts`)                                                                                                                                                                                                                                                                         |
| `geoleaf:offline:outbox-drained`    | Fin d'une passe de la file, avec son bilan et `haltedBy` — `write/push-engine.ts`                                                                                                                                                                                                                                                                                                    |

🛑 **`geoleaf:cache:cancelled` A ÉTÉ AJOUTÉ à la clôture de S3c, et ce n'était pas un ajout de
confort.** Il avait **deux écouteurs et zéro émetteur** — le pré-vol E3.5 avait relevé le même
chiffre et conclu « l'interface l'écoute pour rien ». Vrai sur la mesure, **faux sur le geste** :
ce que fait l'écouteur (`handleCancelled`, `offline-ui`) est de remettre la barre de progression
à zéro et de réactiver le bouton. Sans émission, un utilisateur qui annule un téléchargement
voyait « ⏹️ Stopping… » **indéfiniment**, bouton désactivé, sans autre issue qu'un rechargement.
**L'écouteur avait raison ; c'est l'émetteur qui manquait.**

✅ **SOLDÉ le 03/08/2026 — les trois signaux orphelins sont traités, et pas de la même façon.**
Ce n'était pas du code mort, c'était de l'**observabilité manquante** : ce sont exactement les
signaux dont 3.4 et 3.13 ont besoin pour être observables.

| Signal                   | Geste                            | Motif                                                                                                                                                                                                                                                                                        |
| ------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage:quota-exceeded` | **notification d'ERREUR**        | le navigateur a REFUSÉ une écriture : la prochaine saisie peut ne pas tenir. Le plus grave des trois sur un appareil de terrain                                                                                                                                                              |
| `cache:evicted`          | **notification d'AVERTISSEMENT** | des données que l'utilisateur avait **demandé** à télécharger ne sont plus là. ⚠️ Jamais du travail non synchronisé — la règle dure l'interdit et `features` est inatteignable à l'éviction — mais il doit le savoir **avant** de partir hors réseau                                         |
| `storage:ready`          | 🗑 **SUPPRIMÉ**                   | aucune charge utile, émis à **chaque** ouverture de base. Un écouteur qui n'aurait fait que journaliser aurait fermé le compteur **à la lettre** sans rien apporter. ⚠️ Et il ne disait pas ce qui compte : sur iOS l'état à observer est « la base a été **purgée** », pas « elle s'ouvre » |

L'écoute du quota vit dans `offline-ui/core/engine-signals.ts`, câblée à l'import de l'entrée — **pas** au
cycle de vie de la modale : ces signaux partent au téléchargement et à l'écriture, c'est-à-dire
quand le panneau de cache est **fermé**. ⚠️ Une éviction à **zéro** entrée ne notifie rien : « 0
élément supprimé » apprend à l'utilisateur à ne plus lire les notifications. 3 mutations vues
rouges. L'écoute de l'éviction a depuis été remontée dans le cœur
(`packages/core/src/kernel/storage/eviction-notice.ts`), pour les variantes qui n'embarquent pas
`offline-ui`. **Le compteur C2 du périmètre hors-ligne est à zéro.**

🛑 **CE TITRE PORTAIT DEUX CHIFFRES — « sept émis, un seul déclaré au contrat » — ET LES DEUX
ÉTAIENT FAUX — re-mesurés le 17/09/2026.** Le paragraphe ci-dessous affirmait « aucun des sept n'est
déclaré […] zéro occurrence de ce vocabulaire dans le fichier », alors que la fiche écrit
elle-même, quatre cents lignes plus haut, que la progression du rapatriement est « typée au
contrat ». **Elle se contredisait donc**, exactement comme elle le consigne
pour OF-07 — et l'énoncé était vrai à sa date, ce qui est le mode d'échec n°3 du pré-vol dans
une fiche qui décrit son propre module.

**Le décompte se dérive, il ne se recopie pas :**

```bash
grep -c '"geoleaf:\(offline\|cache\|storage\):' packages/core/src/contracts/event-bus.contract.ts
```

Sont déclarés au contrat : `geoleaf:offline:pull-progress`, `geoleaf:cache:evicted`,
`geoleaf:offline:write-conflict`, `geoleaf:offline:quarantine-exited` et les deux signaux de la
file, `geoleaf:offline:outbox-queued` et `geoleaf:offline:outbox-drained` ; les autres vivent dans
la baseline non typée (`scripts/.baselines/event-map-coverage.json`), que
`scripts/check-event-map-coverage.cjs` tient sous cliquet. **Ce n'est donc pas une découverte** : c'est un gisement suivi, et cette
fiche s'y réfère plutôt que d'ouvrir une ligne.

⚠️ **Le titre ne porte plus de compte**, et c'est le remède : un chiffre qu'on ne re-mesure pas
ne se périme pas, il se fossilise. **Un signal NEUF n'a plus le choix** — `EM-01` refuse tout nom
absent de `GeoLeafEventMap`, et la baseline ne peut que rétrécir : un événement né dedans se
paierait deux fois.

**Écoutés** : `geoleaf:layers:initial-loaded` et `geoleaf:app:ready` par l'amorce de restauration,
détachés ensuite, et `geoleaf:layer:added` par la même amorce, pour une couche chargée après le
démarrage ; `geoleaf:offline:outbox-queued` et `geoleaf:layer:updated` par le liseré « en
attente » (`poi-restore/poi-restore-boot.ts`) ; `online`, `visibilitychange`,
`geoleaf:offline:outbox-queued`, `geoleaf:offline:outbox-drained` et
`geoleaf:offline:quarantine-exited` par les déclencheurs du drain
(`write/outbox-drain-triggers.ts`), détachés au démontage.

### Stockage écrit

**C'est la seule capacité du dépôt qui écrit une base de données.** Couches, images, préférences,
entités (`features`), file d'écritures (`outbox`), itinéraires (`routes`) et conflits tranchés
(`conflicts`).

⚠️ Cette phrase a listé « sauvegardes » et « file de synchronisation » : les deux magasins qui les
portaient — `sync_backups` et `sync_queue` — sont partis à la tâche **4.11**, la chaîne de
sauvegarde avec eux. Un inventaire écrit en prose est le premier endroit d'une fiche que le
retrait d'un magasin ne visite pas.

---

## Décisions de conception

| Décision                                                                        | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                       | Alternative écartée                               |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| **Opt-in, contrairement aux autres capacités**                                  | Remplir la base locale d'un navigateur est un effet lourd et visible pour l'utilisateur. S'activer par défaut serait une décision prise à sa place                                                                                                                                                                                                                                                                             | Opt-out, comme les voisines                       |
| **Moteur chargé par `import()`**                                                | La capacité pèse un ordre de grandeur au-dessus de ses voisines. L'embarquer au démarrage l'aurait fait payer à **tous** les profils, dont ceux qui l'éteignent                                                                                                                                                                                                                                                                | Un embarquement statique                          |
| **Étape de cycle partagé plutôt qu'un module**                                  | Le cycle de vie est global à l'application et se décide sur la configuration fusionnée — `modules.offline.enabled` **et** `modules.pwa.enabled` —, pas sur un rang : la ligne suivante dit pourquoi l'ordre ne porte rien                                                                                                                                                                                                      | Un `ICoreModule`                                  |
| **Un ordre LIBRE, et un gate par configuration**                                | 🛑 Cette ligne retenait « Après `pwa`, et le démontage AVANT » avec pour motif « le cache n'a d'intérêt que s'il y a un ouvrier de service pour le servir » — jusqu'au 08/08/2026. Réfuté par `packages/core/__tests__/presets/shared-lifecycle-order.test.ts` (7.4) : l'inversion ne change rien d'observable, et l'enregistrement du SW est différé de 3 s de toute façon. L'alternative écartée est devenue le choix retenu | ~~Un ordre libre~~ · **Un couplage par position** |
| **La façade est posée par le KERNEL**                                           | Elle doit exister **avant** que le moteur n'arrive, puisque le moteur arrive tard et par import dynamique. Une façade posée par la capacité n'existerait pas quand l'interface la cherche                                                                                                                                                                                                                                      | Monter `Storage` dans l'installeur                |
| **`isPluginLoaded` / `whenReady` délégués depuis la façade**                    | Pour que le plugin d'interface cesse d'importer le contrat partagé : sa copie, dans son propre graphe de modules, n'était jamais initialisée — l'interface entière était morte dans le paquet livré                                                                                                                                                                                                                            | Laisser le plugin importer le contrat             |
| **Le rejeu est dans le cœur ; seul le bouton passe par un gestionnaire DÉPOSÉ** | Le moteur est in-core et ne peut pas importer un plugin : il envoie la file lui-même (`write/push-engine.ts`), sans gestionnaire. Le seam `Sync` ne porte que le gestionnaire qu'`editor` dépose pour le bouton de rejeu d'`offline-ui` — l'inversion qui tient `no-plugin-in-core`                                                                                                                                            | Un import du plugin par le moteur                 |
| **Le budget d'octets vaut `0` pour DÉSACTIVER**                                 | Un budget nul signifierait « tout évincer immédiatement », ce qui n'a pas d'usage. La valeur sert de commutateur                                                                                                                                                                                                                                                                                                               | Une clé booléenne séparée                         |
| **Le défaut de budget est dupliqué, et épinglé**                                | La constante n'est pas exportée pour garder le gestionnaire hors de la clôture de démarrage. La copie est donc **inévitable** — elle est tenue par un test                                                                                                                                                                                                                                                                     | Exporter la constante                             |
| **La dépendance à `pwa` est vérifiée À LA MAIN**                                | Le champ `dependencies` de la déclaration est de l'**introspection**, que le registre n'applique pas. La garde réelle est une condition explicite                                                                                                                                                                                                                                                                              | Se fier au champ déclaratif                       |

---

## Arbitrage du stockage — figé le 02/08/2026

Quatre décisions prises avec Mattieu à l'Étape 3 du chantier hors-ligne. Elles
répondent aussi à une ligne du socle d'initialisation.

### Un seul magasin, et un plafond réparti par CLASSE

**Cible : IndexedDB seul**, pour les tuiles **comme** pour la donnée de couche, **et le Service
Worker le lit**. Le Cache API disparaît du chemin nominal.

⚠️ **L'ORDRE n'est pas négociable, et il est l'inverse de l'intuition** : le Cache API est ce qui
fait fonctionner le hors-ligne **aujourd'hui**, précisément parce que l'autre chemin était mort sur
l'écart de version. **Réparer → voir l'IndexedDB servir réellement → PUIS supprimer.** Supprimer
avant de réparer casserait le seul hors-ligne qui marche ; borner avant d'arbitrer serait un
correctif sans objet.

#### 🛑 A7 est REQUALIFIÉE — mesuré le 03/08/2026, elle n'était pas exécutable

L'ordre ci-dessus a été suivi, et c'est la troisième étape qui a buté. Sonde rejouable, aucun
serveur lancé :

```bash
E2E_TARGET=nginx node scripts/probe-tile-cache-arbitration.mjs
```

| Chemin                               | Écrivain                              | Contenu mesuré après affichage **et** téléchargement | Sert hors ligne ?                                                            |
| ------------------------------------ | ------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| Cache API (`geoleaf-data-tiles`)     | le SW, **opportunistiquement**        | **24 tuiles**                                        | ✅ **prouvé** — 22 984 o, `image/png`, statut 200, pas d'en-tête placeholder |
| IndexedDB (`layers`, `resourceType`) | `Downloader` via `ResourceEnumerator` | **0 tuile** (36 `config`, 1 `icon`)                  | oui, mais seulement sur une tuile **semée à la main**                        |

**Supprimer la branche Cache API aujourd'hui retirerait le seul cache de tuiles qui fonctionne, au
profit d'un chemin sans écrivain.** Et il n'en a pas pour **trois causes indépendantes, dont deux
ne sont pas du code** :

1. `selection.includeTiles` ne venait que d'une sélection **persistée par l'interface** — corrigé
   ici (voir ci-dessous), c'était la seule des trois qui relevait du code ;
2. ~~`_addBasemapResources` filtre sur `basemap.offline === true`, et **plus aucun profil livré
   ne le pose**~~ — ✅ **LEVÉE le 10/08/2026, pour la seconde fois, et les trois dates se lisent
   ensemble.** ① **07/08** : la cause est levée par
   `reunion-eclairage/ign-plan-3d`, le seul fond **vectoriel** que le dépôt ait jamais porté.
   ② **10/08 matin** : le passage public retire ce profil — il était **client** — et
   la cause revient avec lui ; la garde
   `packages/core/__tests__/capabilities/offline/offline-basemap-declared.guard.test.ts` passe à
   **2/4 en disant vrai**. ③ **10/08 soir** : le profil est **restauré**, neutralisé
   de toute mention de son exploitant et requalifié en démonstration — décision produit de
   Mattieu, motivée par le sélecteur de profil autant que par le hors-ligne. Garde **4/4**.

    🛑 **Ce qui n'a PAS changé, et qui reste le fait à retenir** : basculer un raster du profil de banc d'alors
    à `offline: true` n'aurait pas été un correctif. La non-opacité de la réponse est une propriété
    du **format** — un fond vectoriel est parsé par MapLibre, donc requêté en mode `cors` —, pas du
    serveur, et aucun `Access-Control-Allow-Origin: *` mesuré ne l'établit. La capacité tient donc
    à **un seul fond dans un seul profil** : le retirer la referme, et c'est la garde ci-dessus,
    qui **dérive son périmètre du disque**, qui le dira. Depuis 3.4.0 elle tient aussi à la
    déclaration `prefetch` de son origine dans ce même profil, que la garde exige également ;

3. ~~les tuiles **vectorielles** exigent en plus une `vectorZone` **dessinée par
   l'utilisateur**, qu'aucun profil ne peut déclarer.~~ — 🛑 **ÉNONCÉ FAUX, corrigé le
   07/08/2026.** La `vectorZone` n'a jamais été une clé de profil : c'est une zone **dessinée
   dans l'interface**, et `packages/plugins/offline-ui/src/cache/cache-control-zone.ts` (`persistZone`) la produit et la
   persiste depuis toujours (bbox → `persistZone` → `Storage.saveLayerSelection` → relue par
   `_addVectorBasemapResources`). « Qu'aucun profil ne peut déclarer » décrivait donc une
   impossibilité qui n'en était pas une, et faisait passer A7′ pour bloquée par deux verrous
   quand elle n'en avait qu'un.

⚠️ **Sans zone dessinée, le comportement est une dégradation CHOISIE, pas un trou** : le style,
les glyphes et le sprite sont tout de même mis en cache, seules les tuiles vectorielles sont
sautées (`Log.warn` à l'appui).

🛑 **Et le fond hors-ligne doit être VECTORIEL, pour une raison structurelle** : MapLibre parse
le PBF, donc la requête est nécessairement en mode `cors` et la réponse porte `status: 200` —
elle passe la garde du Service Worker, qui refuse toute réponse opaque (`status: 0`). Un fond
**raster** cross-origin n'offre pas cette garantie : le serveur a beau servir `ACAO: *` (mesuré
le 06/08 sur les 3 origines), c'est le **mode de la requête** qui décide, et il n'est pas
établi. Basculer un raster à `offline: true` ressemblerait à un correctif sans en être un —
c'est ce que la garde vérifie, et elle a été vue rougir exactement sur cette mutation.

⚠️ **Et une conséquence produit qu'A7 ne disait pas** : A7 supprime le cache **opportuniste**.
Aujourd'hui, se promener sur la carte rend ces tuiles disponibles hors réseau ; sous A7, une tuile
n'est hors ligne que si elle a été **explicitement téléchargée**, sur un fond déclaré
`offline: true`, d'une origine préparable (§La préparation ne rapatrie qu'une origine qui
l'autorise), avec une zone dessinée.

🛑 **La troisième voie est nommée pour être ÉCARTÉE** : faire écrire le Service Worker dans
IndexedDB au vol unifierait le magasin _et_ garderait l'opportunisme — mais elle contredit **T2′**,
qui rend le worker structurellement non-provisionneur, et rouvrirait le **défaut (A)** : un worker
qui ouvre en écriture retient des connexions, et toute montée de schéma expire puis tombe en
`_isStub`. C'était le risque n° 1, réglé depuis.

**Arbitrage arrêté avec Mattieu le 03/08/2026** : A7 part au **cycle v4**, où le rapatriement
borné) donne au magasin par entité son premier écrivain réel. La branche Cache API **reste**, et
les deux budgets se posent alors comme un plafond conscient contre le même quota d'origine.

#### `enableTileCache` est enfin LU par le moteur

C'était la seule des trois causes qui relevait du code, et elle est soldée. Le drapeau était
**écrit à quatre endroits du core** — `packages/core/src/capabilities/offline/cache/cache-manager.ts`, `packages/core/src/capabilities/offline/cache/downloader.ts` (deux fois),
`lifecycle.ts` — et **lu à aucun** ; ses deux seuls lecteurs vivaient dans `offline-ui`. Les quatre
écritures sont retirées, et `ResourceEnumerator._tilesRequested()` est désormais son **lecteur
unique**, côté moteur.

⚠️ **C'est un VETO, pas un défaut.** À `false`, il l'emporte sur toute sélection — fût-elle
persistée avant que le profil ne change d'avis. À `true`, la sélection de l'utilisateur décide ; en
son absence, on suit la déclaration. C'est ce qui donne enfin un moyen d'expression à un hôte qui
appelle `CacheManager.cacheProfile()` **sans interface**.

⚠️ **Et la conséquence écrite à l'inventaire des suppressions était INVERSÉE.** Elle annonçait « un
hôte sans l'UI télécharge les tuiles même avec le drapeau à `false` ». Mesuré en navigateur : sans
sélection persistée, `selection` valait `null`, donc `includeTiles` était indéfini, donc **aucune
tuile n'était énumérée** — l'inverse exactement. Mode d'échec n° 2, porté sur l'effet.

#### La préparation ne rapatrie qu'une origine qui l'autorise (3.4.0)

🛑 **Le chemin du téléchargement délibéré ne contrôlait que le SCHÉMA d'URL** (`cache/url-guard.ts`) :
tout fond `offline: true` était rapatrié, quelle que soit son origine. Or quatre guides publiés
enseignaient `offline: true` sur `tile.openstreetmap.org`, dont la politique d'usage dit : « Offline
use is not permitted on tile.openstreetmap.org ». Le dépôt le savait — le job de démonstration
refuse `enableTileCache: true` par un grep — sans que le produit, le schéma ni les guides le disent.

**La règle**, portée par `prefetchVerdict` (`data-origins.ts`) et appliquée par
`ResourceEnumerator` aux deux sites qui préparent — fonds et couches tuilées : une ressource entre
dans le téléchargement si son origine est déclarée `cacheable: true` **et** `prefetch: true`, ou si
elle n'est PAS déclarée et que c'est **l'origine de la page**. Le refus est **nommé** — un avertissement par origine, qui
cite le fond ou la couche et la déclaration à écrire.

- ⚠️ **`prefetch` n'est pas `cacheable`, et c'est le cœur de la règle.** Garder ce qui a été servi,
  les fournisseurs le demandent ; télécharger avant usage, certains l'interdisent. Un seul drapeau
  aurait obligé qui veut le premier à autoriser le second.
- ⚠️ **L'origine de la page est implicite tant qu'elle n'est pas déclarée**, pour la raison de
  l'arbitrage du 07/08/2026 : elle change à chaque déploiement et aucun profil portable ne peut
  l'écrire. **Déclarée, elle est jugée sur sa déclaration** (arbitrage du 03/10/2026, core 3.15.0) :
  le verdict lit les déclarations AVANT d'admettre l'origine de la page — auparavant, une origine
  de page déclarée `authenticated` restait préparée. Les rôles n'étant pas consultés, la déclarer
  pour une API de données de même origine décide aussi pour les tuiles qu'elle sert.
- **Une page RAPATRIÉE traverse le worker sans borne de temps (décidé le 01/12/2026, core 3.23.0)** :
  le rapatriement demande chaque page en `cache: "no-store"` (`layer-pull.ts`, transport
  `streamOgcApiFeatures`), et `routeRequest` (`sw-core.js`) laisse passer une requête `no-store`
  telle quelle, avant tout routage par déclaration. Bornée à 10 s par `fetchBounded`, toute page
  plus lente échouait sous le worker (`sourceUnreachable`) et passait sans lui. Le mode de cache
  ne demande aucun en-tête, donc aucun pré-vol CORS. La coquille, les tuiles et l'affichage gardent
  leur borne ; le rapatriement s'arrête par le signal de son appelant.
- **Le rapatriement des ENTITÉS a sa lecture de la règle (arbitrage du 06/10/2026, core 3.15.0)** :
  dans un profil qui déclare des `dataOrigins`, la source `offline.source.url` d'une couche est
  rapatriée si son origine est déclarée ou si c'est celle de la page, et refusée sinon —
  `pullLayer` rend `refused: "originUndeclared"`, sans requête, et le refus est nommé au journal
  et gardé au manifeste (`pulledLayers`). Un profil qui ne déclare rien rapatrie comme avant. Le
  verdict est `pullVerdict` (`data-origins.ts`), appliqué au point unique d'où part tout
  rapatriement (`resolvePullPlan`). ⚠️ **Ce n'est PAS `prefetchVerdict`, et c'est voulu** : ni
  `prefetch` ni `cacheable` ne sont lus. `prefetch` dit qu'on peut télécharger ce qui n'a pas été
  demandé — or la couche qui nomme sa source EST la demande ; `cacheable` règle le cache du
  Service Worker, et le rapatriement écrit le magasin `features`. Et `prefetch` est retiré d'une
  déclaration `authenticated` : lu ici, il aurait rendu impossible à rapatrier la seule sorte de
  source pour laquelle le rapatriement existe, une API de données derrière une session.
  **Le curseur est rejugé (arbitrage du 06/10/2026)** : les pages après la première sont
  demandées à l'URL que le SERVEUR rend — le lien `next` seulement : le plan de rapatriement
  (`resolvePullPlan`) ne transmet au chargeur ni `cursorPath` ni en-têtes, que seul l'affichage en
  ligne lit. Le rapatriement
  passe son juge au chargeur (`streamOgcApiFeatures`, sixième argument `followCursor`), qui reste
  neutre : l'affichage en ligne n'en passe aucun. Un curseur d'origine non déclarée n'est pas
  suivi, et `pullLayer` rend `cursorRefused: true`. 🛑 **La passe est PARTIELLE** : ni balayage
  des absents ni marque de delta — lue comme complète, elle retirait de l'appareil tout ce que
  les pages non lues portent (vu sous mutation : trois entités sur cinq).
- **Les ressources que le profil NOMME suivent la même lecture (arbitrage du 06/10/2026)** :
  l'`url` directe d'une couche, une liste `fetchOptions` et le sprite `icons.spriteUrl` prenaient
  leur URL telle quelle, tiers compris. `_keepPullable` (`cache/resource-enumerator.ts`) leur
  applique `pullVerdict`, et verse ses refus dans `refusedOrigins`, à côté de ceux des tuiles.
  Écarté : `prefetchVerdict`, qui mord sans déclaration et refuse une origine `authenticated` —
  une liste d'options servie par l'API de données n'aurait plus été préparée. Le gabarit d'une
  couche tuilée n'est pas jugé là : ses tuiles le sont, par leur règle.
- **La préparation présente ce que l'affichage présente (arbitrage du 06/10/2026).** Toutes ses
  requêtes passent par le `fetch` de la page, sans mode `credentials` : les cookies de l'origine
  de la page et d'aucune autre, plus ce que le `fetch` de l'hôte ajoute — le `Bearer` du
  connecteur sous son `baseUrl`, tuiles vectorielles et glyphes compris depuis connector 1.4.0
  (ils en étaient écartés, et une source vectorielle authentifiée se rapatriait sans jeton).
  Écarté : `credentials: "omit"`, qui aurait coupé la préparation d'un serveur à session par
  cookie tout en divergeant de l'affichage.
- **Le verdict est PUBLIC et il dit pourquoi** (3.15.0). `Storage.prefetchVerdict(url)` rend
  `{ allowed, origin, reason? }` — `undeclared`, `notPrefetchable`, `unparsable`, ou
  `engineUnavailable` sans moteur câblé. Il existe parce qu'une interface proposait un fond que la
  préparation sauterait, sans pouvoir le savoir avant ni le dire après : le prédicat vivait hors de
  la façade, et un greffon qui l'aurait importé en profondeur en aurait embarqué une copie. Un
  GABARIT de tuiles est jugé sur la tuile concrète que la préparation demanderait (`{s}` lu `a`,
  comme le calculateur). ⚠️ Une URL, un verdict : un fond vectoriel est jugé deux fois par la
  préparation (son style, puis ce que le style nomme), donc un verdict favorable sur le style ne
  promet pas tout ce qu'il y a derrière.
- **Ce qu'un téléchargement a refusé est GARDÉ** (3.15.0) : `preparation.refusedOrigins` du
  résultat de `cacheProfile` — et du manifeste — porte une entrée par source et par origine. Le
  refus n'était qu'un avertissement de console, et le téléchargement finissait sur un succès.
- Le **style** d'une origine refusée n'est pas même récupéré, et l'estimation de taille — qui envoie
  des requêtes `HEAD` — passe par la même énumération : elle ne voit plus ces URL.
- `prefetch` est ignoré sans `cacheable: true` et retiré d'une origine `authenticated`, en le disant.
- `enableTileCache` **garde son défaut `true`** : c'est la règle d'origine qui le rend sûr.
- Les **fonds par défaut du core** (OpenStreetMap, OpenTopoMap, imagerie Esri) ne passent jamais par
  `Config.get("basemaps")` : ils servent la consultation et n'entrent jamais dans la préparation.

Preuves : `__tests__/capabilities/offline/tile-prefetch-origin.test.ts`, vu rouge sur l'état
d'origine ; et la garde `offline-basemap-declared` exige qu'au moins un fond vectoriel hors-ligne
livré soit **préparable** sous les déclarations de son profil. Vue rouge sur `reunion-eclairage`
avant sa déclaration de `https://data.geopf.fr` (aujourd'hui `profiles/reunion/config/plugins/offline.json`, qui a repris le
profil le 22/12/2026 ; motif écrit dans le fichier). Sans cette clause, la garde serait restée verte sur un chemin redevenu inatteignable.

⚠️ **Ce que la règle ne règle pas** : le cache opportuniste du Service Worker garde les tuiles
consultées, y compris tierces — arbitrage du 12/08/2026, il réduit le trafic vers le fournisseur au
lieu de l'augmenter. L'interface `offline-ui` grise le fond dont l'adresse déclarée n'est pas
préparable et en dit le motif (`cache/layer-selector/row-rendering.ts`, `prefetchVerdict`) — pour
un fond vectoriel, seul le style est jugé là ; ce qu'il nomme ailleurs, c'est l'avis de fin de
préparation qui le dit. L'attribution du fond est affichée (`attributionControl: {}`,
`maplibre-adapter.ts`).

Le plafond est un **budget total déclaré**, explicitement sous le quota d'origine, **scindé en deux
classes d'éviction** :

| Classe  | Contenu                                                                               | Règle                                                                                                         |
| ------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `lru`   | magasin `layers` : couches GeoJSON, tuiles, glyphes, sprites — **re-téléchargeables** | évincés du moins récemment mis en cache au plus récent (`db/eviction.ts`) ; `geoleaf:cache:evicted` l'annonce |
| `never` | magasins `features` et `outbox` — dont le travail local non synchronisé               | **jamais évincés**, quel que soit le budget : `evictToQuota` ne parcourt que `layers`                         |

⚠️ **Sans les classes, un plafond global évincerait une capture terrain pour faire de la place à une
tuile qu'on peut re-télécharger.** C'est ce qui rend la règle dure opérante plutôt que décorative.

#### Les DEUX budgets, et leur total contre le même quota — posé le 07/08/2026

Ce paragraphe promettait que « les deux budgets se posent alors comme un plafond conscient contre le
même quota d'origine ». Il est posé. **Le second n'existait pas** : `CACHE_TILES` n'était borné par
rien, alors qu'A7′ a été close **sans retirer la branche Cache API** — le worker écrit
donc toujours opportunistement, à côté d'un IndexedDB borné, contre le même quota.

| Budget                                         | Magasin                          | Unité       | Défaut | Qui évince                                        |
| ---------------------------------------------- | -------------------------------- | ----------- | ------ | ------------------------------------------------- |
| `modules.offline.cache.maxCacheBytes`          | IndexedDB (`layers`)             | **octets**  | 250 Mo | `evictToQuota`, après un téléchargement de profil |
| `modules.offline.cache.maxTileCacheEntries` 🆕 | Cache API (`geoleaf-data-tiles`) | **entrées** | 2 000  | le Service Worker, après une écriture de tuile    |

**Total conscient** : 250 Mo + ≈ 38 Mo ≈ **288 Mo**, à comparer aux deux quotas relevés — **~800 Mo**
en headless sur profil neuf, **~10 Go** en Chrome réel. Le pire cas mesuré laisse une marge d'un
facteur ~2,8.

🛑 **La conversion entrées → octets a été MESURÉE, parce qu'une première rédaction l'avait
extrapolée d'un chiffre ambigu.** Le relevé du 03/08 dit « 24 tuiles » puis « 22 984 o » : lu comme
un total, la tuile pèse ~1 Ko et 2 000 entrées ne font que 2 Mo ; lu comme une entrée, elles en font 46. **Un facteur 24 sur le plafond annoncé, tenu par une virgule.** Mesuré le 07/08 sur le déployé,
échantillon complet de 24 tuiles PNG :

| min     | médiane  | moyenne  | max      | somme des 24 |
| ------- | -------- | -------- | -------- | ------------ |
| 4 020 o | 17 555 o | 19 781 o | 39 734 o | 474 745 o    |

C'était donc bien **une** tuile — mais ~19,8 Ko et non 23. **⚠️ Et la dispersion est le vrai
enseignement** : un facteur **10** entre la plus petite et la plus grosse. Un budget en entrées ne se
convertit en octets qu'approximativement, et c'est précisément pourquoi l'échappatoire sur le quota
d'origine n'est pas un ornement. ⚠️ **Ne pas recopier ces nombres ailleurs** : les défauts se lisent
dans `offline-capability.ts`, l'occupation réelle par `navigator.storage.estimate()`.

⚠️ **Le second budget compte des ENTRÉES et non des octets, et ce n'est pas une approximation
paresseuse** : la Cache API n'expose la taille d'aucune entrée, et `estimate()` mesure **toute
l'origine**, pas un magasin. Le compte est le seul bornage portable. L'occupation réelle sert
d'**échappatoire** : au-delà de 80 % du quota d'origine, la taille devient bien plus agressive
(cible 400 entrées) et **remonte à l'utilisateur** via `geoleaf:cache:evicted`. Le trim de routine,
lui, reste silencieux — il tourne à chaque panoramique soutenu, et un avis par déplacement de carte
apprend à ne plus les lire.

✅ **La classe `never` est respectée PAR CONSTRUCTION du côté Cache API** : ce magasin n'a **qu'un
écrivain**, l'étape opportuniste de `tileCacheStrategy`. Ce que l'utilisateur a explicitement demandé
à télécharger part en IndexedDB via le `Downloader`, jamais ici — donc une éviction de tuiles ne peut
pas emporter une zone préparée pour le terrain. Épinglé par une garde de source
(`__tests__/storage/sw-core-tile-budget.test.ts`), sans quoi ce serait un raisonnement et non une
vérification.

🛑 **Et le trim a été VU s'exécuter**, sur le bundle déployé dans un vrai Chromium, pas seulement
contre une Cache API simulée :

```bash
E2E_TARGET=nginx node scripts/probe-tile-cache-trim.mjs
```

Relevé du 07/08/2026 : cache semé à **2 100** entrées, une navigation, **2 100 → 1 623** (marge basse
1 600 + les 23 tuiles du panoramique). Sonde vue **rouge** sur la mutation qui retire l'appel au trim
— elle rend alors **2 100 → 2 124**, c'est-à-dire les **24 tuiles** que le relevé du 03/08 comptait
déjà. Une éviction jamais vue s'exécuter ne borne rien.

⚠️ **`freedBytes` est absent du détail émis côté Cache API**, et c'est délibéré : la taille d'une
entrée n'y est pas lisible. `offline-ui` omet déjà la taille quand elle manque ; fabriquer un nombre
pour homogénéiser les deux producteurs afficherait une quantité fausse.

⚠️ **Le régime est MESURÉ, pas supposé — et il l'a été DEUX FOIS le 02/08, avec deux verdicts
opposés. Le désaccord est le résultat, pas un incident.**

| Contexte                                     | `persisted()` | Quota   |
| -------------------------------------------- | ------------- | ------- |
| Chromium headless, profil neuf               | **refusé**    | ~800 Mo |
| Chrome réel, **même origine**, onglet simple | **accordé**   | ~10 Go  |

⚠️ **Le second relevé n'était PAS dans une PWA installée** (`display-mode` non standalone) : Chrome
a accordé la persistance sur le seul **engagement** avec l'origine. Il l'accorde sans demander dès
que le site est installé, épinglé, autorisé aux notifications **ou** suffisamment visité — et une
origine de développement ouverte tous les jours coche la dernière condition.

**Ce que cela décide** : la persistance est **obtenable mais jamais garantie**, et elle dépend de la
relation de l'utilisateur avec l'ORIGINE — **pas d'une propriété de l'application**. Un appareil de
terrain qui ouvre une origine de production pour la première fois démarre en `bestEffort`. Le moteur
ne doit donc **jamais la supposer** : le plafond par classe reste le défaut, et la valeur se relit
**par appareil** (`await navigator.storage.persisted()`), elle ne se déduit pas.

💡 **Le levier de configuration est ACTIVÉ — cette fiche a recommandé pendant trois semaines une
action déjà faite.** `modules.pwa.installPrompt.enabled` est passé à vrai le 02/08/2026, le jour
même du relevé ci-dessus ; le motif voyage avec la clé, dans son `_comment`, et il tient en deux
faits qu'aucune mesure du dépôt ne rend : sur iOS, Safari purge le stockage scriptable après
**7 jours d'inactivité** pour un site absent de l'écran d'accueil — la feuille d'installation est le
seul chemin qui l'évite ; sur Android, l'installation est le signal d'engagement le moins cher pour
faire passer `navigator.storage.persisted()` de `bestEffort` à `persistent`. Le coût assumé est une
bannière visible chez l'intégrateur. ⚠️ **La valeur se relit, elle ne se recopie pas ici** :
`node -e "console.log(require('./profiles/geoleaf.config.json').modules.pwa.installPrompt)"`. C'est
une décision **produit**, pas du code — repasser à faux retire la bannière ET rend le stockage
évinçable.

### Le routage du Service Worker passe aux ORIGINES DÉCLARÉES

Le SW décidait par **quatre** critères, dont aucun n'était relisable et dont deux étaient
exploitables :

| Critère d'origine                   | Où                                            | Défaut                                                    |
| ----------------------------------- | --------------------------------------------- | --------------------------------------------------------- |
| sous-chaîne de nom d'hôte           | `_isVectorTileProvider` / `_isRasterProvider` | `includes("tile")` matche `mon-site-hostile.tilerie.com`  |
| domaine fournisseur **codé en dur** | `isTileRequest` (`data.geopf.fr`)             | invisible à toute configuration                           |
| reniflage de chemin                 | `isProfileResource`                           | `pathname.includes("/profiles/")`                         |
| blacklist `/api/`                   | `CACHE_BLACKLIST`                             | exclut **le chemin le plus courant d'une API de données** |

⚠️ **Les quatre sont cités par NOM DE FONCTION et pas par numéro de ligne, à dessein.** Cette table
a porté quatre numéros faux pendant quelques heures le 02/08 : l'agrandissement de l'en-tête du même
fichier, le même jour, a décalé tout le contenu d'une vingtaine de lignes. Un nom de symbole ne
dérive pas ; un numéro de ligne dérive au premier commentaire ajouté au-dessus.

Ils sont remplacés par une **origine déclarée** (`scheme://hôte[:port]` — jamais une
sous-chaîne, jamais un nom d'hôte nu), portant ses rôles et son caractère cachable. Contrat :
`packages/core/src/contracts/sync.contract.ts`, type `DataOriginDeclaration`.

⚠️ **État du code** (`kernel/storage/sw-core.js`) : `routeRequest` route d'abord par déclaration.
Les heuristiques ne survivent que dans `legacyRoute`, pour un profil qui ne déclare **aucune**
origine : les fournisseurs y sont comparés par domaine (`_isHostOf`), plus par sous-chaîne ;
`data.geopf.fr` y reste codé en dur ; `isProfileResource` exige un segment sous `/profiles/`. La
blacklist ne porte plus `/api/`. Sur les deux routes, ce que nul autre cache ne réclame tombe dans
le cache d'exécution, borné et fermé aux réponses de même origine portées par les cookies (OF-35).

⚠️ **La blacklist `/api/` disparaît avec les trois autres, et ce n'est pas un relâchement** : une
API authentifiée se déclare `cacheable: false`, ce qui produit **le bon comportement pour la bonne
raison** au lieu de l'obtenir par accident, via un motif d'URL qui ne dit rien de l'origine réelle.

### La zone dessinée alimente le raster — avec sa limite ÉCRITE

Oui : le calcul de tuiles est déjà partagé entre les chemins raster et vecteur, et l'énumérateur
traite les fonds sélectionnés.

🛑 **Mais un fournisseur tiers cross-origin qui répond en OPAQUE reste non cachable**, et cela doit
être écrit plutôt que découvert à la coupure. Les quatre stratégies gardent sur
`networkResponse.status === 200` ; une réponse opaque porte `status === 0` et échouait le test **en
silence**. Ne pas mettre une opaque en cache est le **bon** réflexe — on ne peut pas en valider le
contenu. **Ne pas le dire ne l'était pas** : `isCacheableResponse` la refuse toujours, et le dit
désormais une fois par origine dans la console (`_warnOpaqueOnce`, `sw-core.js`).

**Conséquence à porter au produit, pas au code** : un fond de carte réellement disponible hors
réseau exige une origine qui répond **en CORS**. C'est une contrainte de **choix de fournisseur**.

### ~~Le moteur rejoue lui-même~~ — 🛑 PRESCRIPTION RÉFUTÉE le 08/08/2026

Cette section demandait de faire itérer les gestionnaires **par le moteur**, au motif écrit
qu'« aujourd'hui une campagne qui ne charge pas `offline-ui` **ne resynchronise jamais**, sans que
rien ne le signale ». **Ce motif est faux, et il l'était déjà quand la section a été écrite.**

Mesuré : le drain est **autonome** et vit dans le plugin qui crée les entités. `initSyncReplay()`
pose un écouteur `online` qui appelle `flushNow` → `drainOutbox` → `Storage.pushOutbox`, et tente
une passe opportuniste au montage pour une file laissée par une session antérieure. Le seam `Sync`
ne porte que le **bouton de rejeu manuel** d'`offline-ui`. Une campagne sans `offline-ui`
resynchronise donc normalement ; elle perd le bouton, pas le rejeu.

⚠️ **Ce constat est lui-même périmé depuis le 05/09/2026**, et la réfutation n'en tient que mieux :
le drain est passé dans le cœur (`write/outbox-drain-triggers.ts`, OF-17), `initSyncReplay` est
retiré du plugin, et une application sans `editor` ni `offline-ui` vide sa file. Le paragraphe
suivant décrit l'état d'avant ; aujourd'hui, un seul armeur, et le verrou de `pushOutbox`.

⚠️ **Et exécuter la prescription telle quelle créerait le défaut qu'elle croit corriger** : un
drain moteur s'ajouterait au drain du plugin, or le verrou `_flushing` « ne garde que ce qui passe
par ici » — le commentaire de `drainOutbox` nomme précisément ce risque de **deux drains qui se
recouvrent**, et c'est pourquoi le corps a été extrait. Un seul point d'entrée,
un seul verrou.

**Ce qui survit de la section** : le registre de gestionnaires **reste** — c'est l'inversion qui
tient `no-plugin-in-core`. ✅ **L'arbitrage sur `getHandlers` est TRANCHÉ le 25/08/2026** : le
getter pluriel — seul symbole sans appelant — est retiré de la façade et du seam, dans le même
commit que `scripts/lib/namespace-surface.mjs` comme cette fiche l'exigeait (la gate de surface
n'a jamais rougi). Rupture assumée sous la fenêtre de pré-adoption (`packages/core/docs/VERSIONING_POLICY.md`),
motif au CHANGELOG : introspection pure, dix sites d'appel tous sous `__tests__/` avec le membre
pour oracle, et une promesse d'ordre d'enregistrement que rien ne demandait.

---

## Dépendances et frontières

### `dependencies: ["pwa"]` est déclaratif, pas exécutoire

⚠️ **Le registre de capacités n'applique PAS ce champ** au runtime. Il sert l'introspection. La
dépendance réelle est tenue par la **condition explicite** du cycle de vie, sur ses deux faces
(3.20.6) : `pwa` doit être **embarquée** — l'installeur lit sa déclaration au registre
(`CapabilityRegistry.getSchema("pwa")`), transmise en `pwaEmbarked` — **et** allumée
(`cfg.pwaEnabled === true`). Absente du bundle, `offline` est **refusée au boot** : erreur
journalisée qui nomme la cause et le remède, moteur non chargé, badge de connectivité seul. Éteinte
par la configuration, le moteur reste non chargé **sans erreur** — c'est le double gate voulu
(OF-03). Le savoir évite de croire qu'un champ garde ce qu'il décrit.

🛑 **Jusqu'en 3.20.5, la condition ne lisait que la configuration** : un manifeste écrit à la main
avec `offline` et sans `pwa` démarrait le moteur, le bandeau et la file de saisie **sans service
worker** — rouverte hors ligne, la page n'existait pas, et rien ne le disait. Seules les entrées
générées refusaient cette liste (ci-dessous) ; un manifeste écrit à la main passait.

🛑 Ce paragraphe annonçait « **deux** gestes distincts : la **position** au manifeste, et une
condition explicite » jusqu'au 08/08/2026. La position n'en était pas un — `packages/core/__tests__/presets/shared-lifecycle-order.test.ts`
(socle-init 7.4) l'a mesuré. Ce fichier se contredisait d'ailleurs déjà : §Décisions écrivait au
même moment que la dépendance est « vérifiée À LA MAIN », au singulier.

✅ **Et le champ a désormais un lecteur, au BUILD** : `scripts/gen-entry.cjs` refuse d'émettre une
entrée dont le graphe est incomplet (`--caps=offline` sans `pwa` échoue en nommant l'arête), et les
règles `DEP-01..04` de `packages/core/__tests__/guards/generated-entries.guard.test.ts` traversent cette arête à chaque run.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

Les arêtes passent **toutes par un baril de médiation** — aucun import profond, ce que la règle
R.8 d'`eslint.config.mjs` interdit par expression régulière (`kernel/<sous-dir>/` autre
qu'`index.js`, `*-types.js`, `*-seam.js`, `config-primitives.js`). Elles se relèvent, elles ne se
comptent pas de mémoire :
`grep -rn "kernel/[a-z]*/index.js" packages/core/src/capabilities/offline/`. ⚠️ **La table
ci-dessous n'en nomme que trois et il en manque deux barils entiers** — `kernel/api/index.js`
(`CapabilityRegistry`, dans `lifecycle.ts`) et `kernel/config/index.js` (`resolveProfileLayers`,
dans `cache/storage.ts`) :

| Arête                                                                                     | Baril                                           | Ce qu'elle sert                                                                                                   |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| cycle de vie → `StorageContract`                                                          | `kernel/shared/index.js`                        | signaler la disponibilité                                                                                         |
| restauration d'entités → `StorageContract`                                                | `kernel/shared/index.js`                        | lire la base                                                                                                      |
| `pull/layer-pull.ts` → `streamOgcApiFeatures`, `announceTruncation`, `rereadOfflineLayer` | `kernel/geojson/index.js`, par import dynamique | le transport OGC du rapatriement, page par page (4.1) ; l'avis de troncature ; la relecture d'une couche affichée |

⚠️ **La troisième a ÉLARGI `kernel/geojson/index.js`, et c'est le geste que la règle DÉSIGNE** — pas
un contournement : la médiation reste visible dans le baril et y est motivée sur place. Coût bundle
**nul**, et c'est ce qui rend le geste sûr : `packages/core/src/kernel/geojson/loader/single-layer.ts` importe déjà
`fetchOgcApiFeatures` statiquement, donc `packages/core/src/kernel/geojson/loader/ogc-api-loader.js` était dans la clôture eager du chunk
geojson bien avant 4.1.

⚠️ **La configuration de couche ne passe PAS par `getAllLayerConfigs()`.** Ce baril l'expose, mais
`packages/core/src/kernel/geojson/loader/profile.ts` le remplit avec une **projection en liste blanche** qui ne porte ni `offline`, ni
`data`, ni `write` : le rapatriement y aurait lu `undefined` pour toute couche et rapporté « rien à
faire » **en silence**. Il lit `Config.getActiveProfile().layers` par `config-seam.ts`, qui répond
aussi pour une couche **non chargée** — la couche de preuve d'alors n'appartenait à aucun thème. ⚠️ Et ce n'est pas
non plus `Config.Profile.getActiveProfileLayersConfig()` : le module `Config` porte bien cette
méthode, mais le sous-objet `Profile` **n'est pas monté sur le namespace global**. La première
rédaction de 4.1 l'utilisait, avec un test unitaire **vert** parce qu'il moquait la forme espérée —
c'est la sonde navigateur qui l'a attrapée.

### Frontière avec le moteur cartographique

Aucune. Le calcul des tuiles est de l'arithmétique pure, et c'est ce qui permet à
[`offline-ui`](../plugins/CDC_offline-ui.md) de la consommer par sous-chemin publié — la seule arête
statique du plugin vers cette capacité, et elle porte sur une fonction sans état.

### Frontière avec `offline-ui` — dans un seul sens

Le moteur **écrit** dans `GeoLeaf.Storage` et **signale** sa disponibilité. Il ne sait pas si
quelqu'un écoute. Les vingt-deux sites d'appel sont **tous** dans l'autre paquet, et la fiche qui les
décrit est [`CDC_offline-ui.md`](../plugins/CDC_offline-ui.md).

---

## Écarts au CDC source

Le CDC `CDC_capacite-offline.md` a été **consommé** en écrivant cette fiche, puis **supprimé** du
dossier de tri — ligne au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                                 | Ce que dit le code                                                                                                                |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| La capacité expose une API publique propre                    | **Il n'y a pas de `public-api.ts`.** La surface est `GeoLeaf.Storage`, posée par le **kernel** ; l'installeur ne monte que `Sync` |
| Le gate `modules.offline.enabled` en opt-in, dépendance `pwa` | ✅ **Vérifié exact**, y compris le fait que la dépendance est appliquée à la main et non par le registre                          |
| Le chargement dynamique du moteur                             | ✅ **Vérifié exact** — `loader` sur la déclaration, composition dans un point d'entrée dédié                                      |
| Le budget d'octets et l'éviction                              | ✅ **Vérifiés exacts**, `0` comme commutateur compris                                                                             |
| Le rejeu par gestionnaire déposé                              | ✅ **Vérifié exact** — c'est l'inversion qui tient `no-plugin-in-core`                                                            |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le motif du choix in-core pour un
moteur de cette taille, la raison de l'opt-in, et les alternatives écartées de la table §Décisions.
