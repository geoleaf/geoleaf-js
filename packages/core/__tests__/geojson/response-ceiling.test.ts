/**
 * @tests kernel/geojson/response-ceiling
 *
 * A remote answer is read under a byte ceiling: a host that never stops sending, or that lies
 * about its length, is cut off with a named error instead of filling the tab's memory.
 */
import { describe, expect, it, vi } from "vitest";
import {
    DEFAULT_MAX_RESPONSE_BYTES,
    ResponseTooLargeError,
    readJsonWithin,
    readTextWithin,
} from "../../src/kernel/geojson/response-ceiling.js";

const URL_READ = "https://data.example/items.json?token=secret#frag";

/**
 * A body that serves `chunk` for ever, and counts what was pulled. Past `runaway` pulls it
 * errors: a reader that does not stop ends the case red instead of exhausting the memory.
 */
function endlessBody(chunk: Uint8Array, runaway: number) {
    const state = { pulls: 0, cancelled: false };
    const body = new ReadableStream<Uint8Array>({
        pull(controller) {
            state.pulls += 1;
            if (state.pulls > runaway) {
                controller.error(new Error("runaway read"));
                return;
            }
            controller.enqueue(chunk);
        },
        cancel() {
            state.cancelled = true;
        },
    });
    return { body, state };
}

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

describe("response-ceiling — lecture sous plafond", () => {
    it("rend le texte d'une réponse qui tient sous le plafond", async () => {
        const response = new Response('{"type":"FeatureCollection","features":[]}');

        await expect(readTextWithin(response, URL_READ, 1024)).resolves.toBe(
            '{"type":"FeatureCollection","features":[]}'
        );
    });

    it("recolle un caractère coupé entre deux morceaux", async () => {
        const whole = bytes('"é"');
        const body = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(whole.slice(0, 2));
                controller.enqueue(whole.slice(2));
                controller.close();
            },
        });

        await expect(readJsonWithin(new Response(body), URL_READ, 1024)).resolves.toBe("é");
    });

    it("🛑 un flux qui ne s'arrête pas est coupé au plafond, par une erreur nommée", async () => {
        const { body, state } = endlessBody(new Uint8Array(1024), 500);

        const failure = await readTextWithin(new Response(body), URL_READ, 10 * 1024).catch(
            (error: unknown) => error
        );

        expect(failure).toBeInstanceOf(ResponseTooLargeError);
        expect(failure).toMatchObject({ name: "ResponseTooLargeError", limit: 10 * 1024 });
        // Cut at the ceiling, not after the whole runaway allowance — and the stream is told.
        expect(state.pulls).toBeLessThanOrEqual(12);
        expect(state.cancelled).toBe(true);
    });

    it("🛑 un `Content-Length` qui annonce petit et sert gros est coupé quand même", async () => {
        const { body, state } = endlessBody(new Uint8Array(1024), 500);
        const response = new Response(body, { headers: { "Content-Length": "100" } });

        await expect(readJsonWithin(response, URL_READ, 10 * 1024)).rejects.toBeInstanceOf(
            ResponseTooLargeError
        );
        expect(state.pulls).toBeLessThanOrEqual(12);
    });

    it("un `Content-Length` au-dessus du plafond est refusé sans rien lire", async () => {
        const { body, state } = endlessBody(new Uint8Array(1024), 500);
        const response = new Response(body, { headers: { "Content-Length": "999999" } });

        await expect(readTextWithin(response, URL_READ, 10 * 1024)).rejects.toBeInstanceOf(
            ResponseTooLargeError
        );
        expect(state.pulls).toBeLessThanOrEqual(1);
        expect(state.cancelled).toBe(true);
    });

    it("le message dit le plafond et l'adresse, sans sa requête ni ses identifiants", async () => {
        const { body } = endlessBody(new Uint8Array(1024), 500);

        const failure = (await readTextWithin(
            new Response(body),
            "https://user:pass@data.example/items.json?token=secret",
            2048
        ).catch((error: unknown) => error)) as ResponseTooLargeError;

        expect(failure.message).toContain("2048");
        expect(failure.message).toContain("https://data.example/items.json");
        expect(failure.message).not.toContain("secret");
        expect(failure.message).not.toContain("pass");
        expect(failure.url).toBe("https://data.example/items.json");
    });

    it("sans corps lisible en flux, la lecture reste celle de la réponse", async () => {
        const json = vi.fn(async () => ({ ok: 1 }));
        const text = vi.fn(async () => "plain");

        await expect(readJsonWithin({ json } as unknown as Response, URL_READ)).resolves.toEqual({
            ok: 1,
        });
        await expect(readTextWithin({ text } as unknown as Response, URL_READ)).resolves.toBe(
            "plain"
        );
    });

    it("un JSON illisible rejette, comme `response.json()` le faisait", async () => {
        await expect(readJsonWithin(new Response("{nope"), URL_READ, 1024)).rejects.toBeInstanceOf(
            SyntaxError
        );
    });

    it.each([0, -5, Number.NaN, Infinity])(
        "🛑 un plafond qui n'en est pas un (%s) revient au défaut de 50 Mo : il ne s'éteint pas",
        async (maxBytes) => {
            expect(DEFAULT_MAX_RESPONSE_BYTES).toBe(50 * 1024 * 1024);
            const { body, state } = endlessBody(new Uint8Array(1024 * 1024), 70);

            const failure = await readTextWithin(new Response(body), URL_READ, maxBytes).catch(
                (error: unknown) => error
            );

            expect(failure).toMatchObject({
                name: "ResponseTooLargeError",
                limit: DEFAULT_MAX_RESPONSE_BYTES,
            });
            expect(state.pulls).toBeLessThanOrEqual(52);
        }
    );
});
