/**
 * ============================================================================
 * Litefin Tizen - Home Tab Controller
 * ============================================================================
 * Manages Home Screen settings, featured Hero Carousel controls, custom
 * collection and trending row integration, library card thumbnail modes,
 * row item limits, and live section reordering and visibility toggles.
 * ============================================================================
 */

import { storage } from '../../../utils/StorageService.js';
import { i18n } from '../../../utils/i18n.js';
import { api, auth } from '../../../api/index.js';
import { focusManager } from '../../../ui/FocusManager.js';
import { homeLayoutManager } from '../../../utils/HomeLayoutManager.js';
import { BYW_ROW_ID_PREFIX, RECO_ROW_ID_PREFIX, clampRowCount } from '../../../utils/BecauseYouWatched.js';
import {
    TASTE_KINDS,
    TASTE_PREF_KEYS,
    TASTE_HEADER_KEYS,
    TASTE_LABEL_KEYS
} from '../../../utils/TasteRecommendations.js';
import { router } from '../../../core/Router.js';
import { state } from '../../../core/StateManager.js';
import { logger } from '../../../utils/Logger.js';
import { UP_SVG, DOWN_SVG, EYE_OFF, EYE_ON } from '../../../utils/Icons.js';
import { CustomCollectionsModal, getCustomCollectionsLabel } from '../modals/CustomCollectionsModal.js';
import { appendHomeScreenSectionsRows } from '../helpers/HomeScreenSectionsSettings.js';
import { shouldMergeResumeNextUp } from '../../../utils/HomeRowPrefetch.js';

const log = logger.create('HomeTab');

/**
 * Controller class governing home tab rendering, layout ordering, and event bindings.
 */
export class HomeTab {
    constructor(page) {
        this.page = page;
        this.customCollectionsModal = new CustomCollectionsModal(page);
        this._listeners = [];
    }

    _drop(id, options, current) {
        return this.page && typeof this.page._renderDropdown === 'function'
            ? this.page._renderDropdown(id, options, current)
            : '';
    }

    _item(name, desc, control, id = '', show = true) {
        const idAttr = id ? ` id="${id}"` : '';
        const styleAttr = show ? '' : ' style="display: none;"';
        return `<div class="setting-item"${idAttr}${styleAttr}><div class="setting-label"><span class="setting-name">${name}</span><span class="setting-description">${desc}</span></div><div class="setting-control">${control}</div></div>`;
    }

    _anyRecommendationEnabled() {
        return (
            storage.getItem('pref:becauseYouWatched') === 'true' ||
            TASTE_KINDS.some((kind) => storage.getItem(TASTE_PREF_KEYS[kind]) === 'true')
        );
    }

    _toggle(id, active) {
        return `<button class="toggle-switch ${active ? 'active' : ''}" id="${id}" tabindex="0"></button>`;
    }

    getCustomCollectionsLabel() {
        return getCustomCollectionsLabel();
    }

    async showCustomCollectionsModal() {
        await this.customCollectionsModal.show(() => this.setupHomeLayoutUI());
    }

