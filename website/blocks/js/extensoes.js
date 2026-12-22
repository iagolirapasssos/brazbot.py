// =============================================================================
// extensoes.js — 10 Extensões Modulares Compactas (Blocord Studio v10)
//                Inclui Engenharia Anti-Rate Limit, Cooldown, Semáforo de
//                Conexões Simultâneas, Player WebAudio Opus v8, Moderação,
//                Components v2, Threads, AutoMod, IA, Webhooks e Economia/XP.
// =============================================================================
import { CORES, def, n, b, dd, tx, CMD, REP, BOO, N, T, blk, lbl, sep } from './cores-e-construtores.js';

// =============================================================================
// Extensão 1: Rate Limit, Cooldown & Muitas Conexões Simultâneas (ratelimit)
// =============================================================================
const RL = CORES.ratelimit || '#DC2626';
def('rl_config_fila', 'fila anti-RateLimit: máx %1 req/s · simultâneas %2', [
  n('REQS'),
  n('CONC')
], CMD, RL, { tooltip: 'Configura o Token Bucket global (padrão Discord: máx 45 req/s) e o Semáforo de conexões simultâneas para evitar HTTP 429.' });

def('rl_cooldown_cmd', 'cooldown de %1 s por %2 (aviso: %3)', [
  n('SEG'),
  dd('ESCOPO', [['usuário', 'user'], ['canal', 'channel'], ['servidor', 'guild'], ['global', 'global']]),
  n('AVISO')
], CMD, RL, { tooltip: 'Aplica tempo de resfriamento (cooldown): bloqueia cliques repetidos antes de chamar a API da Discord e responde com aviso.' });

def('rl_semaforo', 'limitar a %1 execuções simultâneas', [
  n('MAX_CONC')
], CMD, RL, { tooltip: 'Cria um semáforo (asyncio.Semaphore) para enfileirar muitos usuários usando o bot ao mesmo tempo sem estourar a conexão.' });

def('rl_retry_429', 'auto-retry HTTP 429: esperar Retry-After + %1 ms (máx %2x)', [
  n('JITTER'),
  n('TENTATIVAS')
], CMD, RL, { tooltip: 'Quando a Discord retorna 429 Too Many Requests, lê o cabeçalho Retry-After, aguarda o resfriamento com jitter e reenvia.' });

def('rl_agrupar_envios', 'agrupar envios em lote a cada %1 ms', [
  n('JANELA_MS')
], CMD, RL, { tooltip: 'Agrupa várias mensagens rápidas em uma única chamada REST para respeitar o limite de 5 mensagens / 5s por canal.' });

def('rl_bucket_restante', 'requisições restantes no bucket', [], REP, RL, { tooltip: 'Retorna quantas requisições ainda cabem na janela atual antes do Rate Limit.' });
def('rl_cooldown_restante', 'segundos de cooldown restantes', [], REP, RL, { tooltip: 'Retorna quantos segundos faltam para o autor sair do resfriamento.' });
def('rl_esta_em_cooldown', 'autor está em cooldown?', [], BOO, RL, { tooltip: 'Verdadeiro se o autor clicou rápido demais e ainda está no período de resfriamento.' });

