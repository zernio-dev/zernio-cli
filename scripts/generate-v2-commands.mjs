import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import Zernio from '@zernio/node';

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, '../src');
const V2_SPEC = process.env.ZERNIO_OPENAPI_V2 || 'https://zernio.com/openapi-v2.json';
const V1_SPEC = process.env.ZERNIO_OPENAPI_V1 || 'https://zernio.com/openapi.yaml';
const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete']);
const BRAND_WORDS = [
  ['WhatsApp', 'Whatsapp'],
  ['YouTube', 'Youtube'],
  ['OAuth', 'Oauth'],
  ['LinkedIn', 'Linkedin'],
  ['TikTok', 'Tiktok'],
  ['iMessage', 'Imessage'],
  ['GoHighLevel', 'Gohighlevel'],
  ['IMAP', 'Imap'],
  ['SMS', 'Sms'],
  ['RCS', 'Rcs'],
  ['API', 'Api'],
  ['URL', 'Url'],
];

const ACTION_NOUNS = new Set(['retry', 'edit', 'reply', 'private', 'upload', 'read', 'pin', 'review', 'sync', 'test', 'redelivery', 'dry', 'rsvp', 'copy']);

const kebab = (s) =>
  String(s)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase();

const singular = (w) => (w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.endsWith('s') ? w.slice(0, -1) : w);
const plural = (w) => (w.endsWith('y') ? w.slice(0, -1) + 'ies' : w.endsWith('s') ? w : w + 's');
const normalizeBrands = (opId) => BRAND_WORDS.reduce((s, [from, to]) => s.split(from).join(to), opId);
const clip = (s, n = 240) => {
  const one = String(s ?? '').replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

async function loadSpec(src) {
  const text = /^https?:\/\//.test(src) ? await fetchText(src) : readFileSync(src, 'utf8');
  return src.endsWith('.json') ? JSON.parse(text) : parseYaml(text);
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res.text();
}

function resolveRef(spec, node, seen = new Set()) {
  let guard = 0;
  while (node && node.$ref && guard++ < 20) {
    if (seen.has(node.$ref)) return { type: 'object' };
    seen.add(node.$ref);
    node = node.$ref.slice(2).split('/').reduce((n, k) => n?.[k], spec);
  }
  return node || {};
}

function flagKind(spec, schemaRaw) {
  const s = resolveRef(spec, schemaRaw);
  const type = Array.isArray(s.type) ? s.type.find((t) => t !== 'null') : s.type;
  if (type === 'boolean') return 'boolean';
  if (type === 'integer' || type === 'number') return 'number';
  if (type === 'array') {
    const items = resolveRef(spec, s.items);
    return items.type && items.type !== 'object' && items.type !== 'array' ? 'string-array' : 'json';
  }
  if (type === 'object' || s.oneOf || s.anyOf || s.allOf) return 'json';
  return 'string';
}

function bodyFields(spec, schemaRaw, seen = new Set()) {
  const s = resolveRef(spec, schemaRaw);
  const fields = new Map();
  const add = (field) => {
    const prev = fields.get(field.name);
    fields.set(field.name, { ...field, kind: prev?.kind ?? field.kind, describe: prev?.describe || field.describe });
  };
  for (const [name, sch] of Object.entries(s.properties || {})) {
    add({ name, kind: flagKind(spec, sch), describe: clip(resolveRef(spec, sch).description) });
  }
  for (const combinator of ['allOf', 'oneOf', 'anyOf']) {
    for (const member of s[combinator] || []) {
      if (member.$ref && seen.has(member.$ref)) continue;
      if (member.$ref) seen.add(member.$ref);
      for (const f of bodyFields(spec, member, seen).values()) add(f);
    }
  }
  return fields;
}

function buildSdkMap() {
  const v2 = new Zernio({ apiKey: 'x' }).v2;
  const map = new Map();
  for (const [ns, methods] of Object.entries(v2)) {
    if (!methods || typeof methods !== 'object') continue;
    for (const method of Object.keys(methods)) map.set(method, { ns, paged: `${method}All` in methods });
  }
  return map;
}

function deriveAction(opId, ns) {
  const words = kebab(normalizeBrands(opId)).split('-');
  const nsWords = new Set(kebab(ns).split('-').flatMap((w) => [w, singular(w), plural(w)]));
  const [verb, ...rest] = words;
  const kept = rest.filter((w) => !nsWords.has(w));
  if (!kept.length) return verb;
  const actsAsVerb = verb === 'create' && kept.length < rest.length && ACTION_NOUNS.has(kept[0]);
  return actsAsVerb ? kept.join('-') : [verb, ...kept].join('-');
}

function describeOperation(spec, path, pathItem, method, op, sdk) {
  const params = new Map();
  for (const raw of [...(pathItem.parameters || []), ...(op.parameters || [])]) {
    const p = resolveRef(spec, raw);
    params.set(`${p.in}:${p.name}`, p);
  }
  const all = [...params.values()];
  const options = [];
  for (const p of all.filter((x) => x.in === 'query')) {
    options.push({ name: p.name, flag: p.name, in: 'query', kind: flagKind(spec, p.schema), required: !!p.required, describe: clip(p.description || resolveRef(spec, p.schema).description) });
  }
  for (const p of all.filter((x) => x.in === 'header')) {
    options.push({ name: p.name, flag: kebab(p.name), in: 'header', kind: 'string', required: false, describe: clip(p.description) });
  }
  const jsonBody = op.requestBody?.content?.['application/json'];
  const bodyRequired = new Set(resolveRef(spec, jsonBody?.schema).required || []);
  const taken = new Set(options.map((o) => o.flag));
  for (const f of jsonBody ? bodyFields(spec, jsonBody.schema).values() : []) {
    if (taken.has(f.name)) continue;
    taken.add(f.name);
    options.push({ name: f.name, flag: f.name, in: 'body', kind: f.kind, required: bodyRequired.has(f.name), describe: f.describe });
  }
  const positionals = all.filter((x) => x.in === 'path').map((x) => x.name);
  const rawBodyFlag = jsonBody ? ['body', 'raw-body', 'request-body'].find((flag) => !taken.has(flag) && !positionals.includes(flag)) : undefined;
  return {
    operationId: op.operationId,
    route: `${method.toUpperCase()} /v2${path}`,
    ns: sdk.ns,
    describe: clip(op.summary || op.operationId, 120),
    positionals,
    options,
    rawBodyFlag,
    paged: sdk.paged,
    job: !!op.responses?.['202'],
    replacesV1: op['x-replaces-v1'] || [],
  };
}

function nameCommands(ops) {
  for (const op of ops) op.action = deriveAction(op.operationId, op.ns);
  for (const op of ops) {
    const group = kebab(op.ns);
    const clash = ops.some((o) => o !== op && o.ns === op.ns && o.action === op.action);
    op.command = `${group}:${clash ? kebab(normalizeBrands(op.operationId)) : op.action}`;
  }
  const seen = new Map();
  for (const op of ops) {
    if (seen.has(op.command)) throw new Error(`duplicate command ${op.command}: ${seen.get(op.command)} and ${op.operationId}`);
    seen.set(op.command, op.operationId);
  }
}

function v1RoutesByOperationId(v1Spec) {
  const map = new Map();
  for (const [path, item] of Object.entries(v1Spec.paths || {})) {
    for (const [method, op] of Object.entries(item)) {
      if (HTTP_METHODS.has(method) && op?.operationId) map.set(op.operationId, `${method.toUpperCase()} ${path}`);
    }
  }
  return map;
}

function v1GeneratedCommands(v1Routes) {
  const src = readFileSync(join(SRC, 'v1/generated.ts'), 'utf8');
  const out = [];
  for (const m of src.matchAll(/\.command\(\s*'([a-z0-9-]+:[a-z0-9-]+)[^']*'[\s\S]*?\(late as any\)\.[a-zA-Z]+\.([a-zA-Z]+)\(/g)) {
    out.push({ command: m[1], routes: [v1Routes.get(m[2])].filter(Boolean) });
  }
  return out;
}

function v1HandWrittenCommands() {
  const json = JSON.parse(readFileSync(join(here, 'v1-hand-written-routes.json'), 'utf8'));
  return Object.entries(json).map(([command, routes]) => ({ command, routes }));
}

function legacyTable({ ops, v1Commands, withoutDestination }) {
  const v2ByV1Route = new Map();
  for (const op of ops) for (const r of op.replacesV1) if (!v2ByV1Route.has(r)) v2ByV1Route.set(r, op.command);
  const v2Commands = new Set(ops.map((o) => o.command));
  const table = {};
  for (const { command, routes } of v1Commands) {
    const writesFirst = [...routes].sort((a, b) => Number(a.startsWith('GET ')) - Number(b.startsWith('GET ')));
    const replacement = writesFirst.map((r) => v2ByV1Route.get(r)).find(Boolean) ?? null;
    const dropped = routes.length > 0 && routes.every((r) => withoutDestination.has(r));
    table[command] = { v2: replacement, inV2Group: v2Commands.has(command), dropped };
  }
  return table;
}

const [spec, v1Spec] = await Promise.all([loadSpec(V2_SPEC), loadSpec(V1_SPEC)]);
const sdkMap = buildSdkMap();
const withoutDestination = new Set(Object.keys(parseYaml(readFileSync(join(here, 'v1-without-destination.yaml'), 'utf8')) || {}));

const ops = [];
const skipped = [];
for (const [path, pathItem] of Object.entries(spec.paths || {})) {
  for (const [method, op] of Object.entries(pathItem)) {
    if (!HTTP_METHODS.has(method) || !op?.operationId) continue;
    const sdk = sdkMap.get(op.operationId);
    if (!sdk) {
      skipped.push(op.operationId);
      continue;
    }
    ops.push(describeOperation(spec, path, pathItem, method, op, sdk));
  }
}
nameCommands(ops);
ops.sort((a, b) => a.command.localeCompare(b.command));

const legacy = legacyTable({
  ops,
  v1Commands: [...v1GeneratedCommands(v1RoutesByOperationId(v1Spec)), ...v1HandWrittenCommands()],
  withoutDestination,
});

const rows = ops.map(({ action, replacesV1, ...rest }) => JSON.stringify(rest));
writeFileSync(
  join(SRC, 'commands/operations.gen.ts'),
  `import type { OperationSpec } from './operation-spec.js';\n\nexport const V2_SPEC_VERSION = ${JSON.stringify(spec.info?.version ?? '')};\n\nexport const operations: OperationSpec[] = [\n${rows.map((r) => `  ${r},`).join('\n')}\n];\n`,
);
writeFileSync(
  join(SRC, 'v1/legacy.gen.ts'),
  `import type { LegacyCommand } from './legacy-command.js';\n\nexport const legacyCommands: Record<string, LegacyCommand> = ${`{\n${Object.entries(legacy).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n")}\n}`};\n`,
);
console.log(`[generate-v2-commands] ${ops.length} v2 commands, ${Object.keys(legacy).length} v1 commands mapped, ${skipped.length} spec operations missing from the SDK${skipped.length ? `: ${skipped.join(', ')}` : ''}`);