    render() {
        const enableRows = storage.getItem('pref:enableCollectionRows') === 'true';
        const initialFocus = storage.getItem('pref:homeInitialFocus') || 'first-row';

        // Options for homepage initial landing focus
        const initialFocusOpts = [
            {
                value: 'first-row',
                label: (i18n.t('FirstRow') || 'First Row') + ` (${i18n.t('Default') || 'Default'})`
            },
            {
                value: 'carousel',
                label: i18n.t('Etiqueta') || 'Label'
            }
        ];
        const thumbMode = storage.getItem('pref:libraryThumbMode') || 'off';

        const rowsOpts = [8, 10, 12, 15, 20, 25, 30, 50, 100, 200].map((v) => ({
            value: v,
            label:
                (i18n.t('ItemCountValue', [v]) || `${v} items`) +
                (v === 12 ? ` (${i18n.t('Default') || 'Default'})` : '')
        }));

        const enableRecommendations = storage.getItem('pref:enableRecommendationRows') === 'true';
        const bywEnabled = storage.getItem('pref:becauseYouWatched') === 'true';
        const recoCountOpts = [1, 2, 3].map((v) => ({
            value: v,
            label: String(v) + (v === 1 ? ` (${i18n.t('Default') || 'Default'})` : '')
        }));

        const buildTrending = (colKey, nameKey) => {
            const val = storage.getItem(colKey) || 'none';
            const name = storage.getItem(nameKey);
            const opts = [
                { value: 'none', label: i18n.t('Disabled') },
                { value: 'auto', label: i18n.t('Auto') },
                { value: 'top-rated', label: i18n.t('CommunityRating') }
            ];
            if (val && val !== 'none' && val !== 'auto' && val !== 'top-rated')
                opts.push({ value: val, label: name || val });
            return { opts, val };
        };
        const mTrend = buildTrending('pref:trendingMoviesCollection', 'pref:trendingMoviesCollectionName');
        const sTrend = buildTrending('pref:trendingSeriesCollection', 'pref:trendingSeriesCollectionName');

        const daysOpts = [0, 1, 2, 3, 4, 5, 6, 7, 14, 21, 28, 30, 60, 90, 180, 365].map((v) => ({
            value: v,
            label:
                v === 0
                    ? i18n.t('Unlimited')
                    : v >= 365
                      ? i18n.t('YearValue', [1])
                      : v >= 60
                        ? i18n.t('MonthsValue', [Math.round(v / 30)])
                        : i18n.t('DaysValue', [v])
        }));






        const customColsBtn = `<button class="setting-action-btn select-btn" id="btn-manage-custom-collections" tabindex="0" data-focusable="true"><span class="btn-label" id="custom-collections-count-label">${this.getCustomCollectionsLabel()}</span></button>`;
        const regenBtn = `<button class="btn btn-option" id="btn-regenerate-thumbs" tabindex="0" style="width: auto; min-width: 120px;" data-i18n="Regenerate">${i18n.t('Regenerate') || 'Regenerate'}</button>`;

        return `
            <div class="settings-tab-content">
                <h2 class="content-title" data-i18n="Home">${i18n.t('Home') || 'Home'}</h2>
                <p class="content-subtitle" data-i18n="HomeTabDescription">${i18n.t('HomeTabDescription') || 'Manage home screen sections, featured hero carousel, and content row limits.'}</p>

                ${this._item(i18n.t('HomeInitialFocus') || 'Initial Focus', i18n.t('HomeInitialFocusDescription') || 'Choose whether the home page initially focuses the label or the first row.', this._drop('home-initial-focus-select', initialFocusOpts, initialFocus), 'home-initial-focus-item')}
                ${this._item(i18n.t('LabelHomeRowsLimit') || 'Home Rows Limit', i18n.t('HomeRowsLimitDescription') || 'Maximum items per row.', this._drop('home-rows-limit-select', rowsOpts, parseInt(storage.getItem('pref:homeRowsLimit') || 12, 10)))}
                ${this._item(i18n.t('LabelMergeResumeNextUp'), i18n.t('LabelMergeResumeNextUpDescription'), this._toggle('toggle-merge-resume-nextup', shouldMergeResumeNextUp()))}
                ${this._item(i18n.t('LabelEnableRecommendationRows') || i18n.t('EnableRecommendationRows') || 'Enable Recommendation Rows', i18n.t('LabelEnableRecommendationRowsDescription') || i18n.t('EnableRecommendationRowsDescription') || 'Display personalized recommendations based on viewing history and favorites.', this._toggle('toggle-enable-recommendations', enableRecommendations))}
                ${this._item(i18n.t('LabelBecauseYouWatched'), i18n.t('LabelBecauseYouWatchedDescription'), this._toggle('toggle-because-you-watched', bywEnabled), 'recommendation-byw-item', enableRecommendations)}
                ${TASTE_KINDS.map((kind) => this._item(i18n.t(TASTE_LABEL_KEYS[kind]), i18n.t(TASTE_LABEL_KEYS[kind] + 'Description'), this._toggle(`toggle-reco-${kind}`, storage.getItem(TASTE_PREF_KEYS[kind]) === 'true'), `recommendation-kind-${kind}-item`, enableRecommendations)).join('')}
                ${this._item(i18n.t('LabelRecommendationRowCount'), i18n.t('LabelRecommendationRowCountDescription'), this._drop('recommendation-row-count-select', recoCountOpts, clampRowCount(storage.getItem('pref:recommendationRowCount'))), 'recommendation-row-count-item', enableRecommendations && this._anyRecommendationEnabled())}
                ${this._item(i18n.t('EnableCollectionRows') || 'Enable Collection Rows in Home Screen', i18n.t('EnableCollectionRowsDescription') || 'Display custom collection and trending rows.', this._toggle('toggle-enable-collection-rows', enableRows))}
                ${this._item(i18n.t('LabelTrendingMoviesCollection'), i18n.t('LabelTrendingMoviesCollectionDescription'), this._drop('trending-movies-collection-select', mTrend.opts, mTrend.val), 'trending-movies-collection-item', enableRows)}
                ${this._item(i18n.t('LabelTrendingSeriesCollection'), i18n.t('LabelTrendingSeriesCollectionDescription'), this._drop('trending-series-collection-select', sTrend.opts, sTrend.val), 'trending-series-collection-item', enableRows)}
                ${this._item(i18n.t('LabelUseTrendingCollectionName'), i18n.t('LabelUseTrendingCollectionNameDescription'), this._toggle('toggle-use-trending-collection-name', storage.getItem('pref:useTrendingCollectionName') === 'true'), 'trending-collection-name-item', enableRows)}
                ${this._item(i18n.t('LabelCustomCollectionRows'), i18n.t('LabelCustomCollectionRowsDesc'), customColsBtn, 'setting-custom-collections', enableRows)}
                ${this._item(i18n.t('PreferEpisodeImages') || 'Prefer Episode Images', i18n.t('PreferEpisodeImagesDescription') || 'Show episode preview thumbnail on Next Up cards.', this._toggle('toggle-prefer-episode-images', storage.getItem('pref:preferEpisodeImagesLocal') === 'true'))}
                ${this._item(i18n.t('LabelMaxDaysForNextUp'), i18n.t('MaxDaysForNextUpDescription'), this._drop('next-up-max-days-select', daysOpts, storage.getItem('pref:nextUpMaxDays') || 365))}
                ${
                    /*
                     * Resolve whether watched content should be hidden from Recently Added rows.
                     * Check local storage preference first; if unset, fall back to authoritative
                     * server user configuration so the toggle accurately displays server state.
                     */
                    this._item(
                        i18n.t('HideWatchedContentFromLatestMedia') || 'Hide played from Recently Added',
                        i18n.t('HideWatchedContentFromLatestMediaDescription') ||
                            'Hide watched items from Recently Added.',
                        this._toggle(
                            'toggle-hide-played-latest',
                            storage.getItem('pref:hidePlayedInLatest') !== null
                                ? storage.getItem('pref:hidePlayedInLatest') === 'true'
                                : Boolean(auth.getCurrentUser()?.Configuration?.HidePlayedInLatest)
                        )
                    )
                }
                ${this._item(
                    i18n.t('LibraryThumbnails') || 'Library Thumbnails',
                    i18n.t('LibraryThumbnailsDescription') || 'Style of library cards on home screen',
                    this._drop(
                        'library-thumb-mode-select',
                        [
                            { value: 'off', label: i18n.t('fromJellyfin') || 'From Jellyfin' },
                            { value: 'static', label: i18n.t('RandomStatic') || 'Random Backdrop (Static)' },
                            { value: 'dynamic', label: i18n.t('RandomDynamic') || 'Random Backdrop (Dynamic)' }
                        ],
                        thumbMode
                    )
                )}
                ${this._item(i18n.t('RegenerateThumbnails') || 'Regenerate Thumbnails', i18n.t('RegenerateThumbnailsDescription') || 'Pick new random backdrops for libraries', regenBtn, 'library-thumb-regenerate-container', thumbMode === 'static')}
                ${this._item(i18n.t('HideLibraryLabels'), i18n.t('HideLibraryLabelsDescription'), this._toggle('toggle-library-labels', storage.getItem('pref:hideLibraryLabels') === 'true'))}

                <h3 class="setting-section-title" data-i18n="HomeLayoutOrder" style="margin-top: 40px;">${i18n.t('HomeLayoutOrder') || 'Home Screen Layout'}</h3>
                <div class="home-layout-container" id="home-layout-container">
                    <div class="setting-item"><div class="setting-label"><div class="loading-spinner small"></div></div></div>
                </div>
            </div>
        `;
    }

