const fs = require('fs');
const path = require('path');

const zxingBrowserDir = path.resolve(__dirname, '..', 'node_modules', '@zxing', 'browser');

const stripBrokenSourceMapRef = (filePath) => {
  const raw = fs.readFileSync(filePath, 'utf8');
  const match = raw.match(/\r?\n?\/\/# sourceMappingURL=([^\r\n]+)\s*$/);
  if (!match) return false;

  const mapPath = path.resolve(path.dirname(filePath), match[1].trim());
  let broken = !fs.existsSync(mapPath);

  if (!broken) {
    try {
      const mapJson = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
      const sources = Array.isArray(mapJson.sources) ? mapJson.sources : [];
      const hasEmbeddedContent =
        Array.isArray(mapJson.sourcesContent) &&
        mapJson.sourcesContent.length === sources.length &&
        mapJson.sourcesContent.every((entry) => typeof entry === 'string');

      if (!hasEmbeddedContent && sources.length > 0) {
        const sourceRoot = mapJson.sourceRoot ? path.resolve(path.dirname(mapPath), mapJson.sourceRoot) : path.dirname(mapPath);
        broken = sources.some((src) => !fs.existsSync(path.resolve(sourceRoot, src)));
      }
    } catch {
      broken = true;
    }
  }

  if (!broken) return false;

  const cleaned = raw.replace(/\r?\n?\/\/# sourceMappingURL=[^\r\n]+\s*$/, '\n');
  fs.writeFileSync(filePath, cleaned, 'utf8');
  return true;
};

const walk = (dir) => {
  let updated = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      updated += walk(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      if (stripBrokenSourceMapRef(fullPath)) {
        updated += 1;
      }
    }
  }
  return updated;
};

if (fs.existsSync(zxingBrowserDir)) {
  walk(zxingBrowserDir);
}
