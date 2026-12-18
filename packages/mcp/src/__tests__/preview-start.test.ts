import { afterEach, describe, expect, it, vi } from "vitest";

const { start } = vi.hoisted(() => ({ start: vi.fn() }));

vi.mock("../preview/preview-server.js", () => ({ startPreviewServer: start }));

const { Preview } = await import("../preview/preview.js");
const { PreviewAccess } = await import("../preview/access.js");

const SERVED = {
    core: "/c",
    coreVersion: "3.0.0",
    engine: "/e",
    plugins: new Map<string, string>(),
    page: "/p",
};

const PROFILE = { id: "demo", profile: {}, bundle: {} } as never;

afterEach(() => start.mockReset());

describe("starting the preview", () => {
    it("tries again after a start that failed, instead of failing for good", async () => {
        const preview = new Preview("/root", { served: SERVED });
        start.mockRejectedValueOnce(new Error("no port"));
        await expect(preview.show(PROFILE)).rejects.toThrow("no port");
        start.mockResolvedValueOnce({
            origin: "http://127.0.0.1:1",
            access: new PreviewAccess(),
            close: async () => undefined,
        });
        await expect(preview.show(PROFILE)).resolves.toMatchObject({
            openUrl: expect.stringMatching(/^http:\/\/127\.0\.0\.1:1\/#open=/),
        });
        expect(start).toHaveBeenCalledTimes(2);
        await preview.close();
    });

    it("closes without failing when its start failed", async () => {
        const preview = new Preview("/root", { served: SERVED });
        start.mockRejectedValueOnce(new Error("no port"));
        await expect(preview.show(PROFILE)).rejects.toThrow();
        await expect(preview.close()).resolves.toBeUndefined();
    });
});
