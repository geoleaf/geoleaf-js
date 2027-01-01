/*!
 * GeoLeaf Core — Language: French (fr)
 * © 2026 Mattieu Pottier — MIT License
 *
 * Canonical reference file. All other lang files translate these strings.
 * Template variables use {0}, {1}, ... positional placeholders.
 * https://geoleaf.dev
 */

/**
 * Shape of a translation table: flat key → translated string.
 *
 * Deliberately flat rather than nested — keys carry their own namespace (`toast.geoloc.…`),
 * so a missing key is a missing key rather than a traversal into `undefined`.
 */
export type LangDict = Record<string, string>;

const lang_fr = {
    // ── Words several features and plugins share (`shared-words.ts`) ───────────
    "common.close": "Fermer",
    "common.cancel": "Annuler",
    "common.clear": "Effacer",
    "common.profile": "Profil",
    "common.legend": "L\u00e9gende",
    "common.filters": "Filtres",
    "common.layers": "Couches",
    "common.proximity": "Proximit\u00e9",
    "common.map_entities": "Entités de la carte",
    "common.share": "Partager",
    "common.delete": "Supprimer",
    "common.undo": "Annuler",
    "common.add": "Ajouter",
    "common.error": "Erreur",
    "common.layer": "Couche",
    "common.later": "Plus tard",
    "common.download_started": "Téléchargement lancé : {0}",
    "common.continue": "Continuer",
    "common.type_point": "Saisir un point",
    "common.result_one": "1 résultat",
    "common.result_many": "{0} résultats",
    "common.copy_failed": "\u00c9chec de la copie",
    "common.pick_on_map": "Choisir sur la carte",
    "common.route.start": "Départ",
    "common.route.stop": "Étape",
    "common.geometry.point": "Point",
    "common.geometry.line": "Ligne",
    "common.geometry.polygon": "Polygone",
    "common.mode.car": "Voiture",
    "common.mode.foot": "À pied",
    "common.mode.bike": "Vélo",
    "common.mode.label": "Mode de déplacement",
    "common.engine.no_server": "Calcul impossible : pas de connexion au serveur",
    "common.engine.not_covered": "Aucune route ici : le serveur ne couvre pas cette zone",
    "common.unit.m": "m",
    "common.unit.km": "km",
    "common.sync_reason.retryBudgetExhausted": "le serveur n'a jamais répondu",
    "common.sync_reason.notImplementedByServer": "le serveur ne connaît pas cette opération",
    "common.sync_reason.authRequired": "session expirée",
    "common.sync_reason.layerNoLongerWritable":
        "pas de serveur où l'envoyer : gardée sur cet appareil",
    "common.sync_reason.dialectNotSupported": "mode d'écriture non pris en charge",
    "common.sync_reason.rejectedByServer": "refusée par le serveur",
    "common.sync_reason.deletedOnServer": "supprimée côté serveur",

    // ── Toasts / Geolocation ─────────────────────────────────────────────────
    "toast.geoloc.position_found": "Position trouv\u00e9e",
    "toast.geoloc.locating": "Localisation en cours\u2026",
    "toast.geoloc.error.default": "Impossible d\u2019obtenir votre position",
    "toast.geoloc.error.permission_denied": "Permission de g\u00e9olocalisation refus\u00e9e",
    "toast.geoloc.error.position_unavailable": "Position indisponible",
    "toast.geoloc.error.timeout": "D\u00e9lai de g\u00e9olocalisation d\u00e9pass\u00e9",

    // ── Toasts / Init ────────────────────────────────────────────────────────
    "toast.init.loading": "Chargement des donn\u00e9es\u2026",
    "toast.layer.truncated.known":
        "{0} : {1} entit\u00e9s affich\u00e9es sur {2} \u2014 la couche est tronqu\u00e9e.",
    "toast.layer.truncated.known_one": "{0} : 1 entité affichée sur {2} — la couche est tronquée.",
    "toast.plugin.load_failed": "Cette fonction n'a pas pu se charger.",
    "toast.plugin.load_failed_offline":
        "Cette fonction n'est pas disponible hors ligne : préparez une zone en ligne pour l'emporter.",
    "toast.layer.load_failed": "La couche « {0} » n'a pas pu se charger.",
    "toast.layer.load_failed_many": "{0} couches n'ont pas pu se charger : {1}.",
    "toast.layer.unreadable":
        "La couche « {0} » ne peut pas s'afficher : cette application n'a pas le module qui lit ses données.",
    "toast.layer.unreadable_many":
        "{0} couches ne peuvent pas s'afficher, cette application n'ayant pas le module qui lit leurs données : {1}.",
    "toast.layer.values_missing":
        "La couche « {0} » est dessinée sans ses valeurs : leur table n'a pas pu se charger.",
    "toast.layer.values_missing_many":
        "{0} couches sont dessinées sans leurs valeurs, faute de leur table : {1}.",
    "toast.layer.nothing_here": "La couche « {0} » n'a rien renvoyé pour la zone affichée.",
    "toast.layer.nothing_here_many": "{0} couches n'ont rien renvoyé pour la zone affichée : {1}.",
    "toast.terrain.load_failed": "Le relief n'a pas pu se charger : la carte est affichée à plat.",
    "toast.basemap.load_failed": "Le fond de carte « {0} » n'a pas pu se charger.",
    "toast.basemap.nothing_here":
        "Le fond de carte « {0} » n'a rien renvoyé pour la zone affichée.",
    "toast.layer.style_missing":
        "Style par d\u00e9faut introuvable pour « {0} » : affichage en style neutre.",
    "toast.layer.partial":
        "{0} : la lecture de la source s'est arr\u00eat\u00e9e avant la fin, la couche est incompl\u00e8te.",
    "toast.layer.truncated.unknown":
        "{0} : {1} entit\u00e9s affich\u00e9es, la couche en contient davantage.",
    "toast.layer.truncated.unknown_one":
        "{0} : 1 entité affichée, la couche en contient davantage.",
    "toast.theme.applied":
        "Th\u00e8me \u00ab\u202f{0}\u202f\u00bb appliqu\u00e9 ({1} couches visibles)",
    "toast.theme.applied_one": "Thème « {0} » appliqué (1 couche visible)",
    "toast.theme.applied_zero": "Thème « {0} » appliqué (aucune couche visible)",

    // ── Aria / Geolocation ───────────────────────────────────────────────────
    "aria.geoloc.toggle": "G\u00e9olocalisation ON/OFF",
    "aria.geoloc.toggle_label": "Activer/D\u00e9sactiver le suivi GPS",
    "aria.geoloc.recenter": "Revenir \u00e0 ma position",

    // ── Aria / Toolbar ───────────────────────────────────────────────────────
    "aria.toolbar.fullscreen": "Plein \u00e9cran",
    "aria.toolbar.zoom_in": "Zoom avant",
    "aria.toolbar.zoom_out": "Zoom arri\u00e8re",
    "aria.toolbar.geoloc": "Ma position",
    "aria.toolbar.themes": "Th\u00e8mes",
    // ── Keyboard access to the map (map-access capability) ──────────────────
    "map_access.map.description":
        "Description détaillée de la carte : la liste de ses entités, ouverte par le bouton « {0} ».",
    "map_access.search.label": "Rechercher une entité",
    "map_access.count": "{0} entités dans la vue",
    "map_access.count.one": "1 entité dans la vue",
    "map_access.count.none": "Aucune entité dans la vue",
    "map_access.search.result": "Correspondances : {0}",
    "map_access.search.result.clusters":
        "Correspondances : {0} ; groupes non dépliés, qui peuvent en contenir : {1}",
    "map_access.truncated": "{0} entités listées sur {1} : zoomez pour affiner",
    "map_access.cluster": "Groupe de {0} entités",
    "map_access.entity.untitled": "Entité sans nom {0}",
    "map_access.pointer.prompt": "Désigner un point",
    "map_access.pointer.prompt.session": "Désigner des points",
    "map_access.pointer.hint":
        "Flèches : déplacer la carte (Maj : grands pas). + et − : zoomer. Entrée sur « Valider ce point » : prendre le centre. Échap : annuler.",
    "map_access.pointer.hint.session":
        "Flèches : déplacer la carte (Maj : grands pas). + et − : zoomer. Entrée sur « Ajouter ce point » : prendre le centre. Retour arrière : défaire le dernier point. Échap : annuler.",
    "map_access.pointer.position": "Centre : {0}, {1} — zoom {2}",
    "map_access.pointer.validate": "Valider ce point",
    "map_access.pointer.add": "Ajouter ce point",
    "map_access.pointer.undo": "Défaire le dernier point",
    "map_access.pointer.finish": "Terminer",
    "map_access.pointer.points": "{0} points désignés",
    "map_access.pointer.points.one": "1 point désigné",
    "map_access.pointer.points.none": "Aucun point désigné",
    "map_access.pointer.added": "Point {0} ajouté",
    "map_access.pointer.undone": "Dernier point défait",
    "map_access.pointer.nothing_to_undo": "Aucun point à défaire",
    "map_access.pointer.search.label": "Coordonnées ou adresse",
    "map_access.pointer.search.go": "Aller",
    "map_access.pointer.search.not_found": "Aucune adresse trouvée",
    "map_access.pointer.search.no_geocoding": "Saisissez des coordonnées : latitude, longitude",
    "map_access.pointer.search.out_of_range":
        "Coordonnées hors limites : latitude entre −90 et 90, longitude entre −180 et 180",
    "map_access.pointer.search.failed": "La recherche d'adresse a échoué",
    "map_access.pointer.search.results": "Adresses trouvées : {0}",
    "map_access.pointer.pan.label": "Déplacer la carte",
    "map_access.pointer.pan.north": "Déplacer vers le nord",
    "map_access.pointer.pan.south": "Déplacer vers le sud",
    "map_access.pointer.pan.east": "Déplacer vers l'est",
    "map_access.pointer.pan.west": "Déplacer vers l'ouest",
    "map_access.extent.prompt": "Désigner une emprise",
    "map_access.extent.current_view": "La vue courante",
    "map_access.extent.two_corners": "Désigner deux coins",
    "map_access.extent.first_corner": "Premier coin de l'emprise",
    "map_access.extent.second_corner": "Second coin de l'emprise",
    "map_access.compass.label":
        "Remettre le nord en haut et la vue à plat (orientation {0}°, inclinaison {1}°)",
    "map_access.compass.reset": "Nord en haut, vue à plat",
    "maplibre.AttributionControl.MapFeedback": "Signaler une erreur de carte",
    "maplibre.AttributionControl.ToggleAttribution": "Afficher ou masquer les crédits",
    "maplibre.CooperativeGesturesHandler.MacHelpText":
        "Utilisez ⌘ + défilement pour zoomer la carte",
    "maplibre.CooperativeGesturesHandler.MobileHelpText":
        "Utilisez deux doigts pour déplacer la carte",
    "maplibre.CooperativeGesturesHandler.WindowsHelpText":
        "Utilisez Ctrl + défilement pour zoomer la carte",
    "maplibre.FullscreenControl.Enter": "Passer en plein écran",
    "maplibre.FullscreenControl.Exit": "Quitter le plein écran",
    "maplibre.GeolocateControl.FindMyLocation": "Trouver ma position",
    "maplibre.GeolocateControl.LocationNotAvailable": "Position indisponible",
    "maplibre.GlobeControl.Disable": "Désactiver le globe",
    "maplibre.GlobeControl.Enable": "Activer le globe",
    "maplibre.LogoControl.Title": "Logo MapLibre",
    "maplibre.Map.Title": "Carte",
    "maplibre.Map.Title.profile": "Carte — {0}",
    "maplibre.Marker.Title": "Marqueur de carte",
    "maplibre.NavigationControl.ResetBearing": "Remettre le nord en haut",
    "maplibre.NavigationControl.ZoomIn": "Zoom avant",
    "maplibre.NavigationControl.ZoomOut": "Zoom arrière",
    "maplibre.Popup.Close": "Fermer la fenêtre",
    "maplibre.TerrainControl.Disable": "Désactiver le relief",
    "maplibre.TerrainControl.Enable": "Activer le relief",

    // \u2500\u2500 Share / Partage de vue (A.7) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    "share.toolbar.button": "Partager la vue",
    "share.modal.title": "Partager cette vue",
    "share.modal.url": "Lien de partage",
    "share.modal.copy": "Copier",
    "share.modal.copied": "Copi\u00e9\u00a0!",
    "share.modal.show_qr": "Afficher le QR code",
    "share.modal.qr_loading": "Chargement\u2026",
    "share.modal.qr_failed": "Erreur QR",
    "aria.share.qr": "QR code du lien de partage",
    "pwa.install.button": "Installer",
    "pwa.install.close": "Fermer la bannière d'installation",
    "pwa.install.title": "Installer l'application {0}",
    "pwa.ios.title": "Installer {0}",
    "pwa.ios.instructions_pre": "Appuyez sur l'icône ",
    "pwa.ios.instructions_mid": " de partage, puis sélectionnez ",
    "pwa.ios.home_screen": "« Sur l'écran d'accueil »",
    "pwa.ios.aria": "Ajouter {0} à l'écran d'accueil",

    // ── Aria / Search bar ────────────────────────────────────────────────────
    "aria.search.bar": "Recherche textuelle",
    "aria.search.input": "Texte de recherche",
    "aria.search.submit": "Valider la recherche",
    "aria.search.clear": "Effacer la recherche",
    "placeholder.search.input": "Rechercher...",

    // ── Aria / Proximity ─────────────────────────────────────────────────────
    "aria.proximity.slider": "Rayon de recherche en kilom\u00e8tres",

    // ── UI texts / Default menu ───────────────────────────────────────────────
    "ui.menu.tab.explore": "Explorer",
    "ui.menu.tab.analyze": "Analyser",
    "ui.menu.tab.edit": "Éditer",
    "ui.menu.tab.observe": "Observer",
    "ui.menu.tab.access": "Accès",
    "ui.menu.tab.capture": "Saisir",
    "ui.menu.tab.workshop": "Atelier",
    "ui.menu.tab.field": "Terrain",
    "ui.menu.tab.tools": "Outils",

    // ── UI texts / Shell ─────────────────────────────────────────────────────
    "ui.shell.more": "Plus",
    "ui.shell.settings": "Réglages",
    "ui.shell.ribbon": "Fonctions de l'onglet",
    "ui.shell.tool_options": "Options de l'outil",
    "ui.shell.left": "Volet gauche",
    "ui.shell.right": "Volet droit",
    "ui.shell.bottom": "Volet bas",
    "ui.shell.sheet_size": "Changer la hauteur du volet",
    "ui.shell.right_card": "Volet droit : la fiche",
    "ui.shell.menu": "Menu principal",
    "ui.shell.main": "Accès direct",
    "ui.shell.hide": "Masquer l'interface",
    "ui.shell.show": "Afficher l'interface",
    "ui.shell.card": "Fiche",
    "ui.shell.card_hint": "Touchez un élément de la carte pour voir sa fiche.",
    "ui.shell.other_maps": "Autres cartes",
    "ui.shell.unsaved": "Votre saisie n'est pas enregistrée.",
    "ui.shell.unsaved_keep": "Continuer la saisie",
    "ui.shell.unsaved_drop": "Abandonner",

    // ── Aria / Layer manager ─────────────────────────────────────────────────
    "aria.layer.toggle": "Afficher / masquer la couche",
    "aria.layer.toggle_named": "Afficher la couche {0}",
    "aria.layer.opacity_named": "Opacité de la couche {0}",
    "aria.layer.loading": "Chargement de la couche {0}…",
    "aria.layer.loaded": "Couche {0} affichée",
    "aria.layer.style_select": "Sélecteur de style de la couche",
    "aria.layer.basemap_select": "Sélecteur de fond de carte",

    // ── Aria / Filter panel ──────────────────────────────────────────────────
    "coordinates.display": "Lat : {0}, Long : {1}",
    "aria.filter_panel.subcategories": "Sous-catégories de {0}",

    // ── Aria / Desktop Panel ─────────────────────────────────────────────────
    "aria.panel.pin": "Épingler le panneau à côté de la carte",

    // ── Aria / Lightbox ───────────────────────────────────────────────────────
    "aria.lightbox.title": "Galerie d\u2019images",
    "aria.lightbox.prev": "Image pr\u00e9c\u00e9dente",
    "aria.lightbox.next": "Image suivante",
    "aria.lightbox.counter": "Image {0} sur {1}",
    "aria.feature_info.photo": "Photo",

    // ── Aria / Legend ────────────────────────────────────────────────────────
    "aria.legend.loading": "Chargement de la légende…",
    "aria.scale.edit": "Échelle 1:{0}, modifier",
    "aria.scale.input": "Dénominateur de l’échelle (1:…)",

    // ── Aria / Labels ────────────────────────────────────────────────────────
    "aria.labels.toggle": "Afficher/masquer les \u00e9tiquettes",
    "aria.labels.toggle_named": "Afficher les étiquettes de {0}",

    // ── Aria / Theme toggle ──────────────────────────────────────────────────
    "aria.theme.toggle_to_light": "Basculer en th\u00e8me clair",
    "aria.theme.toggle_to_dark": "Basculer en th\u00e8me sombre",

    // ── Aria / Notifications ─────────────────────────────────────────────────
    "aria.notification.close_label": "Fermer la notification",

    // ── UI texts / Proximity ─────────────────────────────────────────────────
    "ui.proximity.point_placed": "\u2713 Ajustez le rayon",
    "ui.proximity.instruction_initial": "Toucher la carte",
    "ui.proximity.around_me": "Autour de ma position",
    "ui.proximity.keyboard": "Désigner au clavier",
    "ui.proximity.keyboard_prompt": "Centre de la recherche par proximité",
    // ── UI texts / Layer manager ─────────────────────────────────────────────
    "toast.language.unavailable":
        "Cette langue n'est pas sur cet appareil : elle demande une connexion.",
    "ui.language.button": "Langue",
    "ui.palette.title": "Couleur d’accent",
    "ui.palette.orange": "Orange",
    "ui.palette.green": "Vert",
    "ui.palette.blue": "Bleu",
    "ui.palette.violet": "Violet",
    "ui.palette.slate": "Ardoise",
    "ui.basemap.street": "Plan",
    "ui.basemap.topo": "Topographique",
    "ui.basemap.satellite": "Satellite",
    "ui.theme_toggle.label": "Thème clair ou sombre",
    "ui.layer_manager.basemap_section": "Fond de carte",
    "ui.layer_manager.geojson_section": "Couches GeoJSON",
    "ui.layer_manager.empty": "Aucune couche \u00e0 afficher.",

    // ── Feature-info / side-panel ─────────────────────────
    "feature-info.sidepanel.landmark": "Panneau de d\u00e9tails",
    "feature-info.popup.more": "Voir plus",
    "feature-info.review.anonymous": "Anonyme",

    // ── UI texts / Filter panel ──────────────────────────────────────────────
    "legend.classes.quantile": "Quantiles, {0} classes",
    "legend.classes.jenks": "Seuils naturels, {0} classes",
    "legend.classes.equal": "Intervalles égaux, {0} classes",
    "legend.classes.quantile_one": "Quantiles, 1 classe",
    "legend.classes.jenks_one": "Seuils naturels, 1 classe",
    "legend.classes.equal_one": "Intervalles égaux, 1 classe",
    "legend.classes.no_data": "Sans donnée",
    "legend.classes.other": "Autres",
    "legend.empty": "Rien à montrer : aucune couche visible n'a de légende.",
    "legend.route.end": "Arrivée",
    "legend.proportional.title": "Cercles proportionnels : {0}",
    "ui.filter_panel.clear_all": "Tout effacer",
    "ui.filter_panel.active": "{0} filtres actifs",
    "ui.filter_panel.active_one": "1 filtre actif",
    "ui.filter_panel.empty": "Aucun filtre pour les couches affichées",
    "ui.filter_panel.categories": "Catégories",
    "ui.filter_panel.range_min": "Minimum",
    "ui.filter_panel.range_max": "Maximum",
    "ui.filter_panel.no_match": "Aucune entit\u00e9 ne correspond aux filtres",
    "ui.filter_panel.match_count": "{0} entités sur {1} correspondent aux filtres",
    "ui.filter_panel.match_count_one": "1 entité sur {0} correspond aux filtres",

    // ── UI texts / Notifications ─────────────────────────────────────────────
    "ui.notification.close_char": "\u00d7",

    // ── UI texts / Branding ──────────────────────────────────────────────────
    "ui.branding.default_text": "Propuls\u00e9 par \u00a9 GeoLeaf avec MapLibre",

    // ── UI texts / Cache ─────────────────────────────────────────────────────
    // Eviction is a WARNING (requested data is no longer there).
    // ⚠️ `{0}` and not `{count}`: `getLabel()` interpolates POSITIONALLY (`i18n.ts`).
    // `offline-ui` carries the same key with `{count}` because it does a manual
    // `.replace()`, which is not the engine's convention — copying its spelling would
    // display "{count}".
    "storage.notif.cacheEvicted": "{0} élément(s) hors ligne supprimé(s) pour libérer de la place",
    "storage.error.profileTimeout":
        "Le serveur n'a pas répondu à temps pour le profil «\u00a0{0}\u00a0». Réessayez.",
    // ── UI texts / Offline ───────────────────────────────────────────────────
    "ui.offline.badge": "\u26a0\ufe0f Hors ligne",
    "aria.offline.badge_title": "Mode hors ligne actif",
    // ── UI texts / Sync banner (R7) ───────────────────────────────────────────
    "ui.sync.online": "Réseau disponible",
    "ui.sync.offline": "Sans réseau",
    "ui.sync.pending_one": "1 en attente",
    "ui.sync.pending_many": "{0} en attente",
    "ui.sync.all_sent": "Tout est envoyé",
    "ui.sync.none_pending": "Rien en attente",
    "ui.sync.unread": "File d'envoi illisible",
    "ui.sync.quarantined": "{0} bloquées",
    "ui.sync.quarantined_one": "1 bloquée",
    "ui.sync.kept": "{0} gardées sur cet appareil",
    "ui.sync.kept_one": "1 gardée sur cet appareil",
    "ui.sync.refused": "{0} refusées par le serveur",
    "ui.sync.refused_one": "1 refusée par le serveur",
    "ui.sync.session_required": "connexion requise",
    "ui.sync.other_session": "{0} attendent une autre session",
    "ui.sync.other_session_one": "1 attend une autre session",
    "ui.sync.retry_scheduled": "nouvel essai programmé",
    "ui.sync.last_never": "jamais synchronisé",
    "ui.sync.last_at": "synchro {0}",
    "ui.sync.unit_day": "{0} j",
    "ui.sync.action": "Synchroniser",
    "ui.sync.dismiss": "Masquer ce bandeau",
    "toast.sync.replaced":
        "{0} modifications faites ailleurs entre-temps ont été remplacées par les vôtres.",
    "toast.sync.replaced_one":
        "Une modification faite ailleurs entre-temps a été remplacée par la vôtre.",
    "aria.sync.banner": "État de la synchronisation",
    // ── Formats ──────────────────────────────────────────────────────────────
    "format.scale.unit_km": "{0} km",
    "format.scale.unit_m": "{0} m",
    "format.zoom.level": "Zoom : {0}",
};

/** The core's table: every language carries the keys of the French one, and no other. */
export type CoreLangDict = Record<keyof typeof lang_fr, string>;

export default lang_fr;
