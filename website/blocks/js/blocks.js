// =============================================================================
// blocks.js — Blocos compactos (estilo Scratch / BlocosIA Studio) com a
//             categoria "Bot & Canais" (substituindo "Movimento") e suporte
//             completo a Variáveis, Meus Blocos e mutadores.
// =============================================================================
import {
  CORES, BANDEIRA_SVG, PARAR_SVG, BOTAO_MAIS_MENOS,
  n, b, dd, tx, v, CMD, HAT, CAP, REP, BOO,
  N, T, blk, lbl, sep, DEFS, def, ESPACO_BUSCA
} from './cores-e-construtores.js';
import { EXTENSOES_DISCORD } from './extensoes.js';

export const ATIVIDADES_MENU = [['Jogando', 'Jogando'], ['Ouvindo', 'Ouvindo'], ['Assistindo', 'Assistindo'], ['Transmitindo', 'Transmitindo'], ['Competindo', 'Competindo']];
export const STATUS_MENU = [['online', 'online'], ['ausente', 'idle'], ['ocupado', 'dnd'], ['invisível', 'invisible']];
export const CORES_EMBED = [['azul', '#5865F2'], ['verde', '#23A55A'], ['amarelo', '#F0B232'], ['vermelho', '#F23F43'], ['roxo', '#6E56CF'], ['rosa', '#D65CD6'], ['turquesa', '#12B5A5']];
export const PERMISSOES_MENU = [['ADMIN', 'ADMINISTRATOR'], ['MENSAGENS', 'MANAGE_MESSAGES'], ['BANIR', 'BAN_MEMBERS'], ['EXPULSAR', 'KICK_MEMBERS'], ['CANAIS', 'MANAGE_CHANNELS'], ['CARGOS', 'MANAGE_ROLES']];

export const ESCOPO_LIMPEZA_SLASH = [
  ['local + global', 'ambos'],
  ['só deste servidor', 'guild'],
  ['só globais', 'global']
];

// ===== 1. Bot & Canais (Substitui Movimento) =====
const M = CORES.movimento;
def('mov_presenca', 'atividade %1 %2', [dd('TIPO', ATIVIDADES_MENU), n('TEXTO')], CMD, M, { tooltip: 'Muda a atividade exibida no perfil do bot na Discord (Opcode 3 Presence Update).' });
def('mov_status', 'status do bot %1', [dd('STATUS', STATUS_MENU)], CMD, M, { tooltip: 'Altera o status online/ausente/ocupado/invisível do bot.' });
def('mov_apelido_bot', 'apelido do bot %1', [n('NICK')], CMD, M, { tooltip: 'Altera o apelido (nick) do bot no servidor atual.' });
def('mov_entrar_voz', 'entrar na voz %1', [n('CANAL')], CMD, M, { tooltip: 'Conecta o bot ao canal de voz informado (Voice Gateway v8).' });
def('mov_sair_voz', 'sair do canal de voz', [], CMD, M, { tooltip: 'Desconecta o bot do canal de voz.' });
def('mov_mover_membro', 'mover %1 para canal %2', [n('MEMBRO'), n('CANAL')], CMD, M, { tooltip: 'Move um membro para outro canal de voz.' });
def('mov_ir_shard', 'usar shard nº %1', [n('SHARD')], CMD, M, { tooltip: 'Roteia a conexão para o Shard especificado.' });
def('mov_canal_atual_nome', 'ID do canal atual', [], REP, M);
def('mov_shard_id', 'shard atual', [], REP, M);

