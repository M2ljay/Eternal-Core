# Third-Party Notices

Quick Settings is distributed under the MIT License (see `LICENSE`). It also
distributes or builds upon the following third-party components.

## RyzenAdj — historical dependency (LGPL-3.0-or-later)

Copyright (c) Jiaxun Yang and the RyzenAdj contributors.
Source: https://github.com/FlyGoat/RyzenAdj

Earlier Quick Settings packages included `libryzenadj.dll` for AMD TDP control.
The current Playhub runtime excludes that binary and does not enable the legacy
RyzenAdj path. Attribution, historical source-offer information and license
materials remain in `licenses/RyzenAdj-LGPL-3.0.txt` and `licenses/GPL-3.0.txt`.

## GoTweaks — techniques and MIT source (MIT)

Copyright (c) Microsoft Corporation and the GoTweaks contributors.
Source: https://github.com/corando98/GoTweaks

Some performance/display/TDP control techniques were reimplemented from
GoTweaks' MIT-licensed source files. No GoTweaks binaries and no
VIIPER/`libviiper.dll` (GPL-3.0) code are included. See `LEGAL.md`.

## Decky Plugin Template (BSD 3-Clause)

Copyright (c) 2022-2024, Steam Deck Homebrew.
Source: https://github.com/SteamDeckHomebrew/decky-plugin-template

The plugin's build/runtime scaffolding is based on this template.

## decky-lsfg-vk (BSD 3-Clause)

Its per-game profile and lifecycle design was studied while implementing the
Windows Lossless Scaling coordinator. Linux and Vulkan implementation code is
not distributed by Quick Settings.

## Lucide Gamepad2 icon (ISC)

The Dashboard keyboard-shortcut illustration uses the Lucide Gamepad2 path,
with the stroke adjusted to match the keyboard keys.
Source: https://github.com/lucide-icons/lucide/blob/main/icons/gamepad-2.svg
Core's Voice section (Quick Access) and its "microphone muted" mark in Steam's top bar use the
Lucide Mic, MicOff and Users paths.
Sources: https://github.com/lucide-icons/lucide/blob/main/icons/mic.svg,
https://github.com/lucide-icons/lucide/blob/main/icons/mic-off.svg,
https://github.com/lucide-icons/lucide/blob/main/icons/users.svg

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

For the full reasoning on what is and is not included (and why this project
stays MIT), see `LEGAL.md`.

## Achievement Companion (console trophy and achievement parsers, Core 3.5.4)

`quick_settings/core_achievement_sources.py` ports the read-only trophy and achievement file parsers of Achievement
Companion 0.47.0 (RPCS3 TROPCONF.SFM / TROPUSR.DAT, shadPS4 trophy XML, Xenia XDBF/GPD), adapted to Windows paths.
No artwork, icon, font or native helper from Achievement Companion is included (its bundled emulator icons are
GPL-2.0 and are not used). https://github.com/parvagans/achievement-companion

BSD 3-Clause License

Copyright (c) 2026 Achievement Companion contributors
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from this
   software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
