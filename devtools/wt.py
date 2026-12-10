#!/usr/bin/env python3
"""wt.py — Multi-repo Worktree manager, version-drift auditor, and gated merger.

Commands:
  audit [--repo both|fe|be] [--json]   Detect unmerged branches, dirty worktrees, unpushed commits, and untagged releases.
  new <topic> --agent <name>           Create E:\\Ztree\\wt\\<agent>-<topic>[-sd] off master and print assigned ports.
  land <branch> [--repo fe|be]         Merge master -> run gate.py -> fast-forward/merge into master -> remove worktree/branch.
"""
import argparse
import json
import os
import re
import subprocess
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import gate  # noqa: E402

PORT_RANGES = {
    'claude': '8800-8899 / 9440-9449',
    'codex': '8900-8999 / 9450-9459',
    'agy': '8700-8799 / 9430-9439',
    'deepseek': '8600-8699 / 9420-9429',
}


def _git(repo, *args):
    return subprocess.run(
        ['git', '-C', repo, *args],
        capture_output=True,
        text=True,
        encoding='utf-8',
        errors='replace',
    )


def discover_repos(cwd=None):
    """Locate primary repositories for my-archive (fe) and shelf-directory (be) via git worktree list."""
    here = os.path.abspath(cwd or os.getcwd())
    top = _git(here, 'rev-parse', '--show-toplevel').stdout.strip()
    roots = {}
    candidates = [top, r'E:\Ztree\my-archive', r'E:\Ztree\shelf-directory']
    for c in candidates:
        if not c or not os.path.isdir(c):
            continue
        wt = _git(c, 'worktree', 'list', '--porcelain')
        if wt.returncode != 0:
            continue
        first_path = ''
        for line in wt.stdout.splitlines():
            if line.startswith('worktree '):
                first_path = os.path.abspath(line[9:].strip())
                break
        if not first_path:
            continue
        if os.path.isfile(os.path.join(first_path, 'api', 'router.py')):
            roots['be'] = first_path
        elif os.path.isfile(os.path.join(first_path, 'build_index.py')):
            roots['fe'] = first_path
    return roots


def _parse_worktrees(repo):
    res = _git(repo, 'worktree', 'list', '--porcelain')
    out, cur = [], {}
    for line in res.stdout.splitlines() + ['']:
        line = line.strip()
        if not line:
            if cur:
                out.append(cur)
                cur = {}
            continue
        if line.startswith('worktree '):
            cur['path'] = os.path.abspath(line[9:].strip())
        elif line.startswith('HEAD '):
            cur['head'] = line[5:].strip()
        elif line.startswith('branch '):
            ref = line[7:].strip()
            cur['branch'] = ref[11:] if ref.startswith('refs/heads/') else ref
        elif line == 'detached':
            cur['detached'] = True
    return out


def audit_repo(name, repo):
    wts = _parse_worktrees(repo)
    wt_by_branch = {w.get('branch'): w for w in wts if w.get('branch')}

    wt_reports = []
    for w in wts:
        st = _git(w['path'], 'status', '--porcelain')
        dirty = [ln for ln in st.stdout.splitlines() if ln.strip()]
        wt_reports.append({
            'path': w['path'],
            'branch': w.get('branch') or '(detached)',
            'detached': bool(w.get('detached')),
            'dirty_count': len(dirty),
            'dirty_sample': dirty[:8],
        })

    branches_raw = _git(repo, 'branch', '--format=%(refname:short)').stdout.splitlines()
    unmerged = []
    for br in sorted(x.strip() for x in branches_raw if x.strip()):
        if br == 'master':
            continue
        lr = _git(repo, 'rev-list', '--left-right', '--count', f'master...{br}')
        if lr.returncode != 0:
            continue
        parts = lr.stdout.strip().split()
        behind, ahead = int(parts[0]), int(parts[1])
        if ahead > 0 or br in wt_by_branch:
            unmerged.append({
                'branch': br,
                'ahead': ahead,
                'behind': behind,
                'worktree': (wt_by_branch.get(br) or {}).get('path'),
            })

    origin_ahead = None
    has_origin = _git(repo, 'rev-parse', '--verify', 'origin/master').returncode == 0
    if has_origin:
        c = _git(repo, 'rev-list', '--count', 'origin/master..master').stdout.strip()
        origin_ahead = int(c or 0)

    tag_res = _git(repo, 'describe', '--tags', '--match', 'deploy-*', '--abbrev=0', 'master')
    latest_tag = tag_res.stdout.strip() if tag_res.returncode == 0 else None
    since_tag = None
    if latest_tag:
        since_tag = int(_git(repo, 'rev-list', '--count', f'{latest_tag}..master').stdout.strip() or 0)

    return {
        'repo': name,
        'path': repo,
        'master_head': _git(repo, 'rev-parse', '--short', 'master').stdout.strip(),
        'origin_ahead': origin_ahead,
        'latest_deploy_tag': latest_tag,
        'commits_since_deploy_tag': since_tag,
        'worktrees': wt_reports,
        'unmerged_branches': unmerged,
    }


