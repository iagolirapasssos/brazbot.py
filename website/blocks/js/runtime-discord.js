// =============================================================================
// runtime-discord.js — Motor de Execução Direta na API Oficial da Discord v10
//                      para a plataforma Blocord (blocord.web.app)
// =============================================================================
import { DISCORD_API_REGISTRY } from './api-registry.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export class DiscordSimulatorRuntime {
  constructor({ getWs, getCogs, sincronizarCogAtual, avisar, aoErroCors }) {
    this.getWs = getWs;
    this.getCogs = getCogs;
    this.sincronizarCogAtual = sincronizarCogAtual;
    this.avisar = avisar;
    this.aoErroCors = aoErroCors;
    this.botRodando = false;
    this.volumeAtual = 85;
    this.musicaTocando = 'Nenhuma';
    this.eventosReais = [];
    this.logsGateway = [];
    this.variaveisRuntime = new Map();

    // Credenciais Reais da Discord
    this.tokenReal = '';
    this.applicationId = '';
    this.guildIdReal = '';
    this.canalIdReal = '';
    this.proxyCorsCustom = '';
    this.botUsername = '';
    this.latenciaMs = 18;

    // WebSocket Gateway v10
    this.gatewaySocket = null;
    this.gatewayHeartbeatTimer = null;
    this.gatewaySeq = null;
    this.ultimoHeartbeatSent = 0;

    // Controle para evitar chamadas PUT /commands duplicadas simultâneas
    this.sincronizandoSlash = false;
    this.comandosSlashRegistrados = [];
    this.escopoSlashAtual = 'local';

    // Motor Anti-RateLimit, Semáforo de Conexões Simultâneas e Cooldown
    this.maxReqPorSegundo = 40;
    this.maxConcorrencia = 3;
    this.conexoesAtivas = 0;
    this.filaEsperaSlot = [];
    this.bucketRestante = 40;
    this.jitterRetryMs = 250;
    this.maxTentativas429 = 3;
    this.mapaCooldowns = new Map();

    // Player de Música WebAudio 48kHz no Navegador & Fila Opus
    this.estiloMusicalAtual = 'lofi';
    this.bpmMusicalAtual = 110;
    this.filtroDspAtual = 'normal';
    this.estadoPlayer = 'Parado';
    this.filaMusicas = ['Lo-Fi Chill Study Beats', 'Synthwave Cyberpunk 2088', 'Chiptune 8-Bit Arcade'];
    this.timerLoopMusical = null;
    this.passoMusical = 0;

    // Armazenamento em memória para Economia/XP e Convites
    this.xpUsuarios = new Map();
    this.moedasUsuarios = new Map();
    this.bancoKv = new Map();
    this.ultimoConviteUrl = 'https://discord.gg/blocord';

    // Estado de Canais de Voz (Voice Gateway v8 / Opcode 4 VOICE_STATE_UPDATE)
    this.botUserId = '';
    this.mapaVozUsuarios = new Map();
    this.canaisVozServidor = [];
    this.canalVozConectadoId = '';
    this.canalVozPendenteId = '';
  }

  extrairAppIdDoToken(token) {
    try {
      const limpo = String(token || '').trim().replace(/^Bot\s+/i, '');
      const primeiraParte = limpo.split('.')[0];
      if (!primeiraParte) return '';
      const decodificado = atob(primeiraParte.replace(/-/g, '+').replace(/_/g, '/'));
      if (/^\d{15,22}$/.test(decodificado)) return decodificado;
    } catch (e) {}
    return '';
  }

  mascararSegredos(texto) {
    let s = String(texto ?? '');
    if (this.tokenReal && this.tokenReal.length > 12) {
      s = s.split(this.tokenReal).join('[TOKEN_PROTEGIDO]');
    }
    return s.replace(/[A-Za-z0-9_-]{23,28}\.[A-Za-z0-9_-]{6,7}\.[A-Za-z0-9_-]{27,40}/g, '[TOKEN_PROTEGIDO]');
  }

  validarUrlProxySegura(urlBruta) {
    const u = String(urlBruta || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    if (u === '/discord-api') return u;
    try {
      const parsed = new URL(u);
      const ehLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && ehLocal)) {
        // Bloqueia IPs privados de rede interna (Anti-SSRF)
        if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(parsed.hostname)) {
          return '';
        }
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
      }
    } catch (e) {}
    return '';
  }

  limparCredenciaisSessao() {
    this.desconectarGatewayReal();
    this.tokenReal = '';
    this.applicationId = '';
    try {
      sessionStorage.removeItem('blocord_discord_token');
      localStorage.removeItem('blocord_discord_token');
      localStorage.removeItem('blocosia_discord_token');
    } catch (e) {}
    const inpTk = document.querySelector('#input-token-real');
    if (inpTk) inpTk.value = '';
    const badgeApp = document.querySelector('#badge-app-id');
    if (badgeApp) badgeApp.textContent = 'App ID: auto';
    this.atualizarStatusPainel('Bot Token removido da memória e da sessão com segurança.', '#86EFAC');
    if (this.avisar) this.avisar('Bot Token apagado da sessão com segurança!', 'ok', 2600, 'lock');
  }

  lerCredenciaisDaTela() {
    const tk = document.querySelector('#input-token-real')?.value?.trim().replace(/^Bot\s+/i, '') || '';
    const gId = document.querySelector('#input-guild-id-real')?.value?.trim().replace(/[^0-9]/g, '') || '';
    const cId = document.querySelector('#input-canal-id-real')?.value?.trim().replace(/[^0-9]/g, '') || '';
    const pUrlBruta = document.querySelector('#input-proxy-cors')?.value?.trim() || '';
    const pUrl = this.validarUrlProxySegura(pUrlBruta);

    if (tk) {
      this.tokenReal = tk;
      const appExtraido = this.extrairAppIdDoToken(tk);
      if (appExtraido) this.applicationId = appExtraido;
      // Armazena o Token APENAS em sessionStorage (apagado ao fechar a aba) e remove de localStorage
      try {
        sessionStorage.setItem('blocord_discord_token', tk);
        localStorage.removeItem('blocord_discord_token');
        localStorage.removeItem('blocosia_discord_token');
      } catch (e) {}
    }
    if (gId) {
      this.guildIdReal = gId;
      try { localStorage.setItem('blocord_discord_guild_id', gId); } catch (e) {}
    }
    if (cId) {
      this.canalIdReal = cId;
      try { localStorage.setItem('blocord_discord_channel_id', cId); } catch (e) {}
    }
    this.proxyCorsCustom = pUrl;
    try { localStorage.setItem('blocord_proxy_cors', pUrl); } catch (e) {}

    const badgeApp = document.querySelector('#badge-app-id');
    if (badgeApp) {
      badgeApp.textContent = this.applicationId
        ? `App ID: ${this.applicationId}`
        : 'App ID: automático';
    }
    return {
      token: this.tokenReal,
      appId: this.applicationId,
      guildId: this.guildIdReal,
      channelId: this.canalIdReal,
      proxyUrl: this.proxyCorsCustom
    };
  }

  tocarSomEstudio(tipo = 'vitoria') {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!window._audioCtx) window._audioCtx = new AudioCtx();
      const ctx = window._audioCtx;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const notas = tipo === 'vitoria' ? [523.25, 659.25, 783.99, 1046.5]
                  : tipo === 'alerta' ? [311.13, 277.18]
                  : [659.25, 880];
      notas.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.065);
        gain.gain.setValueAtTime(0.07, now + idx * 0.065);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.065);
        osc.stop(now + idx * 0.065 + 0.22);
      });
    } catch (e) {}
  }

  // ===========================================================================
  // Motor de Música Real no Navegador (WebAudio Synthesizer 48kHz + Filtros DSP)
  // ===========================================================================
  atualizarPainelMusicaUI() {
    const elEstado = document.querySelector('#player-status-texto');
    const elFaixa = document.querySelector('#player-faixa-atual');
    const elFiltro = document.querySelector('#player-filtro-atual');
    const elVol = document.querySelector('#player-vol-valor');
    const elFila = document.querySelector('#player-fila-lista');
    if (elEstado) elEstado.textContent = this.estadoPlayer;
    if (elFaixa) elFaixa.textContent = this.musicaTocando || 'Nenhuma faixa ativa';
    if (elFiltro) elFiltro.textContent = this.filtroDspAtual.toUpperCase();
    if (elVol) elVol.textContent = `${this.volumeAtual}%`;
    if (elFila) {
      elFila.innerHTML = this.filaMusicas.length
        ? this.filaMusicas.map((m, i) => `<div style="padding:4px 8px;background:#F4F5FB;border-radius:6px;font-size:12px;font-weight:700">${i + 1}. ${esc(m)}</div>`).join('')
        : '<div class="sutil">Fila vazia</div>';
    }
  }

  iniciarPlayerMusicaNavegador(estilo = 'lofi', bpm = 110, nomeFaixa = '') {
    this.pararMusicaNavegador(true);
    this.estiloMusicalAtual = estilo || 'lofi';
    const bpmBase = Math.min(200, Math.max(60, Number(bpm) || 110));
    this.bpmMusicalAtual = this.filtroDspAtual === 'nightcore' ? Math.round(bpmBase * 1.25) : bpmBase;
    const mapaNomes = {
      lofi: 'Lo-Fi Chill Study Beats (48kHz Opus)',
      synthwave: 'Synthwave Cyberpunk Neon (48kHz Opus)',
      chiptune: 'Chiptune 8-Bit Boss Theme (48kHz Opus)',
      ambient: 'Ambient Space Pad (48kHz Opus)'
    };
    this.musicaTocando = nomeFaixa || mapaNomes[this.estiloMusicalAtual] || 'Lo-Fi Chill Beats';
    this.estadoPlayer = `Tocando (${this.bpmMusicalAtual} BPM)`;
    this.passoMusical = 0;

    const escalas = {
      lofi: [261.63, 311.13, 349.23, 392.00, 466.16, 523.25, 392.00, 349.23],
      synthwave: [130.81, 164.81, 196.00, 246.94, 261.63, 246.94, 196.00, 164.81],
      chiptune: [523.25, 659.25, 783.99, 1046.50, 783.99, 659.25, 587.33, 493.88],
      ambient: [220.00, 277.18, 329.63, 440.00, 329.63, 277.18, 246.94, 196.00]
    };

    const tocarPasso = () => {
      if (this.estadoPlayer.startsWith('Pausado') || this.estadoPlayer === 'Parado') return;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!window._audioCtx) window._audioCtx = new AudioCtx();
        const ctx = window._audioCtx;
        if (ctx.state === 'suspended') ctx.resume();

        const notas = escalas[this.estiloMusicalAtual] || escalas.lofi;
        const freqBase = notas[this.passoMusical % notas.length];
        const freq = this.filtroDspAtual === 'nightcore' ? freqBase * 1.18 : freqBase;
        this.passoMusical++;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const filtro = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = this.estiloMusicalAtual === 'chiptune' ? 'square'
                 : this.estiloMusicalAtual === 'synthwave' ? 'sawtooth'
                 : 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        if (this.filtroDspAtual === 'bassboost') {
          filtro.type = 'lowshelf';
          filtro.frequency.setValueAtTime(220, now);
          filtro.gain.setValueAtTime(8, now);
        } else if (this.filtroDspAtual === 'lofi_radio') {
          filtro.type = 'lowpass';
          filtro.frequency.setValueAtTime(950, now);
        } else {
          filtro.type = 'lowpass';
          filtro.frequency.setValueAtTime(2800, now);
        }

        const volNorm = Math.max(0.005, Math.min(0.18, (this.volumeAtual / 100) * 0.12));
        gain.gain.setValueAtTime(volNorm, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

        osc.connect(filtro);
        filtro.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.34);
      } catch (e) {}
    };

    tocarPasso();
    const intervaloMs = Math.max(160, Math.round((60 / this.bpmMusicalAtual) * 500));
    this.timerLoopMusical = setInterval(tocarPasso, intervaloMs);
    this.atualizarPainelMusicaUI();
    this.registrarLogGateway('MusicPlayer 48kHz', `Tocando "${this.musicaTocando}" [${this.estiloMusicalAtual} · DSP=${this.filtroDspAtual}]`, '#D65CD6');
  }

  aplicarFiltroDspNavegador(filtro = 'normal') {
    this.filtroDspAtual = filtro || 'normal';
    if (this.timerLoopMusical) {
      this.iniciarPlayerMusicaNavegador(this.estiloMusicalAtual, this.bpmMusicalAtual, this.musicaTocando);
    } else {
      this.atualizarPainelMusicaUI();
    }
  }

  pausarOuRetomarMusicaNavegador(acao = 'pausar') {
    if (acao === 'pausar') {
      this.estadoPlayer = 'Pausado (5 frames Opus F8 FF FE enviados)';
    } else if (acao === 'retomar') {
      this.estadoPlayer = `Tocando (${this.bpmMusicalAtual} BPM)`;
    } else if (acao === 'pular') {
      const prox = this.filaMusicas.shift() || 'Synthwave Cyberpunk 2088';
      this.filaMusicas.push(prox);
      this.iniciarPlayerMusicaNavegador(this.estiloMusicalAtual, this.bpmMusicalAtual, prox);
      return;
    }
    this.atualizarPainelMusicaUI();
  }

  pararMusicaNavegador(silencioso = false) {
    if (this.timerLoopMusical) {
      clearInterval(this.timerLoopMusical);
      this.timerLoopMusical = null;
    }
    this.estadoPlayer = 'Parado';
    if (!silencioso) {
      this.musicaTocando = 'Nenhuma';
      this.atualizarPainelMusicaUI();
    }
  }

  // ===========================================================================
  // Conexão Real do Bot em Canal de Voz na Discord (Opcode 4 VOICE_STATE_UPDATE)
  // Resolve automaticamente o canal de voz do autor ou o 1º canal de voz do servidor!
  // ===========================================================================
  async entrarNoCanalDeVozReal(canalInput = 'auto', ctx = {}, modoAead = 'aead_aes256_gcm_rtpsize') {
    this.lerCredenciaisDaTela();
    const gId = String(ctx.guildId || this.guildIdReal || '').trim();
    if (!gId || !/^\d{15,22}$/.test(gId)) {
      this.atualizarStatusPainel('Informe o ID do Servidor (Guild ID) no campo 2 para o bot entrar no canal de voz!', '#FCA5A5');
      if (this.avisar) this.avisar('Informe o ID do Servidor (campo 2) para conectar à voz!', 'aviso');
      return null;
    }

    // Se a lista de canais de voz do servidor ainda não foi carregada, busca via REST v10
    if (!this.canaisVozServidor.length) {
      await this.listarCanaisTextoDoServidor(gId, true).catch(() => {});
    }

    const bruto = String(canalInput || '').trim();
    let canalVozAlvo = '';
    let nomeCanalVoz = '';

    // 1) Se passou um ID numérico de 17-19 dígitos E ele é um canal de voz (ou não é o canal de texto atual)
    if (/^\d{15,22}$/.test(bruto)) {
      const ehVozConhecido = this.canaisVozServidor.find((c) => c.id === bruto);
      if (ehVozConhecido) {
        canalVozAlvo = ehVozConhecido.id;
        nomeCanalVoz = ehVozConhecido.name;
      } else if (bruto !== this.canalIdReal && !this.canaisVozServidor.length) {
        canalVozAlvo = bruto;
      }
    }

    // 2) Se ainda não tem ID (ex: 'auto', 'ID_CANAL_VOZ', 'ID_VOZ', vazio ou nome do canal), descobre automaticamente:
    if (!canalVozAlvo) {
      // Prioridade A: Canal de voz onde o autor do comando está conectado agora (via VOICE_STATE_UPDATE / GUILD_CREATE)
      if (ctx.autorId && this.mapaVozUsuarios.has(String(ctx.autorId))) {
        canalVozAlvo = this.mapaVozUsuarios.get(String(ctx.autorId));
        const achado = this.canaisVozServidor.find((c) => c.id === canalVozAlvo);
        if (achado) nomeCanalVoz = achado.name;
      }
      // Prioridade B: Procura pelo nome digitado no bloco (ex: "Geral", "Música", "Voz")
      if (!canalVozAlvo && bruto && !/^(auto|id_canal_voz|id_voz)$/i.test(bruto)) {
        const porNome = this.canaisVozServidor.find((c) => norm(c.name).includes(norm(bruto)));
        if (porNome) {
          canalVozAlvo = porNome.id;
          nomeCanalVoz = porNome.name;
        }
      }
      // Prioridade C: Canal escolhido no seletor #select-canal-voz-servidor da aba Voz v8
      const selVozVal = document.querySelector('#select-canal-voz-servidor')?.value || '';
      if (!canalVozAlvo && /^\d{15,22}$/.test(selVozVal)) {
        canalVozAlvo = selVozVal;
        const achado = this.canaisVozServidor.find((c) => c.id === canalVozAlvo);
        if (achado) nomeCanalVoz = achado.name;
      }
      // Prioridade D: Primeiro canal de voz do servidor
      if (!canalVozAlvo && this.canaisVozServidor.length > 0) {
        canalVozAlvo = this.canaisVozServidor[0].id;
        nomeCanalVoz = this.canaisVozServidor[0].name;
      }
    }

    if (!canalVozAlvo) {
      const msgSemVoz = `Nenhum Canal de Voz encontrado no servidor ${gId}. Crie um canal de voz no servidor ou cole o ID do Canal de Voz!`;
      this.atualizarStatusPainel(msgSemVoz, '#FCA5A5');
      if (this.avisar) this.avisar(msgSemVoz, 'aviso', 4200);
      return null;
    }

    this.canalVozConectadoId = canalVozAlvo;
    const rotuloCanal = nomeCanalVoz ? `#${nomeCanalVoz} (${canalVozAlvo})` : `Canal ${canalVozAlvo}`;

    // Se o WebSocket Gateway já está aberto, envia Opcode 4 (VOICE_STATE_UPDATE) imediatamente
    if (this.gatewaySocket && this.gatewaySocket.readyState === WebSocket.OPEN) {
      this.enviarPacoteGatewayNavegador(4, {
        guild_id: gId,
        channel_id: canalVozAlvo,
        self_mute: false,
        self_deaf: false
      });
      this.registrarLogGateway(
 'Opcode 4 Voice State Update',
 `Solicitada entrada no canal de voz ${rotuloCanal} · Criptografia: ${modoAead}`,
 '#D65CD6'
      );
      this.atualizarStatusPainel(`Bot entrando no canal de voz ${rotuloCanal} na Discord (Opcode 4 enviado)!`, '#86EFAC');
      this.registrarEventoRealNaTela({
        titulo: `Comando de Entrada em Voz Enviado (${rotuloCanal})`,
        subtitulo: `Gateway Opcode 4 (VOICE_STATE_UPDATE) · guild_id=${gId} · channel_id=${canalVozAlvo}`,
        corpo: `O pacote Opcode 4 foi enviado pelo WebSocket para colocar o bot no canal de voz ${rotuloCanal} com modo ${modoAead}.`,
        cor: '#D65CD6',
        badge: 'VOICE OPCODE 4'
      });
      const elVozStatus = document.querySelector('#player-voz-canal-status');
      if (elVozStatus) elVozStatus.textContent = rotuloCanal;
      return canalVozAlvo;
    } else {
      // Se o Gateway não estava conectado ainda, guarda o canal pendente e conecta agora!
      this.canalVozPendenteId = canalVozAlvo;
      this.conectarBotTokenReal(this.tokenReal, gId);
      if (this.avisar) this.avisar(`Conectando ao Gateway v10 para entrar em ${rotuloCanal}...`, 'info', 3000);
      return canalVozAlvo;
    }
  }

  sairDoCanalDeVozReal(ctx = {}) {
    const gId = String(ctx.guildId || this.guildIdReal || '').trim();
    this.pararMusicaNavegador(false);
    this.canalVozConectadoId = '';
    const elVozStatus = document.querySelector('#player-voz-canal-status');
    if (elVozStatus) elVozStatus.textContent = 'Desconectado';
    if (gId && this.gatewaySocket && this.gatewaySocket.readyState === WebSocket.OPEN) {
      this.enviarPacoteGatewayNavegador(4, {
        guild_id: gId,
        channel_id: null,
        self_mute: false,
        self_deaf: false
      });
      this.registrarLogGateway('Opcode 4 Voice Leave', `Bot desconectado do canal de voz no servidor ${gId}`, '#F59E0B');
      this.atualizarStatusPainel('Bot saiu do canal de voz na Discord.', '#FDE047');
    }
  }

  // ===========================================================================
  // Semáforo de Conexões Simultâneas & Cooldown Manager Anti-RateLimit
  // ===========================================================================
  async adquirirSlotConcorrencia() {
    if (this.conexoesAtivas < this.maxConcorrencia) {
      this.conexoesAtivas++;
      return;
    }
    await new Promise((resolve) => this.filaEsperaSlot.push(resolve));
    this.conexoesAtivas++;
  }

  liberarSlotConcorrencia() {
    this.conexoesAtivas = Math.max(0, this.conexoesAtivas - 1);
    if (this.filaEsperaSlot.length > 0) {
      const prox = this.filaEsperaSlot.shift();
      if (prox) prox();
    }
  }

  obterChaveCooldown(ctx, escopo = 'user') {
    const cmd = ctx.cmd || 'cmd';
    if (escopo === 'guild') return `cd:${cmd}:g:${ctx.guildId || this.guildIdReal || '0'}`;
    if (escopo === 'channel') return `cd:${cmd}:c:${ctx.channelId || this.canalIdReal || '0'}`;
    if (escopo === 'global') return `cd:${cmd}:global`;
    return `cd:${cmd}:u:${ctx.autorId || ctx.autor || 'local'}`;
  }

  segundosRestantesCooldown(ctx, escopo = 'user') {
    const chave = this.obterChaveCooldown(ctx, escopo);
    const expiraEm = this.mapaCooldowns.get(chave) || 0;
    return Math.max(0, (expiraEm - performance.now()) / 1000);
  }

  async verificarOuAplicarCooldown(ctx, segundos = 5, escopo = 'user', aviso = 'Aguarde antes de usar novamente!') {
    const rest = this.segundosRestantesCooldown(ctx, escopo);
    if (rest > 0) {
      const msg = `${aviso} (${rest.toFixed(1)}s restantes)`;
      this.registrarLogGateway('Cooldown Ativo', `Comando bloqueado por resfriamento (${escopo}): ${rest.toFixed(1)}s restantes`, '#F59E0B');
      this.registrarEventoRealNaTela({
        titulo: `Cooldown Ativo (${rest.toFixed(1)}s restantes)`,
        subtitulo: `Escopo: ${escopo} · Autor: @${ctx.autor || 'usuário'}`,
        corpo: msg,
        cor: '#F59E0B',
        badge: 'COOLDOWN GUARD'
      });
      await this.enviarRespostaRealNaDiscord(ctx, { content: msg, flags: 64 });
      return false;
    }
    const chave = this.obterChaveCooldown(ctx, escopo);
    this.mapaCooldowns.set(chave, performance.now() + Math.max(0.5, Number(segundos) || 5) * 1000);
    return true;
  }

  registrarLogGateway(op, detalhe, tipoCor = '#5865F2') {
    const hora = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    const detalheSeguro = this.mascararSegredos(detalhe);
    this.logsGateway.unshift({ hora, op, detalhe: detalheSeguro, tipoCor });
    if (this.logsGateway.length > 90) this.logsGateway.pop();
    const box = document.querySelector('#caixa-logs-gateway');
    if (box) {
      box.innerHTML = this.logsGateway.map((l) => `
 <div style="padding:5px 8px;background:rgba(255,255,255,.04);border-radius:6px;border-left:3px solid ${l.tipoCor || '#5865F2'}">
 <span style="color:#64748B">[${l.hora}]</span> <b style="color:#93C5FD">${esc(l.op)}:</b> <span>${esc(l.detalhe)}</span>
 </div>
 `).join('');
    }
  }

  registrarEventoRealNaTela({ titulo, subtitulo, corpo, cor = '#5865F2', badge = 'DISCORD API v10' }) {
    const hora = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    this.eventosReais.unshift({ hora, titulo, subtitulo, corpo, cor, badge });
    if (this.eventosReais.length > 60) this.eventosReais.pop();
    this.renderizarFeedDiscordReal();
  }

  renderizarFeedDiscordReal() {
    const box = document.querySelector('#lista-mensagens-discord');
    if (!box) return;
    if (!this.eventosReais.length) {
      box.innerHTML = `
 <div style="padding:11px;border-radius:10px;background:rgba(88,101,242,.12);border:1px solid rgba(88,101,242,.35);color:#E0E7FF;font-size:11.5px;line-height:1.45">
 <b style="color:#fff">Console Direto Blocord (Discord API v10)</b><br>
          1. Cole seu <b>Bot Token</b> e o <b>ID do Servidor (Guild ID)</b> acima.<br>
          2. Clique em <b>Executar na Discord</b> ou nos botões <b>1. Limpar</b>, <b>2. Só Neste Servidor</b> e <b>3. Global</b>.<br>
          3. Em <code>blocord.web.app</code>, para liberar chamadas REST (<code>PUT /commands</code>) que a Discord bloqueia por CORS no navegador, ative a extensão <b>Allow CORS</b> no navegador, informe um <b>Proxy Worker</b> ou rode <code>npm start</code> localmente!
 </div>`;
      return;
    }

    box.innerHTML = this.eventosReais.map((ev) => `
 <div style="padding:9px 11px;border-radius:9px;background:#232428;border:1px solid rgba(255,255,255,.07);border-left:4px solid ${esc(ev.cor)};display:flex;flex-direction:column;gap:3px">
 <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
 <b style="color:#fff;font-size:12px">${esc(ev.titulo)}</b>
 <span style="font:700 10px 'JetBrains Mono',monospace;background:rgba(88,101,242,.25);color:#C7D2FE;padding:1px 6px;border-radius:5px">${esc(ev.badge)} · ${ev.hora}</span>
 </div>
        ${ev.subtitulo ? `<div style="font-size:11px;color:#949BA4;font-family:'JetBrains Mono',monospace">${esc(ev.subtitulo)}</div>` : ''}
        ${ev.corpo ? `<div style="font-size:12px;color:#DBDEE1;margin-top:2px;white-space:pre-wrap;word-break:break-word">${esc(ev.corpo)}</div>` : ''}
 </div>
 `).join('');
  }

  atualizarStatusPainel(texto, cor = '#86EFAC') {
    const st = document.querySelector('#status-conexao-real');
    if (st) {
      st.style.color = cor;
      st.textContent = texto;
    }
    const barraSlash = document.querySelector('#texto-status-slash');
    if (barraSlash) {
      const lista = this.comandosSlashRegistrados.length
        ? this.comandosSlashRegistrados.join(', ')
        : 'Nenhum comando registrado ainda';
      barraSlash.textContent = `Escopo: ${this.escopoSlashAtual} · Slash: ${lista}`;
    }
  }

  // Nunca tenta bater em localhost automaticamente se estiver em blocord.web.app (evita erros no console!)
  async detectarRelayLocal() {
    if (this.proxyCorsCustom) return this.proxyCorsCustom;
    if (this.relayBaseUrl !== undefined) return this.relayBaseUrl;

    const ehLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!ehLocalhost) {
      this.relayBaseUrl = null;
      return null;
    }

    try {
      const r = await fetch('/discord-api/ping', { method: 'GET' });
      if (r.ok) {
        const j = await r.json().catch(() => null);
        if (j && j.ok) {
          this.relayBaseUrl = '/discord-api';
          this.registrarLogGateway('Ponte Local Ativa', 'Relay /discord-api conectado sem CORS', '#23A55A');
          return '/discord-api';
        }
      }
    } catch (e) {}

    this.relayBaseUrl = null;
    return null;
  }

  // ===========================================================================
  // Chamada HTTP REST v10 Direta para a Discord (1 tentativa limpa por chamada)
  // ===========================================================================
  async chamarDiscordRest(method, endpoint, body = undefined, usarAuthBot = true) {
    this.lerCredenciaisDaTela();
    const rota = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const urlDireta = `https://discord.com/api/v10${rota}`;

    const relayBase = await this.detectarRelayLocal();
    const urlAlvo = relayBase ? `${relayBase}${rota}` : urlDireta;

    if (!usarAuthBot) {
      const r = await fetch(urlAlvo, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      const txt = await r.text();
      let json = null;
      try { json = txt ? JSON.parse(txt) : null; } catch (e) {}
      if (!r.ok) throw new Error(`Discord HTTP ${r.status}: ${txt.slice(0, 160)}`);
      this.registrarLogGateway(`${method} ${rota}`, `HTTP ${r.status} OK`, '#23A55A');
      return json;
    }

    if (!this.tokenReal) {
      this.atualizarStatusPainel('Informe o Bot Token no painel à direita antes de chamar a API da Discord.', '#FCA5A5');
      throw new Error('Bot Token ausente');
    }

    const headers = relayBase
      ? {
 'Content-Type': 'application/json',
 'Authorization': `Bot ${this.tokenReal}`,
 'X-Discord-Bot-Token': this.tokenReal
        }
      : {
 'Content-Type': 'application/json',
 'Authorization': `Bot ${this.tokenReal}`
        };

    await this.adquirirSlotConcorrencia();
    try {
      let resp = null;
      let txt = '';
      let data = null;

      for (let tentativa = 0; tentativa <= this.maxTentativas429; tentativa++) {
        resp = await fetch(urlAlvo, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined
        });
        const remHdr = resp.headers?.get?.('x-ratelimit-remaining');
        if (remHdr !== null && remHdr !== undefined && !Number.isNaN(Number(remHdr))) {
          this.bucketRestante = Number(remHdr);
        } else {
          this.bucketRestante = Math.max(1, this.bucketRestante - 1);
        }

        txt = await resp.text();
        data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) {}

        if (resp.status === 429 && tentativa < this.maxTentativas429) {
          const retrySec = Number(data?.retry_after || resp.headers?.get?.('retry-after') || 1.5);
          const esperaMs = Math.min(12000, Math.round(retrySec * 1000 + this.jitterRetryMs + Math.random() * 180));
          this.registrarLogGateway('HTTP 429 Rate Limit', `Aguardando Retry-After (${(esperaMs / 1000).toFixed(2)}s) antes da tentativa ${tentativa + 2}...`, '#F59E0B');
          this.atualizarStatusPainel(`Rate Limit (429) na Discord: aguardando ${(esperaMs / 1000).toFixed(1)}s (Retry-After) automaticamente...`, '#FDE047');
          await new Promise((r) => setTimeout(r, esperaMs));
          continue;
        }
        break;
      }
      if (!resp.ok) {
        const dCode = data?.code;
        let explicacao403 = '';
        if (resp.status === 403) {
          if (dCode === 50001) {
            explicacao403 = ' [Missing Access: O Bot não tem acesso a este canal ou foi convidado sem o escopo "bot". Clique em "Dar Permissão (403)" ou em "Listar Canais"]';
          } else if (dCode === 50013) {
            explicacao403 = ' [Missing Permissions: O Bot vê o canal, mas não tem permissão de "Enviar Mensagens" / "Inserir Links" nele. Clique em "Dar Permissão (403)"]';
          } else if (dCode === 50024) {
            explicacao403 = ' [Tipo de Canal Inválido: O ID no campo 3 é uma Categoria ou Canal de Voz! Clique em "Listar Canais" para selecionar um canal de texto #]';
          } else {
            explicacao403 = ' [Sem permissão no canal/servidor. Clique em "Dar Permissão (403)" ou "Listar Canais"]';
          }
        }
        const msgErro = data?.message ? `${data.message} (code ${dCode ?? resp.status})${explicacao403}` : `${txt.slice(0, 160)}${explicacao403}`;
        const erroHttp = new Error(`Discord HTTP ${resp.status}: ${msgErro}`);
        erroHttp.httpStatus = resp.status;
        erroHttp.discordCode = dCode;
        throw erroHttp;
      }
      this.registrarLogGateway(`${method} ${rota}`, `HTTP ${resp.status} OK`, '#23A55A');
      return data;
    } catch (err) {
      if (String(err.message || '').startsWith('Discord HTTP ')) {
        this.registrarLogGateway(`ERRO ${method} ${rota}`, err.message, '#F23F43');
        throw err;
      }
      const dicaCors = `A API REST da Discord (discord.com/api/v10) bloqueia chamadas diretas do navegador com "Authorization: Bot" por política de CORS. Em blocord.web.app, clique em "Como Liberar CORS" no painel direito (ative a extensão Allow CORS no navegador, cole uma URL de Proxy Worker ou rode npm start).`;
      this.registrarLogGateway('Bloqueio CORS Discord', dicaCors, '#F0B232');
      if (this.aoErroCors) this.aoErroCors(rota);
      throw new Error(dicaCors);
    } finally {
      this.liberarSlotConcorrencia();
    }
  }

  coletarPayloadComandosSlashDosBlocos() {
    this.sincronizarCogAtual();
    const mapa = new Map();
    for (const cog of this.getCogs()) {
      const blocosTopo = cog.blocos?.blocks?.blocks || [];
      for (const topo of blocosTopo) {
        if (topo.type === 'evt_comando_slash' || topo.type === 'evt_comando_slash_escopo') {
          const nomeBruto = String(topo.fields?.CMD || 'info').trim().toLowerCase();
          const nomeLimpo = nomeBruto.replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'info';
          const descLimpa = String(topo.fields?.DESC || `Comando /${nomeLimpo} programado no Blocord`).trim().slice(0, 100) || 'Comando Slash';
          if (!mapa.has(nomeLimpo)) {
            mapa.set(nomeLimpo, {
              name: nomeLimpo,
              description: descLimpa,
              type: 1
            });
          }
        }
      }
    }
    return Array.from(mapa.values());
  }

  async limparComandosSlashNaDiscord(escopo = 'ambos', guildIdParam = '') {
    const { appId, guildId: guildTela } = this.lerCredenciaisDaTela();
    const guildAlvo = String(guildIdParam || guildTela || '').trim();

    if (!appId) {
      this.atualizarStatusPainel('Cole o Bot Token válido primeiro para identificar o Application ID do bot.', '#FCA5A5');
      this.avisar('Informe seu Bot Token no painel à direita!', 'aviso');
      return;
    }

    this.atualizarStatusPainel('Limpando comandos Slash antigos diretamente na API v10 da Discord...', '#FDE047');

    try {
      const resultados = [];
      if (escopo === 'ambos' || escopo === 'guild') {
        if (!guildAlvo || !/^\d{15,22}$/.test(guildAlvo)) {
          throw new Error('Informe o ID do Servidor (Guild ID numérico de 17-19 dígitos) para limpar os comandos Slash do servidor.');
        }
        await this.chamarDiscordRest('PUT', `/applications/${appId}/guilds/${guildAlvo}/commands`, []);
        resultados.push(`Servidor (${guildAlvo})`);
      }

      if (escopo === 'ambos' || escopo === 'global') {
        await this.chamarDiscordRest('PUT', `/applications/${appId}/commands`, []);
        resultados.push('Global (todos os servidores)');
      }

      this.comandosSlashRegistrados = [];
      const resumo = `Comandos Slash antigos APAGADOS na Discord (${resultados.join(' + ')})!`;
      this.atualizarStatusPainel(resumo, '#86EFAC');
      this.registrarEventoRealNaTela({
        titulo: 'Comandos Slash Antigos Limpos na Discord!',
        subtitulo: `Application ID: ${appId} · Escopo limpo: ${resultados.join(' + ')}`,
        corpo: 'A lista de Application Commands foi sobrescrita com [] (vazia) diretamente nos servidores da Discord.',
        cor: '#23A55A',
        badge: 'PUT /commands []'
      });
      this.avisar(resumo, 'ok', 3500, 'cleaning_services');
    } catch (err) {
      this.atualizarStatusPainel(`${err.message}`, '#FCA5A5');
    }
  }

  async sincronizarSlashApenasNoServidor(guildIdParam = '', limparAntes = 'ambos') {
    if (this.sincronizandoSlash) return;
    this.sincronizandoSlash = true;
    try {
      const { appId, guildId: guildTela } = this.lerCredenciaisDaTela();
      const guildAlvo = String(guildIdParam || guildTela || '').trim();

      if (!appId) {
        this.atualizarStatusPainel('Cole o Bot Token válido primeiro para identificar o Application ID.', '#FCA5A5');
        return;
      }
      if (!guildAlvo || !/^\d{15,22}$/.test(guildAlvo)) {
        this.atualizarStatusPainel('Informe o ID do Servidor (Guild ID numérico) no campo 2.', '#FCA5A5');
        return;
      }

      const comandosPayload = this.coletarPayloadComandosSlashDosBlocos();
      this.atualizarStatusPainel(`Registrando ${comandosPayload.length} comando(s) Slash APENAS no servidor ${guildAlvo}...`, '#FDE047');

      if (limparAntes === 'ambos') {
        await this.chamarDiscordRest('PUT', `/applications/${appId}/commands`, []);
      }

      const registrados = await this.chamarDiscordRest(
 'PUT',
 `/applications/${appId}/guilds/${guildAlvo}/commands`,
        comandosPayload
      );

      this.escopoSlashAtual = `Local (Servidor ${guildAlvo})`;
      this.comandosSlashRegistrados = Array.isArray(registrados)
        ? registrados.map((c) => `/${c.name}`)
        : comandosPayload.map((c) => `/${c.name}`);

      const msgOk = `${this.comandosSlashRegistrados.length} comando(s) (${this.comandosSlashRegistrados.join(', ')}) registrados APENAS no servidor ${guildAlvo}!`;
      this.atualizarStatusPainel(msgOk, '#86EFAC');
      this.registrarEventoRealNaTela({
        titulo: `Slash Registrados APENAS no Servidor ${guildAlvo}`,
        subtitulo: `PUT /applications/${appId}/guilds/${guildAlvo}/commands`,
        corpo: `Comandos ativos imediatamente neste servidor: ${this.comandosSlashRegistrados.join(', ') || 'Nenhum'}.`,
        cor: '#5865F2',
        badge: 'GUILD SLASH SYNC'
      });
      this.avisar(msgOk, 'ok', 3600, 'verified');
    } catch (err) {
      this.atualizarStatusPainel(`${err.message}`, '#FCA5A5');
    } finally {
      this.sincronizandoSlash = false;
    }
  }

  async sincronizarSlashGlobalmente(guildIdParam = '', limparLocalDoServidor = true) {
    if (this.sincronizandoSlash) return;
    this.sincronizandoSlash = true;
    try {
      const { appId, guildId: guildTela } = this.lerCredenciaisDaTela();
      const guildAlvo = String(guildIdParam || guildTela || '').trim();

      if (!appId) {
        this.atualizarStatusPainel('Cole o Bot Token válido primeiro para identificar o Application ID.', '#FCA5A5');
        return;
      }

      const comandosPayload = this.coletarPayloadComandosSlashDosBlocos();
      this.atualizarStatusPainel(`Publicando ${comandosPayload.length} comando(s) Slash GLOBALMENTE para todos os servidores...`, '#FDE047');

      if (limparLocalDoServidor && guildAlvo && /^\d{15,22}$/.test(guildAlvo)) {
        await this.chamarDiscordRest('PUT', `/applications/${appId}/guilds/${guildAlvo}/commands`, []);
      }

      const registrados = await this.chamarDiscordRest(
 'PUT',
 `/applications/${appId}/commands`,
        comandosPayload
      );

      this.escopoSlashAtual = 'Global (Todos os Servidores)';
      this.comandosSlashRegistrados = Array.isArray(registrados)
        ? registrados.map((c) => `/${c.name}`)
        : comandosPayload.map((c) => `/${c.name}`);

      const msgOk = `${this.comandosSlashRegistrados.length} comando(s) (${this.comandosSlashRegistrados.join(', ')}) publicados GLOBALMENTE!`;
      this.atualizarStatusPainel(msgOk, '#86EFAC');
      this.registrarEventoRealNaTela({
        titulo: 'Comandos Slash Publicados GLOBALMENTE!',
        subtitulo: `PUT /applications/${appId}/commands`,
        corpo: `Comandos enviados para todos os servidores: ${this.comandosSlashRegistrados.join(', ') || 'Nenhum'}.`,
        cor: '#10B981',
        badge: 'GLOBAL SLASH SYNC'
      });
      this.avisar(msgOk, 'ok', 3800, 'public');
    } catch (err) {
      this.atualizarStatusPainel(`${err.message}`, '#FCA5A5');
    } finally {
      this.sincronizandoSlash = false;
    }
  }

  async consultarComandosAtuaisNaDiscord() {
    const { appId, guildId } = this.lerCredenciaisDaTela();
    const boxLista = document.querySelector('#caixa-inspecao-slash');
    if (!appId) {
      if (boxLista) boxLista.textContent = 'Informe o Bot Token na aba "Discord Direto" primeiro.';
      return;
    }
    if (boxLista) boxLista.textContent = 'Consultando GET /applications/.../commands na API v10 da Discord...';
    try {
      const globais = await this.chamarDiscordRest('GET', `/applications/${appId}/commands`);
      let locais = [];
      if (guildId && /^\d{15,22}$/.test(guildId)) {
        locais = await this.chamarDiscordRest('GET', `/applications/${appId}/guilds/${guildId}/commands`);
      }
      const linhas = [
 `=== Comandos Slash Locais no Servidor (${guildId || 'ID não informado'}) [${locais.length}] ===`,
        ...(locais.length ? locais.map((c) => `  • /${c.name} (id: ${c.id}) — ${c.description}`) : ['  (Nenhum comando local registrado neste servidor)']),
 ``,
 `=== Comandos Slash Globais em Todos os Servidores [${globais.length}] ===`,
        ...(globais.length ? globais.map((c) => `  • /${c.name} (id: ${c.id}) — ${c.description}`) : ['  (Nenhum comando global registrado)'])
      ];
      if (boxLista) boxLista.textContent = linhas.join('\n');
    } catch (err) {
      if (boxLista) boxLista.textContent = `${err.message}`;
    }
  }

  desconectarGatewayReal() {
    if (this.gatewayHeartbeatTimer) {
      clearInterval(this.gatewayHeartbeatTimer);
      this.gatewayHeartbeatTimer = null;
    }
    if (this.gatewaySocket) {
      try { this.gatewaySocket.close(1000, 'Bot Parado'); } catch (e) {}
      this.gatewaySocket = null;
    }
  }

  enviarPacoteGatewayNavegador(op, d) {
    if (this.gatewaySocket && this.gatewaySocket.readyState === WebSocket.OPEN) {
      try {
        this.gatewaySocket.send(JSON.stringify({ op, d }));
        return true;
      } catch (e) {}
    }
    return false;
  }

  conectarBotTokenReal(tokenBruto, guildIdBruto = '') {
    this.lerCredenciaisDaTela();
    const token = String(tokenBruto || this.tokenReal || '').trim().replace(/^Bot\s+/i, '');
    if (guildIdBruto) this.guildIdReal = String(guildIdBruto).trim();

    if (!token || token.length < 20) {
      this.atualizarStatusPainel('Cole seu Bot Token no campo acima e clique em Executar na Discord.', '#FDE047');
      return false;
    }

    this.tokenReal = token;
    const appExtraido = this.extrairAppIdDoToken(token);
    if (appExtraido) this.applicationId = appExtraido;

    if (this.gatewaySocket && this.gatewaySocket.readyState === WebSocket.OPEN) {
      this.dispararEventoNosBlocos('BANDEIRA', { guildId: this.guildIdReal, channelId: this.canalIdReal });
      return true;
    }

    this.desconectarGatewayReal();

    const wsUrl = DISCORD_API_REGISTRY.meta.gatewayUrl || 'wss://gateway.discord.gg/?v=10&encoding=json';
    this.atualizarStatusPainel(`Conectando ao Discord Gateway v10 (${wsUrl})...`, '#FDE047');
    this.registrarLogGateway('Gateway v10', `Abrindo WebSocket direto em ${wsUrl}`);

    try {
      const ws = new WebSocket(wsUrl);
      this.gatewaySocket = ws;

      ws.onmessage = (ev) => {
        try {
          const pkt = JSON.parse(ev.data);
          if (pkt.s !== null && pkt.s !== undefined) this.gatewaySeq = pkt.s;

          if (pkt.op === 10) {
            const intervalo = pkt.d?.heartbeat_interval || 41250;
            this.registrarLogGateway('Opcode 10 Hello', `Heartbeat interval = ${intervalo}ms`);
            if (this.gatewayHeartbeatTimer) clearInterval(this.gatewayHeartbeatTimer);
            this.gatewayHeartbeatTimer = setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) {
                this.ultimoHeartbeatSent = performance.now();
                ws.send(JSON.stringify({ op: 1, d: this.gatewaySeq }));
              }
            }, intervalo);

            ws.send(JSON.stringify({
              op: 2,
              d: {
                token: this.tokenReal,
                // 37505 = GUILDS (1) | GUILD_VOICE_STATES (128) | GUILD_MESSAGES (512) | DIRECT_MESSAGES (4096) | MESSAGE_CONTENT (32768)
                intents: 37505,
                properties: { os: 'browser', browser: 'brazbot.py', device: 'blocord' },
                presence: {
                  activities: [{ name: 'Blocord Studio v10', type: 0 }],
                  status: 'online',
                  afk: false
                }
              }
            }));
          } else if (pkt.op === 11) {
            if (this.ultimoHeartbeatSent > 0) {
              this.latenciaMs = Math.max(8, Math.round(performance.now() - this.ultimoHeartbeatSent));
              const badgeApi = document.querySelector('#badge-api-palco');
              if (badgeApi) badgeApi.textContent = `API v10 · ${this.latenciaMs}ms`;
            }
          } else if (pkt.op === 0) {
            if (pkt.t === 'READY') {
              const d = pkt.d || {};
              this.botUsername = d.user?.username || 'Bot';
              this.botUserId = d.user?.id || '';
              if (d.application?.id) {
                this.applicationId = d.application.id;
                const badgeApp = document.querySelector('#badge-app-id');
                if (badgeApp) badgeApp.textContent = `App ID: ${this.applicationId}`;
              }
              if (!this.guildIdReal && Array.isArray(d.guilds) && d.guilds.length > 0 && d.guilds[0].id) {
                this.guildIdReal = d.guilds[0].id;
                const inpGuild = document.querySelector('#input-guild-id-real');
                if (inpGuild && !inpGuild.value) inpGuild.value = this.guildIdReal;
              }

              document.querySelector('#ponto-status-bot').style.background = '#23A55A';
              document.querySelector('#texto-status-bot').textContent = `ONLINE NA DISCORD · @${this.botUsername} (App ${this.applicationId})`;
              this.atualizarStatusPainel(`Conectado na Discord como @${this.botUsername}! Executando blocos de inicialização...`, '#86EFAC');

              this.registrarEventoRealNaTela({
                titulo: `Bot @${this.botUsername} CONECTADO na Discord!`,
                subtitulo: `Application ID: ${this.applicationId} · Servidores: ${d.guilds?.length ?? 0}`,
                corpo: 'Sessão Gateway v10 estabelecida. Executando blocos encaixados em "quando for clicada"...',
                cor: '#23A55A',
                badge: 'READY'
              });

              // Busca automaticamente os canais de texto e de voz do servidor
              this.listarCanaisTextoDoServidor(this.guildIdReal, true).finally(() => {
                if (this.canalVozPendenteId) {
                  const pendente = this.canalVozPendenteId;
                  this.canalVozPendenteId = '';
                  this.entrarNoCanalDeVozReal(pendente, { guildId: this.guildIdReal });
                }
                this.dispararEventoNosBlocos('BANDEIRA', {
                  guildId: this.guildIdReal,
                  channelId: this.canalIdReal
                });
              });
            } else if (pkt.t === 'INTERACTION_CREATE') {
              const d = pkt.d || {};
              const autorNome = d.member?.user?.global_name || d.member?.user?.username || d.user?.username || 'Usuário';
              const autorId = d.member?.user?.id || d.user?.id || '';
              const channelId = d.channel_id || this.canalIdReal;
              const guildId = d.guild_id || this.guildIdReal;

              if (d.type === 2) {
                const cmdName = d.data?.name || 'info';
                const opcoes = Array.isArray(d.data?.options)
                  ? d.data.options.map((o) => `${o.value}`).join(' ')
                  : '';

                this.registrarEventoRealNaTela({
                  titulo: `Comando Slash /${cmdName} recebido da Discord!`,
                  subtitulo: `Autor: @${autorNome} (${autorId}) · Canal: ${channelId} · Servidor: ${guildId}`,
                  corpo: opcoes ? `Opções: ${opcoes}` : `Executando blocos do comando /${cmdName}...`,
                  cor: '#5865F2',
                  badge: 'INTERACTION_CREATE'
                });

                this.dispararEventoNosBlocos('SLASH', {
                  cmd: cmdName,
                  conteudo: opcoes || `/${cmdName}`,
                  autor: autorNome,
                  autorId,
                  channelId,
                  guildId,
                  interactionId: d.id,
                  interactionToken: d.token,
                  interactionRespondida: false,
                  interactionAdiada: false
                });
              } else if (d.type === 3) {
                const customId = d.data?.custom_id || '';
                this.registrarEventoRealNaTela({
                  titulo: `Botão '${customId}' clicado na Discord!`,
                  subtitulo: `Autor: @${autorNome} · Canal: ${channelId}`,
                  corpo: `Executando blocos de "ao clicar botão ${customId}"...`,
                  cor: '#F59E0B',
                  badge: 'BUTTON CLICK'
                });

                this.dispararEventoNosBlocos('BOTAO', {
                  id: customId,
                  autor: autorNome,
                  autorId,
                  channelId,
                  guildId,
                  interactionId: d.id,
                  interactionToken: d.token,
                  interactionRespondida: false,
                  interactionAdiada: false
                });
              }
            } else if (pkt.t === 'GUILD_CREATE') {
              const d = pkt.d || {};
              if (Array.isArray(d.voice_states)) {
                for (const vs of d.voice_states) {
                  if (vs.user_id && vs.channel_id) {
                    this.mapaVozUsuarios.set(String(vs.user_id), String(vs.channel_id));
                  }
                }
              }
              if (Array.isArray(d.channels) && d.channels.length) {
                const vozes = d.channels.filter((c) => c && (c.type === 2 || c.type === 13));
                if (vozes.length) {
                  this.canaisVozServidor = vozes.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
                  const selVoz = document.querySelector('#select-canal-voz-servidor');
                  if (selVoz) {
                    selVoz.innerHTML = `<option value="auto">Auto (Canal onde você estiver ou 1º do servidor — ${this.canaisVozServidor.length} canal(is))</option>` +
                      this.canaisVozServidor.map((c) => `<option value="${esc(c.id)}" ${c.id === this.canalVozConectadoId ? 'selected' : ''}>${esc(c.name)} (${esc(c.id)})</option>`).join('');
                  }
                }
              }
            } else if (pkt.t === 'VOICE_STATE_UPDATE') {
              const d = pkt.d || {};
              if (d.user_id) {
                if (d.channel_id) {
                  this.mapaVozUsuarios.set(String(d.user_id), String(d.channel_id));
                } else {
                  this.mapaVozUsuarios.delete(String(d.user_id));
                }
              }
              if (d.user_id && (d.user_id === this.botUserId || d.user_id === this.applicationId)) {
                this.canalVozConectadoId = d.channel_id || '';
                const nomeCh = this.canaisVozServidor.find((c) => c.id === d.channel_id)?.name || d.channel_id || '';
                const elVozStatus = document.querySelector('#player-voz-canal-status');
                if (elVozStatus) elVozStatus.textContent = d.channel_id ? `#${nomeCh}` : 'Desconectado';
                this.registrarEventoRealNaTela({
                  titulo: d.channel_id
                    ? `Bot Conectado no Canal de Voz #${nomeCh}!`
                    : `Bot Desconectado do Canal de Voz`,
                  subtitulo: `VOICE_STATE_UPDATE · session_id=${d.session_id || 'ativo'}`,
                  corpo: d.channel_id
                    ? `O bot entrou com sucesso no canal de voz #${nomeCh} (ID: ${d.channel_id}) na Discord!`
                    : `O bot saiu do canal de voz no servidor.`,
                  cor: d.channel_id ? '#23A55A' : '#F59E0B',
                  badge: 'VOICE STATE v8'
                });
              }
            } else if (pkt.t === 'VOICE_SERVER_UPDATE') {
              const d = pkt.d || {};
              this.registrarLogGateway('VOICE_SERVER_UPDATE', `Endpoint de voz atribuído pela Discord: ${d.endpoint || 'ativo'}`, '#23A55A');
            } else if (pkt.t === 'MESSAGE_CREATE') {
              const d = pkt.d || {};
              if (d.author?.bot) return;
              const texto = String(d.content || '').trim();
              const autorNome = d.author?.global_name || d.author?.username || 'Usuário';
              const autorId = d.author?.id || '';
              const channelId = d.channel_id;
              const guildId = d.guild_id || this.guildIdReal;
              if (channelId && !this.canalIdReal) {
                this.canalIdReal = channelId;
                const inpCh = document.querySelector('#input-canal-id-real');
                if (inpCh && !inpCh.value) inpCh.value = channelId;
              }

              this.registrarEventoRealNaTela({
                titulo: `Mensagem recebida na Discord de @${autorNome}`,
                subtitulo: `Canal ID: ${channelId} · Msg ID: ${d.id}`,
                corpo: texto,
                cor: '#10B981',
                badge: 'MESSAGE_CREATE'
              });

              const prefixo = document.querySelector('#input-prefixo-bot')?.value || '!';
              if (texto.startsWith(prefixo)) {
                const cmd = texto.slice(prefixo.length).split(/\s+/)[0];
                this.dispararEventoNosBlocos('PREFIXO', {
                  cmd,
                  conteudo: texto,
                  autor: autorNome,
                  autorId,
                  channelId,
                  guildId,
                  msgId: d.id
                });
              }
              this.dispararEventoNosBlocos('MENSAGEM', {
                conteudo: texto,
                autor: autorNome,
                autorId,
                channelId,
                guildId,
                msgId: d.id
              });
            }
          }
        } catch (err) {}
      };

      ws.onerror = () => {
        this.atualizarStatusPainel('Erro no WebSocket Gateway v10. Verifique o Bot Token e se MESSAGE CONTENT INTENT está ativo no Discord Developer Portal.', '#FCA5A5');
      };

      ws.onclose = (ev) => {
        this.registrarLogGateway('Gateway Close', `Código ${ev.code} (${ev.reason || 'fechado'})`, '#F23F43');
        if (ev.code === 4004) {
          this.atualizarStatusPainel('Código 4004 (Authentication Failed): O Bot Token informado é inválido.', '#FCA5A5');
        } else if (ev.code === 4014) {
          this.atualizarStatusPainel('Código 4014 (Disallowed Intents): Ative "MESSAGE CONTENT INTENT" em Bot -> Privileged Gateway Intents no Discord Developer Portal.', '#FCA5A5');
        }
      };
      return true;
    } catch (e) {
      this.atualizarStatusPainel('Falha ao abrir WebSocket com a Discord.', '#FCA5A5');
      return false;
    }
  }

  gerarUrlConvitePermissaoBot(permissao = '8') {
    const { appId, guildId } = this.lerCredenciaisDaTela();
    if (!appId) return '';
    const gParam = guildId && /^\d{15,22}$/.test(guildId) ? `&guild_id=${guildId}&disable_guild_select=false` : '';
    return `https://discord.com/oauth2/authorize?client_id=${appId}&permissions=${permissao}&scope=bot%20applications.commands${gParam}`;
  }

  async listarCanaisTextoDoServidor(guildIdParam = '', silencioso = false) {
    const { guildId: guildTela, channelId: canalTela } = this.lerCredenciaisDaTela();
    const guildAlvo = String(guildIdParam || guildTela || '').trim();
    const sel = document.querySelector('#select-canal-servidor');

    if (!guildAlvo || !/^\d{15,22}$/.test(guildAlvo)) {
      if (!silencioso) {
        this.atualizarStatusPainel('Informe o ID do Servidor (Guild ID) no campo 2 para listar os canais de texto.', '#FCA5A5');
        this.avisar('Informe o ID do Servidor (campo 2) primeiro!', 'aviso');
      }
      return [];
    }

    try {
      const todosCanais = await this.chamarDiscordRest('GET', `/guilds/${guildAlvo}/channels`);
      if (!Array.isArray(todosCanais)) return [];

      // Guarda também os canais de voz (type 2 = GUILD_VOICE, type 13 = GUILD_STAGE_VOICE) para o comando /entrar e Voice v8
      this.canaisVozServidor = todosCanais
        .filter((c) => c && (c.type === 2 || c.type === 13))
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

      const selVoz = document.querySelector('#select-canal-voz-servidor');
      if (selVoz) {
        selVoz.innerHTML = `<option value="auto">Auto (Canal de voz onde você estiver ou 1º do servidor — ${this.canaisVozServidor.length} encontrado(s))</option>` +
          this.canaisVozServidor.map((c) => `<option value="${esc(c.id)}" ${c.id === this.canalVozConectadoId ? 'selected' : ''}>${esc(c.name)} (${esc(c.id)})</option>`).join('');
      }

      // Filtra apenas canais de texto (0) e canais de anúncios (5)
      const canaisTexto = todosCanais
        .filter((c) => c && (c.type === 0 || c.type === 5))
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

      if (sel) {
        sel.innerHTML = `<option value="">${canaisTexto.length} canal(is) de texto encontrado(s) — escolha um canal...</option>` +
          canaisTexto.map((c) => `<option value="${esc(c.id)}" ${c.id === canalTela ? 'selected' : ''}># ${esc(c.name)} (${esc(c.id)})</option>`).join('');
      }

      // Verifica se o canalId atual é inválido (ex: vazio, ID do próprio servidor, ou ID de uma categoria/voz)
      const canalAtualObj = todosCanais.find((c) => c.id === canalTela);
      const canalAtualEhTextoValido = canalAtualObj && (canalAtualObj.type === 0 || canalAtualObj.type === 5);

      if ((!canalTela || !canalAtualEhTextoValido) && canaisTexto.length > 0) {
        const preferido = canaisTexto.find((c) => /geral|chat|comandos|bot|test/i.test(c.name)) || canaisTexto[0];
        this.canalIdReal = preferido.id;
        const inpCanal = document.querySelector('#input-canal-id-real');
        if (inpCanal) inpCanal.value = preferido.id;
        if (sel) sel.value = preferido.id;
        try { localStorage.setItem('blocord_discord_channel_id', preferido.id); } catch (e) {}

        if (canalTela && !canalAtualEhTextoValido) {
          const motivo = canalAtualObj
            ? `O ID ${canalTela} era uma Categoria/Canal de Voz (type ${canalAtualObj.type})`
            : `O ID ${canalTela} não pertence aos canais de texto deste servidor`;
          this.registrarLogGateway('Auto-Correção de Canal', `${motivo}. Selecionado automaticamente #${preferido.name} (${preferido.id})!`, '#F0B232');
        }
      }

      if (!silencioso) {
        const msg = `${canaisTexto.length} canal(is) de texto carregado(s)! Canal ativo: #${canaisTexto.find((c) => c.id === this.canalIdReal)?.name || this.canalIdReal}`;
        this.atualizarStatusPainel(msg, '#86EFAC');
        this.avisar(msg, 'ok', 3200, 'tag');
      }
      return canaisTexto;
    } catch (err) {
      if (!silencioso) {
        this.atualizarStatusPainel(`Falha ao listar canais do servidor ${guildAlvo}: ${err.message}`, '#FCA5A5');
      }
      return [];
    }
  }

  async enviarRespostaRealNaDiscord(ctx, payload) {
    try {
      if (ctx.interactionId && ctx.interactionToken) {
        if (!ctx.interactionRespondida && !ctx.interactionAdiada) {
          ctx.interactionRespondida = true;
          await this.chamarDiscordRest(
 'POST',
 `/interactions/${ctx.interactionId}/${ctx.interactionToken}/callback`,
            { type: 4, data: payload },
            false
          );
          this.registrarEventoRealNaTela({
            titulo: `Resposta de Interação enviada na Discord!`,
            subtitulo: `POST /interactions/${ctx.interactionId}/.../callback`,
            corpo: payload.content || (payload.embeds?.[0]?.title ? `[Embed] ${payload.embeds[0].title}: ${payload.embeds[0].description}` : 'Componente enviado'),
            cor: '#23A55A',
            badge: 'INTERACTION CALLBACK'
          });
          return;
        } else if (ctx.interactionAdiada || ctx.interactionRespondida) {
          const appId = this.applicationId || this.extrairAppIdDoToken(this.tokenReal);
          await this.chamarDiscordRest(
 'POST',
 `/webhooks/${appId}/${ctx.interactionToken}`,
            payload,
            false
          );
          return;
        }
      }

      const canalAlvo = String(ctx.channelId || this.canalIdReal || '').trim();
      if (canalAlvo && /^\d{15,22}$/.test(canalAlvo)) {
        try {
          await this.chamarDiscordRest('POST', `/channels/${canalAlvo}/messages`, payload, true);
        } catch (errEnvio) {
          // Fallback automático: se deu 403 (50013 Missing Permissions) ao enviar Embed/Botão (falta de Embed Links), tenta enviar como texto simples
          if (errEnvio.httpStatus === 403 && (payload.embeds || payload.components)) {
            const textoFallback = payload.content ||
              (payload.embeds?.[0] ? `**${payload.embeds[0].title || 'Info'}**\n${payload.embeds[0].description || ''}` : 'Mensagem do Bot');
            await this.chamarDiscordRest('POST', `/channels/${canalAlvo}/messages`, { content: textoFallback }, true);
          } else {
            throw errEnvio;
          }
        }

        this.registrarEventoRealNaTela({
          titulo: `Mensagem enviada no Canal ${canalAlvo} na Discord!`,
          subtitulo: `POST /channels/${canalAlvo}/messages`,
          corpo: payload.content || (payload.embeds?.[0]?.title ? `[Embed] ${payload.embeds[0].title}` : 'Mensagem enviada'),
          cor: '#5865F2',
          badge: 'REST MESSAGE'
        });
      }
    } catch (err) {
      this.registrarLogGateway('Erro ao Responder na Discord', err.message, '#F23F43');
      this.atualizarStatusPainel(`${err.message}`, '#FCA5A5');
      this.registrarEventoRealNaTela({
        titulo: `Erro 403 Forbidden ao enviar mensagem no Canal ${ctx.channelId || this.canalIdReal}`,
        subtitulo: `POST /channels/${ctx.channelId || this.canalIdReal}/messages`,
        corpo: `${err.message}\n\nComo resolver em 1 clique:\n1. Clique no botão verde "Dar Permissão (403)" acima para autorizar o Bot com permissão de Enviar Mensagens/Administrador no servidor.\n2. Ou clique em "Listar Canais" para escolher um canal de texto (#) onde o Bot tenha acesso.`,
        cor: '#F23F43',
        badge: 'HTTP 403 FORBIDDEN'
      });
      this.avisar('Erro 403 no canal! Clique em "Dar Permissão (403)" ou "Listar Canais".', 'erro', 4800);
    }
  }

  lerInputValor(blocoJson, nomeInput, ctx) {
    const inp = blocoJson?.inputs?.[nomeInput];
    if (!inp) return '';
    const alvo = inp.block || inp.shadow;
    return this.avaliarReporterJson(alvo, ctx);
  }

  avaliarReporterJson(bloco, ctx = {}) {
    if (!bloco) return '';
    const f = bloco.fields || {};
    switch (bloco.type) {
      case 'txt': return f.TEXT ?? '';
      case 'math_number': return Number(f.NUM ?? 0);
      case 'variables_get': {
        const vId = f.VAR?.id || f.VAR;
        return this.variaveisRuntime.get(vId) ?? 0;
      }
      case 'sen_conteudo_msg': return ctx.conteudo || '';
      case 'sen_arg_comando': {
        const nArg = Math.max(1, Number(this.lerInputValor(bloco, 'NUM', ctx) || 1));
        const partes = String(ctx.conteudo || '').trim().split(/\s+/);
        return partes[nArg] || partes[0] || '';
      }
      case 'sen_autor_nome': return ctx.autor || 'Usuário';
      case 'sen_autor_id': return ctx.autorId || '';
      case 'sen_autor_mencao': return ctx.autorId ? `<@${ctx.autorId}>` : `@${ctx.autor || 'usuário'}`;
      case 'sen_canal_id': return ctx.channelId || this.canalIdReal || '';
      case 'sen_servidor_id': return ctx.guildId || this.guildIdReal || '';
      case 'sen_latencia': return `${this.latenciaMs}ms`;
      case 'sen_slash_registrados': return this.comandosSlashRegistrados.join(', ') || 'Nenhum';
      case 'sen_tem_permissao': return true;
      case 'sen_eh_admin': return true;
      case 'sen_menciona_bot': return String(ctx.conteudo || '').includes(this.applicationId || '@bot');
      case 'sen_contem_palavrao': {
        const limpo = norm(ctx.conteudo || '').replace(/@/g, 'a').replace(/\$/g, 's').replace(/0/g, 'o').replace(/4/g, 'a');
        return ['palavrao', 'ofensa', 'idiota'].some((w) => limpo.includes(w));
      }
      case 'sen_detectou_flood': return !!ctx.ehFlood;
      case 'sen_atual': return new Date().toLocaleTimeString('pt-BR');
      case 'mov_canal_atual_nome': return ctx.channelId || this.canalIdReal || '';
      case 'mov_shard_id': return 0;
      case 'som_volume_valor': return this.volumeAtual;
      case 'som_musica_atual': return this.musicaTocando;
      case 'voz8_ip_descoberto': return 'Voice Gateway v8 AEAD (74B UDP)';
      case 'voz8_status_player': return `${this.estadoPlayer} · ${this.musicaTocando} [${this.filtroDspAtual}]`;
      case 'rl_bucket_restante': return `${this.bucketRestante}/${this.maxReqPorSegundo}`;
      case 'rl_cooldown_restante': return `${this.segundosRestantesCooldown(ctx, 'user').toFixed(1)}s`;
      case 'rl_esta_em_cooldown': return this.segundosRestantesCooldown(ctx, 'user') > 0;
      case 'wbh_convite_url': return this.ultimoConviteUrl;
      case 'eco_ler_kv': return this.bancoKv.get(String(this.lerInputValor(bloco, 'CHAVE', ctx))) ?? '';
      case 'eco_xp_autor': return this.xpUsuarios.get(String(this.lerInputValor(bloco, 'USER', ctx) || ctx.autor || 'Usuário')) ?? 0;
      case 'eco_ranking_top': {
        const pares = Array.from(this.xpUsuarios.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
        return pares.length ? pares.map(([u, x], i) => `${i + 1}º ${u} (${x} XP)`).join(' · ') : 'Sem dados de XP ainda';
      }
      case 'thd_listar': return 'Threads Ativas v10';
      case 'iad_analisar_msg': return 'Positivo (98%)';
      case 'iad_toxicidade': return 8;
      case 'iad_traduzir': return `[${f.IDIOMA || 'pt-BR'}] ${this.lerInputValor(bloco, 'TEXTO', ctx)}`;
      case 'op_soma': return Number(this.lerInputValor(bloco, 'A', ctx)) + Number(this.lerInputValor(bloco, 'B', ctx));
      case 'op_sub': return Number(this.lerInputValor(bloco, 'A', ctx)) - Number(this.lerInputValor(bloco, 'B', ctx));
      case 'op_mul': return Number(this.lerInputValor(bloco, 'A', ctx)) * Number(this.lerInputValor(bloco, 'B', ctx));
      case 'op_div': return Number(this.lerInputValor(bloco, 'A', ctx)) / (Number(this.lerInputValor(bloco, 'B', ctx)) || 1);
      case 'op_aleatorio': {
        const min = Number(this.lerInputValor(bloco, 'A', ctx) || 1);
        const max = Number(this.lerInputValor(bloco, 'B', ctx) || 100);
        return Math.floor(Math.random() * (max - min + 1)) + min;
      }
      case 'op_maior': return Number(this.lerInputValor(bloco, 'A', ctx)) > Number(this.lerInputValor(bloco, 'B', ctx));
      case 'op_menor': return Number(this.lerInputValor(bloco, 'A', ctx)) < Number(this.lerInputValor(bloco, 'B', ctx));
      case 'op_igual': return String(this.lerInputValor(bloco, 'A', ctx)).toLowerCase() === String(this.lerInputValor(bloco, 'B', ctx)).toLowerCase();
      case 'op_e': return Boolean(this.lerInputValor(bloco, 'A', ctx)) && Boolean(this.lerInputValor(bloco, 'B', ctx));
      case 'op_ou': return Boolean(this.lerInputValor(bloco, 'A', ctx)) || Boolean(this.lerInputValor(bloco, 'B', ctx));
      case 'op_nao': return !Boolean(this.lerInputValor(bloco, 'A', ctx));
      case 'op_juntar': return String(this.lerInputValor(bloco, 'A', ctx)) + String(this.lerInputValor(bloco, 'B', ctx));
      case 'op_contem': return String(this.lerInputValor(bloco, 'A', ctx)).toLowerCase().includes(String(this.lerInputValor(bloco, 'B', ctx)).toLowerCase());
      case 'op_tamanho': return String(this.lerInputValor(bloco, 'A', ctx)).length;
      case 'op_substituir': return String(this.lerInputValor(bloco, 'TEXTO', ctx)).replaceAll(String(this.lerInputValor(bloco, 'A', ctx)), String(this.lerInputValor(bloco, 'B', ctx)));
      case 'op_texto_fn': {
        const s = String(this.lerInputValor(bloco, 'TEXTO', ctx));
        return f.FN === 'mai' ? s.toUpperCase() : f.FN === 'min' ? s.toLowerCase() : s.trim();
      }
      case 'op_se_valor': return this.lerInputValor(bloco, 'C', ctx) ? this.lerInputValor(bloco, 'A', ctx) : this.lerInputValor(bloco, 'B', ctx);
      case 'op_intents': return `Intents.default() | Intents.${f.INTENT || 'MESSAGE_CONTENT'}`;
      case 'arr_criar': {
        const qtd = bloco.extraState?.itens ?? 3;
        const res = [];
        for (let i = 0; i < qtd; i++) res.push(this.lerInputValor(bloco, 'ITEM' + i, ctx));
        return res;
      }
      case 'arr_vazia': return [];
      case 'arr_juntar': {
        const l = this.lerInputValor(bloco, 'LISTA', ctx);
        const sepStr = String(this.lerInputValor(bloco, 'SEP', ctx) || ', ');
        return Array.isArray(l) ? l.join(sepStr) : String(l);
      }
      default: return '';
    }
  }

  async executarCadeiaBlocos(blocoInicial, ctx = {}) {
    let atual = blocoInicial;
    const ws = this.getWs();

    while (atual && this.botRodando) {
      if (ws && atual.id) {
        const bSvg = ws.getBlockById(atual.id)?.getSvgRoot?.();
        if (bSvg) {
          bSvg.classList.add('rodando');
          setTimeout(() => bSvg.classList.remove('rodando'), 550);
        }
      }

      const f = atual.fields || {};
      switch (atual.type) {
        case 'evt_limpar_slash_antigos': {
          const escopo = f.ESCOPO || 'ambos';
          const gId = String(this.lerInputValor(atual, 'GUILD_ID', ctx) || this.guildIdReal || '').trim();
          await this.limparComandosSlashNaDiscord(escopo, gId);
          break;
        }
        case 'evt_sincronizar_slash_local': {
          const gId = String(this.lerInputValor(atual, 'GUILD_ID', ctx) || this.guildIdReal || '').trim();
          const limpar = f.LIMPAR || 'ambos';
          await this.sincronizarSlashApenasNoServidor(gId, limpar);
          break;
        }
        case 'evt_sincronizar_slash_global':
        case 'cmp_promover_slash_global': {
          if (ctx.interactionId && ctx.interactionToken && !ctx.interactionRespondida && !ctx.interactionAdiada) {
            ctx.interactionAdiada = true;
            await this.chamarDiscordRest(
 'POST',
 `/interactions/${ctx.interactionId}/${ctx.interactionToken}/callback`,
              { type: 5 },
              false
            ).catch(() => {});
          }
          const gId = String(this.lerInputValor(atual, 'GUILD_ID', ctx) || this.guildIdReal || '').trim();
          const limparLocal = (f.LIMPAR_LOCAL || f.LIMPAR || 'sim') === 'sim';
          await this.sincronizarSlashGlobalmente(gId, limparLocal);
          break;
        }
        case 'cmp_deletar_slash_especifico': {
          const nomeAlvo = String(f.CMD || '').trim().toLowerCase();
          const escopo = f.ESCOPO || 'guild';
          const gId = String(this.lerInputValor(atual, 'GUILD_ID', ctx) || this.guildIdReal || '').trim();
          const { appId } = this.lerCredenciaisDaTela();
          if (appId && nomeAlvo) {
            if ((escopo === 'guild' || escopo === 'ambos') && gId) {
              const listaG = await this.chamarDiscordRest('GET', `/applications/${appId}/guilds/${gId}/commands`);
              const achado = (listaG || []).find((c) => c.name === nomeAlvo);
              if (achado) await this.chamarDiscordRest('DELETE', `/applications/${appId}/guilds/${gId}/commands/${achado.id}`);
            }
            if (escopo === 'global' || escopo === 'ambos') {
              const listaGl = await this.chamarDiscordRest('GET', `/applications/${appId}/commands`);
              const achado = (listaGl || []).find((c) => c.name === nomeAlvo);
              if (achado) await this.chamarDiscordRest('DELETE', `/applications/${appId}/commands/${achado.id}`);
            }
            this.avisar(`Comando /${nomeAlvo} apagado na Discord!`, 'ok');
          }
          break;
        }
        case 'rst_set_token': {
          const tk = String(this.lerInputValor(atual, 'TOKEN', ctx) || '').trim();
          const gId = String(this.lerInputValor(atual, 'GUILD_ID', ctx) || '').trim();
          if (tk && !tk.startsWith('TOKEN')) {
            const inpTk = document.querySelector('#input-token-real');
            if (inpTk) inpTk.value = tk;
            this.tokenReal = tk;
          }
          if (gId && !gId.startsWith('GUILD')) {
            const inpG = document.querySelector('#input-guild-id-real');
            if (inpG) inpG.value = gId;
            this.guildIdReal = gId;
          }
          this.conectarBotTokenReal(this.tokenReal, this.guildIdReal);
          break;
        }
        case 'mov_presenca': {
          const txt = this.lerInputValor(atual, 'TEXTO', ctx);
          const mapaTipo = { Jogando: 0, Ouvindo: 2, Assistindo: 3, Competindo: 5 };
          this.enviarPacoteGatewayNavegador(3, {
            since: null,
            activities: [{ name: String(txt), type: mapaTipo[f.TIPO] ?? 0 }],
            status: 'online',
            afk: false
          });
          this.registrarLogGateway('Opcode 3 Presence', `${f.TIPO || 'Jogando'} ${txt}`);
          break;
        }
        case 'rst_config_intents': {
          this.registrarLogGateway('Intents v10', `Perfil "${f.PERFIL || 'mensagens'}" ativo (Intents não usadas comentadas no código Python)`, '#0D9488');
          break;
        }
        case 'rl_config_fila': {
          this.maxReqPorSegundo = Math.min(50, Math.max(1, Number(this.lerInputValor(atual, 'REQS', ctx) || 40)));
          this.maxConcorrencia = Math.min(15, Math.max(1, Number(this.lerInputValor(atual, 'CONC', ctx) || 3)));
          this.bucketRestante = this.maxReqPorSegundo;
          this.registrarLogGateway('Anti-RateLimit', `Token Bucket = ${this.maxReqPorSegundo} req/s · Concorrência máx = ${this.maxConcorrencia}`, '#DC2626');
          break;
        }
        case 'rl_cooldown_cmd':
        case 'ctl_cooldown': {
          const seg = Number(this.lerInputValor(atual, 'SEG', ctx) || 5);
          const escopo = f.ESCOPO || 'user';
          const aviso = String(this.lerInputValor(atual, 'AVISO', ctx) || 'Comando em resfriamento (cooldown)! Aguarde alguns segundos.');
          const liberado = await this.verificarOuAplicarCooldown(ctx, seg, escopo, aviso);
          if (!liberado) return;
          break;
        }
        case 'rl_semaforo': {
          this.maxConcorrencia = Math.min(15, Math.max(1, Number(this.lerInputValor(atual, 'MAX_CONC', ctx) || 3)));
          break;
        }
        case 'rl_retry_429': {
          this.jitterRetryMs = Math.max(50, Number(this.lerInputValor(atual, 'JITTER', ctx) || 250));
          this.maxTentativas429 = Math.min(6, Math.max(1, Number(this.lerInputValor(atual, 'TENTATIVAS', ctx) || 3)));
          break;
        }
        case 'mov_entrar_voz':
        case 'voz8_conectar_aead': {
          const canalVoz = String(this.lerInputValor(atual, 'CANAL', ctx) || 'auto').trim();
          await this.entrarNoCanalDeVozReal(canalVoz, ctx, f.MODO || 'aead_aes256_gcm_rtpsize');
          break;
        }
        case 'voz8_tocar_sintetizador': {
          const est = f.ESTILO || 'lofi';
          const bpm = Number(this.lerInputValor(atual, 'BPM', ctx) || 110);
          this.iniciarPlayerMusicaNavegador(est, bpm);
          break;
        }
        case 'voz8_efeito_dsp': {
          this.aplicarFiltroDspNavegador(f.FILTRO || 'normal');
          break;
        }
        case 'voz8_fila_add': {
          const mus = String(this.lerInputValor(atual, 'MUSICA', ctx) || 'Nova Faixa Opus');
          this.filaMusicas.push(mus);
          this.atualizarPainelMusicaUI();
          break;
        }
        case 'som_tocar_ytdlp': {
          const busca = String(this.lerInputValor(atual, 'BUSCA', ctx) || 'Lo-Fi Chill Study Beats');
          const estiloAuto = /synth|cyber/i.test(busca) ? 'synthwave' : /8-bit|chip|retro/i.test(busca) ? 'chiptune' : 'lofi';
          this.iniciarPlayerMusicaNavegador(estiloAuto, this.bpmMusicalAtual, busca);
          break;
        }
        case 'som_efeito_painel': {
          this.tocarSomEstudio(f.SOM || 'vitoria');
          break;
        }
        case 'som_parar': {
          this.pararMusicaNavegador(false);
          break;
        }
        case 'mov_sair_voz': {
          this.sairDoCanalDeVozReal(ctx);
          break;
        }
        case 'som_pausar': {
          this.pausarOuRetomarMusicaNavegador(f.ACAO || 'pausar');
          break;
        }
        case 'som_volume': {
          this.volumeAtual = Math.min(100, Math.max(0, Number(this.lerInputValor(atual, 'VOL', ctx) || 80)));
          this.atualizarPainelMusicaUI();
          break;
        }
        case 'som_volume_mudar': {
          this.volumeAtual = Math.min(100, Math.max(0, this.volumeAtual + Number(this.lerInputValor(atual, 'VOL', ctx) || 10)));
          this.atualizarPainelMusicaUI();
          break;
        }
        case 'cmp_followup': {
          const txt = String(this.lerInputValor(atual, 'TEXTO', ctx) || '');
          const flags = (f.EFEMERO || 'nao') === 'sim' ? 64 : 0;
          await this.enviarRespostaRealNaDiscord(ctx, { content: txt, ...(flags ? { flags } : {}) });
          break;
        }
        case 'cmp_botoes_duplos': {
          const txt = String(this.lerInputValor(atual, 'TEXTO', ctx) || '');
          const b1 = String(this.lerInputValor(atual, 'BTN1_TXT', ctx) || 'Sim');
          const b2 = String(this.lerInputValor(atual, 'BTN2_TXT', ctx) || 'Não');
          await this.enviarRespostaRealNaDiscord(ctx, {
            content: txt,
            components: [{
              type: 1,
              components: [
                { type: 2, style: 1, label: b1, custom_id: f.BTN1_ID || 'btn_sim' },
                { type: 2, style: 2, label: b2, custom_id: f.BTN2_ID || 'btn_nao' }
              ]
            }]
          });
          break;
        }
        case 'cmp_link_button': {
          const txt = String(this.lerInputValor(atual, 'TEXTO', ctx) || '');
          const lblBtn = String(this.lerInputValor(atual, 'LABEL', ctx) || 'Abrir Link');
          const urlBtn = String(this.lerInputValor(atual, 'URL', ctx) || 'https://blocord.web.app');
          await this.enviarRespostaRealNaDiscord(ctx, {
            content: txt,
            components: [{
              type: 1,
              components: [{ type: 2, style: 5, label: lblBtn, url: urlBtn }]
            }]
          });
          break;
        }
        case 'eco_dar_xp': {
          const u = String(this.lerInputValor(atual, 'USER', ctx) || ctx.autor || 'Usuário');
          const xp = Number(this.lerInputValor(atual, 'XP', ctx) || 25);
          this.xpUsuarios.set(u, (this.xpUsuarios.get(u) || 0) + xp);
          break;
        }
        case 'eco_dar_moedas': {
          const u = String(this.lerInputValor(atual, 'USER', ctx) || ctx.autor || 'Usuário');
          const m = Number(this.lerInputValor(atual, 'MOEDAS', ctx) || 50);
          this.moedasUsuarios.set(u, (this.moedasUsuarios.get(u) || 0) + m);
          break;
        }
        case 'eco_salvar_kv': {
          const k = String(this.lerInputValor(atual, 'CHAVE', ctx) || 'chave');
          const v = this.lerInputValor(atual, 'VALOR', ctx);
          this.bancoKv.set(k, v);
          break;
        }
        case 'ctl_defer': {
          if (ctx.interactionId && ctx.interactionToken && !ctx.interactionRespondida && !ctx.interactionAdiada) {
            ctx.interactionAdiada = true;
            await this.chamarDiscordRest(
 'POST',
 `/interactions/${ctx.interactionId}/${ctx.interactionToken}/callback`,
              { type: 5 },
              true
            );
          }
          break;
        }
        case 'apa_responder':
        case 'apa_responder_temp': {
          const txt = String(this.lerInputValor(atual, 'TEXTO', ctx) || '');
          await this.enviarRespostaRealNaDiscord(ctx, { content: txt });
          break;
        }
        case 'apa_enviar_canal': {
          const destId = String(this.lerInputValor(atual, 'CANAL', ctx) || ctx.channelId || this.canalIdReal || '').trim();
          const txt = String(this.lerInputValor(atual, 'TEXTO', ctx) || '');
          if (destId && /^\d{15,22}$/.test(destId)) {
            await this.enviarRespostaRealNaDiscord({ channelId: destId }, { content: txt });
          }
          break;
        }
        case 'apa_embed':
        case 'apa_embed_completo': {
          const tit = String(this.lerInputValor(atual, 'TITULO', ctx) || '');
          const desc = String(this.lerInputValor(atual, 'DESC', ctx) || '');
          const rod = atual.type === 'apa_embed_completo'
            ? String(this.lerInputValor(atual, 'RODAPE', ctx) || '')
            : `brazbot.py v${DISCORD_API_REGISTRY.meta.libraryVersion} · Discord API ${DISCORD_API_REGISTRY.meta.discordRestVersion}`;
          const corHex = parseInt(String(f.COR || '#5865F2').replace('#', ''), 16) || 0x5865F2;
          await this.enviarRespostaRealNaDiscord(ctx, {
            embeds: [{
              title: tit,
              description: desc,
              color: corHex,
              footer: { text: rod }
            }]
          });
          break;
        }
        case 'cmp_container_v2': {
          const txt = String(this.lerInputValor(atual, 'TEXTO', ctx) || '');
          const btnTxt = String(this.lerInputValor(atual, 'BTN_TXT', ctx) || 'Confirmar');
          const btnId = f.BTN_ID || 'btn_global';
          await this.enviarRespostaRealNaDiscord(ctx, {
            content: txt,
            components: [
              {
                type: 1,
                components: [
                  {
                    type: 2,
                    style: 1,
                    label: btnTxt,
                    custom_id: btnId
                  }
                ]
              }
            ]
          });
          break;
        }
        case 'mod_purge': {
          const qtd = Math.min(100, Math.max(2, Number(this.lerInputValor(atual, 'QTD', ctx) || 20)));
          const chId = ctx.channelId || this.canalIdReal;
          if (chId && /^\d{15,22}$/.test(chId)) {
            try {
              const msgs = await this.chamarDiscordRest('GET', `/channels/${chId}/messages?limit=${qtd}`);
              const ids = Array.isArray(msgs) ? msgs.map((m) => m.id) : [];
              if (ids.length >= 2) {
                await this.chamarDiscordRest('POST', `/channels/${chId}/messages/bulk-delete`, { messages: ids });
              } else if (ids.length === 1) {
                await this.chamarDiscordRest('DELETE', `/channels/${chId}/messages/${ids[0]}`);
              }
              this.registrarEventoRealNaTela({
                titulo: `Purge Real executado no canal ${chId}`,
                subtitulo: `POST /channels/${chId}/messages/bulk-delete`,
                corpo: `${ids.length} mensagens apagadas diretamente na Discord.`,
                cor: '#10B981',
                badge: 'BULK DELETE'
              });
            } catch (e) {}
          }
          break;
        }
        case 'mod_profanity': {
          if (ctx.conteudo && ctx.channelId && ctx.msgId) {
            const limpo = norm(ctx.conteudo).replace(/@/g, 'a').replace(/\$/g, 's').replace(/0/g, 'o').replace(/4/g, 'a');
            if (['palavrao', 'ofensa', 'idiota'].some((w) => limpo.includes(w))) {
              try {
                await this.chamarDiscordRest('DELETE', `/channels/${ctx.channelId}/messages/${ctx.msgId}`);
                await this.enviarRespostaRealNaDiscord({ channelId: ctx.channelId }, {
                  content: `**ProfanityFilter:** Mensagem de <@${ctx.autorId || ctx.autor}> removida por conter termo bloqueado.`
                });
              } catch (e) {}
            }
          }
          break;
        }
        case 'ctl_esperar': {
          const seg = Math.min(10, Math.max(0.1, Number(this.lerInputValor(atual, 'SEG', ctx) || 0.5)));
          await new Promise((r) => setTimeout(r, seg * 1000));
          break;
        }
        case 'ctl_repetir': {
          const vezes = Math.min(20, Math.max(0, Number(this.lerInputValor(atual, 'VEZES', ctx) || 1)));
          const sub = atual.inputs?.SUB?.block;
          for (let i = 0; i < vezes; i++) {
            if (sub) await this.executarCadeiaBlocos(sub, ctx);
          }
          break;
        }
        case 'ctl_se':
        case 'ctl_se_senao': {
          const cond = Boolean(this.lerInputValor(atual, 'COND', ctx));
          if (cond) {
            const sub = atual.inputs?.SUB?.block;
            if (sub) await this.executarCadeiaBlocos(sub, ctx);
          } else if (atual.inputs?.SUB2?.block) {
            await this.executarCadeiaBlocos(atual.inputs.SUB2.block, ctx);
          }
          break;
        }
        case 'var_definir': {
          const vId = f.VAR?.id || f.VAR;
          this.variaveisRuntime.set(vId, this.lerInputValor(atual, 'VALOR', ctx));
          break;
        }
        case 'var_adicionar': {
          const vId = f.VAR?.id || f.VAR;
          const ant = Number(this.variaveisRuntime.get(vId) || 0);
          this.variaveisRuntime.set(vId, ant + Number(this.lerInputValor(atual, 'VALOR', ctx) || 1));
          break;
        }
      }

      atual = atual.next?.block || null;
    }
  }

  dispararEventoNosBlocos(tipoEvento, ctx = {}) {
    if (!this.botRodando) return;
    this.sincronizarCogAtual();

    for (const cog of this.getCogs()) {
      const blocosTopo = cog.blocos?.blocks?.blocks || [];
      for (const topo of blocosTopo) {
        const f = topo.fields || {};
        if (tipoEvento === 'BANDEIRA') {
          if (topo.type === 'evt_bandeira' && topo.next?.block) {
            this.executarCadeiaBlocos(topo.next.block, ctx);
          }
        } else if (tipoEvento === 'PREFIXO') {
          if (topo.type === 'evt_comando_prefixo' && String(f.CMD || '').toLowerCase() === String(ctx.cmd || '').toLowerCase()) {
            if (topo.next?.block) this.executarCadeiaBlocos(topo.next.block, ctx);
          }
        } else if (tipoEvento === 'SLASH') {
          if ((topo.type === 'evt_comando_slash' || topo.type === 'evt_comando_slash_escopo') && String(f.CMD || '').toLowerCase() === String(ctx.cmd || '').toLowerCase()) {
            if (topo.next?.block) this.executarCadeiaBlocos(topo.next.block, ctx);
          }
        } else if (tipoEvento === 'MENSAGEM') {
          if (topo.type === 'evt_mensagem' && topo.next?.block) {
            this.executarCadeiaBlocos(topo.next.block, ctx);
          }
        } else if (tipoEvento === 'MEMBRO') {
          if (topo.type === 'evt_membro' && topo.next?.block) {
            this.executarCadeiaBlocos(topo.next.block, ctx);
          }
        } else if (tipoEvento === 'BOTAO') {
          if (topo.type === 'evt_botao_clicado' && String(f.ID || '') === String(ctx.id || '')) {
            if (topo.next?.block) this.executarCadeiaBlocos(topo.next.block, ctx);
          }
        }
      }
    }
  }
}
