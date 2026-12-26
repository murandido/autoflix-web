/**
 * ============================================================================
 * Litefin Tizen - Display Tab Controller
 * ============================================================================
 * Handles UI display preferences, themes, accent colors, icons, interface scaling,
 * typography, screensaver modes, and WOL settings:
 * 1. Display Scaling, Languages, Font Selections, and Icon Styling
 * 2. Visual Theme Modes, Accent Palettes, Button Shapes, and Focus Borders
 * 3. Screensaver Rules, Dimming Levels, and System Wake-on-LAN Triggers
 * ============================================================================
 */

import { i18n } from '../../../utils/i18n.js';
import { storage } from '../../../utils/StorageService.js';
import { layoutManager } from '../../../ui/LayoutManager.js';
import { focusManager } from '../../../ui/FocusManager.js';
import { languageManager } from '../../../utils/LanguageManager.js';
import { imageService } from '../../../utils/ImageService.js';
import { PlayerSettings } from '../../../utils/PlayerSettings.js';
import { logger } from '../../../utils/Logger.js';

const log = logger.create('DisplayTab');

/**
 * Controller managing display and theme appearance customizations.
 */
export class DisplayTab {
    /**
     * Initializes a new instance of DisplayTab.
     * @param {Object} page Host SettingsPage controller
     */
    constructor(page) {
        this.page = page;
        this._listeners = [];
        this._deferredTimer = null;
        this._deferredRaf = null;
    }

    /**
     * Helper to render standardized setting item container.
     * @private
     */
    _item(title, desc, controlHtml, opt = {}) {
        const idStr = opt.id ? ` id="${opt.id}"` : '';
        const styleStr = opt.style ? ` style="${opt.style}"` : '';
        const clsStr = opt.cls ? ` ${opt.cls}` : '';
        return `
            <div class="setting-item${clsStr}"${idStr}${styleStr}>
                <div class="setting-label">
                    <span class="setting-name">${title}</span>
                    <span class="setting-description">${desc}</span>
                </div>
                <div class="setting-control">${controlHtml}</div>
            </div>`;
    }

    /**
     * Helper to render dropdown controls via host page.
     * @private
     */
    _drop(id, options, currentVal, disabled = false) {
        return this.page ? this.page._renderDropdown(id, options, currentVal, disabled) : '';
    }

    /**
     * Helper to render slider controls via host page.
     * @private
     */
    _slider(id, currentVal, min, max, step) {
        return this.page ? this.page._renderSlider(id, currentVal, min, max, step) : '';
    }

    /**
     * Helper to render a storage-backed toggle switch button.
     * @private
     */
    _toggle(id, storageKey, defVal = false, extraAttrs = '') {
        const currentVal = storage.getItem(storageKey);
        const active = currentVal === null ? defVal : currentVal === 'true';
        return `<button class="toggle-switch ${active ? 'active' : ''}" id="${id}" data-storage="${storageKey}" data-default="${defVal}" tabindex="0" ${extraAttrs}></button>`;
    }

    /**
     * Helper to render a PlayerSettings-backed toggle switch button.
     * @private
     */
    _playerToggle(id, settingKey, defVal = false) {
        const val = PlayerSettings.get(settingKey);
        const active = val !== undefined ? Boolean(val) : defVal;
        return `<button class="toggle-switch ${active ? 'active' : ''}" id="${id}" data-setting="${settingKey}" tabindex="0"></button>`;
    }

    /**
     * Attaches an event listener tracked for automatic lifecycle cleanup.
     * @private
     */
    _listen(el, event, handler) {
        if (!el) return;
        el.addEventListener(event, handler);
        this._listeners.push({ element: el, event, handler });
    }

