/**
 * Relógio da interface.
 *
 * Por padrão é o do próprio navegador. Se o usuário escolher, é o do servidor
 * Jellyfin: a diferença é medida em /GetUTCTime e ancorada em performance.now(),
 * então mudar a hora do computador não a altera.
 */

import { api } from '../api/index.js';
import { eventBus } from '../core/EventBus.js';
import { logger } from './Logger.js';
import { PlayerSettings } from './PlayerSettings.js';

const log = logger.create('TimeManager');

const SYNC_INTERVAL_MS = 15 * 60 * 1000;

class TimeManager {
    constructor() {
        // { serverEpochMs, perfMs, offsetMs }
        this._serverAnchor = null;
        this._isServerSynced = false;
        this._syncTimer = null;
        this._isSyncing = false;
    }

    /** Liga a sincronização com o servidor aos eventos do app e a um intervalo. */
    init() {
        const sync = () => this.syncServerTime();
        eventBus.on('auth:success', sync);
        eventBus.on('api:ready', sync);
        eventBus.on('network:online', sync);
        eventBus.on('pref:timeSource', (source) => {
            if (source === 'server') sync();
        });
        eventBus.on('pref:timeZoneOffset', () => eventBus.emit('time:synced'));

        sync();
        clearInterval(this._syncTimer);
        this._syncTimer = setInterval(sync, SYNC_INTERVAL_MS);
    }

    /**
     * Synchronizes local high-precision clock against the connected Jellyfin server.
     * Uses NTP-style calculation over /GetUTCTime to derive network delay and offset.
     * @returns {Promise<boolean>}
     */
    async syncServerTime() {
        if (this._isSyncing) return false;
        if (!api || typeof api.getServerTime !== 'function') return false;

        this._isSyncing = true;
        const t0 = Date.now();

        try {
            // GET /GetUTCTime returns RequestReceptionTime and ResponseTransmissionTime
            const response = await api.getServerTime();
            const t3 = Date.now();

            let receptionMs = Date.parse(response?.RequestReceptionTime);
            let transmissionMs = Date.parse(response?.ResponseTransmissionTime);

            // Handle servers returning a single timestamp string or alternative field
            if (isNaN(receptionMs) || isNaN(transmissionMs)) {
                if (typeof response === 'string') {
                    const parsed = Date.parse(response);
                    if (!isNaN(parsed)) {
                        receptionMs = parsed;
                        transmissionMs = parsed;
                    }
                } else if (response && typeof response === 'object') {
                    const candidate = response.ServerTime || response.Time || response.DateTime || response.UtcTime;
                    if (candidate) {
                        const parsed = Date.parse(candidate);
                        if (!isNaN(parsed)) {
                            receptionMs = parsed;
                            transmissionMs = parsed;
                        }
                    }
                }
            }

            if (!isNaN(receptionMs) && !isNaN(transmissionMs)) {
                // Classic NTP delay and clock offset computation
                const roundTrip = t3 - t0;
                const serverProcessing = transmissionMs - receptionMs;
                const networkDelay = Math.max(0, (roundTrip - serverProcessing) / 2);
                const estimatedServerEpoch = transmissionMs + networkDelay;

                // Anchor server time against high-resolution monotonic timer
                this._serverAnchor = {
                    serverEpochMs: estimatedServerEpoch,
                    perfMs: performance.now(),
                    offsetMs: estimatedServerEpoch - t3
                };
                this._isServerSynced = true;

                log.info(
                    `Server time synchronized — offset: ${this._serverAnchor.offsetMs}ms, ` +
                        `rtt: ${roundTrip}ms, delay: ${networkDelay.toFixed(1)}ms`
                );

                // Notify all live clock displays (GlobalClock, MobileNav, OSD) to immediately re-render
                if (typeof eventBus !== 'undefined' && typeof eventBus.emit === 'function') {
                    eventBus.emit('time:synced');
                }
                return true;
            } else {
                log.debug('Server response did not contain parseable timestamps:', response);
            }
        } catch (error) {
            log.debug('Server time synchronization skipped/failed:', error?.message || error);
        } finally {
            this._isSyncing = false;
        }

        return false;
    }

    /**
     * Hora atual segundo a preferência `timeSource`: 'browser' (padrão) ou 'server'.
     * @returns {Date}
     */
    now() {
        const source = PlayerSettings.get('timeSource') || 'browser';

        // --------------------------------------------------------------------
        // Strategy: Jellyfin Server Monotonic Anchor
        // --------------------------------------------------------------------
        if (source === 'server') {
            if (this._isServerSynced && this._serverAnchor) {
                try {
                    // Elapsed high-resolution monotonic time since the last server sync
                    const elapsed = performance.now() - this._serverAnchor.perfMs;
                    const serverUtcEpoch = this._serverAnchor.serverEpochMs + elapsed;

                    // Browser runtime local timezone offset in minutes West of GMT (e.g. -180 for UTC+3, -120 for UTC+2, 0 for UTC)
                    const browserOffsetMinutes = new Date().getTimezoneOffset();

                    // Retrieve user-configured timezone offset preference
                    // Value can be 'auto' or offset in minutes East of UTC as string (e.g. '120' for UTC+2, '-300' for UTC-5)
                    const selectedTz =
                        (typeof PlayerSettings !== 'undefined' && PlayerSettings.get('timeZoneOffset')) || 'auto';
                    let targetOffsetEastMinutes = null;

                    // Parse manual UTC offset if explicitly selected
                    if (selectedTz !== 'auto') {
                        const parsed = parseInt(selectedTz, 10);
                        if (!isNaN(parsed)) {
                            targetOffsetEastMinutes = parsed;
                        }
                    }

                    // If 'auto' or parsing was not applicable, use the browser's local timezone
                    if (targetOffsetEastMinutes === null) {
                        targetOffsetEastMinutes = -browserOffsetMinutes;
                    }

                    /*
                     * Universal Local Time Alignment Formula
                     * -------------------------------------------------------------------------
                     * When formatting a Date instance, the host JavaScript runtime computes:
                     *   displayedTime = epochMs - (browserOffsetMinutes * 60000)
                     *
                     * We require the displayed time to accurately reflect the desired timezone:
                     *   displayedTime = serverUtcEpoch + (targetOffsetEastMinutes * 60000)
                     *
                     * Equating both expressions yields the required runtime timestamp:
                     *   epochMs = serverUtcEpoch + (targetOffsetEastMinutes + browserOffsetMinutes) * 60000
                     * -------------------------------------------------------------------------
                     */
                    const adjustmentMs = (targetOffsetEastMinutes + browserOffsetMinutes) * 60 * 1000;

                    return new Date(serverUtcEpoch + adjustmentMs);
                } catch (err) {
                    log.warn('Server anchor calculation failed:', err);
                }
            }

            // Fallback to standard browser date if server sync is still pending
            return new Date();
        }

        // --------------------------------------------------------------------
        // Strategy: Standard Browser JavaScript Engine (Default: 'browser')
        // --------------------------------------------------------------------
        return new Date();
    }

    /**
     * Convenient helper returning the current epoch millisecond timestamp.
     * @returns {number}
     */
    getTime() {
        return this.now().getTime();
    }
}

// Export singleton instance
export const timeManager = new TimeManager();
export default timeManager;
