/*!
 * GeoLeaf Core — Language: French (fr)
 * © 2026 Mattieu Pottier — MIT License
 *
 * Canonical reference file. All other lang files translate these strings.
 * Template variables use {0}, {1}, ... positional placeholders.
 * https://geoleaf.dev
 */

/**
 * Shape of a core translation table: flat key → translated string.
 *
 * Deliberately flat rather than nested — keys carry their own namespace (`toast.geoloc.…`),
 * so a missing key is a missing key rather than a traversal into `undefined`.
 */
export type LangDict = Record<string, string>;

const lang_fr: LangDict = {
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
    "toast.profile.gone":
        "Le profil « {0} » n'est plus disponible : la carte s'ouvre sur le profil par défaut.",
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

    // ── Boot failure screen ──────────────────────────────────────────────────
    "boot.failure.title": "Le d\u00e9marrage a \u00e9chou\u00e9",
    "boot.failure.attention.title": "Des ressources du profil sont manquantes",
    "boot.failure.attention.message":
        "La carte peut d\u00e9marrer sans elles, mais des couches ou des r\u00e9glages risquent de manquer.",
    "boot.failure.attention.module_title":
        "Des composants de l\u2019application n\u2019ont pas d\u00e9marr\u00e9",
    "boot.failure.attention.module_message":
        "La carte peut s\u2019afficher, mais les fonctions de ces composants seront indisponibles.",
    "boot.failure.module_warning":
        "Le composant \u00ab\u202f{0}\u202f\u00bb n\u2019a pas pu d\u00e9marrer\u202f: certaines fonctions sont indisponibles.",
    "boot.failure.reason.config":
        "La configuration de l\u2019application est introuvable ou invalide.",
    "boot.failure.reason.profile": "Le profil de donn\u00e9es est introuvable ou invalide.",
    "boot.failure.reason.access_denied": "Accès au profil de données refusé.",
    "boot.failure.reason.offline_profile":
        "L'appareil est hors ligne, et ce profil de données n'a pas été préparé pour le hors-ligne.",
    "boot.failure.reason.webgl":
        "Ce navigateur ne peut pas afficher la carte\u202f: WebGL2 est indisponible (acc\u00e9l\u00e9ration graphique d\u00e9sactiv\u00e9e ou non prise en charge).",
    "boot.failure.reason.engine":
        "Le moteur de carte (MapLibre GL JS) est introuvable\u202f: cette page n\u2019est pas configur\u00e9e pour afficher une carte.",
    "boot.failure.reason.map": "La carte n\u2019a pas pu \u00eatre cr\u00e9\u00e9e.",
    "boot.failure.reason.module":
        "Un composant de l\u2019application n\u2019a pas pu d\u00e9marrer.",
    "boot.failure.reason.timeout":
        "Le d\u00e9marrage ne progresse plus. Le r\u00e9seau est peut-\u00eatre lent ou coup\u00e9.",
    "boot.failure.reason.internal": "Une erreur interne a interrompu le d\u00e9marrage.",
    "boot.failure.action.reload": "Recharger",
    "boot.failure.action.continue": "Continuer quand m\u00eame",
    "boot.failure.action.copy": "Copier le diagnostic",
    "boot.failure.action.download": "T\u00e9l\u00e9charger le diagnostic",
    "boot.failure.copied": "Diagnostic copi\u00e9.",
    "boot.failure.copy_manual": "Copie impossible\u202f: s\u00e9lectionnez le texte ci-dessous.",

    // ── Toasts / Cache ───────────────────────────────────────────────────────

    // ── Aria / Fullscreen ────────────────────────────────────────────────────

    // ── Aria / Geolocation ───────────────────────────────────────────────────
    "aria.geoloc.toggle": "G\u00e9olocalisation ON/OFF",
    "aria.geoloc.toggle_label": "Activer/D\u00e9sactiver le suivi GPS",
    "aria.geoloc.recenter": "Revenir \u00e0 ma position",

    // ── Aria / POI Add ───────────────────────────────────────────────────────
    "aria.poi_add.title": "Ajouter un POI",
    "aria.poi_add.label": "Ajouter un nouveau point d\u2019int\u00e9r\u00eat",

    // ── Aria / Toolbar ───────────────────────────────────────────────────────
    "aria.toolbar.root": "Outils carte",
    "aria.toolbar.scroll_up": "D\u00e9filer vers le haut",
    "aria.toolbar.scroll_down": "D\u00e9filer vers le bas",
    "aria.toolbar.fullscreen": "Plein \u00e9cran",
    "aria.toolbar.zoom_in": "Zoom avant",
    "aria.toolbar.zoom_out": "Zoom arri\u00e8re",
    "aria.toolbar.geoloc": "Ma position",
    "aria.toolbar.themes": "Th\u00e8mes",
    "tooltip.toolbar.themes": "Th\u00e8mes / options th\u00e8mes secondaires",
    "aria.toolbar.legend": "L\u00e9gende",
    "tooltip.toolbar.legend": "L\u00e9gende de la carte",
    // ── Keyboard access to the map (map-access capability) ──────────────────
    "aria.toolbar.map_access": "Entités de la carte",
    "map_access.panel.title": "Entités de la carte",
    "map_access.panel.close": "Fermer la liste des entités",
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
    "map_access.pointer.cancel": "Annuler",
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
    "aria.toolbar.layers": "Couches",
    "tooltip.toolbar.layers": "Gestionnaire de couches",
    "aria.toolbar.poi_add": "Ajouter un POI",
    "tooltip.toolbar.poi_add": "Ajouter un point d\u2019int\u00e9r\u00eat",
    "aria.toolbar.proximity": "Proximit\u00e9",
    "tooltip.toolbar.proximity": "Recherche par proximit\u00e9",
    "aria.toolbar.filters": "Filtres",
    "aria.toolbar.reset_filters": "R\u00e9initialiser tous les filtres",
    "tooltip.toolbar.filters": "Filtres avanc\u00e9s",

    // \u2500\u2500 Share / Partage de vue (A.7) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
    "share.toolbar.button": "Partager la vue",
    "share.modal.title": "Partager cette vue",
    "share.modal.url": "Lien de partage",
    "share.modal.copy": "Copier",
    "share.modal.copied": "Copi\u00e9\u00a0!",
    "share.modal.copy_failed": "\u00c9chec de la copie",
    "share.modal.show_qr": "Afficher le QR code",
    "share.modal.qr_loading": "Chargement\u2026",
    "share.modal.qr_failed": "Erreur QR",
    "share.modal.close": "Fermer",
    "aria.share.qr": "QR code du lien de partage",
    "pwa.install.button": "Installer",
    "pwa.install.close": "Fermer la bannière d'installation",
    "pwa.install.title": "Installer l'application {0}",
    "pwa.ios.title": "Installer {0}",
    "pwa.ios.close": "Fermer",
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

    // ── Aria / Sheet ─────────────────────────────────────────────────────────
    "aria.sheet.close": "Fermer",

    // ── Aria / Proximity ─────────────────────────────────────────────────────
    "aria.proximity.region": "Configuration de la recherche par proximit\u00e9",
    "aria.proximity.slider": "Rayon de recherche en kilom\u00e8tres",
    "aria.proximity.validate": "Valider la recherche par proximit\u00e9",
    "aria.proximity.cancel": "Annuler la recherche par proximit\u00e9",

    // ── Aria / Layer manager ─────────────────────────────────────────────────
    "aria.layer.toggle": "Afficher / masquer la couche",
    "aria.layer.toggle_named": "Afficher la couche {0}",
    "aria.layer.opacity_named": "Opacité de la couche {0}",
    "aria.layer.loading": "Chargement de la couche {0}…",
    "aria.layer.loaded": "Couche {0} affichée",
    "aria.layer.style_select": "Sélecteur de style de la couche",
    "aria.layer.basemap_select": "Sélecteur de fond de carte",

    // ── Aria / Themes ────────────────────────────────────────────────────────
    "aria.themes.nav_prev": "Th\u00e8mes pr\u00e9c\u00e9dents",
    "aria.themes.nav_next": "Th\u00e8mes suivants",
    "aria.themes.prev_title": "Th\u00e8me pr\u00e9c\u00e9dent",
    "aria.themes.next_title": "Th\u00e8me suivant",
    "aria.themes.secondary_select": "S\u00e9lecteur de th\u00e8me secondaire",

    // ── Aria / Filter panel ──────────────────────────────────────────────────
    "aria.filter_panel.open": "Ouvrir le panel de filtres",
    "aria.filter_panel.toggle": "Filtres",
    "coordinates.display": "Lat : {0}, Long : {1}",
    "aria.filter_panel.close": "Fermer le panel de filtres",
    "aria.filter_panel.close_inner": "Fermer le panel",
    "aria.filter_panel.subcategories": "Sous-catégories de {0}",

    // ── Aria / Desktop Panel ─────────────────────────────────────────────────
    "aria.panel.nav": "Panneau de navigation",
    "aria.panel.lateral": "Panneau lat\u00e9ral",

    // ── Aria / Side Panel (POI) ──────────────────────────────────────────────
    "aria.sidepanel.close": "Fermer",
    "aria.sidepanel.landmark": "Fiche d\u00e9taill\u00e9e du point d\u2019int\u00e9r\u00eat",

    // ── Aria / Lightbox ───────────────────────────────────────────────────────
    "aria.lightbox.title": "Galerie d\u2019images",
    "aria.lightbox.close": "Fermer",
    "aria.lightbox.prev": "Image pr\u00e9c\u00e9dente",
    "aria.lightbox.next": "Image suivante",
    "aria.lightbox.counter": "Image {0} sur {1}",
    "aria.feature_info.photo": "Photo",

    // ── Aria / Legend ────────────────────────────────────────────────────────
    "aria.legend.toggle": "Basculer la l\u00e9gende",
    "aria.legend.loading": "Chargement de la légende…",
    "aria.scale.edit": "Échelle 1:{0}, modifier",
    "aria.scale.input": "Dénominateur de l’échelle (1:…)",
    "ui.scale.zoom": "Zoom : {0}",

    // ── Aria / Labels ────────────────────────────────────────────────────────
    "aria.labels.toggle": "Afficher/masquer les \u00e9tiquettes",
    "aria.labels.toggle_named": "Afficher les étiquettes de {0}",

    // ── Aria / Theme toggle ──────────────────────────────────────────────────
    "aria.theme.toggle_to_light": "Basculer en th\u00e8me clair",
    "aria.theme.toggle_to_dark": "Basculer en th\u00e8me sombre",

    // ── Aria / Notifications ─────────────────────────────────────────────────
    "aria.notification.close_label": "Fermer la notification",
    "aria.notification.close_title": "Fermer",

    // ── Aria / Cache ─────────────────────────────────────────────────────────

    // ── UI texts / Proximity ─────────────────────────────────────────────────
    "ui.proximity.point_placed": "\u2713 Ajustez le rayon",
    "ui.proximity.instruction_initial": "Toucher la carte",
    "ui.proximity.keyboard": "Désigner au clavier",
    "ui.proximity.keyboard_prompt": "Centre de la recherche par proximité",
    // ── UI texts / Filter actions ────────────────────────────────────────────
    "ui.filter.activate": "Activer",
    "ui.filter.disable": "D\u00e9sactiver",

    // ── UI texts / Sheet titles ──────────────────────────────────────────────
    "sheet.title.zoom": "Zoom",
    "sheet.title.geoloc": "Ma position",
    "sheet.title.search": "Recherche",
    "sheet.title.proximity": "Proximit\u00e9",
    "sheet.title.filters": "Filtres",
    "sheet.title.legend": "L\u00e9gende",
    "sheet.title.layers": "Couches",
    "sheet.title.themes": "Th\u00e8mes (principales et secondaire)",

    // ── UI texts / Layer manager ─────────────────────────────────────────────
    "ui.layer_manager.title": "Gestionnaire de couches",
    "ui.profile_switcher.label": "Profil",
    "ui.profile_switcher.apply": "Appliquer",
    "aria.profile_switcher.select": "Sélecteur de profil de données",
    "ui.language.button": "Langue",
    "aria.language.select": "Sélecteur de langue",
    "aria.language.current": "{0} : {1}",
    "ui.palette.button": "Palette de couleurs",
    "ui.palette.title": "Couleur d’accent",
    "aria.palette.select": "Sélecteur de palette",
    "ui.layer_manager.basemap_section": "Fond de carte",
    "ui.layer_manager.geojson_section": "Couches GeoJSON",
    "ui.layer_manager.empty": "Aucune couche \u00e0 afficher.",

    // ── Feature-info / side-panel ─────────────────────────
    "feature-info.sidepanel.landmark": "Panneau de d\u00e9tails",
    "feature-info.sidepanel.close": "Fermer",
    "feature-info.popup.more": "Voir plus",

    // ── UI texts / Filter panel ──────────────────────────────────────────────
    "ui.filter_panel.title": "Filtres",
    "ui.legend.title": "L\u00e9gende",
    "legend.classes.quantile": "Quantiles, {0} classes",
    "legend.classes.jenks": "Seuils naturels, {0} classes",
    "legend.classes.equal": "Intervalles égaux, {0} classes",
    "legend.classes.quantile_one": "Quantiles, 1 classe",
    "legend.classes.jenks_one": "Seuils naturels, 1 classe",
    "legend.classes.equal_one": "Intervalles égaux, 1 classe",
    "legend.classes.no_data": "Sans donnée",
    "legend.classes.other": "Autres",
    "legend.route.start": "Départ",
    "legend.route.end": "Arrivée",
    "legend.route.via": "Étape",
    "legend.proportional.title": "Cercles proportionnels : {0}",
    "ui.filter_panel.close": "Fermer",
    "ui.filter_panel.apply": "Appliquer",
    "ui.filter_panel.reset": "R\u00e9initialiser",
    "ui.filter_panel.range_min": "Minimum",
    "ui.filter_panel.range_max": "Maximum",
    "ui.filter_panel.categories_title_fallback": "Afficher les cat\u00e9gories",
    "ui.filter_panel.tags_title_fallback": "Afficher les tags",
    "ui.filter_panel.no_categories": "Aucune cat\u00e9gorie disponible sur les couches visibles",
    "ui.filter_panel.no_tags": "Aucun tag disponible sur les couches visibles",
    "ui.filter_panel.expand": "D\u00e9plier",
    "ui.filter_panel.no_match": "Aucune entit\u00e9 ne correspond aux filtres",
    "ui.filter_panel.match_count": "{0} entités sur {1} correspondent aux filtres",
    "ui.filter_panel.match_count_one": "1 entité sur {0} correspond aux filtres",
    "ui.filter_panel.loading": "Chargement...",

    // ── UI texts / Notifications ─────────────────────────────────────────────
    "ui.notification.close_char": "\u00d7",

    // ── UI texts / Branding ──────────────────────────────────────────────────
    "ui.branding.default_text": "Propuls\u00e9 par \u00a9 GeoLeaf avec MapLibre",
    "ui.branding.not_configured": "\u26a0 Branding non configur\u00e9",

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
    "ui.sync.online": "En ligne",
    "ui.sync.offline": "Hors ligne",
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
    // ── UI texts / Themes ────────────────────────────────────────────────────
    "ui.theme.select_placeholder": "S\u00e9lectionner un th\u00e8me...",

    // ── UI texts / Themes nav chars ──────────────────────────────────────────
    "ui.themes.nav_prev_char": "\u276e",
    "ui.themes.nav_next_char": "\u276f",

    // ── Formats ──────────────────────────────────────────────────────────────
    "format.proximity.radius": "{0} km",
    "format.scale.unit_km": "{0} km",
    "format.scale.unit_m": "{0} m",
    "format.zoom.level": "Zoom : {0}",
};

export default lang_fr;
