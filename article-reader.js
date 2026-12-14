// The same reader runs on prebuilt and archived /c/{id} pages.
(() => {
  const reader = document.getElementById('reader');
  if (!reader) return;
  const {itemId, source, api} = reader.dataset;
  const content = reader.querySelector('#article-content');
  const status = reader.querySelector('[role=status]');
  const retry = reader.querySelector('button');
  const sent = new Set();
  let context;

  function track(eventName, action) {
    if (sent.has(action) || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
    try {
      const uuid = (storage, key) => {
        const value = storage.getItem(key) || crypto.randomUUID();
        storage.setItem(key, value);
        return value;
      };
      context ||= {
        anon_id: uuid(localStorage, 'zt_hot_anon'), session_id: uuid(sessionStorage, 'zt_hot_session'),
        request_id: crypto.randomUUID(), module_slug: 'article-detail', page_space: 'dir',
        entry_path: '/c/' + itemId, content_key: 'dir:' + itemId, content_kind: 'article',
        referrer_host: document.referrer ? new URL(document.referrer).hostname.slice(0,100) : null,
        locale: document.documentElement.lang, device_class: innerWidth < 768 ? 'mobile' : 'desktop'
      };
      sent.add(action);
      const event = {...context, event_id: crypto.randomUUID(), occurred_at: new Date().toISOString(),
        event_name: eventName, action_detail: action};
      fetch(api + '/api/analytics/events', {method:'POST', credentials:'omit', keepalive:true,
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({events:[event]})}).catch(() => {});
    } catch (_) { /* Reading also works without persistent storage. */ }
  }

  // Only copy text and reading markup, never third-party handlers, styles or embeds.
  const allowed = new Set('p div span section figure figcaption strong em b i s u small sup sub code pre blockquote ol ul li h1 h2 h3 h4 h5 h6 a img br hr table tbody thead tr td th'.split(' '));
  function copy(node, target) {
    if (node.nodeType === 3) return target.append(node.data);
    const tag = node.localName;
    if (!tag || ['script','style','iframe','object','svg','math','form'].includes(tag)) return;
    let next = target;
    if (allowed.has(tag)) {
      next = document.createElement(tag);
      if (tag === 'img' || tag === 'a') {
        const attr = tag === 'img' ? 'src' : 'href';
        const raw = node.getAttribute(attr);
        if (raw) {
          try {
            const url = new URL(raw, source);
            if (/^https?:$/.test(url.protocol)) next[attr] = url.href;
          } catch (_) {}
        }
        if (tag === 'img') {
          if (!next.src) return;
          next.loading = 'lazy';
          next.referrerPolicy = 'no-referrer';
          next.alt = node.getAttribute('alt') || '';
        } else {
          next.target = '_blank';
          next.rel = 'noopener noreferrer nofollow';
        }
      }
      target.append(next);
    }
    for (const child of node.childNodes) copy(child, next);
  }

  async function read() {
    retry.hidden = true;
    status.textContent = '正在载入正文…';
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 20000);
    try {
      const response = await fetch(api + '/api/feed', {method:'POST', credentials:'omit',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({action:'read', url:source}),
        signal:abort.signal});
      const data = await response.json();
      if (!response.ok || !data.ok || typeof data.content !== 'string') throw Error();
      const template = document.createElement('template');
      template.innerHTML = data.content;
      const fragment = document.createDocumentFragment();
      for (const child of template.content.childNodes) copy(child, fragment);
      if (!fragment.textContent.trim()) throw Error();
      content.replaceChildren(fragment);
      status.textContent = data.cut ? '仅获取到部分正文，可前往原站继续阅读。' : '';
      track('item_open', 'reader_ready');
    } catch (_) {
      status.textContent = '暂时无法载入正文，可重试或前往原站阅读。';
      retry.hidden = false;
      track('engage_action', 'reader_failed');
    } finally {
      clearTimeout(timer);
    }
  }
  retry.onclick = read;
  track('page_view', 'reader_visit');
  read();
})();
