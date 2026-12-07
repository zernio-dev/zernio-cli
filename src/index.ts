import yargs, { type Argv } from 'yargs';
import { hideBin } from 'yargs/helpers';
import { registerAuthCommands } from './commands/auth.js';
import { registerMediaUploadFileCommand } from './commands/media-upload-file.js';
import { registerOperationCommands, v2CommandNames } from './commands/register-operations.js';
import { registerLegacyAliases, registerV1Group } from './v1/register.js';

type StreamWithHandle = { _handle?: { setBlocking?: (blocking: boolean) => void } };
function writeStdioSynchronously(): void {
  for (const stream of [process.stdout, process.stderr]) (stream as unknown as StreamWithHandle)._handle?.setBlocking?.(true);
}

writeStdioSynchronously();

let cli: Argv = yargs(hideBin(process.argv))
  .scriptName('zernio')
  .usage('Usage: zernio <command> [options]\n\nCommands call the Zernio API v2. Old v1 commands: zernio v1 --help')
  .option('pretty', {
    type: 'boolean',
    describe: 'Pretty-print JSON output',
    default: false,
    global: true,
  })
  .strict()
  .demandCommand(1, 'You need to specify a command. Run "zernio --help" for available commands.')
  .help()
  .alias('h', 'help')
  .version(__CLI_VERSION__)
  .alias('v', 'version');

cli = registerAuthCommands(cli);
cli = registerOperationCommands(cli);
cli = registerMediaUploadFileCommand(cli);
cli = registerV1Group(cli);
cli = registerLegacyAliases(cli, v2CommandNames);

cli.parse();
