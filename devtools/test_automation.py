"""Unit tests for devtools/gate.py and devtools/wt.py."""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'devtools'))

import gate  # noqa: E402
import wt    # noqa: E402


def _git(cwd, *args):
    return subprocess.run(
        ['git', '-C', str(cwd), *args],
        check=True,
        capture_output=True,
        text=True,
        encoding='utf-8',
    )


class TestAutomation(unittest.TestCase):
    def test_gate_plan_routes_fe_and_be_checks(self):
        with tempfile.TemporaryDirectory() as fake_fe:
            (Path(fake_fe) / 'app').mkdir()
            cmds_fe, notes_fe = gate.plan_checks(fake_fe, 'fe', ['index.html', 'seo.py'])
            names_fe = [n for n, _ in cmds_fe]
            self.assertEqual(names_fe, ['syntax_check', 'dup_funcs', 'seo_pipeline_tests'])
            self.assertTrue(any('npm run sync' in x for x in notes_fe))

        cmds_be, notes_be = gate.plan_checks(str(ROOT), 'be', ['migrations/022_demo.sql', 'translate.py'])
        names_be = [n for n, _ in cmds_be]
        self.assertIn('backend_unittests', names_be)
        self.assertTrue(any('migrate.py --status' in x for x in notes_be))

    def test_gate_blocks_env_and_hardcoded_secret_in_temp_repo(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)
            _git(p, 'init')
            _git(p, 'config', 'user.email', 'test@example.com')
            _git(p, 'config', 'user.name', 'Test')
            (p / 'app.py').write_text('x = 1\n', encoding='utf-8')
            _git(p, 'add', 'app.py')
            _git(p, 'commit', '-m', 'init')
            _git(p, 'branch', '-M', 'master')

            # Unstaged secret literal triggers hygiene error
            (p / 'app.py').write_text('RESEND_API_KEY = "re_test_12345678901234567890"\n', encoding='utf-8')
            errs, _ = gate.check_hygiene(str(p), ['app.py'])
            self.assertTrue(any('Resend API key literal' in e for e in errs))

            # Forbidden .env file in file list triggers hygiene error
            errs_env, _ = gate.check_hygiene(str(p), ['.env.local'])
            self.assertTrue(any('forbidden env file' in e for e in errs_env))

    def test_wt_audit_and_land_protects_dirty_master_and_cleans_up(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            main_repo = base / 'repo'
            wt_dir = base / 'wt-feat'
            main_repo.mkdir()
            _git(main_repo, 'init')
            _git(main_repo, 'config', 'user.email', 'test@example.com')
            _git(main_repo, 'config', 'user.name', 'Test')
            (main_repo / 'hello.txt').write_text('line1\nline2\nline3\nline4\nline5\n', encoding='utf-8')
            _git(main_repo, 'add', 'hello.txt')
            _git(main_repo, 'commit', '-m', 'init')
            _git(main_repo, 'branch', '-M', 'master')

            # Create feature branch in separate worktree modifying top line
            _git(main_repo, 'worktree', 'add', str(wt_dir), '-b', 'agy/feat', 'master')
            (wt_dir / 'hello.txt').write_text('line1-branch\nline2\nline3\nline4\nline5\n', encoding='utf-8')
            _git(wt_dir, 'add', 'hello.txt')
            _git(wt_dir, 'commit', '-m', 'feat update line1')

            # Dirty master bottom line (like local index.html edit)
            (main_repo / 'hello.txt').write_text('line1\nline2\nline3\nline4\nline5-local\n', encoding='utf-8')

            rep = wt.audit_repo('test', str(main_repo))
            self.assertEqual(rep['unmerged_branches'][0]['branch'], 'agy/feat')
            self.assertEqual(rep['unmerged_branches'][0]['ahead'], 1)

            rc = wt.land_branch(str(main_repo), 'agy/feat', run_gate=False)
            self.assertEqual(rc, 0)

            merged = (main_repo / 'hello.txt').read_text(encoding='utf-8')
            self.assertIn('line1-branch', merged)
            self.assertIn('line5-local', merged)
            self.assertFalse(wt_dir.exists())


if __name__ == '__main__':
    unittest.main()
