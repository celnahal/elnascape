#!/usr/bin/env python3
"""Keep feature work out of this repository's main checkout while it is on `main`.

Claude Code runs this from .claude/settings.json, in the desktop app and the CLI alike
(CLAUDE.md, "Branches"), with the hook's JSON on stdin:

  edit    PreToolUse of Edit, Write, NotebookEdit: refuse to edit a file of the main
          checkout that git tracks or would track. Files in worktrees, gitignored files
          and files outside the repository pass.
  before  PreToolUse of Bash: note the main checkout's uncommitted changes.
  after   PostToolUse of Bash: tell Claude about any change the command made there.

Everything passes while .git/claude-main-edits-ok is less than an hour old: it is made only
when the owner asks for a change on `main` itself. Exit 2 refuses the edit (edit) or reports
to Claude (after); any fault exits 0, so the guard cannot stop work by mistake.
"""

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time

BRANCH = 'main'
MARKER = 'claude-main-edits-ok'  # in the repository's .git directory
MARKER_TTL = 3600  # seconds
LISTED = 12  # changed paths named in a report


def git(cwd, *args):
    env = dict(os.environ, GIT_OPTIONAL_LOCKS='0')
    for name in ('GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_PREFIX'):
        env.pop(name, None)
    run = subprocess.run(['git', *args], cwd=cwd, env=env, capture_output=True, timeout=10)
    return run.returncode, run.stdout.decode('utf-8', 'surrogateescape')


def guarded():
    """(main checkout, .git directory) if the main checkout is on BRANCH and no fresh
    marker lets edits through; otherwise None."""
    here = os.path.dirname(os.path.realpath(__file__))
    code, out = git(here, 'rev-parse', '--path-format=absolute', '--git-common-dir')
    if code:
        return None
    common = os.path.realpath(out.strip())
    if os.path.basename(common) != '.git':
        return None  # a bare repository has no main checkout
    top = os.path.dirname(common)
    code, out = git(top, 'symbolic-ref', '--quiet', '--short', 'HEAD')
    if code or out.strip() != BRANCH:
        return None
    try:
        if time.time() - os.stat(os.path.join(common, MARKER)).st_mtime < MARKER_TTL:
            return None
    except OSError:
        pass
    return top, common


def edit(data, top, common):
    tool_input = data.get('tool_input') or {}
    path = tool_input.get('file_path') or tool_input.get('notebook_path')
    if not isinstance(path, str) or not path:
        return 0
    path = os.path.join(data.get('cwd') or os.getcwd(), os.path.expanduser(path))
    path = os.path.realpath(path)
    if path != top and not path.startswith(top + os.sep):
        return 0
    probe = os.path.dirname(path)
    while not os.path.isdir(probe):
        probe = os.path.dirname(probe)
    code, out = git(probe, 'rev-parse', '--show-toplevel')
    if code or os.path.realpath(out.strip()) != top:
        return 0  # a worktree under .claude/worktrees/, or the .git directory
    rel = os.path.relpath(path, top)
    code, _ = git(top, 'check-ignore', '-q', '--', rel)
    if code != 1:
        return 0  # 0: gitignored (node_modules/, dist/, checks/out/); otherwise an error
    sys.stderr.write(
        f'Refused: {rel} is in the main checkout ({top}), which stays on `{BRANCH}`. Feature '
        'work goes in a worktree (CLAUDE.md, "Branches"): make one with '
        'EnterWorktree and edit the file there. Only if the owner has asked, in this '
        f'conversation, for this change to be made on `{BRANCH}` itself: '
        f'touch {os.path.join(common, MARKER)} (it lets edits through for an hour; delete it '
        'when done).\n'
    )
    return 2


def changes(top):
    """{path: [status, mtime, size]} for the main checkout's uncommitted changes."""
    code, out = git(top, 'status', '--porcelain=v1', '-z', '--untracked-files=all')
    if code:
        return None
    found, items, i = {}, out.split('\0'), 0
    while i < len(items):
        entry, i = items[i], i + 1
        if len(entry) < 4:
            continue
        status, path = entry[:2], entry[3:]
        if 'R' in status or 'C' in status:
            i += 1  # skip the source path of a rename or copy
        try:
            stat = os.lstat(os.path.join(top, path))
            found[path] = [status, stat.st_mtime_ns, stat.st_size]
        except OSError:
            found[path] = [status, None, None]
    return found


def state_file(data):
    key = data.get('tool_use_id') or '{}\0{}'.format(data.get('session_id'), json.dumps(data.get('tool_input'), sort_keys=True))
    folder = os.path.join(tempfile.gettempdir(), f'claude-main-guard-{os.getuid()}')
    os.makedirs(folder, mode=0o700, exist_ok=True)
    return os.path.join(folder, hashlib.sha256(key.encode()).hexdigest()[:32] + '.json')


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else ''
    data = json.load(sys.stdin)
    before = None
    if mode == 'after':
        state = state_file(data)
        try:
            with open(state) as f:
                before = json.load(f)
        except (OSError, ValueError):
            return 0
        finally:
            try:
                os.remove(state)
            except OSError:
                pass
    repo = guarded()
    if repo is None:
        return 0
    top, common = repo
    if mode == 'edit':
        return edit(data, top, common)
    if mode == 'before':
        now = changes(top)
        if now is not None:
            with open(state_file(data), 'w') as f:
                json.dump(now, f)
        return 0
    if mode == 'after':
        now = changes(top) or {}
        added = sorted(p for p, sig in now.items() if before.get(p) != sig)
        if not added:
            return 0
        named = ', '.join(added[:LISTED])
        if len(added) > LISTED:
            named += f' and {len(added) - LISTED} more'
        sys.stderr.write(
            f'That command changed the main checkout ({top}), which stays on `{BRANCH}`: '
            f'{named}. Feature work goes in a worktree (CLAUDE.md, "Branches"). '
            f'Unless the owner has asked for this change on `{BRANCH}` itself, move it now: '
            '`git stash push -u -- <those paths>` here, then EnterWorktree, then '
            '`git stash pop` in the worktree.\n'
        )
        return 2
    return 0


if __name__ == '__main__':
    try:
        code = main()
    except Exception:
        code = 0
    sys.exit(code)
