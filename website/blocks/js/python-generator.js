// =============================================================================
// python-generator.js — Turns the blocks into a runnable bot.py for the real
// brazbot.py library (Discord API v10). The helpers behind each block live in
// python-runtime.js (generated from website/blocks/runtime/blocord_runtime.py)
// and are written into the same bot.py, so a single file runs on its own.
// =============================================================================
import { DISCORD_API_REGISTRY } from './api-registry.js';
import { RUNTIME_PY } from './python-runtime.js';

const IND = ' ';
const py = (s) => JSON.stringify(String(s ?? ''));
const ident = (s, fallback = 'item') => {
  const base = String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\W+/g, '_').replace(/^_+|_+$/g, '').toLowerCase();
  const id = base || fallback;
  return /^\d/.test(id) ? `_${id}` : id;
};
const commandName = (s) => (String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'comando').slice(0, 32);

/** Generation context: variable names by id. */
function novoContexto(variaveis) {
  const nomes = {};
  (variaveis || []).forEach((v) => { nomes[v.id] = v.name; });
  return { nomes };
}

function nomeVar(gc, campo) {
  if (!campo) return 'variavel';
  if (typeof campo === 'string') return gc.nomes[campo] || campo;
  return gc.nomes[campo.id] || campo.name || 'variavel';
}

const blocoDe = (entrada) => entrada?.block || entrada?.shadow || null;

