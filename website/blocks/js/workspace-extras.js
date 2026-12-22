// =============================================================================
// workspace-extras.js — CategoriaBolinha, Scroll Completo do Flyout (Blockly v13),
//                       Organização Automática Sem Sobreposição (Colunas),
//                       Busca no Topo do Flyout e Mochila de Scripts.
// =============================================================================
import { ESPACO_BUSCA, comEspacoRolagem } from './cores-e-construtores.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const ic = (nome, extra = '') => `<span class="ms ${extra}" aria-hidden="true">${nome}</span>`;
const MARGEM = 24;

function ret(x) {
  const r = x.getBoundingRectangle();
  return { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top };
}

const sobrepoe = (a, b, m = MARGEM) =>
  a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

export function lugarLivre(r, outros) {
  if (!outros.some((o) => sobrepoe(r, o))) return null;
  const cands = [];
  for (const o of outros) {
    cands.push(
      [r.x, o.y + o.h + MARGEM + 2],
      [o.x + o.w + MARGEM + 2, r.y],
      [o.x, o.y + o.h + MARGEM + 2],
      [o.x + o.w + MARGEM + 2, o.y]
    );
  }
  let melhor = null, md = Infinity;
  for (const [x, y] of cands) {
    const d = Math.hypot(x - r.x, y - r.y);
    if (d >= md) continue;
    const q = { x, y, w: r.w, h: r.h };
    if (!outros.some((o) => sobrepoe(q, o))) {
      melhor = [x, y];
      md = d;
    }
  }
  if (melhor) return melhor;
  for (let raio = 48; raio < 4000; raio += 48) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const x = r.x + Math.cos(a) * raio;
      const y = r.y + Math.sin(a) * raio;
      const q = { x, y, w: r.w, h: r.h };
      if (!outros.some((o) => sobrepoe(q, o))) return [x, y];
    }
  }
  return null;
}

// =============================================================================
// Comando Oficial para Organizar Blocos e Evitar Sobreposição nos Exemplos
// =============================================================================
export function organizarBlocosSemSobreposicao(ws, Blockly, modo = 'colunas') {
  if (!ws) return;
  try { Blockly.svgResize(ws); } catch (e) {}
  const lista = ws.getTopBlocks(false).filter((b) => !b.isInsertionMarker?.() && !b.isDeadOrDying?.());
  if (!lista.length) return;

  try {
    const itens = lista.map((b, i) => ({ b, r: ret(b), i }));
    // Se os blocos ainda não têm largura/altura medida (ex: container oculto), aguarda próximo frame
    if (itens.some((it) => !Number.isFinite(it.r.w) || it.r.w <= 0)) return;

    itens.sort((a, b) => (Math.abs(a.r.y - b.r.y) < 40 ? a.r.x - b.r.x : a.r.y - b.r.y));

    const ox = 28;
    const oy = 24;
    const GAP_Y = 34;
    const GAP_X = 44;

    if (modo === 'uma_coluna') {
      let y = oy;
      for (const it of itens) {
        const atual = ret(it.b);
        const dx = ox - atual.x;
        const dy = y - atual.y;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) it.b.moveBy(dx, dy);
        y += Math.max(48, atual.h) + GAP_Y;
      }
    } else {
      const maxColHeight = 520;
      let x = ox;
      let y = oy;
      let largColuna = 0;

      for (const it of itens) {
        const atual = ret(it.b);
        const w = Math.max(180, atual.w);
        const h = Math.max(48, atual.h);
        if (y > oy && y + h > oy + maxColHeight) {
          x += largColuna + GAP_X;
          y = oy;
          largColuna = 0;
        }
        const dx = x - atual.x;
        const dy = y - atual.y;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) it.b.moveBy(dx, dy);
        y += h + GAP_Y;
        largColuna = Math.max(largColuna, w);
      }
    }
    try { ws.scroll(16, 16); } catch (e) {}
  } catch (e) {
    try { ws.cleanUp?.(); } catch (er) {}
  }
}