// =============================================================================
// Extensão 2: Moderação & Anti-Flood (brazbot.moderation)
// =============================================================================
const MOD = CORES.moderacao;
def('mod_profanity', 'filtro palavrão %1', [dd('ACAO', [['apagar e avisar', 'apagar_avisar'], ['só apagar', 'apagar'], ['castigo 5m', 'timeout']])], CMD, MOD, { tooltip: 'ProfanityFilter (brazbot.moderation): detecta palavrões com leetspeak (@->a, $->s, 0->o).' });
def('mod_antiflood', 'anti-flood máx %1 msgs em %2 s', [n('MAX'), n('JANELA')], CMD, MOD, { tooltip: 'AntiFloodManager + BatchDeleteQueue.' });
def('mod_purge', 'limpar %1 mensagens', [n('QTD')], CMD, MOD, { tooltip: 'Apaga mensagens em lote no canal via POST /channels/{id}/messages/bulk-delete.' });
def('mod_clean_all', 'limpar todo o canal (%1)', [dd('MODO', [['lotes de 100', 'batch'], ['clonar canal', 'clone']])], CMD, MOD);
def('mod_slowmode', 'slowmode do canal %1 s', [n('SEG')], CMD, MOD, { tooltip: 'Ativa o modo lento nativo do canal na Discord (PATCH /channels/{id} rate_limit_per_user).' });
def('mod_lockdown', '%1 canal atual (@everyone)', [dd('ACAO', [['trancar', 'lock'], ['destrancar', 'unlock']])], CMD, MOD, { tooltip: 'Tranca ou destranca o envio de mensagens no canal atual durante raids.' });
def('mod_warn', 'advertir %1 motivo %2', [n('USER'), n('MOTIVO')], CMD, MOD);
def('mod_kick', 'expulsar %1 motivo %2', [n('USER'), n('MOTIVO')], CMD, MOD);
def('mod_ban', 'banir %1 motivo %2 (%3 d)', [n('USER'), n('MOTIVO'), n('DIAS')], CMD, MOD);
def('mod_unban', 'desbanir ID %1', [n('USER')], CMD, MOD);
def('mod_bulk_ban', 'banir lista %1 motivo %2', [n('LISTA'), n('MOTIVO')], CMD, MOD);

// =============================================================================
// Extensão 3: Slash (1 Servidor vs Global), Limpeza & Components v2
// =============================================================================
const CMP = CORES.componentes;
def('cmp_deletar_slash_especifico', 'apagar / %1 (%2 servidor %3)', [
  tx('CMD', 'antigo'),
  dd('ESCOPO', [['local', 'guild'], ['global', 'global'], ['ambos', 'ambos']]),
  n('GUILD_ID')
], CMD, CMP, { tooltip: 'Remove um comando Slash específico pelo nome na API da Discord.' });
def('cmp_promover_slash_global', 'Slash global (limpar servidor %1: %2)', [
  n('GUILD_ID'),
  dd('LIMPAR', [['sim', 'sim'], ['não', 'nao']])
], CMD, CMP, { tooltip: 'Publica os comandos Slash globalmente para outros servidores.' });
def('cmp_container_v2', 'painel v2 %1 botão %2 id %3', [n('TEXTO'), n('BTN_TXT'), tx('BTN_ID', 'btn_global')], CMD, CMP, { tooltip: 'Envia mensagem com botão interativo Components v2.' });
def('cmp_botoes_duplos', 'painel %1 btn1 %2 (%3) btn2 %4 (%5)', [
  n('TEXTO'),
  n('BTN1_TXT'),
  tx('BTN1_ID', 'btn_sim'),
  n('BTN2_TXT'),
  tx('BTN2_ID', 'btn_nao')
], CMD, CMP, { tooltip: 'Envia painel com 2 botões lado a lado (primário e secundário).' });
def('cmp_link_button', 'mensagem %1 botão link %2 url %3', [n('TEXTO'), n('LABEL'), n('URL')], CMD, CMP, { tooltip: 'Envia botão de link externo oficial da Discord (style 5).' });
def('cmp_followup', 'enviar follow-up %1 (efêmero: %2)', [n('TEXTO'), dd('EFEMERO', [['não', 'nao'], ['sim (só autor vê)', 'sim']])], CMD, CMP, { tooltip: 'Envia mensagem adicional após defer ou primeira resposta via Webhook de interação.' });
def('cmp_select_menu', 'menu %1 texto %2 itens %3', [tx('ID', 'menu_1'), n('PLACEHOLDER'), n('OPCOES')], CMD, CMP);
def('cmp_modal', 'modal %1 campo %2 id %3', [n('TITULO'), n('CAMPO'), tx('ID', 'modal_1')], CMD, CMP);
def('cmp_enquete', 'enquete %1 opções %2', [n('PERGUNTA'), n('OPCOES')], CMD, CMP);

