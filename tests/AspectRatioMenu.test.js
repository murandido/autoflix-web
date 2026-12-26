import assert from 'node:assert/strict';
import test from 'node:test';

// Setup environment mocks
globalThis.window = {
    innerWidth: 1920,
    innerHeight: 1080
};
globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {}
};
globalThis.document = {
    addEventListener: () => {},
    documentElement: { clientWidth: 1920, clientHeight: 1080 },
    createElement: () => ({
        classList: { add: () => {}, remove: () => {}, toggle: () => {} },
        addEventListener: () => {},
        querySelectorAll: () => [],
        appendChild: () => {},
        innerHTML: ''
    }),
    body: {
        appendChild: () => {}
    }
};


test('AspectRatioMenu: Retains Zoom option on non-Tizen platforms', async () => {
    // 2. Test non-Tizen platform
    delete globalThis.window.tizen;
    delete globalThis.window.webapis;

    const { platformInfo } = await import('../src/utils/PlatformInfo.js');
    platformInfo._platform = 'web';

    const { default: AspectRatioMenu } = await import('../src/player/osd/AspectRatioMenu.js');

    const mockOsd = {
        player: {
            getAspectRatio: () => 'auto',
            setAspectRatio: () => {}
        },
        _getFocused: () => null,
        _currentFocusRow: 0,
        _currentFocusIndex: 0,
        _updateFocus: () => {}
    };

    const menu = new AspectRatioMenu(mockOsd);
    const optionsOnWeb = menu.options.map(opt => opt.id);

    assert.deepStrictEqual(
        optionsOnWeb,
        ['auto', 'zoom', 'stretch'],
        'On non-Tizen platforms, AspectRatioMenu must retain Auto, Zoom, and Stretch'
    );
});





test('HtmlVideoPlayer: Corrects anamorphic non-square pixel DVD aspect ratio in auto mode', async () => {
    // ------------------------------------------------------------------------
    // HTML5 Video Non-Square Pixel DAR Correction Verification
    // ------------------------------------------------------------------------
    // When interlaced video falls back to HtmlVideoPlayer, browser decoders size
    // <video> elements according to videoWidth / videoHeight (e.g. 720x480 -> 3:2),
    // ignoring PAR/DAR flags. HtmlVideoPlayer must apply explicit letterbox/pillarbox
    // geometry to display 4:3 DVDs correctly without 3:2 stretching.
    // ------------------------------------------------------------------------

    const { HtmlVideoPlayer } = await import('../src/player/core/HtmlVideoPlayer.js');

    const mockStyle = {};
    const mockVideo = {
        videoWidth: 720,
        videoHeight: 480,
        style: mockStyle
    };

    const mockContainer = {
        clientWidth: 1920,
        clientHeight: 1080,
        appendChild: () => {}
    };

    const player = new HtmlVideoPlayer({ container: mockContainer });
    player._videoElement = mockVideo;

    // 1. NTSC DVD remux (720x480, AspectRatio: "4:3")
    player._currentPlayOptions = {
        mediaSource: {
            Width: 720,
            Height: 480,
            MediaStreams: [
                {
                    Type: 'Video',
                    Width: 720,
                    Height: 480,
                    AspectRatio: '4:3'
                }
            ]
        }
    };

    // Auto mode should pillarbox to 1440x1080 at left: 240px with objectFit: fill
    player.setAspectRatio('auto');
    assert.strictEqual(player.getAspectRatio(), 'auto');
    assert.strictEqual(mockStyle.width, '1440px');
    assert.strictEqual(mockStyle.height, '1080px');
    assert.strictEqual(mockStyle.left, '240px');
    assert.strictEqual(mockStyle.top, '0px');
    assert.strictEqual(mockStyle.objectFit, 'fill');

    // 2. Stretch mode should stretch across 100% of container
    player.setAspectRatio('stretch');
    assert.strictEqual(mockStyle.width, '100%');
    assert.strictEqual(mockStyle.height, '100%');
    assert.strictEqual(mockStyle.left, '0px');
    assert.strictEqual(mockStyle.top, '0px');
    assert.strictEqual(mockStyle.objectFit, 'fill');

    // 3. Zoom mode should cover 100% of container
    player.setAspectRatio('zoom');
    assert.strictEqual(mockStyle.width, '100%');
    assert.strictEqual(mockStyle.height, '100%');
    assert.strictEqual(mockStyle.left, '0px');
    assert.strictEqual(mockStyle.top, '0px');
    assert.strictEqual(mockStyle.objectFit, 'cover');

    // 4. Standard 1080p square-pixel content in auto mode
    mockVideo.videoWidth = 1920;
    mockVideo.videoHeight = 1080;
    player._currentPlayOptions = {
        mediaSource: {
            Width: 1920,
            Height: 1080,
            MediaStreams: [
                {
                    Type: 'Video',
                    Width: 1920,
                    Height: 1080,
                    AspectRatio: '16:9'
                }
            ]
        }
    };
    player.setAspectRatio('auto');
    assert.strictEqual(mockStyle.width, '100%');
    assert.strictEqual(mockStyle.height, '100%');
    assert.strictEqual(mockStyle.left, '0px');
    assert.strictEqual(mockStyle.top, '0px');
    assert.strictEqual(mockStyle.objectFit, 'contain');
});

