/*!
 * @geoleaf-plugins/spatial-join — Running the assignment off the main thread
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Where `assignPoints` runs: in a worker started from a `blob:` URL, or, when no worker can start,
 * on the main thread, a slice of contours at a time with a yield between slices.
 *
 * The worker is built from the function's own text, so the plugin stays ONE file: no worker
 * script to copy beside the bundle, no URL to resolve. It needs `worker-src blob:` in the page's
 * Content-Security-Policy. A page without it refuses the worker — by an exception or by an
 * `error` event, depending on the browser — and the main thread takes over: the result is the
 * same, only the main thread pays for it, a slice at a time. The report says which ran.
 *
 * Measured on 30 000 points and 101 dense contours: about 50 ms of computation. Under a CPU slowed
 * four times, a single run on the main thread passed 300 ms; a slice of 16 contours stays far
 * under it.
 */

import { assignPoints, type AssignmentJob } from "./assign-points.js";

/** Where the assignment ran. */
export type AssignmentMode = "worker" | "main";

/** Contours per slice when the main thread runs the assignment. */
const SLICE = 16;

// The worker's whole program: the function, from its own text, and a one-message protocol.
// 🛑 The function is SELF-CONTAINED (see `assign-points.ts`); that is what makes this work.
const WORKER_SOURCE =
    `const assign = ${assignPoints.toString()};\n` +
    "self.onmessage = (e) => {\n" +
    "    const job = e.data;\n" +
    "    const owner = assign(job, new Int32Array(job.xs.length).fill(-1));\n" +
    "    self.postMessage(owner, [owner.buffer]);\n" +
    "};\n";

/**
 * Runs the assignment in a worker.
 *
 * @param job - The packed job; its buffers are transferred, the caller must not reuse them.
 * @returns The owners, or `null` when no worker could run it.
 */
function inWorker(job: AssignmentJob): Promise<Int32Array | null> {
    if (typeof Worker === "undefined" || typeof URL?.createObjectURL !== "function") {
        return Promise.resolve(null);
    }
    return new Promise((resolve) => {
        let url = "";
        let worker: Worker | null = null;
        const done = (owner: Int32Array | null): void => {
            worker?.terminate();
            if (url) URL.revokeObjectURL(url);
            resolve(owner);
        };
        try {
            url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
            worker = new Worker(url);
        } catch {
            done(null);
            return;
        }
        worker.onmessage = (e: MessageEvent<Int32Array>): void => done(e.data);
        worker.onerror = (e: Event): void => {
            e.preventDefault();
            done(null);
        };
        worker.onmessageerror = (): void => done(null);
        const transfer = [job.xs.buffer, job.ys.buffer] as ArrayBuffer[];
        try {
            worker.postMessage(job, transfer);
        } catch {
            done(null); // a job the worker cannot receive: the main thread computes it
        }
    });
}

/** Lets the main thread breathe between two slices. */
const breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Runs the assignment on the main thread, a slice of contours at a time.
 *
 * @param job - The packed job.
 * @returns The owners.
 */
async function onMainThread(job: AssignmentJob): Promise<Int32Array> {
    const owner = new Int32Array(job.xs.length).fill(-1);
    for (let from = job.from; from < job.to; from += SLICE) {
        assignPoints({ ...job, from, to: Math.min(job.to, from + SLICE) }, owner);
        if (from + SLICE < job.to) await breathe();
    }
    return owner;
}

/**
 * Assigns the points to the contours — in a worker when one starts, otherwise on the main thread.
 *
 * @param job - The packed job. With a worker, its point buffers are transferred: a copy is made
 *   first, so that the main-thread run still has them should the worker fail.
 * @param useWorker - `false` skips the worker (the profile's `worker: false`).
 * @returns The owner of each point, and where the computation ran.
 * @example
 * const { owner, mode } = await runAssignment({ ...contours, ...points, from: 0, to: n }, true);
 */
export async function runAssignment(
    job: AssignmentJob,
    useWorker: boolean
): Promise<{ owner: Int32Array; mode: AssignmentMode }> {
    if (useWorker) {
        const sent = { ...job, xs: job.xs.slice(), ys: job.ys.slice() };
        const owner = await inWorker(sent);
        if (owner) return { owner, mode: "worker" };
    }
    return { owner: await onMainThread(job), mode: "main" };
}
