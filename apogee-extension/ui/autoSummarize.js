import { isRemoteProvider } from "../lib/engines/remoteModels.js";
import {
  isSensitiveUrl,
  matchesPrivateHost,
} from "../lib/storage/pageCache.js";
import {
  hasHostPermissions,
  siteOriginsForUrl,
} from "../lib/util/permissions.js";

export async function canAutoSummarize(url, settings) {
  if (settings.autoSummarize !== true) return false;
  if (isRemoteProvider(settings.provider)) return false;
  if (isSensitiveUrl(url) || matchesPrivateHost(url, settings.privateHosts)) {
    return false;
  }
  const origins = siteOriginsForUrl(url);
  // A tab switch is not a user gesture, so access cannot be requested here.
  return origins.length > 0 && (await hasHostPermissions(origins));
}
