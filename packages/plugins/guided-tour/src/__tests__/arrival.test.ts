/** Who is asked the question of the first visit. */
import { afterEach, describe, expect, it, vi } from "vitest";

async function arrive(address: string): Promise<boolean> {
    history.replaceState(null, "", address);
    vi.resetModules();
    return (await import("../arrival.js")).hasTargetedArrival();
}

afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllGlobals();
    history.replaceState(null, "", "/");
});

describe("hasTargetedArrival", () => {
    it.each([
        ["/", false],
        ["/?lang=fr", false],
        ["/?gl_lat=45&gl_lng=6", true],
        ["/?lang=fr&gl=abc", true],
        ["/#gl=abc", true],
        ["/?angle=3", false],
    ])("%s → %s", async (address, isTargeted) => {
        expect(await arrive(address)).toBe(isTargeted);
    });

    it("keeps a plain visit plain once the map has written its view in the address", async () => {
        await arrive("/");
        expect(await arrive("/?gl_lat=45&gl_lng=6")).toBe(false);
    });

    it("is not changed by the map writing its view while the page is open", async () => {
        history.replaceState(null, "", "/");
        vi.resetModules();
        const { hasTargetedArrival } = await import("../arrival.js");
        history.replaceState(null, "", "/?gl_lat=45");
        expect(hasTargetedArrival()).toBe(false);
    });

    it("counts a page held in a frame", async () => {
        vi.stubGlobal("top", {});
        expect(await arrive("/")).toBe(true);
    });
});
