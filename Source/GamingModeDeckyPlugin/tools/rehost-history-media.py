#!/usr/bin/env python3
"""Point every "On this day" photo URL at the fork (Source/Shared/CoreContentSources.json).

The photos already live in the fork's history (assets/on-this-day/v1, the tree upstream published); this rewrites the
two files that name them, src/historyImages.ts and catalog/on-this-day.json, so each URL reads
https://raw.githubusercontent.com/<fork>/<onThisDayImages.commit>/assets/on-this-day/v1/<file>.

  --check        exit 1 if any photo URL is not on the fork base (nothing is written)
  --verify-git   check every URL's sha256/bytes against the photo blobs at the configured commit (needs the commit's
                 objects locally; a sparse checkout is enough, nothing is checked out)
"""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from urllib.parse import unquote

PLUGIN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.abspath(os.path.join(PLUGIN, '..', '..'))
SOURCES = os.path.join(REPO, 'Source', 'Shared', 'CoreContentSources.json')
TARGETS = [os.path.join(PLUGIN, 'src', 'historyImages.ts'), os.path.join(REPO, 'catalog', 'on-this-day.json')]


def load_sources():
    with open(SOURCES, encoding='utf-8-sig') as handle:
        sources = json.load(handle)
    if not re.fullmatch(r'[0-9a-f]{40}', sources['onThisDayImages']['commit']):
        raise SystemExit('onThisDayImages.commit must be a full commit')
    return sources


def photo_base(sources):
    return (sources['host'] + sources['fork']['repository'] + '/' + sources['onThisDayImages']['commit'] + '/'
            + sources['onThisDayImages']['path'])


def any_photo_url(sources):
    repositories = '|'.join(re.escape(sources[side]['repository']) for side in ('fork', 'upstream'))
    return re.compile(re.escape(sources['host']) + '(?:' + repositories + r')/[A-Za-z0-9._-]+/'
                      + re.escape(sources['onThisDayImages']['path']))


def stray_urls(text, base):
    path = 'assets/on-this-day/v1/'
    return sorted({match.group(0) for match in re.finditer(r'https://[^"\s]*?' + re.escape(path), text)} - {base})


def verify_git(sources):
    commit = sources['onThisDayImages']['commit']
    folder = sources['onThisDayImages']['path']
    listing = subprocess.run(['git', '-C', REPO, 'ls-tree', '-r', commit, folder], capture_output=True, text=True,
                             check=True).stdout
    blobs = {line.split('\t', 1)[1].rsplit('/', 1)[1]: line.split()[2] for line in listing.splitlines()}
    expected = {}
    for target in TARGETS:
        text = open(target, encoding='utf-8-sig').read()
        for match in re.finditer(r'"(https://[^"]+?/' + re.escape(folder) + r'([^"]+))":\{"sha256":"([0-9a-f]{64})","bytes":(\d+)\}', text):
            expected.setdefault(unquote(match.group(2)), set()).add((match.group(3), int(match.group(4))))
        if target.endswith('.json'):
            def walk(value):
                if isinstance(value, dict):
                    if isinstance(value.get('url'), str) and folder in value['url'] and 'sha256' in value:
                        expected.setdefault(unquote(value['url'].rsplit('/', 1)[1]), set()).add((value['sha256'], value['bytes']))
                    for item in value.values():
                        walk(item)
                elif isinstance(value, list):
                    for item in value:
                        walk(item)
            walk(json.loads(text))
    problems = []
    with subprocess.Popen(['git', '-C', REPO, 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as cat:
        for name, wanted in sorted(expected.items()):
            if name not in blobs:
                problems.append('missing at ' + commit + ': ' + name)
                continue
            cat.stdin.write((blobs[name] + '\n').encode())
            cat.stdin.flush()
            size = int(cat.stdout.readline().split()[2])
            data = cat.stdout.read(size)
            cat.stdout.read(1)
            if wanted != {(hashlib.sha256(data).hexdigest(), size)}:
                problems.append('differs at ' + commit + ': ' + name)
        cat.stdin.close()
    for problem in problems:
        print(problem, file=sys.stderr)
    print(f'{len(expected)} photos checked against {commit}, {len(problems)} problems.')
    return not problems


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--verify-git', action='store_true')
    args = parser.parse_args()
    sources = load_sources()
    base = photo_base(sources)
    pattern = any_photo_url(sources)
    ok = True
    for target in TARGETS:
        with open(target, encoding='utf-8', newline='') as handle:
            text = handle.read()
        if args.check:
            stray = stray_urls(text, base)
            if stray:
                ok = False
                print(f'{target}: photo URLs off the fork base: ' + ', '.join(stray), file=sys.stderr)
            continue
        rewritten, count = pattern.subn(base, text)
        if rewritten != text:
            with open(target, 'w', encoding='utf-8', newline='') as handle:
                handle.write(rewritten)
        print(f'{target}: {count} photo URLs on {base}')
        stray = stray_urls(rewritten, base)
        if stray:
            ok = False
            print(f'{target}: photo URLs left off the fork base: ' + ', '.join(stray), file=sys.stderr)
    if args.verify_git:
        ok = verify_git(sources) and ok
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