    /**
     * Compiles the primary above-the-fold markup for the Display tab.
     * Remaining sections (Time, Screensaver, Extra, WakeOnLan)
     * are incrementally mounted across post-paint frames inside
     * `#display-deferred-sections` so entering `/settings` stays well under 50ms.
     *
     * @returns {string} Serialized HTML template for immediate display
     */
    render() {
        // Resolve UI language choices and current favorite-language filter summary
        const uiLanguages = this.page ? this.page.uiLanguages : [];
        const favLabel = languageManager.hasFavorites()
            ? i18n.t('LanguagesSelected', [languageManager.getFavorites().length])
            : i18n.t('AllLanguages') || 'All Languages';

        return `
            <div class="settings-tab-content">
                <h2 class="content-title" data-i18n="Display">${i18n.t('Display')}</h2>
                <p class="content-subtitle" data-i18n="DisplayTabDescription">${i18n.t('DisplayTabDescription') || 'Customize themes, accent colors, icons, interface scaling, and display behavior.'}</p>

                ${this._item(
                    i18n.t('LabelPreferredDisplayLanguage'),
                    i18n.t('AppLanguageDescription'),
                    this._drop('app-language-select', uiLanguages, storage.getItem('app_language') || 'pt-br')
                )}

                ${this._item(
                    i18n.t('FavoriteLanguages') || 'Favorite Languages',
                    i18n.t('FavoriteLanguagesDescription') ||
                        'Limit language dropdowns and media tracks across the app to your favorite languages.',
                    `<button class="setting-action-btn select-btn" id="btn-manage-favorite-languages" tabindex="0" data-focusable="true"><span class="btn-label" id="favorite-languages-count-label">${favLabel}</span></button>`
                )}

                ${this._item(
                    i18n.t('DisplayScale') || 'Display Scale',
                    i18n.t('DisplayScaleDescription') ||
                        'Adjust overall interface scaling. "Auto" dynamically fits the layout to 1080p canvas proportions.',
                    this._drop(
                        'display-scale-select',
                        [
                            { value: 'auto', label: i18n.t('DisplayScaleAuto') || 'Auto (Fit 1080p)' },
                            { value: '0.67', label: '67%' },
                            { value: '0.75', label: '75%' },
                            { value: '0.8', label: '80%' },
                            { value: '0.85', label: '85%' },
                            { value: '0.9', label: '90%' },
                            { value: '0.95', label: '95%' },
                            { value: '1', label: '100% (Native / TV)' },
                            { value: '1.05', label: '105%' },
                            { value: '1.1', label: '110%' },
                            { value: '1.15', label: '115%' },
                            { value: '1.2', label: '120%' }
                        ],
                        layoutManager.getDisplayScale().toString()
                    )
                )}


                ${this._item(
                    i18n.t('TextScale') || 'Text scale',
                    i18n.t('TextScaleDescription') || 'Adjust the size of all text and UI elements proportionally',
                    this._drop(
                        'text-scale-select',
                        [
                            { value: '0.8', label: '80%' },
                            { value: '0.85', label: '85%' },
                            { value: '0.9', label: '90%' },
                            { value: '0.95', label: '95%' },
                            { value: '1', label: 'Normal (100%)' },
                            { value: '1.05', label: '105%' },
                            { value: '1.1', label: '110%' },
                            { value: '1.15', label: '115%' },
                            { value: '1.2', label: '120%' },
                            { value: '1.25', label: '125%' },
                            { value: '1.3', label: '130%' },
                            { value: '1.35', label: '135%' },
                            { value: '1.4', label: '140%' }
                        ],
                        layoutManager.getTextScale().toString()
                    )
                )}

                ${this._item(
                    i18n.t('LayoutDirection'),
                    i18n.t('LayoutDirectionDescription'),
                    this._drop(
                        'layout-direction-select',
                        [
                            { value: 'auto', label: i18n.t('DirectionAuto', ['Auto']) },
                            { value: 'ltr', label: i18n.t('DirectionLTR', ['Left-to-Right']) },
                            { value: 'rtl', label: i18n.t('DirectionRTL', ['Right-to-Left']) }
                        ],
                        storage.getItem('layout_direction') || 'auto'
                    )
                )}


                ${this._item(
                    i18n.t('JellyfinFallbackFontSelection') || 'Jellyfin Fallback Font File',
                    i18n.t('JellyfinFallbackFontSelectionDescription') ||
                        'Select which font file on the server to use as the fallback font',
                    this._drop('jellyfin-fallback-font-select', [], storage.getItem('pref:jellyfinFallbackFont') || '')
                )}


                <h3 class="setting-section-title" data-i18n="ImageRelated">${i18n.t('ImageRelated')}</h3>
                ${this._item(
                    i18n.t('ImageQuality'),
                    i18n.t('ImageQualityDescription'),
                    this._drop(
                        'image-quality-select',
                        [
                            { value: 'low', label: i18n.t('Low') },
                            { value: 'medium-low', label: i18n.t('MediumLow') || 'Medium Low' },
                            { value: 'medium', label: i18n.t('Medium') },
                            { value: 'medium-high', label: i18n.t('MediumHigh') || 'Medium High' },
                            { value: 'high', label: i18n.t('High') },
                            { value: 'very-high', label: i18n.t('VeryHigh') || 'Very High' },
                            { value: 'ultra', label: i18n.t('Ultra') },
                            { value: 'original', label: i18n.t('Original') }
                        ],
                        imageService.getPreset() || 'medium'
                    )
                )}
                ${this._item(
                    i18n.t('DetailsImageQuality') || 'Details Image Quality',
                    i18n.t('DetailsImageQualityDescription') ||
                        'Set the image quality specifically for the item details page.',
                    this._drop(
                        'details-image-quality-select',
                        [
                            { value: 'default', label: i18n.t('Default') || 'Default' },
                            { value: 'low', label: i18n.t('Low') || 'Low' },
                            { value: 'medium-low', label: i18n.t('MediumLow') || 'Medium Low' },
                            { value: 'medium', label: i18n.t('Medium') || 'Medium' },
                            { value: 'medium-high', label: i18n.t('MediumHigh') || 'Medium High' },
                            { value: 'high', label: i18n.t('High') || 'High' },
                            { value: 'very-high', label: i18n.t('VeryHigh') || 'Very High' },
                            { value: 'ultra', label: i18n.t('Ultra') },
                            { value: 'original', label: i18n.t('Original') }
                        ],
                        imageService.getDetailsPreset() || 'very-high'
                    )
                )}

                <div id="display-deferred-sections"></div>
            </div>
        `;
    }

