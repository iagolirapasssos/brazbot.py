// =============================================================================
// app.js — Controlador Principal do Blocord (sem login; GitHub Actions do usuário +
//          Organização Automática Sem Sobreposição + Execução Direta Discord v10)
// =============================================================================
import { DISCORD_API_REGISTRY, atualizarVersaoApi } from './api-registry.js';
import { CORES, n, T, blk, ESPACO_BUSCA, comEspacoRolagem } from './cores-e-construtores.js';
import { registrarBlocosDiscord, criarToolboxDiscord, flyoutVariaveis } from './blocks.js';
import { EXTENSOES_DISCORD } from './extensoes.js';
import { criarCogsIniciais } from './exemplos-dados.js';
import {
  registrarCategoriaBolinha,
  corrigirScrollFlyout,
  organizarBlocosSemSobreposicao,
  instalarAntiSobreposicaoWorkspace,
  instalarBuscaFlyout,
  instalarMochilaWorkspace,
  registrarMenusContextoWorkspace
} from './workspace-extras.js';
import { DiscordSimulatorRuntime } from './runtime-discord.js';
import { gerarCodigoPythonCompleto } from './python-generator.js';
import { instalarPainelGitHub } from './github-panel.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (nome, cls = '') => `<span class="ms ${cls}" aria-hidden="true">${nome}</span>`;

try {
  navigator.serviceWorker?.getRegistrations?.().then((regs) => {
    for (const r of regs) r.unregister();
  });
} catch (e) {}

let ws = null;
let carregandoWs = false;
const extensoesAtivas = new Set(['ratelimit', 'moderacao', 'componentes', 'vozv8']);
const cogs = criarCogsIniciais();
let cogAtual = cogs[0];

function avisar(msg, tipo = 'info', ms = 3200, icone = '') {
  const mapaIcone = { ok: 'check_circle', erro: 'error', aviso: 'warning', info: 'info' };
  const icNome = icone || mapaIcone[tipo] || 'info';
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.innerHTML = `${ic(icNome, 'cheio')}<span>${esc(msg)}</span>`;
  $('#toasts')?.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .2s';
    setTimeout(() => el.remove(), 220);
  }, ms);
}

function abrirModal({ titulo, corpo, rodape = '', classe = '', aoAbrir }) {
  const m = $('#modal');
  const cx = m.querySelector('.modal');
  cx.className = 'modal ' + classe;
  cx.innerHTML = `
 <div class="modal-cabeca">
 <h3>${titulo}</h3>
 <button class="modal-fechar" aria-label="Fechar">${ic('close')}</button>
 </div>
 <div class="modal-corpo">${corpo}</div>
    ${rodape ? `<div class="modal-rodape">${rodape}</div>` : ''}
 `;
  m.hidden = false;
  const fechar = () => { m.hidden = true; };
  cx.querySelector('.modal-fechar').onclick = fechar;
  m.onclick = (e) => { if (e.target === m) fechar(); };
  if (aoAbrir) aoAbrir(cx, fechar);
  return { fechar, el: cx };
}

function sincronizarCogAtual() {
  if (!ws || !cogAtual || carregandoWs) return;
  try {
    cogAtual.blocos = Blockly.serialization.workspaces.save(ws);
    atualizarCodigoPython();
  } catch (e) {}
}

function atualizarCodigoPython() {
  const prefixo = $('#input-prefixo-bot')?.value || '!';
  const codigo = gerarCodigoPythonCompleto(cogs, prefixo);
  const pre = $('#codigo-python-gerado');
  if (pre) pre.textContent = codigo;
  const regView = $('#json-api-registry-view');
  if (regView) regView.textContent = JSON.stringify(DISCORD_API_REGISTRY, null, 2);
}

async function testarProxyCorsUrl(urlBruta) {
  const urlLimpa = String(urlBruta || $('#input-proxy-cors')?.value || '').trim().replace(/\/+$/, '');
  if (!urlLimpa) {
    avisar('Cole primeiro a URL do seu Cloudflare Worker ou Ponte Local no campo 4!', 'aviso');
    return false;
  }
  try {
    avisar('Testando conexão com o Proxy CORS...', 'info', 1800, 'sync');
    const urlPing = urlLimpa.endsWith('/discord-api') ? `${urlLimpa}/ping` : `${urlLimpa}/discord-api/ping`;
    const r = await fetch(urlPing, { method: 'GET' });
    if (r.ok) {
      const inp = $('#input-proxy-cors');
      if (inp) inp.value = urlLimpa;
      runtime.lerCredenciaisDaTela();
      runtime.atualizarStatusPainel(`Proxy CORS verificado e ativo: ${urlLimpa}`, '#86EFAC');
      avisar('Proxy CORS funcionando! Agora o blocord.web.app pode chamar a Discord livremente!', 'ok', 4200, 'check_circle');
      return true;
    }
    avisar(`O endereço respondeu com HTTP ${r.status}. Verifique se clicou em Deploy no Cloudflare Worker.`, 'aviso', 4000);
    return false;
  } catch (err) {
    avisar(`Não foi possível conectar em ${urlLimpa}: ${err.message}`, 'erro', 4200);
    return false;
  }
}

