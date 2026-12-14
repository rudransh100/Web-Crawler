
const assert = require("node:assert/strict");

const {
    calculateBackoffDelay,
    DEFAULT_BACKOFF_OPTIONS
} = require("../src/backoffManager");

function runTests() {

    // TEST 1: Default configuration.
    assert.equal(
        DEFAULT_BACKOFF_OPTIONS.baseDelay,
        1000
    );

    assert.equal(
        DEFAULT_BACKOFF_OPTIONS.maxDelay,
        30000
    );

    assert.equal(
        DEFAULT_BACKOFF_OPTIONS.growthFactor,
        2
    );

    assert.equal(
        DEFAULT_BACKOFF_OPTIONS.jitter,
        true
    );

    console.log("TEST 1: Default configuration - Passed");

    // TEST 2: First retry.
    assert.equal(
        calculateBackoffDelay(1, {
            jitter: false
        }),
        1000
    );

    console.log("TEST 2: First retry delay - Passed");

    // TEST 3: Exponential growth.
    const expectedDelays = [
        1000, 2000, 4000, 8000, 16000
    ];

    expectedDelays.forEach((expected, index) => {
        assert.equal(
            calculateBackoffDelay(index + 1, {
                jitter: false
            }),
            expected
        );
    });

    console.log("TEST 3: Exponential growth - Passed");

    // TEST 4: Maximum delay cap.
    assert.equal(
        calculateBackoffDelay(10, {
            jitter: false
        }),
        30000
    );

    console.log("TEST 4: Maximum delay cap - Passed");

    // TEST 5: Custom base delay.
    assert.equal(
        calculateBackoffDelay(3, {
            baseDelay: 500,
            jitter: false
        }),
        2000
    );

    console.log("TEST 5: Custom base delay - Passed");

    // TEST 6: Custom growth factor.
    assert.equal(
        calculateBackoffDelay(3, {
            growthFactor: 3,
            jitter: false
        }),
        9000
    );

    console.log("TEST 6: Custom growth factor - Passed");

    // TEST 7: Custom maximum delay.
    const customDelays = [];

    for (let retry = 1; retry <= 5; retry++) {
        customDelays.push(
            calculateBackoffDelay(retry, {
                baseDelay: 1000,
                maxDelay: 5000,
                jitter: false
            })
        );
    }

    assert.deepEqual(
        customDelays,
        [1000, 2000, 4000, 5000, 5000]
    );

    assert.equal(
        customDelays.reduce((sum, delay) => sum + delay, 0),
        17000
    );

    console.log("TEST 7: Custom maximum delay - Passed");

    // TEST 8: Jitter range.
    for (let i = 0; i < 100; i++) {
        const delay = calculateBackoffDelay(3, {
            jitter: true
        });

        assert.ok(delay >= 4000);
        assert.ok(delay <= 5000);
        assert.ok(Number.isInteger(delay));
    }

    console.log("TEST 8: Jitter range - Passed");

    // TEST 9: Jitter respects maximum delay.
    for (let i = 0; i < 100; i++) {
        const delay = calculateBackoffDelay(3, {
            maxDelay: 4500,
            jitter: true
        });

        assert.ok(delay >= 4000);
        assert.ok(delay <= 4500);
    }

    console.log("TEST 9: Jitter respects cap - Passed");

    // TEST 10: Zero base delay.
    assert.equal(
        calculateBackoffDelay(5, {
            baseDelay: 0
        }),
        0
    );

    console.log("TEST 10: Zero base delay - Passed");

    // TEST 11: Invalid retry numbers.
    for (const retry of [
        0, -1, 1.5, Infinity, NaN, "2"
    ]) {
        assert.throws(
            () => calculateBackoffDelay(retry)
        );
    }

    console.log("TEST 11: Invalid retry numbers - Passed");

    // TEST 12: Invalid configuration.
    const invalidOptions = [
        { baseDelay: -100 },
        { baseDelay: NaN },
        { maxDelay: 500 },
        { maxDelay: Infinity },
        { maxDelay: 2147483648 },
        { growthFactor: 0.5 },
        { growthFactor: Infinity },
        { jitter: "true" }
    ];

    for (const options of invalidOptions) {
        assert.throws(
            () => calculateBackoffDelay(1, options)
        );
    }

    console.log("TEST 12: Invalid configuration - Passed");

    // TEST 13: Very large retry number.
    assert.equal(
        calculateBackoffDelay(10000, {
            jitter: false
        }),
        30000
    );

    console.log("TEST 13: Large retry number - Passed");

    // TEST 14: Fixed delay using growth factor 1.
    assert.equal(
        calculateBackoffDelay(10, {
            growthFactor: 1,
            jitter: false
        }),
        1000
    );

    console.log("TEST 14: Fixed delay mode - Passed");

    console.log("\nAll 14 backoff manager tests passed!");
}

try {
    runTests();
} catch (error) {
    console.error("\nBackoff manager testing failed:");
    console.error(error);
    process.exitCode = 1;
}