    /**
     * Compiles Time and Screensaver sections as the first below-the-fold chunk.
     * Kept separate because the timezone selector carries ~40 serialized options.
     *
     * @returns {string} Serialized HTML markup for Time and Screensaver sections
     * @private
     */
    _renderTimeAndScreensaverSections() {
        // Resolve current screensaver mode and webOS platform gate
        const ssType = storage.getItem('pref:screensaverType') || 'backdrop';

        return `
                <h3 class="setting-section-title" data-i18n="Time">${i18n.t('Time') || 'Time'}</h3>
                ${this._item(
                    i18n.t('LabelTimeFormat') || 'Time Format',
                    i18n.t('TimeFormatDescription') || 'Choose how the clock and playback end times are displayed.',
                    this._drop(
                        'time-format-select',
                        [
                            { value: '12h', label: i18n.t('TimeFormat12h') || '12-hour' },
                            { value: '24h', label: i18n.t('TimeFormat24h') || '24-hour' },
                            { value: 'none', label: i18n.t('TimeFormatNone') || 'Hidden' }
                        ],
                        PlayerSettings.get('timeFormat') || '24h'
                    )
                )}
                ${this._item(
                    i18n.t('LabelTimeSource') || 'Time Source',
                    i18n.t('TimeSourceDescription') ||
                        'Choose where the clock gets the current time (Browser, Device OS, or Jellyfin Server).',
                    this._drop(
                        'time-source-select',
                        [
                            { value: 'browser', label: i18n.t('TimeSourceBrowser') || 'Browser' },
                            { value: 'server', label: i18n.t('TimeSourceServer') || 'Jellyfin Server' }
                        ],
                        PlayerSettings.get('timeSource') || 'browser'
                    )
                )}
                ${this._item(
                    i18n.t('LabelTimezone') || 'Timezone Offset',
                    i18n.t('TimezoneDescription') ||
                        'Select your local timezone offset when using Jellyfin Server time sync.',
                    this._drop(
                        'time-timezone-select',
                        [
                            { value: 'auto', label: i18n.t('TimezoneAuto') || 'Automatic (Device Timezone)' },
                            { value: '-720', label: 'UTC-12:00 (Baker Island)' },
                            { value: '-660', label: 'UTC-11:00 (Samoa, Niue)' },
                            { value: '-600', label: 'UTC-10:00 (Hawaii, Tahiti)' },
                            { value: '-570', label: 'UTC-09:30 (Marquesas Islands)' },
                            { value: '-540', label: 'UTC-09:00 (Alaska)' },
                            { value: '-480', label: 'UTC-08:00 (Pacific Time - US/Canada)' },
                            { value: '-420', label: 'UTC-07:00 (Mountain Time - US/Canada)' },
                            { value: '-360', label: 'UTC-06:00 (Central Time - US/Canada, Mexico)' },
                            { value: '-300', label: 'UTC-05:00 (Eastern Time - US/Canada, Bogota)' },
                            { value: '-240', label: 'UTC-04:00 (Atlantic Time, Santiago, Caracas)' },
                            { value: '-210', label: 'UTC-03:30 (Newfoundland)' },
                            { value: '-180', label: 'UTC-03:00 (Buenos Aires, Sao Paulo)' },
                            { value: '-120', label: 'UTC-02:00 (South Georgia, Mid-Atlantic)' },
                            { value: '-60', label: 'UTC-01:00 (Azores, Cape Verde)' },
                            { value: '0', label: 'UTC+00:00 (London, Dublin, Lisbon, Casablanca, UTC)' },
                            { value: '60', label: 'UTC+01:00 (Berlin, Paris, Rome, Madrid, Warsaw)' },
                            { value: '120', label: 'UTC+02:00 (Cairo, Athens, Jerusalem, Helsinki, Kyiv)' },
                            { value: '180', label: 'UTC+03:00 (Riyadh, Moscow, Istanbul, Nairobi, Baghdad)' },
                            { value: '210', label: 'UTC+03:30 (Tehran)' },
                            { value: '240', label: 'UTC+04:00 (Dubai, Baku, Tbilisi, Yerevan)' },
                            { value: '270', label: 'UTC+04:30 (Kabul)' },
                            { value: '300', label: 'UTC+05:00 (Karachi, Tashkent, Yekaterinburg)' },
                            { value: '330', label: 'UTC+05:30 (India Standard Time - New Delhi, Mumbai)' },
                            { value: '345', label: 'UTC+05:45 (Kathmandu)' },
                            { value: '360', label: 'UTC+06:00 (Dhaka, Almaty, Astana)' },
                            { value: '390', label: 'UTC+06:30 (Yangon, Cocos Islands)' },
                            { value: '420', label: 'UTC+07:00 (Bangkok, Jakarta, Hanoi)' },
                            { value: '480', label: 'UTC+08:00 (Singapore, Beijing, Hong Kong, Perth)' },
                            { value: '525', label: 'UTC+08:45 (Eucla)' },
                            { value: '540', label: 'UTC+09:00 (Tokyo, Seoul)' },
                            { value: '570', label: 'UTC+09:30 (Adelaide, Darwin)' },
                            { value: '600', label: 'UTC+10:00 (Sydney, Melbourne, Brisbane, Vladivostok)' },
                            { value: '630', label: 'UTC+10:30 (Lord Howe Island)' },
                            { value: '660', label: 'UTC+11:00 (Solomon Islands, Noumea)' },
                            { value: '720', label: 'UTC+12:00 (Auckland, Fiji, Kamchatka)' },
                            { value: '765', label: 'UTC+12:45 (Chatham Islands)' },
                            { value: '780', label: 'UTC+13:00 (Tonga, Samoa, Phoenix Islands)' },
                            { value: '840', label: 'UTC+14:00 (Line Islands, Kiritimati)' }
                        ],
                        PlayerSettings.get('timeZoneOffset') || 'auto'
                    ),
                    {
                        id: 'time-timezone-item',
                        style: (PlayerSettings.get('timeSource') || 'browser') === 'server' ? '' : 'display: none;'
                    }
                )}

                <h3 class="setting-section-title" data-i18n="Screensaver">${i18n.t('Screensaver') || 'Screensaver'}</h3>
                ${this._item(
                    i18n.t('ScreensaverDelay') || 'Display time',
                    i18n.t('ScreensaverDelayDescription') || 'When to display the screensaver while idle',
                    this._drop(
                        'screensaver-delay-select',
                        [
                            { value: 0, label: i18n.t('Never') || 'Never' },
                            { value: 60, label: i18n.t('1Minute') || '1 Minute' },
                            { value: 300, label: i18n.t('5Minutes') || '5 Minutes' },
                            { value: 600, label: i18n.t('10Minutes') || '10 Minutes' },
                            { value: 1800, label: i18n.t('30Minutes') || '30 Minutes' }
                        ],
                        storage.getItem('pref:screensaverDelay') || 0
                    )
                )}
                ${this._item(
                    i18n.t('ScreensaverType') || 'Screensaver style',
                    i18n.t('ScreensaverTypeDescription') || 'Visual style of the screensaver',
                    this._drop(
                        'screensaver-type-select',
                        [
                            { value: 'backdrop', label: i18n.t('Backdrop') || 'Backdrop' },
                            { value: 'logo', label: i18n.t('Logo') || 'Logo' },
                            { value: 'black', label: i18n.t('ScreensaverBlack') || 'Black' }
                        ],
                        ssType
                    )
                )}
                ${this._item(
                    i18n.t('BackdropDimmer') || 'Backdrop dim level',
                    i18n.t('BackdropDimmerDescription') || 'How dark the backdrop screensaver should be',
                    this._drop(
                        'backdrop-dimmer-select',
                        [
                            { value: '0', label: i18n.t('Off') || 'Off' },
                            { value: '0.1', label: '10%' },
                            { value: '0.2', label: '20%' },
                            { value: '0.3', label: '30%' },
                            { value: '0.4', label: '40%' },
                            { value: '0.5', label: '50%' },
                            { value: '0.6', label: '60%' },
                            { value: '0.7', label: '70%' },
                            { value: '0.8', label: '80%' },
                            { value: '0.9', label: '90%' }
                        ],
                        storage.getItem('pref:backdropDimmer') || '0.3'
                    ),
                    { id: 'screensaver-dim-item', cls: ssType !== 'backdrop' ? 'hidden' : '' }
                )}
                ${this._item(i18n.t('BackdropHideText') || 'Hide title and catchphrase', i18n.t('BackdropHideTextDescription') || 'Do not show any text over the backdrop screensaver images', this._toggle('toggle-backdrop-hide-text', 'pref:backdropHideText', false), { id: 'screensaver-hide-text-item', cls: ssType !== 'backdrop' ? 'hidden' : '' })}
                ${this._item(i18n.t('BackdropUseLogo') || 'Use Logo for Title', i18n.t('BackdropUseLogoDescription') || 'Show the title logo instead of plain text when one is available', this._toggle('toggle-backdrop-use-logo', 'pref:backdropUseLogo', true), { id: 'screensaver-use-logo-item', cls: ssType !== 'backdrop' ? 'hidden' : '' })}
                ${this._item(i18n.t('BackdropIncludeMusic') || 'Include music library', i18n.t('BackdropIncludeMusicDescription') || 'Show backdrops from music artists in the screensaver', this._toggle('toggle-backdrop-include-music', 'pref:backdropIncludeMusic', false), { id: 'screensaver-include-music-item', cls: ssType !== 'backdrop' ? 'hidden' : '' })}
        `;
    }

