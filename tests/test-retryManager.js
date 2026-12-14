
const assert = require("node:assert/strict");

const {
    executeWithRetry
} = require("../src/retryManager");

async function runTests() {
    const commonOptions = {
        maxRetries: 3,
        retryDelay: 0,
        remainingRequests: 100
    };

    // TEST 1: Immediate success.
    const immediateSuccess = await executeWithRetry(
        async () => ({ status: 200 }),
        commonOptions
    );

    assert.equal(immediateSuccess.success, true);
    assert.equal(immediateSuccess.attempts, 1);
    assert.equal(immediateSuccess.retries, 0);

    console.log("TEST 1: Immediate success - Passed");

    // TEST 2: Temporary failure followed by success.
    let calls = 0;

    const temporaryFailure = await executeWithRetry(
        async () => {
            calls++;

            return {
                status: calls === 1 ? 500 : 200
            };
        },
        commonOptions
    );

    assert.equal(temporaryFailure.success, true);
    assert.equal(temporaryFailure.attempts, 2);
    assert.equal(temporaryFailure.retries, 1);
    assert.equal(calls, 2);

    console.log("TEST 2: Temporary failure recovery - Passed");

    // TEST 3: Maximum retries reached.
    const exhaustedRetries = await executeWithRetry(
        async () => ({ status: 500 }),
        commonOptions
    );

    assert.equal(exhaustedRetries.success, false);
    assert.equal(exhaustedRetries.attempts, 4);
    assert.equal(exhaustedRetries.retries, 3);

    assert.equal(
        exhaustedRetries.stopReason,
        "MAX_RETRIES_REACHED"
    );

    console.log("TEST 3: Retry exhaustion - Passed");

    // TEST 4: Permanent failure.
    const permanentFailure = await executeWithRetry(
        async () => ({ status: 404 }),
        commonOptions
    );

    assert.equal(permanentFailure.success, false);
    assert.equal(permanentFailure.attempts, 1);

    assert.equal(
        permanentFailure.stopReason,
        "NON_RETRYABLE_FAILURE"
    );

    console.log("TEST 4: Permanent failure - Passed");

    // TEST 5: Access restrictions and possible blocks.
    for (const status of [401, 403, 429, 503]) {
        const result = await executeWithRetry(
            async () => ({ status }),
            commonOptions
        );

        assert.equal(result.success, false);
        assert.equal(result.attempts, 1);
        assert.equal(result.retries, 0);

        assert.equal(
            result.stopReason,
            "NON_RETRYABLE_FAILURE"
        );
    }

    console.log("TEST 5: Restricted responses - Passed");

    // TEST 6: Network timeout followed by success.
    calls = 0;

    const timeoutRecovery = await executeWithRetry(
        async () => {
            calls++;

            if (calls === 1) {
                const error = new Error("Request timed out");
                error.code = "ECONNABORTED";
                throw error;
            }

            return { status: 200 };
        },
        commonOptions
    );

    assert.equal(timeoutRecovery.success, true);
    assert.equal(timeoutRecovery.attempts, 2);
    assert.equal(timeoutRecovery.error, null);

    console.log("TEST 6: Network timeout recovery - Passed");

    // TEST 7: Non-retryable network error.
    const dnsFailure = await executeWithRetry(
        async () => {
            const error = new Error("DNS lookup failed");
            error.code = "ENOTFOUND";
            throw error;
        },
        commonOptions
    );

    assert.equal(dnsFailure.success, false);
    assert.equal(dnsFailure.attempts, 1);
    assert.equal(dnsFailure.error.code, "ENOTFOUND");

    console.log("TEST 7: Non-retryable network error - Passed");

    // TEST 8: Limited request budget.
    calls = 0;

    const budgetResult = await executeWithRetry(
        async () => {
            calls++;
            return { status: 500 };
        },
        {
            ...commonOptions,
            remainingRequests: 2
        }
    );

    assert.equal(budgetResult.success, false);
    assert.equal(budgetResult.attempts, 2);
    assert.equal(budgetResult.retries, 1);
    assert.equal(calls, 2);

    assert.equal(
        budgetResult.stopReason,
        "REQUEST_BUDGET_EXHAUSTED"
    );

    console.log("TEST 8: Request budget enforcement - Passed");

    // TEST 9: No remaining request budget.
    calls = 0;

    const zeroBudget = await executeWithRetry(
        async () => {
            calls++;
            return { status: 200 };
        },
        {
            ...commonOptions,
            remainingRequests: 0
        }
    );

    assert.equal(zeroBudget.success, false);
    assert.equal(zeroBudget.attempts, 0);
    assert.equal(calls, 0);

    assert.equal(
        zeroBudget.stopReason,
        "REQUEST_BUDGET_EXHAUSTED"
    );

    console.log("TEST 9: Zero request budget - Passed");

    // TEST 10: Retries disabled.
    const disabledRetries = await executeWithRetry(
        async () => ({ status: 500 }),
        {
            ...commonOptions,
            maxRetries: 0
        }
    );

    assert.equal(disabledRetries.attempts, 1);
    assert.equal(disabledRetries.retries, 0);

    assert.equal(
        disabledRetries.stopReason,
        "MAX_RETRIES_REACHED"
    );

    console.log("TEST 10: Retries disabled - Passed");

    // TEST 11: Invalid configurations.
    const invalidOptions = [
        { maxRetries: -1 },
        { maxRetries: 2.5 },
        { maxRetries: Infinity },
        { retryDelay: -100 },
        { retryDelay: NaN },
        { retryDelay: 2147483648 },
        { remainingRequests: -1 },
        { remainingRequests: 1.5 }
    ];

    for (const options of invalidOptions) {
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

    await assert.rejects(
        () => executeWithRetry(null, commonOptions),
        /requestFn must be a function/
    );

    console.log("TEST 11: Invalid configuration - Passed");

    // TEST 12: Unknown errors are not retried.
    const unknownFailure = await executeWithRetry(
        async () => {
            throw new Error("Unexpected error");
        },
        commonOptions
    );

    assert.equal(unknownFailure.success, false);
    assert.equal(unknownFailure.attempts, 1);

    assert.equal(
        unknownFailure.classification.category,
        "UNKNOWN_ERROR"
    );

    console.log("TEST 12: Unknown failure - Passed");

    console.log("\nAll 12 retry manager tests passed!");
}

runTests().catch(error => {
    console.error("\nRetry manager testing failed:");
    console.error(error);
    process.exitCode = 1;
});
