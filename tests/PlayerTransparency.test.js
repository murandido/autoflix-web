import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * ============================================================================
 * Hardware Overlay Video Playback Transparency Test Suite
 * ============================================================================
 * Samsung Tizen (AVPlay) and LG webOS render hardware-accelerated video on a
 * dedicated video plane positioned physically behind the webview DOM window.
 *
 * For native playback to render without a pitch-black screen, the root HTML
 * element, body, and all structural wrappers must be completely transparent
 * whenever the '.player-active' class is applied during playback.
 *
 * This test suite asserts that theme-level rules (such as Ambient Glow) do not
 * inadvertently paint an opaque background on the <html> node during playback.
 * ============================================================================
 */


test('Hardware Transparency: base.css defines robust selector for html.player-active across all themes', () => {
    // Read baseline stylesheet from source
    const baseCssPath = path.resolve('src/styles/base.css');
    const baseCss = fs.readFileSync(baseCssPath, 'utf8');

    // Ensure base.css targets html.player-active[data-theme-mode] with transparent !important
    assert.match(
        baseCss,
        /html\.player-active\[data-theme-mode\]/,
        'base.css must define html.player-active[data-theme-mode] selector'
    );

    assert.match(
        baseCss,
        /html\.player-active\[data-theme-mode\].*?background-color:\s*transparent\s*!important;/s,
        'base.css must enforce transparent background-color for active player across all themes'
    );
});

test('Hardware Transparency: index.html critical inline style covers data-theme-mode transparency', () => {
    // Read index.html from source
    const indexHtmlPath = path.resolve('src/index.html');
    const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');

    // Ensure critical inline CSS includes attribute-scoped player-active transparency
    assert.match(
        indexHtml,
        /html\.player-active\[data-theme-mode\]/,
        'index.html inline style must include html.player-active[data-theme-mode]'
    );
});


test('Hardware Transparency: player-page.css scopes webOS video element with transparent background', () => {
    // Read player page stylesheet directly from source
    const playerPageCssPath = path.resolve('src/styles/player-page.css');
    const playerPageCss = fs.readFileSync(playerPageCssPath, 'utf8');

    // On LG webOS, hardware video decoding (AV1 / 4K HEVC) renders on the native VDC
    // video plane behind the Chromium webview. The <video> element must have an explicitly
    // transparent background so it does not mask the hardware overlay with an opaque black quad.
    assert.match(
        playerPageCss,
        /html\[data-platform="webos"\]\s+\.player-container\s+video\s*\{[^}]*background(-color)?:\s*transparent\s*!important;/s,
        'player-page.css must define transparent background for html[data-platform="webos"] .player-container video'
    );
});

