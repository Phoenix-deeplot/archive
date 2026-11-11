"""Put the real galleries (shelf-directory's docs/gallery, docs/feeds and docs/catalog, made by gallery.py and catalog.py) into the demo directory, so the page "看什么 → 图集" can be looked at with them.

  python -X utf8 devtools/e2e/gallery_preview.py [--shelf-directory <the folder of the directory service>] [--dist <the built demo>]

Run it after make_demo.py (and again after s_gallery.js, which writes made-up galleries of its own into the same place and takes them away when it ends). The pictures themselves stay on their sources'
servers: the machine needs the internet to see them.
"""
import argparse
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--shelf-directory', default=os.environ.get('SHELF_DIRECTORY', r'E:\Ztree\shelf-directory'))
    ap.add_argument('--dist', default=os.path.join(HERE, '.demo', 'dist'))
    a = ap.parse_args()
    sd, dist = os.path.abspath(a.shelf_directory), os.path.abspath(a.dist)
    if not os.path.isfile(os.path.join(dist, 'dir', 'directory.json')):
        sys.exit('no demo yet: run  python -X utf8 devtools/e2e/make_demo.py  first')
    n = 0
    for name in ('gallery', 'feeds', 'catalog'):
        src = os.path.join(sd, 'docs', name)
        if not os.path.isdir(src):
            sys.exit('no docs/%s in %s: run gallery.py and catalog.py there first' % (name, sd))
        dest = os.path.join(dist, 'dir', name)
        shutil.rmtree(dest, ignore_errors=True)
        shutil.copytree(src, dest)
        n += sum(len(files) for _, _, files in os.walk(dest))
    # the demo directory has a (fake) submission service, and the page would ask its (fake) relay for the pictures: here the pictures come from their own addresses (the machine has the internet, or a proxy)
    import json
    dj = os.path.join(dist, 'dir', 'directory.json')
    with open(dj, encoding='utf-8') as f:
        d = json.load(f)
    d['img_api'] = ''
    with open(dj, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    print('galleries put into %s (%d files); the relay of the thumbnails is off in this demo' % (os.path.join(dist, 'dir'), n))


if __name__ == '__main__':
    main()
