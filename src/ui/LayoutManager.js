/**
 * ============================================================================
 * Litefin Tizen - LayoutManager
 * ============================================================================
 * Manages dual-layout support for Classic and Modern UI modes.
 * Provides component factories and layout-specific configuration.
 *
 * Usage:
 *   layoutManager.setLayout('modern');
 *   const Card = layoutManager.getComponent('Card');
 * ============================================================================
 */

import { eventBus } from '../core/EventBus.js';
import { state } from '../core/StateManager.js';
import { storage } from '../utils/StorageService.js';
import { logger } from '../utils/Logger.js';
import { platformInfo } from '../utils/PlatformInfo.js';
import { themeUtils } from '../utils/ThemeUtils.js';
import { getFallbackFontFamily, isFallbackFont } from '../utils/FallbackFonts.js';

import { debugOverlay } from './DebugOverlay.js';
import CardRenderer from '../utils/CardRenderer.js';

const log = logger.create('LayoutManager');

// Layout constants
const LAYOUT = {
    CLASSIC: 'classic',
    MODERN: 'modern'
};

// Default Theme Color (Litefin Purple Blue)
const DEFAULT_THEME_COLOR = '#ffb000';

class LayoutManager {
    constructor() {
        // Component registries per layout
        this._components = {
            [LAYOUT.CLASSIC]: new Map(),
            [LAYOUT.MODERN]: new Map()
        };

        // Current layout
        this._layout = LAYOUT.CLASSIC;

        // Granular layout settings
        /*
         * Active media rows presentation layout.
         * Sets default horizontal card row arrangement to 'modern'.
         * Provides sleek translucent styling and optimized card proportions by default.
         * Can be overridden by persistent user preference or legacy migration flags.
         */
        this._mediaRowsLayout = 'modern';
        this._loginPageLayout = 'classic';
        /*
         * Active sidebar layout configuration (e.g., 'modern-collapsed').
         * Controls structural presentation and styling of the primary navigation bar.
         */
        this._sidebarLayout = 'modern-collapsed';

        /*
         * Active Alphabet Selector Position ('top' or 'right').
         * Configures placement and orientation of the library alphabet quick-jump index:
         * - 'top': Classic horizontal ribbon placed inside the library header row.
         * - 'right': Sleek vertical floating pill docked to the right edge.
         */
        this._alphaPickerPosition = 'top';

        // In-flight/resolved modern interface layer chunk (modern/bundle.css).
        // Single fetch across the three layout setters that may require it.
        this._modernStylesPromise = null;

        // Current theme color (HEX)
        this._themeColor = DEFAULT_THEME_COLOR;

        // Current font
        this._uiFont = 'default';

        // Rounded corners setting
        this._roundedCorners = true;

        // Global text scale multiplier
        this._textScale = 1.0;

        // Card label text scale multiplier
        this._cardLabelScale = 1.0;

        /*
         * Card Label Typography Alignment State
         * Tracks text alignment for titles and subtitles beneath media cards ('start', 'center', 'end').
         */
        this._cardLabelAlign = 'start';

        /*
         * Card Label Display Presentation Style
         * Controls label visibility and clamp limits ('default', 'titleOnly', 'titleOnly2Lines', 'hidden').
         */
        this._cardLabelStyle = 'default';

        // Low VRAM Mode: Disables GPU transitions/animations for legacy hardware
        this._lowVramMode = false;

        // Disable Card Scaling: Specifically prevents posters/thumbs from scaling on focus
        this._disableCardScaling = false;

        // Simple Loader: Lightweight rotating ring instead of pulsing dots
        this._simpleLoader = false;

        /*
         * Loading Indicator Visual Style
         * Controls the visual presentation of loading spinners and activity indicators.
         * Default: 'ring' (Rotating Ring) — lightest possible option for CPU/GPU overhead.
         * Supported: 'dots', 'ring', 'dual-ring', 'orbit', 'satellite', etc.
         */
        this._loaderStyle = 'ring';

        // Disable BlurHash: Disables color-accurate blurred canvas rendering during image load
        this._disableBlurhash = false;

        // Disable Library BlurHash: Specifically disables BlurHash DCT canvas decodes in library grids
        // Defaults to true (disabled) to maximize navigation and scrolling performance on weak TV chipsets.
        this._disableLibraryBlurhash = true;

        // Only BlurHash Backdrop: Uses only decoded blurhash for details backdrop background without loading image
        this._onlyBlurHashBackdrop = false;

        // Light Music Player: Removes blur and shadows from the music player for older TV performance
        this._lightMusicPlayer = false;

        // Badge style: 'auto', 'tinted', 'dark'
        this._badgeStyle = 'auto';

        // Button style options: 'theme-default', 'theme-inverted', 'monochrome-bw', 'monochrome-wb'
        this._buttonStyle = 'theme-default';

        // Hide unfocused borders: true, false
        this._hideUnfocusedBorders = false;

        // Focus border style: 'follow-theme', 'inverted', 'white', 'black', 'hidden'
        this._focusBorderStyle = 'hidden';

        // Hover border style: 'follow-theme', 'inverted', 'white', 'black', 'hidden'
        this._hoverBorderStyle = 'white';

        // Sidebar unselected icon color: 'grey', 'white', 'black', 'accent'
        this._sidebarUnselectedColor = 'grey';

        // Sidebar selected icon color: 'grey', 'white', 'black', 'accent'
        this._sidebarSelectedColor = 'white';

        // Sidebar logo icon color: 'icon-colors', 'follow-theme', 'white', 'black'
        this._sidebarLogoColor = 'icon-colors';

        // Sidebar icon shadows: true / false (default: false for flat, unified look)
        this._sidebarIconShadows = false;

        // OSD Custom Button & Focus Border styles (overrides global)
        this._osdButtonStyle = 'follow-global';
        this._osdFocusBorderStyle = 'follow-global';
        this._osdUnfocusedButtonStyle = 'icon-only';

        /*
         * Customized color scheme for the OSD seek bar thumb.
         * Defaults to 'white'. Supports: 'white', 'black', 'theme-accent', 'theme-inverted'.
         */
        this._osdSeekBarThumbColor = 'white';

        /*
         * Customized color scheme for the OSD seek bar progress.
         * Defaults to 'theme-accent'. Supports: 'white', 'black', 'theme-accent', 'theme-inverted'.
         */
        this._osdSeekBarProgressColor = 'theme-accent';

        /*
         * Customized contrast level for the hero carousel text vignette gradient.
         * Controls dark shadow intensity behind titles from 'transparent' (0%) to '90%' (deep dark).
         * Defaults to '50' (50% opacity) to provide optimal default text readability while revealing artwork.
         */
        this._heroVignette = '50';

        // Internal style element for dynamic variables
        this._dynamicStyleEl = null;

        /*
         * Global interface display scaling factor.
         * Supports 'auto' (dynamically fits viewport to 1080p proportions) or manual float strings ('0.8', '0.9', etc.)
         * Loaded eagerly from storage to be available immediately during early platform initialization.
         */
        this._displayScale = storage.getItem('pref:displayScale') || 'auto';
    }

