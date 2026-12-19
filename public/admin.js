(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  let content = null;
  let csrfToken = '';
  let activeTab = 'general';
  let activePageId = '';

  function message(node, text, type = '') {
    node.textContent = text;
    node.className = `message${type ? ` ${type}` : ''}`;
    node.hidden = false;
  }

  function hideMessage(node) { node.hidden = true; node.textContent = ''; }

  async function request(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options });
    let body = {};
    try { body = await response.json(); } catch {}
    if (!response.ok) throw new Error(body.error || 'Não foi possível concluir o pedido.');
    return body;
  }

  function showAuth(setupNeeded) {
    $('#editor-view').hidden = true;
    $('#auth-view').hidden = false;
    $('#login-form').hidden = setupNeeded;
    $('#setup-form').hidden = !setupNeeded;
    $('#auth-title').textContent = setupNeeded ? 'Criar acesso de administração' : 'Gestão do site';
    $('#auth-intro').textContent = setupNeeded
      ? 'Esta é a primeira utilização. Cria o acesso principal com o teu email e uma palavra-passe segura.'
      : 'Acede para atualizar a informação da Paróquia.';
    hideMessage($('#auth-message'));
  }

  async function readStatus() {
    try {
      const state = await request('/api/admin/status');
      csrfToken = state.csrfToken || '';
      if (state.loggedIn) await openEditor();
      else showAuth(state.setupNeeded);
    } catch (error) {
      showAuth(true);
      message($('#auth-message'), `Não foi possível contactar o servidor: ${error.message}`, 'error');
    }
  }

  async function openEditor() {
    try {
      content = await request('/api/admin/content');
      const state = await request('/api/admin/status');
      csrfToken = state.csrfToken || csrfToken;
      $('#auth-view').hidden = true;
      $('#editor-view').hidden = false;
      fillGeneral();
      fillSchedules();
      fillPages();
      fillContacts();
      fillGallery();
      await fillAdminUsers();
      activateTab('general');
    } catch (error) {
      showAuth(false);
      message($('#auth-message'), error.message, 'error');
    }
  }

  function field(id, value) { $(`#${id}`).value = value ?? ''; }

  function fillGeneral() {
    field('site-name', content.siteName);
    field('site-tagline', content.tagline);
    field('hero-title', content.hero?.title);
    field('hero-intro', content.hero?.intro);
    field('hero-eyebrow', content.hero?.eyebrow);
    field('hero-image', content.hero?.imageUrl);
    field('hero-alt', content.hero?.imageAlt);
    field('hero-credit', content.hero?.imageCredit);
    field('hero-credit-url', content.hero?.imageCreditUrl);
    field('welcome-title', content.welcomeTitle);
    field('welcome-body', content.welcomeBody);
    field('preview-message', content.previewMessage);
    $('#preview-enabled').checked = Boolean(content.preview);
    renderLinks();
  }

  function renderLinks() {
    const root = $('#link-editor');
    root.replaceChildren();
    (content.links || []).forEach((item, index) => {
      const card = make('div', 'item-card link-card');
      const head = make('div', 'item-card-head');
      head.append(make('strong', '', item.label || `Ligação ${index + 1}`), removeButton(() => { collectLinks(); content.links.splice(index, 1); renderLinks(); }));
      card.append(head);
      const fields = make('div', 'item-fields');
      fields.append(textField('Nome', 'data-label', item.label));
      fields.append(textField('Endereço da ligação', 'data-url', item.url, 'url'));
      fields.append(textField('Descrição curta', 'data-description', item.description, 'text', true));
      card.append(fields);
      root.append(card);
    });
  }

  function collectLinks() {
    content.links = $$('.link-card', $('#link-editor')).map(card => ({
      label: $('[data-label]', card).value.trim(), url: $('[data-url]', card).value.trim(), description: $('[data-description]', card).value.trim()
    })).filter(item => item.label && item.url);
  }

  function fillSchedules() { renderSchedules(); renderEvents(); }

  function renderSchedules() {
    const root = $('#schedule-editor');
    root.replaceChildren();
    (content.schedules || []).forEach((item, index) => {
      const card = make('div', 'item-card schedule-card');
      const head = make('div', 'item-card-head');
      head.append(make('strong', '', item.place || `Horário ${index + 1}`), removeButton(() => { collectSchedules(); content.schedules.splice(index, 1); renderSchedules(); }));
      card.append(head);
      const fields = make('div', 'item-fields');
      fields.append(textField('Local / tipo', 'data-place', item.place));
      fields.append(textField('Dia ou descrição', 'data-day', item.day));
      fields.append(textField('Hora', 'data-time', item.time));
      fields.append(textField('Nota complementar', 'data-note', item.note));
      card.append(fields, checkField('Mostrar no site', 'data-published', item.published !== false));
      root.append(card);
    });
    if (!root.children.length) root.append(make('div', 'empty-gallery', 'Ainda não há horários. Usa “Adicionar horário” para criar a primeira linha.'));
  }

  function collectSchedules() {
    content.schedules = $$('.schedule-card', $('#schedule-editor')).map(card => ({
      place: $('[data-place]', card).value.trim(), day: $('[data-day]', card).value.trim(), time: $('[data-time]', card).value.trim(),
      note: $('[data-note]', card).value.trim(), published: $('[data-published]', card).checked
    })).filter(item => item.place || item.day || item.time);
  }

  function renderEvents() {
    const root = $('#event-editor');
    root.replaceChildren();
    (content.events || []).forEach((item, index) => {
      const card = make('div', 'item-card event-card');
      const head = make('div', 'item-card-head');
      head.append(make('strong', '', item.title || `Atividade ${index + 1}`), removeButton(() => { collectEvents(); content.events.splice(index, 1); renderEvents(); }));
      card.append(head);
      const fields = make('div', 'item-fields');
      fields.append(textField('Nome da atividade', 'data-title', item.title));
      fields.append(textField('Data e hora', 'data-date', item.date));
      fields.append(textField('Local ou nota', 'data-details', item.details));
      fields.append(textField('Ligação para mais informação', 'data-url', item.url, 'url'));
      card.append(fields, checkField('Mostrar no site', 'data-published', item.published !== false));
      root.append(card);
    });
    if (!root.children.length) root.append(make('div', 'empty-gallery', 'Ainda não há atividades na agenda.'));
  }

  function collectEvents() {
    content.events = $$('.event-card', $('#event-editor')).map(card => ({
      title: $('[data-title]', card).value.trim(), date: $('[data-date]', card).value.trim(), details: $('[data-details]', card).value.trim(),
      url: $('[data-url]', card).value.trim(), published: $('[data-published]', card).checked
    })).filter(item => item.title);
  }

  function fillPages() {
    if (!content.pages?.length) return;
    activePageId = content.pages[0].id;
    renderPageChoices();
    renderPageForm();
  }

  function renderPageChoices() {
    const root = $('#page-choices');
    root.replaceChildren();
    for (const [index, page] of (content.pages || []).entries()) {
      const choice = make('button', 'page-choice');
      choice.type = 'button';
      choice.classList.toggle('active', page.id === activePageId);
      choice.setAttribute('aria-pressed', String(page.id === activePageId));
      choice.append(make('span', 'page-choice-number', String(index + 1).padStart(2, '0')));
      const label = make('span', 'page-choice-label');
      label.append(make('strong', '', page.nav || page.title), make('small', '', page.title || 'Página pastoral'));
      choice.append(label);
      choice.addEventListener('click', () => {
        if (page.id === activePageId) return;
        collectPageForm();
        activePageId = page.id;
        renderPageChoices();
        renderPageForm();
      });
      root.append(choice);
    }
  }

  function collectPageForm() {
    const page = (content.pages || []).find(item => item.id === activePageId);
    if (!page) return;
    page.title = $('#page-title').value.trim();
    page.nav = $('#page-nav').value.trim();
    page.intro = $('#page-intro').value.trim();
    page.groups = $$('.group-card-editor', $('#group-editor')).map(card => ({
      title: $('[data-group-title]', card).value.trim(),
      items: $('[data-group-items]', card).value.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    })).filter(group => group.title || group.items.length);
  }

  function renderPageForm() {
    const page = (content.pages || []).find(item => item.id === activePageId);
    if (!page) return;
    field('page-title', page.title);
    field('page-nav', page.nav);
    field('page-intro', page.intro);
    const root = $('#group-editor');
    root.replaceChildren();
    for (const [index, group] of (page.groups || []).entries()) {
      const card = make('div', 'item-card group-card-editor admin-section-card');
      const head = make('div', 'item-card-head');
      const titleWrap = make('div', 'admin-section-title');
      titleWrap.append(make('span', 'admin-section-number', `SECÇÃO ${String(index + 1).padStart(2, '0')}`), make('strong', '', group.title || `Secção ${index + 1}`));
      head.append(titleWrap, removeButton(() => { collectPageForm(); page.groups.splice(index, 1); renderPageForm(); }));
      card.append(head);
      const fields = make('div', 'item-fields');
      const titleField = textField('Título da secção', 'data-group-title', group.title, 'text', true);
      $('[data-group-title]', titleField).addEventListener('input', event => {
        titleWrap.querySelector('strong').textContent = event.target.value.trim() || `Secção ${index + 1}`;
      });
      fields.append(titleField);
      const itemsField = textField('Tópicos (um por linha)', 'data-group-items', (group.items || []).join('\n'), 'textarea', true);
      fields.append(itemsField);
      card.append(fields);
      root.append(card);
    }
    if (!root.children.length) root.append(make('div', 'empty-gallery', 'Ainda não há secções nesta página.'));
  }

  function fillContacts() {
    const c = content.contacts || {};
    field('contact-address', c.address); field('contact-email', c.email); field('contact-phone', c.phone);
    field('contact-hours', c.officeHours); field('priest-name', c.priestName); field('priest-phone', c.priestPhone);
    field('useful-contacts', (c.useful || []).join('\n'));
    field('directions-url', content.location?.directionsUrl); field('map-url', content.location?.mapUrl);
  }

  async function fillAdminUsers() {
    const root = $('#admin-users-list');
    root.replaceChildren();
    try {
      const users = await request('/api/admin/users');
      $('#primary-admin-email').value = users.primaryEmail || '';
      const primary = make('div', 'item-card access-user');
      primary.append(make('strong', '', users.primaryEmail || 'Conta principal sem email associado'), make('small', '', 'Acesso principal · palavra-passe atual'));
      root.append(primary);
      for (const user of users.admins) {
        const card = make('div', 'item-card access-user');
        const head = make('div', 'item-card-head');
        head.append(make('strong', '', user.email));
        const remove = make('button', 'remove-button', 'Remover acesso');
        remove.type = 'button';
        remove.addEventListener('click', async () => {
          if (!window.confirm(`Remover o acesso de ${user.email}?`)) return;
          try {
            await request(`/api/admin/users?email=${encodeURIComponent(user.email)}`, { method: 'DELETE', headers: { 'X-CSRF-Token': csrfToken } });
            await fillAdminUsers();
            message($('#save-message'), 'Acesso removido.', 'success');
          } catch (error) { message($('#save-message'), error.message, 'error'); }
        });
        head.append(remove);
        card.append(head, make('small', '', 'Administrador'));
        root.append(card);
      }
    } catch (error) { message($('#save-message'), error.message, 'error'); }
  }

  function collectContacts() {
    content.contacts = {
      ...(content.contacts || {}),
      address: $('#contact-address').value.trim(), email: $('#contact-email').value.trim(), phone: $('#contact-phone').value.trim(),
      officeHours: $('#contact-hours').value.trim(), priestName: $('#priest-name').value.trim(), priestPhone: $('#priest-phone').value.trim(),
      useful: $('#useful-contacts').value.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    };
    content.location = { ...(content.location || {}), directionsUrl: $('#directions-url').value.trim(), mapUrl: $('#map-url').value.trim() };
  }

  function fillGallery() { renderGallery(); }

  function renderGallery() {
    const root = $('#gallery-editor');
    root.replaceChildren();
    (content.gallery || []).forEach((item, index) => {
      const card = make('div', 'gallery-item');
      const image = document.createElement('img');
      image.src = item.imageUrl || '';
      image.alt = item.alt || item.title || '';
      image.loading = 'lazy';
      card.append(image);
      card.append(textField('Legenda', 'data-gallery-title', item.title));
      card.append(textField('Descrição da imagem', 'data-gallery-alt', item.alt));
      card.append(textField('Crédito', 'data-gallery-credit', item.credit));
      card.append(textField('Ligação do crédito', 'data-gallery-credit-url', item.creditUrl, 'url'));
      card.append(checkField('Mostrar no site', 'data-gallery-published', item.published !== false));
      const button = removeButton(() => { collectGallery(); content.gallery.splice(index, 1); renderGallery(); });
      button.classList.add('gallery-remove');
      card.append(button);
      root.append(card);
    });
    if (!root.children.length) root.append(make('div', 'empty-gallery', 'A galeria ainda não tem fotografias.'));
  }

  function collectGallery() {
    content.gallery = $$('.gallery-item', $('#gallery-editor')).map((card, index) => {
      const original = content.gallery[index] || {};
      return {
        ...original,
        title: $('[data-gallery-title]', card).value.trim(), alt: $('[data-gallery-alt]', card).value.trim(),
        credit: $('[data-gallery-credit]', card).value.trim(), creditUrl: $('[data-gallery-credit-url]', card).value.trim(),
        published: $('[data-gallery-published]', card).checked
      };
    });
  }

  function textField(label, attribute, value, type = 'text', wide = false) {
    const wrapper = make('label', wide ? 'wide' : '');
    wrapper.append(make('span', '', label));
    let input;
    if (type === 'textarea') {
      input = document.createElement('textarea');
      input.rows = 3;
    } else {
      input = document.createElement('input');
      input.type = type;
    }
    input.value = value ?? '';
    input.setAttribute(attribute, '');
    wrapper.append(input);
    return wrapper;
  }

  function checkField(label, attribute, checked) {
    const wrapper = make('label', 'check-line');
    const input = document.createElement('input');
    input.type = 'checkbox'; input.checked = Boolean(checked); input.setAttribute(attribute, '');
    wrapper.append(input, make('span', '', label));
    return wrapper;
  }

  function removeButton(callback) {
    const button = make('button', 'remove-button', 'Remover');
    button.type = 'button';
    button.addEventListener('click', callback);
    return button;
  }

  function collectCurrentTab() {
    if (!content) return;
    if (activeTab === 'general') {
      content.siteName = $('#site-name').value.trim();
      content.tagline = $('#site-tagline').value.trim();
      content.hero = { ...(content.hero || {}), title: $('#hero-title').value.trim(), intro: $('#hero-intro').value.trim(), eyebrow: $('#hero-eyebrow').value.trim(), imageUrl: $('#hero-image').value.trim(), imageAlt: $('#hero-alt').value.trim(), imageCredit: $('#hero-credit').value.trim(), imageCreditUrl: $('#hero-credit-url').value.trim() };
      content.welcomeTitle = $('#welcome-title').value.trim(); content.welcomeBody = $('#welcome-body').value.trim();
      content.preview = $('#preview-enabled').checked; content.previewMessage = $('#preview-message').value.trim();
      collectLinks();
    } else if (activeTab === 'schedule') {
      collectSchedules(); collectEvents();
    } else if (activeTab === 'pages') collectPageForm();
    else if (activeTab === 'contacts') collectContacts();
    else if (activeTab === 'gallery') collectGallery();
  }

  function activateTab(tab) {
    collectCurrentTab();
    activeTab = tab;
    $$('.editor-tab').forEach(button => {
      const selected = button.dataset.tab === tab;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    $$('.editor-panel').forEach(panel => panel.classList.toggle('active', panel.dataset.panel === tab));
  }

  async function saveAll() {
    collectCurrentTab();
    const saveButton = $('#save-button');
    const saveMessage = $('#save-message');
    hideMessage(saveMessage);
    saveButton.disabled = true;
    saveButton.textContent = 'A guardar…';
    try {
      await request('/api/admin/content', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }, body: JSON.stringify(content) });
      message(saveMessage, 'Alterações guardadas e publicadas no site.', 'success');
      $('#save-hint').textContent = `Guardado às ${new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}.`;
    } catch (error) {
      message(saveMessage, error.message, 'error');
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = 'Guardar alterações';
    }
  }

  async function uploadImage() {
    const file = $('#gallery-file').files[0];
    const saveMessage = $('#save-message');
    hideMessage(saveMessage);
    if (!file) return message(saveMessage, 'Escolhe primeiro uma fotografia.', 'error');
    if (file.size > 8 * 1024 * 1024) return message(saveMessage, 'A fotografia tem de ter menos de 8 MB.', 'error');
    const button = $('#upload-image');
    button.disabled = true; button.textContent = 'A carregar…';
    try {
      const result = await request('/api/admin/upload', { method: 'POST', headers: { 'Content-Type': file.type, 'X-CSRF-Token': csrfToken }, body: file });
      collectGallery();
      content.gallery.push({ imageUrl: result.url, title: $('#gallery-title').value.trim() || file.name.replace(/\.[^.]+$/, ''), alt: $('#gallery-title').value.trim() || file.name, credit: $('#gallery-credit').value.trim(), creditUrl: $('#gallery-credit-url').value.trim(), published: true });
      renderGallery();
      $('#gallery-file').value = ''; $('#gallery-title').value = ''; $('#gallery-credit').value = ''; $('#gallery-credit-url').value = '';
      message(saveMessage, 'Fotografia carregada. Guarda as alterações para a publicar na galeria.', 'success');
    } catch (error) {
      message(saveMessage, error.message, 'error');
    } finally {
      button.disabled = false; button.textContent = 'Carregar fotografia';
    }
  }

  function bind() {
    $('#setup-form').addEventListener('submit', async event => {
      event.preventDefault();
      const password = $('#setup-password').value;
      try {
        await request('/api/admin/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: $('#setup-email').value, password }) });
        $('#setup-email').value = '';
        $('#setup-password').value = '';
        await readStatus();
      } catch (error) { message($('#auth-message'), error.message, 'error'); }
    });
    $('#login-form').addEventListener('submit', async event => {
      event.preventDefault();
      try {
        await request('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: $('#login-email').value, password: $('#login-password').value }) });
        $('#login-email').value = '';
        $('#login-password').value = '';
        await readStatus();
      } catch (error) { message($('#auth-message'), error.message, 'error'); }
    });
    $('#logout-button').addEventListener('click', async () => {
      try { await request('/api/admin/logout', { method: 'POST', headers: { 'X-CSRF-Token': csrfToken } }); } catch {}
      content = null; showAuth(false);
    });
    $$('.editor-tab').forEach(button => button.addEventListener('click', () => activateTab(button.dataset.tab)));
    $('#save-button').addEventListener('click', saveAll);
    $('#primary-access-form').addEventListener('submit', async event => {
      event.preventDefault();
      try {
        await request('/api/admin/users/primary', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ email: $('#primary-admin-email').value }) });
        await fillAdminUsers();
        message($('#save-message'), 'Email associado à conta principal. A palavra-passe atual continua a ser usada.', 'success');
      } catch (error) { message($('#save-message'), error.message, 'error'); }
    });
    $('#new-admin-form').addEventListener('submit', async event => {
      event.preventDefault();
      try {
        await request('/api/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ email: $('#new-admin-email').value, password: $('#new-admin-password').value }) });
        $('#new-admin-form').reset();
        await fillAdminUsers();
        message($('#save-message'), 'Administrador adicionado. Partilha a palavra-passe inicial de forma privada.', 'success');
      } catch (error) { message($('#save-message'), error.message, 'error'); }
    });
    $('#add-link').addEventListener('click', () => { collectLinks(); content.links.push({ label: '', url: '', description: '' }); renderLinks(); });
    $('#add-schedule').addEventListener('click', () => { collectSchedules(); content.schedules.push({ place: '', day: '', time: '', note: '', published: true }); renderSchedules(); });
    $('#add-event').addEventListener('click', () => { collectEvents(); content.events.push({ title: '', date: '', details: '', url: '', published: true }); renderEvents(); });
    $('#add-group').addEventListener('click', () => { collectPageForm(); const page = content.pages.find(item => item.id === activePageId); page.groups ||= []; page.groups.push({ title: '', items: [] }); renderPageForm(); });
    $('#upload-image').addEventListener('click', uploadImage);
  }

  bind();
  readStatus();
})();