// ===== 2. Aparência (Mensagens, Embeds e Reações Compactos) =====
const A = CORES.aparencia;
def('apa_responder', 'responder %1', [n('TEXTO')], CMD, A, { tooltip: 'Responde diretamente à mensagem ou comando Slash na Discord.' });
def('apa_responder_temp', 'responder %1 por %2 s', [n('TEXTO'), n('SEG')], CMD, A, { tooltip: 'Envia uma resposta temporária.' });
def('apa_enviar_canal', 'enviar em %1 : %2', [n('CANAL'), n('TEXTO')], CMD, A, { tooltip: 'Envia mensagem diretamente no canal de ID informado (POST /channels/{id}/messages).' });
def('apa_embed', 'embed %1 texto %2 cor %3', [n('TITULO'), n('DESC'), dd('COR', CORES_EMBED)], CMD, A, { tooltip: 'Envia um cartão Rich Embed na Discord.' });
def('apa_embed_completo', 'embed %1 texto %2 rodapé %3 cor %4', [n('TITULO'), n('DESC'), n('RODAPE'), dd('COR', CORES_EMBED)], CMD, A);
def('apa_reagir', 'reagir com %1', [n('EMOJI')], CMD, A);
def('apa_editar_ultima', 'editar resposta para %1', [n('TEXTO')], CMD, A);
def('apa_apagar_msg', 'apagar mensagem recebida', [], CMD, A);
def('apa_fixar_msg', '%1 mensagem', [dd('ACAO', [['fixar', 'pin'], ['desafixar', 'unpin']])], CMD, A);
def('apa_digitando', 'digitando por %1 s', [n('SEG')], CMD, A);

// ===== 3. Som =====
const S = CORES.som;
def('som_tocar_ytdlp', 'tocar música %1', [n('BUSCA')], CMD, S, { tooltip: 'Toca áudio Opus 48kHz via MusicPlayer (yt-dlp + FFmpegOpusAudio).' });
def('som_efeito_painel', 'tocar som %1', [dd('SOM', [['vitória', 'vitoria'], ['bipe', 'bipe'], ['alerta', 'alerta']])], CMD, S);
def('som_parar', 'parar música', [], CMD, S);
def('som_pausar', '%1 música', [dd('ACAO', [['pausar', 'pausar'], ['retomar', 'retomar'], ['pular', 'pular']])], CMD, S);
def('som_volume', 'volume %1 %', [n('VOL')], CMD, S);
def('som_volume_mudar', 'mudar volume em %1 %', [n('VOL')], CMD, S);
def('som_volume_valor', 'volume atual', [], REP, S);
def('som_musica_atual', 'música atual', [], REP, S);

// ===== 4. Eventos (Compactos: Limpar Slash, 1 Servidor Local e Global) =====
const E = CORES.eventos;
def('evt_bandeira', 'quando %1 for clicada', [{ type: 'field_image', src: BANDEIRA_SVG, width: 22, height: 22, alt: 'bandeira' }], HAT, E, { tooltip: 'Inicia o bot na Discord e executa os blocos abaixo assim que conectar (on_ready).' });
def('evt_limpar_slash_antigos', 'limpar Slash %1 (servidor %2)', [
  dd('ESCOPO', ESCOPO_LIMPEZA_SLASH),
  n('GUILD_ID')
], CMD, E, { tooltip: 'Apaga comandos Slash antigos de bots anteriores na Discord (PUT .../commands -> []).' });
def('evt_sincronizar_slash_local', 'Slash só no servidor %1 (limpar: %2)', [
  n('GUILD_ID'),
  dd('LIMPAR', [['local + global', 'ambos'], ['só local', 'guild'], ['não', 'nao']])
], CMD, E, { tooltip: 'Registra os comandos Slash apenas em 1 servidor (Guild ID) para teste imediato.' });
def('evt_sincronizar_slash_global', 'Slash global (limpar servidor %1: %2)', [
  n('GUILD_ID'),
  dd('LIMPAR_LOCAL', [['sim', 'sim'], ['não', 'nao']])
], CMD, E, { tooltip: 'Envia os comandos Slash globalmente para todos os servidores na Discord.' });
def('evt_comando_slash_escopo', 'ao usar / %1 (%2) %3', [
  tx('CMD', 'info'),
  tx('DESC', 'Painel do bot'),
  dd('ESCOPO', [['local', 'local'], ['global', 'global']])
], HAT, E, { tooltip: 'Dispara quando alguém executa este comando Slash na Discord (INTERACTION_CREATE).' });
def('evt_comando_slash', 'ao usar / %1 (%2)', [tx('CMD', 'info'), tx('DESC', 'Mostra informações')], HAT, E);
def('evt_comando_prefixo', 'ao usar ! %1', [tx('CMD', 'ping')], HAT, E);
def('evt_mensagem', 'ao receber mensagem', [], HAT, E);
def('evt_membro', 'quando membro %1', [dd('ACAO', [['entrar', 'entrar'], ['sair', 'sair']])], HAT, E);
def('evt_botao_clicado', 'ao clicar botão %1', [tx('ID', 'btn_global')], HAT, E);
def('evt_loop_tempo', 'a cada %1 s repetir', [n('SEG')], HAT, E);
def('evt_receber', 'quando receber %1', [tx('MSG', 'alerta')], HAT, E);
def('evt_transmitir', 'transmitir %1', [tx('MSG', 'alerta')], CMD, E);
def('evt_clicar_bandeira', 'clicar na %1', [{ type: 'field_image', src: BANDEIRA_SVG, width: 20, height: 20, alt: 'bandeira' }], CAP, E);
def('evt_clicar_parar', 'clicar no %1', [{ type: 'field_image', src: PARAR_SVG, width: 20, height: 20, alt: 'parar' }], CAP, E);

