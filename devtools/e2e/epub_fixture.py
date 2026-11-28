"""Small EPUB files for tests/s_epub.js (made on the spot, nothing to commit):  python -X utf8 devtools/e2e/epub_fixture.py <folder>

  book2.epub      EPUB 2, contents as NCX with a place in the middle of a file, a chapter without a heading (the contents names it), links between chapters, a note that is linked to, an external link,
                  a self-closing <script/> in a head (read as HTML it would swallow the file), an entity (&nbsp;) that only HTML knows, a cover, a picture with a description, a description in the package
  book3.epub      EPUB 3: contents as nav, the cover marked as such, a table, ruby, a heading with a bigger number than the one above it, a file that is not in the main line (a note page)
  notoc.epub      no contents at all: the headings of the chapters are all there is
  fontsonly.epub  encryption.xml that only mixes up a font: not DRM, opens
  drm.epub        encryption.xml with AES: DRM, refused
  fixed.epub      rendition:layout pre-paginated: refused
  pictures.epub   a few words and big pictures: refused as "no text"
  picbook.epub    three chapters, each with a heading, text and a picture of about 20 KB (a real one, noise: a picture that is made smaller and sent with the book, tests/s_shelf_submit.js)
  huge.epub       more text than one page holds: refused as too long
  broken.epub     not a zip
"""
import os
import random
import struct
import sys
import zipfile
import zlib


def png(w, h, rgb):
    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')


CONTAINER = '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'


