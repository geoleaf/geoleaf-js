/*!
 * @geoleaf-plugins/guided-tour — The sub-tutorials
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Every sub-tutorial, in the order of its chapter. Adding one is adding a line here: the engine
 * knows none of them.
 */
import type { TourPart } from "../tour/model.js";
import { essentials } from "./essentials/steps.js";
import { view } from "./view/steps.js";
import { scale } from "./scale/steps.js";
import { coordinates } from "./coordinates/steps.js";
import { cluster } from "./cluster/steps.js";
import { labels } from "./labels/steps.js";
import { profileSwitcher } from "./profile-switcher/steps.js";
import { themeSelector } from "./theme-selector/steps.js";
import { layers } from "./layers/steps.js";
import { legend } from "./legend/steps.js";
import { join } from "./join/steps.js";
import { spatialJoin } from "./spatial-join/steps.js";
import { realtimeLayer } from "./realtime-layer/steps.js";
import { geocoding } from "./geocoding/steps.js";
import { filter } from "./filter/steps.js";
import { mapAccess } from "./map-access/steps.js";
import { featureInfo } from "./feature-info/steps.js";
import { routing } from "./routing/steps.js";
import { navigation } from "./navigation/steps.js";
import { isochrone } from "./isochrone/steps.js";
import { elevationProfile } from "./elevation-profile/steps.js";
import { table } from "./table/steps.js";
import { measure } from "./measure/steps.js";
import { editor } from "./editor/steps.js";
import { timeline } from "./timeline/steps.js";
import { permalink } from "./permalink/steps.js";
import { print } from "./print/steps.js";
import { positionShare } from "./position-share/steps.js";
import { offlineUi } from "./offline-ui/steps.js";
import { pwa } from "./pwa/steps.js";
import { languageSwitcher } from "./language-switcher/steps.js";
import { themeToggle } from "./theme-toggle/steps.js";
import { themePalette } from "./theme-palette/steps.js";
import { connector } from "./connector/steps.js";
import { guidedTour } from "./guided-tour/steps.js";

/** The sub-tutorials, in order. */
export const PARTS: readonly TourPart[] = [
    essentials,
    view,
    scale,
    coordinates,
    cluster,
    labels,
    profileSwitcher,
    themeSelector,
    layers,
    legend,
    join,
    spatialJoin,
    realtimeLayer,
    geocoding,
    filter,
    mapAccess,
    featureInfo,
    routing,
    navigation,
    isochrone,
    elevationProfile,
    table,
    measure,
    editor,
    timeline,
    permalink,
    print,
    positionShare,
    offlineUi,
    pwa,
    languageSwitcher,
    themeToggle,
    themePalette,
    connector,
    guidedTour,
];
