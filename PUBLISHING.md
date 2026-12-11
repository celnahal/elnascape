# Publishing

A version reaches npm in two steps, both workflows on GitHub's runners: **Release** makes the tag
from `main`, and **Publish to npm** (`publish.yml`) uploads that tag to npm. Nothing else publishes:
`npm publish` anywhere but Publish to npm on its tag stops (`scripts/guard.ts`), and npm accepts the
package only from Publish to npm, by trusted publishing.

## A new version

1. **Raise the version in a pull request.** Change `version` in `package.json` (and in
   `package-lock.json`: `npm version --no-git-tag-version X.Y.Z` does both), and add the version's
   section to `CHANGELOG.md`. Below 1.0, a change to the API is a minor version, and a fix a patch.
   Merge it once Checks pass.
2. **Run Release** from the Actions tab (Release, "Run workflow"), from GitHub's phone app, or with
   `gh workflow run release.yml`. It takes words for the notes (optional) and a dry run (which says
   what would be released, and makes nothing). It:
   - checks that `main`'s last commit passed Checks, and stops if they are still running or failed;
   - reads the version from that commit's `package.json`;
   - refuses a tag that exists, and a version not newer than the last release;
   - makes the release `vX.Y.Z` of that commit, with notes GitHub writes from the pull requests merged
     since the last (`.github/release.yml` sorts them);
   - starts Publish to npm on the tag, and links its run from the summary.
3. **Publish to npm** runs on the tag, in the environment `npm`, which only `v*` tags may use. It:
   - refuses a tag that isn't `package.json`'s version;
   - stops if npm would be handed a token from anywhere (the environment, an `.npmrc`);
   - runs the guard (`scripts/guard.ts`), then the type check, the tests and the build, and checks the
     package's files;
   - packs the tarball, installs it into a scratch project and renders an SVG in Node with it
     (`checks/svg-in-node.js`);
   - publishes that same tarball, by trusted publishing alone. What reaches npm is the file just
     tested.

A release made by hand on GitHub (a tag `vX.Y.Z` on `main`) starts Publish to npm too.

If Publish to npm fails after the release is made, fix the cause and run it again on the same tag
(Actions, Publish to npm, "Run workflow", the tag). npm never takes the same version twice: a version that
did reach npm and turns out wrong is fixed by the next version, never by replacing it.

## How it is set up

- **npm**: the package `@elnahal/elnascape`, public (`publishConfig.access: public`, and
  `--access public` in Publish to npm), under the MIT licence. Each version published from the
  public repository carries npm's provenance, which ties the tarball to the workflow run that made it.
  Trusted publishing adds it by itself: no flag is needed.
  - Its trusted publisher: GitHub Actions, repository `celnahal/elnascape`, workflow `publish.yml`,
    environment `npm`, allowed to publish and nothing else (no dist-tags). Renaming the workflow file
    or the environment breaks publishing until the trusted publisher is changed to match.
  - Its publishing access: two-factor authentication required, and tokens refused. So only Publish to
    npm can publish, whatever anyone runs elsewhere.
- **GitHub**:
  - The environment `npm`, limited to tags `v*`, with no secrets. No npm token of any kind is stored
    in GitHub: trusted publishing needs none, and the check before publishing installs the tarball
    itself, not the version from npm.
  - `main`'s ruleset: a pull request, squash merges only, a linear history, no force-push or
    deletion, and Checks passing, with nobody exempt.
  - `v*` tags' ruleset: a tag, once made, is never moved or deleted.
- **Installing elsewhere** needs no token: `npm install @elnahal/elnascape`.

## The first version

npm adds a trusted publisher only to a package that already exists. So on 2026-12-11 the owner
published a placeholder, `@elnahal/elnascape@0.0.0`, by hand from their own terminal, signed with
their security key, using a throwaway npm configuration, so that no token was created. Then they
added the trusted publisher. No publish token was ever made or stored, and none ever will be:
version 0.1.0 and every one after it come from Publish to npm alone.

A trusted publisher that has never been used expires after two days. This one has to publish its
first version, 0.1.0, by about 05:50 US Eastern on Sunday 2026-12-13, or it is added again.

0.1.0 was published private. 0.1.1 was the first public version, under the MIT licence, with the
repository made public before it.
