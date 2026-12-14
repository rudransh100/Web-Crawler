
const DEFAULT_TRAP_LIMITS = Object.freeze({
    maxUrlLength: 2048,
    maxPathDepth: 15,
    maxQueryParams: 10,
    maxRepeatedSegments: 3,
    maxPaginationValue: 100,
    maxVariantsPerPath: 50
});

function detectCrawlerTrap(url, options = {}) {
    const limits = {
        ...DEFAULT_TRAP_LIMITS,
        ...options
    };

    const reject = reason => ({
        isTrap: true,
        reason
    });

    let parsed;

    try {
        parsed = new URL(url);
    } catch {
        return reject("INVALID_URL");
    }

    if (!["http:", "https:"].includes(parsed.protocol)) {
        return reject("UNSUPPORTED_PROTOCOL");
    }

    // Rule 1: Excessive URL length.
    if (url.length > limits.maxUrlLength) {
        return reject("URL_TOO_LONG");
    }

    const segments = parsed.pathname
        .split("/")
        .filter(Boolean);

    // Rule 2: Excessive path depth.
    if (segments.length > limits.maxPathDepth) {
        return reject("PATH_TOO_DEEP");
    }

    // Rule 3: Excessive query parameters.
    const queryParams = [...parsed.searchParams.entries()];

    if (queryParams.length > limits.maxQueryParams) {
        return reject("TOO_MANY_QUERY_PARAMS");
    }

    // Rule 4: Repeated path segments.
    const segmentCounts = new Map();

    for (const segment of segments) {
        const count = (segmentCounts.get(segment) || 0) + 1;

        segmentCounts.set(segment, count);

        if (count > limits.maxRepeatedSegments) {
            return reject("REPEATED_PATH_SEGMENTS");
        }
    }

    // Rule 5: Excessive pagination.
    const paginationParams = new Set([
        "page",
        "p",
        "pagenumber",
        "page_number"
    ]);

    for (const [key, value] of queryParams) {
        if (
            paginationParams.has(key.toLowerCase()) &&
            /^\d+$/.test(value) &&
            Number(value) > limits.maxPaginationValue
        ) {
            return reject("PAGINATION_LIMIT_EXCEEDED");
        }
    }

    return {
        isTrap: false,
        reason: null
    };
}

/**
 * Creates a stateful trap manager for one crawl.
 */
function createTrapManager(options = {}) {
    const limits = {
        ...DEFAULT_TRAP_LIMITS,
        ...options
    };

    for (const key of Object.keys(DEFAULT_TRAP_LIMITS)) {
        if (
            !Number.isSafeInteger(limits[key]) ||
            limits[key] < 1
        ) {
            throw new Error(`Invalid trap limit: ${key}`);
        }
    }

    const pathVariants = new Map();

    function checkAndRegisterUrl(url) {
        const result = detectCrawlerTrap(url, limits);

        if (result.isTrap) {
            return result;
        }

        const parsed = new URL(url);
        parsed.hash = "";

        const pathKey = parsed.origin + parsed.pathname;
        const variant = parsed.href;

        if (!pathVariants.has(pathKey)) {
            pathVariants.set(pathKey, new Set());
        }

        const variants = pathVariants.get(pathKey);

        // Previously registered URLs do not consume
        // another variant slot.
        if (variants.has(variant)) {
            return {
                isTrap: false,
                reason: null
            };
        }

        // Rule 6: Too many variations of the same path.
        if (variants.size >= limits.maxVariantsPerPath) {
            return {
                isTrap: true,
                reason: "TOO_MANY_PATH_VARIANTS"
            };
        }

        variants.add(variant);

        return {
            isTrap: false,
            reason: null
        };
    }

    return {
        checkAndRegisterUrl
    };
}

module.exports = {
    DEFAULT_TRAP_LIMITS,
    detectCrawlerTrap,
    createTrapManager
};