def _print_audit(rep):
    print(f'=== [{rep["repo"]}] {rep["path"]} (master@{rep["master_head"]}) ===')
    if rep['origin_ahead'] is not None:
        print(f'  unpushed on master vs origin/master: {rep["origin_ahead"]} commit(s)')
    if rep['latest_deploy_tag']:
        print(f'  latest deploy tag: {rep["latest_deploy_tag"]} ({rep["commits_since_deploy_tag"]} commit(s) pending release)')
    if rep['unmerged_branches']:
        print('  branches:')
        for b in rep['unmerged_branches']:
            loc = f' -> {b["worktree"]}' if b['worktree'] else ' (no worktree)'
            print(f'    - {b["branch"]}: +{b["ahead"]} / -{b["behind"]} vs master{loc}')
    else:
        print('  branches: all clean (none ahead of master)')
    dirty_wts = [w for w in rep['worktrees'] if w['dirty_count'] > 0 or w['detached']]
    if dirty_wts:
        print('  attention worktrees (dirty or detached):')
        for w in dirty_wts:
            flags = []
            if w['detached']:
                flags.append('detached')
            if w['dirty_count']:
                flags.append(f'{w["dirty_count"]} dirty')
            print(f'    - {w["path"]} [{w["branch"]}] ({", ".join(flags)})')


def create_worktree(repo_kind, repo_path, agent, topic, dry_run=False):
    if agent not in PORT_RANGES:
        raise ValueError(f'unsupported agent {agent!r}; choose from {", ".join(sorted(PORT_RANGES))}')
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]{1,40}', topic):
        raise ValueError('topic must match ^[a-z0-9][a-z0-9-]{1,40}$')
    suffix = '-sd' if repo_kind == 'be' else ''
    wt_dir = os.path.join(r'E:\Ztree\wt', f'{agent}-{topic}{suffix}')
    branch = f'{agent}/{topic}'
    print(f'wt new: repo={repo_path} branch={branch} worktree={wt_dir} ports={PORT_RANGES[agent]}')
    if dry_run:
        return 0
    if os.path.exists(wt_dir):
        print(f'wt ERROR: worktree path already exists: {wt_dir}', file=sys.stderr)
        return 1
    res = _git(repo_path, 'worktree', 'add', wt_dir, '-b', branch, 'master')
    if res.returncode != 0:
        print(res.stderr.strip() or res.stdout.strip(), file=sys.stderr)
        return res.returncode
    print(res.stdout.strip())
    return 0


