
const assert = require("node:assert/strict");

const {
    extractCanonicalUrl
} = require("../src/canonicalManager");

const startUrl = "https://example.com/";
const pageUrl = "https://example.com/products?ref=home";

console.log("Testing canonical URL handling...\n");

// TEST 1: Absolute canonical URL.
assert.equal(
    extractCanonicalUrl(
        '<link rel="canonical" href="https://example.com/products">',
        pageUrl,
        startUrl
    ),
    "https://example.com/products"
);

console.log("TEST 1: Absolute canonical URL - Passed");

// TEST 2: Relative canonical URL.
assert.equal(
    extractCanonicalUrl(
        '<link rel="canonical" href="/products">',
        pageUrl,
        startUrl
    ),
    "https://example.com/products"
);

console.log("TEST 2: Relative canonical URL - Passed");

// TEST 3: Missing canonical tag.
assert.equal(
    extractCanonicalUrl(
        "<html><body>No canonical</body></html>",
        pageUrl,
        startUrl
    ),
    null
);

console.log("TEST 3: Missing canonical tag - Passed");

// TEST 4: External canonical URL.
assert.equal(
    extractCanonicalUrl(
        '<link rel="canonical" href="https://other.com/products">',
        pageUrl,
        startUrl
    ),
    null
);

console.log("TEST 4: External canonical URL - Passed");

// TEST 5: Invalid protocol.
assert.equal(
    extractCanonicalUrl(
        '<link rel="canonical" href="javascript:void(0)">',
        pageUrl,
        startUrl
    ),
    null
);

console.log("TEST 5: Invalid protocol - Passed");

// TEST 6: Canonical URL normalization.
assert.equal(
    extractCanonicalUrl(
        '<link rel="canonical" href="/products/?utm_source=google#details">',
        pageUrl,
        startUrl
    ),
    "https://example.com/products"
);

console.log("TEST 6: Canonical normalization - Passed");

// TEST 7: Empty canonical URL.
assert.equal(
    extractCanonicalUrl(
        '<link rel="canonical" href="">',
        pageUrl,
        startUrl
    ),
    null
);

console.log("TEST 7: Empty canonical URL - Passed");

// TEST 8: Case-insensitive canonical relation.
assert.equal(
    extractCanonicalUrl(
        '<link rel="CANONICAL" href="/products">',
        pageUrl,
        startUrl
    ),
    "https://example.com/products"
);

console.log("TEST 8: Case-insensitive relation - Passed");

// TEST 9: Multiple canonical declarations.
assert.equal(
    extractCanonicalUrl(
        `<head>
            <link rel="canonical" href="/products">
            <link rel="canonical" href="/about">
        </head>`,
        pageUrl,
        startUrl
    ),
    null
);

console.log("TEST 9: Multiple canonical declarations - Passed");

// TEST 10: Invalid HTML input.
assert.equal(
    extractCanonicalUrl(null, pageUrl, startUrl),
    null
);

console.log("TEST 10: Invalid HTML input - Passed");

console.log("\nAll 10 canonical URL tests passed!");
