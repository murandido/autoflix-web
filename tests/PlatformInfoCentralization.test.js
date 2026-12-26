import assert from 'node:assert/strict';
import test from 'node:test';
import { platformInfo } from '../src/utils/PlatformInfo.js';

function detect(userAgent, maxTouchPoints = 0) {
    Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent, maxTouchPoints },
        configurable: true,
        writable: true
    });
    platformInfo.reset();
    return [platformInfo.operatingSystem, platformInfo.browserName, platformInfo.isMobile];
}

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';

test('PlatformInfo: sistema, navegador e celular a partir do user agent', () => {
    const cases = [
        ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36', ['Windows', 'Chrome', false]],
        ['Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0 Safari/537.36 Edg/130.0', ['Windows', 'Edge', false]],
        ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', ['Linux', 'Firefox', false]],
        ['Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/130.0.0.0 Mobile Safari/537.36', ['Android', 'Chrome', true]],
        ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1', ['iOS', 'Safari', true]],
        [`${MAC} Version/18.0 Safari/605.1.15`, ['macOS', 'Safari', false]]
    ];
    for (const [ua, expected] of cases) assert.deepEqual(detect(ua), expected, ua);
});

test('PlatformInfo: iPad que se apresenta como Mac conta como celular', () => {
    assert.equal(detect(`${MAC} Version/18.0 Safari/605.1.15`, 5)[2], true);
});

test('PlatformInfo: recursos do navegador', () => {
    platformInfo.reset();
    assert.equal(platformInfo.hasWasmSupport, true);
    assert.equal(platformInfo.hasWebCodecsSupport, false);

    globalThis.window = { VideoDecoder: class {}, VideoFrame: class {} };
    platformInfo.reset();
    assert.equal(platformInfo.hasWebCodecsSupport, true);
    delete globalThis.window;
});