    /**
     * Compiles Extra audio/theme song and Wake-on-LAN sections as the tail chunk.
     *
     * @returns {string} Serialized HTML markup for Extra and Wake-on-LAN sections
     * @private
     */
    _renderExtraSection() {
        return `
                <h3 class="setting-section-title" data-i18n="Extra">${i18n.t('Extra')}</h3>
                ${this._item(i18n.t('LabelPlayThemeSongs') || 'Play Theme Songs', i18n.t('PlayThemeSongsDescription') || 'Play theme songs in the background when viewing details pages.', this._toggle('toggle-play-theme-songs', 'pref:playThemeSongs', false))}
                ${this._item(i18n.t('LabelPlayThemeSongsOnce') || 'Play Theme Songs Once', i18n.t('PlayThemeSongsOnceDescription') || 'Play background theme songs only once instead of looping continuously.', this._toggle('toggle-play-theme-songs-once', 'pref:playThemeSongsOnce', true), { id: 'theme-song-once-item', style: storage.getItem('pref:playThemeSongs') === 'true' ? '' : 'display: none;' })}
                ${this._item(
                    i18n.t('ThemeSongVolume') || 'Theme Song Volume',
                    i18n.t('ThemeSongVolumeDescription') || 'Set the volume level for background theme songs.',
                    this._drop(
                        'theme-song-volume-select',
                        [
                            { value: '0.1', label: '10%' },
                            { value: '0.2', label: '20%' },
                            { value: '0.3', label: '30%' },
                            { value: '0.4', label: '40%' },
                            { value: '0.5', label: '50%' },
                            { value: '0.6', label: '60%' },
                            { value: '0.7', label: '70%' },
                            { value: '0.8', label: '80%' },
                            { value: '0.9', label: '90%' },
                            { value: '1.0', label: '100%' }
                        ],
                        storage.getItem('pref:themeSongVolume') || '0.3'
                    ),
                    {
                        id: 'theme-song-volume-item',
                        style: storage.getItem('pref:playThemeSongs') === 'true' ? '' : 'display: none;'
                    }
                )}

        `;
    }

