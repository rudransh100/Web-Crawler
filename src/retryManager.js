
const {
    classifyHttpStatus,
    classifyNetworkError
} = require("./errorClassifier");

const {
    calculateBackoffDelay,
    DEFAULT_BACKOFF_OPTIONS
} = require("./backoffManager");

const { getHostKey } = require("./rateLimiter");

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAY = 1000;
const DEFAULT_MAX_RETRY_AFTER = 300000;

function sleep(milliseconds) {
    return new Promise(resolve => {
        setTimeout(resolve, milliseconds);
    });
}

function getRetryAfterHeader(headers) {
    if (!headers || typeof headers !== "object") {
        return null;
    }

    for (const [key, value] of Object.entries(headers)) {
        if (key.toLowerCase() === "retry-after") {
            return value ?? null;
        }
    }

    return null;
}

function parseRetryAfter(value, now = Date.now()) {
    if (!Number.isSafeInteger(now) || now < 0) {
        throw new Error("Invalid current timestamp.");
    }

    if (
        typeof value !== "string" &&
        typeof value !== "number"
    ) {
        return null;
    }

    const headerValue = String(value).trim();

    if (!headerValue) {
        return null;
    }

    // Format 1: Delay in seconds.
    if (/^\d+$/.test(headerValue)) {
        const milliseconds = Number(headerValue) * 1000;

        if (!Number.isSafeInteger(milliseconds)) {
            return null;
        }

        return milliseconds;
    }

    // Format 2: Standard HTTP date.
    const httpDatePattern =
        /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/;

    if (!httpDatePattern.test(headerValue)) {
        return null;
    }

    const retryTimestamp = Date.parse(headerValue);

    if (!Number.isFinite(retryTimestamp)) {
        return null;
    }

    if (
        new Date(retryTimestamp).toUTCString() !==
        headerValue
    ) {
        return null;
    }

    return Math.max(0, retryTimestamp - now);
}

