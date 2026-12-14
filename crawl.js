const { Command } = require('commander');
const fs = require('fs');
const path = require('path');

const { runCrawler } = require('./src/runCrawler');
const settings = require('./config/config.json');

const program = new Command();

program
  .name('website-crawler')
  .description('A responsible website crawler')
  .version('1.0.0')
  .requiredOption('--start-url <url>', 'Starting website URL')
  .option('--out <directory>', 'Output directory', './output')
  .option('--resume', 'Resume a previous crawl', false)
  .option('--max-pages <number>', 'Maximum pages to crawl', '100')
  .option('--concurrency <number>', 'Maximum concurrent requests', '2')
  .option('--delay <number>', 'Delay between requests in milliseconds', '2000')
  .option('--only <type>', 'Targeted crawling mode');

program.parse(process.argv);

const options = program.opts();

function validateOptions() {
  let startUrl;

  try {
    startUrl = new URL(options.startUrl);
  } catch {
    throw new Error('Invalid starting URL.');
  }

  if (!['http:', 'https:'].includes(startUrl.protocol)) {
    throw new Error('Only HTTP and HTTPS URLs are supported.');
  }

  const maxPages = Number(options.maxPages);
  const concurrency = Number(options.concurrency);
  const delay = Number(options.delay);

  if (!Number.isSafeInteger(maxPages) || maxPages < 1) {
    throw new Error('max-pages must be a positive integer.');
  }

  if (!Number.isSafeInteger(concurrency) ||
      concurrency < 1 || concurrency > 10) {
    throw new Error('concurrency must be between 1 and 10.');
  }

  if (!Number.isSafeInteger(delay) || delay < 0) {
    throw new Error('delay must be a non-negative integer.');
  }

  if (options.only && options.only !== 'products') {
    throw new Error('Supported targeted mode: products.');
  }

  const outputDirectory = path.resolve(options.out);

  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.mkdirSync(path.join(outputDirectory, 'pages'), {
    recursive: true
  });

  return {
    ...options,
    startUrl: startUrl.href,
    maxPages,
    concurrency,
    delay,
    outputDirectory
  };
}

async function main() {
  try {
    const config = validateOptions();

    console.log('\nWebsite Crawler Initialized');
    console.log('---------------------------');
    console.log('Start URL:', config.startUrl);
    console.log('Output:', config.outputDirectory);
    console.log('Max Pages:', config.maxPages);
    console.log('Concurrency:', config.concurrency);
    console.log('Delay:', config.delay);
    console.log('Resume:', config.resume);
    console.log('Target:', config.only || 'All pages');

    console.log('\nStarting crawler...\n');

    const report = await runCrawler(config, settings);
    console.log(JSON.stringify(report, null, 2));

  } catch (error) {
    console.error('\nError:', error.message);
    process.exitCode = 1;
  }
}

main();