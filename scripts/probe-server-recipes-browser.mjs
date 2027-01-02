#!/usr/bin/env node
/**
 * The two deliverables opened in a real browser, each behind each of its own two recipes.
 *
 * `probe-server-recipes.cjs` reads on the wire what a recipe makes a server send. It cannot say
 * that a page LIVES under what is sent: a content policy also binds the workers and the service
 * worker, a header kept in a cached answer comes back offline, a frame is refused by a browser and
 * by nobody else. This script opens the application (`deploy-full`) and a site exported by the MCP
 * server, over HTTPS, under nginx configured by the folder's `nginx.conf.example` and under Apache
 * reading its `.htaccess`, at the root of the host and under a path.
 *
 * For each of the eight:
 *
 *   PSB-01  the application, asked in plain HTTP, is redirected to HTTPS ;
 *   PSB-02  the map starts and the engine's worker draws features ;
 *   PSB-03  the console holds no refusal of the content policy and no page error ;
 *   PSB-04  every answer carries every security header, `.mjs` is typed as JavaScript, and a file
 *           with a `.gz` twin arrives compressed ;
 *   PSB-05  the application's service worker takes the page and fills its caches ; then the server
 *           is STOPPED, and the map starts again and draws. An exported site ships no service
 *           worker: the script checks that there is none, and does not reopen it ;
 *   PSB-06  another site can neither frame the page, nor load its files by a tag, nor keep a hold
 *           on its window ; the same site can do the first two.
 *
 * ⚠️ The server is stopped, the network is not "set offline": that emulation does not reach a
 * service worker, and a reload under it can be answered by the server one believes gone.
 *
 * Not a gate: it needs a Docker daemon, a browser, and the public services the profiles name. It
 * is played when a recipe or a policy changes, and before a deliverable leaves. Without Docker it
 * FAILS. Its containers are named `geoleaf-recette-…`, listen on the loopback address only, on a
 * free port, read the folders without writing, and are removed at the end.
 *
 * Usage:  node scripts/probe-server-recipes-browser.mjs [--only <text>]
 *         after `npm run build:deploy` and a build of `@geoleaf/mcp`.
 *         --only keeps the runs whose name holds the text: `apache`, `site`, `nginx-app-root`…
 * Exit:   0 = every check passed · 1 = at least one failed
 */

import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { request as httpsRequest } from "node:https";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";

import { chromium } from "@playwright/test";

import { SOFTWARE_GL_ARGS } from "../e2e/helpers/launch-options.ts";

const require = createRequire(import.meta.url);
const { SECURITY_HEADER_TOKENS } = require("./lib/server-contract.cjs");
const { PROBE_IMAGES: IMAGES } = require("./lib/probe-images.cjs");
const registry = require("./lib/packages.cjs");

const ROOT = resolve(import.meta.dirname, "..");
const APP = join(ROOT, "deploy", "deploy-full");
/** The shipped profile the site is exported from: linked and embedded layers, FlatGeobuf, CSV. */
const SITE_PROFILE = "guyane";
/** Its layers whose licence is open and not written as one name of the server's list. */
const SITE_CONFIRMED = ["tortues"];

const HOST = "carte.example";
const OTHER = "autre.example";
const SUBPATH = "cartes/vacances/";

const onlyAt = process.argv.indexOf("--only");
const ONLY = onlyAt > 0 ? (process.argv[onlyAt + 1] ?? "") : "";

/** @type {string[]} */
const failures = [];
/** @param {string} name @param {boolean} ok @param {string} [detail] */
function check(name, ok, detail = "") {
    if (!ok) failures.push(name);
    console.log(`${ok ? "  ✓" : "  ✗"} ${name}${detail === "" ? "" : ` — ${detail}`}`);
}

/** @param {string[]} args */
const docker = (...args) =>
    execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

// ── The two folders ──────────────────────────────────────────────────────────