export function exprPythonDe(bloco, gc = novoContexto()) {
  if (!bloco) return '""';
  const f = bloco.fields || {};
  const inp = (k) => exprPythonDe(blocoDe(bloco.inputs?.[k]), gc);
  switch (bloco.type) {
    case 'txt':
    case 'text': return py(f.TEXT);
    case 'math_number': {
      const v = Number(f.NUM ?? 0);
      return Number.isFinite(v) ? String(v) : '0';
    }
    case 'variables_get': return `V.get(${py(nomeVar(gc, f.VAR))}, 0)`;

    // Sensors
    case 'sen_conteudo_msg': return 'rt.text(getattr(ctx, "content", ""))';
    case 'sen_arg_comando': return `rt.arg(ctx, ${inp('NUM')})`;
    case 'sen_autor_nome': return 'rt.author_name(ctx)';
    case 'sen_autor_id': return 'rt.author_id(ctx)';
    case 'sen_autor_mencao': return 'f"<@{rt.author_id(ctx)}>"';
    case 'sen_canal_id': return 'rt.channel_id(ctx)';
    case 'sen_servidor_id': return 'rt.guild_id(ctx)';
    case 'sen_latencia': return 'f"{round(bot.latency * 1000)} ms"';
    case 'sen_slash_registrados': return 'rt.registered_commands()';
    case 'sen_tem_permissao': return `(await rt.has_perm(ctx, ${py(f.PERM || 'ADMINISTRATOR')}))`;
    case 'sen_eh_admin': return '(await rt.has_perm(ctx, "ADMINISTRATOR"))';
    case 'sen_menciona_bot': return 'rt.mentions_bot(ctx)';
    case 'sen_contem_palavrao': return 'rt.has_profanity(ctx)';
    case 'sen_detectou_flood': return 'rt.is_flooding(ctx)';
    case 'sen_atual': return `rt.now(${py(f.QUAL || 'hora')})`;

    // Bot and channels
    case 'mov_canal_atual_nome': return 'rt.channel_id(ctx)';
    case 'mov_shard_id': return 'bot.shard_id';

    // Sound
    case 'som_musica_atual': return 'rt.current_track(ctx)';
    case 'som_volume_valor': return 'rt.volume(ctx)';
    case 'voz8_ip_descoberto': return '"(descoberto ao entrar no canal de voz)"';
    case 'voz8_status_player': return 'rt.current_track(ctx)';

    // Rate limit
    case 'rl_bucket_restante': return 'str(min((b["remaining"] for b in bot.http.get_rate_limit_snapshot()), default=0))';
    case 'rl_cooldown_restante': return 'f"{rt.cooldown_left(ctx):.1f}s"';
    case 'rl_esta_em_cooldown': return 'rt.on_cooldown(ctx)';

    // Webhooks, economy, threads, AI
    case 'wbh_convite_url': return 'rt.last_invite_url';
    case 'eco_ler_kv': return `rt.kv_get(${inp('CHAVE')})`;
    case 'eco_xp_autor': return `rt.xp(${inp('USER')})`;
    case 'eco_ranking_top': return 'rt.ranking()';
    case 'thd_listar': return '(await rt.active_threads(ctx))';
    case 'iad_analisar_msg': return 'rt.sentiment(ctx)';
    case 'iad_toxicidade': return 'rt.toxicity(ctx)';
    case 'iad_traduzir': return `(await rt.translate(${inp('TEXTO')}, ${py(f.IDIOMA || 'pt-BR')}))`;

    // Operators
    case 'op_juntar': return `f"{${inp('A')}}{${inp('B')}}"`;
    case 'op_soma': return `(rt.num(${inp('A')}) + rt.num(${inp('B')}))`;
    case 'op_sub': return `(rt.num(${inp('A')}) - rt.num(${inp('B')}))`;
    case 'op_mul': return `(rt.num(${inp('A')}) * rt.num(${inp('B')}))`;
    case 'op_div': return `(rt.num(${inp('A')}) / (rt.num(${inp('B')}) or 1))`;
    case 'op_aleatorio': return `random.randint(int(rt.num(${inp('A')})), int(rt.num(${inp('B')})))`;
    case 'op_igual': return `(str(${inp('A')}) == str(${inp('B')}))`;
    case 'op_maior': return `(rt.num(${inp('A')}) > rt.num(${inp('B')}))`;
    case 'op_menor': return `(rt.num(${inp('A')}) < rt.num(${inp('B')}))`;
    case 'op_e': return `(${inp('A')} and ${inp('B')})`;
    case 'op_ou': return `(${inp('A')} or ${inp('B')})`;
    case 'op_nao': return `(not ${inp('A')})`;
    case 'op_contem': return `(str(${inp('B')}).lower() in str(${inp('A')}).lower())`;
    case 'op_tamanho': return `len(str(${inp('A')}))`;
    case 'op_substituir': return `str(${inp('TEXTO')}).replace(str(${inp('A')}), str(${inp('B')}))`;
    case 'op_texto_fn': return `rt.text_fn(${inp('TEXTO')}, ${py(f.FN || 'mai')})`;
    case 'op_se_valor': return `(${inp('A')} if ${inp('C')} else ${inp('B')})`;
    case 'op_intents': return py(f.INTENT || 'MESSAGE_CONTENT');

    // Lists and JSON
    case 'arr_criar': {
      const n = Number(bloco.extraState?.itens ?? 3);
      const itens = [];
      for (let i = 0; i < n; i++) itens.push(inp('ITEM' + i));
      return `[${itens.join(', ')}]`;
    }
    case 'arr_vazia': return '[]';
    case 'arr_item': return `rt.item(${inp('LISTA')}, ${inp('N')})`;
    case 'arr_tamanho': return `len(${inp('LISTA')})`;
    case 'arr_contem': return `(${inp('VALOR')} in ${inp('LISTA')})`;
    case 'arr_juntar': return `str(${inp('SEP')}).join(str(x) for x in ${inp('LISTA')})`;
    case 'json_objeto': {
      const n = Number(bloco.extraState?.itens ?? 2);
      const pares = [];
      for (let i = 0; i < n; i++) pares.push(`(${py(f['CHAVE' + i] || 'k' + (i + 1))}, ${inp('ITEM' + i)})`);
      return `rt.json_obj([${pares.join(', ')}])`;
    }
    default:
      return '""';
  }
}

