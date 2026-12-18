/*!
 * @geoleaf/mcp — the command a client launches
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * `geoleaf-mcp --root <folder> [--http [port]] [--tools name,name…]`
 *
 * Under stdio, standard output IS the protocol: everything the server says to a person goes to
 * standard error. Under `--http`, the endpoint announces itself there once, with the bearer token
 * a client needs when it drew one (`local-http.ts`); nothing here writes the token again.
 */

import { LaunchError, USAGE } from "./launch-args.js";
import { startServer } from "./index.js";

try {
    const running = await startServer(process.argv.slice(2));
    const stop = (): void => void running.close().then(() => process.exit(0));
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
} catch (err) {
    if (err instanceof LaunchError) {
        process.stderr.write(`geoleaf-mcp: ${err.message}\n${USAGE}\n`);
        process.exit(2);
    }
    throw err;
}
