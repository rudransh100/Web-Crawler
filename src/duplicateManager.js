const crypto = require("crypto");

/**
 * Generates a SHA-256 hash for page content.
 */
function generateContentHash(content) {
    if (typeof content !== "string" && !Buffer.isBuffer(content)) {
        throw new TypeError("Content must be a string or Buffer.");
    }

    return crypto
        .createHash("sha256")
        .update(content)
        .digest("hex");
}

/**
 * Checks whether content has already been registered.
 * Registers new content automatically.
 */
function checkAndRegisterContent(content, url, seenContent) {
    if (!(seenContent instanceof Map)) {
        throw new TypeError("seenContent must be a Map.");
    }

    const hash = generateContentHash(content);

    if (seenContent.has(hash)) {
        return {
            isDuplicate: true,
            hash,
            originalUrl: seenContent.get(hash)
        };
    }

    seenContent.set(hash, url);

    return {
        isDuplicate: false,
        hash,
        originalUrl: null
    };
}

module.exports = {
    generateContentHash,
    checkAndRegisterContent
};