export function instalarAntiSobreposicaoWorkspace(ws, Blockly) {
  let ocupado = false;
  let timer = null;

  ws.addChangeListener((e) => {
    if (ocupado || !ws.rendered) return;
    const E = Blockly.Events;
    if (
      (e.type === E.BLOCK_DRAG && !e.isStart) ||
      (e.type === E.BLOCK_CREATE && !e.isUiEvent && e.recordUndo !== false)
    ) {
      const blockId = e.blockId;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (ocupado || ws.isDragging?.()) return;
        const bloco = ws.getBlockById(blockId)?.getRootBlock?.();
        if (!bloco || bloco.isDeadOrDying?.()) return;
        const lista = ws.getTopBlocks(false).filter((b) => !b.isInsertionMarker?.() && !b.isDeadOrDying?.());
        if (lista.length < 2) return;
        ocupado = true;
        try {
          const r = ret(bloco);
          const outros = lista.filter((b) => b !== bloco).map(ret);
          const livre = lugarLivre(r, outros);
          if (livre) {
            bloco.moveBy(livre[0] - r.x, livre[1] - r.y, ['sem-sobrepor']);
          }
        } catch (err) {} finally {
          ocupado = false;
        }
      }, 45);
    }
  });
}

export function registrarCategoriaBolinha(Blockly) {
  class CategoriaBolinha extends Blockly.ToolboxCategory {
    createIconDom_() {
      const d = document.createElement('div');
      d.className = 'cat-bolinha';
      d.style.background = this.colour_;
      return d;
    }
    addColourBorder_() {}
    setSelected(sel) {
      super.setSelected(sel);
      if (this.rowDiv_) this.rowDiv_.style.backgroundColor = '';
    }
    openIcon_() {}
    closeIcon_() {}
  }
  Blockly.registry.register(
    Blockly.registry.Type.TOOLBOX_ITEM,
    Blockly.ToolboxCategory.registrationName,
    CategoriaBolinha,
    true
  );
}

export function corrigirScrollFlyout(ws) {
  const f = ws?.getToolbox?.()?.getFlyout?.();
  const fws = f?.getWorkspace?.();
  if (!f || !fws) return;
  if (!f._biaScrollPatched) {
    f._biaScrollPatched = true;
    const mm = fws.getMetricsManager?.();
    if (mm && typeof mm.getContentMetrics === 'function') {
      const orig = mm.getContentMetrics.bind(mm);
      mm.getContentMetrics = function (inWorkspaceCoordinates) {
        const base = orig(inWorkspaceCoordinates);
        const scale = inWorkspaceCoordinates ? 1 : (fws.scale || 1);
        const bbox = fws.getBlocksBoundingBox?.() || { top: 0, bottom: 0, left: 0, right: 200 };
        let svgBottom = 0;
        try {
          const cBox = fws.getCanvas?.()?.getBBox?.();
          if (cBox) svgBottom = cBox.y + cBox.height;
        } catch (e) {}
        const maxBottom = Math.max(bbox.bottom || 0, svgBottom, 0) + 140;
        const minTop = Math.min(0, bbox.top || 0);
        return {
          ...base,
          top: minTop * scale,
          height: Math.max(base.height || 0, (maxBottom - minTop) * scale)
        };
      };
    }
    if (typeof f.show === 'function') {
      const origShow = f.show.bind(f);
      f.show = function (xmlList) {
        const lista = Array.isArray(xmlList) ? comEspacoRolagem(xmlList) : xmlList;
        const r = origShow(lista);
        try {
          fws.resizeContents?.();
          f.scrollbar?.resize?.();
          setTimeout(() => {
            try { fws.resizeContents?.(); f.scrollbar?.resize?.(); } catch (e) {}
          }, 25);
        } catch (e) {}
        return r;
      };
    }
  }
  try { fws.resizeContents?.(); f.scrollbar?.resize?.(); } catch (e) {}
}

