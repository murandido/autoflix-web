import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

/**
 * ============================================================================
 * PCM Audio in Video & Transcoding Fallback Test Suite
 * ============================================================================
 * Verifies that:
 * PCM/WAV audio inside a video only plays natively on the Movi backend.
 * 4. autoTranscodeOnError defaults to true and is properly toggleable.
 * ============================================================================
 */

const storageMap = new Map();
globalThis.localStorage = {
    getItem: (key) => storageMap.get(key) || null,
    setItem: (key, val) => storageMap.set(key, String(val)),
    removeItem: (key) => storageMap.delete(key),
    clear: () => storageMap.clear()
};

globalThis.document = {
    createElement: () => ({
        canPlayType: () => ''
    })
};

globalThis.screen = { width: 1920, height: 1080 };
try {
    Object.defineProperty(globalThis.navigator, 'userAgent', {
        value: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36',
        configurable: true
    });
} catch (e) {
    // Ignore if not configurable
}
globalThis.window = globalThis;

const { PlayerSettings } = await import('../src/utils/PlayerSettings.js');

test('PlayerSettings: autoTranscodeOnError defaults to true', () => {
    storageMap.delete('autoTranscodeOnError');
    assert.strictEqual(
        PlayerSettings.get('autoTranscodeOnError'),
        true,
        'autoTranscodeOnError must be enabled by default'
    );
});



test('JellyfinPlayer: PCM in video only plays natively on the Movi backend', () => {
    // Load StreamUtils.js in VM context to test isAudioTrackNativelyPlayable
    // (the helper lives there since the DetailsPage decoupling refactor)
    const source = readFileSync('./src/player/core/StreamUtils.js', 'utf8');

    function createSandbox(settings, platform = { isTizen: true, isWebOS: false }) {
        const currentSettings = { ...settings };
        const sandbox = {
            console,
            PlayerSettings: {
                get: (k) => currentSettings[k],
                set: (k, v) => { currentSettings[k] = v; }
            },
            getDeviceCapabilities: () => ({ ac3: true, eac3: true }),
            platformInfo: platform,
            AUDIO_FALLBACK_STORAGE_KEYS: {},
            storage: {
                getItem: () => null,
                setItem: () => {},
                removeItem: () => {}
            },
            log: { info() {}, debug() {}, warn() {}, error() {} },
            MediaHelper: { getTranscodeStatus: () => ({ isVideoDirect: true, isAudioDirect: true }) },
            languageManager: { normalizeLanguage: (lang) => lang }
        };

        const normalizedSource = source.replace(/\r\n/g, '\n');
        const code = `
            ${normalizedSource.slice(
                normalizedSource.indexOf('export const isTrueHdSupported =')
            ).replace(/export /g, '')}
            ({ isAudioTrackNativelyPlayable });
        `;

        const ctx = vm.createContext(sandbox);
        const script = new vm.Script(code);
        return script.runInContext(ctx);
    }

    const { isAudioTrackNativelyPlayable } = createSandbox({}, {});
    for (const Codec of ['pcm_s16le', 'wav']) {
        assert.strictEqual(isAudioTrackNativelyPlayable({ Codec }, { Container: 'mkv' }, 'html5'), false, Codec);
        assert.strictEqual(isAudioTrackNativelyPlayable({ Codec }, { Container: 'mkv' }, 'movi'), true, Codec);
    }
});
