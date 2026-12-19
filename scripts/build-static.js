const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const publicDir = path.join(root, 'public');
const assetsDir = path.join(publicDir, 'assets');

fs.mkdirSync(path.join(output, 'assets'), { recursive: true });
fs.mkdirSync(path.join(output, 'data'), { recursive: true });

let html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
html = html
  .replace('href="/assets/favicon.svg"', 'href="assets/favicon.svg"')
  .replace('href="/styles.css"', 'href="styles.css"')
  .replace('src="/site.js"', 'src="site.js"')
  .replace('<a href="/admin">Área de gestão</a>', '<span>Pré-visualização para a Paróquia</span>');
fs.writeFileSync(path.join(output, 'index.html'), html);

let script = fs.readFileSync(path.join(publicDir, 'site.js'), 'utf8');
script = script
  .replace(
    "  const external = (href) => {\n    try { const url = new URL(href, window.location.origin); return ['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol) ? url.href : '#'; }\n    catch { return '#'; }\n  };",
    "  const staticBase = new URL('./', document.currentScript.src);\n  const external = (href) => {\n    const value = String(href || '').trim();\n    try {\n      const url = /^(https?:|mailto:|tel:)/i.test(value) ? new URL(value) : new URL(value.replace(/^\\/+/, ''), staticBase);\n      return ['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol) ? url.href : '#';\n    } catch { return '#'; }\n  };"
  )
  .replace("fetch('/api/content', { cache: 'no-store' })", "fetch('./data/site.json', { cache: 'no-store' })");
fs.writeFileSync(path.join(output, 'site.js'), script);

for (const file of ['styles.css']) {
  fs.copyFileSync(path.join(publicDir, file), path.join(output, file));
}
fs.cpSync(assetsDir, path.join(output, 'assets'), { recursive: true });
fs.copyFileSync(path.join(root, 'data', 'site.json'), path.join(output, 'data', 'site.json'));

console.log('Public static site built in dist/. Admin credentials and admin pages are not included.');

