/**
 * ============================================================================
 * Litefin Tizen - Home Screen Sections Runtime Wiring
 * ============================================================================
 *
 * Connects the dependency-free Home Screen Sections provider to the app's API
 * client and language. Shared by HomePage and the Home settings
 * tab so both talk to the server plugin the same way.
 * ============================================================================
 */

import { api } from '../api/index.js';
import { i18n } from './i18n.js';
import { logger } from './Logger.js';
import { createHomeScreenSectionsProvider } from './HomeScreenSections.js';

const log = logger.create('HomeScreenSections');

/**
 * Creates a provider bound to the current server and user.
 * @returns {{ loadSections: Function, buildDescriptors: Function }}
 */
export function createAppHomeScreenSectionsProvider() {
    return createHomeScreenSectionsProvider({
        // suppressUnauthorized: a 401 from a plugin route must never log the user out
        getJson: (endpoint, params) => api.get(endpoint, params, { suppressUnauthorized: true, warnOnError: true }),
        serverUrl: api._serverUrl,
        userId: api._userId,
        language: i18n.currentLang,
        onError: (msg, err) => log.warn(msg, err),
        onDebug: (msg, err) => log.debug(msg, err)
    });
}