function abrirModalAjudaCors() {
  const codigoWorker = [
 `export default {`,
 `  async fetch(request) {`,
 `    const corsHeaders = {`,
 ` 'Access-Control-Allow-Origin': '*',`,
 ` 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',`,
 ` 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Discord-Bot-Token'`,
 `    };`,
 `    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });`,
 `    const url = new URL(request.url);`,
 `    if (url.pathname === '/' || url.pathname === '/ping' || url.pathname === '/discord-api/ping') {`,
 `      return new Response(JSON.stringify({ ok: true, relay: 'blocord-cloudflare-worker' }), {`,
 `        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' }`,
 `      });`,
 `    }`,
 `    const rota = url.pathname.replace(/^\/discord-api/, '') + url.search;`,
 `    const tk = (request.headers.get('x-discord-bot-token') || request.headers.get('authorization') || '').trim();`,
 `    const r = await fetch('https://discord.com/api/v10' + rota, {`,
 `      method: request.method,`,
 `      headers: {`,
 ` 'Content-Type': 'application/json',`,
 `        ...(tk ? { Authorization: tk.startsWith('Bot ') ? tk : 'Bot ' + tk } : {})`,
 `      },`,
 `      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.text()`,
 `    });`,
 `    return new Response(await r.text(), { status: r.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });`,
 `  }`,
 `};`
  ].join('\n');

  abrirModal({
    titulo: `${ic('cloud_done')} Passo a Passo: Como Criar e Usar o Cloudflare Worker (100% Grátis)`,
    classe: 'grande',
    corpo: `
 <div style="display:flex;flex-direction:column;gap:12px;font-size:13.5px;line-height:1.5">
 <div style="padding:12px 14px;border-radius:12px;background:#EEF2FF;border:1px solid #C7D2FE;color:#1E1B4B">
 <b>O que é o Cloudflare Worker e para que ele serve no <code>blocord.web.app</code>?</b>
 <p style="margin:4px 0 0">Quando seu site está publicado em <code>https://blocord.web.app</code>, o navegador bloqueia chamadas diretas para <code>https://discord.com/api/v10</code> por causa do cabeçalho <code>Authorization: Bot</code> (CORS). O <b>Cloudflare Worker</b> é uma "ponte" gratuita na nuvem (até 100.000 requisições/dia grátis, sem cartão de crédito) que recebe o comando do <code>blocord.web.app</code>, repassa para a Discord e devolve a resposta com CORS liberado!</p>
 </div>

 <div style="padding:14px;border-radius:12px;background:#F8FAFC;border:1.5px solid var(--borda);display:flex;flex-direction:column;gap:10px">
 <b style="font-size:15px;color:var(--roxo-escuro)">Passo a Passo Detalhado (leva 2 minutos):</b>

 <div style="display:grid;gap:8px">
 <div><b>Passo 1 — Acessar o painel gratuito da Cloudflare:</b><br>Abra <a href="https://dash.cloudflare.com/" target="_blank" rel="noopener" style="color:var(--roxo);font-weight:800">https://dash.cloudflare.com/</a> e crie uma conta gratuita (ou faça login). Não precisa cadastrar cartão nem domínio.</div>
 <div><b>Passo 2 — Criar o Worker:</b><br>No menu lateral esquerdo da Cloudflare, clique em <b>Compute (Workers)</b> → <b>Workers &amp; Pages</b> → clique no botão azul <b>Create</b> → escolha <b>Start with Hello World!</b> (Criar um Worker).</div>
 <div><b>Passo 3 — Dar um nome e clicar em Deploy:</b><br>No campo de nome, digite por exemplo <code>blocord-proxy</code> e clique no botão azul <b>Deploy</b> no canto inferior direito.</div>
 <div><b>Passo 4 — Colar o código da ponte do Blocord:</b><br>Na tela seguinte, clique no botão <b>Edit code</b> (no canto superior direito). Apague <b>todo</b> o código que estiver no arquivo <code>worker.js</code> e cole o código abaixo:</div>
 </div>

 <div style="position:relative">
 <pre style="margin:0;padding:10px;background:#0B0D12;color:#86EFAC;border-radius:10px;font:600 11px/1.4 'JetBrains Mono',monospace;max-height:155px;overflow:auto;user-select:all">${esc(codigoWorker)}</pre>
 <button type="button" class="btn pequeno primario" id="btn-copiar-worker" style="margin-top:8px">${ic('content_copy')} 1. Copiar Código do Worker</button>
 </div>

 <div style="display:grid;gap:8px;margin-top:2px">
 <div><b>Passo 5 — Salvar e copiar a sua URL <code>.workers.dev</code>:</b><br>Clique no botão azul <b>Deploy</b> (canto superior direito do editor da Cloudflare). Ele mostrará uma URL parecida com:<br><code>https://blocord-proxy.seu-nome.workers.dev</code></div>
 <div><b>Passo 6 — Colar a URL abaixo (ou no Campo 4 do painel direito):</b><br>Cole a URL do seu Worker abaixo e clique em <b>Salvar e Testar Worker</b>. Ela ficará salva automaticamente no seu navegador!</div>
 </div>

 <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#fff;padding:10px;border-radius:10px;border:1px solid var(--borda)">
 <input id="input-modal-worker-url" value="${esc($('#input-proxy-cors')?.value || '')}" placeholder="Cole aqui: https://blocord-proxy.seu-nome.workers.dev" style="flex:1;min-width:240px;padding:8px 10px;border:1.5px solid var(--borda);border-radius:8px;font-family:'JetBrains Mono',monospace;font-size:12px">
 <button type="button" class="btn primario" id="btn-salvar-testar-worker">${ic('check_circle')} Salvar e Testar Worker</button>
 </div>
 </div>

 <div style="padding:10px 14px;border-radius:12px;background:#E8FBF4;border:1px solid #9EE3D9;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
 <div>
 <b style="color:var(--ia-escuro)">Alternativa se estiver rodando <code>npm start</code> no seu PC:</b>
 <div style="font-size:12px;color:#065F46">Se o terminal com <code>npm start</code> estiver aberto na sua máquina, você nem precisa do Cloudflare Worker:</div>
 </div>
 <button type="button" class="btn pequeno" id="btn-usar-ponte-local" style="border-color:#0B6F66;color:#0B6F66">${ic('lan')} Usar Ponte Local (localhost:3000)</button>
 </div>
 </div>`,
    rodape: '<button class="btn primario" data-fechar-cors>Fechar</button>',
    aoAbrir: (m, fechar) => {
      m.querySelector('[data-fechar-cors]').onclick = fechar;
      m.querySelector('#btn-copiar-worker')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(codigoWorker);
        avisar('Código do Cloudflare Worker copiado! Agora cole no editor da Cloudflare e clique em Deploy.', 'ok', 3500);
      });
      m.querySelector('#btn-salvar-testar-worker')?.addEventListener('click', async () => {
        const val = m.querySelector('#input-modal-worker-url')?.value?.trim() || '';
        const ok = await testarProxyCorsUrl(val);
        if (ok) fechar();
      });
      m.querySelector('#btn-usar-ponte-local')?.addEventListener('click', async () => {
        const ok = await testarProxyCorsUrl('http://localhost:3000/discord-api');
        if (ok) fechar();
      });
    }
  });
}

const runtime = new DiscordSimulatorRuntime({
  getWs: () => ws,
  getCogs: () => cogs,
  sincronizarCogAtual,
  avisar,
  aoErroCors: () => abrirModalAjudaCors()
});

function DialogoSimples(msg, padrao = '', titulo = '') {
  return new Promise((res) => {
    const { el, fechar } = abrirModal({
      titulo: titulo || esc(msg),
      corpo: `<label style="display:block;font-weight:700;margin-bottom:6px">${esc(msg)}</label>
 <input id="dlg-in" value="${esc(padrao)}" style="width:100%;padding:10px 12px;border:1.5px solid var(--borda);border-radius:10px;font-size:15px">`,
      rodape: `<button class="btn" id="dlg-c">Cancelar</button><button class="btn primario" id="dlg-ok">OK</button>`
    });
    const inp = el.querySelector('#dlg-in');
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
    const ok = () => { const v = inp.value; fechar(); res(v); };
    const cancel = () => { fechar(); res(null); };
    el.querySelector('#dlg-ok').onclick = ok;
    el.querySelector('#dlg-c').onclick = cancel;
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') ok();
      if (e.key === 'Escape') cancel();
    });
  });
}

let timerBolha = null;
function mostrarBolhaValor(bloco, valor) {
  const el = $('#bolha-valor');
  if (!el || !bloco) return;
  let txt;
  if (valor === undefined || valor === null || valor === '') txt = '""';
  else if (typeof valor === 'boolean') txt = valor ? 'verdadeiro' : 'falso';
  else if (typeof valor === 'number') txt = Number.isInteger(valor) ? String(valor) : valor.toFixed(2);
  else if (Array.isArray(valor)) txt = `[${valor.length}] ${valor.slice(0, 5).join(', ')}`;
  else txt = String(valor);

  const svg = bloco.getSvgRoot?.();
  if (!svg) return;
  const r = svg.getBoundingClientRect();
  el.textContent = txt;
  el.hidden = false;
  el.style.left = Math.min(window.innerWidth - 260, Math.max(12, r.left + r.width / 2 - 40)) + 'px';
  el.style.top = Math.max(12, r.top - 42) + 'px';
  clearTimeout(timerBolha);
  timerBolha = setTimeout(() => { el.hidden = true; }, 2200);
}