// ===== 5. Controle =====
const C = CORES.controle;
def('ctl_esperar', 'esperar %1 s', [n('SEG')], CMD, C);
def('ctl_defer', 'adiar resposta (defer)', [], CMD, C, { tooltip: 'Envia DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE para a Discord.' });
def('ctl_cooldown', 'cooldown de %1 s', [n('SEG')], CMD, C);
DEFS.push({ type: 'ctl_repetir', message0: 'repita %1 vezes', args0: [n('VEZES')], message1: '%1', args1: [{ type: 'input_statement', name: 'SUB' }], ...CMD, colour: C, inputsInline: true });
DEFS.push({ type: 'ctl_sempre', message0: 'sempre', message1: '%1', args1: [{ type: 'input_statement', name: 'SUB' }], previousStatement: null, colour: C });
DEFS.push({ type: 'ctl_se', message0: 'se %1 então', args0: [b('COND')], message1: '%1', args1: [{ type: 'input_statement', name: 'SUB' }], ...CMD, colour: C, inputsInline: true });
DEFS.push({ type: 'ctl_se_senao', message0: 'se %1 então', args0: [b('COND')], message1: '%1', args1: [{ type: 'input_statement', name: 'SUB' }], message2: 'senão', message3: '%1', args3: [{ type: 'input_statement', name: 'SUB2' }], ...CMD, colour: C, inputsInline: true });
def('ctl_esperar_ate', 'esperar até %1', [b('COND')], CMD, C);
DEFS.push({ type: 'ctl_repetir_ate', message0: 'repita até %1', args0: [b('COND')], message1: '%1', args1: [{ type: 'input_statement', name: 'SUB' }], ...CMD, colour: C, inputsInline: true });
DEFS.push({ type: 'ctl_para_cada', message0: 'para cada %1 em %2', args0: [{ type: 'field_variable', name: 'VAR', variable: 'item' }, n('LISTA')], message1: '%1', args1: [{ type: 'input_statement', name: 'SUB' }], ...CMD, colour: C, inputsInline: true });
def('ctl_sair_laco', 'sair do laço', [], CAP, C);
def('ctl_parar', 'parar %1', [dd('QUAL', [['este script', 'este'], ['tudo', 'todos']])], CAP, C);

