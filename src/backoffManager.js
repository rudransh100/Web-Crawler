
const DEFAULT_BACKOFF_OPTIONS = Object.freeze({
    baseDelay: 1000,
    maxDelay: 30000,
    growthFactor: 2,
    jitter: true
});

function calculateBackoffDelay(retryNumber, options = {}) {
    const {
        baseDelay,
        maxDelay,
        growthFactor,
        jitter
    } = {
        ...DEFAULT_BACKOFF_OPTIONS,
        ...options
    };
    if (
        !Number.isSafeInteger(retryNumber) ||
        retryNumber < 1
    ) {
        throw new Error(
            "retryNumber must be a positive integer."
        );
    }
    if (
        !Number.isSafeInteger(baseDelay) ||
        baseDelay < 0
    ) {
        throw new Error("Invalid baseDelay.");
    }
    if (
        !Number.isSafeInteger(maxDelay) ||
        maxDelay < baseDelay ||
        maxDelay > 2147483647
    ) {
        throw new Error("Invalid maxDelay.");
    }
    if (
        !Number.isFinite(growthFactor) ||
        growthFactor < 1
    ) {
        throw new Error("Invalid growthFactor.");
    }

    if (typeof jitter !== "boolean") {
        throw new Error("jitter must be a boolean.");
    }
    if (baseDelay === 0) {
        return 0;
    }
    const exponentialDelay =
        baseDelay * Math.pow(
            growthFactor,
            retryNumber - 1
        );
    const cappedDelay = Math.min(
        exponentialDelay,
        maxDelay
    );

    const jitterAmount = jitter
        ? cappedDelay * 0.25 * Math.random()
        : 0;
    return Math.min(
        Math.floor(cappedDelay + jitterAmount),
        maxDelay
    );
}

module.exports = {
    calculateBackoffDelay,
    DEFAULT_BACKOFF_OPTIONS
};
