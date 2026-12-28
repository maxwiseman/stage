"""Exercise the release API offline. No GitHub credentials or network needed."""
from contextlib import chdir, redirect_stdout
from copy import deepcopy
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlparse

import release


TAG = "v1.2.3"
COMMIT = "a" * 40


def asset(name, data, key=1):
    return {"id": key, "name": name, "size": len(data), "state": "uploaded",
            "digest": "sha256:" + hashlib.sha256(data).hexdigest()}


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        self.enterContext(redirect_stdout(io.StringIO()))
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.hashes = {}
        self.request_impl = release.request
        self.enterContext(patch.dict(os.environ, GH_TOKEN="offline", GITHUB_REPOSITORY="owner/stage",
                                     GITHUB_EVENT_NAME="push"))
        self.draft = {"tag_name": TAG, "html_url": "https://github.com/owner/stage", "draft": True, "body": release.marker(COMMIT), "id": 21,
                      "assets": [], "upload_url": "https://uploads.github.com/21/assets{?name,label}"}
        self.enterContext(patch.object(release, "request", side_effect=self.api))
        self.ref = COMMIT
        self.uploaded = {}
        self.events = []

    def api(self, path, method="GET", *, body=None, file=None):
        self.events.append((path, method))
        if path.startswith("releases?"):
            return [deepcopy(self.draft)] if self.draft else []
        if path.startswith("git/ref/"):
            if not self.ref:
                raise HTTPError(path, 404, "No tag", {}, io.BytesIO())
            return {"object": {"type": "tag", "sha": "annotated"}}
        if path == "git/tags/annotated":
            return {"object": {"type": "commit", "sha": self.ref}}
        if path == "releases" and method == "POST":
            self.assertTrue(body["draft"])
            self.assertEqual(body["target_commitish"], COMMIT)
            self.draft = dict(body, id=21, assets=[])
        elif method == "DELETE":
            key = int(path.removeprefix("releases/assets/"))
            self.draft["assets"] = [a for a in self.draft["assets"] if a["id"] != key]
        elif file:
            url = urlparse(path)
            self.assertEqual(url.path, "/21/assets")
            self.assertEqual(method, "POST")
            name = parse_qs(url.query)["name"][0]
            self.assertNotIn(name, [a["name"] for a in self.draft["assets"]])
            data = self.uploaded[name] = file.read()
            saved = asset(name, data, len(self.events))
            self.draft["assets"].append(saved)
            return saved
        elif path == "releases/21" and method == "PATCH":
            self.assertEqual(body, {"draft": False, "target_commitish": COMMIT})
            self.draft.update(body)
        else:
            self.assertEqual((path, method), ("releases/21", "GET"))
        return deepcopy(self.draft)

    def complete(self):
        for key, name in release.FILES.items():
            path = self.folder / name
            path.write_bytes(name.encode())
            self.hashes[key] = release.upload(deepcopy(self.draft), path)

    def finish(self, publish=True):
        return release.finish(deepcopy(self.draft), TAG, COMMIT, publish, self.folder, self.hashes)

    def test_prepare_or_resume_only_the_same_commit(self):
        self.draft = None
        self.assertEqual(release.prepare(TAG, COMMIT)["id"], 21)
        self.assertEqual(release.prepare(TAG, COMMIT)["id"], 21)
        self.assertEqual(self.events.count(("releases", "POST")), 1)
        for changes in ({"body": release.marker("old")}, {"body": "Human draft"}, {"draft": False}):
            self.draft.update(changes)
            with self.assertRaises(ValueError):
                release.prepare(TAG, COMMIT)

    def test_draft_review_then_publish_after_all_uploads(self):
        self.complete()
        self.assertTrue(self.finish(False)["draft"])
        sums = self.uploaded["SHA256SUMS"].decode().splitlines()
        self.assertEqual(len(sums), 4)
        for line in sums:
            sha, name = line.split("  ")
            self.assertEqual(hashlib.sha256(self.uploaded[name]).hexdigest(), sha)
        self.assertFalse(self.finish()["draft"])
        self.assertEqual(self.events[-1], ("releases/21", "PATCH"))
        self.assertFalse(any(method == "DELETE" for _, method in self.events))

    def test_missing_extra_incomplete_or_corrupt_assets_block_publication(self):
        self.complete()
        valid = self.draft["assets"]
        for invalid in (valid[:-1], valid + [asset("unexpected", b"x")], valid + [valid[0]],
                        [dict(valid[0], size=0), *valid[1:]], [dict(valid[0], state="starter"), *valid[1:]],
                        [dict(valid[0], digest=None), *valid[1:]]):
            self.draft["assets"] = invalid
            with self.assertRaises(ValueError):
                self.finish()
            self.assertTrue(self.draft["draft"])

    def test_retries_replace_only_their_own_incomplete_upload(self):
        self.complete()
        saved = self.draft["assets"][0]
        saved["state"] = "starter"
        self.events.clear()
        self.complete()
        self.assertEqual(self.events[0], (f"releases/assets/{saved['id']}", "DELETE"))
        self.assertEqual(len(self.events), 2)
        self.assertFalse(self.finish()["draft"])

    def test_changed_or_deleted_tag_blocks_publishing(self):
        self.complete()
        self.ref = "b" * 40
        with self.assertRaises(ValueError):
            self.finish()
        self.ref = None
        with self.assertRaises(HTTPError):
            self.finish()
        self.assertTrue(self.draft["draft"])
        with patch.dict(os.environ, GITHUB_EVENT_NAME="workflow_dispatch"):
            self.assertFalse(self.finish()["draft"])

    def test_streamed_bytes_are_checked_against_github(self):
        path = self.folder / "sample.zip"
        path.write_bytes(b"binary\0data")
        with patch.object(release, "request", self.request_impl), patch.object(release, "urlopen") as send:
            response = io.BytesIO(json.dumps(asset("sample.zip", b"wrong bytes")).encode())
            response.status = 201
            send.return_value = response
            with self.assertRaisesRegex(ValueError, "different bytes"):
                release.upload(self.draft, path)
            req = send.call_args.args[0]
            self.assertEqual(req.get_header("Content-length"), str(path.stat().st_size))
            self.assertEqual(req.get_header("Content-type"), "application/octet-stream")
            self.assertEqual(req.full_url, "https://uploads.github.com/21/assets?name=sample.zip")

    def test_replaced_file_or_missing_matrix_output_blocks_publishing(self):
        self.complete()
        saved = self.hashes.pop("windows")
        with self.assertRaisesRegex(ValueError, "tested archives"):
            self.finish()
        self.hashes["windows"] = saved
        target = self.draft["assets"][0]
        target.update(asset(target["name"], b"different upload"))
        with self.assertRaisesRegex(ValueError, "tested archives"):
            self.finish()
        self.assertTrue(self.draft["draft"])
        self.assertNotIn(release.SUMS, self.uploaded)

    def test_check_again_after_uploading_the_manifest(self):
        self.complete()
        original = deepcopy(self.draft)
        self.draft["assets"].pop()
        with self.assertRaisesRegex(ValueError, "Expected exactly"):
            release.finish(original, TAG, COMMIT, True, self.folder, self.hashes)
        self.assertIn(release.SUMS, self.uploaded)
        self.assertTrue(self.draft["draft"])

    def test_size_limit_checked_before_upload(self):
        path = self.folder / "oversize.zip"
        for size in (0, 2**31):
            with patch.object(Path, "stat", return_value=os.stat_result((0,)*6 + (size, 0, 0, 0))):
                with self.assertRaisesRegex(ValueError, "under 2 GiB"):
                    release.upload(self.draft, path)
        self.assertEqual(self.events, [])

    def test_single_platform_check_never_contacts_releases(self):
        output = self.folder / "outputs"
        self.enterContext(patch.object(release.sys, "argv", ["release.py", "prepare"]))
        self.enterContext(patch.object(release.subprocess, "check_output", return_value=COMMIT))
        self.enterContext(patch.dict(os.environ, GITHUB_EVENT_NAME="workflow_dispatch", RELEASE_TAG="",
                                     TARGET="windows-x86_64", PUBLISH="false", GITHUB_OUTPUT=str(output)))
        release.main()
        values = dict(line.split("=", 1) for line in output.read_text().splitlines())
        self.assertNotIn("id", values)
        self.assertEqual(values["commit"], COMMIT)
        self.assertEqual([b["platform"] for b in json.loads(values["matrix"])["include"]], ["windows-x86_64"])
        for invalid in (dict(RELEASE_TAG=TAG), dict(PUBLISH="true"), dict(TARGET="invalid"), dict(GITHUB_EVENT_NAME="push")):
            with patch.dict(os.environ, **invalid), self.assertRaises(ValueError):
                release.main()
        self.assertEqual(self.events, [])

    def test_release_job_outputs(self):
        # Exercise the same entry points, files and environment as the workflow.
        self.enterContext(chdir(self.folder))
        self.enterContext(patch.object(release.subprocess, "check_output", return_value=COMMIT))
        output = self.folder / "outputs"
        self.enterContext(patch.dict(os.environ, RELEASE_TAG=TAG, GITHUB_OUTPUT=str(output),
                                     GITHUB_STEP_SUMMARY=str(self.folder / "summary"), RUNNER_TEMP=str(self.folder)))
        def job(*args):
            output.write_text("")
            with patch.object(release.sys, "argv", ["release.py", *args]):
                release.main()
            return dict(line.split("=", 1) for line in output.read_text().splitlines())

        prepared = job("prepare")
        builds = json.loads(prepared.pop("matrix"))["include"]
        self.assertCountEqual([row["platform"] for row in builds], release.ARCHIVES)
        self.assertEqual(prepared, {"id": "21", "commit": COMMIT})
        os.environ["RELEASE_ID"] = prepared["id"]
        dist = Path(".stage/dist")
        dist.mkdir(parents=True)
        outputs = {}
        for platform, files in release.ARCHIVES.items():
            for name in files.values():
                (dist / name).write_bytes(name.encode())
            row = job("upload", platform)
            self.assertEqual(row.keys(), files.keys())
            self.assertFalse(row.keys() & outputs.keys())
            outputs.update(row)
        self.assertEqual(len(outputs), 4)
        self.assertTrue(all(len(v) == 64 for v in outputs.values()))
        os.environ.update(BUILD_HASHES=json.dumps(outputs), PUBLISH="true")
        job("finish")
        self.assertFalse(self.draft["draft"])
        self.assertEqual(set(self.uploaded), release.EXPECTED | {release.SUMS})


if __name__ == "__main__":
    unittest.main()