def build(path, files, extra_meta=''):
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr(zipfile.ZipInfo('mimetype'), 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
        for name, data in files.items():
            z.writestr(name, data, compress_type=zipfile.ZIP_DEFLATED)


def xhtml(title, body, head_extra=''):
    return ('<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>%s</title>%s</head><body>%s</body></html>' % (title, head_extra, body))


def opf(version, title, manifest, spine, creator='测试作者', extra_meta='', toc_attr='', desc='这是一本只用来测试的小书。'):
    return ('<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="%s" unique-identifier="id">'
            '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf"><dc:identifier id="id">test-%s</dc:identifier><dc:title>%s</dc:title>'
            '<dc:creator>%s</dc:creator><dc:language>zh</dc:language><dc:description>%s</dc:description>%s</metadata><manifest>%s</manifest><spine%s>%s</spine></package>'
            % (version, abs(hash(title)) % 1000, title, creator, desc, extra_meta, manifest, toc_attr, spine))


PARA = '这是一段用来测试的正文，写得足够长，让摘要和关键词有东西可取。蓝鲸在深海里缓慢地游动，月光落在水面上，像一层碎银。'


def book2(path):
    ch1 = xhtml('第一章', '<h1>第一章 起点</h1><p>' + PARA * 3 + '</p><p>它提到了一个脚注<a href="chap2.xhtml#note1">1</a>，还有一个<a href="http://example.org/out">外部链接</a>。</p>'
                '<p><img src="img/p.png" alt="一张说明很长的插图"/></p><p id="mid1">' + PARA + '</p>',
                '<script src="x.js"/><style>p{color:red}</style>')
    ch2 = ('<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>c2</title></head><body>'
           '<p>' + PARA * 3 + '&nbsp;第二章没有自己的标题。</p><p>回到<a href="chap1.xhtml">第一章</a>。</p><p id="note1">脚注的正文在这里。</p><div><div><span>' + PARA + '</span></div></div></body></html>')
    ch3 = xhtml('第三章', '<h1>第三章 终点</h1><h2>一节</h2><p>' + PARA * 3 + '</p><h5>很深的小标题</h5><p>' + PARA + '</p><p>只有最后一章才有的词：星河号。</p><p>参考：https://example.org/' + 'a' * 220 + '</p>')
    ncx = ('<?xml version="1.0" encoding="utf-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>'
           '<navPoint id="n1" playOrder="1"><navLabel><text>第一章 起点</text></navLabel><content src="chap1.xhtml"/>'
           '<navPoint id="n1b" playOrder="2"><navLabel><text>起点中间的一处</text></navLabel><content src="chap1.xhtml#mid1"/></navPoint></navPoint>'
           '<navPoint id="n2" playOrder="3"><navLabel><text>第二章 过程</text></navLabel><content src="chap2.xhtml"/></navPoint>'
           '<navPoint id="n3" playOrder="4"><navLabel><text>第三章 终点</text></navLabel><content src="chap3.xhtml"/></navPoint></navMap></ncx>')
    manifest = ('<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="c1" href="chap1.xhtml" media-type="application/xhtml+xml"/>'
                '<item id="c2" href="chap2.xhtml" media-type="application/xhtml+xml"/><item id="c3" href="chap3.xhtml" media-type="application/xhtml+xml"/>'
                '<item id="cov" href="img/cover.png" media-type="image/png"/><item id="p" href="img/p.png" media-type="image/png"/>')
    build(path, {'META-INF/container.xml': CONTAINER,
                 'OEBPS/content.opf': opf('2.0', '测试之书', manifest, '<itemref idref="c1"/><itemref idref="c2"/><itemref idref="c3"/>', extra_meta='<meta name="cover" content="cov"/>', toc_attr=' toc="ncx"'),
                 'OEBPS/toc.ncx': ncx, 'OEBPS/chap1.xhtml': ch1, 'OEBPS/chap2.xhtml': ch2, 'OEBPS/chap3.xhtml': ch3,
                 'OEBPS/img/cover.png': png(60, 90, (40, 90, 160)), 'OEBPS/img/p.png': png(10, 10, (200, 0, 0))})


def book3(path):
    ch1 = xhtml('c1', '<section><h1>Chapter One</h1><p>' + PARA * 3 + '<a href="notes.xhtml#n1" epub:type="noteref" xmlns:epub="http://www.idpf.org/2007/ops">1</a></p>'
                '<table><tr><th>列一</th><th>列二</th></tr><tr><td colspan="2">合并的格</td></tr></table><p><ruby>漢<rt>han</rt></ruby>字</p></section>')
    ch2 = xhtml('c2', '<section><h1>Chapter Two</h1><h4>小标题</h4><p>' + PARA * 3 + '</p></section>')
    notes = xhtml('notes', '<p id="n1">脚注一的正文，在主线之外的一页里。</p>')
    nav = ('<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>nav</title></head><body>'
           '<nav epub:type="toc"><ol><li><a href="ch1.xhtml">Chapter One</a></li><li><a href="ch2.xhtml">Chapter Two</a><ol><li><a href="ch2.xhtml#sub">Two, a part</a></li></ol></li></ol></nav></body></html>')
    manifest = ('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>'
                '<item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/><item id="n" href="notes.xhtml" media-type="application/xhtml+xml"/>'
                '<item id="cov" href="cover.png" media-type="image/png" properties="cover-image"/>')
    build(path, {'META-INF/container.xml': CONTAINER,
                 'OEBPS/content.opf': opf('3.0', 'Test Book Three', manifest, '<itemref idref="c1"/><itemref idref="n" linear="no"/><itemref idref="c2"/>', creator='A. Writer', desc=''),
                 'OEBPS/nav.xhtml': nav, 'OEBPS/ch1.xhtml': ch1, 'OEBPS/ch2.xhtml': ch2.replace('<p>' + PARA, '<p id="sub">' + PARA, 1), 'OEBPS/notes.xhtml': notes, 'OEBPS/cover.png': png(80, 120, (120, 40, 40))})


def notoc(path):
    ch = [xhtml('c%d' % i, '<h2>第%d部分</h2><p>%s</p>' % (i, PARA * 3)) for i in (1, 2)]
    manifest = '<item id="c1" href="a.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="b.xhtml" media-type="application/xhtml+xml"/>'
    build(path, {'META-INF/container.xml': CONTAINER, 'OEBPS/content.opf': opf('2.0', '没有目录的书', manifest, '<itemref idref="c1"/><itemref idref="c2"/>'), 'OEBPS/a.xhtml': ch[0], 'OEBPS/b.xhtml': ch[1]})


def simple(path, title, files_extra, spine_n=2, opf_meta='', text=None):
    ch = [xhtml('c%d' % i, '<h2>第%d章</h2><p>%s</p>' % (i, text or PARA * 3)) for i in range(1, spine_n + 1)]
    manifest = ''.join('<item id="c%d" href="c%d.xhtml" media-type="application/xhtml+xml"/>' % (i, i) for i in range(1, spine_n + 1))
    spine = ''.join('<itemref idref="c%d"/>' % i for i in range(1, spine_n + 1))
    files = {'META-INF/container.xml': CONTAINER, 'OEBPS/content.opf': opf('3.0', title, manifest, spine, extra_meta=opf_meta)}
    for i in range(1, spine_n + 1):
        files['OEBPS/c%d.xhtml' % i] = ch[i - 1]
    files.update(files_extra)
    build(path, files)


def longbook(path):
    """three chapters, the first one many pages long on a phone, the others short; no contents (the names of the chapters are their headings)"""
    chs = []
    for i in (1, 2, 3):
        paras = ''.join('<p>第%d章第%d段。%s</p>' % (i, j, PARA * 2) for j in range(1, (40 if i == 1 else 12) + 1))
        chs.append(xhtml('c%d' % i, '<h1>第%d章 标题</h1>%s' % (i, paras)))
    manifest = ''.join('<item id="c%d" href="c%d.xhtml" media-type="application/xhtml+xml"/>' % (i, i) for i in (1, 2, 3))
    build(path, {'META-INF/container.xml': CONTAINER, 'OEBPS/content.opf': opf('2.0', '很长的书', manifest, ''.join('<itemref idref="c%d"/>' % i for i in (1, 2, 3))),
                 'OEBPS/c1.xhtml': chs[0], 'OEBPS/c2.xhtml': chs[1], 'OEBPS/c3.xhtml': chs[2]})


def noisepng(w, h, seed):
    rnd = random.Random(seed)
    raw = b''.join(b'\x00' + bytes(rnd.randrange(256) for _ in range(w * 3)) for _ in range(h))

    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')


def picbook(path):
    chs = [xhtml('c%d' % i, '<h2>第%d章 图文</h2><p>%s</p><p><img src="i%d.png" alt="插图%d"/></p><p>%s</p>' % (i, PARA * 3, i, i, PARA)) for i in (1, 2, 3)]
    manifest = ''.join('<item id="c%d" href="c%d.xhtml" media-type="application/xhtml+xml"/><item id="i%d" href="i%d.png" media-type="image/png"/>' % (i, i, i, i) for i in (1, 2, 3))
    files = {'META-INF/container.xml': CONTAINER, 'OEBPS/content.opf': opf('3.0', '带图的书', manifest, ''.join('<itemref idref="c%d"/>' % i for i in (1, 2, 3)))}
    for i in (1, 2, 3):
        files['OEBPS/c%d.xhtml' % i] = chs[i - 1]
        files['OEBPS/i%d.png' % i] = noisepng(100, 70, i)
    build(path, files)


def main(out):
    os.makedirs(out, exist_ok=True)
    p = lambda n: os.path.join(out, n)
    longbook(p('long.epub'))
    book2(p('book2.epub'))
    book3(p('book3.epub'))
    picbook(p('picbook.epub'))
    notoc(p('notoc.epub'))
    simple(p('fontsonly.epub'), '只混淆了字体的书', {'META-INF/encryption.xml': '<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/><enc:CipherData><enc:CipherReference URI="f.otf"/></enc:CipherData></enc:EncryptedData></encryption>'})
    simple(p('drm.epub'), '有版权保护的书', {'META-INF/encryption.xml': '<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/><enc:CipherData><enc:CipherReference URI="OEBPS/c1.xhtml"/></enc:CipherData></enc:EncryptedData></encryption>'})
    simple(p('fixed.epub'), '固定版式的书', {}, opf_meta='<meta property="rendition:layout">pre-paginated</meta>')
    rnd = random.Random(7)
    simple(p('pictures.epub'), '全是图的书', {'OEBPS/big.png': png(700, 700, (rnd.randrange(256), 5, 5)) + bytes(rnd.randrange(256) for _ in range(400000))}, text='图一。')
    huge = '，'.join('第%d句：' % i + PARA for i in range(40)) + '。'
    # (the page must be over 12 MB: ~5 million characters; as many chapter files of the same text, so that the zip stays small)
    n = 5200000 // len(huge) + 2
    simple(p('huge.epub'), '太长的书', {}, spine_n=min(n, 2900), text=huge)
    with open(p('broken.epub'), 'wb') as f:
        f.write(b'this is not a zip file at all')
    print('written to', out)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'epub_fixtures')