// ===== 6. Sensores (Compactos) =====
const SE = CORES.sensores;
def('sen_conteudo_msg', 'conteúdo da mensagem', [], REP, SE);
def('sen_arg_comando', 'opção %1 do comando', [n('NUM')], REP, SE);
def('sen_autor_nome', 'nome do autor', [], REP, SE);
def('sen_autor_id', 'ID do autor', [], REP, SE);
def('sen_autor_mencao', 'menção ao autor', [], REP, SE);
def('sen_canal_id', 'ID do canal', [], REP, SE);
def('sen_servidor_id', 'ID do servidor', [], REP, SE);
def('sen_latencia', 'latência (ms)', [], REP, SE);
def('sen_slash_registrados', 'Slash ativos', [], REP, SE);
def('sen_tem_permissao', 'tem permissão %1 ?', [dd('PERM', PERMISSOES_MENU)], BOO, SE);
def('sen_eh_admin', 'é admin?', [], BOO, SE);
def('sen_menciona_bot', 'mencionou o bot?', [], BOO, SE);
def('sen_contem_palavrao', 'tem palavrão?', [], BOO, SE);
def('sen_detectou_flood', 'detectou flood?', [], BOO, SE);
def('sen_atual', '%1 atual', [dd('QUAL', [['hora', 'hora'], ['minuto', 'minuto'], ['segundo', 'segundo'], ['dia', 'dia'], ['mês', 'mes'], ['ano', 'ano']])], REP, SE);

// ===== 7. Operadores =====
const O = CORES.operadores;
def('op_soma', '%1 + %2', [n('A'), n('B')], REP, O);
def('op_sub', '%1 - %2', [n('A'), n('B')], REP, O);
def('op_mul', '%1 * %2', [n('A'), n('B')], REP, O);
def('op_div', '%1 / %2', [n('A'), n('B')], REP, O);
def('op_aleatorio', 'sortear entre %1 e %2', [n('A'), n('B')], REP, O);
def('op_maior', '%1 > %2', [n('A'), n('B')], BOO, O);
def('op_menor', '%1 < %2', [n('A'), n('B')], BOO, O);
def('op_igual', '%1 = %2', [n('A'), n('B')], BOO, O);
def('op_e', '%1 e %2', [b('A'), b('B')], BOO, O);
def('op_ou', '%1 ou %2', [b('A'), b('B')], BOO, O);
def('op_nao', 'não %1', [b('A')], BOO, O);
def('op_juntar', 'juntar %1 e %2', [n('A'), n('B')], REP, O);
def('op_contem', '%1 contém %2 ?', [n('A'), n('B')], BOO, O);
def('op_tamanho', 'tamanho de %1', [n('A')], REP, O);
def('op_substituir', 'trocar %1 por %2 em %3', [n('A'), n('B'), n('TEXTO')], REP, O);
def('op_texto_fn', '%1 em %2', [n('TEXTO'), dd('FN', [['MAIÚSCULAS', 'mai'], ['minúsculas', 'min'], ['sem espaços', 'aparar']])], REP, O);
def('op_se_valor', 'se %1 então %2 senão %3', [b('C'), n('A'), n('B')], REP, O);
def('op_intents', 'Intent %1', [dd('INTENT', [['MESSAGE_CONTENT', 'MESSAGE_CONTENT'], ['GUILD_MEMBERS', 'GUILD_MEMBERS'], ['VOICE_STATES', 'GUILD_VOICE_STATES'], ['ALL', 'ALL']])], REP, O);

// ===== 8. Variáveis =====
const V = CORES.variaveis;
def('var_definir', 'mudar %1 para %2', [v('VAR'), n('VALOR')], CMD, V);
def('var_adicionar', 'adicionar %1 a %2', [n('VALOR'), v('VAR')], CMD, V);
def('var_mostrar', 'mostrar variável %1', [v('VAR')], CMD, V);
def('var_esconder', 'esconder variável %1', [v('VAR')], CMD, V);

// ===== 9. Listas =====
const AR = CORES.listas;
def('arr_criar', 'lista com %1 , %2 , %3', [n('ITEM0'), n('ITEM1'), n('ITEM2')], REP, AR, { tooltip: 'Cria uma lista. Use + e − para mudar a quantidade de itens.' });
def('arr_vazia', 'lista vazia', [], REP, AR);
def('arr_item', 'item %1 de %2', [n('N'), n('LISTA')], REP, AR);
def('arr_tamanho', 'tamanho de %1', [n('LISTA')], REP, AR);
def('arr_contem', '%1 contém %2 ?', [n('LISTA'), n('VALOR')], BOO, AR);
def('arr_adicionar', 'adicionar %1 em %2', [n('VALOR'), v('VAR')], CMD, AR);
def('arr_remover', 'remover item %1 de %2', [n('N'), v('VAR')], CMD, AR);
def('arr_limpar', 'limpar lista %1', [v('VAR')], CMD, AR);
def('arr_juntar', 'juntar %1 com %2', [n('LISTA'), n('SEP')], REP, AR);

