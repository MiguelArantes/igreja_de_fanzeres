const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const SITE_FILE = path.join(DATA_DIR, 'site.json');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
let cookieSecure = String(process.env.COOKIE_SECURE || 'false').toLowerCase() === 'true';
const SESSION_MS = 8 * 60 * 60 * 1000;
const MAX_JSON = 1024 * 1024;
const MAX_IMAGE = 8 * 1024 * 1024;
const sessions = new Map();
const loginAttempts = new Map();

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const rawLine of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const index = line.indexOf('=');
    if (index < 1) continue;
    const name = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[name] === undefined) process.env[name] = value;
  }
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' https://upload.wikimedia.org https://commons.wikimedia.org data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-src https://www.openstreetmap.org; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'");
}

function sendJson(res, status, value, extraHeaders = {}) {
  const data = Buffer.from(JSON.stringify(value));
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': data.length, 'Cache-Control': 'no-store', ...extraHeaders });
  res.end(data);
}

async function readBody(req, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new HttpError(413, 'O ficheiro excede o limite permitido.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req, maxBytes = MAX_JSON) {
  const buffer = await readBody(req, maxBytes);
  try { return JSON.parse(buffer.toString('utf8')); }
  catch { throw new HttpError(400, 'O conteúdo enviado não é JSON válido.'); }
}

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map(part => part.trim()).filter(Boolean).map(part => {
    const index = part.indexOf('=');
    return index < 0 ? [part, ''] : [part.slice(0, index), decodeURIComponent(part.slice(index + 1))];
  }));
}

function sessionFrom(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const id = cookies.fanzeres_admin;
  if (!id) return null;
  const session = sessions.get(id);
  if (!session) return null;
  if (Date.now() > session.expires) { sessions.delete(id); return null; }
  session.expires = Date.now() + SESSION_MS;
  return { id, ...session };
}

