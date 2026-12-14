
const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");

const {
    executeWithRetry
} = require("../src/retryManager");

async function runTests() {
    const commonOptions = {
        maxRetries: 3,
        retryDelay: 10,
        maxDelay: 100,
        growthFactor: 2,
        jitter: false,
        remainingRequests: 100
    };

    // TEST 1: Exponential retry delays.
    const exponentialResult = await executeWithRetry(
        async () => ({ status: 500 }),
        commonOptions
    );

    assert.deepEqual(
        exponentialResult.retryDelays,
        [10, 20, 40]
    );

    assert.equal(exponentialResult.attempts, 4);
    assert.equal(exponentialResult.retries, 3);

    console.log(
        "TEST 1: Exponential retry delays - Passed"
    );

    // TEST 2: Maximum delay cap.
    const cappedResult = await executeWithRetry(
        async () => ({ status: 500 }),
        {
            ...commonOptions,
            maxRetries: 5,
            maxDelay: 25
        }
    );

    assert.deepEqual(
        cappedResult.retryDelays,
        [10, 20, 25, 25, 25]
    );

    console.log(
        "TEST 2: Maximum delay cap - Passed"
    );

    // TEST 3: Recovery after temporary failures.
    let calls = 0;

    const recoveryResult = await executeWithRetry(
        async () => {
            calls++;

            return {
                status: calls < 3 ? 500 : 200
            };
        },
        commonOptions
    );

    assert.equal(recoveryResult.success, true);
    assert.equal(recoveryResult.attempts, 3);

    assert.deepEqual(
        recoveryResult.retryDelays,
        [10, 20]
    );

    console.log(
        "TEST 3: Recovery with backoff - Passed"
    );

    // TEST 4: No delay after immediate success.
    const successResult = await executeWithRetry(
        async () => ({ status: 200 }),
        commonOptions
    );

    assert.deepEqual(successResult.retryDelays, []);
    assert.equal(successResult.attempts, 1);

    console.log(
        "TEST 4: Immediate success - Passed"
    );

    // TEST 5: Non-retryable failures.
    for (const status of [401, 403, 404, 429, 503]) {
        const result = await executeWithRetry(
            async () => ({ status }),
            commonOptions
        );

        assert.deepEqual(result.retryDelays, []);
        assert.equal(result.attempts, 1);
    }

    console.log(
        "TEST 5: Non-retryable failures - Passed"
    );

    // TEST 6: Request budget enforcement.
    const budgetResult = await executeWithRetry(
        async () => ({ status: 500 }),
        {
            ...commonOptions,
            remainingRequests: 2
        }
    );

    assert.equal(budgetResult.attempts, 2);

    assert.deepEqual(
        budgetResult.retryDelays,
        [10]
    );

    assert.equal(
        budgetResult.stopReason,
        "REQUEST_BUDGET_EXHAUSTED"
    );

    console.log(
        "TEST 6: Request budget enforcement - Passed"
    );

    // TEST 7: Jitter integration.
    const jitterResult = await executeWithRetry(
        async () => ({ status: 500 }),
        {
            ...commonOptions,
            jitter: true
        }
    );

    const expectedBaseDelays = [10, 20, 40];

    jitterResult.retryDelays.forEach((delay, index) => {
        const base = expectedBaseDelays[index];

        assert.ok(delay >= base);
        assert.ok(delay <= base * 1.25);
    });

    assert.equal(jitterResult.retryDelays.length, 3);

    console.log(
        "TEST 7: Jitter integration - Passed"
    );

    // TEST 8: Custom growth factor.
    const customGrowthResult = await executeWithRetry(
        async () => ({ status: 500 }),
        {
            ...commonOptions,
            growthFactor: 3
        }
    );

    assert.deepEqual(
        customGrowthResult.retryDelays,
        [10, 30, 90]
    );

    console.log(
        "TEST 8: Custom growth factor - Passed"
    );

    // TEST 9: Invalid configuration.
    calls = 0;

    const invalidOptions = [
        { maxDelay: 5 },
        { growthFactor: 0.5 },
        { jitter: "true" }
    ];

    for (const options of invalidOptions) {
        await assert.rejects(
            () => executeWithRetry(
                async () => {
                    calls++;
                    return { status: 200 };
                },
                {
                    ...commonOptions,
                    ...options
                }
            )
        );
    }

    assert.equal(calls, 0);

    console.log(
        "TEST 9: Invalid backoff configuration - Passed"
    );

    // TEST 10: Verify actual waiting time.
    const attemptTimes = [];

    const timingResult = await executeWithRetry(
        async () => {
            attemptTimes.push(performance.now());
            return { status: 500 };
        },
        {
            ...commonOptions,
            retryDelay: 50,
            maxDelay: 500
        }
    );

    assert.deepEqual(
        timingResult.retryDelays,
        [50, 100, 200]
    );

    for (let i = 1; i < attemptTimes.length; i++) {
        const elapsed =
            attemptTimes[i] - attemptTimes[i - 1];

        const expected =
            timingResult.retryDelays[i - 1];

        // Allow small timer precision differences.
        assert.ok(
            elapsed >= expected - 5,
            `Expected approximately ${expected} ms, ` +
            `received ${elapsed} ms`
        );
    }

    console.log(
        "TEST 10: Actual waiting time - Passed"
    );

    console.log(
        "\nAll 10 backoff integration tests passed!"
    );
}

runTests().catch(error => {
    console.error(
        "\nBackoff integration testing failed:"
    );

    console.error(error);
    process.exitCode = 1;
});
