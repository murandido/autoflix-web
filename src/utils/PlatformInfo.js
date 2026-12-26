/**
 * Informações do navegador em que o cliente está rodando.
 *
 * O cliente é só web: não há detecção de TV nem de aplicativo empacotado. O que
 * varia é celular/tablet contra computador, e quais recursos o navegador oferece.
 * Tudo é avaliado uma vez e guardado.
 */

/**
 * @param {string} ua
 * @returns {string}
 */
function detectOperatingSystem(ua) {
    if (/Android/i.test(ua)) return 'Android';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Macintosh|Mac OS X/i.test(ua)) return 'macOS';
    if (/Linux|X11|CrOS/i.test(ua)) return 'Linux';
    return 'Unknown';
}

/**
 * @param {string} ua
 * @returns {string}
 */
function detectBrowserName(ua) {
    if (/Edg(A|iOS)?\//.test(ua)) return 'Edge';
    if (/Firefox\/|FxiOS\//.test(ua)) return 'Firefox';
    if (/Chrome\/|CriOS\//.test(ua)) return 'Chrome';
    if (/Safari\//.test(ua)) return 'Safari';
    return 'Browser';
}

/**
 * Celular ou tablet. O iPadOS se apresenta como Mac, e só o toque múltiplo o
 * denuncia: nenhum Mac tem tela sensível.
 *
 * @param {string} ua
 * @param {number} touchPoints
 * @returns {boolean}
 */
function detectMobile(ua, touchPoints) {
    return /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
}

class PlatformInfo {
    constructor() {
        this.reset();
    }

    /** Refaz a detecção (usado pelos testes, que trocam o `navigator`). */
    reset() {
        const source = typeof navigator !== 'undefined' ? navigator : {};
        const ua = source.userAgent || '';
        this.operatingSystem = detectOperatingSystem(ua);
        this.browserName = detectBrowserName(ua);
        this.isMobile = detectMobile(ua, source.maxTouchPoints || 0);
        this._hasWasmSupport = undefined;
        this._hasWebCodecsSupport = undefined;
    }

    /** @returns {boolean} O navegador compila e executa WebAssembly (legendas ASS). */
    get hasWasmSupport() {
        if (this._hasWasmSupport === undefined) {
            try {
                const module = new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
                this._hasWasmSupport = new WebAssembly.Instance(module) instanceof WebAssembly.Instance;
            } catch {
                this._hasWasmSupport = false;
            }
        }
        return this._hasWasmSupport;
    }

    /** @returns {boolean} O navegador tem WebCodecs, exigido pelo player alternativo (Movi). */
    get hasWebCodecsSupport() {
        if (this._hasWebCodecsSupport === undefined) {
            this._hasWebCodecsSupport =
                typeof window !== 'undefined' &&
                typeof window.VideoDecoder === 'function' &&
                typeof window.VideoFrame === 'function';
        }
        return this._hasWebCodecsSupport;
    }
}

export const platformInfo = new PlatformInfo();
