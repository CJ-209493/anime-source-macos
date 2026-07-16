const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const SEARX_PORT = 18080;
const RSSHUB_PORT = 11200;
const USER_AGENT = 'AnimeSource/0.1 (local personal research tool)';
const services = { searxng: null, rsshub: null };
const serviceState = {
  searxng: { state: 'starting', detail: '正在启动本地元搜索' },
  rsshub: { state: 'starting', detail: '正在启动本地订阅服务' },
  bangumi: { state: 'online', detail: '远程 API' },
};

let mainWindow;

function runtimePaths() {
  if (app.isPackaged) {
    const root = path.join(process.resourcesPath, 'runtime');
    return {
      searx: path.join(root, 'searxng'),
      python: path.join(root, 'python-3.13', 'bin', 'python3.13'),
      pythonHome: path.join(root, 'python-3.13'),
      pythonSite: path.join(root, 'python-site'),
      rsshub: path.join(root, 'rsshub'),
    };
  }
  const stack = path.join(__dirname, '..', 'anime-source-stack', 'vendor');
  return {
    searx: path.join(stack, 'searxng'),
    python: path.join(stack, 'searxng', '.venv', 'bin', 'python'),
    pythonHome: null,
    pythonSite: null,
    rsshub: path.join(stack, 'rsshub'),
  };
}

function writeSearxSettings() {
  const settingsPath = path.join(app.getPath('userData'), 'searxng-settings.yml');
  const settings = `use_default_settings: true
general:
  debug: false
  instance_name: "Anime Source Search"
search:
  safe_search: 1
  autocomplete: ""
  formats:
    - html
    - json
server:
  bind_address: "127.0.0.1"
  port: ${SEARX_PORT}
  secret_key: "anime-source-local-only"
  limiter: false
  image_proxy: false
engines:
  - name: wikidata
    disabled: true
`;
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  fs.writeFileSync(settingsPath, settings);
  return settingsPath;
}

function appendLog(service, chunk) {
  const logDir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  fs.appendFileSync(path.join(logDir, `${service}.log`), chunk.toString());
}

async function endpointReady(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForService(name, url) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await endpointReady(url)) {
      serviceState[name] = { state: 'online', detail: '本地服务已就绪' };
      mainWindow?.webContents.send('service-state', serviceState);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  serviceState[name] = { state: 'error', detail: '启动超时，请查看日志' };
  mainWindow?.webContents.send('service-state', serviceState);
}

