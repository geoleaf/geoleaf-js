import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LaunchError, startServer } from "../index.js";
import { tempRoot } from "./helpers.js";

describe("startServer", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => ({ root, cleanup } = await tempRoot()));
    afterEach(() => cleanup());

    it("serves over HTTP the tools the launch kept, to a client holding the token", async () => {
        const token = "a-token-the-client-config-holds-0123456789";
        vi.stubEnv("GEOLEAF_MCP_TOKEN", token);
        const said: string[] = [];
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
            said.push(String(chunk));
            return true;
        });
        const server = await startServer([
            "--root",
            root,
            "--http",
            "0",
            "--tools",
            "describe_params,validate_profile",
        ]);
        try {
            expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
            expect(said.join("")).not.toContain(token);
            const client = new Client({ name: "t", version: "0" });
            await client.connect(
                new StreamableHTTPClientTransport(new URL(server.url ?? ""), {
                    requestInit: { headers: { authorization: `Bearer ${token}` } },
                })
            );
            expect((await client.listTools()).tools.map((t) => t.name)).toEqual([
                "describe_params",
                "validate_profile",
            ]);
            await client.close();
        } finally {
            await server.close();
            vi.unstubAllEnvs();
            vi.restoreAllMocks();
        }
    });

    it("refuses a launch it cannot honour", async () => {
        await expect(startServer(["--root", root, "--tools", "nope"])).rejects.toBeInstanceOf(
            LaunchError
        );
    });
});
