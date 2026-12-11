// The rule for publishing: a version reaches the registry only from the Publish to npm workflow
// (.github/workflows/publish.yml), run on the tag of that version, which Release made on a commit of
// main that passed Checks (PUBLISHING.md). `npm publish` runs this first (prepublishOnly) and stops
// anywhere else: on a laptop, on a branch, from another workflow, or on a tag that isn't this version.
//
// It guards against a mistake, not an attacker: the environment can be faked. What enforces the rule
// is npm itself, once the package accepts only trusted publishing from that workflow (PUBLISHING.md).
//
// Run on its own (node scripts/guard.ts), it says whether this run may publish, and exits 1 if not.

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const REPO = 'celnahal/elnascape';
const WORKFLOW = '.github/workflows/publish.yml';

/** Why this run may not publish, or null if it may. */
export function whyNot(env: NodeJS.ProcessEnv, version: string): string | null {
  if (env.GITHUB_ACTIONS !== 'true') return 'not in GitHub Actions: publish only with the Publish to npm workflow (PUBLISHING.md)';
  const tag = `v${version}`;
  const ref = `${REPO}/${WORKFLOW}@refs/tags/${tag}`;
  if (env.GITHUB_WORKFLOW_REF !== ref) return `the workflow is ${env.GITHUB_WORKFLOW_REF ?? 'unknown'}, not ${ref}`;
  if (env.GITHUB_REF_TYPE !== 'tag' || env.GITHUB_REF_NAME !== tag) return `the run is on ${env.GITHUB_REF_TYPE ?? '?'} ${env.GITHUB_REF_NAME ?? '?'}, not the tag ${tag}`;
  return null;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as { version: string };
  const why = whyNot(process.env, version);
  if (why) {
    console.error(`not published: ${why}`);
    process.exit(1);
  }
  console.log(`this run may publish ${version}: the Publish to npm workflow, on its tag`);
}
