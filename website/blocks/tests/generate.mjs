// Generates bot.py files from the blocks for the Python checks:
//   node website/blocks/tests/generate.mjs OUT_DIR
// - examples.py: the editor's built-in example modules
// - all_blocks.py: every block of the toolbox at least once
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const js = path.join(here, '..', 'js');
// The block files only need a stand-in Blockly to load their definitions
globalThis.Blockly = new Proxy({}, { get: () => new Proxy(function () {}, { get: () => () => {}, apply: () => {} }) });
const { DEFS } = await import(path.join(js, 'cores-e-construtores.js'));
await import(path.join(js, 'blocks.js'));
const { criarCogsIniciais } = await import(path.join(js, 'exemplos-dados.js'));
const { gerarCodigoPythonCompleto } = await import(path.join(js, 'python-generator.js'));

const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'examples.py'), gerarCodigoPythonCompleto(criarCogsIniciais(), '!'));

const ID = /CANAL|USER|ID|THREAD|MEMBRO|LISTA/;
const valor = (a) => ({ shadow: { type: 'txt', fields: { TEXT: ID.test(a.name) ? '123456789012345678' : '1' } } });
function bloco(def) {
  const fields = {}, inputs = {};
  for (const arg of [...(def.args0 || []), ...(def.args1 || []), ...(def.args3 || [])]) {
    if (arg.type === 'input_value') inputs[arg.name] = valor(arg);
    else if (arg.type === 'field_dropdown' && Array.isArray(arg.options)) fields[arg.name] = arg.options[0][1];
    else if (arg.type === 'field_input') fields[arg.name] = arg.text || 'teste';
    else if (arg.type === 'field_variable') fields[arg.name] = { id: 'var1' };
  }
  const b = { type: def.type, fields, inputs };
  if (def.type === 'arr_criar' || def.type === 'json_objeto') b.extraState = { itens: 2 };
  return b;
}
const cmds = DEFS.filter((d) => d.previousStatement !== undefined && d.output === undefined && !['ctl_sempre', 'ctl_esperar_ate', 'ctl_repetir_ate', 'ctl_sair_laco', 'ctl_parar'].includes(d.type));
const exprs = DEFS.filter((d) => d.output !== undefined);
const hats = DEFS.filter((d) => d.previousStatement === undefined && d.output === undefined && d.nextStatement !== undefined);
function cadeia(lista) {
  let topo = null;
  for (const b of lista.slice().reverse()) topo = { ...b, next: topo ? { block: topo } : undefined };
  return topo;
}
const responder = (expr) => ({ type: 'apa_responder', inputs: { TEXTO: { block: expr } } });
const corpoCmds = cadeia(cmds.map(bloco));
const corpoExprs = cadeia(exprs.map((d) => responder(bloco(d))));
const blocks = [
  { type: 'evt_comando_slash_escopo', fields: { CMD: 'todos_comandos', DESC: 'all statement blocks', ESCOPO: 'local' }, next: { block: corpoCmds } },
  { type: 'evt_comando_prefixo', fields: { CMD: 'todas_expressoes' }, next: { block: corpoExprs } },
  { type: 'procedures_defnoreturn', fields: { NAME: 'meu bloco' }, next: { block: responder({ type: 'txt', fields: { TEXT: 'oi' } }) } },
  { type: 'evt_comando_slash', fields: { CMD: 'chama', DESC: 'calls my block' }, next: { block: { type: 'procedures_callnoreturn', extraState: { name: 'meu bloco' } } } },
  ...hats.filter((h) => !h.type.startsWith('evt_comando')).map((h) => ({ ...bloco(h), next: { block: responder({ type: 'txt', fields: { TEXT: 'evento ' + h.type } }) } })),
];
const cogs = [{ nome: 'Todos os blocos', blocos: { blocks: { languageVersion: 0, blocks }, variables: [{ name: 'pontos', id: 'var1' }] } }];
fs.writeFileSync(path.join(out, 'all_blocks.py'), gerarCodigoPythonCompleto(cogs, '!'));
console.log(`statements=${cmds.length} expressions=${exprs.length} hats=${hats.length}`);
