#!/usr/bin/env python3
"""Render the boot's spark cue to the WAV the Gaming Mode agent embeds (Mark IV form, 3.4.6).

Usage: render_boot_spark.py <repo_root>
The cue is the master's playCue("spark") (docs/eternal/brand/gemini-boot-sequence-2026-12-04.html), sample for sample
what Web Audio plays: a sine from 1174.66 Hz rising exponentially to 1567.98 Hz over 0.12 s; its gain rises linearly from
0.0001 to 0.055 in 15 ms, then falls exponentially to 0.0001 at 0.45 s; it stops at 0.48 s. Written as 16-bit PCM mono,
48 kHz, to Source/GamingModeAgent/Assets/eternal-core-boot.wav (the name the agent's build embeds). The rest of the boot's
sound (eternal, family, ignite) is played live by Core's plugin (src/coreBootSound.ts). Standard library only.
"""
import math
import os
import struct
import sys
import wave

RATE = 48000


def gain(t):
    if t < 0.015:
        return 0.0001 + (0.055 - 0.0001) * t / 0.015
    if t < 0.45:
        return 0.055 * math.pow(0.0001 / 0.055, (t - 0.015) / (0.45 - 0.015))
    return 0.0001


def frequency(t):
    return 1174.66 * math.pow(1567.98 / 1174.66, min(t, 0.12) / 0.12)


def samples():
    phase, out = 0.0, []
    for i in range(int(0.48 * RATE)):
        t = i / RATE
        phase += 2 * math.pi * frequency(t) / RATE
        out.append(int(round(max(-1.0, min(1.0, math.sin(phase) * gain(t))) * 32767)))
    return out


def main():
    root = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
    path = os.path.join(root, "Source", "GamingModeAgent", "Assets", "eternal-core-boot.wav")
    with wave.open(path, "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(RATE)
        handle.writeframes(b"".join(struct.pack("<h", s) for s in samples()))
    print(path, os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main()
