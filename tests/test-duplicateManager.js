const {
    generateContentHash,
    checkAndRegisterContent
} = require("../src/duplicateManager");

console.log("Testing content duplicate detection...\n");

// Test 1: Generate a SHA-256 hash.
const html1 = "<html><body>Hello World</body></html>";
const hash1 = generateContentHash(html1);

console.log("TEST 1: Hash generation");
console.log("Hash:", hash1);
console.log("Passed:", hash1.length === 64);

// Test 2: Identical content produces identical hashes.
const hash2 = generateContentHash(html1);

console.log("\nTEST 2: Identical content");
console.log("Same hash:", hash1 === hash2);

// Test 3: Different content produces a different hash.
const html2 = "<html><body>Different page</body></html>";
const hash3 = generateContentHash(html2);

console.log("\nTEST 3: Different content");
console.log("Different hash:", hash1 !== hash3);

// Test 4: Register new content.
const seenContent = new Map();

const result1 = checkAndRegisterContent(
    html1,
    "https://example.com/products",
    seenContent
);

console.log("\nTEST 4: Register new content");
console.log("Is duplicate:", result1.isDuplicate);
console.log("Original URL:", result1.originalUrl);

// Test 5: Detect duplicate content from another URL.
const result2 = checkAndRegisterContent(
    html1,
    "https://example.com/products?source=homepage",
    seenContent
);

console.log("\nTEST 5: Detect duplicate content");
console.log("Is duplicate:", result2.isDuplicate);
console.log("Original URL:", result2.originalUrl);

// Test 6: Register different content.
const result3 = checkAndRegisterContent(
    html2,
    "https://example.com/about",
    seenContent
);

console.log("\nTEST 6: Register different content");
console.log("Is duplicate:", result3.isDuplicate);
console.log("Original URL:", result3.originalUrl);

// Test 7: Reject invalid content.
console.log("\nTEST 7: Reject invalid content");

try {
    generateContentHash(null);
    console.log("Failed: Invalid content was accepted.");
} catch (error) {
    console.log("Passed:", error instanceof TypeError);
}

console.log("\nContent duplicate detection tests completed.");