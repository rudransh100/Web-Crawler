
const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");

const {
    createRateLimiter,
    getHostKey,
    DEFAULT_MIN_INTERVAL
} = require("../src/rateLimiter");

function sleep(milliseconds) {
    return new Promise(resolve => {
        setTimeout(resolve, milliseconds);
    });
}

async function runTests() {
    const url = "https://example.com/products";

    // TEST 1: Default configuration.
    assert.equal(DEFAULT_MIN_INTERVAL, 2000);

    const defaultLimiter = createRateLimiter();

    assert.equal(
        defaultLimiter.getHostInfo(url).minInterval,
        2000
    );

    console.log(
        "TEST 1: Default configuration - Passed"
    );

    // TEST 2: Hostname extraction.
    assert.equal(
        getHostKey("https://example.com/products"),
        "example.com"
    );

    assert.equal(
        getHostKey("http://example.com:3000/about"),
        "example.com"
    );

    console.log(
        "TEST 2: Hostname extraction - Passed"
    );

    // TEST 3: Invalid URLs.
    for (const invalidUrl of [
        "invalid-url",
        "ftp://example.com",
        "javascript:alert(1)"
    ]) {
        assert.throws(
            () => getHostKey(invalidUrl)
        );
    }

    console.log(
        "TEST 3: Invalid URLs - Passed"
    );

    // TEST 4: First request has no required delay.
    const firstLimiter = createRateLimiter({
        minInterval: 50
    });

    assert.equal(
        firstLimiter.getRemainingDelay(url),
        0
    );

    await firstLimiter.acquire(url);

    assert.notEqual(
        firstLimiter.getHostInfo(url).lastRequestTime,
        null
    );

    console.log(
        "TEST 4: First request - Passed"
    );

    // TEST 5: Sequential request spacing.
    const sequentialLimiter = createRateLimiter({
        minInterval: 50
    });

    const first =
        await sequentialLimiter.acquire(url);

    const second =
        await sequentialLimiter.acquire(url);

    assert.ok(second - first >= 50);

    console.log(
        "TEST 5: Sequential request spacing - Passed"
    );

    // TEST 6: Same hostname shares state.
    const sharedLimiter = createRateLimiter({
        minInterval: 50
    });

    const sharedFirst = await sharedLimiter.acquire(
        "https://example.com/products"
    );

    const sharedSecond = await sharedLimiter.acquire(
        "https://example.com/about"
    );

    assert.ok(sharedSecond - sharedFirst >= 50);

    console.log(
        "TEST 6: Shared hostname state - Passed"
    );

    // TEST 7: Different hosts are independent.
    const independentLimiter = createRateLimiter({
        minInterval: 100
    });

    independentLimiter.pauseHost(
        "https://example.com",
        1000
    );

    assert.ok(
        independentLimiter.getRemainingDelay(
            "https://example.com"
        ) > 0
    );

    assert.equal(
        independentLimiter.getRemainingDelay(
            "https://another-site.com"
        ),
        0
    );

    await independentLimiter.acquire(
        "https://another-site.com"
    );

    console.log(
        "TEST 7: Independent hosts - Passed"
    );

    // TEST 8: Host-specific interval.
    const customLimiter = createRateLimiter({
        minInterval: 20
    });

    customLimiter.setHostInterval(url, 80);

    assert.equal(
        customLimiter.getHostInfo(url).minInterval,
        80
    );

    const customFirst =
        await customLimiter.acquire(url);

    const customSecond =
        await customLimiter.acquire(url);

    assert.ok(customSecond - customFirst >= 80);

    console.log(
        "TEST 8: Host-specific interval - Passed"
    );

    // TEST 9: Host interval cannot reduce default.
    const minimumLimiter = createRateLimiter({
        minInterval: 50
    });

    minimumLimiter.setHostInterval(url, 10);

    assert.equal(
        minimumLimiter.getHostInfo(url).minInterval,
        50
    );

    console.log(
        "TEST 9: Minimum interval enforcement - Passed"
    );

    // TEST 10: Host cooldown.
    const cooldownLimiter = createRateLimiter({
        minInterval: 10
    });

    const pauseStart = performance.now();

    cooldownLimiter.pauseHost(url, 100);

    const cooldownEnd =
        await cooldownLimiter.acquire(url);

    assert.ok(cooldownEnd - pauseStart >= 100);

    console.log(
        "TEST 10: Host cooldown - Passed"
    );

    // TEST 11: Shorter pause cannot cancel longer pause.
    const pauseLimiter = createRateLimiter({
        minInterval: 10
    });

    pauseLimiter.pauseHost(url, 1000);

    const originalDeadline =
        pauseLimiter.getHostInfo(url).blockedUntil;

    pauseLimiter.pauseHost(url, 10);

    assert.ok(
        pauseLimiter.getHostInfo(url).blockedUntil >=
        originalDeadline
    );

    console.log(
        "TEST 11: Cooldown preservation - Passed"
    );

    // TEST 12: Concurrent request permissions.
    const concurrentLimiter = createRateLimiter({
        minInterval: 40
    });

    const requestTimes = await Promise.all([
        concurrentLimiter.acquire(url),
        concurrentLimiter.acquire(url),
        concurrentLimiter.acquire(url),
        concurrentLimiter.acquire(url)
    ]);

    for (let i = 1; i < requestTimes.length; i++) {
        const elapsed =
            requestTimes[i] - requestTimes[i - 1];

        assert.ok(
            elapsed >= 40,
            `Request interval too short: ${elapsed}`
        );
    }

    console.log(
        "TEST 12: Concurrent callers - Passed"
    );

    // TEST 13: Cooldown extended while waiting.
    const extendedLimiter = createRateLimiter({
        minInterval: 100
    });

    await extendedLimiter.acquire(url);

    const pendingRequest =
        extendedLimiter.acquire(url);

    await sleep(20);

    extendedLimiter.pauseHost(url, 150);

    const requiredDeadline =
        extendedLimiter.getHostInfo(url).blockedUntil;

    const actualStart = await pendingRequest;

    assert.ok(actualStart >= requiredDeadline);

    console.log(
        "TEST 13: Cooldown extension - Passed"
    );

    // TEST 14: Zero interval.
    const zeroLimiter = createRateLimiter({
        minInterval: 0
    });

    const zeroTimes = await Promise.all([
        zeroLimiter.acquire(url),
        zeroLimiter.acquire(url)
    ]);

    assert.equal(zeroTimes.length, 2);

    console.log(
        "TEST 14: Zero interval - Passed"
    );

    // TEST 15: Invalid configuration.
    for (const value of [
        -1, 1.5, Infinity, NaN, "1000"
    ]) {
        assert.throws(
            () => createRateLimiter({
                minInterval: value
            })
        );

        assert.throws(
            () => zeroLimiter.setHostInterval(
                url,
                value
            )
        );

        assert.throws(
            () => zeroLimiter.pauseHost(
                url,
                value
            )
        );
    }

    console.log(
        "TEST 15: Invalid configuration - Passed"
    );

    // TEST 16: Independent limiter instances.
    const limiter1 = createRateLimiter();
    const limiter2 = createRateLimiter();

    limiter1.pauseHost(url, 1000);

    assert.ok(
        limiter1.getRemainingDelay(url) > 0
    );

    assert.equal(
        limiter2.getRemainingDelay(url),
        0
    );

    console.log(
        "TEST 16: Independent instances - Passed"
    );

    console.log(
        "\nAll 16 rate limiter tests passed!"
    );
}

runTests().catch(error => {
    console.error("\nRate limiter testing failed:");
    console.error(error);
    process.exitCode = 1;
});
