/**
 * Write unique HTML for each public route and refresh sitemap lastmod dates.
 * Runs after the React build so Google receives a distinct first response.
 */
const fs = require('fs');
const path = require('path');
const { pages, canonicalFor } = require('./public-seo-pages');

const BUILD_DIR = path.join(__dirname, '..', 'build');
const INDEX = path.join(BUILD_DIR, 'index.html');

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const upsert = (html, pattern, replacement) => {
  if (pattern.test(html)) return html.replace(pattern, replacement);
  return html.replace('</head>', `${replacement}</head>`);
};

const applySeo = (html, page) => {
  const canonical = canonicalFor(page.path);
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  let next = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  next = upsert(next, /<meta[^>]*name="description"[^>]*>/i, `<meta name="description" content="${description}"/>`);
  next = upsert(next, /<meta[^>]*name="robots"[^>]*>/i, '<meta name="robots" content="index, follow"/>');
  next = upsert(next, /<link[^>]*rel="canonical"[^>]*>/i, `<link rel="canonical" href="${canonical}"/>`);
  next = upsert(next, /<meta[^>]*property="og:title"[^>]*>/i, `<meta property="og:title" content="${title}"/>`);
  next = upsert(next, /<meta[^>]*property="og:description"[^>]*>/i, `<meta property="og:description" content="${description}"/>`);
  next = upsert(next, /<meta[^>]*property="og:url"[^>]*>/i, `<meta property="og:url" content="${canonical}"/>`);

  const summary = `<main id="seo-summary"><h1>${escapeHtml(page.heading)}</h1><p>${description}</p></main>`;
  if (next.includes('id="seo-summary"')) {
    next = next.replace(/<main id="seo-summary">[\s\S]*?<\/main>/, summary);
  } else if (next.includes('<div id="root"></div>')) {
    next = next.replace('<div id="root"></div>', `<div id="root">${summary}</div>`);
  } else {
    next = next.replace('<div id="root">', `<div id="root">${summary}`);
  }
  return next;
};

const writePage = (template, page) => {
  const html = applySeo(template, page);
  const output = page.path === '/' ? INDEX : path.join(BUILD_DIR, page.path, 'index.html');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, html);
  const hasTitle = html.includes(page.title) || html.includes(page.title.replace(/&/g, '&amp;'));
  if (!html.includes(`href="${canonicalFor(page.path)}"`) || !hasTitle) {
    throw new Error(`SEO HTML missing canonical or title for ${page.path}`);
  }
};

const refreshSitemap = () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const file of [path.join(BUILD_DIR, 'sitemap.xml')]) {
    if (!fs.existsSync(file)) continue;
    let xml = fs.readFileSync(file, 'utf8').replace(/<lastmod>[^<]*<\/lastmod>/g, `<lastmod>${today}</lastmod>`);
    if (!xml.includes('https://hikmahsphere.site/halal-check')) {
      xml = xml.replace(
        '</urlset>',
        `  <url>\n    <loc>https://hikmahsphere.site/halal-check</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>\n\n</urlset>`
      );
    }
    fs.writeFileSync(file, xml);
  }
};

if (!fs.existsSync(INDEX)) {
  throw new Error('build/index.html is missing. Run the React build first.');
}

const template = fs.readFileSync(INDEX, 'utf8');
for (const page of pages) writePage(template, page);
refreshSitemap();
console.log(`Wrote unique HTML for ${pages.length} public pages.`);