function iniciarBlockly() {
  Blockly.dialog.setPrompt((msg, def, cb) => { DialogoSimples(msg, def).then(cb); });

  const PtMsgs = {
    DUPLICATE_BLOCK: 'Duplicar',
    REMOVE_COMMENT: 'Remover nota',
    ADD_COMMENT: 'Adicionar nota',
    EXTERNAL_INPUTS: 'Entradas externas',
    INLINE_INPUTS: 'Entradas na linha',
    DELETE_BLOCK: 'Apagar bloco',
    DELETE_X_BLOCKS: 'Apagar %1 blocos',
    DELETE_ALL_BLOCKS: 'Apagar todos os %1 blocos?',
    CLEAN_UP: 'Organizar blocos',
    COLLAPSE_BLOCK: 'Recolher bloco',
    COLLAPSE_ALL: 'Recolher blocos',
    EXPAND_BLOCK: 'Expandir bloco',
    EXPAND_ALL: 'Expandir blocos',
    DISABLE_BLOCK: 'Desativar bloco',
    ENABLE_BLOCK: 'Ativar bloco',
    HELP: 'Ajuda',
    UNDO: 'Desfazer',
    REDO: 'Refazer',
    NEW_VARIABLE: 'Criar uma variável',
    NEW_VARIABLE_TITLE: 'Nome da nova variável:',
    VARIABLE_ALREADY_EXISTS: 'Já existe uma variável chamada "%1".',
    RENAME_VARIABLE: 'Renomear variável…',
    RENAME_VARIABLE_TITLE: 'Renomear todas as variáveis "%1" para:',
    DELETE_VARIABLE: 'Apagar a variável "%1"',
    DELETE_VARIABLE_CONFIRMATION: 'Apagar %1 usos da variável "%2"?',
    PROCEDURES_DEFNORETURN_TITLE: 'definir',
    PROCEDURES_DEFNORETURN_PROCEDURE: 'meu bloco',
    PROCEDURES_DEFNORETURN_COMMENT: ''
  };
  Object.assign(Blockly.Msg, PtMsgs);

  registrarCategoriaBolinha(Blockly);
  registrarBlocosDiscord(Blockly);

  const tema = Blockly.Theme.defineTheme('blocord_theme', {
    base: Blockly.Themes.Classic,
    blockStyles: {
      variable_blocks: { colourPrimary: CORES.variaveis },
      procedure_blocks: { colourPrimary: CORES.meus, hat: 'cap' },
      math_blocks: { colourPrimary: CORES.operadores },
      text_blocks: { colourPrimary: CORES.operadores }
    },
    componentStyles: {
      workspaceBackgroundColour: '#F9F9FC',
      toolboxBackgroundColour: '#FFFFFF',
      toolboxForegroundColour: '#575E75',
      flyoutBackgroundColour: '#F2F3F9',
      flyoutForegroundColour: '#575E75',
      flyoutOpacity: 1,
      scrollbarColour: '#CECDE5',
      scrollbarOpacity: 0.8,
      insertionMarkerColour: '#000000',
      insertionMarkerOpacity: 0.2
    },
    fontStyle: { family: 'Nunito, sans-serif', weight: '700', size: 12 },
    startHats: true
  });

  try { Blockly.ContextMenuItems.registerCommentOptions(); } catch (e) {}

  ws = Blockly.inject('blockly', {
    toolbox: criarToolboxDiscord(extensoesAtivas),
    renderer: 'zelos',
    theme: tema,
    media: 'https://cdn.jsdelivr.net/npm/blockly@13.4.0/media/',
    grid: { spacing: 40, length: 2, colour: '#E3E5F2', snap: false },
    zoom: { controls: true, wheel: true, startScale: 0.8, maxScale: 2, minScale: 0.3, scaleSpeed: 1.15, pinch: true },
    trashcan: true,
    move: { scrollbars: true, drag: true, wheel: true },
    sounds: false,
    oneBasedIndex: true
  });

  corrigirScrollFlyout(ws);
  instalarAntiSobreposicaoWorkspace(ws, Blockly);

  ws.registerToolboxCategoryCallback('VARIAVEIS', (w) => comEspacoRolagem([{ ...ESPACO_BUSCA }, ...flyoutVariaveis(w)]));
  ws.registerToolboxCategoryCallback('MEUS_BLOCOS', (w) => {
    const itens = (Blockly.Procedures.flyoutCategory(w) || [])
      .filter((it) => !['procedures_defreturn', 'procedures_ifreturn', 'procedures_callreturn'].includes(it.type || it.getAttribute?.('type')));
    return comEspacoRolagem([
      { ...ESPACO_BUSCA },
      ...itens
    ]);
  });

  ws.registerButtonCallback('CRIAR_VARIAVEL', (b) => {
    Blockly.Variables.createVariableButtonHandler(b.getTargetWorkspace(), null, '');
  });

  ws.registerButtonCallback('ABRIR_API_REGISTRY', () => {
    $('.aba-btn[data-aba="api"]')?.click();
  });

  registrarMenusContextoWorkspace(Blockly);

  // Botão "+ Nota"
  const btNota = document.createElement('button');
  btNota.type = 'button';
  btNota.className = 'btn-nota';
  btNota.id = 'btn-nota';
  btNota.title = 'Adicionar nota explicativa solta no espaço de blocos';
  btNota.innerHTML = `${ic('sticky_note_2')}<span>Nota</span>`;
  btNota.addEventListener('click', () => {
    try {
      const v = ws.getMetricsManager().getViewMetrics(true);
      Blockly.serialization.workspaceComments?.append?.({
        text: 'Anote aqui a lógica do seu Cog ou comando Discord...',
        x: Math.round(v.left + 60),
        y: Math.round(v.top + 60),
        width: 220,
        height: 100
      }, ws);
    } catch (e) {}
  });
  $('#aba-codigo').appendChild(btNota);

  // Botão "Organizar" (evita qualquer sobreposição com 1 clique)
  const btOrg = document.createElement('button');
  btOrg.type = 'button';
  btOrg.className = 'btn-nota';
  btOrg.style.right = '104px';
  btOrg.style.background = '#F0EDFF';
  btOrg.style.borderColor = '#CFC8FF';
  btOrg.style.color = '#4B3FD8';
  btOrg.title = 'Organizar todos os blocos em colunas sem sobreposição';
  btOrg.innerHTML = `${ic('auto_awesome')}<span>Organizar</span>`;
  btOrg.addEventListener('click', () => {
    organizarBlocosSemSobreposicao(ws, Blockly, 'colunas');
    sincronizarCogAtual();
    avisar('Blocos organizados sem sobreposição!', 'ok', 2000, 'auto_awesome');
  });
  $('#aba-codigo').appendChild(btOrg);

  instalarBuscaFlyout(ws, Blockly, $('#aba-codigo'));
  instalarMochilaWorkspace(ws, Blockly, $('#aba-codigo'), avisar);

  ws.addChangeListener((e) => {
    if (carregandoWs) return;
    if (e.type === Blockly.Events.CLICK && e.targetType === 'block') {
      const bloco = ws.getBlockById(e.blockId);
      if (bloco && bloco.outputConnection) {
        const json = Blockly.serialization.blocks.save(bloco);
        const val = runtime.avaliarReporterJson(json, {});
        mostrarBolhaValor(bloco, val);
      }
      return;
    }
    if (e.isUiEvent) return;
    sincronizarCogAtual();
  });

  const ro = new ResizeObserver(() => {
    if (ws) {
      Blockly.svgResize(ws);
      corrigirScrollFlyout(ws);
    }
  });
  ro.observe($('#aba-codigo'));
  ro.observe($('#secao-editor'));
}

// Carrega o Cog e aplica imediatamente organizarBlocosSemSobreposicao para NUNCA sobrepor blocos!
function carregarCogNoWorkspace(cog) {
  if (!ws || !cog) return;
  carregandoWs = true;
  try {
    ws.clear();
    if (cog.blocos) {
      Blockly.serialization.workspaces.load(JSON.parse(JSON.stringify(cog.blocos)), ws, { recordUndo: false });
    }
  } catch (e) {
    console.warn('Erro ao carregar blocos do Cog:', e);
  } finally {
    carregandoWs = false;
  }
  ws.clearUndo();
  requestAnimationFrame(() => {
    Blockly.svgResize(ws);
    organizarBlocosSemSobreposicao(ws, Blockly, 'colunas');
    corrigirScrollFlyout(ws);
    atualizarCodigoPython();
  });
}

function renderListaCogs() {
  const el = $('#lista-cogs');
  el.innerHTML = cogs.map((c) => `
 <div class="ator-card ${c === cogAtual ? 'selecionado' : ''}" data-cog-id="${c.id}">
 <div class="ator-icone">${c.icone}</div>
 <span>${esc(c.nome)}</span>
 </div>
 `).join('');
  $('#input-nome-cog').value = cogAtual.nome;

  el.querySelectorAll('[data-cog-id]').forEach((card) => {
    card.addEventListener('click', () => {
      sincronizarCogAtual();
      const achado = cogs.find((x) => x.id === card.dataset.cogId);
      if (achado) {
        cogAtual = achado;
        renderListaCogs();
        carregarCogNoWorkspace(cogAtual);
      }
    });
  });
}