    /**
     * Binds DOM event listeners for the visible controls immediately and progressively
     * appends below-the-fold sections across separate animation frames so `/settings`
     * mount never triggers a multi-hundred-millisecond main-thread freeze.
     *
     * @param {HTMLElement} root The settings content container
     */
    mount(root) {
        const container = root || this.page?.el || this.page?.element || document;
        if (!container) return;
        this.destroy();
        log.debug('Mounting DisplayTab event listeners');

        // Bind primary above-the-fold toggle switches immediately
        this._bindListeners(container, container);

        // Progressively populate below-the-fold sections in bounded chunks across frames
        const deferredWrapper = container.querySelector('#display-deferred-sections');
        if (deferredWrapper && !deferredWrapper.hasChildNodes()) {
            const chunkRenderers = [
                () => this._renderTimeAndScreensaverSections(),
                () => this._renderExtraSection()
            ];
            let chunkIndex = 0;

            // Schedule helper waiting one painted frame before mutating the DOM
            const scheduleNextChunk = (callback) => {
                if (typeof requestAnimationFrame === 'function') {
                    this._deferredRaf = requestAnimationFrame(() => {
                        this._deferredRaf = null;
                        this._deferredTimer = setTimeout(callback, 0);
                    });
                } else {
                    this._deferredTimer = setTimeout(callback, 0);
                }
            };

            // Mounts a single cohesive chunk and queues the next chunk if remaining
            const mountNextChunk = () => {
                this._deferredTimer = null;
                this._deferredRaf = null;
                if (!deferredWrapper.isConnected || chunkIndex >= chunkRenderers.length) return;

                // Create an isolated chunk container so innerHTML and selector scans touch only new nodes
                const chunkEl = document.createElement('div');
                chunkEl.className = 'display-deferred-chunk';
                chunkEl.innerHTML = chunkRenderers[chunkIndex]();
                chunkIndex++;
                deferredWrapper.appendChild(chunkEl);

                // Wire toggles, pickers, dropdowns, and sliders strictly within this new chunk
                this._bindListeners(chunkEl, container);
                if (this.page) {
                    if (typeof this.page._bindDisplayDeferredControls === 'function') {
                        this.page._bindDisplayDeferredControls(chunkEl);
                    }
                    if (
                        this.page.dropdownDispatcher &&
                        typeof this.page.dropdownDispatcher.bindDropdownEvents === 'function'
                    ) {
                        this.page.dropdownDispatcher.bindDropdownEvents(chunkEl);
                    }
                    if (this.page.sliderComponent && typeof this.page.sliderComponent.bindEvents === 'function') {
                        this.page.sliderComponent.bindEvents(chunkEl);
                    }
                }

                // Clear cached focusables (O(1) map invalidation, no reflow) so D-pad reaches new rows
                focusManager.invalidateCache('settings-content');

                // Enqueue the next chunk on a fresh frame if more sections remain
                if (chunkIndex < chunkRenderers.length) {
                    scheduleNextChunk(mountNextChunk);
                }
            };

            scheduleNextChunk(mountNextChunk);
        }
    }

