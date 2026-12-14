function detectBlock(response) {
    const status = response.status;
    const html = String(response.data || "");
    return (
        [401, 403, 429, 503].includes(status) ||
        /<title[^>]*>\s*(access denied|just a moment|attention required|captcha|request blocked|too many requests)/i.test(
            html
        ) ||
        /id=["'](?:challenge-form|cf-challenge-running|captcha-form)["']|cf-chl-|captcha-delivery\.com/i.test(html)
    );
}
module.exports = {detectBlock};
