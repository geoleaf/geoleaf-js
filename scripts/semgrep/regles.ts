// Test cases of regles.yml, replayed by `semgrep --test` — never compiled, never linted.
// Bindings are `_`-prefixed: they exist to be matched, never read,
// and the rules bind names through metavariables, so the prefix changes no verdict.
// ruleid: json-cast
const _profile = JSON.parse(text) as Profile;
// ok: json-cast
const _raw = JSON.parse(text) as unknown;
async function _load(response: Response): Promise<void> {
  // ruleid: json-cast
  const _data = (await response.json()) as Layer[];
}
// ruleid: message-without-origin
window.addEventListener("message", (event) => { run(event.data); });
// ok: message-without-origin
window.addEventListener("message", (event) => { if (event.origin !== ORIGIN) return; run(event.data); });
// ruleid: unvalidated-json-input
const _settings: Settings = JSON.parse(text);
// ok: unvalidated-json-input
const _checked: unknown = JSON.parse(text);
// ok: json-cast
const _copy = JSON.parse(JSON.stringify(value)) as Value;
// ruleid: json-cast
const _later = JSON.parse(text) as unknown as Profile;
// ruleid: shell-command
import { execSync } from "node:child_process";
// ok: shell-command
import { execFileSync } from "node:child_process";
// ruleid: shell-command
spawn("ls", [], { shell: true });
// ruleid: message-without-origin
self.onmessage = (event) => { run(event.data); };
// ok: json-cast
const _value = JSON.parse(text) as JsonValue;
