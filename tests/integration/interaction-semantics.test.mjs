import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);
const root = path.resolve(new URL("../..", import.meta.url).pathname);

async function serve(t, document) {
  const server = createServer((request, response) => {
    if (request.url === "/robots.txt") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("User-agent: web-clone-skill\nAllow: /\n");
      return;
    }
    response.writeHead(200, { "content-type": "text/html" });
    response.end(document);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

async function probe(url, out, { maxHovers = 0, maxClicks = 1, type = "click", action = () => true } = {}) {
  await execFile(process.execPath, ["scripts/interaction-probe.mjs", "--url", url, "--out", out, "--label", "state", "--max-hovers", String(maxHovers), "--max-clicks", String(maxClicks), "--wait", "0"], { cwd: root });
  const result = JSON.parse(await readFile(path.join(out, "state-interactions.json"), "utf8"));
  return result.actions.find((item) => item.type === type && action(item)).observable;
}

test("probe semantic state ignores decorative DOM but detects interactive state changes", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-semantic-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const normal = (extra, handler) => `<!doctype html><body>${extra}<button id="menu" aria-expanded="false">Menu</button><nav id="panel" role="menu" hidden style="position:fixed;top:40px;left:0;background:white">Panel</nav><script>${handler}</script></body>`;
  const open = "menu.onclick=()=>{menu.setAttribute('aria-expanded','true');panel.hidden=false}";
  const original = await serve(t, normal("", open));
  const decorated = await serve(t, normal("<div class=brand><i data-track=hero></i><strong>Different copy</strong></div>", open));
  const closed = await serve(t, normal("<div><em>Decoration</em></div>", "menu.onclick=()=>{}"));
  const transparent = await serve(t, normal("", "menu.onclick=()=>{menu.setAttribute('aria-expanded','true');panel.hidden=false;panel.style.opacity='0'}"));
  const [source, clone, different, invisible] = await Promise.all([
    probe(original, path.join(workspace, "source")), probe(decorated, path.join(workspace, "clone")), probe(closed, path.join(workspace, "different")),
    probe(transparent, path.join(workspace, "transparent")),
  ]);

  assert.equal(source.semanticHash, clone.semanticHash);
  assert.notEqual(source.semanticHash, different.semanticHash);
  assert.notEqual(source.semanticHash, invisible.semanticHash);
});

test("probe semantic state binds post-action state to the acted control identity", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-control-key-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const source = await serve(t, `<!doctype html><body>
    <button aria-expanded="false">Source trigger</button><button aria-expanded="false">Source other</button>
    <script>document.querySelectorAll('button')[0].onclick=event=>event.currentTarget.setAttribute('aria-expanded','true')</script>
  </body>`);
  const wrongTarget = await serve(t, `<!doctype html><body>
    <button aria-expanded="false">Clone other</button><button aria-expanded="false">Clone trigger</button>
    <script>document.querySelectorAll('button')[0].onclick=()=>document.querySelectorAll('button')[1].setAttribute('aria-expanded','true')</script>
  </body>`);
  const [expected, actual] = await Promise.all([
    probe(source, path.join(workspace, "source")),
    probe(wrongTarget, path.join(workspace, "wrong-target")),
  ]);

  assert.equal(expected.semanticState.actedTarget.actionKey, "click:button:none:none");
  assert.equal(expected.semanticState.actedTarget.state.attributes["aria-expanded"], "true");
  assert.notEqual(expected.semanticHash, actual.semanticHash);
});

test("probe semantic delta ignores an unrelated interactive control before the acted button", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-action-delta-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const page = (prefix) => `<!doctype html><body>${prefix}<button aria-expanded="false">Menu</button><script>document.querySelector('button').onclick=event=>event.currentTarget.setAttribute('aria-expanded','true')</script></body>`;
  const original = await serve(t, page(""));
  const decorated = await serve(t, page("<a href=\"#decoration\">Decorative link</a>"));
  const selectMenu = (item) => item.meta?.tag === "button";
  const [source, clone] = await Promise.all([
    probe(original, path.join(workspace, "source"), { maxClicks: 2, action: selectMenu }),
    probe(decorated, path.join(workspace, "clone"), { maxClicks: 2, action: selectMenu }),
  ]);
  assert.equal(source.semanticHash, clone.semanticHash);
});

