"""Unit tests for seo_directory.py, api/c.py SSR rendering, baidu_push.py, and sharded sitemap generation."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import baidu_push  # noqa: E402
import seo  # noqa: E402
import seo_directory  # noqa: E402
from api import c as ssr_c  # noqa: E402


class TestSeoPipeline(unittest.TestCase):
    def test_seo_directory_gates_thin_pages_and_builds_rich_schema_for_good_items(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = {
                'shelves': [{'id': 'pod1', 'name': '极客茶话会', 'description': '深度聊产品、工程与独立开发。'}],
                'items': [
                    {
                        'id': 'hot9999',
                        'type': 'article',
                        'shelf': 'hot-weibo',
                        'title': '微博短热榜占位标题测试',
                        'summary': '热度 38.5 万 · 新',
                        'url': 'https://weibo.com/999',
                        'date': '2026-12-07',
                    },
                    {
                        'id': 'art1234',
                        'type': 'article',
                        'shelf': 'pod1',
                        'title': '多智能体记忆检索架构实操指南',
                        'summary': '本文对比向量召回、图谱记忆与上下文滑动窗口在长对话中的准确率与延迟差异。',
                        'url': 'https://blog.example.com/memory',
                        'image': 'https://cdn.example.com/a.jpg',
                        'date': '2026-12-07',
                        'tags': ['AI', '架构'],
                    },
                    {
                        'id': 'gal5678',
                        'type': 'gallery',
                        'shelf': 'pod1',
                        'title': '北欧极简建筑摄影图集精选',
                        'summary': '收录12组自然光影与极简混凝土空间摄影作品，含构图与色温点评。',
                        'url': 'https://img.example.com/gal',
                        'gallery_images': ['https://cdn.example.com/g1.jpg', 'https://cdn.example.com/g2.jpg'],
                        'date': '2026-12-07',
                    },
                ],
            }
            enrichments = {
                'art1234': {
                    'id': 'art1234',
                    'seo_title': '多智能体记忆检索架构实操：向量与滑窗对比',
                    'intro': '梳理长对话智能体中的检索策略与工程取舍，适合正在搭建记忆模块的开发者。',
                    'takeaways': ['向量召回适合跨天历史', '滑动窗口保真近轮指令'],
                    'faq': [{'q': '记忆检索选什么方案？', 'a': '建议近期滑窗叠加向量语义召回。'}],
                    'entities': ['RAG', 'pgvector'],
                    'cover_webp': 'https://cdn.zhitree.cn/seo/covers/art1234.webp',
                    'is_indexable': True,
                    'cluster_items': [{'id': 'other1', 'title': '另一种记忆方案', 'source': '技术周刊', 'href': '/c/other1'}],
                }
            }
            rows, _ = seo_directory.write(tmp, 'https://books.zhitree.cn', '知树阅读', directory, enrichments=enrichments)
            urls = [r['url'] for r in rows]
            self.assertIn('https://books.zhitree.cn/c/art1234', urls)
            self.assertIn('https://books.zhitree.cn/c/gal5678', urls)
            self.assertNotIn('https://books.zhitree.cn/c/hot9999', urls)

            # Thin item page still exists as short link, but carries noindex, follow.
            hot_html = (Path(tmp) / 'c' / 'hot9999.html').read_text(encoding='utf-8')
            self.assertIn('name="robots" content="noindex, follow"', hot_html)
            self.assertIn('<link rel="canonical" href="https://books.zhitree.cn/c/hot9999">', hot_html)

            # The article opens inline without going through the latest feed.
            art_html = (Path(tmp) / 'c' / 'art1234.html').read_text(encoding='utf-8')
            self.assertIn('name="robots" content="index, follow', art_html)
            self.assertIn('FAQPage', art_html)
            self.assertIn('编辑导读', art_html)
            self.assertIn('同话题跨源对照', art_html)
            self.assertNotIn('/picks/articles/?item=', art_html)
            self.assertIn('id="reader" data-item-id="art1234" data-source="https://blog.example.com/memory"', art_html)
            self.assertIn('https://cdn.zhitree.cn/seo/covers/art1234.webp', art_html)

            # Sharded sitemap collector picks up indexable URLs cleanly.
            sm = Path(tmp) / 'sitemap.xml'
            sm.write_text(
                '<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                '  <url><loc>https://books.zhitree.cn/c/art1234</loc></url>\n'
                '</urlset>\n',
                encoding='utf-8',
            )
            self.assertEqual(baidu_push._collect_local_sitemap(tmp), ['https://books.zhitree.cn/c/art1234'])

    def test_ssr_endpoint_renders_fresh_item_and_handles_404(self):
        mock_item = {
            'id': 'fresh88',
            'type': 'audio',
            'title': '播客第88期：独立站点如何做 GEO 优化',
            'seo_title': '播客第88期：个人站点 GEO 优化实战',
            'url': 'https://pod.example.com/88',
            'date': '2026-12-07',
            'intro': '详解 llms.txt、结构化要点与音频字幕索引在 AI 搜索时代的作用。',
            'takeaways': ['生成 llms.txt', '输出 PodcastEpisode Schema'],
            'faq': [{'q': '播客能做 SEO 吗？', 'a': '把 Show Notes 与核心要点结构化后非常容易被收录。'}],
            'cover_webp': 'https://cdn.zhitree.cn/seo/covers/fresh88.webp',
            'is_indexable': True,
            'shelf': {'id': 'p1', 'name': '前端电台', 'description': '技术与产品对谈。'},
            'related': [{'id': 'fresh87', 'title': '第87期', 'href': '/c/fresh87'}],
            'media': {'audio_url': 'https://pod.example.com/88.mp3', 'dur': 1200},
        }
        st, body, cache = ssr_c.render_ssr_response('fresh88.html', env={'SITE_URL': 'https://books.zhitree.cn'}, cfg={'name': '知树阅读', 'directory': 'https://adminbook.zhitree.cn/'}, fetcher=lambda u: mock_item)
        self.assertEqual(st, 200)
        self.assertIn('s-maxage=3600', cache)
        html = body.decode('utf-8')
        self.assertIn('PodcastEpisode', html)
        self.assertIn('https://books.zhitree.cn/c/fresh88', html)
        self.assertIn('/listen/?item=fresh88', html)

    def test_baidu_push_reads_dotenv_and_supports_baidu_token_alias(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            env_path = Path(tmp) / '.env'
            env_path.write_text('\ufeff# baidu config\nbaidu_token="tok_from_dotenv" # inline\nBAIDU_PUSH_SITE=\'https://books.zhitree.cn\'\n', encoding='utf-8')
            loaded = baidu_push._load_env(environ={}, folder=tmp)
            self.assertEqual(loaded['baidu_token'], 'tok_from_dotenv')
            self.assertEqual(loaded['BAIDU_PUSH_SITE'], 'https://books.zhitree.cn')
            # Shell env overrides .env
            over = baidu_push._load_env(environ={'BAIDU_PUSH_TOKEN': 'tok_shell'}, folder=tmp)
            self.assertEqual(over['BAIDU_PUSH_TOKEN'], 'tok_shell')

            # End-to-end main() picks up baidu_token from .env and calls push_urls
            (Path(tmp) / 'sitemap.xml').write_text(
                '<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                '  <url><loc>https://books.zhitree.cn/c/art1234</loc></url>\n'
                '</urlset>\n',
                encoding='utf-8',
            )
            seen = []
            state_tmp = str(Path(tmp) / '.baidu-state.json')
            with mock.patch.object(baidu_push, 'STATE_FILE', state_tmp), \
                 mock.patch.object(baidu_push, 'push_urls', side_effect=lambda urls, site, tok, dry_run=False: (seen.append((urls, site, tok, dry_run)), {'pushed': len(urls)})[1]):
                rc = baidu_push.main(['--dist', tmp, '--all'], environ={}, env_folder=tmp)
            self.assertEqual(rc, 0)
            self.assertEqual(seen, [(['https://books.zhitree.cn/c/art1234'], 'https://books.zhitree.cn', 'tok_from_dotenv', False)])

    def test_baidu_push_endpoint_preserves_scheme_delimiters(self):
        ep = baidu_push._build_endpoint('https://books.zhitree.cn/', 'tok_123')
        self.assertEqual(ep, 'http://data.zz.baidu.com/urls?site=https://books.zhitree.cn&token=tok_123')

    def test_baidu_push_handles_over_quota_and_records_only_accepted(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / '.env').write_text('baidu_token=tok_secret\n', encoding='utf-8')
            urls = [f'https://books.zhitree.cn/c/item{i}' for i in range(5)]
            (Path(tmp) / 'sitemap.xml').write_text(
                '<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                + ''.join(f'  <url><loc>{u}</loc></url>\n' for u in urls)
                + '</urlset>\n',
                encoding='utf-8',
            )
            calls = []

            def fake_post(batch, site, tok):
                calls.append(list(batch))
                if len(batch) == 5:
                    return 400, {'error': 400, 'message': 'over quota'}
                if len(batch) == 1:
                    return 200, {'remain': 2, 'success': 1}
                return 200, {'remain': 0, 'success': len(batch)}

            state_tmp = Path(tmp) / '.baidu-state.json'
            with mock.patch.object(baidu_push, 'STATE_FILE', str(state_tmp)), \
                 mock.patch.object(baidu_push, '_post_batch', side_effect=fake_post):
                rc = baidu_push.main(['--dist', tmp], environ={}, env_folder=tmp)
            self.assertEqual(rc, 0)
            self.assertEqual(calls, [urls, urls[:1], urls[1:3]])
            self.assertEqual(json.loads(state_tmp.read_text(encoding='utf-8')), urls[:3])

    def test_baidu_push_reports_http_error_without_leaking_token(self):
        import io
        from contextlib import redirect_stderr
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / '.env').write_text('baidu_token=tok_must_not_leak\n', encoding='utf-8')
            (Path(tmp) / 'sitemap.xml').write_text(
                '<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                '  <url><loc>https://books.zhitree.cn/c/art1234</loc></url>\n'
                '</urlset>\n',
                encoding='utf-8',
            )
            state_tmp = Path(tmp) / '.baidu-state.json'
            err_buf = io.StringIO()
            with mock.patch.object(baidu_push, 'STATE_FILE', str(state_tmp)), \
                 mock.patch.object(baidu_push, '_post_batch', return_value=(400, {'error': 400, 'message': 'site init fail'})), \
                 redirect_stderr(err_buf):
                rc = baidu_push.main(['--dist', tmp], environ={}, env_folder=tmp)
            self.assertEqual(rc, 1)
            self.assertIn('site init fail', err_buf.getvalue())
            self.assertNotIn('tok_must_not_leak', err_buf.getvalue())
            self.assertFalse(state_tmp.exists())

    def test_seo_moved_redirect_has_noindex_and_core_descriptions_are_rich(self):
        import re
        moved_html = seo._moved('https://books.zhitree.cn/books/n-1.html', '/books/n-1.html')
        self.assertIn('content="noindex, follow"', moved_html)
        for rel, _, _, desc, indexed in seo.PUBLIC_SECTIONS:
            if indexed:
                self.assertGreaterEqual(len(desc), 55, f'section {rel} description too short')
        for fn in ('index.html', 'en/index.html', 'faq.html', 'privacy.html', 'library/tools/supplychain/index.html'):
            raw = (ROOT / fn).read_text(encoding='utf-8')
            m = re.search(r'<meta\s+name=["\']description["\']\s+content=["\']([^"\']*)["\']', raw, re.I)
            self.assertIsNotNone(m, f'{fn} missing meta description')
            self.assertGreaterEqual(len(m.group(1)), 55, f'{fn} meta description too short')

    def test_faq_pages_emit_matching_faqpage_jsonld(self):
        import shutil
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'site'
            root.mkdir()
            (root / 'en').mkdir()
            for fn in ('index.html', 'faq.html', 'en/index.html', 'manifest.json', 'manifest.js', 'sw.js'):
                shutil.copy2(ROOT / fn, root / fn)
            (root / 'library' / 'notes').mkdir(parents=True)
            (root / 'library' / 'notes' / 'intro.md').write_text('# 测试\n\n简介文本。\n', encoding='utf-8')
            (root / 'site.json').write_text(json.dumps({'name': '知树阅读', 'name_en': 'ZhiTree Books'}), encoding='utf-8')
            items = [{'id': 'notes/intro.md', 'path': 'library/notes/intro.md', 'category': 'notes', 'title': '测试', 'summary': '简介', 'lang': 'zh', 'type': 'md', 'date': '2026-12-21'}]
            def fake_write_manifest(pub_items, target_dir):
                (Path(target_dir) / 'manifest.json').write_text(json.dumps({'items': pub_items}), encoding='utf-8')
            with mock.patch.object(seo.seo_directory, 'load', side_effect=RuntimeError('offline')):
                seo.publish(items, 'https://books.zhitree.cn', str(root), str(root / 'library'), lambda *a: ({}, ''), fake_write_manifest, 'dist')
            dist = root / 'dist'
            for rel, expected_q in (('faq.html', '知树阅读需要注册登录吗？'), ('en/index.html', 'Do I need an account to use ZhiTree Books?')):
                out_html = (dist / rel).read_text(encoding='utf-8')
                self.assertIn('"@type": "FAQPage"', out_html)
                self.assertIn(expected_q, out_html)
            home_html = (dist / 'index.html').read_text(encoding='utf-8')
            self.assertIn('<h2>常见问题</h2>', home_html)
            self.assertIn('href="/faq.html"', home_html)

    def test_vercel_redirects_normalize_directory_trailing_slashes(self):
        cfg = json.loads((ROOT / 'vercel.json').read_text(encoding='utf-8'))
        self.assertNotIn('trailingSlash', cfg)
        pairs = {(r['source'], r['destination'], r['statusCode']) for r in cfg.get('redirects', [])}
        self.assertIn(('/en', '/en/', 301), pairs)
        self.assertIn(('/en/index.html', '/en/', 301), pairs)
        self.assertIn(('/discover', '/discover/', 301), pairs)
        self.assertIn(('/hot', '/hot/', 301), pairs)

    def test_seo_publish_externalizes_assets_and_adds_sitelinks_and_geo(self):
        import shutil
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'site'
            root.mkdir()
            for fn in ('index.html', 'manifest.json', 'manifest.js', 'sw.js'):
                src = ROOT / fn
                if src.is_file():
                    shutil.copy2(src, root / fn)
            lib = root / 'library'
            (lib / 'notes').mkdir(parents=True)
            (lib / 'notes' / 'intro.md').write_text('# 测试笔记\n\n一段用于索引的简要说明文字。\n', encoding='utf-8')
            (root / 'site.json').write_text(json.dumps({'name': '知树阅读', 'directory': 'https://adminbook.zhitree.cn/'}), encoding='utf-8')
            items = [{'id': 'notes/intro.md', 'path': 'library/notes/intro.md', 'category': 'notes', 'title': '测试笔记', 'summary': '一段简要说明', 'lang': 'zh', 'type': 'md', 'date': '2026-12-09'}]
            def fake_write_manifest(pub_items, target_dir):
                (Path(target_dir) / 'manifest.json').write_text(json.dumps({'items': pub_items}), encoding='utf-8')
            with mock.patch.object(seo.seo_directory, 'load', side_effect=RuntimeError('offline')):
                res = seo.publish(items, 'https://books.zhitree.cn', str(root), str(lib), lambda *a: ({}, ''), fake_write_manifest, 'dist')
            dist = root / 'dist'
            css_files = list(dist.glob('app.*.css'))
            js_files = list(dist.glob('app.*.js'))
            self.assertEqual(len(css_files), 1)
            self.assertEqual(len(js_files), 1)
            home_html = (dist / 'index.html').read_text(encoding='utf-8')
            watch_html = (dist / 'watch' / 'index.html').read_text(encoding='utf-8')
            self.assertLess(len(home_html.encode('utf-8')), 120 * 1024)
            self.assertLess(len(watch_html.encode('utf-8')), 120 * 1024)
            self.assertLess(home_html.find('<body'), 8192)
            self.assertLess(watch_html.find('<body'), 8192)
            self.assertIn(css_files[0].name, home_html)
            self.assertIn(js_files[0].name, home_html)
            for href in ('/discover/', '/hot/', '/listen/', '/picks/books/', '/picks/articles/', '/watch/'):
                self.assertIn(f'href="{href}"', home_html)
                self.assertIn(f'href="{href}"', watch_html)
            self.assertIn('SiteNavigationElement', home_html)
            self.assertIn('SearchAction', home_html)
            self.assertIn('FAQPage', home_html)
            llms = (dist / 'llms.txt').read_text(encoding='utf-8')
            self.assertIn('GEO 核心问答', llms)
            self.assertEqual(res['verify'], ['Cannot verify article links without a public directory'])

    def test_article_reader_and_sitemap_guard(self):
        base = 'https://books.zhitree.cn'
        item = dict(id='art1234', type='article', title='检索架构实践指南',
                    url='https://example.org/a?b=1&c=2', summary='输出完整句。被截断的部分…')
        directory = {'items': [item]}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'article-reader.js').write_text('/* fixture */')
            rows, _ = seo_directory.write(tmp, base, '测试', directory, {'art1234': {'is_indexable': True}})
            (root / 'sitemap.xml').write_text('<sitemapindex><sitemap><loc>' + base + '/sitemap-articles.xml</loc></sitemap></sitemapindex>')
            shard = root / 'sitemap-articles.xml'
            shard.write_text('<urlset><url><loc>' + base + '/c/art1234</loc></url></urlset>')
            check = lambda: seo_directory.verify_article_links(tmp, base, directory, rows)
            self.assertEqual(check(), [])
            page = root / 'c/art1234.html'
            html = page.read_text(encoding='utf-8')
            self.assertNotIn('被截断', html)
            for good, bad in [('data-item-id="art1234"', 'data-item-id="wrong"'), ('data-source="https:', 'data-source="http:')]:
                page.write_text(html.replace(good, bad), encoding='utf-8')
                self.assertTrue(check())
            page.write_text(html, encoding='utf-8')
            shard.write_text(shard.read_text().replace('art1234', 'wrong'))
            self.assertTrue(check())
            with self.assertRaises(ValueError):
                seo_directory.write(tmp, base, '测试', {'items': [item, item]})
        for bad in ('bad/id', 'wrong'):
            self.assertEqual(ssr_c.render_ssr_response(bad, cfg={'directory':base}, fetcher=lambda _: item)[0], 404)
        status, body, _ = ssr_c.render_ssr_response('art1234', cfg={'directory':base}, fetcher=lambda _: item)
        self.assertEqual(status, 200)
        self.assertIn(b'data-item-id="art1234"', body)

    def test_sw_avoids_redirected_responses_and_index_precache(self):
        import shutil
        import subprocess
        node = shutil.which('node')
        self.assertIsNotNone(node, 'node required to verify sw.js')
        sw_path = ROOT / 'sw.js'
        script = r"""
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const code = fs.readFileSync(process.argv[1], 'utf8');
class FakeResponse {
  constructor(body, init = {}) {
    this._body = body;
    this.status = init.status !== undefined ? init.status : 200;
    this.statusText = init.statusText || 'OK';
    this.headers = init.headers || new Map();
    this.redirected = !!init.redirected;
    this.type = init.type || 'basic';
  }
  clone() {
    return new FakeResponse(this._body, { status: this.status, statusText: this.statusText, headers: this.headers, redirected: this.redirected, type: this.type });
  }
  async blob() { return this._body; }
}
FakeResponse.error = () => new FakeResponse('', { status: 0, type: 'error' });
FakeResponse.redirect = (u, s) => new FakeResponse('', { status: s || 302 });
class FakeRequest { constructor(u) { this.url = typeof u === 'string' ? u : u.url; } }
const listeners = {};
const puts = [];
const sandbox = {
  URL,
  Map,
  setTimeout,
  clearTimeout,
  Response: FakeResponse,
  Request: FakeRequest,
  self: {
    location: { origin: 'https://books.zhitree.cn' },
    clients: { matchAll: async () => [], claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
  },
  caches: {
    open: async () => ({
      put: async (k, v) => { puts.push([typeof k === 'string' ? k : k.url, v]); },
      match: async () => undefined,
      keys: async () => [],
    }),
    match: async () => undefined,
    keys: async () => [],
  },
  fetch: async () => new FakeResponse('<html>ok</html>', { status: 200, redirected: true }),
  crypto: { subtle: { digest: async () => new ArrayBuffer(4) } },
};
sandbox.self.caches = sandbox.caches;
const ctx = vm.createContext(sandbox);
vm.runInContext(code, ctx, { filename: 'sw.js' });
(async () => {
  assert.strictEqual(vm.runInContext('VERSION', ctx), 'v5');
  const precache = vm.runInContext('PRECACHE', ctx);
  assert(!precache.includes('index.html'), 'PRECACHE must not directly add index.html');
  const shellFetchUrl = vm.runInContext('shellFetchUrl', ctx);
  assert.strictEqual(shellFetchUrl(new FakeRequest('https://books.zhitree.cn/index.html')), 'https://books.zhitree.cn/');
  const redir = new FakeResponse('ok', { status: 200, redirected: true });
  const cleaned = await ctx.plain(redir);
  assert.strictEqual(cleaned.redirected, false);
  const opaque = new FakeResponse('', { status: 0, type: 'opaqueredirect', redirected: false });
  assert.strictEqual(await ctx.plain(opaque), opaque);
  const nfRes = await ctx.networkFirst({ request: { url: 'https://books.zhitree.cn/en', mode: 'navigate', headers: new Map() } }, 'shell-v5');
  assert.strictEqual(nfRes.redirected, false);
  assert.strictEqual(nfRes.status, 200);
  const sfRes = await ctx.shellFirst({ request: new FakeRequest('https://books.zhitree.cn/index.html'), waitUntil: () => {} }, new FakeRequest('https://books.zhitree.cn/index.html'));
  assert.strictEqual(sfRes.redirected, false);
  assert.strictEqual(sfRes.status, 200);
})().catch(e => { console.error(e); process.exit(1); });
"""
        proc = subprocess.run([node, '-e', script, str(sw_path)], capture_output=True, text=True, check=False)
        self.assertEqual(proc.returncode, 0, proc.stderr or proc.stdout)

    def test_index_rendered_imgs_have_descriptive_alt(self):
        import re
        html = (ROOT / 'index.html').read_text(encoding='utf-8')
        missing = []
        for ln, line in enumerate(html.splitlines(), 1):
            if '/<img/i.test' in line or 'img:(\\d+)' in line or '${remap.get' in line:
                continue
            for m in re.finditer(r'<img\b[^>]*>', line):
                tag = m.group(0)
                am = re.search(r'\balt\s*=\s*(?:"([^"]*)"|\'([^\']*)\')', tag)
                av = (am.group(1) if am and am.group(1) is not None else am.group(2) if am else None)
                if av is None or not av.strip():
                    missing.append((ln, tag[:120]))
        self.assertEqual(missing, [], f'Found <img> with missing/empty alt: {missing}')

    def test_media_direct_pages_and_indexnow_push(self):
        from devtools import distribute_push
        base = 'https://books.zhitree.cn'
        aud = seo_directory.render_item_page(
            {'id': 'aud201', 'type': 'audio', 'title': '播客单集', 'url': 'https://pod.example/1', 'audio': {'url': 'https://cdn.example/1.mp3'}},
            base, '知树', enriched={'series': [{'id': 'aud202', 'title': '下一集', 'href': '/c/aud202'}], 'interact': {'likes': 3, 'comments': [{'author': '甲', 'text': '不错', 'created_at': '2026-12-16'}]}},
        )
        self.assertIn('id="md-audio"', aud)
        self.assertIn('下一集', aud)
        self.assertIn('id="md-interact"', aud)
        self.assertIn('不错', aud)
        vid = seo_directory.render_item_page(
            {'id': 'vid201', 'type': 'video', 'title': '科普视频', 'url': 'https://www.bilibili.com/video/BV1xx411c7mD', 'bvid': 'BV1xx411c7mD'},
            base, '知树',
        )
        self.assertIn('data-bvid="BV1xx411c7mD"', vid)
        seen = {}
        class FakeResp:
            status = 200
            def __enter__(self): return self
            def __exit__(self, *a): pass
        def fake_open(req, timeout=20):
            seen['url'] = req.full_url
            seen['body'] = json.loads(req.data.decode('utf-8'))
            return FakeResp()
        res = distribute_push.push_indexnow('books.zhitree.cn', 'key123', [base + '/c/aud201'], opener=fake_open)
        self.assertEqual(res['pushed'], 1)
        self.assertEqual(seen['body']['urlList'], [base + '/c/aud201'])

    def test_thin_media_and_short_articles_stay_noindex(self):
        shelf = {'id': 'pod-rich', 'name': '极客播客', 'description': '这是一档每周更新的深度科技与工程访谈播客节目，已经持续更新超过一百期。'}
        thin_audio = {'id': 'aud-thin', 'type': 'audio', 'shelf': 'pod-rich', 'title': '第101期访谈', 'summary': '本期闲聊。', 'url': 'https://pod.example/101'}
        thin_video = {'id': 'vid-thin', 'type': 'video', 'shelf': 'yt-1', 'title': '这是一条只有缩略图的视频标题', 'summary': '', 'image': 'https://img.example/v.jpg', 'url': 'https://youtu.be/abc'}
        short_art = {'id': 'art-short', 'type': 'article', 'shelf': 'blog-1', 'title': '简短更新通知文章标题', 'summary': '今天发布了一个小更新，欢迎大家点击原文查看详细更新日志。', 'url': 'https://blog.example/s'}
        rich_audio = {'id': 'aud-rich', 'type': 'audio', 'shelf': 'pod-rich', 'title': '深入拆解大模型推理优化与 KV Cache', 'summary': '本期节目详细拆解了长上下文推理中的显存瓶颈、PagedAttention 原理、量化取舍以及生产环境部署的实测延迟数据对比，并结合开源推理引擎实操案例给出不同显存规格下的批处理配置建议与完整压测参考数据。', 'url': 'https://pod.example/102'}
        self.assertFalse(seo_directory._is_indexable(thin_audio, shelf=shelf))
        self.assertFalse(seo_directory._is_indexable(thin_video, shelf=shelf))
        self.assertFalse(seo_directory._is_indexable(short_art, shelf=shelf))
        self.assertTrue(seo_directory._is_indexable(rich_audio, shelf=shelf, enriched={'intro': '深度拆解长上下文大模型推理优化方案与工程实操对比。'}))
        hot_html = seo._public_section_page(
            '<!doctype html><html><head><!-- seo:head --><!-- /seo:head --></head><body><!-- seo:body --><!-- /seo:body --><h1 id="viewTitle">全部</h1><p id="viewSub"></p></body></html>',
            'hot', '今日精选与平台热榜', '热榜导览', True, 'https://books.zhitree.cn', '知树阅读',
            hot_digest=[{'title': 'AI Agent 工程化热议', 'url': '/c/h1', 'source': '知乎热榜', 'summary': '多平台聚焦落地实战。'}],
        )
        self.assertIn('FAQPage', hot_html)
        self.assertIn('AI Agent 工程化热议', hot_html)

    def test_reader_pages_empty_and_populated_seo(self):
        import reader_pages
        base = 'https://books.zhitree.cn'
        tpl = '<!doctype html><html lang="zh-CN"><head><title>x</title></head><body><div class="app"></div></body></html>'
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            alt_empty = {}
            # 1. Empty directory: only the 4 zh + 4 en tool pages (8 total) are indexable; topic pages stay noindex.
            inc_empty = reader_pages.build(tmp, base, '知树阅读', tpl, {}, brand_en='ZhiTree Books', alt_links=alt_empty)
            self.assertEqual(len(inc_empty), 8)
            self.assertTrue(all(p.startswith(('tools/', 'en/tools/')) for p in inc_empty))
            self.assertIn('noindex, follow', (out / 'hot/tech/index.html').read_text(encoding='utf-8'))
            self.assertIn('noindex, follow', (out / 'en/hot/tech/index.html').read_text(encoding='utf-8'))
            tr_html = (out / 'tools/translate/index.html').read_text(encoding='utf-8')
            self.assertIn('FAQPage', tr_html)
            self.assertIn('WebApplication', tr_html)
            self.assertIn('hreflang="en"', tr_html)
            self.assertIn('data-tr-sample', tr_html)
            en_tr_html = (out / 'en/tools/translate/index.html').read_text(encoding='utf-8')
            self.assertIn('<html lang="en">', en_tr_html)
            self.assertIn('hreflang="zh-CN"', en_tr_html)
            self.assertEqual(len(alt_empty), 8)

            # 2. Populated directory: all 16 zh + en pages become indexable with direct playback/read/tab hooks.
            (out / 'c').mkdir(parents=True, exist_ok=True)
            for sid in ('aud601', 'bk_en1', 'bk_zh1'):
                (out / 'c' / f'{sid}.html').write_text('<!doctype html><title>x</title>', encoding='utf-8')
            directory = {
                'shelves': [
                    {'id': 'hot-github', 'name': 'GitHub Trending'},
                    {'id': 'podcasts-files-bbci-co-uk', 'name': '6 Minute English'},
                    {'id': 'books', 'name': '精选图书'},
                ],
                'items': [
                    {'id': 'ht0001', 'shelf': 'hot-github', 'type': 'article', 'title': 'AI Agent Repo', 'url': 'https://github.com/org/repo'},
                    {'id': 'aud601', 'shelf': 'podcasts-files-bbci-co-uk', 'type': 'audio', 'lang': 'en', 'title': '6 Minute English Ep1', 'date': '2026-12-20', 'audio': {'url': 'https://cdn.example/1.mp3'}},
                    {'id': 'bk_en1', 'shelf': 'books', 'type': 'book', 'lang': 'en', 'title': 'Alice in Wonderland', 'ch': {'n': ['1', '2']}},
                    {'id': 'bk_zh1', 'shelf': 'books', 'type': 'book', 'lang': 'zh', 'title': '呐喊', 'ch': {'n': ['1', '2', '3']}},
                ],
            }
            alt_full = {}
            inc_full = reader_pages.build(tmp, base, '知树阅读', tpl, directory, brand_en='ZhiTree Books', alt_links=alt_full)
            self.assertEqual(len(inc_full), 16)
            self.assertEqual(len(alt_full), 16)
            for rel in inc_full:
                html = (out / rel / 'index.html').read_text(encoding='utf-8')
                self.assertIn(f'<link rel="canonical" href="{base}/{rel}/">', html)
                self.assertIn('name="robots" content="index, follow"', html)
                self.assertIn('FAQPage', html)
            hot_html = (out / 'hot/tech/index.html').read_text(encoding='utf-8')
            self.assertIn('AI Agent Repo', hot_html)
            self.assertIn('data-hot-tab="hot-github"', hot_html)
            listen_html = (out / 'listen/english/index.html').read_text(encoding='utf-8')
            self.assertIn('data-entry-play="aud601"', listen_html)
            books_html = (out / 'picks/books/english/index.html').read_text(encoding='utf-8')
            self.assertIn('data-entry-book="bk_en1"', books_html)
            self.assertIn('href="/c/bk_en1"', books_html)


if __name__ == '__main__':
    unittest.main()
