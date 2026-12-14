const axios = require("axios");

const DEFAULT_TIMEOUT = 15000;

async function fetchPage(url, options = {}) {
    if (typeof url !== "string" || !url.trim()) {
        throw new Error("A valid URL is required.");
    }

    const timeout = options.timeout ?? DEFAULT_TIMEOUT;

    if (!Number.isSafeInteger(timeout) || timeout < 1) {
        throw new Error(
            "Timeout must be a positive integer."
        );
    }

    try {
        const response = await axios.get(url, {
            timeout,

            headers: {
                "User-Agent":
                    options.userAgent ||
                    "StudentWebsiteCrawler/1.0",

                "Accept":
                    "text/html,application/xhtml+xml"
            },

            validateStatus: () => true,

            // Receive HTML as text.
            responseType: "text"
        });

        return {
            requestedUrl: url,

            finalUrl:
                response.request?.res?.responseUrl ||
                response.config.url,

            status: response.status,
            headers: response.headers,
            data: response.data,
            method: "HTTP"
        };

    } catch (error) {
        // Preserve the original error.
        const fetchError = new Error(
            `Failed to fetch ${url}: ${error.message}`,
            { cause: error }
        );

        fetchError.code = error.code;

        fetchError.isTimeout =
            error.code === "ECONNABORTED" ||
            error.code === "ETIMEDOUT";

        throw fetchError;
    }
}

module.exports = {
    fetchPage,
    DEFAULT_TIMEOUT
};
