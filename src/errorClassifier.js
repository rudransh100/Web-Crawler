function createResult(category, retryable, reason) {
    return {
        category,
        retryable,
        reason
    };
}

function classifyHttpStatus(status) {
    if (
        !Number.isInteger(status) ||
        status < 100 ||
        status > 599
    ) {
        return createResult(
            "UNKNOWN_ERROR",
            false,
            "INVALID_HTTP_STATUS"
        );
    }

    // Successful responses.
    if (status >= 200 && status < 300) {
        return createResult(
            "SUCCESS",
            false,
            "SUCCESSFUL_RESPONSE"
        );
    }

    // Redirection responses.
    if (status >= 300 && status < 400) {
        return createResult(
            "REDIRECT",
            false,
            "REDIRECTION_RESPONSE"
        );
    }

    switch (status) {
        case 400:
            return createResult(
                "PERMANENT_ERROR",
                false,
                "BAD_REQUEST"
            );

        case 401:
            return createResult(
                "ACCESS_RESTRICTED",
                false,
                "UNAUTHORIZED"
            );

        case 403:
            return createResult(
                "ACCESS_RESTRICTED",
                false,
                "FORBIDDEN"
            );

        case 404:
            return createResult(
                "PERMANENT_ERROR",
                false,
                "NOT_FOUND"
            );

        case 408:
            return createResult(
                "TEMPORARY_ERROR",
                true,
                "REQUEST_TIMEOUT"
            );

        case 429:
            return createResult(
                "RATE_LIMITED",
                false,
                "TOO_MANY_REQUESTS"
            );

        case 500:
            return createResult(
                "TEMPORARY_ERROR",
                true,
                "INTERNAL_SERVER_ERROR"
            );

        case 502:
            return createResult(
                "TEMPORARY_ERROR",
                true,
                "BAD_GATEWAY"
            );

        case 503:
            return createResult(
                "POSSIBLE_BLOCK",
                false,
                "SERVICE_UNAVAILABLE"
            );

        case 504:
            return createResult(
                "TEMPORARY_ERROR",
                true,
                "GATEWAY_TIMEOUT"
            );
    }

    // Other client errors.
    if (status >= 400 && status < 500) {
        return createResult(
            "PERMANENT_ERROR",
            false,
            "CLIENT_ERROR"
        );
    }

    // Unrecognized responses.
    return createResult(
        "UNKNOWN_ERROR",
        false,
        "UNCLASSIFIED_HTTP_STATUS"
    );
}

/**
 * Classifies network-level failures.
 */
function classifyNetworkError(error) {
    if (!error || typeof error !== "object") {
        return createResult(
            "UNKNOWN_ERROR",
            false,
            "INVALID_ERROR_OBJECT"
        );
    }

    const code = error.code;

    if (
        error.isTimeout === true ||
        code === "ECONNABORTED" ||
        code === "ETIMEDOUT"
    ) {
        return createResult(
            "TEMPORARY_ERROR",
            true,
            "NETWORK_TIMEOUT"
        );
    }

    switch (code) {
        case "ECONNRESET":
            return createResult(
                "TEMPORARY_ERROR",
                true,
                "CONNECTION_RESET"
            );

        case "ECONNREFUSED":
            return createResult(
                "TEMPORARY_ERROR",
                true,
                "CONNECTION_REFUSED"
            );

        case "EAI_AGAIN":
            return createResult(
                "TEMPORARY_ERROR",
                true,
                "TEMPORARY_DNS_FAILURE"
            );

        case "ENOTFOUND":
            return createResult(
                "PERMANENT_ERROR",
                false,
                "DNS_LOOKUP_FAILED"
            );

        case "ERR_CANCELED":
            return createResult(
                "PERMANENT_ERROR",
                false,
                "REQUEST_CANCELED"
            );

        case "ERR_INVALID_URL":
            return createResult(
                "PERMANENT_ERROR",
                false,
                "INVALID_URL"
            );

        default:
            return createResult(
                "UNKNOWN_ERROR",
                false,
                code || "UNKNOWN_NETWORK_ERROR"
            );
    }
}

module.exports = {
    classifyHttpStatus,
    classifyNetworkError
};
