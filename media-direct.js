// Interactive gallery lightbox, inline video loader, and micro-interactions for /c/{id}.
(() => {
  const escText = s => String(s || '');
  const getAnon = () => {
    try {
      let id = localStorage.getItem('zt_hot_anon');
      if (!id) { id = crypto.randomUUID(); localStorage.setItem('zt_hot_anon', id); }
      return id;
    } catch (_) { return ''; }
  };

  // 1. Gallery lightbox with prev/next switching.
  const galImgs = [...document.querySelectorAll('.gal img')];
  if (galImgs.length) {
    let idx = 0;
    const box = document.createElement('div');
    box.id = 'md-lightbox';
    box.hidden = true;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', '图片预览');
    const img = document.createElement('img');
    const info = document.createElement('div');
    info.className = 'lb-info';
    const prev = document.createElement('button');
    prev.type = 'button'; prev.className = 'lb-nav lb-prev'; prev.textContent = '‹'; prev.setAttribute('aria-label', '上一张');
    const next = document.createElement('button');
    next.type = 'button'; next.className = 'lb-nav lb-next'; next.textContent = '›'; next.setAttribute('aria-label', '下一张');
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'lb-close'; close.textContent = '×'; close.setAttribute('aria-label', '关闭');
    const show = n => {
      idx = (n + galImgs.length) % galImgs.length;
      img.src = galImgs[idx].src;
      img.alt = galImgs[idx].alt || '';
      info.textContent = (idx + 1) + ' / ' + galImgs.length;
      box.hidden = false;
    };
    prev.onclick = e => { e.stopPropagation(); show(idx - 1); };
    next.onclick = e => { e.stopPropagation(); show(idx + 1); };
    close.onclick = () => { box.hidden = true; };
    box.onclick = e => { if (e.target === box) box.hidden = true; };
    document.addEventListener('keydown', e => {
      if (box.hidden) return;
      if (e.key === 'Escape') box.hidden = true;
      else if (e.key === 'ArrowLeft') show(idx - 1);
      else if (e.key === 'ArrowRight') show(idx + 1);
    });
    box.append(close, prev, img, next, info);
    document.body.append(box);
    galImgs.forEach((el, i) => { el.tabIndex = 0; el.onclick = () => show(i); });
  }

  // 2. Video inline click-to-load player.
  const vbox = document.getElementById('md-video');
  if (vbox) {
    const btn = vbox.querySelector('.md-play-video');
    const slot = vbox.querySelector('.md-video-slot');
    if (btn && slot) {
      btn.onclick = () => {
        const { bvid, yt, video } = vbox.dataset;
        let node = null;
        if (bvid) {
          node = document.createElement('iframe');
          node.src = 'https://player.bilibili.com/player.html?bvid=' + encodeURIComponent(bvid) + '&autoplay=1';
          node.allowFullscreen = true;
          node.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups');
        } else if (yt) {
          node = document.createElement('iframe');
          node.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(yt) + '?autoplay=1';
          node.allowFullscreen = true;
        } else if (video) {
          node = document.createElement('video');
          node.src = video; node.controls = true; node.autoplay = true; node.playsInline = true;
        }
        if (node) {
          node.className = 'md-video-frame';
          slot.replaceChildren(node);
          btn.hidden = true;
        }
      };
    }
  }

  // 3. Audio fallback status.
  const audio = document.getElementById('md-audio');
  if (audio) {
    audio.addEventListener('error', () => {
      const msg = document.getElementById('md-audio-status');
      if (msg) msg.textContent = '音频直连受限，可点击下方按钮前往原站或知树收听。';
    });
  }

  // 4. Micro-interactions (likes + short comments).
  const inter = document.getElementById('md-interact');
  if (inter) {
    const { itemId, api } = inter.dataset;
    const likeBtn = inter.querySelector('.md-like-btn');
    const likeCount = inter.querySelector('.md-like-count');
    const list = inter.querySelector('.md-comments');
    const form = inter.querySelector('.md-comment-form');
    const msg = inter.querySelector('.md-interact-msg');

    const renderComments = items => {
      if (!list || !Array.isArray(items)) return;
      if (!items.length) {
        list.replaceChildren(Object.assign(document.createElement('p'), { className: 'meta', textContent: '暂无短评，欢迎留下第一条阅读感受。' }));
        return;
      }
      list.replaceChildren(...items.map(c => {
        const li = document.createElement('li');
        const head = document.createElement('strong');
        head.textContent = escText(c.author || '读者');
        const date = document.createElement('span');
        date.className = 'meta';
        date.textContent = c.created_at ? ' · ' + escText(c.created_at) : '';
        const body = document.createElement('p');
        body.textContent = escText(c.text);
        li.append(head, date, body);
        return li;
      }));
    };

    if (api && itemId) {
      fetch(api + '/api/seo/interact?id=' + encodeURIComponent(itemId), { credentials: 'omit' })
        .then(r => r.ok ? r.json() : null)
        .then(d => {
          if (!d || !d.ok) return;
          if (likeCount && typeof d.likes === 'number') likeCount.textContent = String(d.likes);
          if (Array.isArray(d.comments) && d.comments.length) renderComments(d.comments);
        })
        .catch(() => {});
    }

    if (likeBtn) {
      likeBtn.onclick = async () => {
        if (!api || !itemId) return;
        likeBtn.disabled = true;
        try {
          const r = await fetch(api + '/api/seo/interact', {
            method: 'POST', credentials: 'omit',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'like', id: itemId, anon_id: getAnon() }),
          });
          const d = await r.json();
          if (d && d.ok && likeCount) likeCount.textContent = String(d.likes);
        } catch (_) {
          if (msg) msg.textContent = '暂时无法点赞，请稍后再试。';
        } finally {
          likeBtn.disabled = false;
        }
      };
    }

    if (form) {
      form.onsubmit = async e => {
        e.preventDefault();
        const author = (form.querySelector('[name=author]')?.value || '').trim();
        const text = (form.querySelector('[name=text]')?.value || '').trim();
        if (!text) { if (msg) msg.textContent = '请先输入短评内容。'; return; }
        const btn = form.querySelector('button[type=submit]');
        if (btn) btn.disabled = true;
        if (msg) msg.textContent = '提交中…';
        try {
          const r = await fetch(api + '/api/seo/interact', {
            method: 'POST', credentials: 'omit',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'comment', id: itemId, author, text, anon_id: getAnon() }),
          });
          const d = await r.json();
          if (!r.ok || !d || !d.ok) throw new Error((d && d.error) || '提交失败');
          renderComments(d.comments || []);
          form.reset();
          if (msg) msg.textContent = '已发布短评。';
        } catch (err) {
          if (msg) msg.textContent = '提交失败：' + (err.message || '请稍后再试');
        } finally {
          if (btn) btn.disabled = false;
        }
      };
    }
  }
})();