export function instalarBuscaFlyout(ws, Blockly, raiz) {
  const caixa = document.createElement('div');
  caixa.className = 'busca-blocos';
  caixa.hidden = true;
  caixa.innerHTML = `<span class="ms" aria-hidden="true">search</span><input type="search" autocomplete="off" spellcheck="false" placeholder="Procurar bloco…" aria-label="Procurar bloco">`;
  raiz.appendChild(caixa);
  const inp = caixa.querySelector('input');
  let cat = null;
  let interagindoComBusca = false;

  const tw = new Blockly.Workspace(), textos = new Map();
  function textoDe(it) {
    if (it?.kind !== 'block' || !it.type) return '';
    let s = textos.get(it.type);
    if (s == null) {
      try { const bl = tw.newBlock(it.type); s = bl.toString(); bl.dispose(false); } catch (e) { s = ''; }
      s = norm(`${s} ${it.type.replace(/_/g, ' ')}`);
      textos.set(it.type, s);
    }
    return s;
  }

  const toolbox = () => ws.getToolbox?.();
  const flyout = () => toolbox()?.getFlyout?.();
  const categorias = () => (toolbox()?.getToolboxItems?.() || []).filter((c) => c.isSelectable?.() && c.getContents);
  const conteudoDe = (c) => {
    let x = c?.getContents?.();
    if (typeof x === 'string') {
      const cb = ws.getToolboxCategoryCallback(x);
      try { x = cb ? cb(ws) : []; } catch (e) { x = []; }
    }
    return Array.isArray(x) ? x : [];
  };

  function protegerComponentes() {
    const tb = toolbox();
    if (tb && !tb._buscaBloqueioPatch) {
      tb._buscaBloqueioPatch = true;
      const origClear = tb.clearSelection.bind(tb);
      tb.clearSelection = function () {
        if (interagindoComBusca || document.activeElement === inp || (caixa && !caixa.hidden && (caixa.contains(document.activeElement) || caixa.matches(':hover')))) {
          return;
        }
        return origClear();
      };
      if (typeof tb.isClickInside_ === 'function') {
        const origTbInside = tb.isClickInside_.bind(tb);
        tb.isClickInside_ = function (e) {
          if (caixa && caixa.contains(e.target)) return true;
          return origTbInside(e);
        };
      }
    }
    const f = flyout();
    if (f && !f._buscaBloqueioPatch) {
      f._buscaBloqueioPatch = true;
      const origHide = f.hide.bind(f);
      f.hide = function () {
        if (interagindoComBusca || document.activeElement === inp || (caixa && !caixa.hidden && (caixa.contains(document.activeElement) || caixa.matches(':hover')))) {
          return;
        }
        return origHide();
      };
      if (typeof f.isClickInside_ === 'function') {
        const origFlyoutInside = f.isClickInside_.bind(f);
        f.isClickInside_ = function (e) {
          if (caixa && caixa.contains(e.target)) return true;
          return origFlyoutInside(e);
        };
      }
    }
  }

  const posicionar = () => {
    corrigirScrollFlyout(ws);
    protegerComponentes();
    const f = flyout();
    if (!cat || !f?.isVisible?.()) { caixa.hidden = true; return; }
    caixa.hidden = false;
    caixa.style.left = `${(toolbox().getWidth?.() || 68) + 8}px`;
    caixa.style.width = `${Math.max(170, (f.getWidth?.() || 240) - 18)}px`;
  };

  const pararEvento = (e) => {
    interagindoComBusca = true;
    e.stopPropagation();
  };
  ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend'].forEach((ev) => {
    caixa.addEventListener(ev, pararEvento);
  });
  caixa.addEventListener('click', (e) => {
    e.stopPropagation();
    if (document.activeElement !== inp) inp.focus();
  });
  inp.addEventListener('focus', () => { interagindoComBusca = true; });
  inp.addEventListener('blur', () => { setTimeout(() => { interagindoComBusca = false; }, 200); });

  const filtrar = () => {
    const f = flyout();
    if (!f || !cat) return;
    const q = norm(inp.value.trim());
    const base = conteudoDe(cat).filter((x) => !(x.kind === 'sep' && String(x.gap) === ESPACO_BUSCA.gap) && !(x.kind === 'label' && x.text === ' '));
    let itens;
    if (!q) {
      itens = comEspacoRolagem([ESPACO_BUSCA, ...base]);
    } else {
      const termos = q.split(/\s+/);
      const bate = (it) => { const s = textoDe(it); return s && termos.every((w) => s.includes(w)); };
      const aqui = base.filter(bate);
      if (aqui.length) {
        itens = comEspacoRolagem([ESPACO_BUSCA, ...aqui]);
      } else {
        const vistos = new Set(), fora = [];
        for (const c of categorias()) {
          if (c === cat) continue;
          for (const it of conteudoDe(c)) {
            if (bate(it) && !vistos.has(it.type)) { vistos.add(it.type); fora.push(it); }
          }
        }
        itens = comEspacoRolagem([
          ESPACO_BUSCA,
          { kind: 'label', text: fora.length ? 'Achei em outras categorias:' : 'Nenhum bloco encontrado.' },
          ...fora.slice(0, 35)
        ]);
      }
    }
    try { f.show(itens); } catch (e) {}
    posicionar();
  };

  inp.addEventListener('input', filtrar);
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      inp.value = '';
      filtrar();
      interagindoComBusca = false;
      inp.blur();
    }
  });

  ws.addChangeListener((e) => {
    if (e.type !== Blockly.Events.TOOLBOX_ITEM_SELECT) return;
    cat = e.newItem ? (categorias().find((c) => c.getName?.() === e.newItem) || toolbox()?.getToolboxItemById?.(e.newItem) || null) : null;
    if (inp.value) inp.value = '';
    interagindoComBusca = false;
    setTimeout(posicionar, 0);
  });
  window.addEventListener('resize', () => setTimeout(posicionar, 50));
  setTimeout(() => {
    corrigirScrollFlyout(ws);
    protegerComponentes();
  }, 0);
}

