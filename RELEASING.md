# Releasing 2ndDesktop

How a version gets from `main` to a download. The design is in [`docs/platform/03`](docs/platform/03-distribution-and-roadmap.md) section 3. Until version 0.6 every release is an **unsigned preview** (DEC-87): the workflow has no signing step and holds no secret. From v0.4.1 it is published as a full release, marked "Latest" (DEC-224).

## Once, before the first release

- In the repository settings, **Environments**: create `release` with the owner as a required reviewer (the release job waits for a click). No secrets.
- **GitHub Pages** (for the download page and the update feeds, `.github/workflows/pages.yml`): Settings, Pages, Source = **GitHub Actions**. Then Settings, Environments, `github-pages` (it exists once Pages is switched on), Deployment branches and tags: add the tag pattern `v*`, or the first run, which a published Release starts with the tag as its ref, stops at the deploy step after the page was built.
- **Only the owner may create a `v*` tag**: Settings, Rules, a tag ruleset on `v*` (create, update and delete limited to the owner). The workflow starts on any pushed `v*` tag and its build jobs run before the environment's gate, so a tag from anyone else must not be possible. On the environment `release`, set the deployment tags to `v*` as well.
- The workflow cannot make a Release or an attestation unless **Actions** may use the `GITHUB_TOKEN` with the rights the jobs ask for (`contents: write`, `attestations: write`, `id-token: write`); the workflow names them itself, so the repository default can stay read-only.

## Each release

1. **A release pull request.** Bump `version` in `package.json` (and `package-lock.json`: `npm install --package-lock-only`), and add the entry `## [<version>] - <date>` to `CHANGELOG.md`: what a player sees, the bundled scenes and their versions, known problems. A version with no entry fails the unit test and the workflow (a trial run, a tag with a suffix, falls back to the "Unreleased" entry). Merge it when both `Check` runners are green, with the title `Release v<version>`: `gh pr merge <n> --merge --subject "Release v<version>"`. GitHub lists a deployment under the title of the commit it ran on, so the list at Environments, `release` then reads "Release v0.3.0".
2. **The tag, on `main`.** `git tag v<version> <that merge commit>` and `git push origin v<version>`. The tag must be `v` plus the version of `package.json` (`v0.3.0`); a suffix is for trial runs (`v0.3.0-test`, which may be on any branch, and `v0.3.0-beta.1`).
3. **The build.** The workflow tests the commit, builds on a Windows and a macOS runner, checks the fuses and (macOS) `codesign --verify`, writes `SHA256SUMS.txt`, has GitHub attest every file, and waits at the environment `release`: approve the run ("Review deployments"). It then makes a **draft pre-release** with the two installers (`2ndDesktop-Setup-<version>-x64.exe`, `2ndDesktop-<version>-arm64.dmg`), the macOS zip, the two update feeds (`latest.yml`, `latest-mac.yml`) and the checksums.
4. **Check the draft on clean machines** (a Windows machine or virtual machine, a Mac): download the files, `gh attestation verify <file> --repo tuangatech/2ndDesktop` and the checksum, install, first start, switch scene, restart, the error report window, uninstall. Open Anyway is expected on the Mac (twice) and "Run anyway" on Windows.
5. **Publish** the draft in the Releases page: untick "Set as a pre-release" (the workflow drafts one) and tick "Set as the latest release" (DEC-224). Nothing is public before this click.
6. **A broken release** is made a draft again, and a patch version is tagged. The download page and the update feeds still offer the broken release until they are made again, so run the **Download page** workflow (Actions, Run workflow) with the tag of the previous good release. A tag that was pushed by mistake is deleted (`git push origin :refs/tags/<tag>`) together with its draft before the tag is made again: the workflow refuses to make a Release that exists.

## A trial run

Push `v<version>-test` (on a branch if you like). The run is the same, the draft is called after the tag, and the draft is deleted afterwards (and the tag). Do this after any change to `release.yml` or `electron-builder.yml`.

A `-test` tag may be on a branch nobody reviewed. The build and checksum jobs run that code with a read-only token; the job that writes (the draft and the attestations) runs none of it, only pinned actions and one `gh` command. Still, **read the commit before you approve the run at the environment**: the approval page shows the tag name, not the diff. Publishing the draft starts the Download page workflow, which runs the tag's `scripts/download-page.mjs` with the Pages rights, so read the commit once more before you publish a `-test` draft (or delete the draft).
