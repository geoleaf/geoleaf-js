/*!
 * @geoleaf-plugins/routing — What nobody waits for
 *
 * A gesture starts work without waiting for it: its failure must still be heard.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { Log } from "@geoleaf/host-runtime";

/**
 * Lets work run without waiting for it, and logs its failure: never an unhandled rejection.
 *
 * @param work What runs.
 * @param what Names it in the log.
 * @param tell Says the failure on screen, when there is something to say.
 */
export function unawaited(work: Promise<unknown>, what: string, tell?: () => void): void {
    work.catch((err: unknown) => {
        Log.warn(`[GeoLeaf.Routing] ${what} failed:`, err);
        tell?.();
    });
}
