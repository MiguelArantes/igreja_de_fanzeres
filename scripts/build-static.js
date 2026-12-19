const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const publicDir = path.join(root, 'public');
const assetsDir = path.join(publicDir, 'assets');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data', 'site.json'), 'utf8'));
const siteUrl = (process.env.SITE_URL || 'https://miguelarantes.github.io/igreja_de_fanzeres').replace(/\/+$/, '');
const siteRoot = `${siteUrl}/`;
const routeSlugs = { parish: 'paroquia', liturgical: 'pastoral-liturgica', catechetical: 'catequese', charity: 'pastoral-caritativa', gallery: 'galeria', contacts: 'contactos' };

if (!output.startsWith(`${root}${path.sep}`)) throw new Error('Diretório de saída fora do projeto.');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(path.join(output, 'assets'), { recursive: true });
fs.mkdirSync(path.join(output, 'data'), { recursive: true });

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const slugify = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const pageUrl = id => id ? new URL(`${encodeURIComponent(routeSlugs[id] || id)}/`, siteRoot).href : siteRoot;

const gallery = [
  { id: 'fotografias', title: 'Fotogaleria' },
  { id: 'videos', title: 'Videogaleria' },
  { id: 'recursos', title: 'Recursos e ligações' }
];
const contacts = [
  { id: 'paroco', title: 'Contactos do Pároco' },
  { id: 'paroquia', title: 'Contactos da Paróquia' },
  { id: 'uteis', title: 'Contactos úteis' },
  { id: 'mapa', title: 'Como chegar' }
];
const pages = [
  { id: '', title: data.siteName, description: data.hero?.intro || data.tagline || data.siteName, sections: [], defaultSection: '' },
  ...(data.pages || []).map(page => ({
    ...page,
    sections: (() => {
      const used = new Set();
      return (page.groups || []).map((group, index) => {
        const base = slugify(group.title) || `secao-${index + 1}`;
        let id = base;
        let suffix = 2;
        while (used.has(id)) id = `${base}-${suffix++}`;
        used.add(id);
        return { id, title: group.title, group };
      });
    })(),
  })),
  { id: 'gallery', title: 'Galeria', description: 'Fotografias e vídeos da vida da comunidade da Paróquia de Fânzeres.', sections: gallery, defaultSection: 'fotografias' },
  { id: 'contacts', title: 'Contactos', description: 'Contactos e localização da Paróquia do Divino Salvador de Fânzeres.', sections: contacts, defaultSection: 'paroquia' },
];

function staticPanel(page, section) {
  if (section?.group) {
    const items = (section.group.items || []).map(item => `<li>${escapeHtml(item)}</li>`).join('');
    return `<article class="group-card selected-group-card"><h2>${escapeHtml(section.title)}</h2><ul>${items}</ul></article>`;
  }
  if (page.id === 'gallery') return '<p class="empty-state">A galeria está preparada. As fotografias da comunidade poderão ser carregadas pela área de gestão.</p>';
  if (page.id !== 'contacts') return '';
  const c = data.contacts || {};
  if (section?.id === 'paroquia') {
    const details = [
      c.address && `<div class="contact-line"><strong>Morada</strong><span>${escapeHtml(c.address)}</span></div>`,
      c.phone && `<div class="contact-line"><strong>Telefone</strong><a href="tel:${escapeHtml(String(c.phone).replace(/[^+\d]/g, ''))}">${escapeHtml(c.phone)}</a></div>`,
      c.email && `<div class="contact-line"><strong>Email</strong><a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></div>`,
      c.officeHours && `<div class="contact-line"><strong>Secretaria Paroquial</strong><span>${escapeHtml(c.officeHours)}</span></div>`,
    ].filter(Boolean).join('');
    return `<article class="contact-panel"><h2>Contactos da Paróquia</h2>${details}</article>`;
  }
  if (section?.id === 'paroco') return '<article class="contact-panel"><h2>Contactos do Pároco</h2><p class="empty-state">A Paróquia atualizará esta informação.</p></article>';
  if (section?.id === 'uteis') return `<article class="contact-panel"><h2>Contactos úteis</h2>${(c.useful || []).map((value, i) => `<div class="contact-line"><strong>Contacto ${i + 1}</strong><span>${escapeHtml(value)}</span></div>`).join('')}</article>`;
  return `<article class="contact-panel"><h2>Como chegar</h2>${c.address ? `<div class="contact-line"><strong>Morada</strong><span>${escapeHtml(c.address)}</span></div>` : ''}<a class="map-action-link" href="${escapeHtml(data.location?.directionsUrl || '#')}" target="_blank" rel="noopener noreferrer">Abrir direções ↗</a></article>`;
}