// =============================================================================
// Extensão 4: Voice Gateway v8 & Player de Música no Navegador
// =============================================================================
const VOZ8 = CORES.vozv8;
def('voz8_conectar_aead', 'voz v8 canal %1 modo %2', [n('CANAL'), dd('MODO', [['AES256-GCM', 'aead_aes256_gcm_rtpsize'], ['XChaCha20', 'aead_xchacha20_poly1305_rtpsize']])], CMD, VOZ8, { tooltip: 'Envia Opcode 4 Voice State Update para entrar no canal de voz na Discord e inicia sessão AEAD.' });
def('voz8_tocar_sintetizador', 'tocar música no navegador %1 (%2 BPM)', [
  dd('ESTILO', [
    ['Lo-Fi Chill Beats', 'lofi'],
    ['Synthwave Cyberpunk', 'synthwave'],
    ['Chiptune 8-Bit Arcade', 'chiptune'],
    ['Ambient Space Pad', 'ambient']
  ]),
  n('BPM')
], CMD, VOZ8, { tooltip: 'Sintetiza e toca música real em 48kHz diretamente no navegador via WebAudio API.' });
def('voz8_efeito_dsp', 'filtro de áudio DSP %1', [
  dd('FILTRO', [
    ['Normal (Flat 48kHz)', 'normal'],
    ['BassBoost (+8dB Graves)', 'bassboost'],
    ['Nightcore (1.25x Rápido)', 'nightcore'],
    ['Lo-Fi Radio (Passa-Baixa)', 'lofi_radio']
  ])
], CMD, VOZ8, { tooltip: 'Aplica filtro DSP em tempo real no motor WebAudio do navegador e no FFmpegOpusAudio.' });
def('voz8_udp_discovery', 'descobrir IP UDP (74B)', [], CMD, VOZ8);
def('voz8_fila_add', 'fila de música + %1', [n('MUSICA')], CMD, VOZ8);
def('voz8_ip_descoberto', 'IP:Porta UDP', [], REP, VOZ8);
def('voz8_status_player', 'estado do player de música', [], REP, VOZ8);

// =============================================================================
// Extensão 5: Threads, Fóruns & Cargos (Roles)
// =============================================================================
const THD = CORES.threads;
def('thd_criar', 'criar thread %1 (%2 min)', [n('NOME'), dd('TEMPO', [['60', '60'], ['1440', '1440'], ['4320', '4320'], ['10080', '10080']])], CMD, THD);
def('thd_criar_post_forum', 'criar post fórum %1 mensagem %2', [n('TITULO'), n('MSG')], CMD, THD);
def('thd_arquivar', '%1 thread %2', [dd('ACAO', [['arquivar', 'archive'], ['trancar', 'lock'], ['reabrir', 'unarchive']]), n('ID')], CMD, THD);
def('thd_atualizar', 'renomear thread %1 para %2', [n('ID'), n('NOME')], CMD, THD);
def('thd_apagar', 'apagar thread %1', [n('ID')], CMD, THD);
def('thd_add_membro', 'add %1 na thread %2', [n('USER'), n('THREAD')], CMD, THD);
def('thd_rem_membro', 'remover %1 da thread %2', [n('USER'), n('THREAD')], CMD, THD);
def('thd_dar_cargo', 'dar cargo ID %1 ao membro %2', [n('ROLE_ID'), n('USER')], CMD, THD, { tooltip: 'Adiciona um cargo ao membro via PUT /guilds/{id}/members/{user}/roles/{role}.' });
def('thd_remover_cargo', 'tirar cargo ID %1 do membro %2', [n('ROLE_ID'), n('USER')], CMD, THD);
def('thd_listar', 'threads ativas', [], REP, THD);

// =============================================================================
// Extensão 6: AutoMod v10 & Proteção Anti-Raid
// =============================================================================
const AMD = CORES.automod;
def('amd_criar_regra', 'regra AutoMod %1 filtro %2', [n('NOME'), n('PADRAO')], CMD, AMD);
def('amd_timeout', 'castigo por %1 min (%2)', [n('MIN'), n('MOTIVO')], CMD, AMD);
def('amd_anti_raid', 'Anti-Raid: pausar convites/DMs por %1 min', [n('MIN')], CMD, AMD);
def('amd_bloqueio_links', 'bloquear links externos exceto %1', [n('DOMINIO')], CMD, AMD);