/** Exports a shipped profile as a site, by the server's own tool. @param {string} work */
async function exportSite(work) {
    const mcp = registry.byName("@geoleaf/mcp");
    if (mcp === undefined) throw new Error("@geoleaf/mcp is not in the workspace registry");
    const root = join(work, "mcp");
    mkdirSync(root);
    cpSync(join(ROOT, "profiles", SITE_PROFILE), join(root, SITE_PROFILE), { recursive: true });
    const server = spawn(
        process.execPath,
        [join(mcp.absDir, "bin", "geoleaf-mcp.js"), "--root", root],
        { stdio: ["pipe", "pipe", "inherit"] }
    );
    const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]();
    /** @param {Record<string, unknown>} message */
    const send = (message) =>
        server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    /** @param {number} id @param {string} method @param {Record<string, unknown>} params */
    const ask = async (id, method, params) => {
        send({ id, method, params });
        for (;;) {
            const { value, done } = await lines.next();
            if (done) throw new Error("the MCP server stopped before it answered");
            const message = JSON.parse(value);
            if (message.id === id) return message.result;
        }
    };
    try {
        await ask(1, "initialize", {
            protocolVersion: "2025-06-18",
            capabilities: {},
            clientInfo: { name: "probe", version: "1" },
        });
        send({ method: "notifications/initialized" });
        const result = await ask(2, "tools/call", {
            name: "export_profile",
            arguments: {
                profile: SITE_PROFILE,
                site: true,
                offline: {},
                licenceConfirmed: SITE_CONFIRMED,
            },
        });
        const folder = join(root, "_export", SITE_PROFILE);
        if (!existsSync(join(folder, "index.html"))) {
            throw new Error(
                `export_profile wrote no site: ${JSON.stringify(result).slice(0, 600)}`
            );
        }
        return folder;
    } finally {
        server.kill();
    }
}

// ── The two servers ──────────────────────────────────────────────────────────

/**
 * The folder's nginx recipe with what an integrator fills in — host, folder, certificate — and
 * nothing else. Throws when a blank of the recipe was left unfilled.
 *
 * @param {string} folder @param {string} root
 */
