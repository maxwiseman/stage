"""Upload tested Stage archives to one GitHub draft, without Actions artifacts."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen


BUILDS = [
    {"os": "macos-26", "platform": "macos-arm64",
     "blood_sha": "c25990eff1787df0a1be04a66173f5f46c32d0c9c90766ec3b28a70d6f17d5c4"},
    {"os": "ubuntu-24.04", "platform": "linux-x86_64",
     "blood_sha": "f2189452575967f00d754e8a9c67dc6a915f9d8e8110b65514dcf52547e20b7b"},
    {"os": "windows-2025", "platform": "windows-x86_64",
     "blood_sha": "52292dd17861f8f33edab7b8f395e52487d184c5da01c6e2392d2cb2132cfbff"},
]

# Matrix rows set disjoint output names. Only the digests cross jobs.
ARCHIVES = {
    "macos-arm64": {"app": "stage-macos-arm64.zip", "macos": "stage-macos-arm64.tar.gz"},
    "linux-x86_64": {"linux": "stage-linux-x86_64.tar.gz"},
    "windows-x86_64": {"windows": "stage-windows-x86_64.zip"},
}
FILES = {key: name for row in ARCHIVES.values() for key, name in row.items()}
EXPECTED = set(FILES.values())
SUMS = "SHA256SUMS"


def request(path, method="GET", *, body=None, file=None):
    url = f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/{path}"
    headers = {"Authorization": f"Bearer {os.environ['GH_TOKEN']}", "Accept": "application/vnd.github+json"}
    data = None
    if file is not None:
        # Upload directly from the file, with a known size for GitHub's upload service.
        if not path.startswith("https://uploads.github.com/"):
            raise ValueError("Invalid GitHub upload URL")
        url = path
        data = file
        headers["Content-Type"] = "application/octet-stream"
        headers["Content-Length"] = str(os.fstat(file.fileno()).st_size)
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    with urlopen(Request(url, data=data, headers=headers, method=method), timeout=600) as response:
        return json.load(response) if response.status != 204 else None


def check_tag(tag, commit, required):
    # A manual draft can target a new tag. A pushed tag must still exist.
    try:
        obj = request(f"git/ref/tags/{quote(tag, safe='')}")["object"]
    except HTTPError as error:
        error.close()
        if error.code == 404 and not required:
            return
        raise
    while obj["type"] == "tag":  # annotated tags
        obj = request(f"git/tags/{obj['sha']}")["object"]
    if obj["type"] != "commit" or obj["sha"] != commit:
        raise ValueError(f"{tag} does not point at the checked-out commit {commit}")


def marker(commit):
    return f"<!-- stage-release:{commit} -->"


def check_draft(release, tag, commit):
    if not release["draft"] or release["tag_name"] != tag or marker(commit) not in (release["body"] or ""):
        raise ValueError(f"Refusing to change a published, unrelated or different-commit release for {tag}")
    return release


def prepare(tag, commit):
    # The release-by-tag endpoint only finds published releases. Authenticated
    # listings also include drafts, so failed jobs can be retried safely.
    matches = []
    page = 1
    while True:
        releases = request(f"releases?per_page=100&page={page}")
        matches.extend(r for r in releases if r["tag_name"] == tag)
        if len(releases) < 100:
            break
        page += 1
    if len(matches) > 1:
        raise ValueError(f"Multiple releases already use {tag}")
    release = matches[0] if matches else request("releases", "POST", body={
        "tag_name": tag, "target_commitish": commit, "draft": True,
        "generate_release_notes": True, "body": marker(commit) + "\n\n",
    })
    return check_draft(release, tag, commit)


def digest(asset):
    value = asset.get("digest") or ""
    if asset["state"] != "uploaded" or not 0 < asset["size"] < 2**31 or not re.fullmatch("sha256:[0-9a-f]{64}", value):
        raise ValueError(f"Incomplete or invalid asset {asset['name']}")
    return value.removeprefix("sha256:")


def upload(release, path):
    size = path.stat().st_size
    if not 0 < size < 2**31:
        raise ValueError(f"{path.name} must be nonempty and under 2 GiB")
    with path.open("rb") as data:
        sha = hashlib.file_digest(data, "sha256").hexdigest()
        for asset in release["assets"]:
            if asset["name"] != path.name:
                continue
            if asset["state"] == "uploaded" and asset["size"] == size and asset.get("digest") == f"sha256:{sha}":
                print(f"Already verified {path.name}")
                return sha
            # Replace only this job's own stale or interrupted upload.
            request(f"releases/assets/{asset['id']}", "DELETE")
        url = release["upload_url"].split("{")[0]
        data.seek(0)
        saved = request(f"{url}?name={quote(path.name)}", "POST", file=data)
        if saved["name"] != path.name or saved["size"] != size or digest(saved) != sha:
            raise ValueError(f"GitHub received different bytes for {path.name}")
        print(f"Verified {path.name}  {sha}")
        return sha


def checksums(release, hashes):
    assets = [a for a in release["assets"] if a["name"] != SUMS]
    if len(assets) != len(EXPECTED) or {a["name"] for a in assets} != EXPECTED:
        raise ValueError(f"Expected exactly {sorted(EXPECTED)} before publishing")
    actual = {a["name"]: digest(a) for a in assets}
    if actual != {name: hashes.get(key) for key, name in FILES.items()}:
        raise ValueError("Draft contents do not match the tested archives")
    return "".join(f"{actual[name]}  {name}\n" for name in sorted(actual)).encode()


def finish(release, tag, commit, publish, folder, hashes):
    # Only the small manifest is written here. The archives stay on GitHub.
    contents = checksums(release, hashes)
    path = folder / SUMS
    path.write_bytes(contents)
    upload(release, path)
    endpoint = f"releases/{release['id']}"
    current = check_draft(request(endpoint), tag, commit)
    sums = [a for a in current["assets"] if a["name"] == SUMS]
    if (checksums(current, hashes) != contents or len(sums) != 1 or
            digest(sums[0]) != hashlib.sha256(contents).hexdigest()):
        raise ValueError("Release contents changed during verification")
    if publish:
        check_tag(tag, commit, os.environ["GITHUB_EVENT_NAME"] == "push")
        current = request(endpoint, "PATCH", body={"draft": False, "target_commitish": commit})
        if current["draft"]:
            raise ValueError("Release did not publish")
    return current


def main():
    action = sys.argv[1]
    tag = os.environ["RELEASE_TAG"]
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    if action == "prepare":
        target = os.environ.get("TARGET", "release")
        checking = target != "release"
        if checking and (os.environ["GITHUB_EVENT_NAME"] != "workflow_dispatch" or tag or os.environ.get("PUBLISH") == "true"):
            raise ValueError("For platform checks leave the tag empty and Publish unchecked")
        rows = [row for row in BUILDS if not checking or row["platform"] == target]
        if not rows:
            raise ValueError(f"Unknown platform {target}")
        with open(os.environ["GITHUB_OUTPUT"], "a") as outputs:
            print(f"commit={commit}", file=outputs)
            print("matrix=" + json.dumps({"include": rows}), file=outputs)
        if checking:
            print(f"Checking {target} without a release")
            return
    if not re.fullmatch(r"v[0-9][0-9A-Za-z.+_-]*", tag):
        raise ValueError("Supply a version tag such as v1.2.3")
    subprocess.run(["git", "check-ref-format", f"refs/tags/{tag}"], check=True)
    if action == "prepare":
        check_tag(tag, commit, os.environ["GITHUB_EVENT_NAME"] == "push")
        release = prepare(tag, commit)
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as outputs:
            print(f"id={release['id']}", file=outputs)
    else:
        release_id = int(os.environ["RELEASE_ID"])
        release = check_draft(request(f"releases/{release_id}"), tag, commit)
        if action == "upload":
            with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as outputs:
                for key, name in ARCHIVES[sys.argv[2]].items():
                    sha = upload(release, Path(".stage/dist") / name)
                    print(f"{key}={sha}", file=outputs)
        elif action == "finish":
            release = finish(release, tag, commit, os.environ["PUBLISH"] == "true",
                             Path(os.environ["RUNNER_TEMP"]), json.loads(os.environ["BUILD_HASHES"]))
        else:
            raise ValueError(action)
    status = "Draft" if release["draft"] else "Published"
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
        print(f"{status} [{tag}]({release['html_url']}) for `{commit}`", file=summary)


if __name__ == "__main__":
    main()
