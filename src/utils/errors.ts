import { LateApiError, ZernioV2Error, ZernioV2JobError } from '@zernio/node';
import { outputError } from './output.js';

const HINT_401 =
  'The Zernio API key is accepted, but the underlying social-platform token ' +
  'may have expired or lost permission. Run "zernio accounts:list-health" to check ' +
  'account status. If the account shows tokenValid: false or needsReconnect: true, ' +
  'reconnect it in the Zernio dashboard. If it still reports healthy, ' +
  'contact Zernio support with the request details.';

export function handleError(err: unknown): never {
  if (err instanceof ZernioV2Error) {
    outputError(err.message, err.status, {
      code: err.code,
      type: err.type,
      retryable: err.retryable,
      param: err.param ?? undefined,
      issues: err.issues.length ? err.issues : undefined,
      accepted: err.accepted,
      details: err.details,
      requestId: err.requestId ?? undefined,
      docUrl: err.docUrl,
    });
  }
  if (err instanceof ZernioV2JobError) {
    outputError(err.message, undefined, { code: `job_${err.reason}`, jobId: err.jobId, job: err.job });
  }
  if (err instanceof LateApiError) {
    if (err.statusCode === 401) outputError(err.message, err.statusCode, { hint: HINT_401 });
    outputError(err.message, err.statusCode);
  }
  outputError((err as Error).message);
}
