"""Put the REAL table of the subscription wizard (SHELF_DIRECTORY/docs/recipes/recipes.json) into the demo, to look at the wizard with real options (the demo directory is a static folder of the demo
page, dir/, so the table goes to dir/recipes/recipes.json). A test that builds the demo again (make_demo.py) takes it away.

    python -X utf8 devtools/e2e/wizard_preview.py            then start the rig with  E2E_RSSHUB_BASE=https://adminbook.zhitree.cn/rsshub  so that the options read the real RSSHub of the site
                                                             (SHELF_DIRECTORY=<the folder of the directory service> if it is not E:\\Ztree\\shelf-directory; also used by the demo's /api/feed)
"""
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.environ.get('SHELF_DIRECTORY', r'E:\Ztree\shelf-directory'), 'docs', 'recipes', 'recipes.json')
DST = os.path.join(os.environ.get('E2E_DIST', os.path.join(HERE, '.demo', 'dist')), 'dir', 'recipes', 'recipes.json')

if not os.path.exists(SRC):
    sys.exit('no table at %s (build it: python devtools/recipes_cli.py build, in the directory folder)' % SRC)
os.makedirs(os.path.dirname(DST), exist_ok=True)
shutil.copyfile(SRC, DST)
print('the real table of the wizard is in the demo:', DST)
