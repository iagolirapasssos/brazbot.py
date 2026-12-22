/* brazbot bot editor: projects in localStorage, CodeMirror, .zip download and test runs on the user's own GitHub Actions. */
(() => {
  "use strict";
  const D = window.BRAZBOT || { version: "2.0.0", examples: [] };
  const P = window.BrazbotProject;
  const G = window.BrazbotGitHub;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- i18n ---------- */
  const PT = {
    "nav.home": "Início", "nav.guide": "Guia", "nav.api": "Referência da API", "nav.examples": "Exemplos", "nav.builder": "Criador de bot", "nav.editor": "Editor de código", "nav.blocks": "Editor de blocos",
    "ed.project": "Projeto", "ed.new": "Novo", "ed.files": "Arquivos", "ed.start": "Começar a partir de",
    "ed.pick": "Escolha um modelo ou exemplo...",
    "ed.generated": "README, requirements, Dockerfile e o workflow do GitHub são adicionados ao baixar ou salvar.",
    "ed.tab.github": "Testar no GitHub", "ed.tab.download": "Baixar",
    "ed.dl.lead": "Baixe o projeto inteiro em .zip e rode no seu computador ou em qualquer hospedagem.",
    "ed.dl.zip": "Baixar projeto (.zip)", "ed.dl.s1": "Descompacte e copie .env.example para .env com o token do bot.",
    "ed.dl.host": "Para deixar o bot ligado o tempo todo, use uma VPS ou um serviço de hospedagem. O projeto já traz Procfile e Dockerfile.",
    "ed.gh.lead": "O código vai para o seu repositório e roda no seu GitHub Actions. Nada passa por este site: a página fala direto com o GitHub.",
    "ed.gh.token": "1. Token do GitHub", "ed.gh.t1": "Crie um token fine-grained",
    "ed.gh.t2": "Acesso a repositórios: só o repositório do bot.",
    "ed.gh.t3": "Permissões: Contents, Actions e Workflows em \"Read and write\".",
    "ed.gh.remember": "Lembrar neste aparelho", "ed.gh.repo": "2. Repositório",
    "ed.gh.create": "Criar um repositório novo no GitHub", "ed.gh.private": "(pode ser privado)",
    "ed.gh.check": "Testar conexão", "ed.gh.secret": "3. Token do Discord",
    "ed.gh.secret.lead": "Adicione o token do bot como segredo do repositório com o nome DISCORD_TOKEN. Você digita no GitHub, nunca nesta página.",
    "ed.gh.secret.open": "Abrir a página de segredos", "ed.gh.run": "4. Salvar e testar",
    "ed.gh.save": "Salvar no GitHub", "ed.gh.minutes": "Minutos ligado", "ed.gh.start": "Salvar e ligar o bot",
    "ed.gh.limit": "Cada teste para depois do tempo escolhido (até 350 minutos). O GitHub Actions serve para testes, não para deixar o bot ligado.",
  };
  const MSG = {
    en: {
      saved: "Saved in this browser", newProject: "Name of the new project", rename: "New name", delProject: "Delete this project from this browser?",
      newFile: "File name (for example cogs/fun.py)", delFile: "Delete this file?", renameFile: "New file name",
      badName: "Use letters, numbers, dots, dashes, underscores and / for folders.", exists: "That file already exists.",
      needBot: "The project needs a bot.py file.", replace: "Replace bot.py with this template? Your current bot.py is overwritten.",
      zipDone: "Project downloaded", noToken: "Paste your GitHub token first.", badRepo: "Type the repository as user/name.",
      connected: (u, r, p) => `Connected as ${u} to ${r}${p ? " (private)" : ""}.`, secretOk: "DISCORD_TOKEN secret found.",
      secretMissing: "The DISCORD_TOKEN secret is missing. Add it before starting the bot.", secretUnknown: "Could not check the secret with this token. Make sure it exists.",
      saving: "Saving to GitHub...", savedGh: (c) => `Saved to GitHub (commit ${c.slice(0, 7)}).`, noChanges: "Nothing changed since the last save.",
      starting: "Starting the bot on GitHub Actions...", started: "Test started. It shows below in a few seconds.",
      cancelled: "Stop requested.", stop: "Stop", logs: "Logs", noRuns: "No tests yet.",
      tokenErr: "GitHub refused the token. Check that it is correct and has not expired.",
      permErr: "The token cannot reach this repository. Give it access to the repository with Contents, Actions and Workflows set to Read and write.",
      wfErr: "The token cannot change workflow files. Set the Workflows permission to Read and write.",
      notFound: "Repository not found. Check the name, and that the token has access to it.",
      st: { queued: "Waiting", in_progress: "Online", completed: "Finished", requested: "Waiting", waiting: "Waiting", pending: "Waiting" },
      cn: { success: "finished", cancelled: "stopped", failure: "failed", timed_out: "time limit", skipped: "skipped" },
      ago: (m) => (m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`),
      step: "Step",
    },
    pt: {
      saved: "Salvo neste navegador", newProject: "Nome do novo projeto", rename: "Novo nome", delProject: "Apagar este projeto deste navegador?",
      newFile: "Nome do arquivo (por exemplo cogs/diversao.py)", delFile: "Apagar este arquivo?", renameFile: "Novo nome do arquivo",
      badName: "Use letras, números, pontos, hífens, sublinhados e / para pastas.", exists: "Esse arquivo já existe.",
      needBot: "O projeto precisa de um arquivo bot.py.", replace: "Trocar o bot.py por este modelo? O bot.py atual será substituído.",
      zipDone: "Projeto baixado", noToken: "Cole primeiro o seu token do GitHub.", badRepo: "Escreva o repositório como usuario/nome.",
      connected: (u, r, p) => `Conectado como ${u} a ${r}${p ? " (privado)" : ""}.`, secretOk: "Segredo DISCORD_TOKEN encontrado.",
      secretMissing: "Falta o segredo DISCORD_TOKEN. Adicione antes de ligar o bot.", secretUnknown: "Não deu para conferir o segredo com este token. Confira se ele existe.",
      saving: "Salvando no GitHub...", savedGh: (c) => `Salvo no GitHub (commit ${c.slice(0, 7)}).`, noChanges: "Nada mudou desde o último envio.",
      starting: "Ligando o bot no GitHub Actions...", started: "Teste iniciado. Ele aparece abaixo em alguns segundos.",
      cancelled: "Parada solicitada.", stop: "Parar", logs: "Logs", noRuns: "Nenhum teste ainda.",
      tokenErr: "O GitHub recusou o token. Confira se ele está correto e não expirou.",
      permErr: "O token não alcança este repositório. Dê acesso a ele com Contents, Actions e Workflows em Read and write.",
      wfErr: "O token não pode alterar arquivos de workflow. Coloque a permissão Workflows em Read and write.",
      notFound: "Repositório não encontrado. Confira o nome e se o token tem acesso a ele.",
      st: { queued: "Na fila", in_progress: "Ligado", completed: "Encerrado", requested: "Na fila", waiting: "Na fila", pending: "Na fila" },
      cn: { success: "terminou", cancelled: "parado", failure: "falhou", timed_out: "tempo esgotado", skipped: "pulado" },
      ago: (m) => (m < 1 ? "agora" : m < 60 ? `há ${m} min` : `há ${Math.round(m / 60)} h`),
      step: "Etapa",
    },
  };
  let lang = localStorage.getItem("bb-lang") || ((navigator.language || "en").toLowerCase().startsWith("pt") ? "pt" : "en");
  const EN = {};
  $$("[data-i18n]").forEach((el) => (EN[el.dataset.i18n] = el.textContent));
  const M = () => MSG[lang] || MSG.en;
  function applyLang() {
    document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
    $("#lang-label").textContent = lang.toUpperCase();
    $$("[data-i18n]").forEach((el) => (el.textContent = (lang === "pt" && PT[el.dataset.i18n]) || EN[el.dataset.i18n]));
    renderTemplates(); renderRuns(lastRuns);
  }
  $("#lang-btn").onclick = () => { lang = lang === "en" ? "pt" : "en"; localStorage.setItem("bb-lang", lang); applyLang(); };
  const setTheme = (th) => {
    document.documentElement.dataset.theme = th;
    $("#theme-icon").textContent = th === "dark" ? "light_mode" : "dark_mode";
    localStorage.setItem("bb-theme", th);
    if (cm) cm.setOption("theme", "default");
  };
  let cm = null;
  setTheme(localStorage.getItem("bb-theme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
  $("#theme-btn").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  $("#menu-btn").onclick = () => $("#nav").classList.toggle("open");

  function toast(msg) {
    const el = $("#toast"); el.textContent = msg; el.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove("show"), 2200);
  }
  function log(msg, kind) {
    const el = $("#log");
    el.className = "log " + (kind || "");
    el.innerHTML = `<span class="ms">${kind === "error" ? "error" : kind === "ok" ? "check_circle" : "info"}</span><span>${esc(msg)}</span>`;
  }

  /* ---------- projects (localStorage) ---------- */
  const KEY = "bb-projects", CUR = "bb-current";
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { store = {}; }
  const uid = () => Math.random().toString(36).slice(2, 10);
  function starterFiles() {
    return { "bot.py": P.buildBot({ prefix: "!", ping: true, embed: true, errors: true }) };
  }
  function newProject(name, files) {
    const id = uid();
    store[id] = { name: name || "My bot", files: files || starterFiles(), deleted: [], repo: "", open: "bot.py", updated: Date.now() };
    return id;
  }
  let currentId = localStorage.getItem(CUR);
  // Code sent from the bot builder page
  const fromBuilder = localStorage.getItem("bb-builder-code");
  if (fromBuilder) {
    const name = localStorage.getItem("bb-builder-name") || "Bot from the builder";
    localStorage.removeItem("bb-builder-code");
    localStorage.removeItem("bb-builder-name");
    currentId = newProject(name, { "bot.py": fromBuilder });
  }
  if (!currentId || !store[currentId]) currentId = Object.keys(store)[0] || newProject("My bot");
  const cur = () => store[currentId];
  let saveTimer = null;
  function persist() {
    cur().updated = Date.now();
    localStorage.setItem(KEY, JSON.stringify(store));
    localStorage.setItem(CUR, currentId);
    $("#saved-state").textContent = M().saved;
  }
  const validPath = (p) => /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(p) && !p.split("/").includes("..") && !p.startsWith(".github/");

  /* ---------- editor ---------- */
  const modeFor = (path) => /\.py$/.test(path) ? "python" : /\.ya?ml$/.test(path) ? "yaml" : /\.md$/.test(path) ? "markdown" : "text/plain";
  cm = CodeMirror($("#editor"), {
    value: "", mode: "python", lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false,
    matchBrackets: true, lineWrapping: false,
    extraKeys: { Tab: (c) => c.somethingSelected() ? c.indentSelection("add") : c.replaceSelection("    ", "end"), "Ctrl-S": () => persist(), "Cmd-S": () => persist() },
  });
  cm.on("change", () => {
    const p = cur();
    p.files[p.open] = cm.getValue();
    $("#saved-state").textContent = "";
    clearTimeout(saveTimer); saveTimer = setTimeout(persist, 500);
  });
  function openFile(path) {
    const p = cur();
    if (!(path in p.files)) path = "bot.py" in p.files ? "bot.py" : Object.keys(p.files)[0];
    p.open = path;
    $("#current-file").textContent = path;
    cm.setOption("mode", modeFor(path));
    cm.setValue(p.files[path] || "");
    cm.clearHistory();
    renderFiles(); persist();
  }

  function renderProjects() {
    $("#project-select").innerHTML = Object.entries(store).sort((a, b) => b[1].updated - a[1].updated)
      .map(([id, p]) => `<option value="${id}" ${id === currentId ? "selected" : ""}>${esc(p.name)}</option>`).join("");
  }
  function renderFiles() {
    const p = cur();
    $("#file-list").innerHTML = Object.keys(p.files).sort((a, b) => (a === "bot.py" ? -1 : b === "bot.py" ? 1 : a.localeCompare(b)))
      .map((f) => `<li class="${f === p.open ? "active" : ""}" data-file="${esc(f)}"><span class="ms s">${/\.py$/.test(f) ? "code" : "description"}</span><span class="name">${esc(f)}</span>
        ${f === "bot.py" ? "" : `<button class="icon-only" data-act="rename" title="Rename"><span class="ms">edit</span></button><button class="icon-only" data-act="delete" title="Delete"><span class="ms">close</span></button>`}</li>`).join("");
  }
  $("#file-list").addEventListener("click", (e) => {
    const li = e.target.closest("li"); if (!li) return;
    const f = li.dataset.file, act = e.target.closest("[data-act]")?.dataset.act, p = cur();
    if (act === "delete") {
      if (!confirm(M().delFile)) return;
      delete p.files[f]; p.deleted = [...new Set([...(p.deleted || []), f])];
      openFile(p.open === f ? "bot.py" : p.open);
    } else if (act === "rename") {
      const n = (prompt(M().renameFile, f) || "").trim();
      if (!n || n === f) return;
      if (!validPath(n)) return toast(M().badName);
      if (n in p.files) return toast(M().exists);
      p.files[n] = p.files[f]; delete p.files[f]; p.deleted = [...new Set([...(p.deleted || []), f])];
      openFile(n);
    } else openFile(f);
  });
  $("#new-file").onclick = () => {
    const n = (prompt(M().newFile, "cogs/my_cog.py") || "").trim();
    if (!n) return;
    if (!validPath(n)) return toast(M().badName);
    const p = cur();
    if (n in p.files) return toast(M().exists);
    p.files[n] = /\.py$/.test(n) ? `"""${n}"""\n` : "";
    p.deleted = (p.deleted || []).filter((x) => x !== n);
    openFile(n);
  };
  $("#project-select").onchange = (e) => { currentId = e.target.value; loadProject(); };
  $("#new-project").onclick = () => {
    const n = (prompt(M().newProject, "My bot") || "").trim(); if (!n) return;
    currentId = newProject(n); loadProject();
  };
  $("#rename-project").onclick = () => {
    const n = (prompt(M().rename, cur().name) || "").trim(); if (!n) return;
    cur().name = n; persist(); renderProjects();
  };
  $("#delete-project").onclick = () => {
    if (!confirm(M().delProject)) return;
    delete store[currentId];
    currentId = Object.keys(store)[0] || newProject("My bot");
    loadProject();
  };
  function loadProject() {
    persist(); renderProjects();
    $("#gh-repo").value = cur().repo || "";
    openFile(cur().open || "bot.py");
    refreshRuns();
  }

  /* ---------- templates ---------- */
  const TEMPLATES = [
    ["tpl-basic", ["Basic bot: /ping, /info", "Bot básico: /ping, /info"], { ping: true, embed: true, errors: true }],
    ["tpl-interactive", ["Choices, button and welcome", "Escolhas, botão e boas-vindas"], { ping: true, choices: true, buttons: true, welcome: true, errors: true }],
    ["tpl-moderation", ["Moderation (ModerationCog)", "Moderação (ModerationCog)"], { ping: true, moderation: true, errors: true }],
    ["tpl-music", ["Music (MusicCog)", "Música (MusicCog)"], { ping: true, music: true, errors: true }],
    ["tpl-all", ["Everything", "Tudo junto"], { ping: true, embed: true, choices: true, buttons: true, welcome: true, moderation: true, music: true, errors: true }],
  ];
  function renderTemplates() {
    const sel = $("#template-select");
    const first = sel.options[0].outerHTML;
    sel.innerHTML = first + `<optgroup label="${lang === "pt" ? "Modelos" : "Templates"}">` +
      TEMPLATES.map(([id, label]) => `<option value="${id}">${esc(label[lang === "pt" ? 1 : 0])}</option>`).join("") + "</optgroup>" +
      `<optgroup label="${lang === "pt" ? "Exemplos da biblioteca" : "Library examples"}">` +
      D.examples.map((e) => `<option value="ex:${esc(e.file)}">${esc(e.title)}</option>`).join("") + "</optgroup>";
  }
  $("#template-select").onchange = (e) => {
    const v = e.target.value; e.target.value = "";
    if (!v) return;
    let code = "";
    if (v.startsWith("ex:")) code = (D.examples.find((x) => x.file === v.slice(3)) || {}).code || "";
    else { const t = TEMPLATES.find((x) => x[0] === v); code = P.buildBot(Object.assign({ prefix: "!" }, t[2])); }
    if (!code) return;
    const p = cur();
    if (p.files["bot.py"] && p.files["bot.py"].trim() && !confirm(M().replace)) return;
    p.files["bot.py"] = code;
    openFile("bot.py");
  };

  /* ---------- download ---------- */
  function fullProject() {
    const p = cur();
    if (!p.files["bot.py"]) throw new Error(M().needBot);
    return P.projectFiles(p.name, p.files, { version: D.version });
  }
  function saveBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $("#download-zip").onclick = async () => {
    try {
      const files = fullProject(), folder = P.slug(cur().name), zip = new JSZip();
      Object.entries(files).forEach(([path, content]) => zip.file(`${folder}/${path}`, content));
      saveBlob(await zip.generateAsync({ type: "blob", compression: "DEFLATE" }), `${folder}.zip`);
      toast(M().zipDone);
    } catch (e) { log(e.message, "error"); }
  };
  $("#download-file").onclick = () => saveBlob(new Blob([cm.getValue()], { type: "text/plain" }), cur().open.split("/").pop());

  /* ---------- tabs ---------- */
  $$(".tab").forEach((t) => (t.onclick = () => {
    $$(".tab").forEach((x) => x.classList.toggle("active", x === t));
    $$(".tab-panel").forEach((p) => (p.hidden = p.id !== `tab-${t.dataset.tab}`));
    $("#log").className = "log"; $("#log").innerHTML = "";
  }));

  /* ---------- GitHub ---------- */
  const TOKEN_KEY = "bb-gh-token";
  let sessionToken = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || "";
  $("#gh-token").value = sessionToken;
  $("#remember-token").checked = !!localStorage.getItem(TOKEN_KEY);
  function storeToken() {
    sessionToken = $("#gh-token").value.trim();
    sessionStorage.setItem(TOKEN_KEY, sessionToken);
    if ($("#remember-token").checked && sessionToken) localStorage.setItem(TOKEN_KEY, sessionToken);
    else localStorage.removeItem(TOKEN_KEY);
    $("#token-badge").textContent = sessionToken ? "ok" : "";
  }
  $("#gh-token").addEventListener("change", storeToken);
  $("#remember-token").addEventListener("change", storeToken);
  $("#gh-repo").addEventListener("change", () => { cur().repo = $("#gh-repo").value.trim(); persist(); updateSecretLink(); refreshRuns(); });
  function updateSecretLink() {
    const r = G.parseRepo($("#gh-repo").value);
    $("#secret-link").href = r ? `https://github.com/${r.owner}/${r.repo}/settings/secrets/actions/new` : "https://github.com/settings";
  }
  function gh() {
    storeToken();
    if (!sessionToken) { $("#token-box").open = true; throw new Error(M().noToken); }
    const r = G.parseRepo($("#gh-repo").value);
    if (!r) { $("#repo-box").open = true; throw new Error(M().badRepo); }
    return { c: G.client(sessionToken), r };
  }
  function explain(e) {
    if (e.hint === "token") return M().tokenErr;
    if (e.hint === "workflow-permission") return M().wfErr;
    if (e.status === 404) return M().notFound;
    if (e.hint === "permission") return M().permErr;
    return e.message;
  }
  const busy = (btn, on) => { btn.disabled = on; btn.classList.toggle("loading", on); };

  async function checkRepo() {
    const { c, r } = gh();
    const [me, info] = await Promise.all([c.user(), c.repo(r)]);
    $("#repo-badge").textContent = "ok";
    const secret = await c.hasSecret(r);
    $("#secret-badge").textContent = secret ? "ok" : secret === false ? "!" : "?";
    log(M().connected(me.login, info.full_name, info.private) + " " + (secret ? M().secretOk : secret === false ? M().secretMissing : M().secretUnknown), secret === false ? "warn" : "ok");
    if (secret === false) $("#secret-box").open = true;
    return { c, r, secret };
  }
  $("#check-repo").onclick = async (ev) => {
    const b = ev.currentTarget; busy(b, true);
    try { await checkRepo(); refreshRuns(); } catch (e) { log(e.hint !== undefined ? explain(e) : e.message, "error"); } finally { busy(b, false); }
  };

  async function saveToGitHub() {
    const { c, r } = gh();
    log(M().saving);
    const p = cur();
    const res = await c.saveFiles(r, fullProject(), p.deleted || [], `Update ${p.name} from the brazbot editor`);
    p.deleted = []; p.repo = `${r.owner}/${r.repo}`; persist();
    log(res.changed ? M().savedGh(res.commit) : M().noChanges, "ok");
    return { c, r, branch: res.branch };
  }
  $("#save-gh").onclick = async (ev) => {
    const b = ev.currentTarget; busy(b, true);
    try { await saveToGitHub(); } catch (e) { log(e.hint !== undefined ? explain(e) : e.message, "error"); } finally { busy(b, false); }
  };
  $("#run-gh").onclick = async (ev) => {
    const b = ev.currentTarget; busy(b, true);
    try {
      const minutes = Math.min(350, Math.max(1, parseInt($("#minutes").value, 10) || 30));
      $("#minutes").value = minutes;
      const { c, r, branch } = await saveToGitHub();
      const secret = await c.hasSecret(r);
      if (secret === false) { $("#secret-box").open = true; throw new Error(M().secretMissing); }
      log(M().starting);
      await c.startRun(r, branch, minutes);
      log(M().started, "ok");
      setTimeout(refreshRuns, 4000);
    } catch (e) { log(e.hint !== undefined ? explain(e) : e.message, "error"); } finally { busy(b, false); }
  };

  /* ---------- runs ---------- */
  let lastRuns = [], pollTimer = null;
  function renderRuns(runs) {
    const el = $("#runs");
    if (!runs || !runs.length) { el.innerHTML = sessionToken && G.parseRepo($("#gh-repo").value) ? `<p class="hint">${M().noRuns}</p>` : ""; return; }
    el.innerHTML = runs.map((run) => {
      const active = run.status !== "completed";
      const mins = Math.round((Date.now() - new Date(run.created_at).getTime()) / 60000);
      const state = active ? (M().st[run.status] || run.status) : `${M().st.completed}: ${M().cn[run.conclusion] || run.conclusion || ""}`;
      return `<div class="run ${active ? "active" : run.conclusion || ""}">
        <span class="dot"></span>
        <div class="run-info"><strong>${esc(state)}</strong><span class="hint">#${run.run_number} · ${esc(M().ago(mins))}</span>
        ${run._step ? `<span class="hint">${esc(M().step)}: ${esc(run._step)}</span>` : ""}</div>
        <a class="btn small" href="${esc(run.html_url)}" target="_blank" rel="noopener"><span class="ms">terminal</span>${M().logs}</a>
        ${active ? `<button class="btn small danger" data-cancel="${run.id}"><span class="ms">stop_circle</span>${M().stop}</button>` : ""}
      </div>`;
    }).join("");
  }
  $("#runs").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cancel]"); if (!b) return;
    busy(b, true);
    try { const { c, r } = gh(); await c.cancel(r, b.dataset.cancel); log(M().cancelled, "ok"); setTimeout(refreshRuns, 3000); }
    catch (err) { log(err.hint !== undefined ? explain(err) : err.message, "error"); busy(b, false); }
  });
  async function refreshRuns() {
    clearTimeout(pollTimer);
    let ctx;
    try { ctx = sessionToken && G.parseRepo($("#gh-repo").value) ? gh() : null; } catch { ctx = null; }
    if (!ctx) { lastRuns = []; renderRuns([]); return; }
    try {
      const runs = await ctx.c.runs(ctx.r);
      const live = runs.find((x) => x.status !== "completed");
      if (live) {
        try {
          const jobs = await ctx.c.jobs(ctx.r, live.id);
          const step = (jobs[0]?.steps || []).find((s) => s.status === "in_progress");
          live._step = step ? step.name : "";
        } catch { /* steps are optional */ }
      }
      lastRuns = runs; renderRuns(runs);
      if (live && document.visibilityState !== "hidden") pollTimer = setTimeout(refreshRuns, 10000);
    } catch { /* keep the old list */ }
  }
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && refreshRuns());

  /* ---------- start ---------- */
  renderTemplates();
  applyLang();
  loadProject();
  updateSecretLink();
  if (sessionToken) $("#token-badge").textContent = "ok";
})();
