#!/usr/bin/env python3
"""release_prep.py — Pre-release checklist runner for my-archive + shelf-directory.

Runs read-only/local verification steps:
  1. wt.py audit across both repos (detect unmerged branches / dirty worktrees / unpushed commits)
  2. gate.py checks on frontend & backend master HEAD
  3. build_index.py --keep-dates --seo --site-url https://books.zhitree.cn (with --build)
  4. baidu_push.py --dry-run (show pending indexable URLs)
  5. Check if app/ Capacitor sync is needed or stale
"""
import argparse
import os
import subprocess
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import gate  # noqa: E402
import wt    # noqa: E402


def main(argv=None):
    ap = argparse.ArgumentParser(description='Run pre-release checks across my-archive and shelf-directory.')
    ap.add_argument('--build', action='store_true', help='Run full SEO static build in my-archive')
    args = ap.parse_args(argv)

    roots = wt.discover_repos()
    py = sys.executable
    rc_total = 0

    print('=== 1. Multi-repo Worktree & Branch Audit ===')
    for k in ('fe', 'be'):
        if k in roots:
            rep = wt.audit_repo(k, roots[k])
            wt._print_audit(rep)

    print('\n=== 2. Latest Master Gate Checks ===')
    for k in ('fe', 'be'):
        if k in roots:
            rc = gate.run_gate(roots[k], base='master')
            rc_total = rc_total or rc

    fe = roots.get('fe')
    if fe:
        if args.build:
            print('\n=== 3. Build SEO Site (dist/) ===')
            res = subprocess.run(
                [py, '-X', 'utf8', 'build_index.py', '--keep-dates', '--seo', '--site-url', 'https://books.zhitree.cn'],
                cwd=fe,
            )
            rc_total = rc_total or res.returncode

        print('\n=== 4. Baidu Push Pending Count (dry-run) ===')
        if os.path.isfile(os.path.join(fe, 'dist', 'sitemap.xml')):
            res = subprocess.run([py, '-X', 'utf8', 'baidu_push.py', '--dry-run'], cwd=fe)
            rc_total = rc_total or res.returncode
        else:
            print('dist/sitemap.xml missing; pass --build to generate and inspect pending URLs.')

        if os.path.isdir(os.path.join(fe, 'app')):
            print('\n=== 5. Mobile Shell Reminder ===')
            print('If index.html or app/src/ changed since last Android build, run: cd app; npm run sync')

    be = roots.get('be')
    if be and os.path.isfile(os.path.join(be, 'devtools', 'migrate.py')):
        print('\n=== 6. Database Migration Reminder ===')
        print(f'Run in {be}: python -X utf8 devtools/migrate.py --status')

    return rc_total


if __name__ == '__main__':
    sys.exit(main())