async function startServices() {
  const runtime = runtimePaths();
  if (await endpointReady(`http://127.0.0.1:${SEARX_PORT}/`)) {
    serviceState.searxng = { state: 'online', detail: '复用已运行服务' };
  } else {
    const settingsPath = writeSearxSettings();
    const env = {
      ...process.env,
      SEARXNG_SETTINGS_PATH: settingsPath,
      PYTHONDONTWRITEBYTECODE: '1',
    };
    if (runtime.pythonHome) {
      env.PYTHONHOME = runtime.pythonHome;
      env.PYTHONPATH = `${runtime.searx}:${runtime.pythonSite}`;
    }
    services.searxng = spawn(runtime.python, ['-m', 'searx.webapp'], {
      cwd: runtime.searx,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    services.searxng.stdout.on('data', (chunk) => appendLog('searxng', chunk));
    services.searxng.stderr.on('data', (chunk) => appendLog('searxng', chunk));
    services.searxng.on('exit', (code) => {
      if (code !== null && code !== 0) {
        serviceState.searxng = { state: 'error', detail: `服务退出（${code}）` };
        mainWindow?.webContents.send('service-state', serviceState);
      }
    });
    waitForService('searxng', `http://127.0.0.1:${SEARX_PORT}/`);
  }

  if (await endpointReady(`http://127.0.0.1:${RSSHUB_PORT}/`)) {
    serviceState.rsshub = { state: 'online', detail: '复用已运行服务' };
  } else {
    services.rsshub = spawn(process.execPath, [path.join(runtime.rsshub, 'dist', 'index.mjs')], {
      cwd: runtime.rsshub,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        NODE_ENV: 'production',
        NO_LOGFILES: 'true',
        PORT: String(RSSHUB_PORT),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    services.rsshub.stdout.on('data', (chunk) => appendLog('rsshub', chunk));
    services.rsshub.stderr.on('data', (chunk) => appendLog('rsshub', chunk));
    services.rsshub.on('exit', (code) => {
      if (code !== null && code !== 0) {
        serviceState.rsshub = { state: 'error', detail: `服务退出（${code}）` };
        mainWindow?.webContents.send('service-state', serviceState);
      }
    });
    waitForService('rsshub', `http://127.0.0.1:${RSSHUB_PORT}/`);
  }
}

function cleanText(value = '') {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function absoluteUrl(value, base) {
  try {
    const url = new URL(value, base);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

async function fetchChecked(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'User-Agent': USER_AGENT, Accept: '*/*', ...(options.headers || {}) },
    signal: AbortSignal.timeout(options.timeout || 30000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
  return response;
}

ipcMain.handle('service-status', () => serviceState);

ipcMain.handle('bangumi-calendar', async () => {
  const response = await fetchChecked('https://api.bgm.tv/calendar');
  return response.json();
});

ipcMain.handle('bangumi-search', async (_event, { keyword, limit = 20 }) => {
  const endpoint = new URL('https://api.bgm.tv/v0/search/subjects');
  endpoint.searchParams.set('limit', String(Math.min(limit, 50)));
  endpoint.searchParams.set('offset', '0');
  const response = await fetchChecked(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ keyword, filter: { type: [2] } }),
  });
  return response.json();
});

ipcMain.handle('searx-search', async (_event, { query, limit = 30, language = 'zh-CN' }) => {
  const endpoint = new URL(`http://127.0.0.1:${SEARX_PORT}/search`);
  endpoint.searchParams.set('q', query);
  endpoint.searchParams.set('format', 'json');
  endpoint.searchParams.set('language', language);
  endpoint.searchParams.set('safesearch', '1');
  const response = await fetchChecked(endpoint, { headers: { 'X-Real-IP': '127.0.0.1' } });
  const data = await response.json();
  data.results = (data.results || []).slice(0, limit);
  return data;
});

ipcMain.handle('rsshub-fetch', async (_event, { route }) => {
  const safeRoute = `/${String(route || '').replace(/^\/+/, '')}`;
  const response = await fetchChecked(`http://127.0.0.1:${RSSHUB_PORT}${safeRoute}`, {
    timeout: 45000,
  });
  const xml = await response.text();
  const channelTitle = cleanText(xml.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1] || 'RSSHub');
  const items = [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].slice(0, 40).map((match) => {
    const block = match[1];
    const read = (tag) => cleanText(block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i'))?.[1] || '');
    return { title: read('title'), link: read('link'), description: read('description'), pubDate: read('pubDate') };
  });
  return { title: channelTitle, route: safeRoute, items };
});

ipcMain.handle('inspect-page', async (_event, { url: inputUrl }) => {
  const parsed = new URL(inputUrl);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('仅支持 HTTP/HTTPS 页面');
  const response = await fetchChecked(parsed.href, { timeout: 30000 });
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) throw new Error(`页面不是 HTML：${contentType}`);
  const html = (await response.text()).slice(0, 3_000_000);
  const title = cleanText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || parsed.hostname);
  const description = cleanText(html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']*)/i)?.[1] || '');
  const links = [];
  const seen = new Set();
  for (const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const link = absoluteUrl(match[1], parsed.href);
    const label = cleanText(match[2]);
    if (!link || seen.has(link) || !label) continue;
    seen.add(link);
    links.push({ title: label.slice(0, 160), link, host: new URL(link).hostname });
    if (links.length >= 80) break;
  }
  return { title, description, url: response.url, host: parsed.hostname, links };
});

ipcMain.handle('open-external', (_event, target) => {
  const url = new URL(target);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('不支持的链接类型');
  return shell.openExternal(url.href);
});

ipcMain.handle('open-logs', () => shell.openPath(path.join(app.getPath('userData'), 'logs')));

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1000,
    minHeight: 680,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#f5f2eb',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();
  startServices();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  for (const service of Object.values(services)) {
    if (service && !service.killed) service.kill('SIGTERM');
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