function cookieHeader(value, maxAge) {
  const secure = cookieSecure ? '; Secure' : '';
  return `fanzeres_admin=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function requireAdmin(req) {
  const session = sessionFrom(req);
  if (!session) throw new HttpError(401, 'Inicia sessão para continuar.');
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    if (req.headers['x-csrf-token'] !== session.csrf) throw new HttpError(403, 'A sessão expirou. Atualiza a página e tenta novamente.');
  }
  return session;
}

function attemptsFor(ip) {
  const entry = loginAttempts.get(ip);
  if (!entry || Date.now() - entry.started > 15 * 60 * 1000) {
    loginAttempts.set(ip, { started: Date.now(), count: 0 });
    return loginAttempts.get(ip);
  }
  return entry;
}

function normalizedEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function loadAdminCredentials() {
  try { return JSON.parse(await fsp.readFile(ADMIN_FILE, 'utf8')); }
  catch { throw new HttpError(409, 'Ainda não foi criada uma conta de administração.'); }
}

async function saveAdminCredentials(credentials) {
  const temporary = `${ADMIN_FILE}.${crypto.randomUUID()}.tmp`;
  await fsp.writeFile(temporary, JSON.stringify(credentials, null, 2), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
  await fsp.rename(temporary, ADMIN_FILE);
}

function matchesPassword(password, credentials) {
  if (!credentials?.salt || !credentials?.hash) return false;
  const actual = crypto.scryptSync(password, credentials.salt, 64);
  const expected = Buffer.from(credentials.hash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function validImage(buffer, mime) {
  if (mime === 'image/jpeg') return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9;
  if (mime === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'image/gif') return buffer.subarray(0, 6).toString('ascii').startsWith('GIF8');
  if (mime === 'image/webp') return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  return false;
}

function extensionFor(mime) {
  return ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp' })[mime];
}

async function loadSite() {
  try { return JSON.parse(await fsp.readFile(SITE_FILE, 'utf8')); }
  catch { throw new HttpError(500, 'Não foi possível ler os conteúdos do site.'); }
}

async function saveSite(content) {
  if (!content || typeof content !== 'object' || Array.isArray(content) || typeof content.siteName !== 'string' || !Array.isArray(content.pages) || !Array.isArray(content.schedules) || !Array.isArray(content.events) || !Array.isArray(content.links) || !Array.isArray(content.gallery)) {
    throw new HttpError(400, 'A estrutura de conteúdos não é válida.');
  }
  const temporary = `${SITE_FILE}.${crypto.randomUUID()}.tmp`;
  await fsp.writeFile(temporary, JSON.stringify(content, null, 2), { encoding: 'utf8', flag: 'wx' });
  await fsp.rename(temporary, SITE_FILE);
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  if (req.method === 'GET' && pathname === '/api/content') {
    const site = await loadSite();
    return sendJson(res, 200, site);
  }
  if (req.method === 'GET' && pathname === '/api/admin/status') {
    let initialized = false;
    try { await fsp.access(ADMIN_FILE); initialized = true; } catch {}
    const session = sessionFrom(req);
    return sendJson(res, 200, { setupNeeded: !initialized, loggedIn: Boolean(session), csrfToken: session?.csrf || null });
  }
  if (req.method === 'POST' && pathname === '/api/admin/setup') {
    let initialized = false;
    try { await fsp.access(ADMIN_FILE); initialized = true; } catch {}
    if (initialized) throw new HttpError(409, 'A configuração inicial já foi concluída.');
    const body = await readJson(req, 4096);
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 12 || password.length > 200) throw new HttpError(400, 'Escolhe uma palavra-passe com pelo menos 12 caracteres.');
    const email = normalizedEmail(body.email);
    if (!validEmail(email)) throw new HttpError(400, 'Indica um email válido para a conta de administração.');
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    try { await fsp.writeFile(ADMIN_FILE, JSON.stringify({ salt, hash, email, admins: [] }, null, 2), { encoding: 'utf8', mode: 0o600, flag: 'wx' }); }
    catch (error) { if (error.code === 'EEXIST') throw new HttpError(409, 'A configuração inicial já foi concluída.'); throw error; }
    const id = crypto.randomBytes(32).toString('hex');
    const csrf = crypto.randomBytes(32).toString('hex');
    sessions.set(id, { csrf, expires: Date.now() + SESSION_MS });
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(id, SESSION_MS / 1000) });
  }
  if (req.method === 'POST' && pathname === '/api/admin/login') {
    const ip = req.socket.remoteAddress || 'local';
    const attempts = attemptsFor(ip);
    if (attempts.count >= 8) throw new HttpError(429, 'Demasiadas tentativas. Aguarda 15 minutos e tenta novamente.');
    const body = await readJson(req, 4096);
    const password = typeof body.password === 'string' ? body.password : '';
    const email = normalizedEmail(body.email);
    const credentials = await loadAdminCredentials();
    const account = email
      ? ([credentials, ...(credentials.admins || [])].find(item => normalizedEmail(item.email) === email))
      : (credentials.email ? undefined : credentials);
    if (!matchesPassword(password, account)) {
      attempts.count += 1;
      throw new HttpError(401, 'Email ou palavra-passe incorretos.');
    }
    loginAttempts.delete(ip);
    const id = crypto.randomBytes(32).toString('hex');
    const csrf = crypto.randomBytes(32).toString('hex');
    sessions.set(id, { csrf, email: account.email || '', expires: Date.now() + SESSION_MS });
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(id, SESSION_MS / 1000) });
  }
  if (req.method === 'POST' && pathname === '/api/admin/logout') {
    const session = requireAdmin(req);
    sessions.delete(session.id);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader('', 0) });
  }
  if (req.method === 'GET' && pathname === '/api/admin/content') {
    requireAdmin(req);
    return sendJson(res, 200, await loadSite());
  }
  if (req.method === 'GET' && pathname === '/api/admin/users') {
    requireAdmin(req);
    const credentials = await loadAdminCredentials();
    return sendJson(res, 200, { primaryEmail: credentials.email || '', admins: (credentials.admins || []).map(({ email }) => ({ email })) });
  }
  if (req.method === 'PUT' && pathname === '/api/admin/users/primary') {
    requireAdmin(req);
    const body = await readJson(req, 4096);
    const email = normalizedEmail(body.email);
    if (!validEmail(email)) throw new HttpError(400, 'Indica um email válido.');
    const credentials = await loadAdminCredentials();
    if ((credentials.admins || []).some(item => normalizedEmail(item.email) === email)) throw new HttpError(409, 'Este email já está associado a outro acesso.');
    credentials.email = email;
    await saveAdminCredentials(credentials);
    return sendJson(res, 200, { ok: true });
  }
  if (req.method === 'POST' && pathname === '/api/admin/users') {
    requireAdmin(req);
    const body = await readJson(req, 4096);
    const email = normalizedEmail(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!validEmail(email)) throw new HttpError(400, 'Indica um email válido.');
    if (password.length < 12 || password.length > 200) throw new HttpError(400, 'A palavra-passe deve ter entre 12 e 200 caracteres.');
    const credentials = await loadAdminCredentials();
    const allEmails = [credentials.email, ...(credentials.admins || []).map(item => item.email)].map(normalizedEmail);
    if (allEmails.includes(email)) throw new HttpError(409, 'Este email já tem acesso ao admin.');
    if ((credentials.admins || []).length >= 30) throw new HttpError(400, 'O limite de 30 acessos adicionais foi atingido.');
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    credentials.admins ||= [];
    credentials.admins.push({ email, salt, hash });
    await saveAdminCredentials(credentials);
    return sendJson(res, 201, { ok: true });
  }
  if (req.method === 'DELETE' && pathname === '/api/admin/users') {
    requireAdmin(req);
    const email = normalizedEmail(url.searchParams.get('email'));
    const credentials = await loadAdminCredentials();
    const before = (credentials.admins || []).length;
    credentials.admins = (credentials.admins || []).filter(item => normalizedEmail(item.email) !== email);
    if (credentials.admins.length === before) throw new HttpError(404, 'Não foi encontrado esse acesso adicional.');
    await saveAdminCredentials(credentials);
    return sendJson(res, 200, { ok: true });
  }
  if (req.method === 'PUT' && pathname === '/api/admin/content') {
    requireAdmin(req);
    const content = await readJson(req);
    await saveSite(content);
    return sendJson(res, 200, { ok: true });
  }
  if (req.method === 'POST' && pathname === '/api/admin/upload') {
    requireAdmin(req);
    const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const buffer = await readBody(req, MAX_IMAGE);
    if (!validImage(buffer, mime)) throw new HttpError(415, 'Usa uma imagem JPG, PNG, GIF ou WebP válida.');
    const filename = `${crypto.randomUUID()}${extensionFor(mime)}`;
    await fsp.writeFile(path.join(UPLOAD_DIR, filename), buffer, { flag: 'wx' });
    return sendJson(res, 201, { url: `/uploads/${filename}` });
  }
  throw new HttpError(404, 'Endereço não encontrado.');
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon'
};

async function serveFile(res, file, cache = 'no-cache') {
  let stat;
  try { stat = await fsp.stat(file); } catch { throw new HttpError(404, 'Página não encontrada.'); }
  if (!stat.isFile()) throw new HttpError(404, 'Página não encontrada.');
  const stream = fs.createReadStream(file);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': cache });
  stream.pipe(res);
  await new Promise((resolve, reject) => { stream.on('end', resolve); stream.on('error', reject); });
}

async function handler(req, res) {
  setSecurityHeaders(res);
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Método não permitido.');
    if (url.pathname.startsWith('/uploads/')) {
      const filename = path.basename(decodeURIComponent(url.pathname.slice('/uploads/'.length)));
      if (!filename || filename !== decodeURIComponent(url.pathname.slice('/uploads/'.length))) throw new HttpError(404, 'Ficheiro não encontrado.');
      return await serveFile(res, path.join(UPLOAD_DIR, filename), 'public, max-age=86400');
    }
    const pageIds = new Set(['gallery', 'contacts']);
    const routeSlugs = { parish: 'paroquia', liturgical: 'pastoral-liturgica', catechetical: 'catequese', charity: 'pastoral-caritativa', gallery: 'galeria', contacts: 'contactos' };
    try {
      const publicSite = JSON.parse(await fsp.readFile(SITE_FILE, 'utf8'));
      for (const page of publicSite.pages || []) {
        pageIds.add(page.id);
        pageIds.add(routeSlugs[page.id] || page.id);
      }
      pageIds.add('galeria');
      pageIds.add('contactos');
    } catch { /* The regular content endpoint reports a readable error below. */ }
    const pageRoute = url.pathname.replace(/^\/+|\/+$/g, '');
    const route = url.pathname === '/admin' || url.pathname === '/admin/'
      ? '/admin.html'
      : pageIds.has(pageRoute) ? '/index.html' : url.pathname;
    const relative = decodeURIComponent(route.replace(/^\/+/, '') || 'index.html');
    const file = path.resolve(PUBLIC_DIR, relative);
    if (!file.startsWith(`${PUBLIC_DIR}${path.sep}`) && file !== path.join(PUBLIC_DIR, 'index.html')) throw new HttpError(404, 'Página não encontrada.');
    return await serveFile(res, file);
  } catch (error) {
    if (res.headersSent) { res.destroy(); return; }
    const status = error instanceof HttpError ? error.status : 500;
    const message = error instanceof HttpError ? error.message : 'Ocorreu um erro interno.';
    sendJson(res, status, { error: message });
  }
}

async function main() {
  loadDotEnv();
  cookieSecure = String(process.env.COOKIE_SECURE || 'false').toLowerCase() === 'true';
  await fsp.mkdir(DATA_DIR, { recursive: true });
  await fsp.mkdir(UPLOAD_DIR, { recursive: true });
  try { await fsp.access(SITE_FILE); }
  catch { throw new Error('Falta o ficheiro data/site.json.'); }
  const server = http.createServer(handler);
  server.listen(Number(process.env.PORT || PORT), process.env.HOST || HOST, () => {
    console.log(`Site da Paróquia disponível em http://localhost:${Number(process.env.PORT || PORT)}`);
    console.log(`Área de administração: http://localhost:${Number(process.env.PORT || PORT)}/admin`);
    if ((process.env.HOST || HOST) !== '127.0.0.1' && (process.env.HOST || HOST) !== 'localhost') console.log('Confirma que o servidor está protegido por HTTPS e firewall antes de o expor na internet.');
  });
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });

