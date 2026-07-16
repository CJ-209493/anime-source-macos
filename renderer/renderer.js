const state = { method: 'bangumi', services: {}, loading: false };

const methodConfig = {
  bangumi: { placeholder: '输入动画名称，例如：葬送的芙莉莲', hint: '通过 Bangumi 动画目录匹配中文名、原名与别名。', kicker: 'CATALOG' },
  web: { placeholder: '输入作品名与来源关键词，例如：胆大党 官方播放', hint: '通过本地 SearXNG 聚合公开搜索结果，适合寻找官网、播放页与资讯页。', kicker: 'META SEARCH' },
  rss: { placeholder: '输入 RSSHub 路由，例如：/bilibili/user/video/2', hint: '直接调用内置 RSSHub 路由；部分路由可能需要 Cookie 或额外配置。', kicker: 'FOLLOW' },
  inspect: { placeholder: '输入公开网页 URL，例如：https://example.com/anime', hint: '读取页面标题、描述和站内外链接；不绕过登录、付费墙或 DRM。', kicker: 'PAGE MAP' },
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 3500);
}

function setLoading(loading) {
  state.loading = loading;
  $('#searchButton').disabled = loading;
  $('#searchButton').textContent = loading ? '正在查找…' : '开始查找';
}

function updateServices(services) {
  state.services = services;
  const localReady = ['searxng', 'rsshub'].every((name) => services[name]?.state === 'online');
  $('#globalDot').classList.toggle('online', localReady);
  $('#globalStatus').textContent = localReady ? '本地后端已就绪' : '部分服务启动中';
  const labels = { bangumi: 'Bangumi API', searxng: 'SearXNG', rsshub: 'RSSHub' };
  $('#serviceCards').innerHTML = Object.entries(labels).map(([key, label]) => {
    const item = services[key] || { state: 'starting', detail: '等待状态' };
    const statusLabel = { online: '正常', starting: '启动中', error: '异常' }[item.state] || item.state;
    return `<article class="service-card"><div class="service-top"><h3>${label}</h3><span class="badge ${item.state}">${statusLabel}</span></div><p>${escapeHtml(item.detail)}<br>${key === 'bangumi' ? '在线动画目录与放送日历' : key === 'searxng' ? '127.0.0.1:18080 · 元搜索' : '127.0.0.1:11200 · RSS 生成'}</p></article>`;
  }).join('');
}

function setMethod(method) {
  state.method = method;
  $$('.method').forEach((button) => button.classList.toggle('active', button.dataset.method === method));
  const config = methodConfig[method];
  $('#queryInput').placeholder = config.placeholder;
  $('#formHint').textContent = config.hint;
  $('#resultKicker').textContent = config.kicker;
  $('#queryInput').focus();
}

function imageUrl(item) {
  return item.images?.medium || item.images?.common || '';
}

function renderBangumi(data) {
  const items = data.data || [];
  $('#resultTitle').textContent = '动画目录结果';
  $('#resultMeta').textContent = `匹配到 ${data.total || items.length} 个条目 · 显示 ${items.length} 个`;
  $('#results').className = 'results';
  $('#results').innerHTML = items.length ? items.map((item, index) => `
    <article class="result-card">
      ${imageUrl(item) ? `<img class="poster" src="${escapeHtml(imageUrl(item))}" />` : `<div class="result-number">${String(index + 1).padStart(2, '0')}</div>`}
      <div class="result-main"><h3>${escapeHtml(item.name_cn || item.name)}</h3><p>${escapeHtml(item.name_cn ? item.name : (item.summary || '暂无简介'))}</p><div class="tags">${(item.tags || []).slice(0, 4).map((tag) => `<span class="tag">${escapeHtml(tag.name)}</span>`).join('')}</div></div>
      <button class="open-link" data-url="https://bgm.tv/subject/${item.id}">查看条目 ↗</button>
    </article>`).join('') : '<div class="empty-state"><h3>没有找到匹配条目</h3><p>可以尝试原名、英文名或缩短关键词。</p></div>';
}

function renderWeb(data) {
  const items = data.results || [];
  $('#resultTitle').textContent = '公开网页来源';
  $('#resultMeta').textContent = `${items.length} 个结果 · 来自本地 SearXNG`;
  $('#results').className = 'results';
  $('#results').innerHTML = items.length ? items.map((item, index) => `
    <article class="result-card"><div class="result-number">${String(index + 1).padStart(2, '0')}</div><div class="result-main"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.content || item.url)}</p><div class="tags">${(item.engines || [item.engine]).filter(Boolean).slice(0, 3).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}</div></div><button class="open-link" data-url="${escapeHtml(item.url)}">打开来源 ↗</button></article>`).join('') : '<div class="empty-state"><h3>没有得到可用结果</h3><p>搜索引擎可能暂时限流，可以稍后重试或调整关键词。</p></div>';
}

