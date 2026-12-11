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
   - runs `npm publish`: the guard, then the type check, the tests and the build (prepack), then the
     upload, by trusted publishing, with no token;
   - installs the version back from npm into a scratch project and renders an SVG in Node with it
     (`checks/svg-in-node.js`). That needs the environment's secret `NPM_READ_TOKEN`, below; without
     it, the step warns and checks nothing.

A release made by hand on GitHub (a tag `vX.Y.Z` on `main`) starts Publish to npm too.

If Publish to npm fails after the release is made, fix the cause and run it again on the same tag
(Actions, Publish to npm, "Run workflow", the tag). npm never takes the same version twice: a version that
did reach npm and turns out wrong is fixed by the next version, never by replacing it.

## How it is set up

- **npm**: the package `@elnahal/elnascape`, private (`publishConfig.access: restricted`).
  - Its trusted publisher: GitHub Actions, repository `celnahal/elnascape`, workflow `publish.yml`,
    environment `npm`. Renaming the workflow file or the environment breaks publishing until the
    trusted publisher is changed to match.
  - Its publishing access: two-factor authentication required, and tokens refused. So only Publish to npm
    can publish, whatever anyone runs elsewhere.
- **GitHub**:
  - The environment `npm`, limited to tags `v*`, with the secret `NPM_READ_TOKEN`: a granular npm
    token with read-only access to the package, for the check after publishing. Trusted publishing
    covers publishing only, not installing a private package.
  - `main`'s ruleset: a pull request, squash merges only, a linear history, no force-push or
    deletion, and Checks passing, with nobody exempt.
- **Installing elsewhere** needs a read-only token too: the README's "Install".

## The first version

npm may refuse a trusted publisher for a package that doesn't exist yet. If so, 0.1.0 is published
once by Publish to npm with a short-lived granular publish token, put in the `npm` environment as the
secret `NODE_AUTH_TOKEN` and deleted straight after. Then the trusted publisher is added, and tokens
are refused.
