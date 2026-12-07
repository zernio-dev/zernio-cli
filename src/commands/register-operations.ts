import type { Argv, ArgumentsCamelCase } from 'yargs';
import type Zernio from '@zernio/node';
import { createClient } from '../client.js';
import { output } from '../utils/output.js';
import { handleError } from '../utils/errors.js';
import type { OperationOption, OperationSpec } from './operation-spec.js';
import { operations } from './operations.gen.js';

type Input = { path?: Record<string, unknown>; query?: Record<string, unknown>; headers?: Record<string, string>; body?: unknown };
type Send = (input?: Input) => Promise<unknown>;
type Pages = (input?: Input) => AsyncIterable<unknown>;
type Args = ArgumentsCamelCase<Record<string, unknown>>;

function v2Method<T>(client: Zernio, op: OperationSpec, suffix = ''): T {
  const namespaces = client.v2 as unknown as Record<string, Record<string, unknown>>;
  return namespaces[op.ns][`${op.operationId}${suffix}`] as T;
}

function parseValue(option: OperationOption, raw: unknown): unknown {
  if (option.kind === 'string-array') return String(raw).split(',').map((s) => s.trim()).filter(Boolean);
  if (option.kind === 'json') return JSON.parse(String(raw));
  return raw;
}

function buildInput(op: OperationSpec, argv: Args): Input {
  const input: Input = {};
  if (op.positionals.length) input.path = Object.fromEntries(op.positionals.map((p) => [p, argv[p]]));
  const query: Record<string, unknown> = {};
  const headers: Record<string, string> = {};
  const body: Record<string, unknown> = op.rawBodyFlag && argv[op.rawBodyFlag] !== undefined ? JSON.parse(String(argv[op.rawBodyFlag])) : {};
  for (const option of op.options) {
    const raw = argv[option.flag];
    if (raw === undefined) continue;
    if (option.in === 'header') headers[option.name] = String(raw);
    else if (option.in === 'query') query[option.name] = parseValue(option, raw);
    else body[option.name] = parseValue(option, raw);
  }
  if (Object.keys(query).length) input.query = query;
  if (Object.keys(headers).length) input.headers = headers;
  if (op.rawBodyFlag) input.body = body;
  return input;
}

const JOB_STATUSES = new Set(['queued', 'running', 'succeeded', 'failed']);

function isJob(value: unknown): value is { id: string } {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { id?: unknown; status?: unknown; progress?: unknown };
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.status === 'string' &&
    JOB_STATUSES.has(candidate.status) &&
    typeof candidate.progress === 'object' &&
    candidate.progress !== null
  );
}

async function run(op: OperationSpec, argv: Args): Promise<unknown> {
  const client = createClient();
  const input = buildInput(op, argv);
  if (op.paged && argv.all) {
    const data: unknown[] = [];
    for await (const item of v2Method<Pages>(client, op, 'All')(input)) data.push(item);
    return { data };
  }
  const result = await v2Method<Send>(client, op)(input);
  if (op.job && argv.wait && isJob(result)) return client.v2.waitForJob(result);
  return result;
}

function builder(op: OperationSpec) {
  return (y: Argv): Argv => {
    for (const p of op.positionals) y.positional(p, { type: 'string', describe: p, demandOption: true });
    for (const option of op.options) {
      const type = option.kind === 'boolean' ? 'boolean' : option.kind === 'number' ? 'number' : 'string';
      const note = option.kind === 'string-array' ? ' (comma-separated)' : option.kind === 'json' ? ' (JSON)' : '';
      const required = option.required && option.in === 'body' ? ' [required]' : '';
      y.option(option.flag, {
        type,
        describe: `${option.in}${note}${required} ${option.describe}`.trim(),
        demandOption: option.required && option.in === 'query',
      });
    }
    if (op.rawBodyFlag) y.option(op.rawBodyFlag, { type: 'string', describe: 'Whole request body (JSON); field flags override its keys' });
    if (op.paged) y.option('all', { type: 'boolean', describe: 'Follow pagination.nextCursor and print every row as { data: [...] }' });
    if (op.job) y.option('wait', { type: 'boolean', describe: 'When the API answers 202 with a job, wait for it and print the finished job' });
    return y.epilogue(op.route);
  };
}

export function registerOperationCommands(yargs: Argv): Argv {
  for (const op of operations) {
    const signature = [op.command, ...op.positionals.map((p) => `<${p}>`)].join(' ');
    yargs.command(signature, op.describe, builder(op), async (argv) => {
      try {
        output(await run(op, argv), argv.pretty as boolean);
      } catch (err) {
        handleError(err);
      }
    });
  }
  return yargs;
}

export const v2CommandNames = new Set(operations.map((op) => op.command));