function abrirModalExtensoes() {
  const grupos = ['Todas', 'Adicionadas', 'Moderação & AutoMod', 'Interações & UI v2', 'Voz v8 & Música', 'Inteligência Artificial', 'REST & Gateway'];
  const cartao = (e) => {
    const ativa = extensoesAtivas.has(e.id);
    return `
 <div class="ext-card ${ativa ? 'ativa' : ''}" data-ext-card="${e.id}" data-grupo="${esc(e.grupo)}" style="--cor:${e.cor}">
 <div class="ext-cabeca">
 <span class="ext-icone">${ic(e.icone, 'cheio')}</span>
 <div>
 <b>${esc(e.nome)}</b>
 <div class="ext-tags">${e.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
 </div>
 </div>
 <p>${esc(e.descricao)}</p>
 <div class="ext-acoes">
          ${ativa
            ? `<span class="ext-ok">${ic('check_circle', 'cheio')} Adicionada</span><button class="btn pequeno" data-abrir-ext="${e.id}">Ver blocos</button>`
            : `<button class="btn pequeno primario" data-ativar-ext="${e.id}">${ic('add')} Adicionar</button>`}
 </div>
 </div>`;
  };

  abrirModal({
    titulo: `${ic('extension')} Escolha uma extensão do Blocord (Discord API & brazbot.py)`,
    classe: 'grande',
    corpo: `
 <div style="display:flex;flex-direction:column;gap:10px">
 <div style="display:flex;gap:6px;flex-wrap:wrap" id="filtros-ext-modal">
          ${grupos.map((g, i) => `<button type="button" class="chip-opcao ${i === 0 ? 'ativo' : ''}" data-filtro-ext="${esc(g)}">${esc(g)}</button>`).join('')}
 </div>
 <div class="grade-ext" id="grade-ext-modal">
          ${EXTENSOES_DISCORD.map(cartao).join('')}
 </div>
 </div>`,
    aoAbrir: (m, fechar) => {
      m.querySelector('#filtros-ext-modal').addEventListener('click', (ev) => {
        const bt = ev.target.closest('[data-filtro-ext]');
        if (!bt) return;
        const f = bt.dataset.filtroExt;
        m.querySelectorAll('[data-filtro-ext]').forEach((x) => x.classList.toggle('ativo', x === bt));
        m.querySelectorAll('[data-ext-card]').forEach((c) => {
          const id = c.dataset.extCard;
          const vis = f === 'Todas' || (f === 'Adicionadas' ? extensoesAtivas.has(id) : c.dataset.grupo === f);
          c.hidden = !vis;
        });
      });

      m.querySelector('#grade-ext-modal').addEventListener('click', (ev) => {
        const idAtivar = ev.target.closest('[data-ativar-ext]')?.dataset.ativarExt || ev.target.closest('[data-abrir-ext]')?.dataset.abrirExt;
        if (!idAtivar) return;
        extensoesAtivas.add(idAtivar);
        ws.updateToolbox(criarToolboxDiscord(extensoesAtivas));
        corrigirScrollFlyout(ws);
        const extObj = EXTENSOES_DISCORD.find((x) => x.id === idAtivar);
        fechar();
        setTimeout(() => {
          const tb = ws.getToolbox();
          const item = tb?.getToolboxItems?.().find((i) => i.getName?.() === extObj?.nome);
          if (item) tb.setSelectedItem(item);
        }, 50);
        avisar(`Extensão "${extObj?.nome}" aberta na paleta de blocos!`, 'ok', 2600, 'extension');
      });
    }
  });
}

function abrirModalPlataformas() {
  const plataformas = [
    { nome: 'ArduBlock Studio', url: 'https://ardublockstudio.web.app/', desc: 'Programação visual em blocos para Arduino, robótica educacional e IoT.', cor: '#0284C7' },
    { nome: 'BlocosIA Studio', url: 'http://blocosiastudio.app/', desc: 'Ambiente criativo de programação em blocos com Inteligência Artificial.', cor: '#6E56CF' },
    { nome: 'Vector3D Pro', url: 'http://vector3dpro.app/', desc: 'Modelagem e design vetorial 3D interativo direto no navegador.', cor: '#DB2777' },
    { nome: 'TinkerKids', url: 'https://tinkerkids.web.app/', desc: 'Plataforma educacional Maker e tecnologia criativa para crianças e jovens.', cor: '#D97706' },
    { nome: 'AppWeb Studio', url: 'https://appwebstudio.web.app/', desc: 'Criação visual e desenvolvimento de aplicações web modernas.', cor: '#059669' },
    { nome: 'ViolãoPro Studio', url: 'http://violaoprostudio.web.app/', desc: 'Estúdio interativo para aprendizado e prática de violão e música.', cor: '#EA580C' }
  ];

  abrirModal({
    titulo: `${ic('apps')} Nossas Plataformas & Canal Oficial — Prof. Iago Lira`,
    classe: 'grande',
    corpo: `
 <div style="display:flex;flex-direction:column;gap:14px">
 <p class="sutil" style="margin:0;font-size:13.5px">Conheça todas as plataformas educacionais e criativas do nosso ecossistema:</p>
 <div class="grade-ext">
          ${plataformas.map((p) => `
 <div class="ext-card" style="--cor:${p.cor}">
 <b style="font-size:15px;color:var(--texto)">${esc(p.nome)}</b>
 <p>${esc(p.desc)}</p>
 <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" class="btn pequeno primario" style="text-decoration:none;margin-top:auto">${ic('open_in_new')} Acessar Plataforma</a>
 </div>
 `).join('')}
 </div>
 <a href="https://www.youtube.com/@prof.iagolira" target="_blank" rel="noopener noreferrer" style="text-decoration:none;color:#fff;background:linear-gradient(135deg,#DC2626,#991B1B);border-radius:14px;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
 <div style="display:flex;align-items:center;gap:10px">
 <span class="ms" style="font-size:30px">smart_display</span>
 <div>
 <b style="font-size:15px;display:block">Canal Oficial no YouTube — Prof. Iago Lira (@prof.iagolira)</b>
 <span style="font-size:12.5px;color:#FEE2E2">Aulas, tutoriais passo a passo e novidades de todas as plataformas!</span>
 </div>
 </div>
 <span style="background:#fff;color:#991B1B;padding:6px 14px;border-radius:999px;font-weight:900;font-size:12.5px">Abrir Canal no YouTube →</span>
 </a>
 </div>`,
    rodape: '<button class="btn primario" data-fechar-plat>Fechar</button>',
    aoAbrir: (m, fechar) => {
      m.querySelector('[data-fechar-plat]').onclick = fechar;
    }
  });
}