    /**
     * Initialize layout manager
     */
    init() {
        /*
         * ---------------------------------------------------------------------
         * Horizontal Media Rows Layout Configuration
         * ---------------------------------------------------------------------
         * Load user preference for media rows display styling from storage.
         * If no explicit preference exists under 'pref:mediaRowsLayout', check
         * backward-compatibility keys ('pref:modernMediaRows' or 'litefin:layout').
         * Hardware with c26 quirks (Chrome <32 / ancient WebKit) defaults to 'classic'
         * unless the user explicitly opted into modern; all other devices default to 'modern'.
         */
        let savedMediaRowsLayout = storage.getItem('pref:mediaRowsLayout');
        if (!savedMediaRowsLayout) {
            const legacy = storage.getItem('pref:modernMediaRows') || storage.getItem('litefin:layout');
            // Preserve explicit classic preference if legacy flag was false or classic; otherwise modern
            savedMediaRowsLayout = legacy === 'false' || legacy === 'classic' ? 'classic' : 'modern';
        }

        let savedLoginPageLayout = storage.getItem('pref:loginPageLayout');
        if (!savedLoginPageLayout) {
            const legacy = storage.getItem('pref:modernLoginPage') || storage.getItem('litefin:layout');
            // Hardware with c26 quirks (Chrome <32 / Tizen 2.4 ancient WebKit) defaults to classic login layout.
            savedLoginPageLayout = legacy === 'false' ? 'classic' : 'modern';
        }

        /*
         * ---------------------------------------------------------------------
         * SIDEBAR LAYOUT CONFIGURATION & DEFAULT SELECTION
         * ---------------------------------------------------------------------
         * Load saved sidebar navigation layout preference from persistent storage.
         * All hardware tiers (modern, legacy, and ultra-legacy) default
         * to 'modern-collapsed' for a sleek, responsive, and unified navigation
         * experience across all targets, while users remain free to choose any
         * alternative layout mode (classic, floating buttons, etc.) in Settings.
         *
         * ---------------------------------------------------------------------
         */
        // Default sidebar navigation layout across all platforms and hardware tiers
        const defaultSidebarLayout = 'modern-collapsed';
        const savedSidebarLayout = storage.getItem('pref:sidebarLayoutMode') || defaultSidebarLayout;

        /*
         * Fallback chain for the saved theme color: user-picked color, then
         * the global default.
         */
        const savedThemeColor = storage.getItem('litefin:themeColor') || this._themeColor;
        const savedUiFont = storage.getItem('litefin:uiFont') || 'default';
        const savedRoundedCorners = storage.getItem('litefin:roundedCorners') !== 'false';
        const savedTextScale = parseFloat(storage.getItem('litefin:textScale') || '1.0');

        // Low VRAM mode defaults to enabled on c26 / ancient Chrome to avoid heavy GPU animations;
        // otherwise defaults to false unless explicitly enabled in storage.
        const savedLowVramPref = storage.getItem('litefin:lowVramMode');
        const savedLowVram = savedLowVramPref === 'true';
        const savedDisableScaling = storage.getItem('litefin:disableCardScaling') === 'true';
        /*
         * Retrieve user preference for loading indicator animation aesthetic.
         * Default is 'ring' (Rotating Ring) — the most CPU/GPU-efficient option.
         */
        const savedLoaderStyle = storage.getItem('litefin:loaderStyle') || 'ring';
        // Global BlurHash defaults to disabled on c26 / ancient Chrome to save CPU/canvas overhead;
        // otherwise defaults to enabled (disableBlurhash = false) unless explicitly turned off.
        const savedDisableBlurhashPref = storage.getItem('litefin:disableBlurhash');
        const savedDisableBlurhash = savedDisableBlurhashPref === 'true';
        /*
         * Disable BlurHash in Library preference.
         * Default is true (enabled toggle = disabled blurhash in library grids)
         * to eliminate DCT canvas decoding overhead during fast scrolling on low-power TV processors.
         * Only evaluates to false if explicitly saved as 'false'.
         */
        const savedDisableLibraryBlurhash = storage.getItem('pref:disableLibraryBlurhash') !== 'false';
        const savedOnlyBlurHashBackdrop = storage.getItem('litefin:onlyBlurHashBackdrop') === 'true';
        const savedLightMusicPlayer = storage.getItem('pref:lightMusicPlayer') === 'true';
        const savedBadgeStyle = storage.getItem('litefin:badgeStyle') || 'auto';
        const savedCardLabelScale = parseFloat(storage.getItem('pref:cardLabelScale') || '1.0');
        /*
         * Load saved interface display scale preference.
         * Defaults to 'auto', which dynamically scales non-TV and browser viewports to 1080p canvas proportions.
         */
        const savedDisplayScale = storage.getItem('pref:displayScale') || 'auto';

        // Load user preferred button customization style
        const savedButtonStyle = storage.getItem('litefin:buttonStyle') || 'theme-default';
        const savedHideUnfocusedBorders = storage.getItem('litefin:hideUnfocusedBorders') === 'true';
        const savedFocusBorderStyle = storage.getItem('litefin:focusBorderStyle') || 'hidden';
        const savedHoverBorderStyle = storage.getItem('litefin:hoverBorderStyle') || 'white';
        const savedSidebarUnselectedColor = storage.getItem('litefin:sidebarUnselectedColor') || 'grey';
        const savedSidebarSelectedColor = storage.getItem('litefin:sidebarSelectedColor') || 'white';
        const savedSidebarLogoColor = storage.getItem('litefin:sidebarLogoColor') || 'icon-colors';
        const savedSidebarIconShadows =
            storage.getItem('litefin:sidebarIconShadows') === 'true' ||
            storage.getItem('pref:sidebarIconShadows') === 'true' ||
            storage.getItem('litefin:sidebarIconShadows') === 'shadow' ||
            storage.getItem('pref:sidebarIconShadows') === 'shadow';
        const savedOsdButtonStyle = storage.getItem('litefin:osdButtonStyle') || 'follow-global';
        const savedOsdFocusBorderStyle = storage.getItem('litefin:osdFocusBorderStyle') || 'follow-global';
        const savedOsdUnfocusedButtonStyle = storage.getItem('litefin:osdUnfocusedButtonStyle') || 'icon-only';
        const savedOsdSeekBarThumbColor = storage.getItem('litefin:osdSeekBarThumbColor') || 'white';
        const savedOsdSeekBarProgressColor = storage.getItem('litefin:osdSeekBarProgressColor') || 'theme-accent';
        const savedHeroVignette = storage.getItem('pref:heroCarouselVignette') || '70';

        this.setMediaRowsLayout(savedMediaRowsLayout, false);
        this.setLoginPageLayout(savedLoginPageLayout, false);
        // Initialize sidebar layout without triggering duplicate persistence
        // Load user-selected alphabet quick-jump position ('top' or 'right')
        const savedAlphaPickerPosition = storage.getItem('pref:alphaPickerPosition') || 'top';

        this.setSidebarLayout(savedSidebarLayout, false);
        // Initialize alphabet selector position without re-persisting
        this.setAlphaPickerPosition(savedAlphaPickerPosition, false);
        document.documentElement.setAttribute('data-theme-mode', 'black');
        this.setThemeColor(savedThemeColor, false);
        this.setUiFont(savedUiFont, false);
        this.setRoundedCorners(savedRoundedCorners, false);
        this.setTextScale(savedTextScale, false);
        this.setCardLabelScale(savedCardLabelScale, false);
        // Apply saved display scale factor immediately without duplicate persistence write
        this.setDisplayScale(savedDisplayScale, false);

        this.setLowVramMode(savedLowVram, false);
        this.setDisableCardScaling(savedDisableScaling, false);

        // Apply loading indicator style and sync legacy simple loader flag
        this.setLoaderStyle(savedLoaderStyle, false);
        this.setDisableBlurhash(savedDisableBlurhash, false);
        // Apply saved disable library blurhash state to DOM attributes and runtime tracking
        this.setDisableLibraryBlurhash(savedDisableLibraryBlurhash, false);
        this.setOnlyBlurHashBackdrop(savedOnlyBlurHashBackdrop, false);
        this.setLightMusicPlayer(savedLightMusicPlayer, false);
        this.setBadgeStyle(savedBadgeStyle, false);

        // Initial setup for the button styling scheme
        this.setButtonStyle(savedButtonStyle, false);
        this.setHideUnfocusedBorders(savedHideUnfocusedBorders, false);
        this.setFocusBorderStyle(savedFocusBorderStyle, false);
        this.setHoverBorderStyle(savedHoverBorderStyle, false);
        this.setSidebarUnselectedColor(savedSidebarUnselectedColor, false);
        this.setSidebarSelectedColor(savedSidebarSelectedColor, false);
        this.setSidebarLogoColor(savedSidebarLogoColor, false);
        this.setSidebarIconShadows(savedSidebarIconShadows, false);
        this.setOsdButtonStyle(savedOsdButtonStyle, false);
        this.setOsdFocusBorderStyle(savedOsdFocusBorderStyle, false);
        this.setOsdUnfocusedButtonStyle(savedOsdUnfocusedButtonStyle, false);
        this.setOsdSeekBarThumbColor(savedOsdSeekBarThumbColor, false);
        this.setOsdSeekBarProgressColor(savedOsdSeekBarProgressColor, false);
        this.setHeroVignette(savedHeroVignette, false);

        // Load saved card label style and stamp it on the root HTML element
        const savedCardLabelStyle = storage.getItem('pref:cardLabelStyle') || 'default';
        this.setCardLabelStyle(savedCardLabelStyle, false);

        // Load saved card label alignment and stamp it on the root HTML element
        // Alignment defaults to 'start' now for cleaner card typography alignment.
        const savedCardLabelAlign = storage.getItem('pref:cardLabelAlign') || 'start';
        this.setCardLabelAlign(savedCardLabelAlign, false);

        /*
         * Setup dynamic resize & orientation change observers for display scaling.
         * Recalculates viewport zoom factor whenever the window is resized or rotated
         * to preserve layout proportions and responsive mobile UI across desktop, web, and mobile.
         */
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            const handleViewportChange = () => {
                this._applyDisplayScale();
            };
            window.addEventListener('resize', handleViewportChange, { passive: true });
            window.addEventListener('orientationchange', handleViewportChange, { passive: true });
            if (window.screen?.orientation?.addEventListener) {
                window.screen.orientation.addEventListener('change', handleViewportChange);
            }
        }

        /*
         * ====================================================================
         * SETTINGS RESTORATION COMPLETION
         * ====================================================================
         * Mark settings as loaded on both the documentElement and body.
         * This unblocks the startup splash loading spinner, ensuring it only
         * becomes visible once the user's chosen animation style (e.g., ring,
         * orbit, dots) and active theme tokens have taken effect.
         * ====================================================================
         */
        if (typeof document !== 'undefined' && document.documentElement) {
            document.documentElement.setAttribute('data-settings-loaded', 'true');
            if (document.body) {
                document.body.classList.add('settings-loaded');
            }
        }

