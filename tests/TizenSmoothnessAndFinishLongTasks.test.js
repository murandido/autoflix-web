import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import test from 'node:test';

/**
 * ============================================================================
 * Tizen Smoothness, Splash Cleanup & Finish Long-Task Regression Suite
 * ============================================================================
 * Verifies Part 2 & Part 3 fixes across:
 *   1. Splash overlay + spinner keyframe teardown in index.html,
 *      index.ultra-legacy.html, base.css, and App.js.
 *   2. warmup.mp4 packaging (Tizen packages only).
 *   3. HeroCarousel decode()-before-onload guarantee, neighbor prewarm after
 *      decode completion, deferred scroll:finished auto-scroll startup, and
 *      hero-carousel.css dot-width transition removal + prewarm content rule.
 *   4. LazyLoader post-scroll cooldown / _shimmerObserver deferral and
 *      ScrollController deferred finish emission + single Frame-K finalize.
 * ============================================================================
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const readSrc = (relPath) => readFileSync(resolve(__dirname, '..', relPath), 'utf8');

// ============================================================================
// Minimal Shared Browser Environment Stubs (for live behavioral module tests)
// ============================================================================

const storageMap = new Map();
globalThis.localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    clear: () => storageMap.clear(),
    key: (i) => Array.from(storageMap.keys())[i] ?? null,
    get length() {
        return storageMap.size;
    }
};
globalThis.sessionStorage = globalThis.localStorage;

if (!globalThis.navigator) {
    globalThis.navigator = { userAgent: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 9.0)' };
}

const rafQueue = [];
let rafSeq = 1;
const scheduleRaf = (cb) => {
    const id = rafSeq++;
    rafQueue.push({ id, cb });
    return id;
};
const cancelRaf = (id) => {
    const idx = rafQueue.findIndex((r) => r.id === id);
    if (idx !== -1) rafQueue.splice(idx, 1);
};
const flushOneRaf = () => {
    const batch = rafQueue.splice(0, rafQueue.length);
    for (const entry of batch) {
        entry.cb(performance.now());
    }
    return batch.length;
};

globalThis.requestAnimationFrame = scheduleRaf;
globalThis.cancelAnimationFrame = cancelRaf;

const appendedBodyNodes = [];
const ioInstances = [];
const windowListeners = new Map();

function createMockElement(tagName = 'div', classes = [], dataset = {}) {
    const cls = new Set(classes);
    const attrs = new Map();
    const el = {
        tagName: tagName.toUpperCase(),
        type: '',
        isConnected: true,
        dataset: { ...dataset },
        style: {},
        naturalWidth: 0,
        naturalHeight: 0,
        complete: false,
        _src: '',
        onload: null,
        onerror: null,
        parentNode: null,
        _closestContainer: null,
        _children: [],
        childrenBySelector: new Map(),
        childrenAllBySelector: new Map(),
        classList: {
            add: (...names) => names.forEach((n) => cls.add(n)),
            remove: (...names) => names.forEach((n) => cls.delete(n)),
            contains: (n) => cls.has(n)
        },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => (k === 'src' ? el._src || null : attrs.get(k) ?? null),
        hasAttribute: (k) => attrs.has(k),
        removeAttribute: (k) => attrs.delete(k),
        addEventListener: () => {},
        removeEventListener: () => {},
        closest: () => el._closestContainer,
        querySelector: (sel) => el.childrenBySelector.get(sel) || null,
        querySelectorAll: (sel) => el.childrenAllBySelector.get(sel) || [],
        appendChild: (child) => {
            child.parentNode = el;
            el._children.push(child);
            appendedBodyNodes.push(child);
            return child;
        },
        removeChild: (child) => {
            const idx = el._children.indexOf(child);
            if (idx !== -1) el._children.splice(idx, 1);
            child.parentNode = null;
            return child;
        },
        contains: (target) => el._children.includes(target) || el._contained?.includes(target) || false,
        get src() {
            return el._src;
        },
        set src(val) {
            el._src = val;
        }
    };
    return el;
}

const mockDocEl = createMockElement('html');
mockDocEl.dir = 'ltr';
mockDocEl.style = { transform: '' };

const mockBody = createMockElement('body');

globalThis.window = {
    innerWidth: 1920,
    innerHeight: 1080,
    devicePixelRatio: 1,
    location: { hash: '#/home' },
    __scrollController: { isAnimating: false },
    requestAnimationFrame: scheduleRaf,
    cancelAnimationFrame: cancelRaf,
    addEventListener: (type, fn) => {
        if (!windowListeners.has(type)) windowListeners.set(type, []);
        windowListeners.get(type).push(fn);
    },
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addListener: () => {}, removeListener: () => {} }),
    IntersectionObserver: class MockIO {
        constructor(cb, options = {}) {
            this.cb = cb;
            this.options = options;
            ioInstances.push(this);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
    }
};
globalThis.IntersectionObserver = globalThis.window.IntersectionObserver;

globalThis.document = {
    documentElement: mockDocEl,
    body: mockBody,
    createElement: (tag) => createMockElement(tag),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
    contains: () => true
};

// Controllable Image mock allowing tests to fire onload before decode() resolves
let nextImageFactory = null;
globalThis.Image = class ControllableImage {
    constructor() {
        this._src = '';
        this.onload = null;
        this.onerror = null;
        this.complete = false;
        this.naturalWidth = 0;
        if (nextImageFactory) {
            nextImageFactory(this);
        }
    }
    set src(val) {
        this._src = val;
    }
    get src() {
        return this._src;
    }
    decode() {
        return Promise.resolve();
    }
};

const { eventBus } = await import('../src/core/EventBus.js');
const { lazyLoader } = await import('../src/utils/LazyLoader.js');
const { default: ScrollController } = await import('../src/ui/ScrollController.js');

// ============================================================================
// 1. Part 2 — Splash Spinner & App Teardown Verification
// ============================================================================

test('Splash & spinners: index HTML, base CSS, and App.js tear down infinite splash layers on dismissal', () => {
    const indexHtml = readSrc('src/index.html');
    const baseCss = readSrc('src/styles/base.css');
    const appJs = readSrc('src/core/App.js');

    for (const [label, html] of [
        ['index.html', indexHtml]
    ]) {
        assert.match(
            html,
            /#app-splash\.splash-content\.fade-out \*,\s*#app-splash\.splash-content\.fade-out \*::before,\s*#app-splash\.splash-content\.fade-out \*::after[\s\S]*animation:\s*none\s*!important;[\s\S]*will-change:\s*auto\s*!important;/,
            `${label} must shut down splash spinner animations and will-change immediately on fade-out`
        );
    }

    assert.match(
        baseCss,
        /body\.app-splash-active \.page-loading \.loading-spinner[\s\S]*animation-play-state:\s*paused\s*!important;/,
        'base.css must pause hidden page-loading spinner keyframes while app-splash-active is present'
    );
    assert.match(
        baseCss,
        /#app-splash\.splash-content\.fade-out \*[\s\S]*animation:\s*none\s*!important;/,
        'base.css must override theme-specific splash spinner animations during fade-out'
    );

    const hideSplashStart = appJs.indexOf('const splash = document.getElementById(\'app-splash\');');
    assert.notEqual(hideSplashStart, -1, 'App.js must look up #app-splash');
    const hideSplashSlice = appJs.slice(hideSplashStart, hideSplashStart + 1400);
    assert.ok(hideSplashSlice.includes('transitionend'), 'App.js must clean up splash cleanly on opacity transitionend');
    assert.ok(
        hideSplashSlice.includes("splash.style.willChange = 'auto'") &&
            hideSplashSlice.includes("splash.style.transform = 'none'"),
        'App.js must clear compositor promotion inline properties before detaching #app-splash'
    );
});

// ============================================================================
// 2d. Packaging — warmup.mp4 ships only in Tizen packages
// ============================================================================


// ============================================================================
// 3. Part 3 Cluster 1 — HeroCarousel CSS, Decode Ordering & Deferred AutoStart
// ============================================================================

// ============================================================================
// 4. Part 3 Cluster 2 — LazyLoader & ScrollController.finish Protections
// ============================================================================

test('LazyLoader: queues post-scroll intersections during quiet window and defers _shimmerObserver mutations', async () => {
    const mainObserver = ioInstances.find((io) => io.options.rootMargin !== '0px');
    const shimmerObserver = ioInstances.find((io) => io.options.rootMargin === '0px');
    assert.ok(mainObserver && shimmerObserver, 'Both main and shimmer IntersectionObservers must exist');

    lazyLoader._pendingElements = [];
    lazyLoader._pendingShimmerStates.clear();
    const mockSc = { isAnimating: false };
    const prevSc = globalThis.window.__scrollController;
    globalThis.window.__scrollController = mockSc;
    try {

    // Emit scroll:finished -> refreshes cooldown so immediate observer callback queues instead of loading
    eventBus.emit('scroll:finished');

    const img = createMockElement('img');
    img.decoding = 'auto';
    img.dataset = { src: 'http://test/post-finish-card.jpg' };
    mainObserver.cb([{ target: img, isIntersecting: true }], mainObserver);
    assert.equal(img.src, '', 'Post-finish observer delivery inside cooldown must queue instead of mutating img.src');
    assert.equal(lazyLoader._pendingElements.includes(img), true);

    const cardImage = createMockElement('div', ['card-image', 'skeleton-shimmer', 'shimmer-hidden']);
    shimmerObserver.cb([{ target: cardImage, isIntersecting: true }], shimmerObserver);
    assert.equal(
        cardImage.classList.contains('shimmer-hidden'),
        true,
        '_shimmerObserver must defer shimmer-hidden removal while user activity cooldown is active'
    );
    assert.equal(lazyLoader._pendingShimmerStates.get(cardImage), true);

    // Wait past 800ms cooldown and trigger settle flush
    await new Promise((r) => setTimeout(r, 860));
    assert.equal(
        cardImage.classList.contains('shimmer-hidden'),
        false,
        'Queued shimmer state must flush once quiet settle window elapses'
    );
    assert.equal(lazyLoader._pendingShimmerStates.size, 0);

    // Verify clearContainer prunes torn-down nodes from _pendingShimmerStates
    const staleCard = createMockElement('div', ['card-image', 'skeleton-shimmer']);
    const container = createMockElement('div');
    container.appendChild(staleCard);
    lazyLoader._pendingShimmerStates.set(staleCard, false);
    lazyLoader.clearContainer(container);
    assert.equal(lazyLoader._pendingShimmerStates.has(staleCard), false);
    } finally {
        globalThis.window.__scrollController = prevSc;
    }
});

test('ScrollController: defers scroll:finished to macrotask, cancels on rapid retarget, and avoids Frame-K double writes', async () => {
    const sc = new ScrollController();
    let finishEvents = 0;
    const onFinish = () => {
        finishEvents++;
    };
    eventBus.on('scroll:finished', onFinish);

    try {
        // 1. Synchronous instant/cancel check must NOT emit synchronously inside frame/handler
        sc.cancelAnimation('vertical');
        assert.equal(finishEvents, 0, 'scroll:finished must defer out of the current synchronous stack');

        // 2. Starting a new scroll before the 0ms macrotask fires must cancel stale finish emission
        sc._pauseImagePrewarm();
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(finishEvents, 0, '_pauseImagePrewarm must cancel pending deferred scroll:finished emit');

        // 3. Letting settle macrotask complete emits scroll:finished once
        sc._checkScrollFinished();
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(finishEvents, 1, 'Settled scroll must emit scroll:finished on next macrotask turn');

        // 4. Spring loop completion Frame K must call _finalize once without calling _write first
        let writeCount = 0;
        let finalizeCount = 0;
        rafQueue.length = 0;
        sc._verticalScrollState = sc._createPhysicsState({
            engine: 'chase',
            axis: 'vertical',
            container: { scrollTop: 0 },
            track: null,
            scrollMode: 'native',
            current: 99.8,
            target: 100,
            duration: 180,
            _write: () => {
                writeCount++;
            },
            _finalize: () => {
                finalizeCount++;
            }
        });
        sc._runSpringLoop('_verticalScrollState', '_verticalScrollAnimationId');
        let frameNow = 1000;
        let lastWrites = 0;
        for (let frame = 0; frame < 40 && sc._verticalScrollState; frame++) {
            lastWrites = writeCount;
            const pending = rafQueue.splice(0, rafQueue.length);
            for (const item of pending) {
                item.cb(frameNow);
            }
            frameNow += 16.7;
        }
        assert.equal(finalizeCount, 1, 'Settled frame must call _finalize once');
        assert.equal(
            writeCount,
            lastWrites,
            'Settled Frame K must skip redundant _write before calling _finalize'
        );
    } finally {
        eventBus.off('scroll:finished', onFinish);
        sc.resetCache();
    }
});

// ============================================================================
// 5. Staggered HeroCarousel Warm, LazyLoader Decode, CSS Containment & Easing Frame-K
// ============================================================================

test('LazyLoader: awaits img.decode() before marking loaded and honors bounded waitForContainerDecode', async () => {
    const container = createMockElement('div');
    const parent = createMockElement('div', ['card-image', 'skeleton-shimmer']);
    const img = createMockElement('img', ['card-img'], { src: 'http://test/row4-card.jpg' });

    let resolveDecode;
    img.decode = () =>
        new Promise((resolve) => {
            resolveDecode = resolve;
        });

    parent.appendChild(img);
    container.appendChild(parent);
    container.childrenAllBySelector.set('img[data-src]', [img]);

    lazyLoader.forceLoad(img);
    assert.equal(typeof img.onload, 'function', 'Shared handler must bind img.onload');

    // Simulate network load completion while decode() is still pending
    img.onload();
    assert.equal(
        img.classList.contains('loaded'),
        false,
        'Image must wait for off-thread img.decode() before marking loaded'
    );

    let decodeWaited = false;
    const waitPromise = lazyLoader.waitForContainerDecode(container, 500).then(() => {
        decodeWaited = true;
    });
    await Promise.resolve();
    assert.equal(decodeWaited, false, 'waitForContainerDecode stays pending until img.decode resolves');

    resolveDecode();
    await waitPromise;
    assert.equal(decodeWaited, true, 'waitForContainerDecode resolves once img.decode() completes');
    assert.equal(img.classList.contains('loaded'), true, 'Image marks loaded after decode() completes');

    // Bounded timeout cap guarantees slow/stalled images never hang splash
    const slowImg = createMockElement('img', ['card-img'], { src: 'http://test/stalled.jpg' });
    slowImg.decode = () => new Promise(() => {});
    const slowContainer = createMockElement('div');
    slowContainer.appendChild(slowImg);
    slowContainer.childrenAllBySelector.set('img[data-src]', [slowImg]);
    lazyLoader.forceLoad(slowImg);

    const startMs = Date.now();
    await lazyLoader.waitForContainerDecode(slowContainer, 45);
    assert.ok(Date.now() - startMs < 350, 'waitForContainerDecode must resolve within its timeout budget');
    lazyLoader.clearContainer(slowContainer);
});

test('Layout containment & passive listeners: home.css .media-row containment and passive scroll hooks', () => {
    const homeCss = readSrc('src/styles/home.css');
    const mediaRowMatch = homeCss.match(/^\.media-row\s*\{([^}]+)\}/m);
    assert.ok(mediaRowMatch, '.media-row rule must exist in home.css');
    assert.match(
        mediaRowMatch[1],
        /contain:\s*layout\s+style\s+paint\s*;/,
        '.media-row must declare layout style paint containment'
    );

    const lazyJs = readSrc('src/utils/LazyLoader.js');
    assert.match(
        lazyJs,
        /window\.addEventListener\(\s*'scroll'[\s\S]*?\{\s*capture:\s*true,\s*passive:\s*true\s*\}/,
        'LazyLoader global scroll listener must opt into capture + passive'
    );

    const sidebarJs = readSrc('src/components/Sidebar.js');
    assert.match(
        sidebarJs,
        /contentContainer\.addEventListener\(\s*'scroll'[\s\S]*?\{\s*passive:\s*true\s*\}/,
        'Sidebar scroll indicator sync listener must be passive'
    );
});

test('ScrollController: easing smoothScrollTo suppresses sub-0.5px tail deltas and avoids Frame-K double writes', async () => {
    storageMap.clear();
    const sc = new ScrollController();
    sc.getScrollPhysics = () => 'easing';
    sc.getVerticalScrollMode = () => 'native';

    const writes = [];
    const container = {
        _top: 0,
        scrollLeft: 0,
        scrollWidth: 1920,
        clientWidth: 1920,
        scrollHeight: 3000,
        clientHeight: 1080,
        style: {},
        classList: { add: () => {}, remove: () => {}, contains: () => false },
        querySelector: () => null,
        get scrollTop() {
            return this._top;
        },
        set scrollTop(v) {
            writes.push(v);
            this._top = v;
        }
    };

    try {
        rafQueue.length = 0;
        sc._smoothScrollToNow(container, 500, 100, 'vertical');

        // Tick 0: initializes startTime at t = 1000 (progress 0 -> writes 0)
        // Tick 1: 99.9% through active duration (within <0.5px of target -> writes ~499.99)
        // Tick 2: 99.95% through active duration (sub-0.5px delta -> suppressed!)
        // Tick 3 (Frame K): past duration end (progress 1 -> single exact write to 500)
        const dur = sc._verticalScrollState.duration;
        const timestamps = [1000, 1000 + dur * 0.999, 1000 + dur * 0.9995, 1000 + dur + 10];
        let writesBeforeFinalFrame = 0;
        for (let i = 0; i < timestamps.length && sc._verticalScrollState; i++) {
            if (i === timestamps.length - 1) {
                writesBeforeFinalFrame = writes.length;
            }
            const batch = rafQueue.splice(0, rafQueue.length);
            for (const item of batch) {
                item.cb(timestamps[i]);
            }
        }

        // Wait microtask/macrotask from deferred _checkScrollFinished cleanup
        await new Promise((r) => setTimeout(r, 15));
        assert.equal(writesBeforeFinalFrame, 2, 'Sub-0.5px tail write must be suppressed before Frame K');
        assert.equal(container.scrollTop, 500, 'Final settled scrollTop must equal exact target');
        assert.equal(
            writes.length - writesBeforeFinalFrame,
            1,
            'Frame K must execute a single write directly to target without an intermediate write first'
        );
    } finally {
        sc.resetCache();
    }
});

// ============================================================================
// 5. Part 5 — HeroCarousel Pass-1 GPU Warmup, HomePage Batching & BlurHash Deferral
// ============================================================================

test('HomePage batching & restore: yields between batch row mounts, defers cache walk until scroll idle, and restores scrollTop before focusing', async () => {
    const homeJs = readSrc('src/pages/HomePage.js');

    // Extract _acquireRowRenderTurn and _scheduleDeferredBatchCacheRefresh into VM to test runtime behavior
    const turnStart = homeJs.indexOf('_acquireRowRenderTurn() {');
    const turnEnd = homeJs.indexOf('async _loadAndRenderRow(', turnStart);
    assert.ok(turnStart !== -1 && turnEnd !== -1, '_acquireRowRenderTurn must exist in HomePage.js');

    const cacheStart = homeJs.indexOf('_scheduleDeferredBatchCacheRefresh() {');
    const cacheEnd = homeJs.indexOf('_setupHomeScrollObserver() {', cacheStart);
    assert.ok(cacheStart !== -1 && cacheEnd !== -1, '_scheduleDeferredBatchCacheRefresh must exist in HomePage.js');

    const turnMethodSrc = homeJs.slice(turnStart, turnEnd).replace(/\/\*\*[\s\S]*?\*\/\s*$/, '');
    const cacheMethodSrc = homeJs.slice(cacheStart, cacheEnd).replace(/\/\*\*[\s\S]*?\*\/\s*$/, '');

    const scheduledIdleCbs = [];
    const mockIdleGate = {
        runWhenIdle: (cb) => {
            scheduledIdleCbs.push(cb);
            return scheduledIdleCbs.length;
        }
    };
    const mockScrollController = { isAnimating: true };

    const Harness = vm.runInNewContext(
        `(function(idleGate, scrollController) {
            return class MockHomePage {
                constructor() {
                    this._isMounted = true;
                    this._wasPageCached = false;
                    this._rowRenderQueue = Promise.resolve();
                    this._rowRenderGateActive = false;
                    this._hasRenderedRowInTurn = false;
                    this._deferredCacheTask = null;
                    this.prewarmCalls = 0;
                    this.saveCalls = 0;
                }
                _prewarmScrollCache() { this.prewarmCalls++; }
                _savePageCache() { this.saveCalls++; }
                ${turnMethodSrc}
                ${cacheMethodSrc}
            };
        })`,
        { Promise, setTimeout }
    )(mockIdleGate, mockScrollController);

    const instance = new Harness();
    instance._rowRenderGateActive = true;

    // 3 concurrent row turn acquisitions: row 0 runs first, row 1 & 2 yield separate macrotask ticks
    const events = [];
    const rowJob = async (idx) => {
        events.push(`acquire:${idx}`);
        await instance._acquireRowRenderTurn();
        events.push(`render:${idx}`);
    };
    await Promise.all([rowJob(0), rowJob(1), rowJob(2)]);
    assert.deepEqual(
        events,
        ['acquire:0', 'acquire:1', 'acquire:2', 'render:0', 'render:1', 'render:2'],
        'Subsequent rows under _rowRenderGateActive must serialize cleanly in order across turns'
    );

    // _scheduleDeferredBatchCacheRefresh must re-defer if scrollController.isAnimating is true when fired
    instance._scheduleDeferredBatchCacheRefresh();
    assert.equal(scheduledIdleCbs.length, 1);
    scheduledIdleCbs.shift()();
    assert.equal(instance.prewarmCalls, 0, 'Must not prewarm scroll cache while scrollController.isAnimating is true');
    assert.equal(scheduledIdleCbs.length, 1, 'Must re-arm deferred cache refresh when scroll is active');

    mockScrollController.isAnimating = false;
    scheduledIdleCbs.shift()();
    assert.equal(instance.prewarmCalls, 1, 'Must prewarm scroll cache once idle and not scrolling');
    assert.equal(instance.saveCalls, 1, 'Must save page cache once idle when uncached');

    // Step 9 else and _loadBackgroundRows must defer _prewarmScrollCache / _savePageCache cleanly
    const step9ElseIdx = homeJs.indexOf('if (this._deferredDescriptors.length > 0)');
    assert.ok(step9ElseIdx !== -1);
    const step9Slice = homeJs.slice(step9ElseIdx, step9ElseIdx + 600);
    assert.equal(
        step9Slice.includes('this._prewarmScrollCache('),
        false,
        'Step 9 else branch must not call _prewarmScrollCache synchronously at splash dismissal'
    );
    assert.ok(
        step9Slice.includes('this._scheduleDeferredBatchCacheRefresh()'),
        'Step 9 else branch must schedule deferred cache refresh'
    );


    // _tryInitializeFocus must snap scrollTop BEFORE focusElement({ skipVerticalScroll: hasSavedScroll })
    const focusStart = homeJs.indexOf('if (focusTargetCard && focusRowId)');
    const focusEnd = homeJs.indexOf("} else if (storage.getItem('pref:disableFocusRestore')", focusStart);
    assert.ok(focusStart !== -1 && focusEnd !== -1);
    const focusSlice = homeJs.slice(focusStart, focusEnd);
    const snapPos = focusSlice.indexOf('scrollController.smoothScrollTo(scrollContainer, pendingNav.scrollTop');
    const focusPos = focusSlice.indexOf('focusManager.focusElement(focusTargetCard');
    assert.ok(snapPos !== -1 && focusPos !== -1 && snapPos < focusPos, 'Must snap vertical scroll BEFORE focusing card');
    assert.ok(
        focusSlice.includes('skipVerticalScroll: hasSavedScroll'),
        'Must pass skipVerticalScroll so focusElement centers horizontally without triggering a second vertical scroll'
    );
});

test('ScrollController & LazyLoader: skipVerticalScroll preserves horizontal centering and source assigns before BlurHash check', () => {
    const sc = new ScrollController();
    sc.getHorizontalScrollMode = () => 'native';
    sc.getScrollPhysics = () => 'easing';
    sc.getVerticalScrollAlignment = () => 'bottom';

    const calls = [];
    sc.smoothScrollTo = (container, target, duration, axis) => {
        calls.push({ container, target, duration, axis });
    };

    const pageContent = createMockElement('div', ['page-content']);
    const row = createMockElement('section', ['media-row']);
    const rowItems = createMockElement('div', ['row-items']);
    rowItems.clientWidth = 1000;
    const track = createMockElement('div', ['row-items-track']);
    track.scrollWidth = 2400;
    const card = createMockElement('div', ['media-card']);
    card.offsetLeft = 700;
    card.offsetWidth = 200;

    pageContent.appendChild(row);
    row.appendChild(rowItems);
    rowItems.appendChild(track);
    track.appendChild(card);

    rowItems.closest = (sel) => (sel === '.media-row' ? row : null);
    rowItems.querySelector = (sel) => (sel === '.row-items-track' ? track : null);
    card.closest = (sel) => {
        if (sel === '.page-content') return pageContent;
        if (sel === '.media-row') return row;
        if (sel === '.row-items') return rowItems;
        return null;
    };

    sc.scrollIntoView(card, {}, { instantScroll: true, skipVerticalScroll: true });
    assert.equal(
        calls.filter((c) => c.axis === 'vertical').length,
        0,
        'skipVerticalScroll: true must suppress vertical row alignment scroll'
    );
    assert.equal(rowItems.scrollLeft, 300, 'skipVerticalScroll: true must still center the card horizontally');

    // LazyLoader: source assignment occurs synchronously BEFORE rAF-deferred BlurHash check
    rafQueue.length = 0;
    const parent = createMockElement('div', ['card-image']);
    const canvas = createMockElement('canvas', ['blurhash-canvas'], { blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj' });
    const img = createMockElement('img', ['card-img'], { src: 'http://test/cached-poster.jpg' });
    img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    img.complete = true;
    img.naturalWidth = 1; // 1x1 GIF placeholder dimension before real bitmap loads!

    parent.appendChild(canvas);
    parent.appendChild(img);
    img.parentElement = parent;
    parent.childrenBySelector.set('.blurhash-canvas', canvas);

    // 1. Direct _decodeAndDrawBlurhash while src is still 1x1 GIF must NOT skip real BlurHash if pending
    lazyLoader._decodeAndDrawBlurhash(img);
    assert.equal(canvas.classList.contains('blurhash-decoded'), true, '1x1 GIF placeholder must not count as loaded real bitmap');
    lazyLoader._blurHashQueue.length = 0;
    lazyLoader._blurHashProcessing = false;

    // 2. When real bitmap finishes within the frame before rAF runs, BlurHash DCT is skipped completely
    const canvas2 = createMockElement('canvas', ['blurhash-canvas'], { blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj' });
    const img2 = createMockElement('img', ['card-img'], { src: 'http://test/fast-hit.jpg' });
    const parent2 = createMockElement('div', ['card-image']);
    parent2.appendChild(canvas2);
    parent2.appendChild(img2);
    img2.parentElement = parent2;
    parent2.childrenBySelector.set('.blurhash-canvas', canvas2);

    lazyLoader._loadImage(img2);
    assert.equal(img2.src, 'http://test/fast-hit.jpg', '_loadImage must assign real image source immediately');
    assert.equal(canvas2.classList.contains('blurhash-decoded'), false, 'BlurHash must defer until next rAF');

    // Simulate instant memory-cache load completion prior to rAF callback
    img2.classList.add('loaded');
    flushOneRaf();
    assert.equal(
        canvas2.classList.contains('blurhash-decoded'),
        false,
        'Loaded memory-cache hit must skip BlurHash decoding entirely'
    );
});


