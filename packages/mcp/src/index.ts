/*!
 * @geoleaf/mcp — GeoLeaf MCP server
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The GeoLeaf MCP server: tools that let an AI client describe, write, validate and export a
 * GeoLeaf profile, inside one folder chosen at launch. A client launches the `geoleaf-mcp`
 * command; {@link startServer} is the same thing for a program that embeds the server.
 */

import { fileURLToPath } from "node:url";

import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { parseLaunchArgs } from "./launch-args.js";
import { guardedFetcher } from "./net/guarded-fetch.js";
import { Preview } from "./preview/preview.js";
import { createServerFactory, selectTools } from "./server.js";
import { ALL_TOOLS } from "./tools/registry.js";
import { serveLocalHttp } from "./local-http.js";

export {
    LaunchError,
    parseLaunchArgs,
    type LaunchArgs,
    type TransportChoice,
} from "./launch-args.js";

/** The version of this package, set at build. */
export const VERSION: string = "__GEOLEAF_VERSION__";

/** A started server. */
export interface RunningServer {
    /** The HTTP endpoint's URL, or `null` under stdio. */
    readonly url: string | null;
    /** Stops the server. */
    close(): Promise<void>;
}

/**
 * Starts the server as the command line asks.
 *
 * @param argv - The arguments after the command name, as `geoleaf-mcp` takes them.
 * @returns The running server. Rejects with a {@link LaunchError} when the arguments are refused
 *   (see {@link parseLaunchArgs}), or when `--tools` names an unknown tool.
 *
 * Under `--http`, every request must carry `Authorization: Bearer <token>`. The token is read from
 * the `GEOLEAF_MCP_TOKEN` environment variable (32 characters at least); without it, one is drawn
 * for the run and written once to standard error, never returned: a program that starts the server
 * and talks to it sets the variable itself.
 * @example
 * ```ts
 * import { randomBytes } from "node:crypto";
 * import { startServer } from "@geoleaf/mcp";
 *
 * process.env.GEOLEAF_MCP_TOKEN = randomBytes(32).toString("base64url");
 * const server = await startServer(["--root", "./profiles", "--http", "0"]);
 * console.log(server.url); // http://127.0.0.1:<port>/mcp, behind the token set above
 * await server.close();
 * ```
 */
export async function startServer(argv: readonly string[]): Promise<RunningServer> {
    const args = parseLaunchArgs(argv);
    const tools = selectTools(ALL_TOOLS, args.tools);
    // One preview for the process, whatever the transport: its page server starts only when a
    // profile is first shown.
    const preview = new Preview(args.root);
    const factory = createServerFactory(
        { name: "geoleaf-mcp", version: VERSION },
        tools,
        {
            root: args.root,
            fetch: guardedFetcher(undefined, undefined, { userAgent: `geoleaf-mcp/${VERSION}` }),
            preview,
        },
        // The build copies the documents next to the bundle, wherever npm installed it.
        fileURLToPath(new URL("./resources/", import.meta.url))
    );
    if (args.transport.kind === "http") {
        const endpoint = await serveLocalHttp(factory, args.transport.port);
        return {
            url: endpoint.url,
            close: async () => {
                await endpoint.close();
                await preview.close();
            },
        };
    }
    const handle = serveStdio(factory);
    // The stdio transport closes itself when the client closes its end, and the process then
    // exits — unless a handle keeps it alive. The preview's server and the page's open stream
    // would: they stop with the client.
    const stopPreview = (): void => void preview.close();
    process.stdin.once("end", stopPreview);
    process.stdin.once("close", stopPreview);
    return {
        url: null,
        close: async () => {
            await handle.close();
            await preview.close();
        },
    };
}
