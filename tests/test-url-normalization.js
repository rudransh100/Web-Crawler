const assert = require("assert");

const {
    normalizeUrl,
    resolveUrl,
    isSameHost,
    getValidInternalUrl
} = require("../src/urlManager");

console.log("Testing URL normalization...\n");

// Test 1: Remove fragments.
assert.strictEqual(
    normalizeUrl("https://example.com/products#reviews"),
    "https://example.com/products"
);

// Test 2: Remove default HTTPS port.
assert.strictEqual(
    normalizeUrl("https://example.com:443/products"),
    "https://example.com/products"
);

// Test 3: Remove default HTTP port.
assert.strictEqual(
    normalizeUrl("http://example.com:80/products"),
    "http://example.com/products"
);

// Test 4: Remove trailing slash.
assert.strictEqual(
    normalizeUrl("https://example.com/products/"),
    "https://example.com/products"
);

// Test 5: Remove tracking parameters.
assert.strictEqual(
    normalizeUrl(
        "https://example.com/products?utm_source=google"
    ),
    "https://example.com/products"
);

// Test 6: Preserve meaningful parameters.
assert.strictEqual(
    normalizeUrl("https://example.com/products?page=2"),
    "https://example.com/products?page=2"
);

// Test 7: Sort query parameters.
assert.strictEqual(
    normalizeUrl(
        "https://example.com/products?sort=price&page=2"
    ),
    "https://example.com/products?page=2&sort=price"
);

// Test 8: Preserve root slash.
assert.strictEqual(
    normalizeUrl("https://example.com/"),
    "https://example.com/"
);

// Test 9: Reject invalid URLs.
assert.strictEqual(
    normalizeUrl("not-a-valid-url"),
    null
);

// Test 10: Resolve relative URLs.
assert.strictEqual(
    resolveUrl(
        "/about",
        "https://example.com"
    ),
    "https://example.com/about"
);

// Test 11: Check same hostname.
assert.strictEqual(
    isSameHost(
        "https://example.com/about",
        "https://example.com"
    ),
    true
);

// Test 12: Reject external hostname.
assert.strictEqual(
    isSameHost(
        "https://google.com",
        "https://example.com"
    ),
    false
);

// Test 13: Validate and normalize internal URL.
assert.strictEqual(
    getValidInternalUrl(
        "/products/?utm_source=google",
        "https://example.com",
        "https://example.com"
    ),
    "https://example.com/products"
);

console.log("All 13 URL normalization tests passed!");