function routeHtml(template, page) {
  const isHome = !page.id;
  const canonical = pageUrl(page.id);
  const description = String(page.description || page.intro || page.title).replace(/\s+/g, ' ').trim().slice(0, 300);
  const defaultSectionId = page.defaultSection || page.sections[0]?.id || '';
  const activeSection = page.sections.find(section => section.id === defaultSectionId) || page.sections[0];
  const relativeRoot = isHome ? './' : '../';
  const nav = page.sections.length ? `<nav class="page-section-nav" aria-label="Navegação da página"><div class="page-section-options" role="tablist" aria-label="Secções desta página">${page.sections.map((section, index) => `<a class="section-option" role="tab" aria-selected="${section.id === activeSection?.id}" aria-controls="page-section-panel" tabindex="${section.id === activeSection?.id ? '0' : '-1'}" id="section-tab-${page.id}-${section.id}" href="?section=${encodeURIComponent(section.id)}"><span class="section-option-number">${String(index + 1).padStart(2, '0')}</span><span class="section-option-name">${escapeHtml(section.title)}</span></a>`).join('')}</div></nav>` : '';
  const staticContent = isHome ? '' : `<a class="page-back" href="${relativeRoot}">← Voltar à página inicial</a><div class="page-title-grid"><div><div class="section-overline">VIDA DA PARÓQUIA</div><h1>${escapeHtml(page.title)}</h1></div><p>${escapeHtml(description)}</p></div>${nav}${activeSection ? `<div class="page-section-content" id="page-section-panel" role="tabpanel" aria-labelledby="section-tab-${page.id}-${activeSection.id}" tabindex="0">${staticPanel(page, activeSection)}</div>` : ''}`;

  let html = template;
  if (!isHome) html = html.replace('<div id="home-view">', '<div id="home-view" hidden>');
  html = html.replace('<section id="page-view" class="page-view page-width" hidden aria-live="polite"></section>', `<section id="page-view" class="page-view page-width"${isHome ? ' hidden' : ''} aria-live="polite">${staticContent}</section>`);
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(page.id ? `${page.title} · Paróquia de Fânzeres` : page.title)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escapeHtml(description)}">`);
  html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${escapeHtml(canonical)}">`);
  html = html.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${escapeHtml(page.title)}">`);
  html = html.replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${escapeHtml(description)}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${escapeHtml(canonical)}">`);
  const image = new URL('assets/igreja-fanzeres-1536.jpg', siteRoot).href;
  html = html.replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${escapeHtml(image)}">`);
  if (isHome) {
    const sources = (data.hero?.imageSrcSet || []).map(item => `${new URL(path.basename(item.url), new URL('assets/', siteRoot)).href} ${Number(item.width)}w`).join(', ');
    html = html.replace('</head>', `  <link rel="preload" as="image" href="${escapeHtml(new URL(path.basename(data.hero?.imageUrl || ''), new URL('assets/', siteRoot)).href)}" imagesrcset="${escapeHtml(sources)}" imagesizes="(max-width: 720px) 100vw, 50vw" fetchpriority="high">\n</head>`);
  }
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: page.title,
    description,
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: data.siteName, url: siteRoot },
    about: { '@type': 'Organization', name: data.siteName, url: siteRoot },
  };
  html = html.replace(/<script type="application\/ld\+json" id="site-structured-data">.*?<\/script>/, `<script type="application/ld+json" id="site-structured-data">${JSON.stringify(schema)}</script>`);
  html = html.replace(/<a\b[^>]*>/g, tag => {
    const id = tag.match(/\bdata-page="([^"]+)"/)?.[1];
    if (!id) return tag;
    const href = id === 'home' ? relativeRoot : `${relativeRoot}${routeSlugs[id] || id}/`;
    return tag.replace(/\bhref="[^"]*"/, `href="${href}"`);
  });
  html = html.replace(/<a\b[^>]*>/g, tag => {
    const anchor = tag.match(/\bdata-home-hash="([^"]+)"/)?.[1];
    return anchor ? tag.replace(/\bhref="[^"]*"/, `href="${relativeRoot}#${encodeURIComponent(anchor)}"`) : tag;
  });
  html = html
    .replace('href="assets/favicon.svg"', `href="${relativeRoot}assets/favicon.svg"`)
    .replace('href="styles.css"', `href="${relativeRoot}styles.css"`)
    .replace('src="site.js"', `src="${relativeRoot}site.js"`)
    .replace('<a href="/admin">Área de gestão</a>', '<span>Pré-visualização para a Paróquia</span>');
  return html;
}

const template = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8')
  .replace('<html lang="pt-PT">', '<html lang="pt-PT" data-static-site="true">')
  .replace('href="/assets/favicon.svg"', 'href="assets/favicon.svg"')
  .replace('href="/styles.css"', 'href="styles.css"')
  .replace('src="/site.js"', 'src="site.js"');

for (const page of pages) {
  const directory = page.id ? path.join(output, routeSlugs[page.id] || page.id) : output;
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'index.html'), routeHtml(template, page));
}

fs.copyFileSync(path.join(publicDir, 'site.js'), path.join(output, 'site.js'));
fs.copyFileSync(path.join(publicDir, 'styles.css'), path.join(output, 'styles.css'));
fs.copyFileSync(path.join(root, 'data', 'site.json'), path.join(output, 'data', 'site.json'));
const referencedAssets = new Set(['favicon.svg', ...(data.hero?.imageSrcSet || []).map(item => path.basename(item.url)), path.basename(data.hero?.imageUrl || '')]);
for (const asset of referencedAssets) {
  const source = path.join(assetsDir, asset);
  if (fs.existsSync(source) && fs.statSync(source).isFile()) fs.copyFileSync(source, path.join(output, 'assets', asset));
}

const urls = pages.map(page => `  <url><loc>${escapeHtml(pageUrl(page.id))}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></url>`).join('\n');
fs.writeFileSync(path.join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
fs.writeFileSync(path.join(output, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${siteRoot}sitemap.xml\n`);
fs.writeFileSync(path.join(output, '404.html'), `<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Página não encontrada · Paróquia de Fânzeres</title><link rel="canonical" href="${siteRoot}"><body style="max-width:42rem;margin:15vh auto;padding:1.5rem;font:16px/1.6 system-ui;color:#263f52"><h1>Página não encontrada</h1><p>A ligação pode estar desatualizada.</p><a href="${siteRoot}">Voltar ao início da Paróquia</a></body></html>`);

console.log(`Public static site built in dist/ (${pages.length} pages). Admin credentials and admin pages are not included.`);

