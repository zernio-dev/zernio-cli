import type { Argv } from 'yargs';
import { registerProfileCommands } from './profiles.js';
import { registerAccountCommands } from './accounts.js';
import { registerPostCommands } from './posts.js';
import { registerAnalyticsCommands } from './analytics.js';
import { registerMediaCommands } from './media.js';
import { registerInboxCommands } from './inbox.js';
import { registerContactCommands } from './contacts.js';
import { registerBroadcastCommands } from './broadcasts.js';
import { registerSequenceCommands } from './sequences.js';
import { registerAutomationCommands } from './automations.js';
import { registerCustomFieldCommands } from './custom-fields.js';
import { registerValidateCommands } from './validate.js';
import { registerAccountGroupCommands } from './account-groups.js';
import { registerApiKeyCommands } from './api-keys.js';
import { registerUsageCommands } from './usage.js';
import { registerLogsCommands } from './logs.js';
import { registerTrackingTagCommands } from './tracking-tags.js';
import { registerGeneratedCommands } from './generated.js';
import { legacyCommands } from './legacy.gen.js';

type Handler = (argv: Record<string, unknown>) => unknown;
type CommandCall = { name: string; describe: unknown; handler: Handler };
type Rewrite = (call: CommandCall) => { describe: unknown; handler: Handler } | null;

const REGISTRARS = [
  registerProfileCommands,
  registerAccountCommands,
  registerPostCommands,
  registerAnalyticsCommands,
  registerMediaCommands,
  registerInboxCommands,
  registerContactCommands,
  registerBroadcastCommands,
  registerSequenceCommands,
  registerAutomationCommands,
  registerCustomFieldCommands,
  registerValidateCommands,
  registerAccountGroupCommands,
  registerApiKeyCommands,
  registerUsageCommands,
  registerLogsCommands,
  registerTrackingTagCommands,
  registerGeneratedCommands,
];

function rewritingCommands(yargs: Argv, rewrite: Rewrite): Argv {
  const proxy: Argv = new Proxy(yargs, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== 'function') return value;
      if (prop !== 'command') {
        return (...args: unknown[]) => {
          const result = value.apply(target, args);
          return result === target ? proxy : result;
        };
      }
      return (cmd: string, describe: unknown, builder: unknown, handler: Handler) => {
        const rewritten = rewrite({ name: cmd.split(' ')[0], describe, handler });
        if (rewritten) target.command(cmd, rewritten.describe as string, builder as never, rewritten.handler as never);
        return proxy;
      };
    },
  });
  return proxy;
}

function registerAll(yargs: Argv): Argv {
  return REGISTRARS.reduce((y, register) => register(y), yargs);
}

function isOnlyInV1(name: string): boolean {
  const legacy = legacyCommands[name];
  return !!legacy && !legacy.v2 && !legacy.dropped;
}

function deprecationNotice(name: string): string {
  const replacement = legacyCommands[name]?.v2;
  const instead = replacement ? `"zernio ${replacement}" (API v2) or "zernio v1 ${name}"` : `"zernio v1 ${name}"`;
  return `"zernio ${name}" is a v1 command name, kept only until the v1 API shuts down. Use ${instead}.`;
}

export function registerV1Group(yargs: Argv): Argv {
  return yargs.command(
    'v1',
    'API v1 commands for the routes not in v2 yet (every other v1 command also runs here, hidden)',
    (y) =>
      registerAll(
        rewritingCommands(y, ({ name, describe, handler }) => ({ describe: isOnlyInV1(name) ? describe : false, handler })),
      ).demandCommand(1, 'Run "zernio v1 --help" for the v1 commands.'),
  );
}

export function registerLegacyAliases(yargs: Argv, v2CommandNames: Set<string>): Argv {
  registerAll(
    rewritingCommands(yargs, ({ name, handler }) => {
      if (v2CommandNames.has(name)) return null;
      return {
        describe: false,
        handler: (argv) => {
          process.stderr.write(`${JSON.stringify({ warning: deprecationNotice(name) })}\n`);
          return handler(argv);
        },
      };
    }),
  );
  return yargs;
}
