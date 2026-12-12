const { chromium } = require('playwright-core');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const prefix = '/PhotoGallery/steam-isles/';
const evidence = path.resolve(root, process.env.STEAM_ISLES_EVIDENCE || 'test-results');
function serve(port = 0) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = path.resolve(root, url.pathname.slice(prefix.length) || 'index.html');
    if (
      !url.pathname.startsWith(prefix) ||
      !file.startsWith(root + path.sep) ||
      !fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    ) {
      res.writeHead(404).end();
      return;
    }
    const types = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.mjs': 'text/javascript',
      '.css': 'text/css',
      '.svg': 'image/svg+xml',
    };
    res.setHeader(
      'Content-Type',
      (types[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8'
    );
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () =>
      resolve({
        server,
        url: 'http://127.0.0.1:' + server.address().port + prefix,
      })
    )
  );
}
async function run(test) {
  const { server, url } = await serve();
  let browser;
  try {
    const executablePath =
      process.env.CHROME_BIN ||
      [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        chromium.executablePath(),
      ].find((file) => fs.existsSync(file));
    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
    });
    fs.mkdirSync(evidence, { recursive: true });
    console.log(browser.version(), process.env.STEAM_ISLES_URL || url);
    const target = process.env.STEAM_ISLES_URL || url;
    await test({ browser, url: target, evidence });
  } finally {
    await browser?.close();
    server.close();
  }
}
module.exports = { run, serve };
if (require.main === module) serve(4178).then(({ url }) => console.log(url));