// =============================================================================
// Extensão 7: IA Cognitiva & Moderação Inteligente
// =============================================================================
const IAD = CORES.iadiscord;
def('iad_responder_ia', 'responder com IA (%1)', [n('PERSONA')], CMD, IAD);
def('iad_resumir_canal', 'resumir últimas %1 msgs com IA', [n('QTD')], CMD, IAD);
def('iad_traduzir', 'traduzir %1 para %2', [n('TEXTO'), dd('IDIOMA', [['Português', 'pt-BR'], ['Inglês', 'en'], ['Espanhol', 'es']])], REP, IAD);
def('iad_analisar_msg', 'sentimento da mensagem', [], REP, IAD);
def('iad_toxicidade', 'nível de toxicidade (0-100)', [], REP, IAD);

// =============================================================================
// Extensão 8: REST v10, Intents & Gateway
// =============================================================================
const RST = CORES.resthttp;
def('rst_config_intents', 'usar Intents %1 (comentar não usadas: %2)', [
  dd('PERFIL', [
    ['Mínimas (Só Slash / Sem Intents Privilegiadas)', 'slash_only'],
    ['Mensagens + Conteúdo (GUILDS + MESSAGE_CONTENT)', 'mensagens'],
    ['Moderação Completa (+ GUILD_MEMBERS + MODERATION)', 'moderacao'],
    ['Música & Voz (+ GUILD_VOICE_STATES)', 'musica']
  ]),
  dd('COMENTAR', [['sim (recomendado)', 'sim'], ['não', 'nao']])
], CMD, RST, { tooltip: 'Ativa apenas as Intents necessárias para o exemplo e comenta todas as outras Intents no código Python.' });
def('rst_set_token', 'token %1 servidor %2', [n('TOKEN'), n('GUILD_ID')], CMD, RST);
def('rst_start_monitor', 'monitorar Gateway %1', [n('TAG')], CMD, RST);
def('rst_request', 'API %1 %2', [dd('METODO', [['GET', 'GET'], ['POST', 'POST'], ['PUT', 'PUT'], ['PATCH', 'PATCH'], ['DELETE', 'DELETE']]), n('ROTA')], CMD, RST);
def('rst_webhook', 'webhook %1 msg %2', [n('URL'), n('MSG')], CMD, RST);
def('json_objeto', 'JSON com k1: %1 , k2: %2', [n('ITEM0'), n('ITEM1')], REP, RST);

// =============================================================================
// Extensão 9: Webhooks, Anúncios & Convites (webhooks_eventos)
// =============================================================================
const WBH = CORES.webhooks || '#2563EB';
def('wbh_enviar_custom', 'enviar Webhook nome %1 texto %2', [n('NOME'), n('TEXTO')], CMD, WBH);
def('wbh_crosspost', 'publicar anúncio (crosspost) no canal', [], CMD, WBH);
def('wbh_criar_convite', 'criar convite do canal (máx %1 usos, %2 min)', [n('USOS'), n('MIN')], CMD, WBH);
def('wbh_criar_evento', 'agendar evento %1 descrição %2', [n('NOME'), n('DESC')], CMD, WBH);
def('wbh_convite_url', 'URL do último convite criado', [], REP, WBH);

// =============================================================================
// Extensão 10: Economia, Níveis (XP) & Banco Chave-Valor (economia_xp)
// =============================================================================
const ECO = CORES.economia || '#CA8A04';
def('eco_dar_xp', 'dar %1 XP para %2', [n('XP'), n('USER')], CMD, ECO);
def('eco_dar_moedas', 'alterar moedas de %1 em %2', [n('USER'), n('MOEDAS')], CMD, ECO);
def('eco_salvar_kv', 'salvar chave %1 valor %2', [n('CHAVE'), n('VALOR')], CMD, ECO);
def('eco_ler_kv', 'ler chave %1', [n('CHAVE')], REP, ECO);
def('eco_xp_autor', 'XP atual de %1', [n('USER')], REP, ECO);
def('eco_ranking_top', 'top 5 ranking de XP', [], REP, ECO);

