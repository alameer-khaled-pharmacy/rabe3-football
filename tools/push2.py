#!/usr/bin/env python3
"""Push only changed files to GitHub (REST Git Data API).

Same job as push.py but compares local git blob hashes with the remote tree
first, so a one-file change costs a handful of API calls instead of one blob
per file (which trips GitHub's secondary rate limit).
"""
import base64
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OWNER = "alameer-khaled-pharmacy"
REPO = "rabe3-football"
BRANCH = "main"
SKIP_DIRS = {"node_modules", "dist", ".git", "__pycache__", ".vite"}
SKIP_FILES = {".env.local"}


def token() -> str:
    with open(os.path.expanduser("~/.rabe3/gh.token")) as fh:
        return fh.read().strip()


TOKEN = token()


def api(method: str, path: str, payload=None, tries: int = 5):
    url = f"https://api.github.com{path}"
    data = json.dumps(payload).encode() if payload is not None else None
    for attempt in range(tries):
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header("Authorization", f"Bearer {TOKEN}")
        req.add_header("Accept", "application/vnd.github+json")
        req.add_header("Content-Type", "application/json")
        req.add_header("User-Agent", "rabe3-builder")
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                body = resp.read().decode()
                return json.loads(body) if body else {}
        except urllib.error.HTTPError as exc:
            body = exc.read().decode()
            if exc.code in (403, 429) and "secondary rate limit" in body and attempt < tries - 1:
                wait = 20 * (attempt + 1)
                print(f"secondary rate limit on {method} {path}, waiting {wait}s", file=sys.stderr)
                time.sleep(wait)
                continue
            print(f"HTTP {exc.code} on {method} {path}: {body[:300]}", file=sys.stderr)
            raise


def collect_files():
    files = {}
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            if name in SKIP_FILES:
                continue
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, ROOT).replace(os.sep, "/")
            if rel.startswith("test/") and rel.endswith(".sh"):
                continue
            with open(full, "rb") as fh:
                files[rel] = fh.read()
    return files


def blob_sha(content: bytes) -> str:
    h = hashlib.sha1()
    h.update(b"blob %d\0" % len(content))
    h.update(content)
    return h.hexdigest()


def main():
    message = sys.argv[1] if len(sys.argv) > 1 else "update"
    files = collect_files()
    print(f"files: {len(files)}")

    ref = api("GET", f"/repos/{OWNER}/{REPO}/git/ref/heads/{BRANCH}")
    head = ref["object"]["sha"]
    commit = api("GET", f"/repos/{OWNER}/{REPO}/git/commits/{head}")
    base_tree = commit["tree"]["sha"]
    remote = api("GET", f"/repos/{OWNER}/{REPO}/git/trees/{base_tree}?recursive=1")
    remote_sha = {}
    for item in remote.get("tree", []):
        if item["type"] == "blob":
            remote_sha[item["path"]] = item["sha"]

    entries = []
    changed = 0
    for path, content in files.items():
        sha = blob_sha(content)
        if remote_sha.get(path) == sha:
            continue
        blob = api("POST", f"/repos/{OWNER}/{REPO}/git/blobs",
                   {"content": base64.b64encode(content).decode(), "encoding": "base64"})
        entries.append({"path": path, "mode": "100644", "type": "blob", "sha": blob["sha"]})
        changed += 1
    for path in remote_sha:
        if path not in files:
            entries.append({"path": path, "mode": "100644", "type": "blob", "sha": None})

    print(f"changed: {changed} deleted: {sum(1 for e in entries if e['sha'] is None)}")
    if not entries:
        print("nothing to push")
        return
    tree = api("POST", f"/repos/{OWNER}/{REPO}/git/trees", {"base_tree": base_tree, "tree": entries})
    new_commit = api("POST", f"/repos/{OWNER}/{REPO}/git/commits",
                     {"message": message, "tree": tree["sha"], "parents": [head]})
    api("PATCH", f"/repos/{OWNER}/{REPO}/git/refs/heads/{BRANCH}", {"sha": new_commit["sha"]})
    print(f"pushed {new_commit['sha']}")


if __name__ == "__main__":
    main()
