#!/usr/bin/env python3
"""Core 3.5.1 (docs/eternal/UPDATES.md, "Smaller updates"): the core-plugin-<version>.zip release asset.

Takes Core's Big Picture plugin byte for byte from a built Core-Setup.exe (its appended payload zip, entries under
Assets/GamingModeDeckyPlugin/gaming-mode/), so a component is exactly what that release's full installer ships, and
writes core-plugin-<version>.zip (component.json first, then gaming-mode/...) and core-plugin-<version>.zip.sha256.
The agent checks both against GitHub's digest and component.json before anything installs
(Source/Shared/CoreComponentUpdate.cs). Standard library only; deterministic output (sorted entries, fixed times).

3.5.7 (schema 2): files matching CARRIED (the 86 MB Quick Settings helper exe, content-hashed images, the bundled
"On this day" data) are not put in the zip. component.json lists them under "carried" with their size and SHA-256, and
the agent takes each one from the payload installed now, byte for byte, or answers "needs-full". The zip went from
about 100 MB (3.5.6) to a few MB.

Usage: package_core_plugin.py --setup Core-Setup.exe --version 3.5.1 --component-source Source/Shared/CoreComponentUpdate.cs --output DIR
"""
import argparse
import hashlib
import io
import json
import os
import re
import struct
import sys
import zipfile

PAYLOAD_PREFIX = "Assets/GamingModeDeckyPlugin/gaming-mode/"
PLUGIN_FOLDER = "gaming-mode"
REQUIRED = ("plugin.json", "main.py", "dist/index.js")
FIXED_TIME = (1980, 1, 1, 0, 0, 0)
SCHEMA = 2
# Large files that do not change between releases: the agent copies them from the installed payload (schema 2).
# Never one of REQUIRED. A carried file that did change makes the component "needs-full", never a wrong install.
CARRIED = (
    re.compile(r"quick_settings/bin/[^/]+\.exe"),
    re.compile(r"dist/assets/[^/]+-[0-9a-f]{8}\.(?:jpe?g|png|webp|gif)"),
    re.compile(r"quick_settings/history_(?:imported|editorial|images|days)\.json"),
)


def is_carried(relative):
    return relative not in REQUIRED and any(pattern.fullmatch(relative) for pattern in CARRIED)


def read_payload(setup_bytes):
    """The zip appended to a Core setup: [stub][zip][Int64 length]["PLHB"]."""
    if len(setup_bytes) < 12 or setup_bytes[:2] != b"MZ" or setup_bytes[-4:] != b"PLHB":
        raise ValueError("not a Core setup (no MZ or no PLHB footer)")
    (length,) = struct.unpack("<q", setup_bytes[-12:-4])
    if length <= 0 or length > len(setup_bytes) - 12:
        raise ValueError("bad payload length")
    return setup_bytes[len(setup_bytes) - 12 - length:len(setup_bytes) - 12]


def agent_api(component_source):
    with open(component_source, encoding="utf-8-sig") as handle:
        match = re.search(r"internal const int AgentApi = (\d+);", handle.read())
    if not match:
        raise ValueError("AgentApi not found in " + component_source)
    return int(match.group(1))


def plugin_files(payload):
    """(relative path, bytes) for every file of the plugin in the payload, sorted."""
    files = {}
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        for info in archive.infolist():
            name = info.filename.replace("\\", "/")
            if not name.startswith(PAYLOAD_PREFIX) or name.endswith("/"):
                continue
            relative = name[len(PAYLOAD_PREFIX):]
            parts = relative.split("/")
            if not relative or any(part in ("", ".", "..") or ":" in part for part in parts):
                raise ValueError("unsafe path in payload: " + name)
            if relative in files:
                raise ValueError("duplicate path in payload: " + name)
            files[relative] = archive.read(info)
    missing = [required for required in REQUIRED if required not in files]
    if missing:
        raise ValueError("the payload carries no " + ", ".join(missing))
    return sorted(files.items())


def build(setup_path, version, api, output):
    if not re.fullmatch(r"\d{1,5}\.\d{1,5}\.\d{1,5}", version):
        raise ValueError("version must be X.Y.Z")
    with open(setup_path, "rb") as handle:
        files = plugin_files(read_payload(handle.read()))
    def entry(relative, data):
        return {"path": PLUGIN_FOLDER + "/" + relative, "size": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    shipped = [(relative, data) for relative, data in files if not is_carried(relative)]
    carried = [(relative, data) for relative, data in files if is_carried(relative)]
    manifest = {
        "schema": SCHEMA,
        "component": "core-plugin",
        "version": version,
        "agentApi": api,
        "files": [entry(relative, data) for relative, data in shipped],
        "carried": [entry(relative, data) for relative, data in carried],
    }
    os.makedirs(output, exist_ok=True)
    name = "core-plugin-%s.zip" % version
    path = os.path.join(output, name)
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        def add(entry, data):
            info = zipfile.ZipInfo(entry, FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, data)
        add("component.json", json.dumps(manifest, indent=2).encode("utf-8"))
        for relative, data in shipped:
            add(PLUGIN_FOLDER + "/" + relative, data)
    with open(path, "rb") as handle:
        digest = hashlib.sha256(handle.read()).hexdigest()
    with open(path + ".sha256", "w", encoding="ascii", newline="\n") as handle:
        handle.write("%s  %s\n" % (digest, name))
    return path, digest, len(shipped), len(carried)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--setup", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--component-source", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args(argv)
    try:
        path, digest, count, carried = build(args.setup, args.version, agent_api(args.component_source), args.output)
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        print("package_core_plugin: " + str(error), file=sys.stderr)
        return 1
    print("%s: %d files, %d carried from the installed payload, %d bytes, sha256 %s" % (path, count, carried, os.path.getsize(path), digest))
    return 0


if __name__ == "__main__":
    sys.exit(main())