function nginxConf(folder, root) {
    const certificate =
        "ssl_certificate /etc/probe/cert.pem;\n    ssl_certificate_key /etc/probe/key.pem;";
    const recipe = readFileSync(join(folder, "nginx.conf.example"), "utf8");
    const conf = recipe
        .replace(/server_name\s+(?:VOTRE-HOTE|YOUR-HOST);/g, `server_name ${HOST};`)
        .replace(/^(\s*root)\s+.*;$/m, `$1 ${root};`)
        .replace(/^\s*ssl_certificate_key\s+.*;$/m, "")
        .replace(/^\s*(?:# )?ssl_certificate\s+.*;$/m, `    ${certificate}`);
    for (const blank of ["/chemin/", "server_name VOTRE", "server_name YOUR", "YOUR-FOLDER"]) {
        if (conf.includes(blank)) throw new Error(`the nginx recipe changed shape: \`${blank}\``);
    }
    if (!/^\s*ssl_certificate \/etc\/probe/m.test(conf)) {
        throw new Error("the nginx recipe has no line for a certificate any more");
    }
    return conf;
}

/** What Apache is given: TLS, and the two things the folder's notes ask a host to turn on. */
const APACHE_START = (/** @type {string} */ root) =>
    "sed -i -e 's/^#\\(LoadModule \\(rewrite\\|ssl\\)_module\\)/\\1/' conf/httpd.conf && " +
    `printf '%s\\n' 'ServerName ${HOST}' 'Listen 443' 'DocumentRoot ${root}' ` +
    `'<Directory ${root}>' 'AllowOverride All' 'Require all granted' '</Directory>' ` +
    "'<VirtualHost *:443>' 'SSLEngine on' 'SSLCertificateFile /etc/probe/cert.pem' " +
    "'SSLCertificateKeyFile /etc/probe/key.pem' '</VirtualHost>' >> conf/httpd.conf && " +
    "httpd-foreground";

/**
 * Does a server answer on a published port? Its certificate is this script's own.
 *
 * @param {string} port @returns {Promise<boolean>}
 */
const answers = (port) =>
    new Promise((done) => {
        const options = { host: "127.0.0.1", port, method: "HEAD", rejectUnauthorized: false };
        const request = httpsRequest(options, () => done(true));
        request.on("error", () => done(false));
        request.end();
    });

/**
 * Starts one server on one folder.
 *
 * @param {"nginx" | "apache"} server @param {string} name @param {string} folder
 * @param {string} base `""` or a path ending with `/`. @param {string} work
 */
async function serve(server, name, folder, base, work) {
    const root = "/srv/site";
    const mounts = [
        "-v",
        `${folder}:${root}/${base}:ro`,
        "-v",
        `${join(work, "tls")}:/etc/probe:ro`,
    ];
    /** @type {string[]} */
    let command = [];
    if (server === "nginx") {
        const conf = join(work, `${name}.conf`);
        writeFileSync(conf, nginxConf(folder, root), "utf8");
        mounts.push("-v", `${conf}:/etc/nginx/conf.d/default.conf:ro`);
    } else command = ["sh", "-c", APACHE_START(root)];
    const publish = ["-p", "127.0.0.1::80", "-p", "127.0.0.1::443"];
    docker("run", "-d", "--name", name, ...publish, ...mounts, IMAGES[server], ...command);
    // A server that refuses its configuration is gone by now, and its log says why.
    await new Promise((done) => setTimeout(done, 1000));
    if (docker("inspect", "-f", "{{.State.Running}}", name) !== "true") {
        const log = spawnSync("docker", ["logs", "--tail", "3", name], { encoding: "utf8" });
        throw new Error(`the server does not start: ${log.stderr}${log.stdout}`.trim());
    }
    const port = (/** @type {number} */ inside) =>
        docker("port", name, String(inside)).split("\n")[0].split(":").pop() ?? "";
    const ports = { http: port(80), https: port(443) };
    for (let attempt = 0; attempt < 50; attempt++) {
        if (await answers(ports.https)) return ports;
        await new Promise((done) => setTimeout(done, 200));
    }
    throw new Error("the server does not answer over HTTPS");
}

// ── The checks ───────────────────────────────────────────────────────────────

/** How many features the engine draws: zero until its worker has decoded some. */
const drawnFeatures = () => {
    const map = Reflect.get(window, "GeoLeaf")?.Core?.getMap?.()?.getNativeMap?.();
    return map ? map.queryRenderedFeatures().length : 0;
};

/** @param {import("@playwright/test").Page} page */
const draws = (page) =>
    page.waitForFunction(drawnFeatures, null, { timeout: 60_000, polling: 500 }).then(
        async () => page.evaluate(drawnFeatures),
        () => 0
    );

/**
 * Listens to a page: the policy's refusals, the page's errors, and each answer of the host.
 *
 * @param {import("@playwright/test").Page} page
 */
function listen(page) {
    /** @type {string[]} */
    const refusals = [];
    /** @type {string[]} */
    const errors = [];
    /** @type {import("@playwright/test").Response[]} */
    const received = [];
    page.on("console", (message) => {
        if (/Content[- ]Security[- ]Policy|violates|Refused to/i.test(message.text())) {
            refusals.push(message.text().slice(0, 300));
        }
    });
    page.on("pageerror", (error) => errors.push(String(error).slice(0, 300)));
    page.on("response", (response) => {
        // Over HTTPS: the redirection itself is a bare answer, and carries nothing to protect.
        const { protocol, host } = new URL(response.url());
        if (protocol === "https:" && host === HOST && !response.fromServiceWorker())
            received.push(response);
    });
    return { refusals, errors, received };
}

/**
 * PSB-04 — what arrived, answer by answer.
 *
 * @param {string} name @param {string} folder @param {string} base
 * @param {import("@playwright/test").Response[]} received
 */
async function checkAnswers(name, folder, base, received) {
    /** @type {string[]} */
    const defects = [];
    let modules = 0;
    let compressed = 0;
    for (const answer of received) {
        const path = decodeURIComponent(new URL(answer.url()).pathname);
        const file = path.startsWith(`/${base}`) ? path.slice(base.length + 1) : path;
        const headers = await answer.allHeaders();
        for (const { name: header, value } of SECURITY_HEADER_TOKENS) {
            if (!(headers[header.toLowerCase()] ?? "").includes(value)) {
                defects.push(`${file} : ${header} absent`);
            }
        }
        if (answer.status() >= 400) defects.push(`${file} : ${answer.status()}`);
        if (file.endsWith(".mjs")) {
            modules++;
            if (!/^text\/javascript\b/.test(headers["content-type"] ?? "")) {
                defects.push(`${file} : ${headers["content-type"]}`);
            }
        }
        if (existsSync(join(folder, `${file || "index.html"}.gz`)) && answer.status() === 200) {
            compressed++;
            if (headers["content-encoding"] !== "gzip") defects.push(`${file} : non compressé`);
        }
    }
    check(
        `${name} PSB-04 headers, module type, compressed twins`,
        defects.length === 0 && modules > 0,
        defects.length > 0
            ? `${defects.length} : ${defects.slice(0, 6).join(" ; ")}`
            : `${received.length} answers, ${modules} modules, ${compressed} twins`
    );
}

/**
 * PSB-05 — the service worker takes the page; the server stops; the map starts again.
 *
 * @param {string} name @param {import("@playwright/test").Page} page @param {string[]} refusals
 * @param {string} port The published port that must fall silent.
 */
async function checkOffline(name, page, refusals, port) {
    const taken = await page
        .waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
            timeout: 45_000,
        })
        .then(
            () => true,
            () => false
        );
    // A profile is data: it enters the cache as the controlled page asks for it, not before.
    await page.reload();
    const online = await draws(page);
    await page.waitForTimeout(3000);
    const cached = await page.evaluate(async () => {
        let entries = 0;
        for (const key of await caches.keys()) {
            entries += (await (await caches.open(key)).keys()).length;
        }
        return entries;
    });
    check(`${name} PSB-05 the service worker takes the page`, taken, `${cached} cached files`);
    docker("stop", "-t", "1", name);
    const gone = !(await answers(port));
    const reopened = await page.reload().then(
        (response) => response?.fromServiceWorker() === true,
        () => false
    );
    const offline = reopened ? await draws(page) : 0;
    check(
        `${name} PSB-05 server stopped, the map starts again`,
        gone && reopened && offline > 0,
        `${online} features online, ${offline} offline`
    );
    check(`${name} PSB-03 no policy refusal, offline included`, refusals.length === 0);
}