    async setupHomeLayoutUI() {
        const container = this.page.$('#home-layout-container');
        if (!container) return;

        try {
            const viewsResponse = await api.getUserViews();
            const views = viewsResponse.Items || [];
            const mergeResumeNextUp = shouldMergeResumeNextUp();
            const descriptors = [
                { id: 'my-media', title: i18n.t('HeaderMyMedia') },
                { id: 'resume', title: i18n.t('HeaderContinueWatching') }
            ];

            const useTrendingColName = storage.getItem('pref:useTrendingCollectionName') === 'true';
            const addTrending = (colKey, nameKey, defTitleKey, id) => {
                const col = storage.getItem(colKey) || 'auto';
                const name = storage.getItem(nameKey);
                if (col !== 'none') {
                    descriptors.push({
                        id,
                        title:
                            useTrendingColName && col !== 'auto' && col !== 'top-rated' && name
                                ? name
                                : i18n.t(defTitleKey)
                    });
                }
            };
            addTrending(
                'pref:trendingMoviesCollection',
                'pref:trendingMoviesCollectionName',
                'HeaderTrendingMovies',
                'trending'
            );
            addTrending(
                'pref:trendingSeriesCollection',
                'pref:trendingSeriesCollectionName',
                'HeaderTrendingSeries',
                'trending-series'
            );
            if (!mergeResumeNextUp) descriptors.push({ id: 'next-up', title: i18n.t('NextUp') });
            // Only append recommendation rows if the master recommendation switch is enabled
            if (storage.getItem('pref:enableRecommendationRows') === 'true') {
                const recoCount = clampRowCount(storage.getItem('pref:recommendationRowCount'));
                const recoTitle = (key, n) => (recoCount > 1 ? `${i18n.t(key)} (${n})` : i18n.t(key));
                if (storage.getItem('pref:becauseYouWatched') === 'true') {
                    for (let n = 1; n <= recoCount; n++)
                        descriptors.push({
                            id: `${BYW_ROW_ID_PREFIX}${n}`,
                            title: recoTitle('HeaderBecauseYouWatched', n)
                        });
                }
                TASTE_KINDS.forEach((kind) => {
                    if (storage.getItem(TASTE_PREF_KEYS[kind]) !== 'true') return;
                    for (let n = 1; n <= recoCount; n++)
                        descriptors.push({
                            id: `${RECO_ROW_ID_PREFIX}${kind}-${n}`,
                            title: recoTitle(TASTE_HEADER_KEYS[kind], n)
                        });
                });
            }
            views.forEach((lib) =>
                descriptors.push({ id: `latest-${lib.Id}`, title: i18n.t('LatestFromLibrary', [lib.Name]) })
            );

            try {
                const rawCustom = storage.getItem('pref:customCollectionRows');
                const customList = rawCustom ? JSON.parse(rawCustom) : [];
                if (Array.isArray(customList)) {
                    customList.forEach((c) => {
                        if (c && c.id) descriptors.push({ id: `collection-${c.id}`, title: c.name || 'Collection' });
                    });
                }
            } catch (_) {}

            appendHomeScreenSectionsRows(descriptors);

            const layoutVars = homeLayoutManager.buildSettingsLayout(descriptors);

            const renderList = () => {
                if (!layoutVars.length) {
                    container.innerHTML = `<span class="setting-description">No layout configuration available.</span>`;
                    return;
                }
                container.innerHTML =
                    `<div class="home-layout-list">` +
                    layoutVars
                        .map((item, idx) => {
                            const isLocked = item.locked;
                            const isFirst = idx === 0 || (idx > 0 && layoutVars[idx - 1].locked);
                            const isLast =
                                idx === layoutVars.length - 1 ||
                                (idx < layoutVars.length - 1 && layoutVars[idx + 1].locked);
                            const eye = item.hidden ? EYE_OFF : EYE_ON;
                            return `<div class="setting-item layout-row ${item.hidden ? 'layout-row-hidden' : ''}" data-id="${item.id}" data-index="${idx}"><div class="setting-label"><span class="setting-name layout-row-title">${item.title}</span></div><div class="setting-control layout-btns" dir="ltr"><button class="btn btn-icon layout-btn-up" tabindex="0" ${isFirst || isLocked ? 'disabled style="opacity:0.3"' : ''} aria-label="Move Up">${UP_SVG}</button><button class="btn btn-icon layout-btn-down" tabindex="0" ${isLast || isLocked ? 'disabled style="opacity:0.3"' : ''} aria-label="Move Down">${DOWN_SVG}</button><button class="btn btn-icon layout-btn-toggle" tabindex="0" aria-label="${item.hidden ? 'Show' : 'Hide'}">${eye}</button></div></div>`;
                        })
                        .join('') +
                    `</div>`;
                focusManager.invalidateCache('settings-content');
            };

            container.onclick = (e) => {
                const btn = e.target.closest('button');
                const row = e.target.closest('.layout-row');
                if (!btn || !row) return;
                const idx = parseInt(row.dataset.index, 10);
                const swap = (targetIdx, sel) => {
                    [layoutVars[targetIdx], layoutVars[idx]] = [layoutVars[idx], layoutVars[targetIdx]];
                    homeLayoutManager.saveLayout(layoutVars);
                    renderList();
                    setTimeout(() => {
                        const r = container.querySelector(`.layout-row[data-index="${targetIdx}"]`);
                        if (r) focusManager.focusElement(r.querySelector(sel));
                    }, 50);
                };
                if (
                    btn.classList.contains('layout-btn-up') &&
                    idx > 0 &&
                    !layoutVars[idx].locked &&
                    !layoutVars[idx - 1].locked
                ) {
                    swap(idx - 1, '.layout-btn-up');
                } else if (
                    btn.classList.contains('layout-btn-down') &&
                    idx < layoutVars.length - 1 &&
                    !layoutVars[idx].locked &&
                    !layoutVars[idx + 1].locked
                ) {
                    swap(idx + 1, '.layout-btn-down');
                } else if (btn.classList.contains('layout-btn-toggle') && !layoutVars[idx].locked) {
                    layoutVars[idx].hidden = !layoutVars[idx].hidden;
                    homeLayoutManager.saveLayout(layoutVars);
                    renderList();
                    setTimeout(() => {
                        const r = container.querySelector(`.layout-row[data-index="${idx}"]`);
                        if (r) focusManager.focusElement(r.querySelector('.layout-btn-toggle'));
                    }, 50);
                }
            };

            renderList();
        } catch (e) {
            log.error('Failed to load layouts', e);
            container.innerHTML = `<span class="setting-description">Error loading layouts.</span>`;
        }
    }

