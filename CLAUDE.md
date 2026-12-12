# elnascape: for Claude

The package `@elnahal/elnascape`: scape plots of a series, every stretch of consecutive periods as
one cell of a triangle. Read these before changing anything:

- `README.md`: what it is, the API, the styling, and how to develop.
- `docs/decisions.md`: why it is as it is, and what was tried and dropped.
- `CHANGELOG.md`: the versions, and what came before 0.1.0.
- `PUBLISHING.md`: how a version reaches npm.

On the owner's machine, the folder above this repository has a `CLAUDE.md` of its own, read first. It
holds the package's history in the owner's words, the research behind it, and the rules every
session there keeps.

## What it is for

The package serves the hosts that use it, and they serve their readers. Judge a feature by hosts and
readers, not by matching a picture in the research it came from. Its first host is the Seasonscape
of sports.elnahal.com, which is a separate repository: anything that host needs is written up for
the owner to pass on, never changed there from here.

## Rules

- **The look is settings, never defaults copied from a host.** Every part of the look is CSS (custom
  properties, rules on `.elnascape-label--*`) or an option. A new visual decision becomes a setting
  with a default of the package's own. A host's look is that host's preset, kept by the host.
- **Words belong to the host.** Every label and accessible name is an option.
- **Data: public domain or invented only**, with its source and licence in `samples/README.md`. No
  sports league's data, ever, in git or in the package, and never describe any data as authorized by
  a league. Ask no league for anything. Be a good actor with every source: a page at a time, never a
  loop. Downloaded files are untrusted: scripts that read them run as `python3 -I`.
- **No logos**, and no league's or club's marks.
- **Everything here is public**: the repository, its history, its pull requests and Actions logs,
  and the package on npm. Nothing private goes into a commit, a pull request or a log: no machine
  paths, no secrets, nothing from the research that its notes keep unpublished.
- **MIT, with ColorBrewer's notice.** The package is MIT (`LICENSE`). Code or data taken from
  elsewhere comes in only under a licence that allows it, with its notice in `NOTICE`, which ships
  in the package (`files`, and `checks/pack.js`). ColorBrewer's RdBu and RdGy are there today.
- **Nothing is published by hand.** Versions reach npm only through Release and Publish to npm
  (`PUBLISHING.md`). Never handle an npm token: the owner makes and places them. Installing needs
  none.

## Branches

- `main` changes only through pull requests, squash-merged once Checks pass. Work in a worktree on a
  branch of its own (`.claude/settings.json` makes them from a fresh `main`; `.worktreeinclude`
  copies `node_modules/` in). A hook (`.claude/hooks/main-guard.py`) refuses edits to tracked files
  in the main checkout while it is on `main`.
- Commit only when the owner asks. Open a pull request when the owner asks, and merge only on the
  owner's word. Never `--no-verify` without it.
- Turn the pre-commit hook on in a new clone: `npm run hooks:install`.

## Checking a change

- `npm run check && npm test`, and `npm run pack:check` for anything that changes what is packed.
- The demo (`npm run dev`), in a browser that is on screen, with both Styles. A hidden browser pane
  pauses animation frames, so a canvas read there can be a frame from the middle of an animation.
- For a change to pointing, `checks/covered.js` (what lies over the scape, and that the edges still
  reach where nothing does). For a change to the timeline, `checks/slide.js` (that however few periods
  are chosen, they can be slid as well as resized).
- For a change to the marks, `checks/marks.js` (on the edge, by every way of pointing).
- For a change of series, `checks/at-once.js`. For a change to how cells are drawn,
  `checks/old-new.js` (`main`'s `src`, copied into `checks/out/old/src`, against this one's, frame by
  frame) and `checks/frames.js` (frame times, at 40 to 1,500 periods). Each file's header says how.

## Working with the owner

The owner states goals and leaves the details to Claude: decide them and say what was decided. A
decision that is really the owner's goes to them as one plain question, with a recommendation. The
owner wants pushback, with evidence. Much of what the owner says is dictated: keep quoted words as
said, and read homophones and run-on sentences as slips of transcription. Times are US Eastern; name
the zone.
