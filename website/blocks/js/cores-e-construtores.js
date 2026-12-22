// =============================================================================
// cores-e-construtores.js — Paleta de cores oficial do BlocosIA Studio e
//                           construtores declarativos de blocos Blockly Zelos.
// =============================================================================

export const CORES = {
  movimento: '#4C97FF',
  aparencia: '#9966FF',
  som: '#CF63CF',
  eventos: '#FFBF00',
  controle: '#FFAB19',
  sensores: '#5CB1D6',
  operadores: '#59C059',
  variaveis: '#FF8C1A',
  listas: '#FF661A',
  meus: '#FF6680',
  // Extensões Discord & brazbot.py
  moderacao: '#E11D48',
  componentes: '#6E56CF',
  vozv8: '#D65CD6',
  threads: '#0284C7',
  automod: '#D97706',
  iadiscord: '#12B5A5',
  resthttp: '#0D9488',
  ratelimit: '#DC2626',
  webhooks: '#2563EB',
  economia: '#CA8A04'
};

export const BANDEIRA_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
 '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">' +
 '<path d="M5 3v18" stroke="#3d7a1a" stroke-width="2.4" stroke-linecap="round"/>' +
 '<path d="M6 4c4-2 6 2 12 0v9c-6 2-8-2-12 0z" fill="#4CBF56" stroke="#3d7a1a" stroke-width="1.6" stroke-linejoin="round"/></svg>'
);

export const PARAR_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
 '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">' +
 '<polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8" fill="#EC5959" stroke="#B84848" stroke-width="1.5"/></svg>'
);

export const BOTAO_MAIS_MENOS = (sinal) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
 `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">` +
 `<circle cx="10" cy="10" r="8.6" fill="#fff" fill-opacity=".22" stroke="#fff" stroke-width="1.6"/>` +
 `<path d="M5.6 10h8.8${sinal === '+' ? 'M10 5.6v8.8' : ''}" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>`
);

export const n = (name) => ({ type: 'input_value', name });
export const b = (name) => ({ type: 'input_value', name, check: 'Boolean' });
export const dd = (name, options) => ({ type: 'field_dropdown', name, options });
export const tx = (name, text = '') => ({ type: 'field_input', name, text });
export const v = (name) => ({ type: 'field_variable', name, variable: null });

export const CMD = { previousStatement: null, nextStatement: null };
export const HAT = { nextStatement: null };
export const CAP = { previousStatement: null };
export const REP = { output: null };
export const BOO = { output: 'Boolean' };

export const N = (numVal) => ({ shadow: { type: 'math_number', fields: { NUM: numVal } } });
export const T = (txtVal) => ({ shadow: { type: 'txt', fields: { TEXT: String(txtVal ?? '') } } });
export const blk = (type, inputs, fields, extra) => ({
  kind: 'block',
  type,
  ...(inputs ? { inputs } : {}),
  ...(fields ? { fields } : {}),
  ...(extra || {})
});
export const lbl = (text) => ({ kind: 'label', text });
export const sep = (gap = 24) => ({ kind: 'sep', gap });
export const botao = (text, callbackkey) => ({ kind: 'button', text, callbackkey });

export const DEFS = [
  { type: 'txt', message0: '%1', args0: [{ type: 'field_input', name: 'TEXT', text: '' }], output: null, colour: '#FFFFFF' }
];

export function def(type, msg, args, forma, cor, extra = {}) {
  DEFS.push({ type, message0: msg, args0: args, colour: cor, inputsInline: true, ...forma, ...extra });
}

export const ESPACO_BUSCA = { kind: 'sep', gap: '46' };
export const ESPACO_FIM_FLYOUT = { kind: 'label', text: ' ' };

export function comEspacoRolagem(lista) {
  if (!Array.isArray(lista)) return [];
  const limpo = lista.filter((x) => !(x?.kind === 'label' && x?.text === ' '));
  return [...limpo, { kind: 'sep', gap: '64' }, { ...ESPACO_FIM_FLYOUT }];
}
