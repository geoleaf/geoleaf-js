"use strict";
/**
 * The two servers the recipe probes run, by digest: a tag moves, and a probe that read another
 * server than the one its last measure was made on compares nothing. The readable tag stays for
 * whoever raises it: `docker buildx imagetools inspect <tag>` prints the new digest.
 */

/** @type {{ readonly nginx: string, readonly apache: string }} */
const PROBE_IMAGES = {
    nginx: "nginx:alpine@sha256:62ff2089abf5a9ed33bd232895bef5e22f7bb4b200675cec49a5ebc48e3d4ac8",
    apache: "httpd:2.4@sha256:eef26a140e2817b6d9fa9b9eba883eb79b5a40032ca988503c8f7e40f90d0959",
};

module.exports = { PROBE_IMAGES };