    async mount(root) {
        const rootEl = root || (this.page && this.page.element) || document;

        const enableRowsBtn = rootEl.querySelector('#toggle-enable-collection-rows');
        const items = [
            '#trending-movies-collection-item',
            '#trending-series-collection-item',
            '#trending-collection-name-item',
            '#setting-custom-collections'
        ];

        if (enableRowsBtn) {
            enableRowsBtn.addEventListener('click', () => {
                const nextVal = storage.getItem('pref:enableCollectionRows') !== 'true';
                storage.setItem('pref:enableCollectionRows', nextVal.toString());
                enableRowsBtn.classList.toggle('active', nextVal);

                if (!nextVal) {
                    storage.setItem('pref:trendingMoviesCollection', 'none');
                    storage.setItem('pref:trendingSeriesCollection', 'none');
                    ['trending-movies-collection-select', 'trending-series-collection-select'].forEach((selId) => {
                        const b = rootEl.querySelector(`.select-btn[data-id="${selId}"]`);
                        if (b) {
                            b.dataset.value = 'none';
                            const l = b.querySelector('.btn-label');
                            if (l) l.innerText = i18n.t('Disabled') || 'Disabled';
                        }
                    });
                }

                items.forEach((sel) => {
                    const el = rootEl.querySelector(sel);
                    if (el) el.style.display = nextVal ? '' : 'none';
                });

                this.setupHomeLayoutUI();
                focusManager.invalidateCache('settings-content');
            });
        }

        const manageCustomBtn = rootEl.querySelector('#btn-manage-custom-collections');
        if (manageCustomBtn) {
            manageCustomBtn.addEventListener('click', () => this.showCustomCollectionsModal());
        }

        const bindToggle = (sel, key, isNegated = false, onChange = null) => {
            const btn = rootEl.querySelector(sel);
            if (!btn) return;
            btn.addEventListener('click', () => {
                // Determine current state based on active class presence on the toggle button
                const cur = btn.classList.contains('active');
                const next = !cur;
                storage.setItem(key, next.toString());
                btn.classList.toggle('active', next);
                if (typeof onChange === 'function') onChange(next);
            });
        };

        bindToggle('#toggle-use-trending-collection-name', 'pref:useTrendingCollectionName');
        bindToggle('#toggle-prefer-episode-images', 'pref:preferEpisodeImagesLocal');
        bindToggle('#toggle-hide-played-latest', 'pref:hidePlayedInLatest', false, (next) => {
            // ================================================================
            // Invalidate In-Memory HomePage Cache
            // ================================================================
            // Invalidate cached home page rows in StateManager so back-navigation
            // to the Home screen instantly re-queries and rebuilds the rows.
            state.delete('home:pageCache');

            // ================================================================
            // Invalidate Network ETag Cache
            // ================================================================
            // Clear ETag response cache in ApiClient to prevent stale 304 responses
            // from serving unplayed-only items after the setting was disabled.
            api.clearEtagCache();

            // ================================================================
            // Synchronize User Configuration with Server Host
            // ================================================================
            // Jellyfin evaluates user.HidePlayedInLatest as the authoritative
            // source for latest media queries. Persisting the updated setting ensures
            // backend queries apply the exact filter requested across all views.
            const user = auth.getCurrentUser();
            if (user) {
                if (!user.Configuration) {
                    user.Configuration = {};
                }
                user.Configuration.HidePlayedInLatest = next;
                state.set('user:data', user);
                api.updateUserConfiguration(user.Configuration).catch((err) => {
                    log.warn('Failed to synchronize HidePlayedInLatest with server user configuration', err);
                });
            }
        });
        bindToggle('#toggle-library-labels', 'pref:hideLibraryLabels');
        // --------------------------------------------------------------------
        // Master Recommendation Rows Toggle:
        // Controls visibility of individual recommendation row types and row count,
        // and enables/disables recommendation processing on the Home screen.
        // --------------------------------------------------------------------
        const recoMasterBtn = rootEl.querySelector('#toggle-enable-recommendations');
        const recoSubItemIds = [
            '#recommendation-byw-item',
            ...TASTE_KINDS.map((kind) => `#recommendation-kind-${kind}-item`)
        ];
        if (recoMasterBtn) {
            recoMasterBtn.addEventListener('click', () => {
                const nextVal = storage.getItem('pref:enableRecommendationRows') !== 'true';
                storage.setItem('pref:enableRecommendationRows', nextVal.toString());
                recoMasterBtn.classList.toggle('active', nextVal);

                // If turning on with no sub-toggles currently active, default Because You Watched to on
                if (nextVal && !this._anyRecommendationEnabled()) {
                    storage.setItem('pref:becauseYouWatched', 'true');
                    const bywBtn = rootEl.querySelector('#toggle-because-you-watched');
                    if (bywBtn) bywBtn.classList.add('active');
                }

                // Synchronize visibility of child recommendation controls
                recoSubItemIds.forEach((sel) => {
                    const el = rootEl.querySelector(sel);
                    if (el) el.style.display = nextVal ? '' : 'none';
                });
                const countItem = rootEl.querySelector('#recommendation-row-count-item');
                if (countItem) {
                    countItem.style.display = nextVal && this._anyRecommendationEnabled() ? '' : 'none';
                }

                this.setupHomeLayoutUI();
                focusManager.invalidateCache('settings-content');
                state.delete('home:pageCache');
            });
        }

        // Every recommendation toggle reshapes the Home rows and decides whether the shared row count applies.
        const onRecommendationToggle = () => {
            const isMasterOn = storage.getItem('pref:enableRecommendationRows') === 'true';
            const countItem = rootEl.querySelector('#recommendation-row-count-item');
            if (countItem) countItem.style.display = isMasterOn && this._anyRecommendationEnabled() ? '' : 'none';
            this.setupHomeLayoutUI();
            focusManager.invalidateCache('settings-content');
            state.delete('home:pageCache');
        };
        TASTE_KINDS.forEach((kind) => {
            bindToggle(`#toggle-reco-${kind}`, TASTE_PREF_KEYS[kind], false, onRecommendationToggle);
        });
        bindToggle('#toggle-because-you-watched', 'pref:becauseYouWatched', false, onRecommendationToggle);

        const mergeBtn = rootEl.querySelector('#toggle-merge-resume-nextup');
        if (mergeBtn) {
            mergeBtn.addEventListener('click', () => {
                const next = !shouldMergeResumeNextUp();
                storage.setItem('pref:mergeResumeNextUp', next.toString());
                mergeBtn.classList.toggle('active', next);
                this.setupHomeLayoutUI();
                focusManager.invalidateCache('settings-content');
                state.delete('home:pageCache');
            });
        }

        const regenBtn = rootEl.querySelector('#btn-regenerate-thumbs');
        if (regenBtn) {
            regenBtn.addEventListener('click', () => {
                regenBtn.disabled = true;
                regenBtn.textContent = i18n.t('Working');
                storage.clearByPrefix('libThumb:');
                setTimeout(() => router.reset('/home'), 500);
            });
        }

        await this.setupHomeLayoutUI();
    }

    destroy() {
        if (this.customCollectionsModal) {
            this.customCollectionsModal.close();
        }
        this._listeners.forEach((fn) => {
            try {
                fn();
            } catch (_) {}
        });
        this._listeners = [];
    }
}