/** Lines of Python for a chain of statement blocks. */
export function linhasPythonDeCadeia(bloco, indent = IND, gc = novoContexto()) {
  const linhas = [];
  let atual = bloco;
  while (atual) {
    const f = atual.fields || {};
    const inp = (k) => exprPythonDe(blocoDe(atual.inputs?.[k]), gc);
    const sub = (k, ind = indent + IND) => {
      const l = linhasPythonDeCadeia(atual.inputs?.[k]?.block, ind, gc);
      return l.length ? l : [`${ind}pass`];
    };
    const L = (s) => linhas.push(indent + s);
    switch (atual.type) {
      // ---------- Rate limit ----------
      case 'rl_config_fila': L(`rt.configure_rate_limit(${inp('REQS')}, ${inp('CONC')})`); break;
      case 'rl_cooldown_cmd':
        L(`if not await rt.cooldown(ctx, ${inp('SEG')}, ${py(f.ESCOPO || 'user')}, ${inp('AVISO')}):`);
        L(`${IND}return`);
        break;
      case 'ctl_cooldown':
        L(`if not await rt.cooldown(ctx, ${inp('SEG')}, "user"):`);
        L(`${IND}return`);
        break;
      case 'rl_semaforo': L(`rt.configure_rate_limit(40, ${inp('MAX_CONC')})`); break;
      case 'rl_retry_429': L(`rt.set_retry(${inp('JITTER')}, ${inp('TENTATIVAS')})`); break;
      case 'rl_agrupar_envios': L(`# Agrupar envios: a biblioteca já espera os limites da Discord sozinha (${inp('JANELA_MS')} ms)`); break;

      // ---------- Moderation ----------
      case 'mod_profanity':
        L(`if await rt.profanity(ctx, ${py(f.ACAO || 'apagar_avisar')}):`);
        L(`${IND}return`);
        break;
      case 'mod_antiflood':
        L(`if await rt.antiflood(ctx, ${inp('MAX')}, ${inp('JANELA')}):`);
        L(`${IND}return`);
        break;
      case 'mod_purge': L(`await rt.purge(ctx, ${inp('QTD')})`); break;
      case 'mod_clean_all': L(`await rt.clean_all(ctx, ${py(f.MODO || 'batch')})`); break;
      case 'mod_slowmode': L(`await rt.slowmode(ctx, ${inp('SEG')})`); break;
      case 'mod_lockdown': L(`await rt.lockdown(ctx, ${(f.ACAO || 'lock') === 'lock' ? 'True' : 'False'})`); break;
      case 'mod_warn': L(`await rt.warn(ctx, ${inp('USER')}, ${inp('MOTIVO')})`); break;
      case 'mod_kick': L(`await rt.kick(ctx, ${inp('USER')}, ${inp('MOTIVO')})`); break;
      case 'mod_ban': L(`await rt.ban(ctx, ${inp('USER')}, ${inp('MOTIVO')}, ${inp('DIAS')})`); break;
      case 'mod_unban': L(`await rt.unban(ctx, ${inp('USER')})`); break;
      case 'mod_bulk_ban': L(`await rt.bulk_ban(ctx, ${inp('LISTA')}, ${inp('MOTIVO')})`); break;
      case 'amd_criar_regra': L(`await rt.automod_rule(ctx, ${inp('NOME')}, ${inp('PADRAO')})`); break;
      case 'amd_timeout': L(`await rt.timeout(ctx, ${inp('MIN')}, ${inp('MOTIVO')})`); break;
      case 'amd_anti_raid': L(`await rt.anti_raid(ctx, ${inp('MIN')})`); break;
      case 'amd_bloqueio_links': L(`await rt.block_links(ctx, ${inp('DOMINIO')})`); break;

      // ---------- Slash commands ----------
      case 'evt_limpar_slash_antigos': L(`await rt.clear_commands(${py(f.ESCOPO || 'ambos')}, ${inp('GUILD_ID')})`); break;
      case 'evt_sincronizar_slash_local': L(`await rt.sync_local(${inp('GUILD_ID')}, ${py(f.LIMPAR || 'ambos')})`); break;
      case 'evt_sincronizar_slash_global':
        L(`await rt.sync_global(${inp('GUILD_ID')}, ${(f.LIMPAR_LOCAL || 'sim') === 'sim' ? 'True' : 'False'})`); break;
      case 'cmp_promover_slash_global':
        L(`await rt.sync_global(${inp('GUILD_ID')}, ${(f.LIMPAR || 'sim') === 'sim' ? 'True' : 'False'})`); break;
      case 'cmp_deletar_slash_especifico':
        L(`await rt.delete_command(${py(commandName(f.CMD || 'comando_antigo'))}, ${py(f.ESCOPO || 'ambos')}, ${inp('GUILD_ID')})`); break;

      // ---------- Bot and channels ----------
      case 'mov_presenca': L(`await rt.presence(${py(f.TIPO || 'Jogando')}, ${inp('TEXTO')})`); break;
      case 'mov_status': L(`await rt.status(${py(f.STATUS || 'online')})`); break;
      case 'mov_apelido_bot': L(`await rt.nickname(ctx, ${inp('NICK')})`); break;
      case 'mov_entrar_voz':
      case 'voz8_conectar_aead': L(`await rt.join_voice(ctx, ${inp('CANAL')})`); break;
      case 'mov_sair_voz': L('await rt.leave_voice(ctx)'); break;
      case 'mov_mover_membro': L(`await rt.move_member(ctx, ${inp('MEMBRO')}, ${inp('CANAL')})`); break;
      case 'mov_ir_shard': L(`# Shards: rode o bot com Bot(num_shards=..., shard_id=${inp('SHARD')})`); break;

      // ---------- Messages ----------
      case 'apa_responder': L(`await rt.reply(ctx, ${inp('TEXTO')})`); break;
      case 'apa_responder_temp': L(`await rt.reply_temp(ctx, ${inp('TEXTO')}, ${inp('SEG')})`); break;
      case 'apa_enviar_canal': L(`await rt.send_channel(${inp('CANAL')}, ${inp('TEXTO')})`); break;
      case 'apa_embed': L(`await rt.embed(ctx, ${inp('TITULO')}, ${inp('DESC')}, ${py(f.COR || '#5865F2')})`); break;
      case 'apa_embed_completo': L(`await rt.embed(ctx, ${inp('TITULO')}, ${inp('DESC')}, ${py(f.COR || '#5865F2')}, ${inp('RODAPE')})`); break;
      case 'apa_reagir': L(`await rt.react(ctx, ${inp('EMOJI')})`); break;
      case 'apa_editar_ultima': L(`await rt.edit_last(ctx, ${inp('TEXTO')})`); break;
      case 'apa_apagar_msg': L('await rt.delete_message(ctx)'); break;
      case 'apa_fixar_msg': L(`await rt.pin(ctx, ${py(f.ACAO || 'pin')})`); break;
      case 'apa_digitando': L(`await rt.typing(ctx, ${inp('SEG')})`); break;
      case 'cmp_followup': L(`await rt.followup(ctx, ${inp('TEXTO')}, ${(f.EFEMERO || 'nao') === 'sim' ? 'True' : 'False'})`); break;

      // ---------- Components ----------
      case 'cmp_container_v2': L(`await rt.container(ctx, ${inp('TEXTO')}, ${inp('BTN_TXT')}, ${py(f.BTN_ID || 'btn_global')})`); break;
      case 'cmp_botoes_duplos':
        L(`await rt.buttons(ctx, ${inp('TEXTO')}, [(${inp('BTN1_TXT')}, ${py(f.BTN1_ID || 'btn_sim')}, 3), (${inp('BTN2_TXT')}, ${py(f.BTN2_ID || 'btn_nao')}, 4)])`); break;
      case 'cmp_link_button': L(`await rt.link_button(ctx, ${inp('TEXTO')}, ${inp('LABEL')}, ${inp('URL')})`); break;
      case 'cmp_select_menu': L(`await rt.select_menu(ctx, ${py(f.ID || 'menu')}, ${inp('PLACEHOLDER')}, ${inp('OPCOES')})`); break;
      case 'cmp_modal': L(`await rt.modal(ctx, ${inp('TITULO')}, ${inp('CAMPO')}, ${py(f.ID || 'formulario')})`); break;
      case 'cmp_enquete': L(`await rt.poll(ctx, ${inp('PERGUNTA')}, ${inp('OPCOES')})`); break;

      // ---------- Voice and music ----------
      case 'voz8_tocar_sintetizador': L('rt.browser_only("sintetizador")'); break;
      case 'som_efeito_painel': L('rt.browser_only("efeito sonoro")'); break;
      case 'voz8_udp_discovery': L('# A descoberta de IP/UDP acontece sozinha ao entrar no canal de voz'); break;
      case 'voz8_efeito_dsp': L(`await rt.set_filter(ctx, ${py(f.FILTRO || 'normal')})`); break;
      case 'voz8_fila_add': L(`await rt.enqueue(ctx, ${inp('MUSICA')})`); break;
      case 'som_tocar_ytdlp': L(`await rt.play(ctx, ${inp('BUSCA')})`); break;
      case 'som_parar': L('await rt.music(ctx, "parar")'); break;
      case 'som_pausar': L(`await rt.music(ctx, ${py(f.ACAO || 'pausar')})`); break;
      case 'som_volume': L(`rt.set_volume(ctx, ${inp('VOL')})`); break;
      case 'som_volume_mudar': L(`rt.change_volume(ctx, ${inp('VOL')})`); break;

      // ---------- Threads and roles ----------
      case 'thd_criar': L(`await rt.create_thread(ctx, ${inp('NOME')}, ${Number(f.TEMPO || 60) || 60})`); break;
      case 'thd_criar_post_forum': L(`await rt.forum_post(ctx, ${inp('TITULO')}, ${inp('MSG')})`); break;
      case 'thd_arquivar': L(`await rt.thread_state(${inp('ID')}, ${py(f.ACAO || 'archive')})`); break;
      case 'thd_atualizar': L(`await rt.rename_thread(${inp('ID')}, ${inp('NOME')})`); break;
      case 'thd_apagar': L(`await rt.delete_thread(${inp('ID')})`); break;
      case 'thd_add_membro': L(`await rt.thread_member(${inp('USER')}, ${inp('THREAD')}, True)`); break;
      case 'thd_rem_membro': L(`await rt.thread_member(${inp('USER')}, ${inp('THREAD')}, False)`); break;
      case 'thd_dar_cargo': L(`await rt.role(ctx, ${inp('ROLE_ID')}, ${inp('USER')}, True)`); break;
      case 'thd_remover_cargo': L(`await rt.role(ctx, ${inp('ROLE_ID')}, ${inp('USER')}, False)`); break;

      // ---------- Webhooks, REST, invites, events ----------
      case 'wbh_enviar_custom': L(`await rt.webhook_send(ctx, ${inp('NOME')}, ${inp('TEXTO')})`); break;
      case 'wbh_crosspost': L('await rt.crosspost(ctx)'); break;
      case 'wbh_criar_convite': L(`await rt.create_invite(ctx, ${inp('USOS')}, ${inp('MIN')})`); break;
      case 'wbh_criar_evento': L(`await rt.schedule_event(ctx, ${inp('NOME')}, ${inp('DESC')})`); break;
      case 'rst_request': L(`await rt.request(${py(f.METODO || 'GET')}, str(${inp('ROTA')}))`); break;
      case 'rst_webhook': L(`await rt.webhook_url(${inp('URL')}, ${inp('MSG')})`); break;
      case 'rst_config_intents': L('# Intents: veja INTENTS no topo do arquivo (só as que os blocos usam)'); break;
      case 'rst_set_token': L('# O token vem da variável de ambiente DISCORD_TOKEN (nunca escreva o token no código)'); break;
      case 'rst_start_monitor': L(`log.info("Monitor do Gateway: %s", ${inp('TAG')})`); break;

      // ---------- Economy ----------
      case 'eco_dar_xp': L(`rt.give_xp(${inp('USER')}, ${inp('XP')})`); break;
      case 'eco_dar_moedas': L(`rt.give_coins(${inp('USER')}, ${inp('MOEDAS')})`); break;
      case 'eco_salvar_kv': L(`rt.kv_set(${inp('CHAVE')}, ${inp('VALOR')})`); break;

      // ---------- AI ----------
      case 'iad_responder_ia': L(`await rt.ai_reply(ctx, ${inp('PERSONA')})`); break;
      case 'iad_resumir_canal': L(`await rt.ai_summary(ctx, ${inp('QTD')})`); break;

      // ---------- Events used as statements ----------
      case 'evt_transmitir': L(`await rt.broadcast(${py(f.MSG || 'alerta')}, ctx)`); break;
      case 'evt_clicar_bandeira':
      case 'evt_clicar_parar': L('# Bandeira verde / parar: só existem no simulador do editor'); break;

      // ---------- Control ----------
      case 'ctl_esperar': L(`await asyncio.sleep(rt.num(${inp('SEG')}))`); break;
      case 'ctl_defer':
        L('if getattr(ctx, "interaction", None):');
        L(`${IND}await ctx.defer()`);
        break;
      case 'ctl_repetir':
        L(`for _ in range(int(rt.num(${inp('VEZES')}))):`);
        linhas.push(...sub('SUB'));
        break;
      case 'ctl_sempre':
        L('while True:');
        linhas.push(...sub('SUB'));
        L(`${IND}await asyncio.sleep(0.05)`);
        break;
      case 'ctl_se':
      case 'ctl_se_senao': {
        L(`if ${inp('COND')}:`);
        linhas.push(...sub('SUB'));
        const n = Number(atual.extraState?.elseIfCount || 0);
        for (let i = 1; i <= n; i++) {
          L(`elif ${exprPythonDe(blocoDe(atual.inputs?.['IF' + i]), gc)}:`);
          linhas.push(...sub('DO' + i));
        }
        if (atual.inputs?.SUB2?.block) {
          L('else:');
          linhas.push(...sub('SUB2'));
        }
        break;
      }
      case 'ctl_esperar_ate':
        L(`while not (${inp('COND')}):`);
        L(`${IND}await asyncio.sleep(0.1)`);
        break;
      case 'ctl_repetir_ate':
        L(`while not (${inp('COND')}):`);
        linhas.push(...sub('SUB'));
        L(`${IND}await asyncio.sleep(0.05)`);
        break;
      case 'ctl_para_cada':
        L(`for _item in list(${inp('LISTA')}):`);
        L(`${IND}V[${py(nomeVar(gc, f.VAR))}] = _item`);
        linhas.push(...sub('SUB'));
        break;
      case 'ctl_sair_laco': L('break'); break;
      case 'ctl_parar': L('return'); break;

      // ---------- Variables and lists ----------
      case 'var_definir': L(`V[${py(nomeVar(gc, f.VAR))}] = ${inp('VALOR')}`); break;
      case 'var_adicionar': {
        const nome = py(nomeVar(gc, f.VAR));
        L(`V[${nome}] = rt.add(V.get(${nome}, 0), ${inp('VALOR')})`);
        break;
      }
      case 'var_mostrar':
      case 'var_esconder': L('# mostrar/esconder a variável só muda o simulador'); break;
      case 'arr_adicionar': {
        const nome = py(nomeVar(gc, f.VAR));
        L(`if not isinstance(V.get(${nome}), list):`);
        L(`${IND}V[${nome}] = []`);
        L(`V[${nome}].append(${inp('VALOR')})`);
        break;
      }
      case 'arr_remover': {
        const nome = py(nomeVar(gc, f.VAR));
        L(`if isinstance(V.get(${nome}), list) and 0 < int(rt.num(${inp('N')})) <= len(V[${nome}]):`);
        L(`${IND}V[${nome}].pop(int(rt.num(${inp('N')})) - 1)`);
        break;
      }
      case 'arr_limpar': L(`V[${py(nomeVar(gc, f.VAR))}] = []`); break;

      // ---------- My blocks ----------
      case 'procedures_callnoreturn':
        L(`await bloco_${ident(atual.extraState?.name || f.NAME || 'meu_bloco', 'meu_bloco')}(ctx)`);
        break;
      default:
        // Blocks without Python code (for example new ones added in the API tab) stay as comments
        L(`# O bloco "${String(atual.type).replace(/[^\w-]/g, '')}" não tem código Python`);
    }
    atual = atual.next?.block || null;
  }
  return linhas;
}

