
const assert = require("node:assert/strict");

const {
    detectCrawlerTrap,
    createTrapManager
} = require("../src/trapManager");

console.log("Testing crawler trap detection...\n");

// TEST 1: Normal URL.
assert.equal(
    detectCrawlerTrap(
        "https://example.com/products"
    ).isTrap,
    false
);

console.log("TEST 1: Normal URL - Passed");

// TEST 2: Invalid URL.
assert.equal(
    detectCrawlerTrap("invalid-url").reason,
    "INVALID_URL"
);

console.log("TEST 2: Invalid URL - Passed");

// TEST 3: Excessive URL length.
assert.equal(
    detectCrawlerTrap(
        "https://example.com/" + "a".repeat(2100)
    ).reason,
    "URL_TOO_LONG"
);

console.log("TEST 3: Excessive URL length - Passed");

// TEST 4: Excessive path depth.
const deepPath = Array.from(
    { length: 16 },
    (_, index) => `section${index}`
).join("/");

assert.equal(
    detectCrawlerTrap(
        `https://example.com/${deepPath}`
    ).reason,
    "PATH_TOO_DEEP"
);

console.log("TEST 4: Excessive path depth - Passed");

// TEST 5: Too many query parameters.
const query = Array.from(
    { length: 11 },
    (_, index) => `param${index}=1`
).join("&");

assert.equal(
    detectCrawlerTrap(
        `https://example.com/products?${query}`
    ).reason,
    "TOO_MANY_QUERY_PARAMS"
);

console.log("TEST 5: Excessive query parameters - Passed");

// TEST 6: Repeated path segments.
assert.equal(
    detectCrawlerTrap(
        "https://example.com/shop/shop/shop/shop"
    ).reason,
    "REPEATED_PATH_SEGMENTS"
);

console.log("TEST 6: Repeated path segments - Passed");

// TEST 7: Valid pagination.
assert.equal(
    detectCrawlerTrap(
        "https://example.com/products?page=2"
    ).isTrap,
    false
);

console.log("TEST 7: Valid pagination - Passed");

// TEST 8: Excessive pagination.
assert.equal(
    detectCrawlerTrap(
        "https://example.com/products?page=9999"
    ).reason,
    "PAGINATION_LIMIT_EXCEEDED"
);

console.log("TEST 8: Excessive pagination - Passed");

// TEST 9: Maximum path variants.
const manager = createTrapManager({
    maxVariantsPerPath: 3
});

for (let year = 2026; year <= 2028; year++) {
    assert.equal(
        manager.checkAndRegisterUrl(
            `https://example.com/calendar?year=${year}`
        ).isTrap,
        false
    );
}

assert.equal(
    manager.checkAndRegisterUrl(
        "https://example.com/calendar?year=2029"
    ).reason,
    "TOO_MANY_PATH_VARIANTS"
);

console.log("TEST 9: Maximum path variants - Passed");

// TEST 10: Duplicate URL does not consume another slot.
assert.equal(
    manager.checkAndRegisterUrl(
        "https://example.com/calendar?year=2026"
    ).isTrap,
    false
);

console.log("TEST 10: Duplicate variant - Passed");

// TEST 11: Different paths have separate limits.
assert.equal(
    manager.checkAndRegisterUrl(
        "https://example.com/products?page=1"
    ).isTrap,
    false
);

console.log("TEST 11: Independent path limits - Passed");

// TEST 12: Custom pagination limit.
assert.equal(
    detectCrawlerTrap(
        "https://example.com/products?page=150",
        { maxPaginationValue: 200 }
    ).isTrap,
    false
);

console.log("TEST 12: Custom configuration - Passed");

// TEST 13: Unsupported protocol.
assert.equal(
    detectCrawlerTrap(
        "ftp://example.com/products"
    ).reason,
    "UNSUPPORTED_PROTOCOL"
);

console.log("TEST 13: Unsupported protocol - Passed");

// TEST 14: Invalid configuration.
assert.throws(
    () => createTrapManager({
        maxVariantsPerPath: 0
    }),
    /Invalid trap limit/
);

console.log("TEST 14: Invalid configuration - Passed");

console.log("\nAll 14 crawler trap tests passed!");
