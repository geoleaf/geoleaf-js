"use strict";
/**
 * Name of the folder of `deploy/` that holds the compiled bench profile, one directory per
 * variant. It is not a variant: nothing in it is delivered, and the gates that walk `deploy/`
 * leave it out by this name.
 */
const BENCH_DIR = "bench";

module.exports = { BENCH_DIR };
