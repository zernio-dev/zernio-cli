import Zernio from '@zernio/node';
import { getConfig, requireApiKey } from './utils/config.js';

export const USER_AGENT = `zernio-cli/${__CLI_VERSION__} zernio-node/${__SDK_VERSION__}`;

export function createClient(): Zernio {
  const apiKey = requireApiKey();
  const { baseUrl, v2BaseUrl } = getConfig();
  return new Zernio({
    apiKey,
    baseURL: baseUrl || undefined,
    defaultHeaders: { 'User-Agent': USER_AGENT },
    v2: v2BaseUrl ? { baseURL: v2BaseUrl } : undefined,
  });
}
