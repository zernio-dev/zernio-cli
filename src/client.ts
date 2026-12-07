import Zernio from '@zernio/node';
import { getConfig, requireApiKey } from './utils/config.js';

export const USER_AGENT = `zernio-cli/${__CLI_VERSION__} zernio-node/${__SDK_VERSION__}`;

export function createClient(): Zernio {
  const apiKey = requireApiKey();
  const baseUrl = getConfig().baseUrl?.replace(/\/+$/, '');
  return new Zernio({
    apiKey,
    baseURL: baseUrl || undefined,
    defaultHeaders: { 'User-Agent': USER_AGENT },
    v2: baseUrl ? { baseURL: `${baseUrl}/v2` } : undefined,
  });
}
