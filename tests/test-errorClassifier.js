
const assert = require("node:assert/strict");

const {
    classifyHttpStatus,
    classifyNetworkError
} = require("../src/errorClassifier");

function runTests() {

    // TEST 1: Successful response.
    assert.deepEqual(
        classifyHttpStatus(200),
        {
            category: "SUCCESS",
            retryable: false,
            reason: "SUCCESSFUL_RESPONSE"
        }
    );

    console.log("TEST 1: Successful response - Passed");

    // TEST 2: Redirect response.
    assert.equal(
        classifyHttpStatus(301).category,
        "REDIRECT"
    );

    console.log("TEST 2: Redirect response - Passed");

    // TEST 3: Permanent HTTP errors.
    for (const status of [400, 404, 410]) {
        const result = classifyHttpStatus(status);

        assert.equal(result.category, "PERMANENT_ERROR");
        assert.equal(result.retryable, false);
    }

    console.log("TEST 3: Permanent HTTP errors - Passed");

    // TEST 4: Access restrictions.
    for (const status of [401, 403]) {
        const result = classifyHttpStatus(status);

        assert.equal(result.category, "ACCESS_RESTRICTED");
        assert.equal(result.retryable, false);
    }

    console.log("TEST 4: Access restrictions - Passed");

    // TEST 5: Temporary HTTP errors.
    for (const status of [408, 500, 502, 504]) {
        const result = classifyHttpStatus(status);

        assert.equal(result.category, "TEMPORARY_ERROR");
        assert.equal(result.retryable, true);
    }

    console.log("TEST 5: Temporary HTTP errors - Passed");

    // TEST 6: Rate limiting.
    assert.deepEqual(
        classifyHttpStatus(429),
        {
            category: "RATE_LIMITED",
            retryable: false,
            reason: "TOO_MANY_REQUESTS"
        }
    );

    console.log("TEST 6: Rate limiting - Passed");

    // TEST 7: Possible blocking.
    assert.deepEqual(
        classifyHttpStatus(503),
        {
            category: "POSSIBLE_BLOCK",
            retryable: false,
            reason: "SERVICE_UNAVAILABLE"
        }
    );

    console.log("TEST 7: Possible blocking - Passed");

    // TEST 8: Invalid HTTP statuses.
    for (const status of [
        null, undefined, 0, 600, "200", 200.5
    ]) {
        const result = classifyHttpStatus(status);

        assert.equal(result.category, "UNKNOWN_ERROR");
        assert.equal(result.retryable, false);
    }

    console.log("TEST 8: Invalid HTTP statuses - Passed");

    // TEST 9: Network timeout errors.
    for (const code of ["ECONNABORTED", "ETIMEDOUT"]) {
        const result = classifyNetworkError({ code });

        assert.equal(result.reason, "NETWORK_TIMEOUT");
        assert.equal(result.retryable, true);
    }

    assert.equal(
        classifyNetworkError({
            isTimeout: true
        }).retryable,
        true
    );

    console.log("TEST 9: Network timeout errors - Passed");

    // TEST 10: Temporary network errors.
    for (const code of [
        "ECONNRESET",
        "ECONNREFUSED",
        "EAI_AGAIN"
    ]) {
        const result = classifyNetworkError({ code });

        assert.equal(result.category, "TEMPORARY_ERROR");
        assert.equal(result.retryable, true);
    }

    console.log("TEST 10: Temporary network errors - Passed");

    // TEST 11: Non-retryable network errors.
    for (const code of [
        "ENOTFOUND",
        "ERR_CANCELED",
        "ERR_INVALID_URL"
    ]) {
        const result = classifyNetworkError({ code });

        assert.equal(result.category, "PERMANENT_ERROR");
        assert.equal(result.retryable, false);
    }

    console.log("TEST 11: Non-retryable network errors - Passed");

    // TEST 12: Unknown network errors.
    const unknownError = classifyNetworkError({
        code: "UNRECOGNIZED_ERROR"
    });

    assert.equal(unknownError.category, "UNKNOWN_ERROR");
    assert.equal(unknownError.retryable, false);

    console.log("TEST 12: Unknown network errors - Passed");

    // TEST 13: Invalid error objects.
    for (const error of [null, undefined, "error", 123]) {
        const result = classifyNetworkError(error);

        assert.equal(result.category, "UNKNOWN_ERROR");
        assert.equal(result.retryable, false);
    }

    console.log("TEST 13: Invalid error objects - Passed");

    // TEST 14: Unclassified server error.
    const unknownStatus = classifyHttpStatus(501);

    assert.equal(unknownStatus.category, "UNKNOWN_ERROR");
    assert.equal(unknownStatus.retryable, false);

    console.log("TEST 14: Unclassified server error - Passed");

    console.log("\nAll 14 error classification tests passed!");
}

try {
    runTests();
} catch (error) {
    console.error("\nError classification testing failed:");
    console.error(error);
    process.exitCode = 1;
}