function abrirModalExemplos() {
  const exemplos = [
    {
      id: 'guardiao',
      titulo: '1. Bot Principal: Limpar Outros Slash + Usar em 1 Servidor + Comando /global',
      tag: 'Guild ID -> Global',
      desc: 'Ao clicar na Bandeira Verde, limpa os comandos Slash antigos na API da Discord, registra /info e /global APENAS no seu servidor de testes (Guild ID) e permite enviar globalmente para outros servidores.',
      cogIdx: 0
    },
    {
      id: 'moderacao_pura',
      titulo: '2. ModerationCog: Filtro Palavrão + Anti-Flood + /limpar Real',
      tag: 'POST /bulk-delete',
      desc: 'Módulo de moderação com ProfanityFilter anti-leetspeak, AntiFloodManager e comando /limpar para apagar mensagens reais do canal na Discord.',
      cogIdx: 1
    },
    {
      id: 'dj_musica',
      titulo: '3. MusicCog: Comandos /entrar, !entrar, /tocar e /sair (Voice v8 AEAD)',
      tag: 'Opcode 4 + Auto-Canal Voz',
      desc: 'Detecta automaticamente o canal de voz onde você está (ou o 1º canal de voz do servidor), entra no canal de voz via Opcode 4 e toca áudio 48kHz.',
      cogIdx: 2
    },
    {
      id: 'slash_global',
      titulo: '4. SlashLocalGlobal: /limpar_slash (Intents Mínimas, 15 Intents Comentadas)',
      tag: 'PUT /commands []',
      desc: 'Usa apenas Intents.none() / guilds=True (todas as outras 15 Intents comentadas) e Cooldown de 10s para limpar comandos Slash antigos na API v10.',
      cogIdx: 3
    },
    {
      id: 'anti_ratelimit',
      titulo: '5. AntiRateLimitCog: Muitas Conexões Simultâneas + Cooldown + Auto-Retry 429',
      tag: 'Semaphore(3) + Defer + Retry-After',
      desc: 'Arquitetura de 4 camadas para suportar dezenas de usuários ao mesmo tempo: Cooldown na memória, Semáforo de Concorrência (3x), Defer (15 min) e Auto-Retry 429.',
      cogIdx: 4
    }
  ];

  abrirModal({
    titulo: `${ic('rocket_launch')} Exemplos Prontos do Blocord (Organizados Sem Sobreposição)`,
    classe: 'grande',
    corpo: `<div class="grade-ext">${exemplos.map((ex) => `
 <div class="ext-card" style="--cor:#4B3FD8">
 <div class="ext-tags"><span>${esc(ex.tag)}</span></div>
 <b style="font-size:15px">${esc(ex.titulo)}</b>
 <p>${esc(ex.desc)}</p>
 <button class="btn pequeno primario" data-carregar-ex="${ex.cogIdx}">${ic('play_arrow')} Abrir nos Blocos</button>
 </div>
 `).join('')}</div>`,
    aoAbrir: (m, fechar) => {
      m.querySelectorAll('[data-carregar-ex]').forEach((bt) => {
        bt.addEventListener('click', () => {
          const idx = Number(bt.dataset.carregarEx);
          sincronizarCogAtual();
          cogAtual = cogs[idx] || cogs[0];
          renderListaCogs();
          carregarCogNoWorkspace(cogAtual);
          fechar();
          avisar(`Exemplo "${cogAtual.nome}" carregado e organizado em colunas!`, 'ok');
        });
      });
    }
  });
}

function acionarBandeiraVerde() {
  runtime.botRodando = true;
  runtime.tocarSomEstudio('vitoria');
  $('#btn-bandeira').classList.add('ativo');

  const { token, guildId } = runtime.lerCredenciaisDaTela();
  if (!token || token.length < 20) {
    runtime.atualizarStatusPainel('Cole seu Bot Token e o ID do Servidor (Guild ID) acima para executar direto na Discord!', '#FDE047');
    avisar('Cole seu Bot Token e o ID do Servidor no painel direito para conectar à Discord!', 'aviso', 3600, 'key');
    return;
  }

  runtime.conectarBotTokenReal(token, guildId);
  avisar('Conectando e executando blocos diretamente na Discord API v10!', 'ok', 2800, 'bolt');
}

function pararBot() {
  runtime.botRodando = false;
  runtime.desconectarGatewayReal();
  runtime.tocarSomEstudio('alerta');
  $('#btn-bandeira').classList.remove('ativo');
  $('#ponto-status-bot').style.background = '#F23F43';
  $('#texto-status-bot').textContent = 'BOT DESCONECTADO (Parado)';
  runtime.atualizarStatusPainel('Conexão Gateway v10 encerrada. Clique em "Executar na Discord" para reconectar.', '#FCA5A5');
  avisar('Bot desconectado da Discord.', 'aviso', 2400, 'stop_circle');
}