test("probe semantic delta records the action type for hovered controls", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-hover-action-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const origin = await serve(t, "<!doctype html><body><button>Menu</button></body>");
  const hover = await probe(origin, path.join(workspace, "hover"), { maxHovers: 1, maxClicks: 0, type: "hover" });
  assert.equal(hover.semanticState.actedTarget.actionKey, "hover:button:none:none");
});

test("probe semantic delta binds an acted target to its controlled overlay", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-overlay-binding-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const source = await serve(t, `<!doctype html><body>
    <button aria-controls="first" aria-expanded="false">Open</button><dialog id="first">First</dialog><dialog id="second">Second</dialog>
    <script>document.querySelector('button').onclick=()=>first.showModal()</script></body>`);
  const wrongOverlay = await serve(t, `<!doctype html><body>
    <button aria-controls="first" aria-expanded="false">Open</button><dialog id="first">First</dialog><dialog id="second">Second</dialog>
    <script>document.querySelector('button').onclick=()=>second.showModal()</script></body>`);
  const [expected, actual] = await Promise.all([
    probe(source, path.join(workspace, "source")),
    probe(wrongOverlay, path.join(workspace, "wrong")),
  ]);
  assert.equal(expected.semanticState.overlays[0].binding, "controlled-overlay");
  assert.notEqual(expected.semanticHash, actual.semanticHash);
});

test("controlled overlay transitions ignore ids and decorative dialogs but retain close and wrong-target deltas", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-overlay-transition-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const open = (id, extra = "") => `<!doctype html><body>${extra}<button aria-controls="${id}">Open</button><dialog id="${id}">Panel</dialog><script>document.querySelector('button').onclick=()=>document.getElementById('${id}').showModal()</script></body>`;
  const source = await serve(t, open("source-panel"));
  const equivalent = await serve(t, open("clone-panel", "<dialog>Decorative</dialog>"));
  const close = await serve(t, "<!doctype html><body><button aria-controls=panel>Close</button><dialog id=panel open>Panel</dialog><script>document.querySelector('button').onclick=()=>panel.remove()</script></body>");
  const unchanged = await serve(t, "<!doctype html><body><button aria-controls=panel>Close</button><dialog id=panel open>Panel</dialog><script>document.querySelector('button').onclick=()=>{}</script></body>");
  const [expected, same, removed, stable] = await Promise.all([
    probe(source, path.join(workspace, "source")), probe(equivalent, path.join(workspace, "equivalent")),
    probe(close, path.join(workspace, "removed")), probe(unchanged, path.join(workspace, "stable")),
  ]);
  assert.equal(expected.semanticHash, same.semanticHash);
  assert.equal(expected.semanticState.overlays[0].binding, "controlled-overlay");
  assert.equal(removed.semanticState.overlays[0].removed, true);
  assert.notEqual(removed.semanticHash, stable.semanticHash);
});

test("unbound same-kind overlay changes are ambiguous while a single overlay is comparable", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-unbound-overlay-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const ambiguous = await serve(t, "<!doctype html><body><button>Open</button><dialog id=a>A</dialog><dialog id=b>B</dialog><script>document.querySelector('button').onclick=()=>a.showModal()</script></body>");
  const single = await serve(t, "<!doctype html><body><button>Open</button><dialog id=a>A</dialog><script>document.querySelector('button').onclick=()=>a.showModal()</script></body>");
  const [multiple, one] = await Promise.all([probe(ambiguous, path.join(workspace, "multiple")), probe(single, path.join(workspace, "single"))]);
  assert.equal(multiple.ambiguous, true);
  assert.match(multiple.ambiguityReason, /Multiple unbound dialog/i);
  assert.equal(one.ambiguous, false);
  assert.equal(one.semanticState.overlays[0].binding, "single-unbound:dialog");
});

test("id-less overlays are not controlled by an empty aria-controls value", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "web-clone-idless-overlay-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const multiple = await serve(t, "<!doctype html><body><button>Open</button><dialog>One</dialog><dialog>Two</dialog><script>document.querySelector('button').onclick=()=>document.querySelectorAll('dialog').forEach(dialog=>dialog.showModal())</script></body>");
  const observable = await probe(multiple, path.join(workspace, "multiple"));

  assert.equal(observable.ambiguous, true);
  assert.match(observable.ambiguityReason, /Multiple unbound dialog/i);
  assert.equal(observable.semanticState.overlays.some((overlay) => overlay.binding === "controlled-overlay"), false);
});