// ===== Flyout Dinâmico de Variáveis (Igual ao BlocosIA Studio) =====
export function flyoutVariaveis(ws) {
  const itens = [{ kind: 'button', text: 'Criar uma variável', callbackkey: 'CRIAR_VARIAVEL' }];
  const vars = ws.getVariableMap().getVariablesOfType('').sort((a, b) => a.getName().localeCompare(b.getName()));
  if (!vars.length) return itens;
  for (const vr of vars) {
    itens.push({ kind: 'block', type: 'variables_get', fields: { VAR: { id: vr.getId() } } });
  }
  const primeiro = vars[0].getId();
  itens.push(sep());
  itens.push({ kind: 'block', type: 'var_definir', fields: { VAR: { id: primeiro } }, inputs: { VALOR: T('0') } });
  itens.push({ kind: 'block', type: 'var_adicionar', fields: { VAR: { id: primeiro } }, inputs: { VALOR: N(1) } });
  itens.push({ kind: 'block', type: 'var_mostrar', fields: { VAR: { id: primeiro } } });
  itens.push({ kind: 'block', type: 'var_esconder', fields: { VAR: { id: primeiro } } });
  return itens;
}

// ===== Mutadores e Blocos Especiais =====
export function definirSeComMutador(Blockly) {
  if (Blockly.Extensions.isRegistered?.('bia_se_mutador')) Blockly.Extensions.unregister('bia_se_mutador');
  const MIXIN = {
    saveExtraState() {
      if (!this.elseifCount_ && this.elseCount_ === this.padraoSenao_) return null;
      return { elseIfCount: this.elseifCount_, hasElse: !!this.elseCount_ };
    },
    loadExtraState(st) {
      this.elseifCount_ = Math.max(0, Math.min(20, Number(st?.elseIfCount) || 0));
      this.elseCount_ = st?.hasElse ? 1 : 0;
      this.updateShape_();
    },
    updateShape_() {
      if (this.getInput('SUB2')) this.removeInput('SUB2');
      if (this.getInput('SENAO')) this.removeInput('SENAO');
      for (let i = 1; this.getInput('IF' + i); i++) {
        this.removeInput('IF' + i);
        if (this.getInput('ENTAO' + i)) this.removeInput('ENTAO' + i);
        this.removeInput('DO' + i);
      }
      for (let i = 1; i <= this.elseifCount_; i++) {
        this.appendValueInput('IF' + i).setCheck('Boolean').appendField('senão se');
        this.appendDummyInput('ENTAO' + i).appendField('então');
        this.appendStatementInput('DO' + i);
      }
      if (this.elseCount_) {
        this.appendDummyInput('SENAO').appendField('senão');
        this.appendStatementInput('SUB2');
      }
    }
  };
  Blockly.Extensions.registerMutator('bia_se_mutador', MIXIN, null, ['controls_if_elseif', 'controls_if_else']);
}

export const BLOCOS_DINAMICOS = {
  arr_criar: { pares: false, rotulo: 'lista com', padrao: 3, cor: CORES.listas, max: 30 },
  json_objeto: { pares: true, rotulo: 'JSON com', padrao: 2, cor: CORES.resthttp, max: 20 }
};

