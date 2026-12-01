/**
 * A fake server of the `"pair"` contract, as a `fetch` double — what the session suites run
 * the real store and the real client against.
 *
 * It ROTATES: each renewal consumes the refresh token presented and issues the next one. A
 * refresh token presented a second time is counted in `replays` and refused with a `401` — the
 * behaviour of a server that treats a replay as a theft. A suite asserting `replays === 0`
 * therefore asserts what the device-wide lock exists for.
 *
 * Every answer waits `delayMs` (default 10 ms), so that two renewals asked at once genuinely
 * overlap. `requests` keeps every call: url and parsed body.
 */

export interface PairServerOptions {
    readonly loginUrl: string;
    readonly refreshUrl: string;
    readonly revokeUrl: string;
    /** A protected resource: 200 for the last access token issued, 401 otherwise. */
    readonly dataUrl?: string;
    /** A harmless route, for `auth.probeEndpoint`. */
    readonly probeUrl?: string;
    /** How long a spent token may be presented again without counting as a replay. */
    readonly graceMs?: number;
    readonly delayMs?: number;
    readonly expiresIn?: number;
    readonly refreshExpiresIn?: number;
}

/** What a test arranges for the next answers of a route. */
export interface PairServerOverrides {
    /** Answer the next calls of this route with this status, empty body, headers given. */
    status?: number;
    headers?: Record<string, string>;
    body?: unknown;
}

/**
 * What becomes of one renewal. In every case but `"unsent"` the server RECEIVED the token and
 * consumed it — what the client learns of it is what differs.
 *
 * - `"answer"` — the new pair, as issued.
 * - `"lose"` — the connection drops before the answer.
 * - `"cut"` — the headers arrive, the body does not.
 * - `"hang"` — no answer, until the client aborts.
 * - `"unsent"` — the network is down: nothing reached the server.
 * - a status — the server answers it and consumed NOTHING.
 */
export type RenewalFate = "answer" | "lose" | "cut" | "hang" | "unsent" | number;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function answer(status: number, body: unknown, headers: Record<string, string> = {}) {
    const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
        text: () => Promise.resolve(typeof body === "string" ? body : JSON.stringify(body)),
    };
}

export function makePairServer(options: PairServerOptions) {
    const live = new Set<string>();
    const spent = new Map<string, number>();
    const fates: RenewalFate[] = [];
    const probes: { method: string; bearer: string | null; body: unknown }[] = [];
    let probeAnswer: "ok" | "down" | number = "ok";
    /** Called when a renewal reaches the server — before anything is decided. */
    let onRenewal: () => void = () => undefined;
    const revoked: string[] = [];
    const requests: { url: string; body: Record<string, unknown> }[] = [];
    const overrides = new Map<string, PairServerOverrides>();
    const refreshUrls = new Set([options.refreshUrl]);
    const authBearers: string[] = [];
    let accepts = "";
    let issued = 0;
    let replays = 0;
    /** While set, a renewal that reached the server is not answered. */
    let gate: Promise<void> | undefined;
    let open: () => void = () => undefined;

    const issue = () => {
        issued += 1;
        const refreshToken = `rt-${issued}`;
        live.add(refreshToken);
        accepts = `at-${issued}`;
        return {
            access_token: accepts,
            refresh_token: refreshToken,
            expires_in: options.expiresIn ?? 3600,
            ...(options.refreshExpiresIn !== undefined && {
                refresh_expires_in: options.refreshExpiresIn,
            }),
        };
    };

    const fetchDouble = async (
        url: string,
        init: {
            body?: string;
            method?: string;
            headers?: HeadersInit;
            signal?: AbortSignal;
        } = {}
    ) => {
        if (url === options.probeUrl) {
            probes.push({
                method: init.method ?? "GET",
                bearer: new Headers(init.headers).get("Authorization"),
                body: init.body ?? null,
            });
            await wait(1);
            if (probeAnswer === "down") throw new TypeError("Failed to fetch");
            return answer(probeAnswer === "ok" ? 200 : probeAnswer, "");
        }
        const body = init.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
        const bearer = new Headers(init.headers).get("Authorization");
        if (url === options.dataUrl) {
            return answer(bearer === `Bearer ${accepts}` ? 200 : 401, "");
        }
        if (bearer) authBearers.push(bearer);
        if (refreshUrls.has(url)) {
            onRenewal();
            // The network is down: the request never was one.
            if (fates[0] === "unsent") {
                fates.shift();
                throw new TypeError("Failed to fetch");
            }
        }
        requests.push({ url, body });
        await wait(options.delayMs ?? 10);
        if (refreshUrls.has(url)) await gate;
        const forced = overrides.get(url);
        if (forced) return answer(forced.status ?? 200, forced.body ?? "", forced.headers);
        if (url === options.loginUrl) return answer(200, issue());
        if (refreshUrls.has(url)) {
            const presented = String(body["refresh_token"]);
            const fate = fates.shift() ?? "answer";
            if (typeof fate === "number") return answer(fate, "");
            const spentAt = spent.get(presented);
            if (spentAt !== undefined && Date.now() - spentAt >= (options.graceMs ?? 0)) {
                replays += 1;
                return answer(401, { code: "token_reused" });
            }
            if (spentAt === undefined && !live.has(presented)) {
                return answer(401, { code: "token_unknown" });
            }
            live.delete(presented);
            if (spentAt === undefined) spent.set(presented, Date.now());
            const pair = issue();
            if (fate === "lose") throw new TypeError("Failed to fetch");
            if (fate === "hang") {
                await new Promise((_resolve, reject) =>
                    init.signal?.addEventListener("abort", () =>
                        reject(new DOMException("aborted", "AbortError"))
                    )
                );
            }
            if (fate === "cut") {
                return {
                    ...answer(200, pair),
                    text: () => Promise.reject(new TypeError("network error")),
                };
            }
            return answer(200, pair);
        }
        if (url === options.revokeUrl) {
            revoked.push(String(body["token"]));
            live.delete(String(body["token"]));
            return answer(200, "");
        }
        return answer(404, "");
    };

    return {
        fetch: fetchDouble,
        /** Issues a pair outside any request — the session a device holds at boot. */
        seed: () => issue(),
        requests,
        revoked,
        overrides,
        /** The `Authorization` the exchanges carried — none should. */
        authBearers,
        /** Takes a refresh token a test made up for one the server issued. */
        adopt: (token: string) => void live.add(token),
        /** Leaves the renewals unanswered until `release()`. */
        hold: () => void (gate = new Promise<void>((resolve) => (open = resolve))),
        release: () => {
            gate = undefined;
            open();
        },
        /** The refresh token issued last. */
        lastIssued: () => `rt-${issued}`,
        /** What becomes of the next renewals, in order — `"answer"` once the list is empty. */
        fates,
        /** The probes received. */
        probes,
        /** What the probe route answers. */
        set probe(value: "ok" | "down" | number) {
            probeAnswer = value;
        },
        /** Observes each renewal as it reaches the server. */
        set onRenewal(observer: () => void) {
            onRenewal = observer;
        },
        /** Serves the renewal at another URL too. */
        alsoRefreshAt: (url: string) => void refreshUrls.add(url),
        get replays(): number {
            return replays;
        },
        /** How many renewals reached the server. */
        get renewals(): number {
            return requests.filter((r) => refreshUrls.has(r.url)).length;
        },
    };
}