    /**
     * Wires click handlers for toggles and layout switches inside the given scope container.
     * @param {HTMLElement} scope Container to search for buttons
     * @param {HTMLElement} rootContainer Full tab container for dependent row queries
     * @private
     */
    _bindListeners(scope, rootContainer) {
        // Wire generic data-storage toggle switches
        const storageToggles = scope.querySelectorAll('.toggle-switch[data-storage]');
        storageToggles.forEach((btn) => {
            this._listen(btn, 'click', () => {
                const storageKey = btn.dataset.storage;
                const defVal = btn.dataset.default === 'true';
                const currentVal = storage.getItem(storageKey);
                const isEnabled = currentVal === null ? defVal : currentVal === 'true';
                const nextVal = !isEnabled;
                storage.setItem(storageKey, String(nextVal));
                storage.flush();
                btn.classList.toggle('active', nextVal);
                log.info(`Display storage setting changed: ${storageKey} = ${nextVal}`);

                // Synchronize dependent UI rows on WOL or theme song changes
                if (storageKey === 'pref:playThemeSongs') {
                    const songOnce = rootContainer.querySelector('#theme-song-once-item');
                    const songVol = rootContainer.querySelector('#theme-song-volume-item');
                    if (songOnce) songOnce.style.display = nextVal ? '' : 'none';
                    if (songVol) songVol.style.display = nextVal ? '' : 'none';
                    focusManager.invalidateCache('settings-content');
                }
            });
        });

        // Wire generic data-setting toggle switches (PlayerSettings)
        const playerToggles = scope.querySelectorAll('.toggle-switch[data-setting]');
        playerToggles.forEach((btn) => {
            this._listen(btn, 'click', () => {
                const settingKey = btn.dataset.setting;
                const nextVal = !PlayerSettings.get(settingKey);
                PlayerSettings.set(settingKey, nextVal);
                storage.flush();
                btn.classList.toggle('active', nextVal);
                log.info(`Display player setting changed: ${settingKey} = ${nextVal}`);
            });
        });
    }

    /**
     * Cleans up all attached event listeners and pending deferred timers to prevent memory leaks.
     */
    destroy() {
        if (this._deferredTimer !== null) {
            clearTimeout(this._deferredTimer);
            this._deferredTimer = null;
        }
        if (this._deferredRaf !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this._deferredRaf);
            this._deferredRaf = null;
        }

        for (const { element, event, handler } of this._listeners) {
            try {
                element.removeEventListener(event, handler);
            } catch (err) {
                log.warn('Failed to remove listener', err);
            }
        }
        this._listeners = [];
    }
}

export default DisplayTab;
