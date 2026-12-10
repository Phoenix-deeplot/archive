#!/usr/bin/env python3
"""gate.py — Diff-aware quality gate for my-archive and shelf-directory.

Inspects changed files (working tree + commits ahead of --base, or explicit --files),
runs security/secret/whitespace hygiene checks, and dispatches only the matching syntax,
JS, SEO, and unittest suites so agents save tokens and time.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

FORBIDDEN_PATHS = ('.env', '.env.local', '.env.production')
UNTRACKED_GUARD_PREFIXES = ('vendor/pdfjs/',)
SECRET_PATTERNS = (
    (re.compile(r'-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----'), 'private key block'),
    (re.compile(r'(?i)(UPSTASH_REDIS_REST_TOKEN|RESEND_API_KEY|AUTH_SECRET|BAIDU_PUSH_TOKEN)\s*=\s*["\']?[A-Za-z0-9_=-]{16,}'), 'hardcoded env secret'),
    (re.compile(r'\bre_[A-Za-z0-9_]{20,}\b'), 'Resend API key literal'),
)

BE_TEST_MAP = {
    'translate.py': ['tests.test_translate', 'tests.test_translateapi', 'tests.test_admin', 'tests.test_hot', 'tests.test_api_router'],
    'translateapi.py': ['tests.test_translateapi', 'tests.test_admin', 'tests.test_api_router', 'tests.test_workflows'],
    'adminapi.py': ['tests.test_admin', 'tests.test_api_router'],
    'docs/admin/admin.js': ['tests.test_admin'],
    'docs/admin/index.html': ['tests.test_admin'],
    'api/router.py': ['tests.test_api_router', 'tests.test_admin', 'tests.test_translateapi'],
    'hotapi.py': ['tests.test_hot', 'tests.test_translate'],
    'hotdetail.py': ['tests.test_hotdetail'],
    'hotintelligence.py': ['tests.test_hot_intelligence'],
    'hotmarket.py': ['tests.test_hot_market'],
    'syncapi.py': ['tests.test_syncapi'],
    'bookapi.py': ['tests.test_bookapi', 'tests.test_books'],
    'submission.py': ['tests.test_submission', 'tests.test_community_submit'],
    'community.py': ['tests.test_community', 'tests.test_community_admin', 'tests.test_community_submit'],
    'communityapi.py': ['tests.test_community', 'tests.test_community_admin', 'tests.test_community_submit'],
    'community_books.py': ['tests.test_community_books'],
    'listen.py': ['tests.test_listen', 'tests.test_listen_charts'],
    'gallery.py': ['tests.test_gallery'],
    'recommendationapi.py': ['tests.test_recommendation'],
    'analyticsapi.py': ['tests.test_analytics'],
    'opsapi.py': ['tests.test_opsapi'],
    'feedapi.py': ['tests.test_feedapi'],
    'feedresolver.py': ['tests.test_feedresolver'],
    'readable.py': ['tests.test_readable'],
    'seo_enricher.py': ['tests.test_seo_enricher'],
}


def _git(repo, *args, check=False):
    return subprocess.run(
        ['git', '-C', repo, *args],
        capture_output=True,
        text=True,
        encoding='utf-8',
        errors='replace',
        check=check,
    )


def detect_repo_kind(repo_dir):
    if os.path.isfile(os.path.join(repo_dir, 'api', 'router.py')) and os.path.isdir(os.path.join(repo_dir, 'tests')):
        return 'be'
    return 'fe'


def collect_changed_files(repo_dir, base='master', staged=False):
    files = set()
    if staged:
        res = _git(repo_dir, 'diff', '--cached', '--name-only')
        files.update(x.strip().replace('\\', '/') for x in res.stdout.splitlines() if x.strip())
        return sorted(files)

    # Committed diff relative to base (if branch differs from base)
    head_ref = _git(repo_dir, 'rev-parse', '--abbrev-ref', 'HEAD').stdout.strip()
    if base and head_ref != base:
        res = _git(repo_dir, 'diff', '--name-only', f'{base}...HEAD')
        if res.returncode == 0:
            files.update(x.strip().replace('\\', '/') for x in res.stdout.splitlines() if x.strip())

    # Working tree + staged + untracked (non-ignored) changes
    for args in (
        ('diff', '--name-only'),
        ('diff', '--cached', '--name-only'),
        ('ls-files', '--others', '--exclude-standard'),
    ):
        res = _git(repo_dir, *args)
        files.update(x.strip().replace('\\', '/') for x in res.stdout.splitlines() if x.strip())

    # If still empty on base branch, inspect HEAD~1..HEAD so post-merge check still covers last commit.
    if not files:
        res = _git(repo_dir, 'diff', '--name-only', 'HEAD~1..HEAD')
        if res.returncode == 0:
            files.update(x.strip().replace('\\', '/') for x in res.stdout.splitlines() if x.strip())
    return sorted(files)


def check_hygiene(repo_dir, files, staged=False):
    errors, warnings = [], []
    for f in files:
        base_name = os.path.basename(f)
        if base_name in FORBIDDEN_PATHS or (base_name.startswith('.env.') and base_name != '.env.example'):
            errors.append(f'forbidden env file in change list: {f}')
        if any(f.startswith(pfx) for pfx in UNTRACKED_GUARD_PREFIXES):
            errors.append(f'forbidden guarded asset path modified: {f}')
        if f.startswith('converted/') and base_name != 'ft.json':
            warnings.append(f'converted artifact modified: {f}')

    diff_args = ['diff', '--cached', '-U0'] if staged else ['diff', '-U0']
    diff_out = _git(repo_dir, *diff_args).stdout
    if diff_out:
        current_file = ''
        for line in diff_out.splitlines():
            if line.startswith('+++ b/'):
                current_file = line[6:].strip()
                continue
            if not line.startswith('+') or line.startswith('+++'):
                continue
            if current_file.startswith('tests/') or current_file.startswith('devtools/'):
                continue
            added = line[1:]
            for pat, label in SECRET_PATTERNS:
                if pat.search(added):
                    errors.append(f'possible {label} added in {current_file or "diff"}')

    chk = _git(repo_dir, 'diff', '--check', *(['--cached'] if staged else []))
    if chk.returncode != 0 and chk.stdout.strip():
        errors.append('whitespace/conflict marker check failed:\n' + chk.stdout.strip()[:400])
    return errors, warnings


def plan_checks(repo_dir, kind, files, with_build=False):
    cmds = []
    notices = []
    fset = set(files)
    py = sys.executable

    if kind == 'fe':
        if 'index.html' in fset:
            cmds.append(('syntax_check', [py, '-X', 'utf8', 'devtools/e2e/syntax_check.py']))
            cmds.append(('dup_funcs', [py, '-X', 'utf8', 'devtools/e2e/dup_funcs.py']))
        seo_triggers = {
            'seo.py', 'seo_directory.py', 'baidu_push.py', 'indexnow.py', 'vercel.json',
            'api/c.py', 'privacy.html', 'en/index.html', 'library/tools/supplychain/index.html',
            'devtools/test_seo_pipeline.py', 'index.html',
        }
        if fset & seo_triggers:
            cmds.append(('seo_pipeline_tests', [py, '-X', 'utf8', '-m', 'unittest', 'devtools.test_seo_pipeline', '-v']))
        if fset & {'devtools/wt.py', 'devtools/gate.py', 'devtools/release_prep.py', 'devtools/test_automation.py'}:
            cmds.append(('automation_tests', [py, '-X', 'utf8', '-m', 'unittest', 'devtools.test_automation', '-v']))
        if with_build and (fset & {'build_index.py', 'seo.py', 'seo_directory.py', 'index.html', 'en/index.html', 'privacy.html'}):
            cmds.append(('seo_build', [py, '-X', 'utf8', 'build_index.py', '--keep-dates', '--seo', '--site-url', 'https://books.zhitree.cn']))
        if fset & {'index.html', 'sw.js'} or any(f.startswith('app/src/') for f in fset):
            if os.path.isdir(os.path.join(repo_dir, 'app')):
                notices.append('前端核心或 app/src 已变更：合并前记得在 app/ 运行 npm run sync。')
        return cmds, notices

    # Backend (shelf-directory)
    if any(f == 'docs/admin/admin.js' or f.endswith('.js') for f in fset) and shutil.which('node'):
        js_files = sorted(f for f in fset if f.endswith('.js') and os.path.isfile(os.path.join(repo_dir, f)))
        for jf in js_files:
            cmds.append((f'node_check:{jf}', ['node', '--check', jf]))

    mods = []
    for f in files:
        for mod in BE_TEST_MAP.get(f, []):
            if mod not in mods:
                mods.append(mod)
        stem = os.path.splitext(os.path.basename(f))[0]
        if f.startswith('api_routes/') and os.path.isfile(os.path.join(repo_dir, 'tests', 'test_api_router.py')):
            if 'tests.test_api_router' not in mods:
                mods.append('tests.test_api_router')
        if f.startswith('tests/test_') and f.endswith('.py'):
            m = 'tests.' + stem
            if m not in mods:
                mods.append(m)
        elif os.path.isfile(os.path.join(repo_dir, 'tests', f'test_{stem}.py')):
            m = f'tests.test_{stem}'
            if m not in mods:
                mods.append(m)
        if f.startswith('migrations/'):
            if os.path.isfile(os.path.join(repo_dir, 'tests', 'test_migrate.py')) and 'tests.test_migrate' not in mods:
                mods.append('tests.test_migrate')
            notices.append('检测到 migrations/ 变更：部署前请执行 python devtools/migrate.py --status 核对数据库。')

    if mods:
        cmds.append(('backend_unittests', [py, '-X', 'utf8', '-m', 'unittest', *mods, '-v']))
    return cmds, notices


def run_gate(repo_dir, base='master', staged=False, files=None, with_build=False, dry_run=False):
    repo_dir = os.path.abspath(repo_dir)
    kind = detect_repo_kind(repo_dir)
    target_files = sorted(set(files)) if files else collect_changed_files(repo_dir, base=base, staged=staged)
    errors, warnings = check_hygiene(repo_dir, target_files, staged=staged)
    cmds, notices = plan_checks(repo_dir, kind, target_files, with_build=with_build)

    print(f'gate: repo={repo_dir} kind={kind} changed={len(target_files)}')
    for f in target_files:
        print(f'  - {f}')
    for w in warnings:
        print(f'gate WARN: {w}')
    for n in notices:
        print(f'gate NOTE: {n}')
    if errors:
        for e in errors:
            print(f'gate FAIL: {e}', file=sys.stderr)
        return 1

    if not cmds:
        print('gate: no targeted checks triggered; hygiene passed.')
        return 0

    for name, cmd in cmds:
        print(f'gate RUN [{name}]: {" ".join(cmd)}')
        if dry_run:
            continue
        res = subprocess.run(cmd, cwd=repo_dir)
        if res.returncode != 0:
            print(f'gate FAIL [{name}] exited with {res.returncode}', file=sys.stderr)
            return res.returncode

    print('gate: ALL CHECKS PASSED.')
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description='Diff-aware quality gate for my-archive and shelf-directory.')
    ap.add_argument('--repo', default='.', help='Target repository or worktree directory (default: cwd)')
    ap.add_argument('--base', default='master', help='Base branch to diff against (default: master)')
    ap.add_argument('--staged', action='store_true', help='Inspect only staged changes (for git pre-commit)')
    ap.add_argument('--files', nargs='*', default=None, help='Explicit file list instead of git diff')
    ap.add_argument('--with-build', action='store_true', help='Also run build_index.py --seo check on frontend build edits')
    ap.add_argument('--dry-run', action='store_true', help='Print planned checks without executing them')
    args = ap.parse_args(argv)
    return run_gate(
        args.repo,
        base=args.base,
        staged=args.staged,
        files=args.files,
        with_build=args.with_build,
        dry_run=args.dry_run,
    )


if __name__ == '__main__':
    sys.exit(main())
