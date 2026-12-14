
const { performance } = require("node:perf_hooks");

const DEFAULT_MIN_INTERVAL = 2000;
const MAX_TIMER_DELAY = 2147483647;

function sleep(milliseconds) {
    return new Promise(resolve => {
        setTimeout(resolve, milliseconds);
    });
}

function validateDelay(value, name) {
    if (
        !Number.isSafeInteger(value) ||
        value < 0
    ) {
        throw new Error(
            `${name} must be a non-negative integer.`
        );
    }
}

/**
 * Extracts a hostname from an HTTP or HTTPS URL.
 */
function getHostKey(url) {
    const parsed = new URL(url);

    if (
        parsed.protocol !== "http:" &&
        parsed.protocol !== "https:"
    ) {
        throw new Error("Unsupported URL protocol.");
    }

    return parsed.hostname;
}

/**
 * Creates an independent host-based rate limiter.
 */
function createRateLimiter(options = {}) {
    const {
        minInterval = DEFAULT_MIN_INTERVAL
    } = options;

    validateDelay(minInterval, "minInterval");

    const hostStates = new Map();

    /**
     * Creates or retrieves state for a hostname.
     */
    function getHostState(url) {
        const host = getHostKey(url);

        if (!hostStates.has(host)) {
            hostStates.set(host, {
                lastRequestTime: null,
                blockedUntil: 0,
                minInterval,
                tail: Promise.resolve()
            });
        }

        return hostStates.get(host);
    }

    /**
     * Configures the minimum interval for a host.
     */
    function setHostInterval(url, interval) {
        validateDelay(interval, "interval");

        const state = getHostState(url);

        state.minInterval = Math.max(
            minInterval,
            interval
        );
    }

    /**
     * Calculates the remaining waiting period.
     */
    function getRemainingDelay(url) {
        const state = getHostState(url);
        const now = performance.now();

        const intervalDeadline =
            state.lastRequestTime === null
                ? 0
                : state.lastRequestTime +
                  state.minInterval;

        const nextAllowedTime = Math.max(
            intervalDeadline,
            state.blockedUntil
        );

        return Math.max(
            0,
            Math.ceil(nextAllowedTime - now)
        );
    }

    /**
     * Temporarily pauses requests to a hostname.
     */
    function pauseHost(url, delay) {
        validateDelay(delay, "pause delay");

        const state = getHostState(url);

        state.blockedUntil = Math.max(
            state.blockedUntil,
            performance.now() + delay
        );
    }

    /**
     * Waits until the hostname permits another request.
     *
     * Concurrent callers are coordinated through
     * a promise-based queue.
     */
    async function acquire(url) {
        const state = getHostState(url);

        const previous = state.tail;

        let release;

        state.tail = new Promise(resolve => {
            release = resolve;
        });

        try {
            // Wait for the preceding caller.
            await previous;

            // Recheck deadlines after every wait.
            while (true) {
                const remaining =
                    getRemainingDelay(url);

                if (remaining === 0) {
                    break;
                }

                await sleep(
                    Math.min(
                        remaining,
                        MAX_TIMER_DELAY
                    )
                );
            }

            // Record the request permission time.
            state.lastRequestTime =
                performance.now();

            return state.lastRequestTime;

        } finally {
            // Allow the next caller to proceed.
            release();
        }
    }

    /**
     * Returns host timing information.
     */
    function getHostInfo(url) {
        const state = getHostState(url);

        return {
            hostname: getHostKey(url),
            minInterval: state.minInterval,
            lastRequestTime: state.lastRequestTime,
            blockedUntil: state.blockedUntil,
            remainingDelay: getRemainingDelay(url)
        };
    }

    return {
        acquire,
        pauseHost,
        setHostInterval,
        getRemainingDelay,
        getHostInfo
    };
}

module.exports = {
    createRateLimiter,
    getHostKey,
    DEFAULT_MIN_INTERVAL
};