// =============================================================================
// Intents: only the ones the blocks need
// =============================================================================
function intentsUsadas(cogs) {
  const t = JSON.stringify(cogs || []);
  const intents = ['GUILDS'];
  if (/evt_mensagem|evt_comando_prefixo|sen_conteudo_msg|sen_arg_comando|mod_profanity|mod_antiflood|sen_contem_palavrao|sen_detectou_flood|iad_/.test(t)) {
    intents.push('GUILD_MESSAGES', 'MESSAGE_CONTENT');
  }
  if (/evt_membro|thd_dar_cargo|thd_remover_cargo/.test(t)) intents.push('GUILD_MEMBERS');
  if (/mod_kick|mod_ban|mod_unban|mod_bulk_ban|amd_/.test(t)) intents.push('GUILD_MODERATION');
  if (/voz8_|som_|mov_entrar_voz|mov_sair_voz|mov_mover_membro/.test(t)) intents.push('GUILD_VOICE_STATES');
  if (/apa_reagir/.test(t)) intents.push('GUILD_MESSAGE_REACTIONS');
  return intents;
}

/** Generates the whole bot.py (runtime helpers + the code of every module). */
export function gerarCodigoPythonCompleto(cogs, prefixo = '!') {
  const meta = DISCORD_API_REGISTRY.meta;
  const intents = intentsUsadas(cogs);
  const usaVoz = intents.includes('GUILD_VOICE_STATES');
  const corpo = [];
  const nomesUsados = new Set();
  const unico = (base) => {
    let nome = base, i = 2;
    while (nomesUsados.has(nome)) nome = `${base}_${i++}`;
    nomesUsados.add(nome);
    return nome;
  };
  let comandosLocais = false;

  for (const cog of cogs || []) {
    const gc = novoContexto(cog.blocos?.variables);
    corpo.push(`# ==================== Módulo: ${String(cog.nome || 'principal').replace(/[\r\n]/g, ' ')} ====================`);
    for (const topo of cog.blocos?.blocks?.blocks || []) {
      const f = topo.fields || {};
      const linhasBloco = linhasPythonDeCadeia(topo.next?.block, IND + IND, gc);
      const seguro = linhasBloco.length ? linhasBloco : [`${IND}${IND}pass`];
      // Every script runs inside try/except: one failing block never stops the bot
      const funcao = (cabecalho, preparo) => [
        cabecalho,
        ...preparo.map((l) => IND + l),
 `${IND}try:`,
        ...seguro,
 `${IND}except Exception as exc:  # noqa: BLE001`,
 `${IND}${IND}rt.on_error(exc)`,
 ''
      ];
      switch (topo.type) {
        case 'evt_bandeira': {
          const fn = unico('quando_pronto');
          corpo.push(...funcao(`async def ${fn}(data):`, ['ctx = None']));
          corpo.push(`bot.event_handler.register("on_ready", ${fn})`, '', '');
          break;
        }
        case 'evt_comando_prefixo':
        case 'evt_comando_slash':
        case 'evt_comando_slash_escopo': {
          const nome = commandName(f.CMD || (topo.type === 'evt_comando_prefixo' ? 'ping' : 'info'));
          if (topo.type !== 'evt_comando_prefixo' && (f.ESCOPO || 'local') === 'local') comandosLocais = true;
          const fn = unico(`cmd_${ident(nome)}`);
          const desc = String(f.DESC || `Comando ${nome}`).slice(0, 100);
          corpo.push(`@bot.command(name=${py(nome)}, description=${py(desc)})`);
          corpo.push(...funcao(`async def ${fn}(ctx: CommandContext, *args):`, []), '');
          break;
        }
        case 'evt_mensagem': {
          const fn = unico('quando_mensagem');
          corpo.push(...funcao(`async def ${fn}(data):`, ['ctx = rt.message_context(data)', 'if ctx is None:', `${IND}return`]));
          corpo.push(`bot.event_handler.register("on_message_create", ${fn})`, '', '');
          break;
        }
        case 'evt_membro': {
          const sair = (f.ACAO || 'entrar') === 'sair';
          const fn = unico(sair ? 'quando_membro_sai' : 'quando_membro_entra');
          corpo.push(...funcao(`async def ${fn}(data):`, ['ctx = rt.member_context(data)']));
          corpo.push(`bot.event_handler.register("${sair ? 'on_guild_member_remove' : 'on_guild_member_add'}", ${fn})`, '', '');
          break;
        }
        case 'evt_botao_clicado': {
          const id = String(f.ID || 'btn');
          const fn = unico(`quando_clicar_${ident(id, 'botao')}`);
          corpo.push(...funcao(`async def ${fn}(interaction):`, ['ctx = rt.interaction_context(interaction)']));
          corpo.push(`bot.register_component_callback(${py(id)}, ${fn})`);
          corpo.push(`bot.register_modal_callback(${py(id)}, ${fn})`, '', '');
          break;
        }
        case 'evt_loop_tempo': {
          const fn = unico('a_cada_tempo');
          corpo.push(...funcao(`async def ${fn}(ctx):`, []));
          corpo.push(`rt.add_loop(${exprPythonDe(blocoDe(topo.inputs?.SEG), gc)}, ${fn})`, '', '');
          break;
        }
        case 'evt_receber': {
          const fn = unico(`quando_receber_${ident(f.MSG || 'alerta')}`);
          corpo.push(...funcao(`async def ${fn}(ctx):`, []));
          corpo.push(`rt.on_broadcast(${py(f.MSG || 'alerta')}, ${fn})`, '', '');
          break;
        }
        case 'procedures_defnoreturn':
          corpo.push(...funcao(`async def bloco_${ident(f.NAME || 'meu_bloco', 'meu_bloco')}(ctx):`, []), '');
          break;
        default:
          break; // loose blocks without an event on top do not run
      }
    }
  }

  return [
 '# ==============================================================================',
 '# Gerado pelo editor de blocos do brazbot.py',
 `# Biblioteca: brazbot.py v${meta.libraryVersion} (Discord API ${meta.discordRestVersion}, Voice ${meta.discordVoiceVersion})`,
 '# Rode com: DISCORD_TOKEN=seu_token python bot.py',
 '# Opcional: DISCORD_GUILD_ID (servidor de teste) e DISCORD_CHANNEL_ID (canal padrão)',
 '# ==============================================================================',
    RUNTIME_PY.trim(),
 '',
 '',
 '# ------------------------------------------------------------------------------',
 '# Configuração do bot',
 '# ------------------------------------------------------------------------------',
 'try:',
 `${IND}from dotenv import load_dotenv`,
 `${IND}load_dotenv()`,
 'except ImportError:',
 `${IND}pass`,
 '',
 'logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")',
 `INTENTS = ${JSON.stringify(intents).replace(/","/g, '", "')}${usaVoz ? '  # voz precisa de FFmpeg e libopus' : ''}`,
 'GUILD_ID = os.environ.get("DISCORD_GUILD_ID", "")',
 'V = {}  # variáveis dos blocos',
 '',
 `bot = Bot(command_prefix=${py(prefixo || '!')}, intents=INTENTS)`,
 'rt = BlocordRuntime(bot)',
    ...(comandosLocais
      ? ['if GUILD_ID:', `${IND}bot._sync_guild_id = GUILD_ID  # comandos "locais" aparecem na hora neste servidor`]
      : ['# Comandos globais podem levar alguns minutos para aparecer na Discord']),
 'bot.event_handler.register("on_ready", lambda data: rt.start_loops())',
 '',
 '',
    ...corpo,
 'if __name__ == "__main__":',
 `${IND}token = os.environ.get("DISCORD_TOKEN", "")`,
 `${IND}if not token:`,
 `${IND}${IND}raise SystemExit("Defina a variável de ambiente DISCORD_TOKEN com o token do bot.")`,
 `${IND}bot.run(token)`,
 ''
  ].join('\n');
}