export function instalarMochilaWorkspace(ws, Blockly, raiz, avisar) {
  const CHAVE = 'blocord_mochila';
  let itens = [];
  try { itens = JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch (e) { itens = []; }

  const bt = document.createElement('button');
  bt.className = 'mochila-btn';
  bt.id = 'btn-mochila';
  bt.type = 'button';
  bt.title = 'Mochila: clique com o botão direito num bloco para guardar ou clique aqui para abrir.';
  bt.innerHTML = `<span class="mochila-icone">${ic('backpack', 'cheio')}</span><span class="mochila-qtd">0</span><span class="mochila-dica">Mochila de blocos</span>`;
  raiz.appendChild(bt);

  const atualizarBtn = () => {
    bt.querySelector('.mochila-qtd').textContent = String(itens.length);
    bt.classList.toggle('vazia', !itens.length);
  };
  atualizarBtn();

  const salvarMochila = () => {
    atualizarBtn();
    try { localStorage.setItem(CHAVE, JSON.stringify(itens)); } catch (e) {}
  };

  const guardarNaMochila = (bloco) => {
    if (!bloco || bloco.isShadow()) return;
    try {
      const json = Blockly.serialization.blocks.save(bloco, {
        addCoordinates: false,
        addInputBlocks: true,
        addNextBlocks: true,
        doFullSerialization: true,
        saveIds: false
      });
      itens.unshift({ b: json, t: bloco.toString(60).replace(/\s+/g, ' ').trim(), q: Date.now() });
      if (itens.length > 20) itens.pop();
      salvarMochila();
      avisar(`Bloco guardado na mochila (${itens.length}/20)!`, 'ok', 2200, 'backpack');
    } catch (e) {}
  };

  bt.addEventListener('click', () => {
    const f = ws.getToolbox()?.getFlyout?.();
    if (!f) return;
    ws.getToolbox().clearSelection?.();
    const conteudo = [
      { kind: 'label', text: `Mochila de Scripts (${itens.length}/20)` },
      ...(itens.length
        ? itens.map((x) => ({ kind: 'block', ...JSON.parse(JSON.stringify(x.b)) }))
        : [{ kind: 'label', text: 'Vazia: clique com o botão direito num bloco > Guardar na mochila' }])
    ];
    try { f.show(conteudo); } catch (e) {}
  });

  const R = Blockly.ContextMenuRegistry.registry;
  try {
    if (!R.getItem('bia_mochila_guardar')) {
      R.register({
        id: 'bia_mochila_guardar',
        scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
        weight: 9,
        displayText: () => 'Guardar na mochila',
        preconditionFn: (scope) => (scope.block && !scope.block.isShadow() ? 'enabled' : 'hidden'),
        callback: (scope) => guardarNaMochila(scope.block)
      });
    }
    if (!R.getItem('bia_organizar_colunas')) {
      R.register({
        id: 'bia_organizar_colunas',
        scopeType: Blockly.ContextMenuRegistry.ScopeType.WORKSPACE,
        weight: -15,
        displayText: () => 'Organizar scripts sem sobreposição',
        preconditionFn: () => 'enabled',
        callback: () => {
          organizarBlocosSemSobreposicao(ws, Blockly, 'colunas');
          avisar('Blocos organizados em colunas sem sobreposição!', 'ok', 1800, 'view_column');
        }
      });
    }
  } catch (e) {}
}

export function registrarMenusContextoWorkspace(Blockly) {
  return Boolean(Blockly?.ContextMenuRegistry);
}
