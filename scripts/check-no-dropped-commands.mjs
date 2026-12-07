import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const OPERATIONS = 'src/commands/operations.gen.ts';
const LEGACY = 'src/v1/legacy.gen.ts';

const onMain = (path) => execFileSync('git', ['show', `HEAD:${path}`], { encoding: 'utf8' });
const operationsIn = (text) => new Map(text.split('\n').filter((l) => l.startsWith('  {')).map((l) => JSON.parse(l.trim().replace(/,$/, ''))).map((op) => [op.command, op]));
const legacyIn = (text) => new Set([...text.matchAll(/^ {2}"([^"]+)":/gm)].map((m) => m[1]));

const OPERATION_FLAGS = [
  ['paged', 'all'],
  ['job', 'wait'],
  ['rawBodyFlag', 'body'],
];

function breaksOf(command, before, after) {
  const breaks = [];
  const afterOptions = new Map(after.options.map((o) => [o.flag, o]));
  for (const option of before.options) {
    const now = afterOptions.get(option.flag);
    if (!now) breaks.push(`${command}: flag --${option.flag} removed`);
    else if (now.kind !== option.kind) breaks.push(`${command}: flag --${option.flag} changed from ${option.kind} to ${now.kind}`);
    else if (!option.required && now.required && now.in !== 'body') breaks.push(`${command}: flag --${option.flag} became required`);
  }
  for (const option of after.options) {
    if (option.required && option.in !== 'body' && !before.options.some((o) => o.flag === option.flag)) breaks.push(`${command}: new required flag --${option.flag}`);
  }
  for (const [property, flag] of OPERATION_FLAGS) {
    if (before[property] && !after[property]) breaks.push(`${command}: flag --${flag} removed`);
  }
  if (before.positionals.join(' ') !== after.positionals.join(' ')) breaks.push(`${command}: positionals changed from [${before.positionals}] to [${after.positionals}]`);
  return breaks;
}

const beforeOps = operationsIn(onMain(OPERATIONS));
const afterOps = operationsIn(readFileSync(OPERATIONS, 'utf8'));
const beforeLegacy = legacyIn(onMain(LEGACY));
const afterLegacy = legacyIn(readFileSync(LEGACY, 'utf8'));

const breaks = [
  ...[...beforeOps].flatMap(([command, op]) => (afterOps.has(command) ? breaksOf(command, op, afterOps.get(command)) : [`${command}: command removed`])),
  ...[...beforeLegacy].filter((name) => !afterLegacy.has(name)).map((name) => `${name}: v1 alias removed`),
  ...[...afterOps.keys()].filter((name) => !beforeOps.has(name) && beforeLegacy.has(name)).map((name) => `${name}: a new v2 command takes the name of a v1 alias, which then stops calling v1`),
];

if (breaks.length) {
  console.log(`::error::Regeneration breaks ${breaks.length} existing invocation(s). A patch never does; release this by hand as a major.`);
  for (const line of breaks) console.log(`- ${line}`);
  process.exit(1);
}
console.log('No existing command, flag, positional or alias breaks.');