function instalarDivisorRedimensionavel() {
  const div = $('#divisor-redimensionavel');
  let arrastando = false;
  div.addEventListener('pointerdown', (e) => {
    arrastando = true;
    div.classList.add('arrastando');
    div.setPointerCapture(e.pointerId);
  });
  div.addEventListener('pointermove', (e) => {
    if (!arrastando) return;
    const larguraDir = Math.max(310, Math.min(window.innerWidth * 0.58, window.innerWidth - e.clientX - 10));
    document.documentElement.style.setProperty('--lado-w', `${Math.round(larguraDir)}px`);
    if (ws) Blockly.svgResize(ws);
  });
  const parar = () => {
    if (!arrastando) return;
    arrastando = false;
    div.classList.remove('arrastando');
    if (ws) Blockly.svgResize(ws);
  };
  div.addEventListener('pointerup', parar);
  div.addEventListener('pointercancel', parar);
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    // Migra eventual token antigo do localStorage para sessionStorage e limpa do localStorage permanente
    const tkSalvo = sessionStorage.getItem('blocord_discord_token') || localStorage.getItem('blocord_discord_token') || localStorage.getItem('blocosia_discord_token') || '';
    localStorage.removeItem('blocord_discord_token');
    localStorage.removeItem('blocosia_discord_token');
    if (tkSalvo) sessionStorage.setItem('blocord_discord_token', tkSalvo);

    const gSalvo = localStorage.getItem('blocord_discord_guild_id') || localStorage.getItem('blocosia_discord_guild_id') || '';
    const cSalvo = localStorage.getItem('blocord_discord_channel_id') || localStorage.getItem('blocosia_discord_channel_id') || '';
    const pSalvo = localStorage.getItem('blocord_proxy_cors') || '';
    if (tkSalvo && $('#input-token-real')) $('#input-token-real').value = tkSalvo;
    if (gSalvo && $('#input-guild-id-real')) $('#input-guild-id-real').value = gSalvo;
    if (cSalvo && $('#input-canal-id-real')) $('#input-canal-id-real').value = cSalvo;
    if (pSalvo && $('#input-proxy-cors')) $('#input-proxy-cors').value = pSalvo;
  } catch (e) {}

  iniciarBlockly();
  renderListaCogs();
  carregarCogNoWorkspace(cogAtual);
  instalarDivisorRedimensionavel();
  runtime.lerCredenciaisDaTela();
  runtime.renderizarFeedDiscordReal();

  // Sem login: o editor abre direto. O GitHub de cada pessoa é usado só para rodar o bot.
  setTimeout(() => {
    if (ws) {
      Blockly.svgResize(ws);
      organizarBlocosSemSobreposicao(ws, Blockly, 'colunas');
      corrigirScrollFlyout(ws);
    }
  }, 60);
  instalarPainelGitHub({
    obterCogs: () => { sincronizarCogAtual(); return cogs; },
    obterPrefixo: () => $('#input-prefixo-bot')?.value || '!',
    obterNome: () => $('#titulo')?.value || 'Meu bot',
    abrirModal,
    avisar
  });

  $('#input-token-real')?.addEventListener('input', () => runtime.lerCredenciaisDaTela());
  $('#input-guild-id-real')?.addEventListener('input', () => runtime.lerCredenciaisDaTela());
  $('#input-canal-id-real')?.addEventListener('input', () => runtime.lerCredenciaisDaTela());
  $('#input-proxy-cors')?.addEventListener('input', () => runtime.lerCredenciaisDaTela());

  $('#btn-ajuda-cors')?.addEventListener('click', abrirModalAjudaCors);
  $('#btn-testar-proxy')?.addEventListener('click', () => testarProxyCorsUrl($('#input-proxy-cors')?.value));
  $('#btn-tutoriais')?.addEventListener('click', abrirModalAjudaCors);

  $('#btn-organizar-topo')?.addEventListener('click', () => {
    if (ws) {
      organizarBlocosSemSobreposicao(ws, Blockly, 'colunas');
      sincronizarCogAtual();
      avisar('Blocos organizados sem sobreposição!', 'ok', 2200, 'auto_awesome');
    }
  });

  $('#btn-toggle-credenciais')?.addEventListener('click', () => {
    const card = $('#painel-credenciais-discord');
    const icone = $('#icone-toggle-cred');
    if (card) {
      const recolhido = card.classList.toggle('recolhido');
      if (icone) icone.textContent = recolhido ? 'expand_more' : 'expand_less';
    }
  });

  $('#btn-limpar-credenciais')?.addEventListener('click', () => {
    runtime.limparCredenciaisSessao();
  });

  $('#btn-listar-canais')?.addEventListener('click', () => {
    runtime.listarCanaisTextoDoServidor('', false);
  });

  $('#select-canal-servidor')?.addEventListener('change', (e) => {
    const val = String(e.target.value || '').trim();
    if (val) {
      const inp = $('#input-canal-id-real');
      if (inp) inp.value = val;
      runtime.lerCredenciaisDaTela();
      avisar(`Canal de texto selecionado: ${val}`, 'ok', 2400, 'tag');
    }
  });

  $('#btn-convidar-bot-perm')?.addEventListener('click', () => {
    const url = runtime.gerarUrlConvitePermissaoBot('8');
    if (!url) {
      avisar('Cole o Bot Token no campo 1 primeiro para identificar o Application ID do seu Bot!', 'aviso');
      return;
    }
    abrirModal({
      titulo: `${ic('verified_user')} Resolver Erro 403 (Forbidden) no Canal da Discord`,
      classe: 'grande',
      corpo: `
 <div style="display:flex;flex-direction:column;gap:12px;font-size:13.5px;line-height:1.45">
 <div style="padding:12px;border-radius:12px;background:#FFF1F2;border:1px solid #FECDD3;color:#881337">
 <b>Por que a Discord retornou <code>POST /channels/.../messages 403 (Forbidden)</code>?</b>
 <p style="margin:4px 0 0">Na API v10 da Discord, o código <b>403 Forbidden</b> ao enviar mensagem em um canal acontece por um destes 3 motivos:</p>
 <ol style="margin:6px 0 0;padding-left:20px">
 <li><b>Falta do escopo <code>bot</code> ou permissão no Servidor (<code>50001 Missing Access</code> / <code>50013 Missing Permissions</code>):</b> O bot foi adicionado apenas com <code>applications.commands</code> (por isso os comandos Slash funcionam), mas não tem permissão de <b>Ver Canal</b> + <b>Enviar Mensagens</b> + <b>Inserir Links</b> no canal.</li>
 <li><b>Canal Privado:</b> O canal <code>${esc(runtime.canalIdReal || 'informado')}</code> é restrito a cargos específicos e o cargo do seu Bot não está marcado nas permissões daquele canal.</li>
 <li><b>ID de Categoria ou Servidor no lugar do Canal:</b> O número colado no campo 3 é o ID de uma Categoria, Canal de Voz ou do próprio Servidor.</li>
 </ol>
 </div>

 <div style="padding:12px;border-radius:12px;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46">
 <b>Passo 1 (Recomendado): Autorizar o Bot com Permissões Completas no Servidor</b>
 <p style="margin:4px 0 8px">Clique no botão abaixo para abrir a tela oficial da Discord já com o seu <code>client_id</code> e conceder permissão de <b>Administrador (Enviar Mensagens + Ver Canais + Gerenciar Mensagens)</b> ao seu Bot neste servidor:</p>
 <a href="${esc(url)}" target="_blank" rel="noopener" class="btn primario" style="display:inline-flex;text-decoration:none">${ic('open_in_new')} Autorizar Bot na Discord com Permissão Total (Corrige 403)</a>
 </div>

 <div style="padding:12px;border-radius:12px;background:#F4F2FF;border:1px solid #D9D4FF">
 <b style="color:var(--roxo)">Passo 2: Escolher um Canal de Texto Válido Automaticamente</b>
 <p style="margin:4px 0 8px">Clique abaixo para buscar via <code>GET /guilds/{id}/channels</code> apenas os canais de texto reais (<code>#</code>) do seu servidor e preencher o campo 3 automaticamente:</p>
 <button type="button" class="btn pequeno primario" id="btn-modal-listar-canais">${ic('sync')} Buscar e Selecionar Canal de Texto Válido Agora</button>
 </div>
 </div>`,
      rodape: '<button class="btn" data-fechar-403>Fechar</button>',
      aoAbrir: (m, fechar) => {
        m.querySelector('[data-fechar-403]').onclick = fechar;
        m.querySelector('#btn-modal-listar-canais')?.addEventListener('click', async () => {
          await runtime.listarCanaisTextoDoServidor('', false);
          fechar();
        });
      }
    });
  });

  $('#btn-api-limpar-slash')?.addEventListener('click', () => {
    runtime.limparComandosSlashNaDiscord('ambos');
  });

  $('#btn-api-sync-local')?.addEventListener('click', () => {
    runtime.sincronizarSlashApenasNoServidor('', 'ambos');
  });

  $('#btn-api-sync-global')?.addEventListener('click', () => {
    runtime.sincronizarSlashGlobalmente('', true);
  });

  $('#btn-consultar-slash-discord')?.addEventListener('click', () => {
    runtime.consultarComandosAtuaisNaDiscord();
  });

  const btnArq = $('#btn-arquivo'), menuArq = $('#menu-arquivo');
  btnArq.addEventListener('click', (e) => {
    e.stopPropagation();
    menuArq.hidden = !menuArq.hidden;
  });
  document.addEventListener('click', () => { menuArq.hidden = true; });

  function mudarAbaPrincipal(aba) {
    sincronizarCogAtual();
    $$('.aba-btn').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
    ['codigo', 'embeds', 'sons', 'python', 'wiki', 'api'].forEach((id) => {
      const el = $(`#aba-${id}`);
      if (el) {
        el.hidden = id !== aba;
        el.classList.toggle('ativa', id === aba);
      }
    });
    if (aba === 'codigo' && ws) setTimeout(() => { Blockly.svgResize(ws); corrigirScrollFlyout(ws); }, 20);
    if (aba === 'sons') runtime.atualizarPainelMusicaUI();
    if (aba === 'python' || aba === 'api') atualizarCodigoPython();
  }

  menuArq.addEventListener('click', (e) => {
    const acao = e.target.closest('[data-acao]')?.dataset.acao;
    if (!acao) return;
    menuArq.hidden = true;
    if (acao === 'novo') {
      ws.clear();
      sincronizarCogAtual();
      avisar('Workspace limpo para novo projeto!', 'ok');
    } else if (acao === 'salvar-local') {
      sincronizarCogAtual();
      try { localStorage.setItem('blocord_autosave', JSON.stringify({ titulo: $('#titulo').value, cogs })); } catch (er) {}
      avisar('Projeto salvo no navegador!', 'ok', 2200, 'save');
    } else if (acao === 'baixar-json') {
      sincronizarCogAtual();
      const blob = new Blob([JSON.stringify({ titulo: $('#titulo').value, api: DISCORD_API_REGISTRY, cogs }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = ($('#titulo').value || 'bot').toLowerCase().replace(/\s+/g, '-') + '.blocord';
      a.click();
      avisar('Arquivo .blocord baixado!', 'ok', 2200, 'download');
    } else if (acao === 'exportar-py') {
      mudarAbaPrincipal('python');
    } else if (acao === 'abrir-api') {
      mudarAbaPrincipal('api');
    } else if (acao === 'plataformas') {
      abrirModalPlataformas();
    }
  });

  $('#input-carregar-projeto').addEventListener('change', (ev) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const p = JSON.parse(r.result);
        if (Array.isArray(p.cogs) && p.cogs.length) {
          cogs.splice(0, cogs.length, ...p.cogs);
          cogAtual = cogs[0];
          renderListaCogs();
          carregarCogNoWorkspace(cogAtual);
          avisar('Projeto carregado e organizado com sucesso!', 'ok');
        }
      } catch (er) { avisar('Arquivo inválido.', 'erro'); }
    };
    r.readAsText(f);
  });

  $$('.aba-btn').forEach((bt) => bt.addEventListener('click', () => mudarAbaPrincipal(bt.dataset.aba)));
  $('#btn-api-topo').addEventListener('click', () => mudarAbaPrincipal('api'));
  $('#btn-exportar-topo').addEventListener('click', () => mudarAbaPrincipal('python'));
  $('#btn-extensoes').addEventListener('click', abrirModalExtensoes);
  $('#btn-exemplos').addEventListener('click', abrirModalExemplos);

  $$('[data-view-mobile]').forEach((bt) => {
    bt.addEventListener('click', () => {
      const modo = bt.dataset.viewMobile;
      document.body.setAttribute('data-mobile-view', modo);
      $$('[data-view-mobile]').forEach((x) => x.classList.toggle('ativo', x === bt));
      if (ws) setTimeout(() => Blockly.svgResize(ws), 30);
    });
  });

  $('#btn-bandeira').addEventListener('click', () => {
    if (window.innerWidth <= 940 && document.body.getAttribute('data-mobile-view') === 'codigo') {
      document.body.setAttribute('data-mobile-view', 'discord');
      $$('[data-view-mobile]').forEach((x) => x.classList.toggle('ativo', x.dataset.viewMobile === 'discord'));
    }
    acionarBandeiraVerde();
  });
  $('#btn-parar').addEventListener('click', pararBot);

  $('#btn-compacto')?.addEventListener('click', () => {
    document.body.classList.remove('workspace-max');
    const btnRest = $('#btn-restaurar-layout');
    if (btnRest) btnRest.hidden = true;
    const ativo = document.body.classList.toggle('palco-compacto');
    $('#btn-compacto')?.classList.toggle('ligado', ativo);
    if (ws) setTimeout(() => Blockly.svgResize(ws), 30);
  });

  $('#btn-max-ws')?.addEventListener('click', () => {
    document.body.classList.remove('palco-compacto');
    $('#btn-compacto')?.classList.remove('ligado');
    const max = document.body.classList.toggle('workspace-max');
    $('#btn-max-ws')?.classList.toggle('ligado', max);
    const btnRest = $('#btn-restaurar-layout');
    if (btnRest) btnRest.hidden = !max;
    if (ws) setTimeout(() => Blockly.svgResize(ws), 30);
  });

  $('#btn-restaurar-layout')?.addEventListener('click', () => {
    document.body.classList.remove('workspace-max', 'palco-compacto', 'palco-cheio');
    $('#btn-max-ws')?.classList.remove('ligado');
    $('#btn-compacto')?.classList.remove('ligado');
    const btnRest = $('#btn-restaurar-layout');
    if (btnRest) btnRest.hidden = true;
    if (window.innerWidth <= 940) {
      document.body.setAttribute('data-mobile-view', 'dividido');
      $$('[data-view-mobile]').forEach((x) => x.classList.toggle('ativo', x.dataset.viewMobile === 'dividido'));
    }
    if (ws) setTimeout(() => Blockly.svgResize(ws), 30);
    avisar('Console Discord & Bandeira Verde restaurados!', 'ok', 2200, 'vertical_split');
  });

  $('#btn-tela-cheia').addEventListener('click', () => {
    const cheio = document.body.classList.toggle('palco-cheio');
    $('#btn-tela-cheia').innerHTML = ic(cheio ? 'fullscreen_exit' : 'fullscreen');
    if (ws) setTimeout(() => Blockly.svgResize(ws), 30);
  });

  $$('[data-palco-aba]').forEach((bt) => {
    bt.addEventListener('click', () => {
      const alvo = bt.dataset.palcoAba;
      $$('[data-palco-aba]').forEach((x) => x.classList.toggle('ativo', x === bt));
      $('#visao-palco-chat').hidden = alvo !== 'chat';
      $('#visao-palco-logs').hidden = alvo !== 'logs';
      $('#visao-palco-token').hidden = alvo !== 'token';
      if (alvo === 'token') runtime.consultarComandosAtuaisNaDiscord();
    });
  });

  $('#form-chat-discord').addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('#input-chat-discord');
    const texto = String(inp.value || '').trim();
    if (!texto) return;
    inp.value = '';
    const { channelId } = runtime.lerCredenciaisDaTela();
    if (!channelId || !/^\d{15,22}$/.test(channelId)) {
      avisar('Informe o ID do Canal de Texto (numérico) no campo 3 para enviar mensagens diretas!', 'aviso');
      return;
    }
    await runtime.enviarRespostaRealNaDiscord({ channelId }, { content: texto });
  });

  $('#btn-limpar-logs').addEventListener('click', () => {
    runtime.logsGateway.length = 0;
    $('#caixa-logs-gateway').innerHTML = '';
  });

  $('#input-nome-cog').addEventListener('input', (e) => {
    if (cogAtual) {
      cogAtual.nome = e.target.value.trim() || 'Cog';
      renderListaCogs();
      atualizarCodigoPython();
    }
  });

  $('#btn-add-novo-cog').addEventListener('click', () => {
    sincronizarCogAtual();
    const novo = {
      id: 'cog_' + Date.now(),
      nome: `CogCustom${cogs.length + 1}`,
      icone: '',
      blocos: {
        blocks: {
          languageVersion: 0,
          blocks: [{ type: 'evt_comando_slash_escopo', x: 30, y: 30, fields: { CMD: `cmd${cogs.length + 1}`, DESC: 'Novo comando Slash', ESCOPO: 'local' } }]
        }
      }
    };
    cogs.push(novo);
    cogAtual = novo;
    renderListaCogs();
    carregarCogNoWorkspace(cogAtual);
    avisar(`Módulo "${novo.nome}" criado!`, 'ok');
  });

  const syncEmbedPrevia = () => {
    $('#emb-prev-tit').textContent = $('#emb-titulo').value;
    $('#emb-prev-desc').textContent = $('#emb-desc').value;
    $('#emb-prev-box').style.borderLeftColor = $('#emb-cor').value;
    $('#emb-prev-btn').textContent = '' + ($('#emb-btn-txt').value || 'Botão');
  };
  ['emb-titulo', 'emb-desc', 'emb-cor', 'emb-btn-txt'].forEach((id) => $(`#${id}`).addEventListener('input', syncEmbedPrevia));

  $('#btn-inserir-bloco-embed').addEventListener('click', () => {
    mudarAbaPrincipal('codigo');
    const v = ws.getMetricsManager().getViewMetrics(true);
    Blockly.serialization.blocks.append({
      type: 'apa_embed',
      x: Math.round(v.left + 60),
      y: Math.round(v.top + 60),
      fields: { COR: '#5865F2' },
      inputs: {
        TITULO: { shadow: { type: 'txt', fields: { TEXT: $('#emb-titulo').value } } },
        DESC: { shadow: { type: 'txt', fields: { TEXT: $('#emb-desc').value } } }
      }
    }, ws);
    avisar('Bloco de Rich Embed criado no Workspace!', 'ok', 2400, 'palette');
  });

  $('#btn-testar-embed-chat').addEventListener('click', async () => {
    const { channelId } = runtime.lerCredenciaisDaTela();
    if (!channelId || !/^\d{15,22}$/.test(channelId)) {
      avisar('Informe o ID do Canal de Texto no painel direito para enviar o Embed na Discord!', 'aviso');
      return;
    }
    const corHex = parseInt(String($('#emb-cor').value || '#5865F2').replace('#', ''), 16) || 0x5865F2;
    await runtime.enviarRespostaRealNaDiscord({ channelId }, {
      embeds: [{
        title: $('#emb-titulo').value,
        description: $('#emb-desc').value,
        color: corHex,
        footer: { text: 'brazbot.py v2.0.0 · Discord API v10' }
      }],
      components: [{
        type: 1,
        components: [{
          type: 2,
          style: 1,
          label: $('#emb-btn-txt').value || 'Enviar Global ',
          custom_id: $('#emb-btn-id').value || 'btn_global'
        }]
      }]
    });
    avisar('Embed enviado diretamente no canal da Discord!', 'ok');
  });

  $('#btn-wiki-topo')?.addEventListener('click', () => mudarAbaPrincipal('wiki'));
  $('#btn-plataformas-topo')?.addEventListener('click', abrirModalPlataformas);

  $$('[data-wiki-carregar-cog]').forEach((bt) => {
    bt.addEventListener('click', () => {
      const idx = Number(bt.dataset.wikiCarregarCog || 0);
      sincronizarCogAtual();
      cogAtual = cogs[idx] || cogs[0];
      renderListaCogs();
      carregarCogNoWorkspace(cogAtual);
      mudarAbaPrincipal('codigo');
      avisar(`Exemplo "${cogAtual.nome}" carregado nos blocos!`, 'ok', 2600, 'bolt');
    });
  });

  $('#btn-tocar-acorde-teste')?.addEventListener('click', () => {
    runtime.tocarSomEstudio('vitoria');
    avisar('Acorde Opus 48kHz reproduzido no navegador!', 'ok', 2000, 'music_note');
  });

  $$('[data-tocar-estilo]').forEach((bt) => {
    bt.addEventListener('click', () => {
      const estilo = bt.dataset.tocarEstilo || 'lofi';
      const mapaBpm = { lofi: 110, synthwave: 124, chiptune: 135, ambient: 90 };
      runtime.iniciarPlayerMusicaNavegador(estilo, mapaBpm[estilo] || 110);
      avisar(`Tocando ${estilo.toUpperCase()} em 48kHz no navegador!`, 'ok', 2500, 'graphic_eq');
    });
  });

  $$('[data-dsp-filtro]').forEach((bt) => {
    bt.addEventListener('click', () => {
      const filtro = bt.dataset.dspFiltro || 'normal';
      runtime.aplicarFiltroDspNavegador(filtro);
      avisar(`Filtro DSP "${filtro.toUpperCase()}" aplicado em tempo real!`, 'ok', 2200, 'tune');
    });
  });

  $('#btn-player-pausar')?.addEventListener('click', () => {
    runtime.pausarOuRetomarMusicaNavegador('pausar');
    avisar('Música pausada (5 frames Opus de silêncio F8 FF FE enviados).', 'info', 2200);
  });

  $('#btn-player-retomar')?.addEventListener('click', () => {
    runtime.pausarOuRetomarMusicaNavegador('retomar');
    avisar('Música retomada!', 'ok', 2000);
  });

  $('#btn-player-pular')?.addEventListener('click', () => {
    runtime.pausarOuRetomarMusicaNavegador('pular');
    avisar('Pulando para a próxima faixa da fila!', 'ok', 2200);
  });

  $('#btn-entrar-voz-agora')?.addEventListener('click', async () => {
    const selVal = $('#select-canal-voz-servidor')?.value || 'auto';
    await runtime.entrarNoCanalDeVozReal(selVal, { guildId: runtime.guildIdReal });
  });

  $('#btn-sair-voz-agora')?.addEventListener('click', () => {
    runtime.sairDoCanalDeVozReal({ guildId: runtime.guildIdReal });
    avisar('Bot desconectado do canal de voz!', 'aviso', 2200);
  });

  $('#btn-player-parar')?.addEventListener('click', () => {
    runtime.pararMusicaNavegador(false);
    avisar('Player de música parado.', 'aviso', 2000);
  });

  $('#slider-vol-player')?.addEventListener('input', (e) => {
    runtime.volumeAtual = Number(e.target.value || 85);
    runtime.atualizarPainelMusicaUI();
  });

  $('#btn-inserir-bloco-musica')?.addEventListener('click', () => {
    mudarAbaPrincipal('codigo');
    const v = ws.getMetricsManager().getViewMetrics(true);
    Blockly.serialization.blocks.append({
      type: 'voz8_tocar_sintetizador',
      x: Math.round(v.left + 60),
      y: Math.round(v.top + 60),
      fields: { ESTILO: runtime.estiloMusicalAtual || 'lofi' },
      inputs: { BPM: { shadow: { type: 'math_number', fields: { NUM: runtime.bpmMusicalAtual || 110 } } } }
    }, ws);
    avisar('Bloco de Música 48kHz inserido no Workspace!', 'ok', 2400, 'music_note');
  });

  runtime.atualizarPainelMusicaUI();

  $('#btn-copiar-py').addEventListener('click', () => {
    const codigo = gerarCodigoPythonCompleto(cogs, $('#input-prefixo-bot')?.value || '!');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(codigo).then(() => avisar('Código Python copiado!', 'ok'));
    } else {
      const ta = document.createElement('textarea');
      ta.value = codigo;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      avisar('Código Python copiado!', 'ok');
    }
  });

  $('#btn-baixar-py').addEventListener('click', () => {
    const blob = new Blob([gerarCodigoPythonCompleto(cogs, $('#input-prefixo-bot')?.value || '!')], { type: 'text/x-python' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bot_blocord_brazbot.py';
    a.click();
    avisar('Arquivo bot_blocord_brazbot.py baixado!', 'ok');
  });

  $('#btn-salvar-api-config').addEventListener('click', () => {
    const rVer = $('#cfg-rest-ver').value.trim() || 'v10';
    const vVer = $('#cfg-voice-ver').value.trim() || 'v8';
    const lVer = $('#cfg-lib-ver').value.trim() || '2.0.0';
    const bUrl = $('#cfg-base-url').value.trim() || `https://discord.com/api/${rVer}`;
    atualizarVersaoApi({ restVersion: rVer, voiceVersion: vVer, libVersion: lVer, baseUrl: bUrl });
    $('#badge-versao-topo').textContent = `brazbot.py v${lVer} (${rVer})`;
    $('#badge-api-palco').textContent = `API ${rVer} Direta`;
    atualizarCodigoPython();
    avisar(`API Discord atualizada para ${rVer} / Voice ${vVer}!`, 'ok', 2600, 'hub');
  });

  $('#btn-registrar-bloco-dinamico').addEventListener('click', () => {
    const msg = $('#novo-bloco-msg').value.trim();
    const py = $('#novo-bloco-py').value.trim();
    if (!msg) return;
    const novoType = 'custom_api_' + Date.now();
    const temArg = msg.includes('%1');
    const novaDef = {
      type: novoType,
      message0: msg,
      args0: temArg ? [n('VAL')] : [],
      colour: CORES.resthttp,
      inputsInline: true,
      previousStatement: null,
      nextStatement: null
    };
    Blockly.common.defineBlocksWithJsonArray([novaDef]);
    DISCORD_API_REGISTRY.customBlocks.push({ type: novoType, msg, py });
    extensoesAtivas.add('resthttp');
    const extRest = EXTENSOES_DISCORD.find((x) => x.id === 'resthttp');
    const origConteudo = extRest.conteudo;
    extRest.conteudo = () => [...origConteudo(), blk(novoType, temArg ? { VAL: T('param') } : undefined)];
    ws.updateToolbox(criarToolboxDiscord(extensoesAtivas));
    mudarAbaPrincipal('codigo');
    const v = ws.getMetricsManager().getViewMetrics(true);
    Blockly.serialization.blocks.append({ type: novoType, x: Math.round(v.left + 60), y: Math.round(v.top + 60) }, ws);
    avisar('Novo bloco da API registrado no Blockly e inserido no código!', 'ok', 3000, 'add_circle');
  });
});
