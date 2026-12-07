import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import type { Argv } from 'yargs';
import type Zernio from '@zernio/node';
import { createClient } from '../client.js';
import { output, outputError } from '../utils/output.js';
import { handleError } from '../utils/errors.js';
import { getMimeType } from '../utils/mime.js';

type UploadBody = Parameters<Zernio['v2']['media']['createMediaUpload']>[0]['body'];

function readLocalFile(filePath: string): { bytes: Buffer; size: number } {
  try {
    const stat = statSync(filePath);
    if (!stat.isFile()) outputError(`Not a file: ${filePath}`);
    return { bytes: readFileSync(filePath), size: stat.size };
  } catch (err) {
    outputError(`Cannot read ${filePath}: ${(err as Error).message}`);
  }
}

export function registerMediaUploadFileCommand(yargs: Argv): Argv {
  return yargs.command(
    'media:upload-file <file>',
    'Upload a local file and print its public url (media:upload, PUT to uploadUrl, media:complete-upload)',
    (y) =>
      y
        .positional('file', { type: 'string', describe: 'Path to the file', demandOption: true })
        .option('contentType', { type: 'string', describe: 'MIME type; guessed from the extension when omitted' }),
    async (argv) => {
      try {
        const filePath = String(argv.file);
        const { bytes, size } = readLocalFile(filePath);
        const filename = basename(filePath);
        const contentType = argv.contentType || getMimeType(filename);
        if (contentType === 'application/octet-stream') {
          outputError(`Unknown file type for ${filename}: pass --contentType with its MIME type`);
        }
        const client = createClient();
        const upload = await client.v2.media.createMediaUpload({
          body: { filename, contentType, size } as UploadBody,
        });
        const put = await fetch(upload.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: new Uint8Array(bytes) });
        if (!put.ok) outputError(`Upload to storage failed: ${put.status} ${put.statusText}`, put.status);
        const completed = await client.v2.media.completeMediaUpload({ path: { uploadId: upload.id } });
        output({ ...completed, filename, contentType, size }, argv.pretty as boolean);
      } catch (err) {
        handleError(err);
      }
    },
  );
}
