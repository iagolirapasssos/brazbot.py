/*
 * Minimal GitHub REST client used by the bot editor. Runs entirely in the browser:
 * requests go straight from the page to api.github.com with the user's own token.
 * Works in Node too (pass a fetch implementation) so it can be tested.
 */
(function (root) {
  "use strict";
  const API = "https://api.github.com";
  const WORKFLOW = "run-bot.yml";

  class GitHubError extends Error {
    constructor(status, message, hint) { super(message); this.status = status; this.hint = hint || ""; }
  }

  function b64(str) {
    // UTF-8 safe base64 for the contents API
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return typeof btoa === "function" ? btoa(bin) : Buffer.from(bin, "binary").toString("base64");
  }

  function parseRepo(text) {
    const m = String(text || "").trim().replace(/\.git$/, "").replace(/^https?:\/\/github\.com\//i, "").match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/?$/);
    return m ? { owner: m[1], repo: m[2] } : null;
  }

  function client(token, fetchImpl) {
    const f = fetchImpl || (typeof fetch !== "undefined" ? fetch.bind(globalThis) : null);

    async function call(method, path, body, okStatuses) {
      const res = await f(API + path, {
        method,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if ((okStatuses || []).includes(res.status)) return { status: res.status, data: null };
      const text = res.status === 204 ? "" : await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = text; }
      if (!res.ok) {
        const msg = (data && data.message) || `HTTP ${res.status}`;
        let hint = "";
        if (res.status === 401) hint = "token";
        else if (res.status === 403 || (res.status === 404 && /Resource not accessible|Not Found/.test(msg))) hint = "permission";
        if (/workflow/i.test(msg)) hint = "workflow-permission";
        throw new GitHubError(res.status, msg, hint);
      }
      return { status: res.status, data };
    }

    const R = (r) => `/repos/${encodeURIComponent(r.owner)}/${encodeURIComponent(r.repo)}`;

    return {
      call,
      user: async () => (await call("GET", "/user")).data,
      repo: async (r) => (await call("GET", R(r))).data,

      /** Is the DISCORD_TOKEN secret there? true / false / null (token cannot read secrets). */
      async hasSecret(r) {
        try { await call("GET", `${R(r)}/actions/secrets/DISCORD_TOKEN`); return true; }
        catch (e) { if (e.status === 404) return false; return null; }
      },

      /**
       * Saves every file in one commit. `deleted` lists paths removed in the editor.
       * Works on empty repositories too (the first file creates the branch).
       */
      async saveFiles(r, files, deleted, message) {
        const info = (await call("GET", R(r))).data;
        const branch = info.default_branch || "main";
        let ref = null;
        try { ref = (await call("GET", `${R(r)}/git/ref/heads/${encodeURIComponent(branch)}`)).data; }
        catch (e) { if (e.status !== 404 && e.status !== 409) throw e; }

        if (!ref) {
          // Empty repository: the git data API refuses to work until a first commit exists.
          await call("PUT", `${R(r)}/contents/.gitignore`, {
            message: "Create the bot project", content: b64(files[".gitignore"] || ".env\n"), branch,
          });
          ref = (await call("GET", `${R(r)}/git/ref/heads/${encodeURIComponent(branch)}`)).data;
        }
        const baseSha = ref.object.sha;
        const baseCommit = (await call("GET", `${R(r)}/git/commits/${baseSha}`)).data;
        const tree = Object.entries(files).map(([path, content]) => ({ path, mode: "100644", type: "blob", content }));
        const existing = new Set();
        if (deleted && deleted.length) {
          const full = (await call("GET", `${R(r)}/git/trees/${baseCommit.tree.sha}?recursive=1`)).data;
          (full.tree || []).forEach((t) => existing.add(t.path));
          deleted.filter((p) => existing.has(p) && !(p in files))
            .forEach((path) => tree.push({ path, mode: "100644", type: "blob", sha: null }));
        }
        const newTree = (await call("POST", `${R(r)}/git/trees`, { base_tree: baseCommit.tree.sha, tree })).data;
        if (newTree.sha === baseCommit.tree.sha) return { branch, commit: baseSha, changed: false };
        const commit = (await call("POST", `${R(r)}/git/commits`, {
          message: message || "Update the bot from the brazbot editor", tree: newTree.sha, parents: [baseSha],
        })).data;
        await call("PATCH", `${R(r)}/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha });
        return { branch, commit: commit.sha, changed: true };
      },

      /** Starts the "Test the bot" workflow. Retries while GitHub registers a workflow that was just added. */
      async startRun(r, branch, minutes, wait) {
        const sleep = wait || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
        let lastErr;
        for (let i = 0; i < 6; i++) {
          try {
            await call("POST", `${R(r)}/actions/workflows/${WORKFLOW}/dispatches`,
              { ref: branch, inputs: { minutes: String(minutes) } }, [204]);
            return true;
          } catch (e) {
            lastErr = e;
            if (e.status !== 404 && e.status !== 422) throw e;
            await sleep(2500);
          }
        }
        throw lastErr;
      },

      async runs(r) {
        try { return ((await call("GET", `${R(r)}/actions/workflows/${WORKFLOW}/runs?per_page=5`)).data.workflow_runs) || []; }
        catch (e) { if (e.status === 404) return []; throw e; }
      },
      async jobs(r, runId) { return ((await call("GET", `${R(r)}/actions/runs/${runId}/jobs`)).data.jobs) || []; },
      async cancel(r, runId) { await call("POST", `${R(r)}/actions/runs/${runId}/cancel`, null, [202]); },
    };
  }

  const api = { client, parseRepo, GitHubError, b64 };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BrazbotGitHub = api;
})(typeof window !== "undefined" ? window : globalThis);