export function definirBlocosVariaveisDinamicos(Blockly) {
  for (const [tipo, c] of Object.entries(BLOCOS_DINAMICOS)) {
    Blockly.Blocks[tipo] = {
      init() {
        this.itens_ = c.padrao;
        this.setOutput(true, null);
        this.setColour(c.cor);
        this.setInputsInline(true);
        this.appendDummyInput('TOPO').appendField(c.rotulo);
        this.atualizar_();
      },
      saveExtraState() { return { itens: this.itens_ }; },
      loadExtraState(st) {
        this.itens_ = Math.max(0, Math.min(c.max, Math.round(Number(st?.itens) || c.padrao)));
        this.atualizar_();
      },
      mudar_(d) {
        const novo = Math.max(0, Math.min(c.max, this.itens_ + d));
        if (novo === this.itens_) return;
        Blockly.Events.setGroup(true);
        this.itens_ = novo;
        this.atualizar_();
        Blockly.Events.setGroup(false);
      },
      atualizar_() {
        if (this.getInput('BOTOES')) this.removeInput('BOTOES');
        let i = 0;
        for (; i < this.itens_; i++) {
          if (this.getInput('ITEM' + i)) continue;
          const inp = this.appendValueInput('ITEM' + i);
          if (c.pares) {
            if (i > 0) inp.appendField(',');
            inp.appendField(new Blockly.FieldTextInput('k' + (i + 1)), 'CHAVE' + i).appendField(':');
          } else if (i > 0) {
            inp.appendField(',');
          }
          try {
            if (this.workspace?.rendered && !this.isInFlyout) {
              inp.connection?.setShadowState({ type: 'txt', fields: { TEXT: '' } });
            }
          } catch (e) {}
        }
        for (; this.getInput('ITEM' + i); i++) this.removeInput('ITEM' + i);
        const bt = this.appendDummyInput('BOTOES');
        if (this.itens_ > 0) bt.appendField(new Blockly.FieldImage(BOTAO_MAIS_MENOS('-'), 18, 18, '', () => this.mudar_(-1)));
        if (this.itens_ < c.max) bt.appendField(new Blockly.FieldImage(BOTAO_MAIS_MENOS('+'), 18, 18, '', () => this.mudar_(1)));
      }
    };
  }
}

export function definirMeusBlocosChapeuAberto(Blockly) {
  const procDef = Blockly.Blocks.procedures_defnoreturn;
  if (!procDef || procDef._biaSemAtualizar) return;
  procDef._biaSemAtualizar = true;
  const origInit = procDef.init;
  const aplicarChapeuAberto = function (bloco) {
    if (bloco.getInput('STACK')) bloco.removeInput('STACK', true);
    bloco.hasStatements_ = false;
    bloco.setOutput(false);
    bloco.setPreviousStatement(false);
    bloco.setNextStatement(true, null);
    bloco.setColour(CORES.meus);
    bloco.hat = 'cap';
  };
  procDef.setStatements_ = function () { aplicarChapeuAberto(this); };
  procDef.init = function () {
    origInit.call(this);
    aplicarChapeuAberto(this);
  };
  const procCall = Blockly.Blocks.procedures_callnoreturn;
  if (procCall && !procCall._biaCor) {
    procCall._biaCor = true;
    const callInit = procCall.init;
    procCall.init = function () {
      callInit.call(this);
      this.setColour(CORES.meus);
    };
  }
}

