/**
 * Microsoft Azure Blob Storage adapter (product image CDN URLs)
 */
import { config } from '../config.js';

export function resolveImageUrl(pathOrUrl) {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl;
  if (config.azure.cdnBaseUrl) {
    return `${config.azure.cdnBaseUrl.replace(/\/$/, '')}/${pathOrUrl.replace(/^\//, '')}`;
  }
  return pathOrUrl;
}
