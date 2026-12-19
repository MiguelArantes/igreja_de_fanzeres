(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const siteBase = new URL('./', document.currentScript.src);
  const routeSlugs = { parish: 'paroquia', liturgical: 'pastoral-liturgica', catechetical: 'catequese', charity: 'pastoral-caritativa', gallery: 'galeria', contacts: 'contactos' };
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const external = (href) => {
    try {
      const value = String(href || '').trim();
      const url = /^(https?:|mailto:|tel:)/i.test(value) ? new URL(value) : new URL(value.replace(/^\/+/, ''), siteBase);
      return ['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol) ? url.href : '#';
    }
    catch { return '#'; }
  };

  const pageHref = (id, section = '') => {
    const url = new URL(id === 'home' ? './' : `${encodeURIComponent(routeSlugs[id] || id)}/`, siteBase);
    if (section) url.searchParams.set('section', section);
    return `${url.pathname}${url.search}`;
  };
  const cleanTel = (value) => `tel:${String(value || '').replace(/[^+\d]/g, '')}`;

  let site = null;

  function setText(selector, value) {
    const node = $(selector);
    if (node) node.textContent = value || '';
  }

  function createInlineLink(label, href, className = '') {
    const a = make('a', className, label);
    a.href = external(href);
    if (a.href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  }

  function renderSchedules() {
    const list = $('#schedule-list');
    list.replaceChildren();
    const rows = (site.schedules || []).filter(item => item.published !== false);
    if (!rows.length) {
      list.append(make('p', 'agenda-empty', 'Os horários serão publicados assim que estiverem confirmados.'));
      return;
    }
    for (const item of rows) {
      const row = make('div', 'schedule-row');
      const details = make('div');
      details.append(make('strong', '', item.place || 'Celebração'), make('span', '', item.day || item.note || ''));
      row.append(details, make('div', 'schedule-time', item.time || 'A confirmar'));
      list.append(row);
    }
  }

  function renderEvents() {
    const list = $('#event-list');
    list.replaceChildren();
    const events = (site.events || []).filter(item => item.published !== false);
    if (!events.length) {
      list.append(make('p', 'agenda-empty', 'Em breve, este espaço terá os próximos encontros e celebrações.'));
      return;
    }
    for (const item of events.slice(0, 3)) {
      const event = make('div', 'event-row');
      const title = item.url ? createInlineLink(item.title || 'Atividade', item.url) : make('span', '', item.title || 'Atividade');
      title.className = 'event-title';
      event.append(title, make('span', '', [item.date, item.details].filter(Boolean).join(' · ')));
      list.append(event);
    }
  }

  function renderQuickLinks() {
    const root = $('#quick-links');
    root.replaceChildren();
    for (const item of site.links || []) {
      const link = createInlineLink('', item.url, 'quick-link');
      link.append(make('strong', '', item.label || 'Ligação'), make('span', '', item.description || ''));
      link.append(make('span', 'outbound', '↗'));
      root.append(link);
    }
    const footer = $('#footer-links-list');
    footer.replaceChildren();
    for (const item of (site.links || []).slice(0, 5)) footer.append(createInlineLink(item.label || 'Ligação', item.url));
  }

  function renderContactsFooter() {
    const root = $('#footer-contact-list');
    root.replaceChildren();
    const contacts = site.contacts || {};
    if (contacts.address) root.append(make('div', '', contacts.address));
    if (contacts.phone) root.append(createInlineLink(contacts.phone, cleanTel(contacts.phone)));
    if (contacts.email) root.append(createInlineLink(contacts.email, `mailto:${contacts.email}`));
    if (!contacts.phone && !contacts.email) root.append(make('div', '', 'Contactos a atualizar.'));
  }

  function renderHero() {
    const hero = site.hero || {};
    setText('#hero-eyebrow', hero.eyebrow || 'FÂNZERES · GONDOMAR');
    setText('#hero-title', hero.title || 'Uma comunidade que acolhe e caminha junta');
    setText('#hero-intro', hero.intro || 'Bem-vindo à Paróquia do Divino Salvador de Fânzeres.');
    setText('#welcome-title', site.welcomeTitle || 'Bem-vindo à Paróquia de Fânzeres');
    setText('#welcome-body', site.welcomeBody || '');
    const image = $('#hero-image');
    image.alt = hero.imageAlt || 'Igreja Matriz do Divino Salvador de Fânzeres';
    if (Array.isArray(hero.imageSrcSet) && hero.imageSrcSet.length) {
      image.srcset = hero.imageSrcSet.map(item => `${external(item.url)} ${Number(item.width)}w`).join(', ');
    }
    image.sizes = '(max-width: 720px) 100vw, 50vw';
    image.src = external(hero.imageUrl || '');
    image.addEventListener('error', () => { image.removeAttribute('src'); image.removeAttribute('srcset'); image.alt = 'Ilustração da igreja temporariamente indisponível'; }, { once: true });
    const credit = $('#hero-credit');
    credit.replaceChildren();
    if (hero.imageCredit) {
      credit.append(createInlineLink(hero.imageCredit, hero.imageCreditUrl || '#'));
      $('#footer-photo-credit').replaceChildren(createInlineLink(hero.imageCredit, hero.imageCreditUrl || '#'));
    } else {
      $('#footer-photo-credit').replaceChildren();
    }
    $('#directions-link').href = external(site.location?.directionsUrl || 'https://www.google.com/maps/');
    $('#map-link').href = external(site.location?.mapUrl || site.location?.directionsUrl || 'https://www.openstreetmap.org/');
  }

  const specialSections = {
    gallery: [
      { id: 'fotografias', title: 'Fotogaleria', kind: 'photos' },
      { id: 'videos', title: 'Videogaleria', kind: 'videos' },
      { id: 'recursos', title: 'Recursos e ligações', kind: 'resources' }
    ],
    contacts: [
      { id: 'paroco', title: 'Contactos do Pároco', kind: 'priest' },
      { id: 'paroquia', title: 'Contactos da Paróquia', kind: 'parish' },
      { id: 'uteis', title: 'Contactos úteis', kind: 'useful' },
      { id: 'mapa', title: 'Como chegar', kind: 'map' }
    ]
  };

  function slugify(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function sectionsFor(pageId, page) {
    if (page) {
      const used = new Set();
      return (page.groups || []).map((group, index) => {
        const base = slugify(group.title) || `secao-${index + 1}`;
        let id = base;
        let suffix = 2;
        while (used.has(id)) id = `${base}-${suffix++}`;
        used.add(id);
        return { id, title: group.title || `Secção ${index + 1}`, kind: 'group', group };
      });
    }
    return specialSections[pageId] || [];
  }

  function renderSectionSelector(root, pageId, sections, selectedId) {
    const nav = make('nav', 'page-section-nav');
    nav.setAttribute('aria-label', 'Navegação da página');
    const active = sections.find(section => section.id === selectedId) || sections[0];
    const options = make('div', 'page-section-options');
    options.setAttribute('role', 'tablist');
    options.setAttribute('aria-label', 'Secções desta página');
    let activeTabId = '';
    for (const [index, section] of sections.entries()) {
      const option = make('button', 'section-option', section.title);
      option.type = 'button';
      option.id = `section-tab-${pageId}-${section.id}`;
      option.setAttribute('role', 'tab');
      option.setAttribute('aria-selected', String(section.id === active?.id));
      option.setAttribute('aria-controls', 'page-section-panel');
      option.tabIndex = section.id === active?.id ? 0 : -1;
      option.replaceChildren(make('span', 'section-option-number', String(index + 1).padStart(2, '0')), make('span', 'section-option-name', section.title));
      if (section.id === active?.id) activeTabId = option.id;
      option.addEventListener('click', () => {
        if (section.id !== selectedId) {
          window.history.pushState({}, '', pageHref(pageId, section.id));
          showPage();
        }
      });
      option.addEventListener('keydown', event => {
        const index = sections.findIndex(item => item.id === section.id);
        let next = index;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % sections.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + sections.length) % sections.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = sections.length - 1;
        else return;
        event.preventDefault();
        const nextSection = sections[next];
        window.history.pushState({}, '', pageHref(pageId, nextSection.id));
        showPage();
        $(`#section-tab-${pageId}-${nextSection.id}`)?.focus();
      });
      options.append(option);
    }
    nav.append(options);
    root.append(nav);
    return activeTabId;
  }

  function renderPastoralCards() {
    const root = $('#pastoral-cards');
    root.replaceChildren();
    const cards = (site.pages || []).filter(page => ['parish', 'liturgical', 'catechetical', 'charity'].includes(page.id));
    cards.forEach((page, index) => {
      const card = make('a', 'pastoral-card');
      card.href = pageHref(page.id);
      card.dataset.page = page.id;
      card.append(make('span', 'pastoral-number', String(index + 1).padStart(2, '0')));
      card.append(make('h3', '', page.nav || page.title));
      card.append(make('p', '', page.intro || 'Conheça esta área da vida paroquial.'));
      card.append(make('span', 'card-arrow', '↗'));
      root.append(card);
    });
  }

  function renderGroupSection(group) {
    const card = make('article', 'group-card selected-group-card');
    card.append(make('h2', '', group.title || 'Informação'));
    const list = make('ul');
    for (const item of group.items || []) list.append(make('li', '', item));
    card.append(list);
    return card;
  }

  function renderGalleryPage(root) {
    const gallery = (site.gallery || []).filter(item => item.published !== false);
    if (!gallery.length) {
      root.append(make('div', 'empty-state', 'A galeria está preparada. As fotografias da comunidade poderão ser carregadas pela área de gestão.'));
      return;
    }
    const grid = make('div', 'page-gallery');
    for (const item of gallery) {
      const figure = make('figure', 'gallery-card');
      const image = document.createElement('img');
      image.src = external(item.imageUrl || '');
      image.alt = item.alt || item.title || 'Fotografia da Paróquia';
      image.loading = 'lazy';
      figure.append(image);
      const caption = make('figcaption');
      caption.append(make('strong', '', item.title || 'Fotografia'));
      if (item.credit) caption.append(createInlineLink(item.credit, item.creditUrl || '#'));
      figure.append(caption);
      grid.append(figure);
    }
    root.append(grid);
  }

  function renderContactPage(root, kind) {
    const contacts = site.contacts || {};
    const details = make('article', 'contact-panel');
    if (kind === 'priest') {
      details.append(make('h2', '', 'Contactos do Pároco'));
      if (contacts.priestName) details.append(contactLine('Nome', contacts.priestName));
      if (contacts.priestPhone) details.append(contactLine('Telefone', contacts.priestPhone, cleanTel(contacts.priestPhone)));
      if (!contacts.priestName && !contacts.priestPhone) details.append(make('p', 'empty-state', 'A Paróquia atualizará esta informação.'));
      root.append(details);
      return;
    }
    if (kind === 'parish') {
      details.append(make('h2', '', 'Contactos da Paróquia'));
      if (contacts.address) details.append(contactLine('Morada', contacts.address));
      if (contacts.phone) details.append(contactLine('Telefone', contacts.phone, cleanTel(contacts.phone)));
      if (contacts.email) details.append(contactLine('Email', contacts.email, `mailto:${contacts.email}`));
      if (contacts.officeHours) details.append(contactLine('Secretaria Paroquial', contacts.officeHours));
      root.append(details);
      return;
    }
    if (kind === 'useful') {
      details.append(make('h2', '', 'Contactos úteis'));
      if (contacts.useful?.length) contacts.useful.forEach((value, index) => details.append(contactLine(`Contacto ${index + 1}`, value)));
      else details.append(make('p', 'empty-state', 'Ainda não foram indicados contactos úteis.'));
      root.append(details);
      return;
    }
    if (kind !== 'map') return;
    const grid = make('div', 'contact-grid');
    details.append(make('h2', '', 'Como chegar'));
    if (contacts.address) details.append(contactLine('Morada', contacts.address));
    details.append(createInlineLink('Abrir direções ↗', site.location?.directionsUrl || '#', 'map-action-link'));
    const map = make('div', 'contact-map');
    const pattern = make('div', 'map-pattern');
    pattern.setAttribute('aria-hidden', 'true');
    pattern.append(make('span', 'map-road road-one'), make('span', 'map-road road-two'), make('span', 'map-road road-three'), make('span', 'map-block block-one'), make('span', 'map-block block-two'), make('span', 'map-block block-three'), make('span', 'map-park'), make('span', 'map-pin'));
    map.append(pattern);
    const caption = make('div', 'map-caption');
    const mapName = make('span');
    mapName.append(make('strong', '', 'Igreja Matriz de Fânzeres'), make('small', '', contacts.address || 'Fânzeres · Gondomar'));
    caption.append(mapName, createInlineLink('Abrir mapa ↗', site.location?.mapUrl || '#'));
    map.append(caption);
    grid.append(details, map);
    root.append(grid);
  }

  function contactLine(label, value, href) {
    const line = make('div', 'contact-line');
    line.append(make('strong', '', label));
    line.append(href ? createInlineLink(value, href) : make('span', '', value));
    return line;
  }

  function normalizeSearch(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-PT');
  }

  function searchIndex() {
    const results = [];
    results.push({ title: site.siteName, detail: site.welcomeBody || 'Página inicial', href: pageHref('home') });
    for (const page of site.pages || []) {
      results.push({ title: page.nav || page.title, detail: page.intro || '', href: pageHref(page.id) });
      for (const section of sectionsFor(page.id, page)) {
        results.push({ title: section.title, detail: section.kind === 'group' ? (section.group.items || []).join(' · ') : '', href: pageHref(page.id, section.id) });
      }
    }
    for (const [pageId, sections] of Object.entries(specialSections)) {
      for (const section of sections) {
        const detail = pageId === 'contacts' && section.kind === 'parish'
          ? [site.contacts?.address, site.contacts?.phone, site.contacts?.email].filter(Boolean).join(' · ')
          : section.title;
        results.push({ title: section.title, detail, href: pageHref(pageId, section.id) });
      }
    }
    for (const event of site.events || []) {
      if (event.published !== false && event.title) results.push({ title: event.title, detail: [event.date, event.details].filter(Boolean).join(' · '), href: event.url || `${pageHref('home')}#agenda` });
    }
    for (const schedule of site.schedules || []) {
      if (schedule.published !== false && schedule.place) results.push({ title: schedule.place, detail: [schedule.day, schedule.time, schedule.note].filter(Boolean).join(' · '), href: pageHref('liturgical') });
    }
    for (const item of site.gallery || []) {
      if (item.published !== false && item.title) results.push({ title: item.title, detail: item.credit || 'Fotografia da Paróquia', href: pageHref('gallery', 'fotografias') });
    }
    for (const link of site.links || []) results.push({ title: link.label, detail: link.description || '', href: link.url, external: true });
    return results;
  }

  function renderSearchResults(query) {
    const resultsRoot = $('#search-results');
    resultsRoot.replaceChildren();
    const term = normalizeSearch(query.trim());
    if (term.length < 2) { resultsRoot.hidden = true; return; }
    const matches = searchIndex().filter(item => normalizeSearch(`${item.title} ${item.detail}`).includes(term)).slice(0, 8);
    if (!matches.length) {
      resultsRoot.append(make('p', 'search-empty', 'Não encontrámos resultados para esta pesquisa.'));
      resultsRoot.hidden = false;
      return;
    }
    for (const item of matches) {
      const link = make('a', 'search-result');
      link.href = item.href;
      if (item.external) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
      link.append(make('strong', '', item.title || 'Resultado'), make('span', '', item.detail || ''));
      resultsRoot.append(link);
    }
    resultsRoot.hidden = false;
  }

  function currentPage() {
    const relative = window.location.pathname.startsWith(siteBase.pathname)
      ? window.location.pathname.slice(siteBase.pathname.length).replace(/(?:^|\/)index\.html$/i, '').replace(/^\/+|\/+$/g, '')
      : '';
    const pathSlug = relative.split('/')[0];
    if (pathSlug) return Object.entries(routeSlugs).find(([, slug]) => slug === pathSlug)?.[0] || pathSlug;
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash || hash === 'inicio' || hash === 'home') return 'home';
    const legacyId = hash.split('/')[0];
    const knownPages = new Set(['gallery', 'contacts', ...(site?.pages || []).map(page => page.id)]);
    return knownPages.has(legacyId) ? legacyId : 'home';
  }

  function currentSection() {
    const querySection = new URLSearchParams(window.location.search).get('section');
    if (querySection) return querySection;
    const hash = window.location.hash.replace(/^#/, '');
    const raw = hash.split('/')[1] || '';
    try { return decodeURIComponent(raw); } catch { return raw; }
  }

  function renderResourceSection(root) {
    const list = make('div', 'page-resources');
    for (const item of site.links || []) {
      const link = createInlineLink('', item.url, 'resource-link');
      link.append(make('strong', '', item.label || 'Ligação'), make('span', '', item.description || ''));
      link.append(make('span', 'outbound', '↗'));
      list.append(link);
    }
    root.append(list);
  }

  function showPage() {
    const id = currentPage();
    const home = $('#home-view');
    const view = $('#page-view');
    const isHome = id === 'home';
    home.hidden = !isHome;
    view.hidden = isHome;
    document.querySelectorAll('[data-page]').forEach(node => {
      const active = node.dataset.page === id;
      node.classList.toggle('active', active);
      node.href = pageHref(node.dataset.page);
      if (active) node.setAttribute('aria-current', 'page'); else node.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-home-hash]').forEach(node => {
      node.href = `${pageHref('home')}#${encodeURIComponent(node.dataset.homeHash)}`;
    });
    $('#main-nav').classList.remove('open');
    $('#menu-toggle').setAttribute('aria-expanded', 'false');
    $('#menu-toggle').setAttribute('aria-label', 'Abrir menu');
    if (isHome) {
      document.title = site.siteName;
      return;
    }
    view.replaceChildren();
    const page = (site.pages || []).find(item => item.id === id);
    const heading = make('div', 'page-title-grid');
    const intro = make('div');
    intro.append(make('div', 'section-overline', 'VIDA DA PARÓQUIA'), make('h1', '', page?.title || (id === 'gallery' ? 'Galeria' : 'Contactos')));
    heading.append(intro, make('p', '', page?.intro || (id === 'gallery' ? 'Momentos e imagens da vida da comunidade.' : 'Estamos disponíveis para ajudar.')));
    view.append(make('a', 'page-back', '← Voltar à página inicial'));
    view.lastChild.href = pageHref('home');
    view.lastChild.dataset.page = 'home';
    view.append(heading);
    const sections = sectionsFor(id, page);
    if (sections.length) {
      const defaultSection = id === 'contacts' ? 'paroquia' : sections[0]?.id;
      const activeSection = sections.find(section => section.id === currentSection()) || sections.find(section => section.id === defaultSection) || sections[0];
      const activeTabId = renderSectionSelector(view, id, sections, activeSection.id);
      const sectionContent = make('div', 'page-section-content');
      sectionContent.id = 'page-section-panel';
      sectionContent.setAttribute('role', 'tabpanel');
      sectionContent.setAttribute('aria-labelledby', activeTabId);
      sectionContent.tabIndex = 0;
      if (activeSection.kind === 'group') sectionContent.append(renderGroupSection(activeSection.group));
      else if (activeSection.kind === 'photos') renderGalleryPage(sectionContent);
      else if (activeSection.kind === 'videos') sectionContent.append(make('div', 'empty-state', 'A videoteca ficará disponível quando a Paróquia indicar os vídeos a publicar.'));
      else if (activeSection.kind === 'resources') renderResourceSection(sectionContent);
      else renderContactPage(sectionContent, activeSection.kind);
      view.append(sectionContent);
    } else {
      view.append(make('div', 'empty-state', 'Esta secção está a ser preparada pela Paróquia.'));
    }
    document.title = `${page?.title || (id === 'gallery' ? 'Galeria' : 'Contactos')} · ${site.siteName}`;
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function render() {
    if (site.preview) {
      const banner = $('#preview-banner');
      banner.hidden = false;
      banner.textContent = site.previewMessage || 'Pré-visualização do site. Alguma informação está por confirmar.';
    }
    renderHero();
    renderSchedules();
    renderEvents();
    renderPastoralCards();
    renderQuickLinks();
    renderContactsFooter();
    $('#year').textContent = String(new Date().getFullYear());
    showPage();
  }

  async function start() {
    const contentUrl = document.documentElement.dataset.staticSite === 'true' ? new URL('data/site.json', siteBase) : '/api/content';
    const response = await fetch(contentUrl, { cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível carregar o site.');
    site = await response.json();
    render();
    window.addEventListener('hashchange', showPage);
    window.addEventListener('popstate', showPage);
    $('#menu-toggle').addEventListener('click', () => {
      const open = $('#main-nav').classList.toggle('open');
      $('#menu-toggle').setAttribute('aria-expanded', String(open));
      $('#menu-toggle').setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !searchPanel.hidden) {
        searchPanel.hidden = true;
        searchToggle.setAttribute('aria-expanded', 'false');
        searchToggle.setAttribute('aria-label', 'Abrir pesquisa');
        searchToggle.focus();
      }
      if (event.key === 'Escape' && $('#main-nav').classList.contains('open')) {
        $('#main-nav').classList.remove('open');
        $('#menu-toggle').setAttribute('aria-expanded', 'false');
        $('#menu-toggle').setAttribute('aria-label', 'Abrir menu');
        $('#menu-toggle').focus();
      }
    });
    const searchToggle = $('#search-toggle');
    const searchPanel = $('#search-panel');
    const searchInput = $('#search-input');
    searchToggle.addEventListener('click', () => {
      const open = searchPanel.hidden;
      searchPanel.hidden = !open;
      searchToggle.setAttribute('aria-expanded', String(open));
      searchToggle.setAttribute('aria-label', open ? 'Fechar pesquisa' : 'Abrir pesquisa');
      if (open) searchInput.focus();
    });
    $('#search-form').addEventListener('submit', event => {
      event.preventDefault();
      renderSearchResults(searchInput.value);
    });
    searchInput.addEventListener('input', () => renderSearchResults(searchInput.value));
    $('#search-results').addEventListener('click', event => {
      if (event.target.closest('a')) {
        searchPanel.hidden = true;
        searchToggle.setAttribute('aria-expanded', 'false');
        searchToggle.setAttribute('aria-label', 'Abrir pesquisa');
      }
    });
    document.addEventListener('click', event => {
      const link = event.target.closest('a[data-page]');
      if (link) $('#main-nav').classList.remove('open');
    });
  }

  start().catch(error => {
    document.body.innerHTML = '<main style="max-width:640px;margin:12vh auto;padding:24px;font-family:Arial,sans-serif"><h1>Não foi possível abrir o site</h1><p>Inicia o servidor local e volta a carregar esta página.</p></main>';
    console.error(error);
  });
})();