/**
 * PSB-06 — who may frame the page, load its files by a tag, keep a hold on its window.
 *
 * @param {string} name @param {import("@playwright/test").Browser} browser @param {string} base
 * @param {string} style A style sheet of the folder, asked for by a tag.
 */
async function checkNeighbours(name, browser, base, style) {
    const context = await browser.newContext({ serviceWorkers: "block" });
    const target = `https://${HOST}/${base}`;
    await context.route(/\/__probe$/, (route) =>
        route.fulfill({
            contentType: "text/html",
            body: `<!doctype html><title>x</title><iframe src="${target}"></iframe>`,
        })
    );
    /** @param {string} from */
    const from = async (from) => {
        const page = await context.newPage();
        /** @type {string[]} */
        const reasons = [];
        page.on("console", (m) => m.type() === "error" && reasons.push(m.text()));
        page.on("requestfailed", (r) => reasons.push(r.failure()?.errorText ?? ""));
        await page.goto(`https://${from}/__probe`);
        await page.waitForTimeout(1500);
        const inner = page.frames().find((frame) => frame !== page.mainFrame());
        const framed = (await inner?.evaluate(() => document.title).catch(() => "")) ?? "";
        const loaded = await page.evaluate(
            (href) =>
                new Promise((done) => {
                    const link = document.createElement("link");
                    link.rel = "stylesheet";
                    link.href = href;
                    link.onload = () => done(true);
                    link.onerror = () => done(false);
                    document.head.append(link);
                }),
            target + style
        );
        const [popup] = await Promise.all([
            page.waitForEvent("popup"),
            page.evaluate((href) => void window.open(href), target),
        ]);
        await popup.waitForLoadState("domcontentloaded");
        const held = await popup.evaluate(() => window.opener !== null);
        await popup.close();
        await page.close();
        return { framed: framed !== "", loaded, held, reasons };
    };
    const other = await from(OTHER);
    const same = await from(HOST);
    check(
        `${name} PSB-06 another site: no frame, no file, no window`,
        !other.framed && !other.loaded && !other.held,
        JSON.stringify(other)
    );
    // Refused by the headers, not by the browser's own rules on loopback addresses.
    check(
        `${name} PSB-06 and the headers are why`,
        other.reasons.some((r) => /frame-ancestors|X-Frame-Options/i.test(r)) &&
            other.reasons.some((r) => r.includes("NotSameOrigin")),
        other.reasons.join(" ; ")
    );
    check(
        `${name} PSB-06 the same site: a frame and its files`,
        same.framed && same.loaded === true,
        JSON.stringify(same)
    );
    await context.close();
}

