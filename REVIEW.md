# Review rules for Viewers (Radimal's OHIF fork)

Checks a reviewer runs on every PR here, on top of `AGENTS.md`. Claude's GitHub Code Review reads
this file from the base branch, and so does the team's `review-loop` skill.

## Base branch

PRs target a release branch (`v3.13.3.radimal` and similar), not `master`. Diff against the PR's
real base: `gh pr view <n> --json baseRefName`. A release branch diffed against `master` pulls in the
whole fork divergence, hundreds of files the PR never touched.

## Tests

- `pnpm test` runs the Jest unit suite (`test:unit`). This branch uses pnpm (`packageManager` in
  `package.json`, `pnpm-lock.yaml`); a `yarn.lock` appearing in the diff means the wrong tool ran.
- **No workflow runs the unit suite.** A local run is the only unit-test gate there is.
- Playwright runs only on PRs into `master` or `release/*`, so a PR into a `v3.*.radimal` branch
  gets no test checks at all. An empty or green checks list there is not evidence.

## Deploy

**A merge reaches prod users immediately, in part.** Every push to a `v3.13.*` branch runs
`build-and-push-to-ecr.yml`, which builds the image and `aws s3 sync`s the build into every
`radimal-viewer-assets-*` bucket, prod included. CloudFront serves JS, CSS, fonts and images from
the bucket root, so:

- Hashed bundles are additive and change nothing until the containers restart.
- Unhashed files (`sw.js`, `init-service-worker.js`, `assets/*`, logos) are last-writer-wins and
  change for every live user as soon as the workflow finishes. Treat any change to them as a prod
  deploy, and ask before merging.

`index.html` and `app-config.js` come from the ECS container, so the new app code goes live when
someone runs **Redeploy Ohif** in `radimal-terraform` (which tag each cluster runs is
`ohif_version` in that repo's tfvars). To see what is live:

```
curl -s https://view.radimal.ai/version.json
curl -s https://veg-view.prod-1.radimal.ai/version.json
```

Read `.commit` from each. A rollback redeploys an older image and leaves no commit, so this is the
only way to see one. If the live commit is behind the base branch, the next redeploy ships every
commit in between, and so does any task restart, since each merge moves the release-tag image. Ask
before merging rather than reporting it as a nit. The Prod Behind Nudge workflow posts this on PRs
into `v3.13.3.radimal`. It checks only `view.radimal.ai`, so run the `veg-view` curl by hand. It
runs on PR events, not on a schedule, so a rollback after the PR's last push needs the curl too.

## Rendering and the main thread

Viewer freezes come from main-thread work, not image decode, which runs in web workers. Flag
synchronous loops over frames, instances or display sets in render paths or event handlers, and any
per-viewport listener without cleanup. As in any React review, report a re-render only when it has
been measured.
