/*!
 * @geoleaf/mcp — the tools of the server
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Every tool, in the order a client lists them. `--tools` keeps a subset of these names.
 */

import type { ToolDef } from "../tool.js";
import { addJoinTool } from "./add-join.js";
import { addLayerTool } from "./add-layer.js";
import { describeParamsTool } from "./describe-params.js";
import { diagnoseBootTool } from "./diagnose-boot.js";
import { exportProfileTool } from "./export-profile.js";
import { findPhotosTool } from "./find-photos.js";
import { inspectSourceTool } from "./inspect-source.js";
import { prepareDataTool } from "./prepare-data.js";
import { recommendSourcesTool } from "./recommend-sources.js";
import { removeLayerTool } from "./remove-layer.js";
import { setCircuitsTool } from "./set-circuits.js";
import { setFieldsTool } from "./set-fields.js";
import { setBasemapTool } from "./set-basemap.js";
import { setMapTool } from "./set-map.js";
import { setMenuTool } from "./set-menu.js";
import { setItineraryTool } from "./set-itinerary.js";
import { setStyleTool } from "./set-style.js";
import { setTimelineTool } from "./set-timeline.js";
import { setViewTool } from "./set-view.js";
import { showProfileTool } from "./show-profile.js";
import { validateProfileTool } from "./validate-profile.js";

/** Every tool of the server. */
export const ALL_TOOLS: readonly ToolDef[] = [
    recommendSourcesTool,
    describeParamsTool,
    inspectSourceTool,
    prepareDataTool,
    findPhotosTool,
    addLayerTool,
    addJoinTool,
    removeLayerTool,
    setStyleTool,
    setFieldsTool,
    setViewTool,
    setMapTool,
    setMenuTool,
    setBasemapTool,
    setItineraryTool,
    setCircuitsTool,
    setTimelineTool,
    validateProfileTool,
    exportProfileTool,
    showProfileTool,
    diagnoseBootTool,
];
