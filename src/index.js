/**
 * ============================================================================
 * Autoflix Web - Application Entry Point
 * ============================================================================
 * Main entry point that bootstraps the application.
 * ============================================================================
 */

// Import core modules
import { app } from './core/App.js';
import { logger } from './utils/Logger.js';

const log = logger.create('Bootstrap');

// Import consolidated stylesheet bundle
// Inlines all layout, component, and theme styles into a single module at build time
// Prevents repeated style-loader DOM insertions and reduces startup CSSOM parsing time
import './styles/bundle.css';

// Expose compile-time version to runtime window/globalThis for diagnostic reporting
if (typeof window !== 'undefined') {
    try {
        window.__APP_VERSION__ = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.0.350';
    } catch (_) {
        window.__APP_VERSION__ = '2.0.350';
    }
}

/**
 * Bootstrap the application
 */
async function bootstrap() {
    log.info('Starting Bootstrap...');

    // Initialize the app
    // app.init() now owns the hardware, debug, layout, and auth sequence
    await app.init({
        container: '#app'
    });

    /*
     * Deferred housekeeping: prune stale debug_filter_* localStorage keys.
     *
     * By the time app.init() resolves, every module has been statically
     * imported and called logger.create(), so _registeredModules is complete.
     * We defer via setTimeout so the initial route render (home/login) is
     * not blocked by this housekeeping pass — it runs invisibly in the
     * background a few seconds after startup.
     */
    setTimeout(() => {
        logger.pruneOrphanFilters();
    }, 3000);

    log.info('Bootstrap entry complete');
}

// Wait for DOM ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
} else {
    bootstrap();
}

// Signal to the startup error catcher in index.html that
// our bundle parsed and executed successfully. This disables
// the global error overlay for post-bootstrap errors (which
// the app handles internally).
if (typeof window.__autoflix_mark_loaded === 'function') {
    window.__autoflix_mark_loaded();
}