async function executeWithRetry(requestFn, options = {}) {
    const {
        maxRetries = DEFAULT_MAX_RETRIES,
        retryDelay = DEFAULT_RETRY_DELAY,
        remainingRequests = Infinity,
        maxDelay = DEFAULT_BACKOFF_OPTIONS.maxDelay,
        growthFactor = DEFAULT_BACKOFF_OPTIONS.growthFactor,
        jitter = DEFAULT_BACKOFF_OPTIONS.jitter,
        maxRetryAfter = DEFAULT_MAX_RETRY_AFTER,
        retryRateLimited = false,
        rateLimiter = null,
        url = null
    } = options;

    // Validate configuration.
    if (typeof requestFn !== "function") {
        throw new TypeError(
            "requestFn must be a function."
        );
    }

    if (
        !Number.isSafeInteger(maxRetries) ||
        maxRetries < 0
    ) {
        throw new Error(
            "maxRetries must be a non-negative integer."
        );
    }

    if (
        !Number.isSafeInteger(retryDelay) ||
        retryDelay < 0 ||
        retryDelay > 2147483647
    ) {
        throw new Error("Invalid retryDelay.");
    }

    if (
        remainingRequests !== Infinity &&
        (
            !Number.isSafeInteger(remainingRequests) ||
            remainingRequests < 0
        )
    ) {
        throw new Error("Invalid remainingRequests.");
    }

    if (
        !Number.isSafeInteger(maxRetryAfter) ||
        maxRetryAfter < 0 ||
        maxRetryAfter > 2147483647
    ) {
        throw new Error("Invalid maxRetryAfter.");
    }

    if (typeof retryRateLimited !== "boolean") {
        throw new Error(
            "retryRateLimited must be a boolean."
        );
    }

    // Validate optional rate limiter.
    if (rateLimiter !== null) {
        if (
            typeof rateLimiter.acquire !== "function" ||
            typeof rateLimiter.pauseHost !== "function"
        ) {
            throw new Error("Invalid rate limiter.");
        }

        if (typeof url !== "string" || !url.trim()) {
            throw new Error(
                "A URL is required when using a rate limiter."
            );
        }

        // Validate URL and supported protocol.
        getHostKey(url);
    }

    const backoffOptions = {
        baseDelay: retryDelay,
        maxDelay,
        growthFactor,
        jitter
    };

    // Validate backoff settings before sending any request.
    calculateBackoffDelay(1, backoffOptions);

    const retryDelays = [];

    let attempts = 0;
    let response = null;
    let error = null;
    let classification = null;
    let retryAfterDelay = null;

    function createOutcome(success, stopReason) {
        return {
            success,
            response,
            error,
            classification,
            attempts,
            retries: Math.max(0, attempts - 1),
            retryDelays: [...retryDelays],
            retryAfterDelay,

            requiresHostStop:
                classification?.category ===
                    "ACCESS_RESTRICTED" ||
                classification?.category ===
                    "POSSIBLE_BLOCK" ||
                (
                    classification?.category ===
                        "RATE_LIMITED" &&
                    !success
                ) ||
                stopReason === "INVALID_RETRY_AFTER" ||
                stopReason === "RETRY_AFTER_TOO_LONG",

            stopReason
        };
    }


    if (remainingRequests === 0) {
        return createOutcome(
            false,
            "REQUEST_BUDGET_EXHAUSTED"
        );
    }

    while (true) {

        if (rateLimiter !== null) {
            await rateLimiter.acquire(url);
        }

        attempts++;

        response = null;
        error = null;
        retryAfterDelay = null;

        try {
            response = await requestFn();
        } catch (requestError) {
            error = requestError;
        }

        if (response) {
            classification = classifyHttpStatus(
                response.status
            );
        } else {
            classification = classifyNetworkError(
                error
            );
        }

        if (classification.category === "SUCCESS") {
            return createOutcome(true, "SUCCESS");
        }
        const retryAfterHeader = getRetryAfterHeader(
            response?.headers
        );

        retryAfterDelay = parseRetryAfter(
            retryAfterHeader
        );

        if (
            rateLimiter !== null &&
            retryAfterDelay !== null
        ) {
            rateLimiter.pauseHost(
                url,
                retryAfterDelay
            );
        }

        const canRetryRateLimited =
            response?.status === 429 &&
            retryRateLimited &&
            retryAfterDelay !== null;

        if (
            !classification.retryable &&
            !canRetryRateLimited
        ) {
            return createOutcome(
                false,
                "NON_RETRYABLE_FAILURE"
            );
        }

        if (
            retryAfterHeader !== null &&
            retryAfterDelay === null
        ) {
            return createOutcome(
                false,
                "INVALID_RETRY_AFTER"
            );
        }

        if (
            retryAfterDelay !== null &&
            retryAfterDelay > maxRetryAfter
        ) {
            return createOutcome(
                false,
                "RETRY_AFTER_TOO_LONG"
            );
        }

        if (attempts >= remainingRequests) {
            return createOutcome(
                false,
                "REQUEST_BUDGET_EXHAUSTED"
            );
        }

        if (attempts - 1 >= maxRetries) {
            return createOutcome(
                false,
                "MAX_RETRIES_REACHED"
            );
        }

        const backoffDelay = calculateBackoffDelay(
            attempts,
            backoffOptions
        );

        const calculatedDelay = Math.max(
            backoffDelay,
            retryAfterDelay ?? 0
        );

        retryDelays.push(calculatedDelay);

        console.log(
            `Retry ${attempts}/${maxRetries} ` +
            `after ${calculatedDelay} ms. ` +
            `Reason: ${classification.reason}`
        );

        if (retryAfterDelay !== null) {
            console.log(
                `Server Retry-After: ${retryAfterDelay} ms`
            );
        }

        await sleep(calculatedDelay);
    }
}

module.exports = {
    executeWithRetry,
    getRetryAfterHeader,
    parseRetryAfter,
    DEFAULT_MAX_RETRIES,
    DEFAULT_RETRY_DELAY,
    DEFAULT_MAX_RETRY_AFTER
};