def land_branch(repo_path, branch, run_gate=True, keep_worktree=False, with_build=False, dry_run=False):
    wts = {w.get('branch'): w['path'] for w in _parse_worktrees(repo_path) if w.get('branch')}
    wt_dir = wts.get(branch)
    if not wt_dir:
        print(f'wt ERROR: branch {branch!r} has no active worktree in {repo_path}', file=sys.stderr)
        return 1
    if os.path.abspath(wt_dir) == os.path.abspath(repo_path):
        print('wt ERROR: refusing to land the main master directory onto itself', file=sys.stderr)
        return 1

    wt_dirty = _git(wt_dir, 'status', '--porcelain').stdout.strip()
    if wt_dirty:
        print(f'wt ERROR: worktree {wt_dir} has uncommitted changes; commit or drop them first.', file=sys.stderr)
        return 1

    touched = [x.strip() for x in _git(repo_path, 'diff', '--name-only', f'master...{branch}').stdout.splitlines() if x.strip()]
    print(f'wt land: {branch} ({len(touched)} file(s)) -> {repo_path}')
    if dry_run:
        return 0

    # Step 1: update branch with latest master
    m1 = _git(wt_dir, 'merge', 'master')
    if m1.returncode != 0:
        print(m1.stderr or m1.stdout, file=sys.stderr)
        return 1

    # Step 2: run gate in worktree before touching master
    if run_gate:
        rc = gate.run_gate(wt_dir, base='master', with_build=with_build)
        if rc != 0:
            return rc

    # Step 3: protect overlapping uncommitted files in main master workspace
    main_dirty = set()
    for ln in _git(repo_path, 'status', '--porcelain').stdout.splitlines():
        if len(ln) > 3:
            main_dirty.add(ln[3:].strip().split(' -> ')[-1])
    overlap = sorted(main_dirty & set(touched))
    stashed = False
    if overlap:
        st = _git(repo_path, 'stash', 'push', '-m', f'wt-land-{branch}', '--', *overlap)
        if st.returncode != 0:
            print(st.stderr or st.stdout, file=sys.stderr)
            return 1
        stashed = True

    # Step 4: merge branch into master
    cur = _git(repo_path, 'rev-parse', '--abbrev-ref', 'HEAD').stdout.strip()
    if cur != 'master':
        print(f'wt ERROR: primary dir {repo_path} is on {cur!r}, expected master', file=sys.stderr)
        if stashed:
            _git(repo_path, 'stash', 'pop')
        return 1

    m2 = _git(repo_path, 'merge', branch)
    if m2.returncode != 0:
        print(m2.stderr or m2.stdout, file=sys.stderr)
        return 1

    if stashed:
        pop = _git(repo_path, 'stash', 'pop')
        if pop.returncode != 0:
            print('wt WARN: stash pop had conflicts; resolve manually in master:', pop.stdout, file=sys.stderr)
            return 1

    # Step 5: re-verify on master
    if run_gate and touched:
        rc = gate.run_gate(repo_path, files=touched, with_build=with_build)
        if rc != 0:
            return rc

    # Step 6: remove worktree & branch
    if not keep_worktree:
        rm = _git(repo_path, 'worktree', 'remove', wt_dir)
        if rm.returncode != 0:
            print(f'wt WARN: could not remove worktree {wt_dir}: {rm.stderr.strip()}', file=sys.stderr)
        else:
            _git(repo_path, 'branch', '-d', branch)
    print(f'wt land: successfully merged {branch} into master.')
    return 0


def _pick_targets(roots, scope):
    if scope == 'both':
        return [(k, roots[k]) for k in ('fe', 'be') if k in roots]
    if scope in roots:
        return [(scope, roots[scope])]
    raise SystemExit(f'repository {scope!r} not found (detected: {list(roots)})')


def main(argv=None):
    ap = argparse.ArgumentParser(description='Multi-repo worktree manager, drift auditor, and safe merger.')
    sub = ap.add_subparsers(dest='cmd', required=True)

    p_aud = sub.add_parser('audit', help='Audit unmerged branches, dirty worktrees, and unpushed/untagged commits')
    p_aud.add_argument('--repo', choices=('both', 'fe', 'be'), default='both')
    p_aud.add_argument('--json', action='store_true')

    p_new = sub.add_parser('new', help='Create an isolated worktree and branch off master')
    p_new.add_argument('topic')
    p_new.add_argument('--agent', choices=tuple(sorted(PORT_RANGES)), required=True)
    p_new.add_argument('--repo', choices=('fe', 'be'), default='fe')
    p_new.add_argument('--dry-run', action='store_true')

    p_land = sub.add_parser('land', help='Merge master into branch, run gate.py, merge into master, and clean up')
    p_land.add_argument('branch')
    p_land.add_argument('--repo', choices=('fe', 'be'), default='fe')
    p_land.add_argument('--no-gate', action='store_true')
    p_land.add_argument('--keep-worktree', action='store_true')
    p_land.add_argument('--with-build', action='store_true')
    p_land.add_argument('--dry-run', action='store_true')

    args = ap.parse_args(argv)
    roots = discover_repos()
    if args.cmd == 'audit':
        reps = [audit_repo(k, p) for k, p in _pick_targets(roots, args.repo)]
        if args.json:
            print(json.dumps(reps, ensure_ascii=False, indent=2))
        else:
            for r in reps:
                _print_audit(r)
        return 0
    if args.cmd == 'new':
        _, repo_path = _pick_targets(roots, args.repo)[0]
        return create_worktree(args.repo, repo_path, args.agent, args.topic, dry_run=args.dry_run)
    if args.cmd == 'land':
        _, repo_path = _pick_targets(roots, args.repo)[0]
        return land_branch(
            repo_path,
            args.branch,
            run_gate=not args.no_gate,
            keep_worktree=args.keep_worktree,
            with_build=args.with_build,
            dry_run=args.dry_run,
        )
    return 1


if __name__ == '__main__':
    sys.exit(main())
