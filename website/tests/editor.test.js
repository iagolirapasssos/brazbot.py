// Tests for the bot editor's project generator and GitHub client. Run: node --test website/tests
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const P = require("../project.js");
const G = require("../github.js");

test("project has every file needed to run, download and test", () => {
  const files = P.projectFiles("Meu Bot", { "bot.py": P.buildBot({ ping: true, prefix: "!" }) }, { version: "2.0.0" });
  for (const f of ["bot.py", "requirements.txt", ".env.example", ".gitignore", "README.md", "Procfile", "Dockerfile", ".github/workflows/run-bot.yml"]) {
    assert.ok(files[f], f);
  }
  assert.match(files["requirements.txt"], /^brazbot>=2\.0\.0/m);
  assert.ok(!files["requirements-voice.txt"]);
  assert.match(files[".gitignore"], /^\.env$/m);
  assert.match(files[".github/workflows/run-bot.yml"], /secrets\.DISCORD_TOKEN/);
  assert.ok(!files[".github/workflows/run-bot.yml"].includes("\\$"));
});

test("music bots get the voice extras", () => {
  const files = P.projectFiles("x", { "bot.py": P.buildBot({ music: true }) });
  assert.match(files["requirements.txt"], /brazbot\[speed\]/);
  assert.ok(files["requirements-voice.txt"]);
  assert.match(files.Dockerfile, /ffmpeg/);
});

test("user files are kept", () => {
  const files = P.projectFiles("x", { "bot.py": "print(1)", "requirements.txt": "brazbot==2.0.0\n" });
  assert.strictEqual(files["requirements.txt"], "brazbot==2.0.0\n");
});

test("slug and repo parsing", () => {
  assert.strictEqual(P.slug("Meu Bót Legal!"), "meu-bot-legal");
  assert.deepStrictEqual(G.parseRepo("https://github.com/ana/bot.git"), { owner: "ana", repo: "bot" });
  assert.deepStrictEqual(G.parseRepo(" ana/my.bot "), { owner: "ana", repo: "my.bot" });
  assert.strictEqual(G.parseRepo("not a repo"), null);
  assert.strictEqual(G.b64("ação"), Buffer.from("ação").toString("base64"));
});

// ----- fake GitHub -----
function fakeGitHub({ empty = false, existing = ["README.md", "old.py"], workflowReadyAfter = 0 } = {}) {
  const calls = [];
  let hasRef = !empty, dispatchTries = 0;
  const json = (status, body) => ({ ok: status < 300, status, text: async () => (body === undefined ? "" : JSON.stringify(body)) });
  const fetch = async (url, opts) => {
    const u = url.replace("https://api.github.com", ""), m = opts.method;
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ m, u, body, auth: opts.headers.Authorization });
    if (m === "GET" && u === "/repos/ana/bot") return json(200, { default_branch: "main", full_name: "ana/bot", private: true });
    if (m === "GET" && u === "/repos/ana/bot/git/ref/heads/main") return hasRef ? json(200, { object: { sha: "c1" } }) : json(409, { message: "Git Repository is empty." });
    if (m === "PUT" && u.startsWith("/repos/ana/bot/contents/")) { hasRef = true; return json(201, {}); }
    if (m === "GET" && u === "/repos/ana/bot/git/commits/c1") return json(200, { tree: { sha: "t1" } });
    if (m === "GET" && u.startsWith("/repos/ana/bot/git/trees/t1")) return json(200, { tree: existing.map((p) => ({ path: p })) });
    if (m === "POST" && u === "/repos/ana/bot/git/trees") return json(201, { sha: "t2" });
    if (m === "POST" && u === "/repos/ana/bot/git/commits") return json(201, { sha: "c2" });
    if (m === "PATCH" && u === "/repos/ana/bot/git/refs/heads/main") return json(200, {});
    if (m === "POST" && u.endsWith("/dispatches")) {
      dispatchTries++;
      return dispatchTries > workflowReadyAfter ? json(204) : json(404, { message: "Not Found" });
    }
    if (m === "GET" && u === "/repos/ana/bot/actions/secrets/DISCORD_TOKEN") return json(404, { message: "Not Found" });
    if (m === "POST" && u.endsWith("/cancel")) return json(202);
    return json(500, { message: "unexpected " + m + " " + u });
  };
  return { fetch, calls };
}

test("saves all files in one commit and removes deleted ones", async () => {
  const gh = fakeGitHub();
  const c = G.client("tok", gh.fetch);
  const files = P.projectFiles("x", { "bot.py": "print(1)" });
  const res = await c.saveFiles({ owner: "ana", repo: "bot" }, files, ["old.py", "never-existed.py"], "msg");
  assert.deepStrictEqual(res, { branch: "main", commit: "c2", changed: true });
  const tree = gh.calls.find((x) => x.u === "/repos/ana/bot/git/trees" && x.m === "POST").body;
  assert.strictEqual(tree.base_tree, "t1");
  assert.ok(tree.tree.some((t) => t.path === ".github/workflows/run-bot.yml"));
  assert.ok(tree.tree.some((t) => t.path === "old.py" && t.sha === null));
  assert.ok(!tree.tree.some((t) => t.path === "never-existed.py"));
  assert.ok(gh.calls.every((x) => x.auth === "Bearer tok"));
});

test("works on an empty repository", async () => {
  const gh = fakeGitHub({ empty: true });
  const res = await G.client("tok", gh.fetch).saveFiles({ owner: "ana", repo: "bot" }, { "bot.py": "x", ".gitignore": ".env\n" }, [], "m");
  assert.strictEqual(res.commit, "c2");
  assert.ok(gh.calls.some((x) => x.m === "PUT"));
});

test("starts a run, waiting for a new workflow to be registered", async () => {
  const gh = fakeGitHub({ workflowReadyAfter: 2 });
  await G.client("tok", gh.fetch).startRun({ owner: "ana", repo: "bot" }, "main", 45, async () => {});
  const d = gh.calls.filter((x) => x.u.endsWith("/dispatches"));
  assert.strictEqual(d.length, 3);
  assert.deepStrictEqual(d[2].body, { ref: "main", inputs: { minutes: "45" } });
});

test("secret check and errors", async () => {
  const gh = fakeGitHub();
  const c = G.client("tok", gh.fetch);
  assert.strictEqual(await c.hasSecret({ owner: "ana", repo: "bot" }), false);
  await c.cancel({ owner: "ana", repo: "bot" }, 5);
  await assert.rejects(c.repo({ owner: "x", repo: "y" }), (e) => e.status === 500);
});

test("writes a generated project for the Python checks", () => {
  const out = process.env.BRAZBOT_PROJECT_OUT;
  if (!out) return;
  const opts = { ping: true, embed: true, choices: true, buttons: true, welcome: true, moderation: true, music: true, errors: true, prefix: "!" };
  const files = P.projectFiles("Test bot", { "bot.py": P.buildBot(opts) });
  for (const [p, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(out, p)), { recursive: true });
    fs.writeFileSync(path.join(out, p), content);
  }
});