/**
 * One server, one folder, one place.
 *
 * @param {"nginx" | "apache"} server @param {"app" | "site"} kind @param {string} folder
 * @param {string} base @param {string} work
 */
async function probe(server, kind, folder, base, work) {
    const name = `geoleaf-recette-${server}-${kind}-${base === "" ? "root" : "path"}`;
    if (!name.includes(ONLY)) return;
    console.log(`\n${name}`);
    /** @type {import("@playwright/test").Browser | undefined} */
    let browser;
    try {
        const ports = await serve(server, name, folder, base, work);
        const rules = [HOST, OTHER].flatMap((host) => [
            `MAP ${host}:443 127.0.0.1:${ports.https}`,
            `MAP ${host}:80 127.0.0.1:${ports.http}`,
        ]);
        browser = await chromium.launch({
            args: [
                ...SOFTWARE_GL_ARGS,
                // A service worker is refused under a certificate the browser does not know.
                "--ignore-certificate-errors",
                // The servers listen on the loopback address, which the browser itself forbids to
                // another site: it would refuse the frame before reading a single header.
                "--disable-features=LocalNetworkAccessChecks",
                `--host-resolver-rules=${rules.join(",")}`,
            ],
        });
        const style = kind === "app" ? "dist/geoleaf-main.min.css" : "site.css";
        await checkNeighbours(name, browser, base, style);
        const context = await browser.newContext({ ignoreHTTPSErrors: true });
        const page = await context.newPage();
        const { refusals, errors, received } = listen(page);
        // The application's recipes redirect; an exported site leaves plain HTTP to its host.
        const scheme = kind === "app" ? "http" : "https";
        await page.goto(`${scheme}://${HOST}/${base}`);
        if (kind === "app") {
            check(`${name} PSB-01 plain HTTP is redirected`, page.url().startsWith("https://"));
        }
        const drawn = await draws(page);
        check(`${name} PSB-02 the map starts and draws`, drawn > 0, `${drawn} features`);
        await page.waitForTimeout(3000);
        check(
            `${name} PSB-03 no policy refusal, no page error`,
            refusals.length + errors.length === 0,
            [...refusals, ...errors].slice(0, 4).join(" ; ")
        );
        await checkAnswers(name, folder, base, received.slice());
        if (kind === "app") await checkOffline(name, page, refusals, ports.https);
        else {
            const workers = await page.evaluate(
                async () => (await navigator.serviceWorker.getRegistrations()).length
            );
            check(`${name} PSB-05 a site ships no service worker`, workers === 0);
        }
    } catch (error) {
        // One recipe that stops its server must not keep the others from being read.
        check(`${name} played to the end`, false, String(error));
    } finally {
        await browser?.close();
        docker("rm", "-f", name);
    }
}

async function main() {
    if (!existsSync(join(APP, "nginx.conf.example"))) {
        throw new Error("deploy/deploy-full/ holds no recipe — run `npm run build:deploy` first");
    }
    docker("version", "--format", "{{.Server.Version}}");
    const work = mkdtempSync(join(tmpdir(), "geoleaf-recipes-browser-"));
    try {
        const tls = join(work, "tls");
        mkdirSync(tls);
        execFileSync(
            "openssl",
            `req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=${HOST} -keyout ${join(tls, "key.pem")} -out ${join(tls, "cert.pem")}`.split(
                " "
            ),
            { stdio: "ignore" }
        );
        const site = await exportSite(work);
        for (const server of /** @type {const} */ (["nginx", "apache"])) {
            for (const base of ["", SUBPATH]) {
                await probe(server, "app", APP, base, work);
                await probe(server, "site", site, base, work);
            }
        }
    } finally {
        rmSync(work, { recursive: true, force: true });
    }
    console.log(
        failures.length === 0
            ? "\n✅ every check passed"
            : `\n❌ ${failures.length} check(s) failed :\n  ${failures.join("\n  ")}`
    );
    process.exitCode = failures.length === 0 ? 0 : 1;
}

await main();
