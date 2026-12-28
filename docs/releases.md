# Making a Stage release

[Release Stage](../.github/workflows/release.yml) builds the Mac app and CLI on Apple silicon, the Linux CLI and GTK player on Ubuntu x86-64, and the WinUI 3 distribution on Windows x64. Each job extracts its own packages, tests them, and checks browser export before uploading to the same GitHub draft.

## Start a build

- **Check one platform.** In [Release Stage](https://github.com/maxwiseman/stage/actions/workflows/release.yml), select a platform under **Target**, leave **Tag** empty and **Publish** unchecked. The runner builds and tests the extracted archive without creating a tag, a draft or any uploads.
- **Review a draft.** Open [Actions → Release Stage](https://github.com/maxwiseman/stage/actions/workflows/release.yml), choose **Run workflow**, select the branch or tag, and enter a version such as `v1.2.3`. Leave **Publish** unchecked. The summary links to the draft. A new version tag can be created when the release is published.
- **Publish automatically.** Push a version tag beginning with `v` and a digit. A manual run with **Publish** checked also publishes after verification. An existing tag must point to the selected commit.
- **Publish a reviewed build.** Open the completed draft, verify the intended commit and five files, then publish it in GitHub Releases. This preserves the exact files you tested. Anyone with release write access can publish a draft manually, so wait for the final job to succeed.

## Verification and recovery

The [release helper](../.github/release.py) records the commit in the draft description. Keep the hidden marker intact for retries. Each platform compares the size and SHA-256 of its uploaded files with the tested archives. Only the release ID, commit and four digests travel between jobs. The final job checks the exact file set, adds `SHA256SUMS`, reads back the release metadata and checks all five digests again before publishing.

A failed build leaves the release in draft. Re-run the workflow for the same tag and commit. Matching assets are reused. An interrupted or changed asset can be replaced only by its owning job. If GitHub no longer has outputs from a previous attempt, choose **Re-run all jobs**. For a new commit, use a new version or explicitly retire the old draft first. The workflow refuses to overwrite a published release, an unrelated draft or a draft from another commit. It never moves a tag.

To check downloaded files, place all four archives beside `SHA256SUMS` and run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum --check SHA256SUMS` on Linux. On Windows, compare `Get-FileHash .\stage-windows-x86_64.zip -Algorithm SHA256` with the Windows entry.

## Storage

The jobs stream archives directly to GitHub Releases. There are no intermediate [Actions artifacts](https://docs.github.com/en/billing/concepts/product-billing/github-actions) or archive caches. [GitHub’s release limits](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases#storage-and-bandwidth-quotas) allow up to 1,000 assets per release, each under 2 GiB, with no total release size or bandwidth limit.

Run `python3 -m unittest discover -s .github -v` with Python 3.11 or later to exercise the release safeguards offline. Run `actionlint .github/workflows/release.yml` to check the workflow syntax.
