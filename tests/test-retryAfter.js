
const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");

const {
    executeWithRetry,
    getRetryAfterHeader,
    parseRetryAfter
} = require("../src/retryManager");

async function runTests() {
    const commonOptions = {
        maxRetries: 3,
        retryDelay: 0,
        jitter: false,
        remainingRequests: 100,
        maxRetryAfter: 5000,
        retryRateLimited: true
    };

    // TEST 1: Header extraction.
    assert.equal(
        getRetryAfterHeader({
            "Retry-After": "60"
        }),
        "60"
    );

    assert.equal(
        getRetryAfterHeader({
            "RETRY-AFTER": "30"
        }),
        "30"
    );

    assert.equal(getRetryAfterHeader({}), null);

    console.log(
        "TEST 1: Header extraction - Passed"
    );

    // TEST 2: Numeric delay parsing.
    assert.equal(parseRetryAfter("60"), 60000);
    assert.equal(parseRetryAfter(30), 30000);
    assert.equal(parseRetryAfter("0"), 0);
    assert.equal(parseRetryAfter("  5  "), 5000);

    console.log(
        "TEST 2: Numeric delay parsing - Passed"
    );

    // TEST 3: HTTP date parsing.
    const now = Date.parse(
        "Mon, 14 Dec 2026 10:00:00 GMT"
    );

    assert.equal(
        parseRetryAfter(
            "Mon, 14 Dec 2026 10:05:00 GMT",
            now
        ),
        300000
    );

    console.log(
        "TEST 3: HTTP date parsing - Passed"
    );

    // TEST 4: Expired date.
    assert.equal(
        parseRetryAfter(
            "Mon, 14 Dec 2026 09:59:00 GMT",
            now
        ),
        0
    );

    console.log(
        "TEST 4: Expired date - Passed"
    );

    // TEST 5: Invalid header values.
    for (const value of [
        null,
        undefined,
        "",
        "-10",
        "1.5",
        "invalid",
        Infinity,
        NaN,
        true,
        {},
        ["60", "120"],
        "999999999999999999999"
    ]) {
        assert.equal(parseRetryAfter(value), null);
    }

    console.log(
        "TEST 5: Invalid headers - Passed"
    );

    // TEST 6: Rate limit recovery.
    let calls = 0;

    const recovery = await executeWithRetry(
        async () => {
            calls++;

            if (calls === 1) {
                return {
                    status: 429,
                    headers: {
                        "retry-after": "0"
                    }
                };
            }

            return { status: 200 };
        },
        commonOptions
    );

    assert.equal(recovery.success, true);
    assert.equal(recovery.attempts, 2);
    assert.deepEqual(recovery.retryDelays, [0]);

    console.log(
        "TEST 6: Rate limit recovery - Passed"
    );

    // TEST 7: Server delay takes priority.
    calls = 0;
    const attemptTimes = [];

    const serverPriority = await executeWithRetry(
        async () => {
            calls++;
            attemptTimes.push(performance.now());

            if (calls === 1) {
                return {
                    status: 429,
                    headers: {
                        "retry-after": "1"
                    }
                };
            }

            return { status: 200 };
        },
        {
            ...commonOptions,
            retryDelay: 10,
            maxDelay: 100
        }
    );

    assert.equal(serverPriority.success, true);

    assert.deepEqual(
        serverPriority.retryDelays,
        [1000]
    );

    assert.ok(
        attemptTimes[1] - attemptTimes[0] >= 995
    );

    console.log(
        "TEST 7: Server delay priority - Passed"
    );

    // TEST 8: Backoff delay takes priority.
    calls = 0;

    const backoffPriority = await executeWithRetry(
        async () => {
            calls++;

            return calls === 1
                ? {
                    status: 500,
                    headers: {
                        "retry-after": "0"
                    }
                }
                : { status: 200 };
        },
        {
            ...commonOptions,
            retryDelay: 20
        }
    );

    assert.deepEqual(
        backoffPriority.retryDelays,
        [20]
    );

    console.log(
        "TEST 8: Backoff delay priority - Passed"
    );

    // TEST 9: Excessive server delay.
    const excessiveDelay = await executeWithRetry(
        async () => ({
            status: 429,
            headers: {
                "retry-after": "600"
            }
        }),
        commonOptions
    );

    assert.equal(excessiveDelay.success, false);
    assert.equal(excessiveDelay.attempts, 1);
    assert.equal(excessiveDelay.retryAfterDelay, 600000);

    assert.equal(
        excessiveDelay.stopReason,
        "RETRY_AFTER_TOO_LONG"
    );

    assert.deepEqual(excessiveDelay.retryDelays, []);

    console.log(
        "TEST 9: Excessive server delay - Passed"
    );

    // TEST 10: Missing Retry-After on 429.
    const missingHeader = await executeWithRetry(
        async () => ({ status: 429 }),
        commonOptions
    );

    assert.equal(missingHeader.attempts, 1);

    assert.equal(
        missingHeader.stopReason,
        "NON_RETRYABLE_FAILURE"
    );

    console.log(
        "TEST 10: Missing Retry-After - Passed"
    );

    // TEST 11: Invalid Retry-After.
    const invalidHeader = await executeWithRetry(
        async () => ({
            status: 500,
            headers: {
                "retry-after": "invalid"
            }
        }),
        commonOptions
    );

    assert.equal(invalidHeader.attempts, 1);

    assert.equal(
        invalidHeader.stopReason,
        "INVALID_RETRY_AFTER"
    );

    console.log(
        "TEST 11: Invalid Retry-After - Passed"
    );

    // TEST 12: Access restrictions remain blocked.
    for (const status of [401, 403, 503]) {
        const result = await executeWithRetry(
            async () => ({
                status,
                headers: {
                    "retry-after": "0"
                }
            }),
            commonOptions
        );

        assert.equal(result.attempts, 1);
        assert.equal(result.success, false);
        assert.deepEqual(result.retryDelays, []);
    }

    console.log(
        "TEST 12: Access restrictions - Passed"
    );

    // TEST 13: Rate-limit retries disabled.
    const disabled = await executeWithRetry(
        async () => ({
            status: 429,
            headers: {
                "retry-after": "0"
            }
        }),
        {
            ...commonOptions,
            retryRateLimited: false
        }
    );

    assert.equal(disabled.attempts, 1);

    assert.equal(
        disabled.stopReason,
        "NON_RETRYABLE_FAILURE"
    );

    console.log(
        "TEST 13: Rate-limit retries disabled - Passed"
    );

    // TEST 14: Request budget enforcement.
    const budget = await executeWithRetry(
        async () => ({
            status: 429,
            headers: {
                "retry-after": "0"
            }
        }),
        {
            ...commonOptions,
            remainingRequests: 2
        }
    );

    assert.equal(budget.attempts, 2);
    assert.equal(budget.retries, 1);

    assert.equal(
        budget.stopReason,
        "REQUEST_BUDGET_EXHAUSTED"
    );

    console.log(
        "TEST 14: Request budget enforcement - Passed"
    );

    // TEST 15: Invalid configuration.
    for (const options of [
        { maxRetryAfter: -1 },
        { maxRetryAfter: Infinity },
        { maxRetryAfter: 2147483648 },
        { retryRateLimited: "true" }
    ]) {
        await assert.rejects(
            () => executeWithRetry(
                async () => ({ status: 200 }),
                {
                    ...commonOptions,
                    ...options
                }
            )
        );
    }

    console.log(
        "TEST 15: Invalid configuration - Passed"
    );

    console.log(
        "\nAll 15 Retry-After tests passed!"
    );
}

runTests().catch(error => {
    console.error("\nRetry-After testing failed:");
    console.error(error);
    process.exitCode = 1;
});
