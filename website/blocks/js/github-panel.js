// =============================================================================
// github-panel.js — Runs the bot made with blocks on the user's own GitHub:
// saves the project to their repository and starts a time-limited test on their
// own GitHub Actions. Also downloads the project (.zip) and opens the code in the
// brazbot.py code editor. No login on this site: the page talks straight to GitHub
// with the person's own token, kept only in their browser.
// Uses ../project.js (window.BrazbotProject), ../github.js (window.BrazbotGitHub)
// and ../vendor/jszip.min.js.
// =============================================================================
import { gerarCodigoPythonCompleto } from './python-generator.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TOKEN_KEY = 'bb-gh-token';
const REPO_KEY = 'bb-blocks-repo';
const ESTADOS = { queued: 'Na fila', in_progress: 'Ligado', requested: 'Na fila', waiting: 'Na fila', pending: 'Na fila', completed: 'Encerrado' };
const FINAIS = { success: 'terminou', cancelled: 'parado', failure: 'falhou', timed_out: 'tempo esgotado', skipped: 'pulado' };

function lerToken() {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
}

function explicar(e) {
  if (e?.hint === 'token') return 'O GitHub recusou o token. Confira se está correto e não expirou.';
  if (e?.hint === 'workflow-permission') return 'O token não pode alterar arquivos de workflow. Coloque a permissão Workflows em Read and write.';
  if (e?.status === 404) return 'Repositório não encontrado. Confira o nome e se o token tem acesso a ele.';
  if (e?.hint === 'permission') return 'O token não alcança este repositório. Dê acesso a ele com Contents, Actions e Workflows em Read and write.';
  return e?.message || String(e);
}

