/**
 * ============================================================================
 * Autoflix Web - About Tab Controller
 * ============================================================================
 * Handles rendering, lifecycle orchestration, and event wiring for the
 * Settings About tab. Dialogs and hardware specifications are delegated to
 * AboutModals to maintain strict file length limits.
 * ============================================================================
 */

import { i18n } from '../../../utils/i18n.js';
import { ABOUT_ICONS, CHEVRON_RIGHT_SVG } from '../../../utils/Icons.js';
import { AboutModals, openExternalUrl, getDeviceSpecsData } from '../modals/AboutModals.js';

/**
 * Controller for the Settings About tab view.
 */
export class AboutTab {
    /**
     * Creates an instance of AboutTab.
     * @param {Object} pageContext The parent SettingsPage instance
     */
    constructor(pageContext) {
        // Reference parent page for DOM lookup and modal overlay resolution
        this.page = pageContext;

        // Track bound event listeners for clean unmount teardown
        this._listeners = [];

        // Dedicated modal dialog sub-controller
        this.modals = new AboutModals(() => this._getOverlay());
    }

    /**
     * Helper to resolve the global modal overlay container safely.
     * @private
     * @returns {HTMLElement|null}
     */
    _getOverlay() {
        if (this.page && typeof this.page.$ === 'function') {
            const el = this.page.$('#modal-overlay');
            if (el) return el;
        }
        return document.getElementById('modal-overlay');
    }

    /**
     * Generates HTML markup for the primary About tab content.
     * @returns {string} Serialized HTML template
     */
    render() {
        // Resolve application version with universal fallback
        const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

        return `
            <div class="settings-tab-content">
                <h2 class="content-title" data-i18n="AboutAutoflix">${i18n.t('AboutAutoflix')}</h2>
                <p class="content-subtitle" data-i18n="AboutTabDescription">
                    ${i18n.t('AboutTabDescription') || 'View application version, platform specifications, and hardware identity.'}
                </p>
                
                <!-- Main application version banner -->
                <div class="about-card" tabindex="0">
                    <h3 class="app-version">${i18n.t('AppVersion', [appVersion])}</h3>
                    <p class="about-desc" data-i18n="AppDescription">
                        ${i18n.t('AppDescription')}
                    </p>
                </div>

                <!-- Community and Resources Section -->
                <h3 class="setting-section-title" data-i18n="AboutResourcesTitle">${i18n.t('AboutResourcesTitle')}</h3>
                <p class="content-subtitle" data-i18n="AboutResourcesDesc" style="margin-top: -10px; margin-bottom: 16px;">
                    ${i18n.t('AboutResourcesDesc')}
                </p>

                <!-- Compact Action Cards Grid -->
                <div class="about-actions-grid" id="about-actions-grid">
                    <!-- Device Information Card (Row 1 Left) -->
                    <button class="about-action-card focusable" 
                            id="btn-about-device-info" 
                            tabindex="0" 
                            data-focusable="true"
                            data-nav-right="#btn-about-github"
                            data-nav-down="#btn-about-origin">
                        <div class="about-card-icon-wrap" aria-hidden="true">
                            ${ABOUT_ICONS.deviceInfo}
                        </div>
                        <div class="about-card-info">
                            <span class="about-card-title" data-i18n="ViewDeviceInfo">${i18n.t('ViewDeviceInfo') || 'Device Specifications'}</span>
                            <span class="about-card-desc" data-i18n="ViewDeviceInfoDesc">${i18n.t('ViewDeviceInfoDesc') || 'Hardware model, platform details, resolution, and supported audio/video codecs.'}</span>
                        </div>
                        <div class="about-card-chevron" aria-hidden="true">
                            ${CHEVRON_RIGHT_SVG}
                        </div>
                    </button>

                    <!-- GitHub Repository Card (Row 1 Right) -->
                    <button class="about-action-card focusable" 
                            id="btn-about-github" 
                            tabindex="0" 
                            data-focusable="true"
                            data-nav-left="#btn-about-device-info"
                            data-nav-down="#btn-about-origin">
                        <div class="about-card-icon-wrap" aria-hidden="true">
                            ${ABOUT_ICONS.github}
                        </div>
                        <div class="about-card-info">
                            <span class="about-card-title" data-i18n="GitHubRepo">${i18n.t('GitHubRepo') || 'GitHub Repository'}</span>
                            <span class="about-card-desc" data-i18n="GitHubRepoDesc">${i18n.t('GitHubRepoDesc') || 'Explore the source code, check releases, and follow development.'}</span>
                        </div>
                        <div class="about-card-chevron" aria-hidden="true">
                            ${CHEVRON_RIGHT_SVG}
                        </div>
                    </button>

                    <!-- Crédito ao projeto de origem -->
                    <button class="about-action-card focusable"
                            id="btn-about-origin"
                            tabindex="0"
                            data-focusable="true"
                            data-nav-up="#btn-about-device-info">
                        <div class="about-card-icon-wrap" aria-hidden="true">
                            ${ABOUT_ICONS.github}
                        </div>
                        <div class="about-card-info">
                            <span class="about-card-title" data-i18n="BasedOnLitefin">${i18n.t('BasedOnLitefin')}</span>
                            <span class="about-card-desc" data-i18n="BasedOnLitefinDesc">${i18n.t('BasedOnLitefinDesc')}</span>
                        </div>
                        <div class="about-card-chevron" aria-hidden="true">
                            ${CHEVRON_RIGHT_SVG}
                        </div>
                    </button>
                </div>

            </div>
        `;
    }

    /**
     * Binds DOM event listeners when the About tab is mounted.
     * @param {HTMLElement} container The tab container or page root
     */
    mount(container) {
        this._unbindListeners();

        const find = (selector) => {
            return (container && container.querySelector(selector)) || document.querySelector(selector);
        };

        const addManagedListener = (element, event, handler) => {
            if (!element) return;
            element.addEventListener(event, handler);
            this._listeners.push({ element, event, handler });
        };

        // Action card click triggers
        addManagedListener(find('#btn-about-device-info'), 'click', () => {
            this.modals.showDeviceInformationDialog();
        });

        addManagedListener(find('#btn-about-github'), 'click', () => {
            openExternalUrl('https://github.com/murandido/autoflix-web');
        });

        addManagedListener(find('#btn-about-origin'), 'click', () => {
            openExternalUrl('https://github.com/MoazSalem/litefin');
        });
    }

    /**
     * Delegation helpers for dialog triggers.
     */
    showDeviceInformationDialog() {
        return this.modals.showDeviceInformationDialog();
    }

    closeDialog() {
        return this.modals.closeDialog();
    }

    getDeviceSpecsData() {
        return getDeviceSpecsData();
    }

    openExternalUrl(url) {
        return openExternalUrl(url);
    }

    /**
     * Handles back key navigation. Dismisses open modal if present.
     * @returns {boolean} True if back key was handled
     */
    handleBack() {
        const overlay = this._getOverlay();
        if (overlay && overlay.querySelector('.about-dialog-modal')) {
            this.closeDialog();
            return true;
        }
        return false;
    }

    /**
     * Cleanly removes all managed DOM listeners.
     * @private
     */
    _unbindListeners() {
        for (let i = 0; i < this._listeners.length; i++) {
            const { element, event, handler } = this._listeners[i];
            if (element && typeof element.removeEventListener === 'function') {
                element.removeEventListener(event, handler);
            }
        }
        this._listeners = [];
    }

    /**
     * Teardown hook.
     */
    destroy() {
        this._unbindListeners();
        if (this.modals) {
            this.modals.destroy();
        }
        this.page = null;
    }
}

export default AboutTab;