function renderRss(data) {
  $('#resultTitle').textContent = data.title || 'RSSHub 结果';
  $('#resultMeta').textContent = `${data.items.length} 条更新 · ${data.route}`;
  $('#results').className = 'results';
  $('#results').innerHTML = data.items.length ? data.items.map((item, index) => `
    <article class="result-card"><div class="result-number">${String(index + 1).padStart(2, '0')}</div><div class="result-main"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description || item.pubDate || 'RSS 更新')}</p>${item.pubDate ? `<div class="tags"><span class="tag">${escapeHtml(item.pubDate)}</span></div>` : ''}</div>${item.link ? `<button class="open-link" data-url="${escapeHtml(item.link)}">打开更新 ↗</button>` : ''}</article>`).join('') : '<div class="empty-state"><h3>路由可访问，但暂时没有条目</h3></div>';
}

function renderInspect(data) {
  $('#resultTitle').textContent = data.title;
  $('#resultMeta').textContent = `${data.links.length} 个页面链接 · ${data.host}`;
  $('#results').className = 'results';
  $('#results').innerHTML = data.links.length ? data.links.map((item, index) => `
    <article class="result-card"><div class="result-number">${String(index + 1).padStart(2, '0')}</div><div class="result-main"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.link)}</p><div class="tags"><span class="tag">${escapeHtml(item.host)}</span></div></div><button class="open-link" data-url="${escapeHtml(item.link)}">打开页面 ↗</button></article>`).join('') : '<div class="empty-state"><h3>页面中没有发现可展示链接</h3><p>可能是由 JavaScript 动态渲染，或页面限制了自动访问。</p></div>';
}

async function runSearch() {
  const query = $('#queryInput').value.trim();
  if (!query) return showToast('请先输入关键词、路由或 URL');
  setLoading(true);
  $('#resultTitle').textContent = '正在整理结果';
  $('#resultMeta').textContent = '请稍候';
  try {
    if (state.method === 'bangumi') renderBangumi(await window.animeSource.bangumiSearch({ keyword: query, limit: 24 }));
    if (state.method === 'web') renderWeb(await window.animeSource.webSearch({ query, limit: 30 }));
    if (state.method === 'rss') renderRss(await window.animeSource.rssFetch({ route: query }));
    if (state.method === 'inspect') renderInspect(await window.animeSource.inspectPage({ url: query }));
  } catch (error) {
    $('#resultTitle').textContent = '查询未完成';
    $('#resultMeta').textContent = '查看错误信息后重试';
    $('#results').className = 'results empty-state';
    $('#results').innerHTML = `<h3>此调用暂时不可用</h3><p>${escapeHtml(error.message || String(error))}</p>`;
    showToast(error.message || String(error));
  } finally {
    setLoading(false);
  }
}

async function loadCalendar() {
  const grid = $('#calendarGrid');
  grid.innerHTML = '<div class="loading-card">正在加载 Bangumi 日历…</div>';
  try {
    const days = await window.animeSource.calendar();
    grid.innerHTML = days.map((day) => `<article class="day-card"><h3>${escapeHtml(day.weekday.cn)} <small>${escapeHtml(day.weekday.en)}</small></h3><div class="day-list">${day.items.slice(0, 12).map((item) => `<button class="day-item" data-url="https://bgm.tv/subject/${item.id}">${item.images?.small ? `<img src="${escapeHtml(item.images.small)}" />` : ''}<span><strong>${escapeHtml(item.name_cn || item.name)}</strong><small>${escapeHtml(item.name_cn ? item.name : '')}</small></span></button>`).join('')}</div></article>`).join('');
  } catch (error) {
    grid.innerHTML = `<div class="loading-card">日历加载失败：${escapeHtml(error.message || String(error))}</div>`;
  }
}

document.addEventListener('click', (event) => {
  const external = event.target.closest('[data-url]');
  if (external) window.animeSource.openExternal(external.dataset.url).catch((error) => showToast(error.message));
});

$$('.nav-item').forEach((button) => button.addEventListener('click', () => {
  $$('.nav-item').forEach((item) => item.classList.toggle('active', item === button));
  $$('.view').forEach((view) => view.classList.toggle('active', view.id === button.dataset.view));
  if (button.dataset.view === 'calendar') loadCalendar();
}));

$$('.method').forEach((button) => button.addEventListener('click', () => setMethod(button.dataset.method)));
$('#searchForm').addEventListener('submit', (event) => { event.preventDefault(); runSearch(); });
$('#refreshCalendar').addEventListener('click', loadCalendar);
$('#openLogs').addEventListener('click', () => window.animeSource.openLogs());

window.animeSource.status().then(updateServices);
window.animeSource.onStatus(updateServices);
