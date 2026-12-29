#!/usr/bin/env python3
"""Runs the checks a release makes before it deploys, listed in .github/release-checks.yml.

  python3 scripts/release-checks.py 1/4       a quarter of them (GitHub runs four at once)
  python3 scripts/release-checks.py 1/1       all of them
  python3 scripts/release-checks.py --only=PDF  those with this in their name, without building the app first
  python3 scripts/release-checks.py --names   only their names

A check that fails doesn't stop the ones after it. None of them has a key."""
import os, subprocess, sys, tempfile, time
import yaml

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EVERY = ('Build', 'Install the test browser')  # others need what these leave behind
checks = yaml.safe_load(open(f'{HERE}/.github/release-checks.yml'))['steps']
assert not any('secrets.' in str(s) for s in checks), 'A check here needs a key'
if sys.argv[1:] == ['--names']:
    print('\n'.join(s['name'] for s in checks)); sys.exit()
only = next((a[7:] for a in sys.argv[1:] if a.startswith('--only=')), '')
part, parts = map(int, (sys.argv[1] if len(sys.argv) > 1 and not only else '1/1').split('/'))
rest = [s for s in checks if s['name'] not in EVERY]
mine = [s for s in checks if s['name'] in EVERY] + rest[part - 1::parts]
if only:
    mine = [s for s in rest if only.lower() in s['name'].lower()]
    assert mine, f'No check has “{only}” in its name'
on_github = os.environ.get('GITHUB_ACTIONS') == 'true'
failed = []
for s in mine:
    print(f'::group::{s["name"]}' if on_github else f'\n{s["name"]}', flush=True)
    env = {**os.environ, 'RUNNER_TEMP': os.environ.get('RUNNER_TEMP', tempfile.gettempdir()), **{k: str(v) for k, v in (s.get('env') or {}).items() if '${{' not in str(v)}}
    began = time.time()
    try: code = subprocess.run(['bash', '-e', '-o', 'pipefail', '-c', s['run']], cwd=HERE, env=env, timeout=1800).returncode
    except subprocess.TimeoutExpired: code = 'no end after 30 minutes'
    if on_github: print('::endgroup::', flush=True)
    print(f'{"✓" if code == 0 else "✗"} {s["name"]} ({time.time() - began:.0f} s)' + ('' if code == 0 else f' — {code}'), flush=True)
    if code: failed.append(s['name'])
print(f'\n{len(mine) - len(failed)} of {len(mine)} passed' + ''.join(f'\n✗ {n}' for n in failed))
sys.exit(bool(failed))