export function criarToolboxDiscord(extensoesAtivas) {
  const botCanais = [
    lbl('Status e Presença do Bot'),
    blk('mov_presenca', { TEXTO: T('BlocosIA v10') }),
    blk('mov_status'),
    blk('mov_apelido_bot', { NICK: T('SuperBot') }),
    sep(),
    lbl('Canais de Voz e Membros'),
    blk('mov_entrar_voz', { CANAL: T('ID_VOZ') }),
    blk('mov_sair_voz'),
    blk('mov_mover_membro', { MEMBRO: T('ID_MEMBRO'), CANAL: T('ID_CANAL') }),
    sep(),
    lbl('Shards e Canal Atual'),
    blk('mov_ir_shard', { SHARD: N(0) }),
    blk('mov_canal_atual_nome'),
    blk('mov_shard_id'),
  ];

  const apa = [
    lbl('Respostas e Mensagens'),
    blk('apa_responder', { TEXTO: T('Pong! ') }),
    blk('apa_responder_temp', { TEXTO: T('Pronto!'), SEG: N(5) }),
    blk('apa_enviar_canal', { CANAL: { block: { type: 'sen_canal_id' } }, TEXTO: T('Olá, servidor!') }),
    sep(),
    lbl('Rich Embeds'),
    blk('apa_embed', { TITULO: T('Status'), DESC: T('Bot online na Discord!') }),
    blk('apa_embed_completo', { TITULO: T('Aviso'), DESC: T('Sistema ativo.'), RODAPE: T('brazbot.py') }),
    sep(),
    lbl('Reações e Ações'),
    blk('apa_reagir', { EMOJI: T('👍') }),
    blk('apa_editar_ultima', { TEXTO: T('Editado!') }),
    blk('apa_apagar_msg'),
    blk('apa_fixar_msg'),
    blk('apa_digitando', { SEG: N(1) }),
  ];

  const som = [
    lbl('MusicPlayer (Opus 48kHz)'),
    blk('som_tocar_ytdlp', { BUSCA: T('Lo-Fi Beats') }),
    blk('som_pausar'),
    blk('som_parar'),
    sep(),
    lbl('Volume e Efeitos'),
    blk('som_volume', { VOL: N(85) }),
    blk('som_volume_mudar', { VOL: N(10) }),
    blk('som_efeito_painel'),
    sep(),
    blk('som_volume_valor'),
    blk('som_musica_atual'),
  ];

  const evt = [
    lbl('1. Limpar Slash & Sincronizar (Local vs Global)'),
    blk('evt_bandeira'),
    blk('evt_limpar_slash_antigos', { GUILD_ID: { block: { type: 'sen_servidor_id' } } }),
    blk('evt_sincronizar_slash_local', { GUILD_ID: { block: { type: 'sen_servidor_id' } } }),
    blk('evt_sincronizar_slash_global', { GUILD_ID: { block: { type: 'sen_servidor_id' } } }),
    sep(),
    lbl('2. Comandos Slash e Prefixo'),
    blk('evt_comando_slash_escopo'),
    blk('evt_comando_slash'),
    blk('evt_comando_prefixo'),
    sep(),
    lbl('3. Mensagens, Membros e Botões'),
    blk('evt_mensagem'),
    blk('evt_membro'),
    blk('evt_botao_clicado'),
    sep(),
    lbl('Loops e Eventos Internos'),
    blk('evt_loop_tempo', { SEG: N(60) }),
    blk('evt_receber'),
    blk('evt_transmitir'),
    blk('evt_clicar_bandeira'),
    blk('evt_clicar_parar'),
  ];

  const ctl = [
    lbl('Fluxo Assíncrono Discord'),
    blk('ctl_defer'),
    blk('ctl_cooldown', { SEG: N(5) }),
    blk('ctl_esperar', { SEG: N(1) }),
    sep(),
    lbl('Condições e Repetições'),
    blk('ctl_se'),
    blk('ctl_se_senao'),
    blk('ctl_repetir', { VEZES: N(5) }),
    blk('ctl_sempre'),
    blk('ctl_esperar_ate'),
    blk('ctl_repetir_ate'),
    sep(),
    lbl('Laços para Listas'),
    blk('ctl_para_cada', { LISTA: { block: { type: 'arr_criar', extraState: { itens: 3 }, inputs: { ITEM0: T('a'), ITEM1: T('b'), ITEM2: T('c') } } } }),
    blk('ctl_sair_laco'),
    blk('ctl_parar'),
  ];

  const sen = [
    lbl('Dados da Mensagem / Comando'),
    blk('sen_conteudo_msg'),
    blk('sen_arg_comando', { NUM: N(1) }),
    blk('sen_autor_nome'),
    blk('sen_autor_id'),
    blk('sen_autor_mencao'),
    sep(),
    lbl('Servidor, Canal e Slash'),
    blk('sen_servidor_id'),
    blk('sen_canal_id'),
    blk('sen_slash_registrados'),
    blk('sen_latencia'),
    sep(),
    lbl('Permissões e Filtros'),
    blk('sen_tem_permissao'),
    blk('sen_eh_admin'),
    blk('sen_menciona_bot'),
    blk('sen_contem_palavrao'),
    blk('sen_detectou_flood'),
    sep(),
    blk('sen_atual'),
  ];

  const ops = [
    blk('op_soma', { A: N(10), B: N(5) }),
    blk('op_sub', { A: N(10), B: N(5) }),
    blk('op_mul', { A: N(2), B: N(5) }),
    blk('op_div', { A: N(10), B: N(2) }),
    blk('op_aleatorio', { A: N(1), B: N(100) }),
    sep(),
    blk('op_maior', { A: T(''), B: T('50') }),
    blk('op_menor', { A: T(''), B: T('50') }),
    blk('op_igual', { A: T(''), B: T('ping') }),
    sep(),
    blk('op_e'), blk('op_ou'), blk('op_nao'),
    sep(),
    blk('op_juntar', { A: T('Olá '), B: T('mundo') }),
    blk('op_contem', { A: T('texto'), B: T('oi') }),
    blk('op_tamanho', { A: T('Discord') }),
    blk('op_substituir', { A: T('@'), B: T('a'), TEXTO: T('p@l@vr4o') }),
    blk('op_texto_fn', { TEXTO: T('brazbot') }),
    blk('op_se_valor', { A: T('Sim'), B: T('Não') }),
    sep(),
    blk('op_intents'),
  ];

  const lst = [
    lbl('Listas (Use + e −)'),
    blk('arr_criar', { ITEM0: T('a'), ITEM1: T('b'), ITEM2: T('c') }, null, { extraState: { itens: 3 } }),
    blk('arr_vazia'),
    blk('arr_item', { N: N(1) }),
    blk('arr_tamanho'),
    blk('arr_contem', { VALOR: T('a') }),
    sep(),
    blk('arr_adicionar', { VALOR: T('item') }),
    blk('arr_remover', { N: N(1) }),
    blk('arr_limpar'),
    blk('arr_juntar', { SEP: T(', ') }),
  ];

  const extsAtivas = EXTENSOES_DISCORD.filter((e) => extensoesAtivas.has(e.id));

  const contents = [
    { kind: 'category', name: 'Bot & Canais', colour: CORES.movimento, contents: [{ ...ESPACO_BUSCA }, ...botCanais] },
    { kind: 'category', name: 'Aparência', colour: CORES.aparencia, contents: [{ ...ESPACO_BUSCA }, ...apa] },
    { kind: 'category', name: 'Som', colour: CORES.som, contents: [{ ...ESPACO_BUSCA }, ...som] },
    { kind: 'category', name: 'Eventos', colour: CORES.eventos, contents: [{ ...ESPACO_BUSCA }, ...evt] },
    { kind: 'category', name: 'Controle', colour: CORES.controle, contents: [{ ...ESPACO_BUSCA }, ...ctl] },
    { kind: 'category', name: 'Sensores', colour: CORES.sensores, contents: [{ ...ESPACO_BUSCA }, ...sen] },
    { kind: 'category', name: 'Operadores', colour: CORES.operadores, contents: [{ ...ESPACO_BUSCA }, ...ops] },
    { kind: 'category', name: 'Variáveis', colour: CORES.variaveis, custom: 'VARIAVEIS' },
    { kind: 'category', name: 'Listas', colour: CORES.listas, contents: [{ ...ESPACO_BUSCA }, ...lst] },
    { kind: 'category', name: 'Meus Blocos', colour: CORES.meus, custom: 'MEUS_BLOCOS' },
    ...(extsAtivas.length ? [{ kind: 'sep', cssconfig: { container: 'sep-ia' } }] : []),
    ...extsAtivas.map((x) => ({
      kind: 'category',
      name: x.nome,
      colour: x.cor,
      contents: [{ ...ESPACO_BUSCA }, ...x.conteudo()],
      cssconfig: { container: 'cat-ext' }
    }))
  ];

  return { kind: 'categoryToolbox', contents };
}

export function registrarBlocosDiscord(Blockly) {
  Blockly.common.defineBlocksWithJsonArray(DEFS);
  definirSeComMutador(Blockly);
  definirBlocosVariaveisDinamicos(Blockly);
  definirMeusBlocosChapeuAberto(Blockly);
}
