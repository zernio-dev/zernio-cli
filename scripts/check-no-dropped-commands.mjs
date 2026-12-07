import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const FILES = [
  { path: 'src/commands/operations.gen.ts', pattern: /"command":"([^"]+)"/g },
  { path: 'src/v1/legacy.gen.ts', pattern: /^ {2}"([^"]+)":/gm },
];

const namesIn = (text, pattern) => new Set([...text.matchAll(pattern)].map((m) => m[1]));

const dropped = FILES.flatMap(({ path, pattern }) => {
  const before = namesIn(execFileSync('git', ['show', `HEAD:${path}`], { encoding: 'utf8' }), pattern);
  const after = namesIn(readFileSync(path, 'utf8'), pattern);
  return [...before].filter((name) => !after.has(name));
});

if (dropped.length) {
  console.log(`::error::Regeneration drops ${dropped.length} command(s): ${dropped.join(', ')}. A patch never drops a command; release this by hand as a major.`);
  process.exit(1);
}
console.log('No command dropped.');
