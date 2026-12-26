/**
 * ============================================================================
 * Litefin Tizen - OSD Tab Controller
 * ============================================================================
 * Consolidates player On-Screen Display preferences previously split across
 * the Display and Layout tabs:
 * 1. OSD layout alignment, buttons location, and stealth mode
 * 2. Overlay title (logo, year, show name) and time display rules
 * 3. Control button styling (shape, focus border, colors) and visibility
 * 4. Up Next dialog style and scaling
 * ============================================================================
 */

import { i18n } from '../../../utils/i18n.js';
import { storage } from '../../../utils/StorageService.js';
import { focusManager } from '../../../ui/FocusManager.js';
import { PlayerSettings } from '../../../utils/PlayerSettings.js';
import { logger } from '../../../utils/Logger.js';

const log = logger.create('OsdTab');

/**
 * Controller managing all player OSD customization settings.
 */
export class OsdTab {
    /**
     * Initializes a new instance of OsdTab.
     * @param {Object} page Host SettingsPage controller
     */
    constructor(page) {
        this.page = page;
        this._listeners = [];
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

    /** Helper to render dropdown controls via host page. @private */
    _drop(id, options, currentVal, disabled = false) {
        return this.page ? this.page._renderDropdown(id, options, currentVal, disabled) : '';
    }

    /** Helper to render slider controls via host page. @private */
    _slider(id, currentVal, min, max, step) {
        return this.page ? this.page._renderSlider(id, currentVal, min, max, step) : '';
    }

    /** Helper to render a PlayerSettings-backed toggle switch button. @private */
    _playerToggle(id, settingKey, defVal = false) {
        const val = PlayerSettings.get(settingKey);
        const active = val !== undefined ? Boolean(val) : defVal;
        return `<button class="toggle-switch ${active ? 'active' : ''}" id="${id}" data-setting="${settingKey}" tabindex="0"></button>`;
    }

    /** Track and attach event listener on target element. @private */
    _listen(el, event, handler) {
        if (!el) return;
        el.addEventListener(event, handler);
        this._listeners.push({ element: el, event, handler });
    }

    /**
     * Renders the complete HTML markup for the OSD tab.
     * @returns {string} Serialized HTML template
     */
    render() {
        return `
            <div class="settings-tab-content">
                <h2 class="content-title" data-i18n="PlayerOsd">${i18n.t('PlayerOsd') || 'Player OSD'}</h2>
                <p class="content-subtitle" data-i18n="SettingsDescOsd">${i18n.t('SettingsDescOsd') || 'Configure player overlay layout, buttons, and styling.'}</p>

                ${this._item(
                    i18n.t('OsdLayout') || 'OSD Layout',
                    i18n.t('OsdLayoutDescription') ||
                        'Choose the layout alignment of player playback and menu control buttons.',
                    this._drop(
                        'osd-layout-select',
                        [
                            { value: 'left', label: i18n.t('OsdLayoutLeft') || 'Left Aligned (Default)' },
                            { value: 'centered', label: i18n.t('OsdLayoutCentered') || 'Centered' },
                            {
                                value: 'hidden',
                                label: i18n.t('OsdLayoutHidden') || 'Stealth / Anti-Spoiler (Hold Down to Reveal)'
                            }
                        ],
                        PlayerSettings.get('osdLayout') || 'left'
                    )
                )}
                ${this._item(
                    i18n.t('OsdButtonsLocation') || 'OSD Buttons Location',
                    i18n.t('OsdButtonsLocationDescription') ||
                        'Choose the location of playback control buttons relative to the seek bar.',
                    this._drop(
                        'osd-buttons-location-select',
                        [
                            { value: 'above', label: i18n.t('OsdButtonsAbove') || 'Above Seek Bar' },
                            { value: 'below', label: i18n.t('OsdButtonsBelow') || 'Below Seek Bar' }
                        ],
                        PlayerSettings.get('osdButtonsLocation') || 'above'
                    )
                )}
                ${this._item(
                    i18n.t('LabelOsdHideFavorite') || 'Hide Favorite Button',
                    i18n.t('OsdHideFavoriteDescription') || 'Hide the favorite heart button from the playback overlay.',
                    this._playerToggle('toggle-osd-hide-favorite', 'osdHideFavorite', false)
                )}
                ${this._item(
                    i18n.t('LabelOsdHideInfo') || 'Hide Info Button',
                    i18n.t('OsdHideInfoDescription') || 'Hide the playback details button from the playback overlay.',
                    this._playerToggle('toggle-osd-hide-info', 'osdHideInfo', false)
                )}
                ${this._item(
                    i18n.t('LabelOsdHideBackButton') || 'Hide Back Button',
                    i18n.t('OsdHideBackButtonDescription') || 'Hide the back arrow button from the player header.',
                    this._playerToggle('toggle-osd-hide-back-button', 'osdHideBackButton', false)
                )}
                ${this._item(
                    i18n.t('LabelOsdCombineSkipButtons') || 'Combine Navigation Buttons',
                    i18n.t('OsdCombineSkipButtonsDescription') || 'Combine seek, chapter, and file skip buttons.',
                    this._playerToggle('toggle-osd-combine-skip-buttons', 'osdCombineSkipButtons', false)
                )}
                ${this._item(
                    i18n.t('OsdFocusRestoreMode') || 'OSD Focus Restore',
                    i18n.t('OsdFocusRestoreModeDescription') ||
                        'Where the remote cursor lands when the player controls reappear after being auto-hidden.',
                    this._drop(
                        'osd-focus-mode-select',
                        [
                            { value: 'always', label: i18n.t('OsdFocusAlways') || 'Always return to Play/Pause' },
                            { value: 'timeout', label: i18n.t('OsdFocusTimeout') || 'Return to Play/Pause after 10 s' },
                            { value: 'remember', label: i18n.t('OsdFocusRemember') || 'Remember last position' },
                            { value: 'seekbar', label: i18n.t('OsdFocusSeekbar') || 'Always return to Seekbar' }
                        ],
                        PlayerSettings.get('osdFocusRestoreMode') || 'always'
                    )
                )}
                ${this._item(
                    i18n.t('OkShowOsdOnly') || 'OK Shows OSD Only',
                    i18n.t('OkShowOsdOnlyDescription') ||
                        'When the player controls are hidden, pressing OK will only show them instead of also running the focused action.',
                    this._playerToggle('toggle-ok-show-osd-only', 'okShowOsdOnly', false)
                )}
                ${this._item(
                    i18n.t('LabelOsdHideUnfocusedProgress') || 'Hide Progress and Time on Seekbar',
                    i18n.t('OsdHideUnfocusedProgressDescription') ||
                        'Hides the progress bar, times, and ends-at time when the seekbar is not focused.',
                    this._playerToggle('toggle-osd-hide-unfocused-progress', 'osdHideUnfocusedProgress', false)
                )}
                ${this._item(
                    i18n.t('LabelOsdHideEndsAt') || 'Hide Ends At',
                    i18n.t('OsdHideEndsAtDescription') || "Hide the 'Ends at' time from the player OSD.",
                    this._playerToggle('toggle-osd-hide-ends-at', 'osdHideEndsAt', false)
                )}
                ${this._item(
                    i18n.t('EnablePlayerCursor') || 'Enable Player Cursor',
                    i18n.t('EnablePlayerCursorDescription') ||
                        'Allow cursor/mouse interaction within the player (clicking to pause, waking the OSD on move).',
                    this._playerToggle('toggle-magic-cursor', 'enableMagicCursor', true)
                )}
                ${this._item(
                    i18n.t('EnableScreenLock') || 'Playback Screen Lock',
                    i18n.t('EnableScreenLockDescription') ||
                        'Enable a screen and input lock button in the player overlay.',
                    this._playerToggle('toggle-enable-screen-lock', 'enableScreenLock', false)
                )}
                ${this._item(
                    i18n.t('EnableHoverTrickplay') || 'Hover Trickplay',
                    i18n.t('EnableHoverTrickplayDescription') ||
                        'Show timestamp and trickplay images when hovering over the seekbar with the mouse.',
                    this._playerToggle('toggle-hover-trickplay', 'enableHoverTrickplay', false)
                )}

                <h3 class="setting-section-title" data-i18n="PlayerOsd">${i18n.t('PlayerOsd') || 'Player OSD'}</h3>
                ${this._item(
                    i18n.t('OsdHdrColor') || 'OSD HDR Color',
                    i18n.t('OsdHdrColorDescription') ||
                        'Choose the color used for white OSD elements during HDR playback.',
                    this._drop(
                        'osd-hdr-color-select',
                        [
                            { value: '#a9a9a9', label: i18n.t('DarkGrey') || 'Dark Grey' },
                            { value: '#808080', label: i18n.t('Grey') || 'Grey' },
                            { value: '#d3d3d3', label: i18n.t('LightGrey') || 'Light Grey' },
                            { value: '#ffffff', label: i18n.t('SubtitleWhite') || 'White' },
                            { value: '#000000', label: i18n.t('SubtitleBlack') || 'Black' },
                            { value: '#ffff00', label: i18n.t('SubtitleYellow') || 'Yellow' },
                            { value: '#00ffff', label: i18n.t('SubtitleCyan') || 'Cyan' },
                            { value: '#0000ff', label: i18n.t('SubtitleBlue') || 'Blue' }
                        ],
                        PlayerSettings.get('osdHdrColor') || '#a9a9a9'
                    )
                )}
                ${this._item(
                    i18n.t('OsdHdrBrightness') || 'OSD HDR Brightness',
                    i18n.t('OsdHdrBrightnessDescription') ||
                        'Adjust the brightness of OSD elements during HDR playback.',
                    this._slider('osd-hdr-brightness', PlayerSettings.get('osdHdrBrightness') ?? 100, 10, 100, 5)
                )}
                ${this._item(
                    i18n.t('OsdDoviBrightness') || 'OSD Dolby Vision Brightness',
                    i18n.t('OsdDoviBrightnessDescription') ||
                        'Adjust the brightness of OSD elements during Dolby Vision playback.',
                    this._slider('osd-dovi-brightness', PlayerSettings.get('osdDoviBrightness') ?? 55, 10, 100, 5)
                )}
                ${this._item(
                    i18n.t('LabelOsdTimeDisplay') || 'Time Display Mode',
                    i18n.t('OsdTimeDisplayDescription') ||
                        'Choose whether to show total duration or remaining time on seek bar.',
                    this._drop(
                        'osd-time-display-select',
                        [
                            { value: 'total', label: i18n.t('OsdTimeTotal') || 'Total Duration' },
                            { value: 'remaining', label: i18n.t('OsdTimeRemaining') || 'Remaining Time' },
                            { value: 'both', label: i18n.t('OsdTimeBoth') || 'Total & Remaining' }
                        ],
                        PlayerSettings.get('osdTimeDisplayMode') || 'total'
                    )
                )}
                ${this._item(
                    i18n.t('LabelOsdTrackMenuBgOpacity') || 'OSD Track Menu Opacity',
                    i18n.t('OsdTrackMenuBgOpacityDescription') ||
                        'Adjust background opacity of audio and subtitle selection overlay menus.',
                    this._slider(
                        'osd-track-menu-bg-opacity',
                        PlayerSettings.get('osdTrackMenuBgOpacity') ?? 85,
                        0,
                        100,
                        5
                    )
                )}

                <h3 class="setting-section-title" data-i18n="UpNext">${i18n.t('UpNext') || 'Up Next'}</h3>
                ${this._item(
                    i18n.t('LabelNextUpDialogScale') || 'Up Next Scale',
                    i18n.t('NextUpDialogScaleDescription') ||
                        'Adjust overall scaling factor of the next episode dialog.',
                    this._drop(
                        'next-up-dialog-scale-select',
                        [
                            { value: 0.5, label: i18n.t('ExtraSmall') || 'Extra Small' },
                            { value: 0.75, label: i18n.t('Small') || 'Small' },
                            { value: 1.0, label: i18n.t('Medium') || 'Medium' },
                            { value: 1.25, label: i18n.t('Large') || 'Large' },
                            { value: 1.5, label: i18n.t('ExtraLarge') || 'Extra Large' }
                        ],
                        PlayerSettings.get('nextUpDialogScale') || 1.0
                    )
                )}
            </div>
        `;
    }

    /**
     * Binds DOM event listeners for the OSD tab controls.
     * @param {HTMLElement} root The settings content container
     */
    mount(root) {
        const container = root || this.page?.el || this.page?.element || document;
        if (!container) return;
        this.destroy();

        // Wire generic data-setting toggle switches (PlayerSettings)
        const playerToggles = container.querySelectorAll('.toggle-switch[data-setting]');
        playerToggles.forEach((btn) => {
            this._listen(btn, 'click', () => {
                const settingKey = btn.dataset.setting;
                const nextVal = !PlayerSettings.get(settingKey);
                PlayerSettings.set(settingKey, nextVal);
                storage.flush();
                btn.classList.toggle('active', nextVal);
                log.info(`OSD player setting changed: ${settingKey} = ${nextVal}`);

                // Synchronize the logo size row with the Show Logo in OSD toggle
                if (settingKey === 'osdShowLogo') {
                    const logoContainer = container.querySelector('#osd-logo-size-container');
                    if (logoContainer) logoContainer.style.display = nextVal ? '' : 'none';
                    focusManager.invalidateCache('settings-content');
                }
            });
        });
    }

    /**
     * Cleans up all attached event listeners to prevent memory leaks.
     */
    destroy() {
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

export default OsdTab;
