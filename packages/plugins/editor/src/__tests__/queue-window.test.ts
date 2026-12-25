/** The pending-operations window is fetched before it is needed, and once. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const probe = vi.hoisted(() => ({ evaluated: 0, open: vi.fn() }));
vi.mock("../sub-menu/queue-detail.js", () => {
    probe.evaluated += 1;
    return { openQueueDetail: probe.open };
});
vi.mock("../sub-menu/floating-menu.js", () => ({ updatePendingQueueCount: vi.fn() }));

import { updatePendingQueueCount } from "../sub-menu/floating-menu.js";
import { openQueueDetail, showQueueCount } from "../sub-menu/queue-window.js";

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("the pending-operations window", () => {
    beforeEach(() => vi.clearAllMocks());

    it("is not fetched while the queue is empty, and is as soon as something waits", async () => {
        showQueueCount(0);
        await settle();
        expect(probe.evaluated).toBe(0);
        showQueueCount(2);
        await settle();
        expect(probe.evaluated).toBe(1);
        expect(vi.mocked(updatePendingQueueCount).mock.calls).toEqual([[0], [2]]);
        expect(probe.open).not.toHaveBeenCalled();
    });

    it("opens from the copy already fetched", async () => {
        openQueueDetail();
        await vi.waitFor(() => expect(probe.open).toHaveBeenCalledOnce());
        expect(probe.evaluated).toBe(1);
    });
});
