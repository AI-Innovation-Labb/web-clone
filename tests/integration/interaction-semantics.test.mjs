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
    response.writeHead(200, { "content-type": "text/html" });
    response.end(document);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

async function probe(url, out) {
  await execFile(process.execPath, ["scripts/interaction-probe.mjs", "--url", url, "--out", out, "--label", "state", "--max-hovers", "0", "--max-clicks", "1", "--wait", "0"], { cwd: root });
  const result = JSON.parse(await readFile(path.join(out, "state-interactions.json"), "utf8"));
  return result.actions.find((action) => action.type === "click").observable;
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