        log.info(`Initialized: layout="${this._layout}", color="${this._themeColor}", font="${this._uiFont}"`);
    }

    /**
     * Set the current layout (compatibility wrapper)
     */
    setLayout(layout, save = true) {
        if (layout !== LAYOUT.CLASSIC && layout !== LAYOUT.MODERN) {
            log.warn(`Invalid layout "${layout}"`);
            return;
        }

        const oldLayout = this._mediaRowsLayout;
        this._layout = layout;

        this.setMediaRowsLayout(layout, save);
        this.setLoginPageLayout(layout, save);

        if (oldLayout !== layout) {
            log.info(`Layout changed from "${oldLayout}" to "${layout}"`);
            eventBus.emit('layout:changed', { layout, previousLayout: oldLayout });
        }
    }

    /**
     * Get the current layout (compatibility wrapper)
     */
    getLayout() {
        return this._mediaRowsLayout;
    }

    getMediaRowsLayout() {
        return this._mediaRowsLayout;
    }

    /**
     * Resolve whether the Home Hero Carousel is enabled.
     * Defaults to false on c26 / ancient Chrome (<32) to avoid heavy hero artwork
     * and animation overhead; defaults to true on all other platforms.
     *
     * @returns {boolean}
     */
    isHeroCarouselEnabled() {
        const saved = storage.getItem('pref:heroCarousel');
        // Honor explicit user choice when present; otherwise disable on c26 hardware
        return saved !== null ? saved !== 'false' : true;
    }

    setMediaRowsLayout(layout, save = true) {
        this._mediaRowsLayout = layout;
        document.documentElement.setAttribute('data-layout-media-rows', layout);
        /*
         * Stamp the coarse disjoint "family" attributes used by CSS variant
         * guards (identical specificity to the variant guards they replace):
         *   family  = {modern, expanded, modern-posters, expanding} (non-classic)
         *   cards   = {modern, modern-posters}
         *   wide    = {expanded, expanding}
         *   posters = {modern-posters, expanding}
         * Removed outside the respective family so no rule can over-match.
         */
        const rootEl = document.documentElement;
        rootEl.setAttribute('data-media-rows-family', layout === 'classic' ? 'classic' : 'modern');
        const stampIf = (cond, attr) => {
            if (cond) rootEl.setAttribute(attr, 'modern');
            else rootEl.removeAttribute(attr);
        };
        stampIf(layout === 'modern' || layout === 'modern-posters', 'data-media-rows-cards');
        stampIf(layout === 'expanded' || layout === 'expanding', 'data-media-rows-wide');
        stampIf(layout === 'modern-posters' || layout === 'expanding', 'data-media-rows-posters');
        state.set('app:layout', layout, true);
        if (save) {
            storage.setItem('pref:mediaRowsLayout', layout);
        }
        // Update badge style dynamically if set to auto
        // Both 'modern' (expanding), 'expanded' (static widescreen), and 'modern-posters' media rows utilize
        // dark translucent card backgrounds and bottom overlay labels, requiring the dark badge style.
        if (this._badgeStyle === 'auto') {
            const resolvedStyle =
                layout === 'modern' || layout === 'expanded' || layout === 'modern-posters' || layout === 'expanding'
                    ? 'dark'
                    : 'tinted';
            document.documentElement.setAttribute('data-badge-style', resolvedStyle);
        }
        CardRenderer.clearCache();
        // Modern row variants are styled by the lazy modern layer chunk
        this.ensureModernStyles();
        eventBus.emit('mediaRowsLayout:changed', { layout });
    }

    getLoginPageLayout() {
        return this._loginPageLayout;
    }

    setLoginPageLayout(layout, save = true) {
        this._loginPageLayout = layout;
        document.documentElement.setAttribute('data-layout-login', layout);
        if (save) {
            storage.setItem('pref:loginPageLayout', layout);
        }
        // Modern login variants are styled by the lazy modern layer chunk
        this.ensureModernStyles();
        eventBus.emit('loginPageLayout:changed', { layout });
    }

    /**
     * Get Alphabet Selector Position preference.
     * Indicates whether the library quick-jump index renders horizontally
     * in the header or vertically on the right edge.
     *
     * @returns {string} 'top' or 'right'
     * @public
     */
    getAlphaPickerPosition() {
        return this._alphaPickerPosition;
    }

    /**
     * Set Alphabet Selector Position preference.
     * Updates root HTML attribute and state to toggle between top horizontal
     * and right vertical layouts.
     *
     * @param {string} position - 'top' or 'right'
     * @param {boolean} [save=true] - Whether to persist to storage
     * @public
     */
    setAlphaPickerPosition(position, save = true) {
        // Enforce valid setting values with fallback to default 'top'
        const validPosition = position === 'right' ? 'right' : 'top';
        this._alphaPickerPosition = validPosition;

        // Apply attribute on root html element for instant global CSS styling
        document.documentElement.setAttribute('data-alpha-picker-position', validPosition);

        // Update state manager for reactive components
        state.set('pref:alphaPickerPosition', validPosition, true);

        // Persist preference to local storage when requested
        if (save) {
            storage.setItem('pref:alphaPickerPosition', validPosition);
        }

        // Broadcast change event for active views like LibraryPage
        log.info(`Alphabet Selector Position set to: ${validPosition}`);
        eventBus.emit('alphaPickerPosition:changed', { position: validPosition });
    }

    /**
     * Retrieve the configured global default library view mode.
     * When no individual library preference exists, libraries default
     * to this presentation style (e.g. 'poster', 'small-poster', 'thumb', 'banner', 'list').
     *
     * @returns {string} The active default view mode identifier.
     * @public
     */
    getDefaultLibraryViewMode() {
        // Supported layout view modes in Litefin
        const validModes = ['poster', 'small-poster', 'thumb', 'banner', 'list'];

        // Retrieve stored user preference with fallback to standard 'poster'
        const saved = storage.getItem('pref:defaultLibraryViewMode');
        return validModes.includes(saved) ? saved : 'poster';
    }

    /**
     * Persist the user-selected global default library view mode.
     * Updates reactive app state and emits change events across EventBus.
     *
     * @param {string} mode - Selected view mode ('poster', 'small-poster', 'thumb', etc.)
     * @param {boolean} [save=true] - Whether to write the value to persistent storage
     * @public
     */
    setDefaultLibraryViewMode(mode, save = true) {
        // Validate against known layout identifiers
        const validModes = ['poster', 'small-poster', 'thumb', 'banner', 'list'];
        const targetMode = validModes.includes(mode) ? mode : 'poster';

        // Persist preference to local storage when requested
        if (save) {
            storage.setItem('pref:defaultLibraryViewMode', targetMode);
        }

        // Update state manager for real-time reactivity
        state.set('pref:defaultLibraryViewMode', targetMode, true);

        // Notify active subscribers and listeners
        log.info(`Default library view mode updated to: ${targetMode}`);
        eventBus.emit('pref:defaultLibraryViewMode:changed', targetMode);
    }

    /**
     * Retrieve the configured default column count (items per row) for a specific view mode.
     *
     * @param {string} [mode] - Layout mode to inspect (defaults to current default view mode)
     * @returns {number} Default number of grid columns for the mode
     * @public
     */
    getDefaultLibraryGridColumns(mode) {
        // Resolve target view mode
        const effectiveMode = mode || this.getDefaultLibraryViewMode();

        // Standard column options map matching LibraryPage capabilities
        const colOptionsMap = {
            poster: [4, 5, 6, 7],
            'small-poster': [8, 9, 10, 12],
            thumb: [3, 4, 5, 6],
            banner: [2, 3, 4, 5],
            list: [1]
        };

        // Check if mode has custom default columns configured
        const savedModeCols = parseInt(storage.getItem(`pref:defaultLibraryGridColumns:${effectiveMode}`), 10);
        const validOpts = colOptionsMap[effectiveMode] || [];
        if (validOpts.includes(savedModeCols)) {
            return savedModeCols;
        }

        // Check generic setting fallback if matching default view mode
        const genericCols = parseInt(storage.getItem('pref:defaultLibraryGridColumns'), 10);
        if (validOpts.includes(genericCols)) {
            return genericCols;
        }

        // Fall back to Litefin standard defaults per mode
        switch (effectiveMode) {
            case 'small-poster':
                return 9;
            case 'thumb':
                return 4;
            case 'banner':
                return 3;
            case 'list':
                return 1;
            case 'poster':
            default:
                return 7;
        }
    }

    /**
     * Persist user-selected default column count for a view mode.
     *
     * @param {number|string} columns - Desired column count
     * @param {string} [mode] - Mode identifier to save for (defaults to current default mode)
     * @param {boolean} [save=true] - Whether to persist to storage
     * @public
     */
    setDefaultLibraryGridColumns(columns, mode, save = true) {
        // Normalize column count to integer
        const count = parseInt(columns, 10);
        if (isNaN(count)) return;

        // Resolve mode
        const effectiveMode = mode || this.getDefaultLibraryViewMode();

        // Write to storage keys
        if (save) {
            storage.setItem(`pref:defaultLibraryGridColumns:${effectiveMode}`, count);
            storage.setItem('pref:defaultLibraryGridColumns', count);
        }

        // Emit change event
        log.info(`Default columns for ${effectiveMode} updated to: ${count}`);
        eventBus.emit('pref:defaultLibraryGridColumns:changed', { mode: effectiveMode, columns: count });
    }

    /**
     * Returns the currently active sidebar navigation layout mode.
     * @returns {string} The active sidebar layout identifier (e.g. 'classic').
     */
    getSidebarLayout() {
        return this._sidebarLayout;
    }

    /**
     * Sets and activates the sidebar layout mode across the entire UI.
     * Stamped onto <html> as data-layout-sidebar to power layout-scoped styling.
     *
     * @param {string} layout - The target sidebar layout identifier ('classic', 'modern', etc.)
     * @param {boolean} [save=true] - Whether to persist this preference in storage
     */
    setSidebarLayout(layout, save = true) {
        // Record new layout state in memory
        this._sidebarLayout = layout;

        // Stamp root element attribute for pure CSS layout branching
        document.documentElement.setAttribute('data-layout-sidebar', layout);

        /*
         * Stamp the coarse disjoint "family" attributes used by CSS variant
         * guards. These duplicate an entire variant UNION in one short selector
         * (html[data-sidebar-family="modern"] == the union of the
         * modern / modern-collapsed / floating-buttons / floating-island
         * guards) with identical specificity. Classic keeps outputting
         * 'classic' so partial guards such as ^="modern" stay unambiguous.
         * 'expandable' = {modern, modern-collapsed}, 'floating' = the two
         * floating modes; absent (removed) outside the family.
         */
        const rootEl = document.documentElement;
        rootEl.setAttribute('data-sidebar-family', layout === 'classic' ? 'classic' : 'modern');
        if (layout === 'modern' || layout === 'modern-collapsed') {
            rootEl.setAttribute('data-sidebar-expandable', 'modern');
        } else {
            rootEl.removeAttribute('data-sidebar-expandable');
        }
        if (layout === 'floating-buttons' || layout === 'floating-island') {
            rootEl.setAttribute('data-sidebar-floating', 'modern');
        } else {
            rootEl.removeAttribute('data-sidebar-floating');
        }

        // Persist preference to storage if enabled
        if (save) {
            storage.setItem('pref:sidebarLayoutMode', layout);
        }

        // Modern sidebar variants are styled by the lazy modern layer chunk
        this.ensureModernStyles();

        // Notify navigation components of layout modification
        eventBus.emit('sidebarLayout:changed', { layout });
    }

    /**
     * Checks if the sidebar is currently configured with the classic layout.
     *
     * @returns {boolean} True if sidebar layout is 'classic'.
     */
    isClassicSidebarLayout() {
        return this._sidebarLayout === 'classic';
    }

    /**
     * Checks if the sidebar is currently configured with the modern-collapsed, floating-buttons, or floating-island layout.
     * In these modes, the sidebar never expands its rail and displays tooltips on focus.
     * @returns {boolean} True if sidebar layout is collapsed/floating mode.
     */
    isModernCollapsedSidebarLayout() {
        return (
            this._sidebarLayout === 'modern-collapsed' ||
            this._sidebarLayout === 'floating-buttons' ||
            this._sidebarLayout === 'floating-island'
        );
    }

    /**
     * Checks if the sidebar is currently configured with the floating-buttons layout.
     * In this mode, each sidebar button renders as an individual floating island.
     * @returns {boolean} True if sidebar layout is 'floating-buttons'.
     */
    isFloatingButtonsSidebarLayout() {
        return this._sidebarLayout === 'floating-buttons';
    }

    /**
     * Checks if the sidebar is currently configured with the floating-island layout.
     * In this mode, middle buttons are grouped inside one continuous floating island capsule.
     * @returns {boolean} True if sidebar layout is 'floating-island'.
     */
    isFloatingIslandSidebarLayout() {
        return this._sidebarLayout === 'floating-island';
    }

    /**
     * Ensure the modern interface layer stylesheet is loaded.
     *
     * The six modern/*.css layers (~204KB source) are attribute-gated by three
     * independent layout dimensions (sidebar family, media-rows family, login
     * page layout). When every dimension is 'classic' the rules could never
     * match, so the chunk is not fetched at all; otherwise it loads once as an
     * async CSS chunk instead of riding the boot bundle. Classic->modern
     * runtime switches trigger the fetch; the styles stay resident after.
     * @returns {Promise<void>|undefined}
     */
    ensureModernStyles() {
        const needsModern =
            this._sidebarLayout !== 'classic' ||
            this._mediaRowsLayout !== 'classic' ||
            this._loginPageLayout !== 'classic';

        if (!needsModern) return undefined;

        if (!this._modernStylesPromise) {
            this._modernStylesPromise = import(/* webpackChunkName: "modern-css" */ '../styles/modern/bundle.css')
                .then(() => {
                    log.debug('Modern interface styles loaded');
                })
                .catch((err) => {
                    // Allow retry on a later layout change
                    this._modernStylesPromise = null;
                    log.warn('Modern styles chunk failed:', err);
                });
        }

        return this._modernStylesPromise;
    }

    /**
     * Set the Theme Color
     * @param {string} color Hex color string
     * @param {boolean} [save=true]
     */
    setThemeColor(color, save = true) {
        if (!color.startsWith('#')) {
            log.warn(`Invalid hex color "${color}"`);
            return;
        }

        const oldColor = this._themeColor;
        this._themeColor = color;

        // Apply dynamic styles
        this._applyDynamicTheme();

        state.set('app:themeColor', color, true);

        if (save) {
            storage.setItem('litefin:themeColor', color);
        }

        if (oldColor !== color) {
            log.info(`Theme color changed to "${color}"`);
            eventBus.emit('themeColor:changed', { color, previousColor: oldColor });
        }
    }

    _applyDynamicTheme() {
        const effectiveColor = this._themeColor;

        const accents = themeUtils.getAccentVariants(effectiveColor);
        const contrastColor = themeUtils.getContrastColor(effectiveColor);
        const contrastRgb = themeUtils.hexToRgb(contrastColor);
        const contrastRgbStr = contrastRgb ? `${contrastRgb.r}, ${contrastRgb.g}, ${contrastRgb.b}` : '255, 255, 255';

        // Focus Indicator Logic:
        // If the accent color is "bright" (Luminance > 0.4), the calculated contrast color
        // (normally for text) is very dark. Since most themes are dark, a dark focus border
        // would be invisible. We use a soft light variant for focus borders in these cases.
        const isBrightAccent = themeUtils.isBright(effectiveColor);
        const focusBorderColor = isBrightAccent ? themeUtils.getSoftLight(effectiveColor) : contrastColor;

        // Remove any inline flash-prevention variables injected by index.html
        // so that our dynamic stylesheet (which has lower specificity than inline style)
        // can successfully cascade and take full control.
        const rootStyle = document.documentElement.style;
        rootStyle.removeProperty('--jf-accent');
        rootStyle.removeProperty('--jf-background');
        rootStyle.removeProperty('--jf-text-primary');
        rootStyle.removeProperty('--jf-text-secondary');

        // 1. Build style rules for native and polyfill consumption
        // Use html[data-theme-mode="..."] to ensure 0,1,1 specificity, which beats
        // lazily loaded :root chunks and regular [data-theme-mode] (0,1,0) rules.
        let dynamicCss = `html[data-theme-mode="black"] {
            --jf-accent: ${accents.accent};
            --jf-accent-rgb: ${accents.accentRgb};
            --jf-accent-dark-rgb: ${accents.accentDarkRgb};
            --jf-accent-hover: ${accents.accentHover};
            --jf-accent-active: ${accents.accentActive};
            --jf-accent-light: ${accents.accentLight};
            --jf-accent-content-color: ${contrastColor};
            --jf-accent-content-color-rgb: ${contrastRgbStr};
            --jf-primary-btn-color: ${contrastColor};
            --jf-primary-btn-color-rgb: ${contrastRgbStr};
            --jf-switch-handle: ${contrastColor};
            --jf-action-btn-active-border: ${focusBorderColor};
            --jf-button-border-focus: ${focusBorderColor};
            --jf-focus-border-color: ${accents.accent};`;

        // Botões, campos, textos e fundos do visual único (preto)
        dynamicCss += `
            --jf-button-bg: #222222;
            --jf-button-hover: #2a2a2a;
            --jf-input-bg: #181818;
            --jf-input-border: #222222;
            --jf-error: #f44336;

            --jf-text-primary: #f4f4f2;
            --jf-text-secondary: #c2c2bf;
            --jf-text-tertiary: #92928f;
            --text-primary: var(--jf-text-primary);
            --text-secondary: var(--jf-text-secondary);
            --text-muted: var(--jf-text-secondary);

            --jf-background: #0f0f10;
            --jf-background-rgb: 15, 15, 16;
            --jf-background-alt: #0f0f10;
            --sidebar-bg: #0f0f10;
            --jf-surface: #161618;
            --jf-card-bg: #1a1a1c;
            --jf-card-bg-hover: #232326;
            --jf-divider: rgba(255, 255, 255, 0.17);
            --jf-navbar-bg: #0f0f10;`;

        dynamicCss += `\n        }`;

        // Create or update the dynamic style element
        if (!this._dynamicStyleEl) {
            this._dynamicStyleEl = document.createElement('style');
            this._dynamicStyleEl.id = 'litefin-dynamic-theme-vars';
            document.head.appendChild(this._dynamicStyleEl);
        }
        this._dynamicStyleEl.textContent = dynamicCss;

        // Sync Debug Overlay colors
        if (debugOverlay) {
            debugOverlay.refreshTheme();
        }
    }

    /**
     * Get current theme color
     */
    getThemeColor() {
        return this._themeColor;
    }

    // Font and Rounded Corners helpers (Existing logic maintained)
    getUiFont() {
        return this._uiFont;
    }
    setUiFont(font, save = true) {
        this._uiFont = font;
        if (font && font !== 'default') document.documentElement.setAttribute('data-ui-font', font);
        else document.documentElement.removeAttribute('data-ui-font');
        if (save) {
            storage.setItem('litefin:uiFont', font);
            storage.flush();
        }

        // Load the fallback font dynamically if selected
        document.documentElement.style.removeProperty('--ui-fallback-font-family');
        if (isFallbackFont(font)) {
            document.documentElement.style.setProperty('--ui-fallback-font-family', `"${getFallbackFontFamily(font)}"`);
            if (state.get('user:authenticated')) {
                import('../utils/FontLoader.js').then((module) => {
                    module.default.loadFont(font);
                });
            }
        }
    }

    getRoundedCorners() {
        return this._roundedCorners;
    }
    setRoundedCorners(enabled, save = true) {
        this._roundedCorners = enabled;
        document.documentElement.setAttribute('data-rounded-corners', enabled ? 'true' : 'false');
        if (save) storage.setItem('litefin:roundedCorners', enabled ? 'true' : 'false');
        eventBus.emit('roundedCorners:changed', { enabled });
    }

    getBadgeStyle() {
        return this._badgeStyle;
    }
    setBadgeStyle(style, save = true) {
        this._badgeStyle = style;
        let resolvedStyle = style;
        if (style === 'auto') {
            resolvedStyle = this._layout === 'modern' ? 'dark' : 'tinted';
        }
        document.documentElement.setAttribute('data-badge-style', resolvedStyle);
        if (save) storage.setItem('litefin:badgeStyle', style);
        log.info(`Badge style set to: ${style} (resolved: ${resolvedStyle})`);
        eventBus.emit('badgeStyle:changed', { style, resolvedStyle });
    }

    /**
    /**
     * ========================================================================
     * Global Typography & Text Scaling Engine
     * ========================================================================
     * Adjusts the foundational root font sizing and propagates the scale factor
     * across all adaptive stylesheets via the `--litefin-text-scale` CSS variable.
     *
     * In standard desktop/TV viewport profiles, scaling the document root font size
     * dynamically recalculates all relative rem-based layout tokens.
     * In mobile portrait and landscape viewports, stylesheets consume the
     * `--litefin-text-scale` variable within calc() expressions to maintain calibrated
     * touch proportions and legibility without hardcoded layout breakage.
     *
     * @param {number} scale Multiplier for base typography (e.g. 1.2 for 120%)
     * @param {boolean} [save=true] Whether to persist the scale preference
     * ========================================================================
     */
    setTextScale(scale, save = true) {
        // Update internal text scale tracker
        this._textScale = scale;

        // Propagate custom CSS property to document root so all responsive rules
        // and platform-specific stylesheets (including Android mobile & TV) can scale typography
        document.documentElement.style.setProperty('--litefin-text-scale', String(scale));

        // Calculate and apply base font size directly to root element with priority flag.
        // Standard base is 16px. Scaling this scales all 'rem' units across the UI canvas.
        const pixelSize = 16 * scale;
        document.documentElement.style.setProperty('font-size', `${pixelSize}px`, 'important');

        // Persist preference to local storage when requested
        if (save) {
            storage.setItem('litefin:textScale', scale.toString());
        }

        // Emit change event to allow listening components to update if necessary
        log.info(`Text scale updated: ${scale} (${pixelSize}px)`);
        eventBus.emit('textScale:changed', { scale });
    }

    getTextScale() {
        return this._textScale;
    }

    setCardLabelScale(scale, save = true) {
        this._cardLabelScale = scale;
        document.documentElement.style.setProperty('--card-title-font-scale', scale.toString());
        if (save) {
            storage.setItem('pref:cardLabelScale', scale.toString());
        }
        eventBus.emit('cardLabelScale:changed', { scale });
    }

    getCardLabelScale() {
        return this._cardLabelScale;
    }

    /**
     * ========================================================================
     * Card Typography Alignment Engine
     * ========================================================================
     * Updates card label alignment on document root and persists preference.
     * Stamps 'data-card-label-align' onto the document root element, enabling
     * CSS-based alignment for titles and subtitles across all media card layouts.
     *
     * @param {string} align - Alignment value ('start', 'center', or 'end')
     * @param {boolean} [save=true] - Whether to persist to persistent storage
     */
    setCardLabelAlign(align, save = true) {
        // Fall back to clean 'start' alignment when no valid string is supplied
        const normalized = align || 'start';
        this._cardLabelAlign = normalized;

        // Apply attribute to document root for immediate CSS rule matching
        document.documentElement.setAttribute('data-card-label-align', normalized);

        // Persist setting to local preferences if requested
        if (save) {
            storage.setItem('pref:cardLabelAlign', normalized);
        }

        // Notify active grid views and observers of alignment adjustment
        eventBus.emit('cardLabelAlign:changed', { align: normalized });
    }

    /**
     * Retrieves currently configured card label alignment mode.
     * @returns {string} 'start', 'center', or 'end'
     */
    getCardLabelAlign() {
        return this._cardLabelAlign;
    }

    /**
     * ========================================================================
     * Card Label Display Style Controller
     * ========================================================================
     * Controls whether titles and subtitles are rendered, hidden, or clamped.
     * Stamps 'data-card-label-style' onto the root element and purges the
     * synchronous HTML markup cache to force fresh card generation.
     *
     * @param {string} style - Display mode ('default', 'titleOnly', 'titleOnly2Lines', 'hidden')
     * @param {boolean} [save=true] - Whether to persist to persistent storage
     */
    setCardLabelStyle(style, save = true) {
        // Default to standard dual-line metadata view
        const normalized = style || 'default';
        this._cardLabelStyle = normalized;

        // Apply attribute to document root for structural stylesheet overrides
        document.documentElement.setAttribute('data-card-label-style', normalized);

        // Persist mode to local storage
        if (save) {
            storage.setItem('pref:cardLabelStyle', normalized);
        }

        // Clear card template cache so new card renders adapt immediately
        CardRenderer.clearCache();

        // Broadcast change event across application message bus
        eventBus.emit('cardLabelStyle:changed', { style: normalized });
    }

    /**
     * Retrieves currently configured card label display style.
     * @returns {string}
     */
    getCardLabelStyle() {
        return this._cardLabelStyle;
    }

    /**
     * ========================================================================
     * Display Scaling Engine
     * ========================================================================
     * Manages global viewport zoom scaling across web, desktop, and TV targets.
     * Provides a hybrid mechanism:
     * - 'auto': Dynamically fits canvas to standard 1080p (1920x1080) dimensions,
     *   ensuring TV-grade proportions on smaller or desktop browser viewports.
     * - manual: Explicit zoom factor (e.g. 0.75, 0.8, 0.9, 1.0, 1.1).
     * ========================================================================
     */

    /**
     * Retrieves the configured display scale mode ('auto', '0.75', '0.8', etc.)
     * @returns {string} Configured display scale value
     */
    getDisplayScale() {
        return this._displayScale;
    }

    /**
     * Configures global interface display scaling and applies CSS zoom.
     * @param {string|number} scale - Scale factor or 'auto' for responsive 1080p fit
     * @param {boolean} [save=true] - Persist preference to persistent storage
     */
    setDisplayScale(scale, save = true) {
        this._displayScale = String(scale);

        if (save) {
            storage.setItem('pref:displayScale', this._displayScale);
        }

        this._applyDisplayScale();
        eventBus.emit('displayScale:changed', { scale: this._displayScale });
    }

    /**
     * ========================================================================
     * Display Scaling Engine (Unified Across Desktop, Mobile & TV)
     * ========================================================================
     * Computes and applies full-bleed CSS zoom scaling to the application canvas.
     * Supports:
     * 1. Mobile Portrait: 750px base design width scaled proportionally down to MIN_SCALE (0.15)
     *    and multiplied by the user's Display Scale option. Stamping data-litefin-portrait
     *    and data-litefin-scaled for mobile navigation and layout adaptations.
     * 2. Mobile Landscape: 1600px base design width scaled proportionally and multiplied
     *    by the user's Display Scale option.
     * 3. Desktop / Web Wide: Fits 1080p canvas with auto scale or user manual scale factor.
     * 4. Dedicated TV: 1:1 unscaled framebuffer by default or user manual scale factor.
     *
     * Counter-expands root and container bounds (--litefin-app-w and --litefin-app-h)
     * so that fixed and backdrop elements span 100% of the viewport with zero letterboxing.
     * @private
     */
    _applyDisplayScale() {
        if (typeof document === 'undefined' || typeof window === 'undefined') return;

        const root = document.documentElement;
        const appEl = document.getElementById('app');
        if (!root) return;

        // Resolve user display scale multiplier from settings ('auto' => 1.0, '0.8' => 0.8, etc.)
        const userMultiplier = this._displayScale === 'auto' ? 1.0 : parseFloat(this._displayScale) || 1.0;

        // Detect touch capability to stamp touch indicators across platforms
        const hasTouch =
            platformInfo.isMobile ||
            'ontouchstart' in window ||
            (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
        if (hasTouch) {
            root.setAttribute('data-litefin-touch', '1');
        }

        const winW = window.innerWidth || 1920;
        const winH = window.innerHeight || 1080;
        const isPortrait = winH > winW;
        const isNarrowViewport = winW <= 1000;
        const isMobileMode = platformInfo.isMobile || isPortrait || isNarrowViewport;

        const MIN_SCALE = 0.15;
        const MAX_SCALE = 2.0;

        if (isPortrait) {
            // ================================================================
            // 1. Mobile Portrait UI Scaling Mode
            // ================================================================
            // Stamp portrait marker attributes for mobile nav and vertical CSS layouts
            const hadPortrait = root.hasAttribute('data-litefin-portrait');
            root.setAttribute('data-litefin-portrait', '1');
            root.setAttribute('data-litefin-scaled', '1');
            if (!hadPortrait) {
                eventBus.emit('viewport:orientationChange', { isPortrait: true });
            }

            const PORTRAIT_DESIGN_WIDTH = 750;
            // Proportional base scale to fit 750px portrait layout into current window width
            const baseScale = Math.min(1.0, Math.max(MIN_SCALE, winW / PORTRAIT_DESIGN_WIDTH));
            // Apply user display scale multiplier from settings
            const finalScale = Math.min(
                MAX_SCALE,
                Math.max(MIN_SCALE, Math.round(baseScale * userMultiplier * 1000) / 1000)
            );

            // Compute counter-expanded virtual bounds for full-bleed mobile display
            const designW = `${Math.round(winW / finalScale)}px`;
            const designH = `${Math.round(winH / finalScale)}px`;

            root.style.setProperty('zoom', String(finalScale));
            root.setAttribute('data-display-scale', '1');
            root.style.setProperty('--litefin-app-w', designW);
            root.style.setProperty('--litefin-app-h', designH);

            if (appEl) {
                appEl.style.width = designW;
                appEl.style.height = designH;
            }

            log.debug(
                `Portrait scale applied: final=${finalScale.toFixed(3)} (base=${baseScale.toFixed(3)} x user=${userMultiplier}) [${winW}x${winH}]`
            );
            return;
        }

        // Viewport is landscape: remove portrait marker if previously set
        if (root.hasAttribute('data-litefin-portrait')) {
            root.removeAttribute('data-litefin-portrait');
            eventBus.emit('viewport:orientationChange', { isPortrait: false });
        }

        if (isMobileMode) {
            // ================================================================
            // 2. Mobile / Tablet Landscape UI Scaling Mode
            // ================================================================
            const LANDSCAPE_DESIGN_WIDTH = 1600;
            // Base scale to fit landscape mobile canvas into physical width
            const baseScale = Math.min(1.0, Math.max(MIN_SCALE, winW / LANDSCAPE_DESIGN_WIDTH));
            // Multiply by user display scale preference
            const finalScale = Math.min(
                MAX_SCALE,
                Math.max(MIN_SCALE, Math.round(baseScale * userMultiplier * 1000) / 1000)
            );

            if (finalScale >= 1.0 && this._displayScale === 'auto' && !platformInfo.isMobile) {
                // Wide landscape screen at 100% scale
                root.style.removeProperty('zoom');
                root.removeAttribute('data-litefin-scaled');
                root.removeAttribute('data-display-scale');
                root.style.removeProperty('--litefin-app-w');
                root.style.removeProperty('--litefin-app-h');
                if (appEl) {
                    appEl.style.removeProperty('width');
                    appEl.style.removeProperty('height');
                }
            } else {
                const designW = `${Math.round(winW / finalScale)}px`;
                const designH = `${Math.round(winH / finalScale)}px`;

                root.style.setProperty('zoom', String(finalScale));
                root.setAttribute('data-litefin-scaled', '1');
                root.setAttribute('data-display-scale', '1');
                root.style.setProperty('--litefin-app-w', designW);
                root.style.setProperty('--litefin-app-h', designH);

                if (appEl) {
                    appEl.style.width = designW;
                    appEl.style.height = designH;
                }
            }

            log.debug(
                `Landscape mobile scale applied: final=${finalScale.toFixed(3)} (base=${baseScale.toFixed(3)} x user=${userMultiplier}) [${winW}x${winH}]`
            );
            return;
        }

        // ====================================================================
        // 3. Desktop / Web Wide Layout Scaling Mode
        // ====================================================================
        root.removeAttribute('data-litefin-scaled');
        root.style.removeProperty('--litefin-app-w');
        root.style.removeProperty('--litefin-app-h');
        if (appEl) {
            appEl.style.removeProperty('width');
            appEl.style.removeProperty('height');
        }

        let desktopEffectiveScale = 1.0;
        if (this._displayScale === 'auto') {
            const widthScale = winW / 1920;
            const heightScale = winH / 1080;
            const autoScale = Math.min(widthScale, heightScale);
            desktopEffectiveScale = Math.min(1.0, Math.max(0.6, Math.round(autoScale * 100) / 100));
        } else {
            desktopEffectiveScale = userMultiplier;
        }

        if (Math.abs(desktopEffectiveScale - 1.0) < 0.02) {
            root.style.removeProperty('zoom');
            root.removeAttribute('data-display-scale');
        } else {
            root.style.setProperty('zoom', String(desktopEffectiveScale));
            root.setAttribute('data-display-scale', '1');
        }

        log.info(`Desktop display scale applied: mode=${this._displayScale}, effective=${desktopEffectiveScale}`);
    }

    /**
     * Get the active button style configuration
     * @returns {string} One of: 'theme-default', 'theme-inverted', 'monochrome-bw', 'monochrome-wb'
     */
    getButtonStyle() {
        return this._buttonStyle;
    }

    /**
     * Sets the active button style theme and updates HTML attributes immediately.
     * @param {string} style - Selected button style
     * @param {boolean} [save=true] - If true, persist value to localStorage
     */
    setButtonStyle(style, save = true) {
        // Validation check for allowed styles to avoid any UI/rendering inconsistencies
        if (
            ![
                'theme-default',
                'theme-inverted',
                'monochrome-bw',
                'monochrome-wb',
                'white-accent',
                'black-accent',
                'accent-white',
                'accent-black'
            ].includes(style)
        ) {
            log.warn(`Invalid button style type specified: "${style}"`);
            return;
        }

        this._buttonStyle = style;

        // Stamp style attribute on documentElement so CSS engines can adapt immediately
        document.documentElement.setAttribute('data-button-style', style);

        // Store preferred settings value
        if (save) {
            storage.setItem('litefin:buttonStyle', style);
        }

        log.info(`Button style configuration successfully updated to: ${style}`);

        // Notify any active UI observers that button style changed
        eventBus.emit('buttonStyle:changed', { style });
    }

    getHideUnfocusedBorders() {
        return this._hideUnfocusedBorders;
    }

    setHideUnfocusedBorders(hide, save = true) {
        this._hideUnfocusedBorders = hide;
        document.documentElement.setAttribute('data-hide-unfocused-borders', hide ? 'true' : 'false');
        if (save) {
            storage.setItem('litefin:hideUnfocusedBorders', hide ? 'true' : 'false');
        }
        log.info(`Hide unfocused borders updated: ${hide}`);
        eventBus.emit('hideUnfocusedBorders:changed', { hide });
    }

    getFocusBorderStyle() {
        return this._focusBorderStyle;
    }

    setFocusBorderStyle(style, save = true) {
        if (!['follow-theme', 'inverted', 'white', 'black', 'hidden'].includes(style)) {
            log.warn(`Invalid focus border style specified: "${style}"`);
            return;
        }
        this._focusBorderStyle = style;
        document.documentElement.setAttribute('data-focus-border-style', style);
        if (save) {
            storage.setItem('litefin:focusBorderStyle', style);
        }
        log.info(`Focus border style updated: ${style}`);
        eventBus.emit('focusBorderStyle:changed', { style });
    }

    getHoverBorderStyle() {
        return this._hoverBorderStyle;
    }

    setHoverBorderStyle(style, save = true) {
        if (!['follow-theme', 'inverted', 'white', 'black', 'hidden'].includes(style)) {
            log.warn(`Invalid hover border style specified: "${style}"`);
            return;
        }
        this._hoverBorderStyle = style;
        document.documentElement.setAttribute('data-hover-border-style', style);
        if (save) {
            storage.setItem('litefin:hoverBorderStyle', style);
        }
        log.info(`Hover border style updated: ${style}`);
        eventBus.emit('hoverBorderStyle:changed', { style });
    }

    getSidebarUnselectedColor() {
        return this._sidebarUnselectedColor;
    }

    setSidebarUnselectedColor(color, save = true) {
        if (!['grey', 'white', 'black', 'accent'].includes(color)) {
            log.warn(`Invalid sidebar unselected color specified: "${color}"`);
            return;
        }
        this._sidebarUnselectedColor = color;
        document.documentElement.setAttribute('data-sidebar-unselected-color', color);
        if (save) {
            storage.setItem('litefin:sidebarUnselectedColor', color);
        }
        log.info(`Sidebar unselected color updated: ${color}`);
        eventBus.emit('sidebarUnselectedColor:changed', { color });
    }

    getSidebarSelectedColor() {
        return this._sidebarSelectedColor;
    }

    setSidebarSelectedColor(color, save = true) {
        if (!['grey', 'white', 'black', 'accent'].includes(color)) {
            log.warn(`Invalid sidebar selected color specified: "${color}"`);
            return;
        }
        this._sidebarSelectedColor = color;
        document.documentElement.setAttribute('data-sidebar-selected-color', color);
        if (save) {
            storage.setItem('litefin:sidebarSelectedColor', color);
        }
        log.info(`Sidebar selected color updated: ${color}`);
        eventBus.emit('sidebarSelectedColor:changed', { color });
    }

    getSidebarLogoColor() {
        return this._sidebarLogoColor;
    }

    setSidebarLogoColor(color, save = true) {
        if (!['icon-colors', 'follow-theme', 'white', 'black'].includes(color)) {
            log.warn(`Invalid sidebar logo color specified: "${color}"`);
            return;
        }
        this._sidebarLogoColor = color;
        document.documentElement.setAttribute('data-sidebar-logo-color', color);
        if (save) {
            storage.setItem('litefin:sidebarLogoColor', color);
        }
        log.info(`Sidebar logo color updated: ${color}`);
        eventBus.emit('sidebarLogoColor:changed', { color });
    }

    /**
     * =========================================================================
     * SIDEBAR ICON SHADOWS CONFIGURATION
     * =========================================================================
     * Retrieves whether drop shadows are currently enabled for all icons
     * rendered inside the primary sidebar navigation container.
     *
     * @returns {boolean} True if icon shadows are enabled, false if flat.
     * =========================================================================
     */
    getSidebarIconShadows() {
        return Boolean(this._sidebarIconShadows);
    }

    /**
     * =========================================================================
     * Set Sidebar Icon Shadows
     * =========================================================================
     * Configures whether drop shadows should be displayed across all sidebar
     * icons including navigation buttons, brand header logo, back button capsule,
     * and user profile avatar.
     *
     * @param {boolean|string} enabled - Desired shadow state ('true'/'shadow'/boolean)
     * @param {boolean} [save=true] - Whether to persist choice to local storage
     * =========================================================================
     */
    setSidebarIconShadows(enabled, save = true) {
        // Resolve boolean state from boolean or string value
        const isEnabled = enabled === true || enabled === 'true' || enabled === 'shadow';
        this._sidebarIconShadows = isEnabled;

        // Apply attribute to root document element for reactive CSS rules
        document.documentElement.setAttribute('data-sidebar-icon-shadows', isEnabled ? 'true' : 'false');

        // Persist preference to persistent local storage when requested
        if (save) {
            storage.setItem('litefin:sidebarIconShadows', isEnabled ? 'true' : 'false');
            storage.setItem('pref:sidebarIconShadows', isEnabled ? 'true' : 'false');
            storage.flush();
        }

        log.info(`Sidebar icon shadows set to: ${isEnabled}`);

        // Broadcast notifications across event bus for live reactive components
        eventBus.emit('sidebarIconShadows:changed', { enabled: isEnabled });
        eventBus.emit('pref:sidebarIconShadows', isEnabled);
    }

    getOsdButtonStyle() {
        return this._osdButtonStyle;
    }

    setOsdButtonStyle(style, save = true) {
        if (
            ![
                'follow-global',
                'theme-default',
                'theme-inverted',
                'monochrome-bw',
                'monochrome-wb',
                'white-accent',
                'black-accent',
                'accent-white',
                'accent-black'
            ].includes(style)
        ) {
            log.warn(`Invalid OSD button style specified: "${style}"`);
            return;
        }
        this._osdButtonStyle = style;
        document.documentElement.setAttribute('data-osd-button-style', style);
        if (save) {
            storage.setItem('litefin:osdButtonStyle', style);
        }
        log.info(`OSD button style updated: ${style}`);
        eventBus.emit('osdButtonStyle:changed', { style });
    }

    getOsdFocusBorderStyle() {
        return this._osdFocusBorderStyle;
    }

    setOsdFocusBorderStyle(style, save = true) {
        if (!['follow-global', 'follow-theme', 'inverted', 'white', 'black', 'hidden'].includes(style)) {
            log.warn(`Invalid OSD focus border style specified: "${style}"`);
            return;
        }
        this._osdFocusBorderStyle = style;
        document.documentElement.setAttribute('data-osd-focus-border-style', style);
        if (save) {
            storage.setItem('litefin:osdFocusBorderStyle', style);
        }
        log.info(`OSD focus border style updated: ${style}`);
        eventBus.emit('osdFocusBorderStyle:changed', { style });
    }

    getOsdUnfocusedButtonStyle() {
        return this._osdUnfocusedButtonStyle;
    }

    setOsdUnfocusedButtonStyle(style, save = true) {
        if (!['icon-only', 'outline', 'semi-transparent'].includes(style)) {
            log.warn(`Invalid OSD unfocused button style specified: "${style}"`);
            return;
        }
        this._osdUnfocusedButtonStyle = style;
        document.documentElement.setAttribute('data-osd-unfocused-button-style', style);
        if (save) {
            storage.setItem('litefin:osdUnfocusedButtonStyle', style);
        }
        log.info(`OSD unfocused button style updated: ${style}`);
        eventBus.emit('osdUnfocusedButtonStyle:changed', { style });
    }

    /*
     * Retrieves the current customized color scheme of the OSD seek bar thumb.
     */
    getOsdSeekBarThumbColor() {
        return this._osdSeekBarThumbColor;
    }

    /*
     * Sets the customized color scheme of the OSD seek bar thumb.
     * Stamps documentElement with data-osd-thumb-color so that player-osd.css can adapt.
     */
    setOsdSeekBarThumbColor(color, save = true) {
        if (!['white', 'black', 'theme-accent', 'theme-inverted'].includes(color)) {
            log.warn(`Invalid OSD seek bar thumb color specified: "${color}"`);
            return;
        }
        this._osdSeekBarThumbColor = color;
        document.documentElement.setAttribute('data-osd-thumb-color', color);
        if (save) {
            storage.setItem('litefin:osdSeekBarThumbColor', color);
        }
        log.info(`OSD seek bar thumb color updated: ${color}`);
        eventBus.emit('osdSeekBarThumbColor:changed', { color });
    }

    /*
     * Retrieves the current customized color scheme of the OSD seek bar progress.
     */
    getOsdSeekBarProgressColor() {
        return this._osdSeekBarProgressColor;
    }

    /*
     * Sets the customized color scheme of the OSD seek bar progress.
     * Stamps documentElement with data-osd-progress-color so that player-osd.css can adapt.
     */
    setOsdSeekBarProgressColor(color, save = true) {
        if (!['white', 'black', 'theme-accent', 'theme-inverted'].includes(color)) {
            log.warn(`Invalid OSD seek bar progress color specified: "${color}"`);
            return;
        }
        this._osdSeekBarProgressColor = color;
        document.documentElement.setAttribute('data-osd-progress-color', color);
        if (save) {
            storage.setItem('litefin:osdSeekBarProgressColor', color);
        }
        log.info(`OSD seek bar progress color updated: ${color}`);
        eventBus.emit('osdSeekBarProgressColor:changed', { color });
    }

    /**
     * Enable or disable Low VRAM Mode
     * @param {boolean} enabled
     * @param {boolean} [save=true]
     */
    setLowVramMode(enabled, save = true) {
        this._lowVramMode = enabled;

        if (enabled) {
            document.documentElement.setAttribute('data-low-vram', 'true');
        } else {
            document.documentElement.removeAttribute('data-low-vram');
        }

        if (save) {
            storage.setItem('litefin:lowVramMode', enabled ? 'true' : 'false');
        }

        log.info(`Low VRAM Mode set to: ${enabled}`);
        eventBus.emit('lowVramMode:changed', { enabled });
    }

    getLowVramMode() {
        return this._lowVramMode;
    }

    /**
     * Enable or disable Card Scaling
     * @param {boolean} enabled
     * @param {boolean} [save=true]
     */
    setDisableCardScaling(enabled, save = true) {
        this._disableCardScaling = enabled;

        if (enabled) {
            document.documentElement.setAttribute('data-disable-card-scaling', 'true');
        } else {
            document.documentElement.removeAttribute('data-disable-card-scaling');
        }

        if (save) {
            storage.setItem('litefin:disableCardScaling', enabled ? 'true' : 'false');
        }

        log.info(`Disable Card Scaling set to: ${enabled}`);
        eventBus.emit('disableCardScaling:changed', { enabled });
    }

    getDisableCardScaling() {
        return this._disableCardScaling;
    }

    /**
     * Enable or disable Simple Loader (Legacy compatibility wrapper).
     * Maps boolean state to loader visual style ('ring' vs 'dots').
     *
     * @param {boolean} enabled
     * @param {boolean} [save=true]
     */
    setSimpleLoader(enabled, save = true) {
        // Delegate directly to setLoaderStyle to preserve single source of truth
        this.setLoaderStyle(enabled ? 'ring' : 'dots', save);
    }

    /**
     * Retrieve simple loader boolean status for legacy consumers.
     * @returns {boolean}
     */
    getSimpleLoader() {
        return this._loaderStyle === 'ring';
    }

    /**
     * Set loading indicator visual presentation style.
     *
     * @param {string} style - The identifier of the loader style ('dots' | 'ring')
     * @param {boolean} [save=true] - Whether to persist choice to storage
     */
    setLoaderStyle(style, save = true) {
        // Validate input against supported styles list with safe fallback to 'dots'
        // Supported styles:
        // - 'dots': Original dual pulsing dots
        // - 'ring': Minimal rotating circular track
        // - 'dual-ring': Concentric ring with accent outer arc
        // - 'orbit': Translucent ring with traveling accent satellite bead
        // - 'satellite': Inner accent ring with orbiting secondary ring
        // - 'triple-ring': Multi-tiered concentric counter-rotating ring arcs
        // - 'dotted-ring': Dual-tone alternating dashed/dotted spinning ring
        // - 'eclipse-sweep': Inset crescent shadow sweep animation
        // - 'sonar-ring': Rotating framed disc with opposing aperture arcs
        // - 'push-pulse': Concentric dual-phase pulsing spheres
        // - 'horizontal-dots': Trio of fading inline dots with wave progression
        // - 'pulsing-grid': Dynamic 4-point rotating and morphing quadrant grid
        const validStyle = [
            'dots',
            'ring',
            'dual-ring',
            'orbit',
            'satellite',
            'triple-ring',
            'dotted-ring',
            'eclipse-sweep',
            'sonar-ring',
            'push-pulse',
            'horizontal-dots',
            'pulsing-grid'
        ].includes(style)
            ? style
            : 'dots';
        this._loaderStyle = validStyle;

        // Stamp active loader style attribute onto root element for scoped CSS targeting
        document.documentElement.setAttribute('data-loader-style', validStyle);

        // Keep backwards compatibility with legacy simpleLoader attribute & internal state
        const isLegacyRing = validStyle === 'ring';
        this._simpleLoader = isLegacyRing;
        if (isLegacyRing) {
            document.documentElement.setAttribute('data-simple-loader', 'true');
        } else {
            document.documentElement.removeAttribute('data-simple-loader');
        }

        // Persist preferences if save is requested
        if (save) {
            storage.setItem('litefin:loaderStyle', validStyle);
            storage.setItem('litefin:simpleLoader', isLegacyRing ? 'true' : 'false');
        }

        log.info(`Loading indicator style set to: ${validStyle}`);

        // Broadcast change events to subscribers
        eventBus.emit('loaderStyle:changed', { style: validStyle });
        eventBus.emit('simpleLoader:changed', { enabled: isLegacyRing });
    }

    /**
     * Retrieve the current loading indicator visual style.
     * @returns {string}
     */
    getLoaderStyle() {
        return this._loaderStyle;
    }

    /**
     * Disable or enable BlurHash Placeholders
     * Toggles whether color-accurate blurred canvases are initialized on lazy media cards.
     *
     * @param {boolean} disabled - True to disable canvases; false to enable them.
     * @param {boolean} [save=true] - Persist the preference locally.
     * @public
     */
    setDisableBlurhash(disabled, save = true) {
        // Update local property tracking
        this._disableBlurhash = disabled;

        // Write the HTML attribute flag so that stylesheets and card rendering can adapt
        if (disabled) {
            document.documentElement.setAttribute('data-disable-blurhash', 'true');
        } else {
            document.documentElement.removeAttribute('data-disable-blurhash');
        }

        // Persist setting inside the StorageService database
        if (save) {
            storage.setItem('litefin:disableBlurhash', disabled ? 'true' : 'false');
        }

        // Dispatch status updates to observers and listeners
        log.info(`Disable BlurHash set to: ${disabled}`);
        eventBus.emit('disableBlurhash:changed', { disabled });
    }

    /**
     * Check if BlurHash placeholders are globally disabled.
     * Used by card renderers to determine element injection.
     *
     * @returns {boolean} True if disabled; false otherwise.
     * @public
     */
    getDisableBlurhash() {
        return this._disableBlurhash;
    }

    /**
     * Disable or enable BlurHash placeholder rendering specifically in library grids.
     * When disabled (true), cards in the library skip canvas generation and DCT decoding,
     * relying on lightweight CSS background skeletons to ensure maximum framerate and fluidity.
     *
     * @param {boolean} disabled - True to disable library BlurHash; false to enable.
     * @param {boolean} [save=true] - Whether to persist the setting to storage.
     * @public
     */
    setDisableLibraryBlurhash(disabled, save = true) {
        // Track the updated preference state in memory
        this._disableLibraryBlurhash = disabled;

        // Apply HTML attribute flag to document root for stylesheet selector optimization
        if (disabled) {
            document.documentElement.setAttribute('data-disable-library-blurhash', 'true');
        } else {
            document.documentElement.removeAttribute('data-disable-library-blurhash');
        }

        // Persist setting inside the StorageService database
        if (save) {
            storage.setItem('pref:disableLibraryBlurhash', disabled ? 'true' : 'false');
        }

        // Invalidate card HTML cache so cards refresh instantly on navigation or re-render
        CardRenderer.clearCache();

        // Dispatch status update event to notify any interested subscribers
        log.info(`Disable Library BlurHash set to: ${disabled}`);
        eventBus.emit('disableLibraryBlurhash:changed', { disabled });
    }

    /**
     * Retrieve the current preference state for disabling BlurHash in library grids.
     * Defaults to true unless explicitly toggled off by the user.
     *
     * @returns {boolean} True if BlurHash is disabled in library grids; false otherwise.
     * @public
     */
    getDisableLibraryBlurhash() {
        return this._disableLibraryBlurhash;
    }

    /**
     * Set onlyBlurHashBackdrop setting
     *
     * @param {boolean} only - True to use only BlurHash for Details Backdrop; false to load backdrop image too.
     * @param {boolean} [save=true] - Persist the preference locally.
     * @public
     */
    setOnlyBlurHashBackdrop(only, save = true) {
        this._onlyBlurHashBackdrop = only;

        if (only) {
            document.documentElement.setAttribute('data-only-blurhash-backdrop', 'true');
        } else {
            document.documentElement.removeAttribute('data-only-blurhash-backdrop');
        }

        if (save) {
            storage.setItem('litefin:onlyBlurHashBackdrop', only ? 'true' : 'false');
        }

        log.info(`Only BlurHash Backdrop set to: ${only}`);
        eventBus.emit('onlyBlurHashBackdrop:changed', { only });
    }

    /**
     * Get onlyBlurHashBackdrop setting value
     *
     * @returns {boolean}
     * @public
     */
    getOnlyBlurHashBackdrop() {
        return this._onlyBlurHashBackdrop;
    }

    /**
     * Set lightMusicPlayer setting.
     * When enabled, disables blur and shadows in the music player for enhanced performance on older TVs.
     *
     * @param {boolean} enabled - True to disable blur and shadows in music player; false for full visuals.
     * @param {boolean} [save=true] - Persist the preference locally.
     * @public
     */
    setLightMusicPlayer(enabled, save = true) {
        this._lightMusicPlayer = !!enabled;

        // Apply attribute on root html element for instant global CSS styling
        if (this._lightMusicPlayer) {
            document.documentElement.setAttribute('data-light-music-player', 'true');
        } else {
            document.documentElement.removeAttribute('data-light-music-player');
        }

        // Persist preference in storage
        if (save) {
            storage.setItem('pref:lightMusicPlayer', this._lightMusicPlayer ? 'true' : 'false');
        }

        log.info(`Light Music Player set to: ${this._lightMusicPlayer}`);
        eventBus.emit('lightMusicPlayer:changed', { enabled: this._lightMusicPlayer });
    }

    /**
     * Get lightMusicPlayer setting value
     *
     * @returns {boolean}
     * @public
     */
    getLightMusicPlayer() {
        return this._lightMusicPlayer;
    }

    /**
     * Get the current hero carousel text vignette contrast level
     *
     * @returns {string} e.g. 'transparent', '10', '20', ... '90'
     * @public
     */
    getHeroVignette() {
        return this._heroVignette;
    }

    /**
     * Set and apply the hero carousel text vignette contrast level
     *
     * @param {string} value - 'transparent' or opacity percentage string ('10' - '90')
     * @param {boolean} [save=true] - Persist the preference locally
     * @public
     */
    setHeroVignette(value, save = true) {
        /*
         * Fallback to default '70' if value is missing or invalid.
         * Default level 70 provides clean text contrast without overly dimming backdrop artwork.
         */
        this._heroVignette = value || '70';
        document.documentElement.setAttribute('data-hero-vignette', this._heroVignette);

        /*
         * Trigger calculation of actual CSS variables on root style sheet
         * so both standard and immersive theme variants receive immediate visual updates.
         */
        this._applyHeroVignetteVariables();

        /*
         * Persist preference locally if save flag is enabled
         */
        if (save) {
            storage.setItem('pref:heroCarouselVignette', this._heroVignette);
        }

        /*
         * Log state change and emit global event to notify active listeners
         */
        log.info(`Hero Carousel Vignette set to: ${this._heroVignette}`);
        eventBus.emit('heroVignette:changed', { value: this._heroVignette });
    }

    /**
     * Calculates and updates the CSS custom properties for the hero vignette gradient
     * on the root element style sheet.
     * @private
     */
    _applyHeroVignetteVariables() {
        /*
         * Default alpha values for level 70
         * Produces a clean ~0.72 start alpha and 0.40 mid-curve.
         */
        let startAlpha = 0.72;
        let midAlpha = 0.4;
        let endAlpha = 0.0;

        /*
         * Handle transparent / 0% explicit override case
         */
        if (this._heroVignette === 'transparent' || this._heroVignette === '0') {
            startAlpha = 0;
            midAlpha = 0;
            endAlpha = 0;
        } else {
            /*
             * Parse user configured percentage string (e.g. '10' through '90')
             */
            const parsed = parseFloat(this._heroVignette);
            if (!isNaN(parsed)) {
                /*
                 * Calibrated perceptual curve:
                 * On TV screens with bright HDR backdrops, linear 0.90 often looks washed out (like ~70%).
                 * When set to 90%, we scale up to 0.96 for a rich, deep cinematic dark shadow behind titles.
                 * When set to 70% (default), we map to 0.72 for clean text contrast without overpowering artwork.
                 */
                if (parsed >= 90) {
                    startAlpha = 0.96;
                    midAlpha = 0.65;
                } else if (parsed >= 80) {
                    startAlpha = 0.84;
                    midAlpha = 0.52;
                } else if (parsed >= 70) {
                    startAlpha = 0.72;
                    midAlpha = 0.4;
                } else {
                    /*
                     * Proportional linear scaling for lower ranges (10% - 60%)
                     */
                    startAlpha = Math.min(Math.max(parsed / 100, 0), 0.7);
                    midAlpha = parseFloat((startAlpha * 0.5).toFixed(3));
                }
                endAlpha = 0.0;
            }
        }

        /*
         * Format RGBA color values for CSS gradient custom properties
         */
        const startRgba = `rgba(0, 0, 0, ${startAlpha})`;
        const midRgba = `rgba(0, 0, 0, ${midAlpha})`;
        const endRgba = `rgba(0, 0, 0, ${endAlpha})`;

        /*
         * Apply custom properties directly on document element for immediate cascade
         */
        document.documentElement.style.setProperty('--hero-vignette-start', startRgba);
        document.documentElement.style.setProperty('--hero-vignette-mid', midRgba);
        document.documentElement.style.setProperty('--hero-vignette-end', endRgba);
    }

    // Component registration (Existing logic maintained)
    registerComponent(name, ClassicComponent, ModernComponent = null) {
        this._components[LAYOUT.CLASSIC].set(name, ClassicComponent);
        this._components[LAYOUT.MODERN].set(name, ModernComponent || ClassicComponent);
    }

    getComponent(name) {
        const layoutComponents = this._components[this._layout];
        return layoutComponents.get(name) || this._components[LAYOUT.CLASSIC].get(name) || null;
    }

    isClassic() {
        return this._loginPageLayout === 'classic';
    }
    isModern() {
        return this._loginPageLayout === 'modern';
    }
    getClassPrefix() {
        return this._loginPageLayout === 'modern' ? 'modern' : 'classic';
    }
    applyLayoutClass(element, baseClass) {
        element.className = `${baseClass} ${this.getClassPrefix()}-${baseClass}`;
    }
}

export const layoutManager = new LayoutManager();
export { LAYOUT };
export default LayoutManager;