export function instalarPainelGitHub({ obterCogs, obterPrefixo, obterNome, abrirModal, avisar }) {
  const P = window.BrazbotProject;
  const G = window.BrazbotGitHub;

  const codigo = () => gerarCodigoPythonCompleto(obterCogs(), obterPrefixo());
  const arquivos = () => P.projectFiles(obterNome(), { 'bot.py': codigo() }, { version: '2.0.0' });

  // ---------- .zip ----------
  $('#btn-baixar-projeto')?.addEventListener('click', async () => {
    try {
      const pasta = P.slug(obterNome());
      const zip = new window.JSZip();
      Object.entries(arquivos()).forEach(([caminho, conteudo]) => zip.file(`${pasta}/${caminho}`, conteudo));
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${pasta}.zip`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      avisar('Projeto baixado. Veja o README dentro do .zip para rodar.', 'ok', 3600, 'folder_zip');
    } catch (e) {
      avisar(`Não consegui gerar o .zip: ${e.message || e}`, 'erro');
    }
  });

  // ---------- code editor ----------
  $('#btn-abrir-editor-codigo')?.addEventListener('click', () => {
    localStorage.setItem('bb-builder-code', codigo());
    localStorage.setItem('bb-builder-name', `${obterNome()} (blocos)`);
    window.open('../editor.html', '_blank', 'noopener');
  });

  // ---------- GitHub Actions ----------
  $('#btn-github-actions')?.addEventListener('click', () => {
    let pollTimer = null;
    const { fechar } = abrirModal({
      titulo: '<span class="ms">rocket_launch</span> Rodar no seu GitHub Actions',
      classe: 'grande',
      corpo: `
 <div class="gh-painel" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
 <div style="display:flex;flex-direction:column;gap:10px;min-width:0">
 <p style="margin:0;font-size:13px;color:#475569">O bot vai para um repositório <b>seu</b> e roda no <b>seu</b> GitHub Actions. Esta página fala direto com o GitHub; nada passa por outro servidor e não precisa de login aqui.</p>
 <div class="gh-passo"><b>1. Token do GitHub</b>
 <ol style="margin:6px 0;padding-left:18px;font-size:12.5px;color:#475569">
 <li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Crie um token fine-grained</a></li>
 <li>Acesso a repositórios: só o repositório do bot.</li>
 <li>Permissões: Contents, Actions e Workflows em "Read and write".</li>
 </ol>
 <input id="gh-token" type="password" placeholder="github_pat_..." autocomplete="off" spellcheck="false" style="width:100%;padding:8px 10px;border:1px solid var(--borda);border-radius:8px;font:inherit">
 <label style="display:flex;gap:6px;align-items:center;font-size:12.5px;margin-top:6px"><input type="checkbox" id="gh-lembrar"> Lembrar neste aparelho</label>
 </div>
 <div class="gh-passo"><b>2. Repositório</b>
 <input id="gh-repo" placeholder="seu-usuario/meu-bot" autocomplete="off" spellcheck="false" style="width:100%;margin-top:6px;padding:8px 10px;border:1px solid var(--borda);border-radius:8px;font:inherit">
 <div style="font-size:12.5px;margin-top:4px"><a href="https://github.com/new" target="_blank" rel="noopener">Criar um repositório novo</a> (pode ser privado)</div>
 </div>
 <div class="gh-passo"><b>3. Token do Discord</b>
 <p style="margin:4px 0;font-size:12.5px;color:#475569">Adicione o token do bot como segredo <code>DISCORD_TOKEN</code> no repositório. Opcionais: <code>DISCORD_GUILD_ID</code> (servidor de teste), <code>DISCORD_CHANNEL_ID</code> e <code>OPENAI_API_KEY</code> (blocos de IA). Você digita no GitHub, nunca nesta página.</p>
 <a id="gh-segredos" class="btn pequeno" href="https://github.com/settings" target="_blank" rel="noopener"><span class="ms">lock</span> Abrir a página de segredos</a>
 </div>
 </div>
 <div style="display:flex;flex-direction:column;gap:10px;min-width:0">
 <div class="gh-passo"><b>4. Salvar e testar</b>
 <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0;font-size:13px">Minutos ligado (1 a 350)
 <input id="gh-minutos" type="number" min="1" max="350" value="30" style="width:90px;padding:6px 8px;border:1px solid var(--borda);border-radius:8px;font:inherit"></label>
 <div style="display:flex;gap:8px;flex-wrap:wrap">
 <button type="button" class="btn" id="gh-salvar"><span class="ms">cloud_upload</span> Só salvar</button>
 <button type="button" class="btn primario" id="gh-rodar"><span class="ms">rocket_launch</span> Salvar e ligar o bot</button>
 </div>
 <p style="margin:8px 0 0;font-size:12px;color:#64748B">Cada teste para depois do tempo escolhido. O GitHub Actions serve para testes; para deixar o bot ligado sempre, use uma VPS ou hospedagem (o .zip traz Procfile e Dockerfile).</p>
 </div>
 <div id="gh-msg" style="font-size:13px;min-height:18px;overflow-wrap:anywhere"></div>
 <div id="gh-execucoes" style="display:flex;flex-direction:column;gap:6px"></div>
 </div>
 </div>`
    });

    const token = $('#gh-token'), lembrar = $('#gh-lembrar'), repo = $('#gh-repo');
    token.value = lerToken();
    lembrar.checked = !!localStorage.getItem(TOKEN_KEY);
    repo.value = localStorage.getItem(REPO_KEY) || '';
    const msg = (texto, tipo = 'info') => {
      const cor = { ok: '#15803D', erro: '#B91C1C', info: '#334155', aviso: '#B45309' }[tipo];
      const icone = { ok: 'check_circle', erro: 'error', info: 'info', aviso: 'warning' }[tipo];
      $('#gh-msg').innerHTML = `<span class="ms" style="font-size:16px;vertical-align:-3px;color:${cor}">${icone}</span> <span style="color:${cor}">${esc(texto)}</span>`;
    };
    const guardar = () => {
      const t = token.value.trim();
      sessionStorage.setItem(TOKEN_KEY, t);
      if (lembrar.checked && t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY);
      localStorage.setItem(REPO_KEY, repo.value.trim());
      const r = G.parseRepo(repo.value);
      $('#gh-segredos').href = r ? `https://github.com/${r.owner}/${r.repo}/settings/secrets/actions/new` : 'https://github.com/settings';
    };
    guardar();
    [token, lembrar, repo].forEach((el) => el.addEventListener('change', () => { guardar(); atualizar(); }));

    const conexao = () => {
      guardar();
      if (!token.value.trim()) throw new Error('Cole primeiro o seu token do GitHub.');
      const r = G.parseRepo(repo.value);
      if (!r) throw new Error('Escreva o repositório como usuario/nome.');
      return { c: G.client(token.value.trim()), r };
    };
    const ocupado = (on) => ['#gh-salvar', '#gh-rodar'].forEach((s) => { const b = $(s); if (b) b.disabled = on; });

    async function salvar() {
      const { c, r } = conexao();
      msg('Salvando no GitHub...');
      const res = await c.saveFiles(r, arquivos(), [], `Atualiza ${obterNome()} pelo editor de blocos do brazbot`);
      msg(res.changed ? `Salvo no GitHub (commit ${res.commit.slice(0, 7)}).` : 'Nada mudou desde o último envio.', 'ok');
      return { c, r, branch: res.branch };
    }

    $('#gh-salvar').onclick = async () => {
      ocupado(true);
      try { await salvar(); } catch (e) { msg(explicar(e), 'erro'); } finally { ocupado(false); }
    };
    $('#gh-rodar').onclick = async () => {
      ocupado(true);
      try {
        const minutos = Math.min(350, Math.max(1, parseInt($('#gh-minutos').value, 10) || 30));
        $('#gh-minutos').value = minutos;
        const { c, r, branch } = await salvar();
        const segredo = await c.hasSecret(r);
        if (segredo === false) throw new Error('Falta o segredo DISCORD_TOKEN no repositório. Adicione no passo 3 e tente de novo.');
        msg('Ligando o bot no GitHub Actions...');
        await c.startRun(r, branch, minutos);
        msg('Teste iniciado. Ele aparece abaixo em alguns segundos.', 'ok');
        setTimeout(atualizar, 4000);
      } catch (e) {
        msg(explicar(e), 'erro');
      } finally { ocupado(false); }
    };

    $('#gh-execucoes').addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-parar]');
      if (!b) return;
      b.disabled = true;
      try { const { c, r } = conexao(); await c.cancel(r, b.dataset.parar); msg('Parada solicitada.', 'ok'); setTimeout(atualizar, 3000); }
      catch (e) { msg(explicar(e), 'erro'); b.disabled = false; }
    });

    async function atualizar() {
      clearTimeout(pollTimer);
      if (!document.body.contains($('#gh-execucoes'))) return; // modal closed
      let ctx;
      try { ctx = token.value.trim() && G.parseRepo(repo.value) ? conexao() : null; } catch { ctx = null; }
      if (!ctx) { $('#gh-execucoes').innerHTML = ''; return; }
      try {
        const runs = await ctx.c.runs(ctx.r);
        const ativo = runs.find((x) => x.status !== 'completed');
        let etapa = '';
        if (ativo) {
          try {
            const jobs = await ctx.c.jobs(ctx.r, ativo.id);
            etapa = (jobs[0]?.steps || []).find((s) => s.status === 'in_progress')?.name || '';
          } catch { /* optional */ }
        }
        $('#gh-execucoes').innerHTML = runs.length ? runs.map((run) => {
          const vivo = run.status !== 'completed';
          const min = Math.round((Date.now() - new Date(run.created_at).getTime()) / 60000);
          const estado = vivo ? (ESTADOS[run.status] || run.status) : `Encerrado: ${FINAIS[run.conclusion] || run.conclusion || ''}`;
          const cor = vivo ? '#16A34A' : run.conclusion === 'failure' ? '#DC2626' : '#64748B';
          return `<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--borda);border-radius:10px;background:#fff">
 <span style="width:10px;height:10px;border-radius:50%;background:${cor};flex-shrink:0"></span>
 <div style="flex:1;min-width:0;font-size:12.5px"><b>${esc(estado)}</b> · #${run.run_number} · ${min < 1 ? 'agora' : min < 60 ? `há ${min} min` : `há ${Math.round(min / 60)} h`}
              ${vivo && etapa ? `<div style="color:#64748B">Etapa: ${esc(etapa)}</div>` : ''}</div>
 <a class="btn pequeno" href="${esc(run.html_url)}" target="_blank" rel="noopener"><span class="ms">terminal</span> Logs</a>
            ${vivo ? `<button type="button" class="btn pequeno" data-parar="${run.id}" style="color:#E11D48"><span class="ms">stop_circle</span> Parar</button>` : ''}
 </div>`;
        }).join('') : '<div style="font-size:12.5px;color:#64748B">Nenhum teste ainda.</div>';
        if (ativo) pollTimer = setTimeout(atualizar, 10000);
      } catch { /* keep the list */ }
    }
    atualizar();
    return fechar;
  });
}
