/**
 * Custom prerendering script with react-helmet-async support
 * 
 * Uses Puppeteer directly to render pages and capture Helmet meta tags
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const PORT = 4567;
const BUILD_DIR = path.join(__dirname, 'build');
const SITE_ORIGIN = 'https://hikmahsphere.site';

// Public, indexable routes to prerender if the sitemap can't be read.
// Auth/protected routes (/auth, /profile, /dashboard, /salah-tracker) are
// intentionally excluded — they should not be indexed.
const FALLBACK_ROUTES = [
  '/',
  '/about',
  '/maktab',
  '/contact',
  '/hajj-guide',
  '/halal-check',
  '/prayers',
  '/prayers/qibla',
  '/quran',
  '/quran/tafsir',
  '/dhikr-dua',
  '/zakat',
  '/community',
];

// Derive routes from build/sitemap.xml so the sitemap is the single source of
// truth. Falls back to FALLBACK_ROUTES when the sitemap is missing/unreadable.
function getRoutes() {
  const sitemapPath = path.join(BUILD_DIR, 'sitemap.xml');
  try {
    const xml = fs.readFileSync(sitemapPath, 'utf-8');
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    const routes = locs
      .map((loc) => loc.replace(SITE_ORIGIN, '').replace(/\/$/, '') || '/')
      .filter((route) => route.startsWith('/'));
    const unique = Array.from(new Set(['/', '/halal-check', ...routes]));
    if (unique.length > 1) {
      console.log(`🗺  Derived ${unique.length} routes from sitemap.xml`);
      return unique;
    }
  } catch (_error) {
    console.warn('⚠ Could not read build/sitemap.xml — using fallback route list.');
  }
  return FALLBACK_ROUTES;
}

function loadPuppeteer() {
  try {
    return require('puppeteer');
  } catch (_error) {
    throw new Error('Puppeteer is not installed. Public pages cannot be prerendered.');
  }
}

// Resolve a usable Chromium executable across environments.
// Priority: explicit env vars → puppeteer's bundled browser → system default.
function resolveChromiumPath(puppeteer) {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    process.env.CHROME_PATH,
    process.env.GOOGLE_CHROME_BIN,
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
  ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // Fall back to the browser Puppeteer downloaded on install.
  try {
    const bundled = puppeteer.executablePath();
    if (bundled && fs.existsSync(bundled)) {
      return bundled;
    }
  } catch (_error) {
    // Ignore — will let Puppeteer pick its own default below.
  }

  return null;
}

// Chromium's Unix SingletonSocket path must stay under ~108 characters.
// Prefer a short writable temp dir; fall back if /tmp is unavailable.
function resolvePrerenderTempRoot() {
  const candidates = [
    process.env.PRERENDER_TMPDIR,
    '/tmp',
    '/dev/shm',
    path.join(os.homedir(), '.hs-prerender'),
    path.join(__dirname, '.prerender-tmp'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      fs.mkdirSync(candidate, { recursive: true });
      const probe = path.join(candidate, `.write-probe-${process.pid}`);
      fs.writeFileSync(probe, 'ok');
      fs.unlinkSync(probe);
      const sampleSocket = path.join(candidate, 'org.chromium.Chromium.XXXXXX', 'SingletonSocket');
      if (sampleSocket.length < 100) {
        return candidate;
      }
    } catch (_error) {
      // Try the next candidate.
    }
  }

  throw new Error('No writable short temp directory is available for Chromium prerendering.');
}

// Start static server
function startServer() {
  const server = http.createServer((req, res) => {
    const requestPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let filePath = path.join(BUILD_DIR, requestPath === '/' ? 'index.html' : requestPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      filePath = path.join(BUILD_DIR, 'index.html');
    }

    const extname = path.extname(filePath);
    const contentTypes = {
      '.html': 'text/html',
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpg',
      '.svg': 'image/svg+xml',
    };

    const contentType = contentTypes[extname] || 'application/octet-stream';

    fs.readFile(filePath, (error, content) => {
      if (error) {
        res.writeHead(404);
        res.end('Not found');
      } else {
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      }
    });
  });

  server.listen(PORT, () => {
    console.log(` Static server running on http://localhost:${PORT}`);
  });

  return server;
}

// Prerender a single page
async function prerenderPage(browser, route) {
  const page = await browser.newPage();
  
  try {
    const url = `http://localhost:${PORT}${route}`;
    console.log(`📄 Prerendering: ${url}`);
    
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    
    // Wait for Helmet tags to be injected
    await page.waitForFunction(
      () => !document.getElementById('seo-summary') && Boolean(document.querySelector('h1')),
      { timeout: 15000 }
    );
    
    // Get the full HTML after React and Helmet have rendered
    let html = await page.content();

    // Clean up duplicate meta tags - remove fallback meta description from index.html
    // Helmet injects the correct one, so we keep the last occurrence
    const descriptionMatch = html.match(/<meta name="description" content="([^"]*)"[^>]*>/g);
    if (descriptionMatch && descriptionMatch.length > 1) {
      // Remove all meta description tags
      html = html.replace(/<meta name="description" content="[^"]*"[^>]*>/g, '');
      // Insert the last (correct) one before </head>
      const lastDesc = descriptionMatch[descriptionMatch.length - 1];
      html = html.replace('</head>', `${lastDesc}</head>`);
    }

    // Create directory for route
    const routeDir = route === '/' ? BUILD_DIR : path.join(BUILD_DIR, route);
    if (!fs.existsSync(routeDir)) {
      fs.mkdirSync(routeDir, { recursive: true });
    }
    
    // Save prerendered HTML
    const outputPath = path.join(routeDir, 'index.html');
    fs.writeFileSync(outputPath, html, 'utf-8');
    
    console.log(`✅ Saved: ${outputPath}`);
    
    // Extract and log meta description for verification
    const metaMatch = html.match(/<meta name="description" content="([^"]*)"/);
    if (metaMatch) {
      console.log(`   📝 Description: ${metaMatch[1].substring(0, 60)}...`);
    }
    
  } catch (error) {
    throw new Error(`Failed to prerender ${route}: ${error.message}`);
  } finally {
    await page.close();
  }
}

function seoHtmlReady() {
  const aboutPage = path.join(BUILD_DIR, 'about', 'index.html');
  if (!fs.existsSync(path.join(BUILD_DIR, 'index.html')) || !fs.existsSync(aboutPage)) {
    return false;
  }
  const home = fs.readFileSync(path.join(BUILD_DIR, 'index.html'), 'utf8');
  const about = fs.readFileSync(aboutPage, 'utf8');
  return home.includes(`href="${SITE_ORIGIN}"`) && about.includes(`href="${SITE_ORIGIN}/about"`);
}

function skipPrerenderOnVercel(reason) {
  if (!process.env.VERCEL || !seoHtmlReady()) {
    return false;
  }
  console.warn(`⚠ Skipping Chromium prerender on Vercel: ${reason}`);
  console.warn('⚠ Unique SEO HTML is already in the build, so the deploy can continue.');
  return true;
}

// Main prerender function
async function prerender() {
  console.log('🚀 Starting prerendering...\n');

  const puppeteer = loadPuppeteer();
  if (!puppeteer) {
    return;
  }
  
  const server = startServer();

  const executablePath = resolveChromiumPath(puppeteer);
  if (executablePath) {
    console.log(`🌐 Using Chromium at: ${executablePath}`);
  } else {
    console.log('🌐 Using Puppeteer default Chromium.');
  }

  const profileRoot = resolvePrerenderTempRoot();
  process.env.TMPDIR = profileRoot;
  console.log(`📁 Using Chromium temp dir: ${profileRoot}`);

  const launchOptions = {
    headless: true,
    userDataDir: fs.mkdtempSync(path.join(profileRoot, 'hs-')),
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  };
  if (executablePath) {
    launchOptions.executablePath = executablePath;
  }

  let browser;
  try {
    browser = await puppeteer.launch(launchOptions);
  } catch (launchError) {
    server.close();
    if (skipPrerenderOnVercel(launchError.message)) {
      return;
    }
    throw new Error(`Could not launch Chromium for prerendering: ${launchError.message}`);
  }

  const routes = getRoutes();

  try {
    for (const route of routes) {
      await prerenderPage(browser, route);
      const saved = route === '/' ? path.join(BUILD_DIR, 'index.html') : path.join(BUILD_DIR, route, 'index.html');
      const html = fs.readFileSync(saved, 'utf8');
      const canonical = route === '/' ? SITE_ORIGIN : `${SITE_ORIGIN}${route}`;
      if (!html.includes(canonical) || !/<title>[^<]+<\/title>/i.test(html)) {
        throw new Error(`Prerendered ${route} is missing its canonical URL or title`);
      }
    }
    
    console.log('\n✅ Prerendering complete!');
  } catch (error) {
    if (skipPrerenderOnVercel(error.message)) {
      return;
    }
    throw error;
  } finally {
    await browser.close();
    server.close();
  }
}

prerender().catch((error) => {
  if (skipPrerenderOnVercel(error.message)) {
    return;
  }
  console.error(error);
  process.exit(1);
});