export const EXTENSOES_DISCORD = [
  {
    id: 'ratelimit',
    nome: 'Rate Limit & Cooldown',
    cor: RL,
    icone: 'speed',
    grupo: 'REST & Gateway',
    tags: ['Anti-429', 'Cooldown', 'Muitas Conexões'],
    descricao: 'Controle de muitas conexões simultâneas, fila Token Bucket (50 req/s), Cooldown de resfriamento e Auto-Retry HTTP 429.',
    conteudo: () => [
      lbl('Fila de Conexões Simultâneas & Anti-429'),
      blk('rl_config_fila', { REQS: N(40), CONC: N(3) }),
      blk('rl_semaforo', { MAX_CONC: N(3) }),
      blk('rl_retry_429', { JITTER: N(250), TENTATIVAS: N(3) }),
      blk('rl_agrupar_envios', { JANELA_MS: N(1100) }),
      sep(),
      lbl('Cooldown de Resfriamento por Comando'),
      blk('rl_cooldown_cmd', { SEG: N(5), AVISO: T('Aguarde alguns segundos antes de usar novamente!') }),
      blk('rl_esta_em_cooldown'),
      blk('rl_cooldown_restante'),
      blk('rl_bucket_restante'),
    ]
  },
  {
    id: 'moderacao',
    nome: 'Moderação',
    cor: CORES.moderacao,
    icone: 'shield',
    grupo: 'Moderação & AutoMod',
    tags: ['brazbot.moderation', 'Bulk-Delete', 'Slowmode'],
    descricao: 'Limpeza de mensagens em lote na Discord, filtro anti-leetspeak, slowmode, lockdown e punições.',
    conteudo: () => [
      lbl('Proteção em tempo real'),
      blk('mod_profanity'),
      blk('mod_antiflood', { MAX: N(4), JANELA: N(3) }),
      blk('mod_slowmode', { SEG: N(5) }),
      blk('mod_lockdown'),
      sep(),
      lbl('Limpeza em lote no canal'),
      blk('mod_purge', { QTD: N(20) }),
      blk('mod_clean_all'),
      sep(),
      lbl('Advertências e Punições'),
      blk('mod_warn', { USER: { block: { type: 'sen_autor_mencao' } }, MOTIVO: T('Evite flood no canal') }),
      blk('mod_kick', { USER: { block: { type: 'sen_autor_id' } }, MOTIVO: T('Regras') }),
      blk('mod_ban', { USER: { block: { type: 'sen_autor_id' } }, MOTIVO: T('Spam'), DIAS: N(7) }),
      blk('mod_unban', { USER: T('ID_USUARIO') }),
      blk('mod_bulk_ban', { LISTA: T('id1,id2'), MOTIVO: T('Raid') }),
    ]
  },
  {
    id: 'componentes',
    nome: 'Slash & UI v2',
    cor: CORES.componentes,
    icone: 'widgets',
    grupo: 'Interações & UI v2',
    tags: ['1 Servidor vs Global', 'Limpar Slash', 'Components v2'],
    descricao: 'Limpe comandos Slash antigos na Discord, registre em 1 servidor (local), publique globalmente e crie botões v2.',
    conteudo: () => [
      lbl('Slash: Limpar, 1 Servidor e Global'),
      blk('evt_limpar_slash_antigos', { GUILD_ID: { block: { type: 'sen_servidor_id' } } }),
      blk('evt_sincronizar_slash_local', { GUILD_ID: { block: { type: 'sen_servidor_id' } } }),
      blk('evt_sincronizar_slash_global', { GUILD_ID: { block: { type: 'sen_servidor_id' } } }),
      blk('cmp_deletar_slash_especifico', { GUILD_ID: { block: { type: 'sen_servidor_id' } } }),
      blk('cmp_promover_slash_global', { GUILD_ID: { block: { type: 'sen_servidor_id' } } }),
      sep(),
      lbl('Botões, Menus, Follow-up e Enquetes'),
      blk('cmp_container_v2', { TEXTO: T('Painel Blocord'), BTN_TXT: T('Publicar Global ') }),
      blk('cmp_botoes_duplos', { TEXTO: T('Confirmar ação?'), BTN1_TXT: T('Confirmar '), BTN2_TXT: T('Cancelar ') }),
      blk('cmp_link_button', { TEXTO: T('Acesse a documentação:'), LABEL: T('Abrir Site '), URL: T('https://blocord.web.app') }),
      blk('cmp_followup', { TEXTO: T('Processamento concluído com sucesso!') }),
      blk('cmp_select_menu', { PLACEHOLDER: T('Escolha...'), OPCOES: T('A | B | C') }),
      blk('cmp_modal', { TITULO: T('Feedback'), CAMPO: T('Sua ideia:') }),
      blk('cmp_enquete', { PERGUNTA: T('Próximo recurso?'), OPCOES: T('Voz v8 | IA | Economia') }),
    ]
  },
  {
    id: 'vozv8',
    nome: 'Voz v8 & Opus',
    cor: CORES.vozv8,
    icone: 'graphic_eq',
    grupo: 'Voz v8 & Música',
    tags: ['Player no Navegador', 'Voice v8 AEAD', 'Filtros DSP'],
    descricao: 'Sintetizador e Player de música real em 48kHz no navegador + protocolo Discord Voice Gateway v8 AEAD.',
    conteudo: () => [
      lbl('Player de Música no Navegador & Filtros DSP'),
      blk('voz8_tocar_sintetizador', { BPM: N(110) }),
      blk('voz8_efeito_dsp'),
      blk('voz8_fila_add', { MUSICA: T('Lo-Fi Chill Study Beats') }),
      blk('voz8_status_player'),
      sep(),
      lbl('Voice Gateway v8 & Criptografia AEAD'),
      blk('voz8_conectar_aead', { CANAL: T('auto') }),
      blk('voz8_udp_discovery'),
      blk('voz8_ip_descoberto'),
    ]
  },
  {
    id: 'threads',
    nome: 'Threads & Cargos',
    cor: CORES.threads,
    icone: 'forum',
    grupo: 'Interações & UI v2',
    tags: ['Threads', 'Fóruns', 'Cargos v10'],
    descricao: 'Crie Threads, tópicos de fórum e gerencie cargos (roles) de membros na Discord.',
    conteudo: () => [
      lbl('Threads e Fóruns na Discord'),
      blk('thd_criar', { NOME: T('Suporte') }),
      blk('thd_criar_post_forum', { TITULO: T('Dúvida sobre Bot'), MSG: T('Como configurar o Slash local?') }),
      blk('thd_arquivar', { ID: T('ID_THREAD') }),
      blk('thd_atualizar', { ID: T('ID_THREAD'), NOME: T('Resolvido') }),
      blk('thd_apagar', { ID: T('ID_THREAD') }),
      sep(),
      lbl('Membros e Cargos (Roles)'),
      blk('thd_dar_cargo', { ROLE_ID: T('ID_CARGO'), USER: { block: { type: 'sen_autor_id' } } }),
      blk('thd_remover_cargo', { ROLE_ID: T('ID_CARGO'), USER: { block: { type: 'sen_autor_id' } } }),
      blk('thd_add_membro', { USER: { block: { type: 'sen_autor_id' } }, THREAD: T('ID_THREAD') }),
      blk('thd_rem_membro', { USER: { block: { type: 'sen_autor_id' } }, THREAD: T('ID_THREAD') }),
      blk('thd_listar'),
    ]
  },
  {
    id: 'automod',
    nome: 'AutoMod v10',
    cor: CORES.automod,
    icone: 'gavel',
    grupo: 'Moderação & AutoMod',
    tags: ['AutoMod Nativo', 'Anti-Raid', 'Timeouts'],
    descricao: 'Regras AutoMod v10 da Discord, proteção Anti-Raid e castigos temporários.',
    conteudo: () => [
      lbl('Regras AutoMod v10 & Anti-Raid'),
      blk('amd_criar_regra', { NOME: T('Anti-Scam Links'), PADRAO: T('nitro-free.*') }),
      blk('amd_bloqueio_links', { DOMINIO: T('discord.com') }),
      blk('amd_anti_raid', { MIN: N(15) }),
      blk('amd_timeout', { MIN: N(10), MOTIVO: T('Spam / Flood') }),
    ]
  },
  {
    id: 'iadiscord',
    nome: 'IA Discord',
    cor: CORES.iadiscord,
    icone: 'psychology',
    grupo: 'Inteligência Artificial',
    tags: ['BlocosIA', 'Resumo', 'Tradução'],
    descricao: 'Respostas inteligentes, resumo de conversas, tradução e detector de toxicidade.',
    conteudo: () => [
      lbl('IA Generativa e Análise nos Canais'),
      blk('iad_responder_ia', { PERSONA: T('Especialista em Python e Discord API v10') }),
      blk('iad_resumir_canal', { QTD: N(15) }),
      blk('iad_traduzir', { TEXTO: { block: { type: 'sen_conteudo_msg' } } }),
      blk('iad_analisar_msg'),
      blk('iad_toxicidade'),
    ]
  },
  {
    id: 'resthttp',
    nome: 'REST & Intents',
    cor: CORES.resthttp,
    icone: 'cloud_sync',
    grupo: 'REST & Gateway',
    tags: ['Intents Seletivas', 'HTTP v10', 'JSON'],
    descricao: 'Configuração de Intents (comentando as não usadas), chamadas REST v10 e objetos JSON.',
    conteudo: () => [
      lbl('Intents Oficiais Gateway v10'),
      blk('rst_config_intents'),
      sep(),
      lbl('Autenticação & REST v10'),
      blk('rst_set_token', { TOKEN: T('TOKEN'), GUILD_ID: T('GUILD_ID') }),
      blk('rst_start_monitor', { TAG: T('v10') }),
      blk('rst_request', { ROTA: T('/users/@me') }),
      blk('rst_webhook', { URL: T('https://discord.com/api/webhooks/...'), MSG: T('Olá!') }),
      sep(),
      blk('json_objeto', { ITEM0: T('v1'), ITEM1: T('v2') }, null, { extraState: { itens: 2 } }),
    ]
  },
  {
    id: 'webhooks_eventos',
    nome: 'Webhooks & Eventos',
    cor: WBH,
    icone: 'webhook',
    grupo: 'REST & Gateway',
    tags: ['Webhooks', 'Convites', 'Eventos'],
    descricao: 'Envie mensagens com nome/avatar customizado via Webhook, crie convites rastreáveis e eventos do servidor.',
    conteudo: () => [
      lbl('Webhooks, Anúncios e Convites'),
      blk('wbh_enviar_custom', { NOME: T('Arauto do Servidor'), TEXTO: T('Atualização publicada!') }),
      blk('wbh_crosspost'),
      blk('wbh_criar_convite', { USOS: N(10), MIN: N(60) }),
      blk('wbh_criar_evento', { NOME: T('Torneio Comunidade'), DESC: T('Evento ao vivo no canal de voz!') }),
      blk('wbh_convite_url'),
    ]
  },
  {
    id: 'economia_xp',
    nome: 'Economia & XP',
    cor: ECO,
    icone: 'workspace_premium',
    grupo: 'Interações & UI v2',
    tags: ['Sistema de XP', 'Moedas', 'Ranking'],
    descricao: 'Sistema de níveis (XP), moedas virtuais, ranking de membros e banco chave-valor.',
    conteudo: () => [
      lbl('XP, Moedas e Banco Chave-Valor'),
      blk('eco_dar_xp', { XP: N(25), USER: { block: { type: 'sen_autor_nome' } } }),
      blk('eco_dar_moedas', { USER: { block: { type: 'sen_autor_nome' } }, MOEDAS: N(50) }),
      blk('eco_salvar_kv', { CHAVE: T('config_boas_vindas'), VALOR: T('ativo') }),
      sep(),
      blk('eco_xp_autor', { USER: { block: { type: 'sen_autor_nome' } } }),
      blk('eco_ler_kv', { CHAVE: T('config_boas_vindas') }),
      blk('eco_ranking_top'),
    ]
  }
];

export { criarToolboxDiscord } from './blocks.js';
