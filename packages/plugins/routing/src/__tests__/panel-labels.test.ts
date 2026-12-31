/**
 * @geoleaf-plugins/routing — every refusal has its sentence
 */
import { beforeAll, describe, expect, it } from "vitest";
import langFr from "../lang/lang-fr.js";
import { panelLabels } from "../panel-labels.js";
import type { RouteFailure } from "../model.js";
import type { InputRefusal } from "../ui/waypoint-input.js";

beforeAll(() => {
    const dictionary: Record<string, string> = langFr;
    Reflect.set(globalThis, "GeoLeaf", { I18n: { getLabel: (k: string) => dictionary[k] ?? k } });
});

/** One sentence for every way of having no server to calculate. */
const NO_SERVER = "routing.error.noServer";

describe("panelLabels — refusals", () => {
    // Complete by construction: a reason added to the type and not here does not compile.
    const failures: Record<RouteFailure, string> = {
        timeout: NO_SERVER,
        network: NO_SERVER,
        http: NO_SERVER,
        malformed: langFr["routing.error.malformed"],
        "no-route": langFr["routing.error.noRoute"],
        "out-of-reach": langFr["routing.error.outOfReach"],
        "unsupported-mode": langFr["routing.error.unsupportedMode"],
        refused: NO_SERVER,
    };
    const inputs: Record<InputRefusal, string> = {
        "not-coordinates": langFr["routing.add.notCoordinates"],
        "out-of-range": langFr["routing.add.outOfRange"],
        "no-match": langFr["routing.add.noMatch"],
        "search-failed": langFr["routing.add.searchFailed"],
    };

    it("says each route failure and each refused entry in its own words", () => {
        const { failure, input } = panelLabels();
        for (const [reason, text] of Object.entries(failures)) {
            expect(failure(reason as RouteFailure)).toBe(text);
        }
        for (const [reason, text] of Object.entries(inputs)) {
            expect(input.refusal(reason as InputRefusal)).toBe(text);
        }
    });

    it("says the refusals the panel adds: no position, no layer, too many stops", () => {
        const say = panelLabels().failure as (reason: string) => string;
        expect(say("origin-denied")).toBe(langFr["routing.error.originDenied"]);
        expect(say("origin-no-fix")).toBe(langFr["routing.error.originNoFix"]);
        expect(say("origin-unavailable")).toBe(langFr["routing.error.originUnavailable"]);
        expect(say("no-layer")).toBe(langFr["routing.error.noLayer"]);
        expect(say("cap-reached")).toBe(langFr["routing.error.capReached"]);
    });

    it("gives the general sentence to a reason it does not know, never a key", () => {
        const say = panelLabels().failure as (reason: string) => string;
        expect(say("engine-on-fire")).toBe(NO_SERVER);
    });
});
