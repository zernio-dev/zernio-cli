import type { Argv } from 'yargs';
import { hostname } from 'os';
import { getConfig, writeConfig } from '../utils/config.js';
import { output, outputError } from '../utils/output.js';
import { handleError } from '../utils/errors.js';
import { createClient } from '../client.js';

const DEFAULT_BASE_URL = 'https://zernio.com/api';

function getApiOrigin(): string {
  const config = getConfig();
  const baseUrl = config.baseUrl || DEFAULT_BASE_URL;
  return baseUrl.replace(/\/api\/?$/, '');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function registerAuthCommands(yargs: Argv): Argv {
  return yargs
    .command(
      'auth:login',
      'Log in via browser (device authorization flow)',
      (y) =>
        y.option('device-name', {
          type: 'string',
          describe: 'Device name for the API key label',
          default: hostname(),
        }),
      async (argv) => {
        const origin = getApiOrigin();
        const deviceName = argv['device-name'] as string;
        let initiateRes: Response;
        try {
          initiateRes = await fetch(`${origin}/api/auth/cli/initiate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceName }),
          });
        } catch (err) {
          outputError(`Failed to connect to ${origin}. Check your internet connection.`);
        }

        if (!initiateRes!.ok) {
          const data = await initiateRes!.json().catch(() => ({}));
          outputError(data.error || `Initiation failed (HTTP ${initiateRes!.status})`);
        }

        const { deviceCode, userCode, browserUrl, expiresAt, interval } =
          await initiateRes!.json();
        process.stderr.write('\n');
        process.stderr.write(`  Confirmation code: ${userCode}\n\n`);
        process.stderr.write(`  Opening browser to: ${browserUrl}\n`);
        process.stderr.write(`  Waiting for authorization...\n\n`);
        try {
          const open = (await import('open')).default;
          await open(browserUrl);
        } catch {
          process.stderr.write(
            `  Could not open browser automatically.\n  Visit this URL manually: ${browserUrl}\n\n`,
          );
        }
        const pollInterval = (interval || 5) * 1000;
        const deadline = new Date(expiresAt).getTime();

        while (Date.now() < deadline) {
          await sleep(pollInterval);

          let pollRes: Response;
          try {
            pollRes = await fetch(`${origin}/api/auth/cli/poll`, {
              headers: { Authorization: `Bearer ${deviceCode}` },
            });
          } catch {
            continue;
          }
          if (pollRes.status === 410) {
            outputError('Authorization session expired. Run `zernio auth:login` again.');
          }
          if (pollRes.status === 429) {
            continue;
          }

          if (!pollRes.ok) {
            continue;
          }

          const data = await pollRes.json();

          if (data.status === 'authorized' && data.apiKey) {
            writeConfig({ apiKey: data.apiKey });
            process.stderr.write('  Authorized! API key saved to ~/.zernio/config.json\n\n');
            output(
              { success: true, message: 'Logged in successfully. API key saved.' },
              argv.pretty as boolean,
            );
            return;
          }

          if (data.status === 'denied') {
            outputError('Authorization was denied.');
          }
        }
        outputError('Authorization timed out. Run `zernio auth:login` again.');
      },
    )
    .command(
      'auth:set',
      'Save API key to ~/.zernio/config.json',
      (y) =>
        y
          .option('key', {
            type: 'string',
            describe: 'API key',
            demandOption: true,
          })
          .option('url', {
            type: 'string',
            describe: 'Custom API v1 base URL (default https://zernio.com/api)',
          })
          .option('v2-url', {
            type: 'string',
            describe: 'Custom API v2 base URL (default https://api.zernio.com/v2)',
          }),
      async (argv) => {
        const updates: Record<string, string> = { apiKey: argv.key };
        if (argv.url) updates.baseUrl = argv.url;
        if (argv['v2-url']) updates.v2BaseUrl = String(argv['v2-url']);

        writeConfig(updates);
        output({ success: true, message: 'API key saved to ~/.zernio/config.json' }, argv.pretty as boolean);
      },
    )
    .command(
      'auth:check',
      'Verify API key works',
      (y) => y,
      async (argv) => {
        try {
          const auth = await createClient().v2.auth.verifyAuth();
          output({ success: true, message: 'API key is valid', ...auth }, argv.pretty as boolean);
        } catch (err) {
          handleError(err);
        }
      },
    );
}
