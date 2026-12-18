#!/usr/bin/env python3
"""Push the Rabe3 Football tree to GitHub through the REST API.

The sandbox manages git remotes itself, so this publishes files with the
Git Data API instead of `git push`.
"""
import base64
import json
import os
import sys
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


def api(method: str, path: str, payload=None):
    url = f"https://api.github.com{path}"
    data = json.dumps(payload).encode() if payload is not None else None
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
        print(f"HTTP {exc.code} on {method} {path}: {exc.read().decode()[:400]}", file=sys.stderr)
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


def main():
    message = sys.argv[1] if len(sys.argv) > 1 else "Update Rabe3 Football"
    files = collect_files()
    print(f"files: {len(files)}")

    ref = api("GET", f"/repos/{OWNER}/{REPO}/git/ref/heads/{BRANCH}")
    head_sha = ref["object"]["sha"]
    base_commit = api("GET", f"/repos/{OWNER}/{REPO}/git/commits/{head_sha}")
    base_tree = base_commit["tree"]["sha"]

    tree = []
    for rel, content in sorted(files.items()):
        blob = api("POST", f"/repos/{OWNER}/{REPO}/git/blobs", {
            "content": base64.b64encode(content).decode(),
            "encoding": "base64",
        })
        tree.append({"path": rel, "mode": "100755" if rel.endswith(".sh") else "100644",
                     "type": "blob", "sha": blob["sha"]})
    print(f"blobs: {len(tree)}")

    new_tree = api("POST", f"/repos/{OWNER}/{REPO}/git/trees", {"base_tree": base_tree, "tree": tree})
    commit = api("POST", f"/repos/{OWNER}/{REPO}/git/commits", {
        "message": message, "tree": new_tree["sha"], "parents": [head_sha],
    })
    api("PATCH", f"/repos/{OWNER}/{REPO}/git/refs/heads/{BRANCH}", {"sha": commit["sha"]})
    print(f"pushed {commit['sha']}")


if __name__ == "__main__":
    main()
