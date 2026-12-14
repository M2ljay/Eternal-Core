# Playhub control center

The integrated Quick Settings code is copyright its original contributors and
distributed under MIT. Its runtime, dependencies, notices and license texts are
preserved in `quick_settings/`. RyzenAdj attribution and historical license
materials are retained, but its DLL is excluded from the current runtime payload.

Panel de Control by Hooandee was studied for handheld controls, firmware
capability selection, power transactions and panel organization. Its GPL-3.0-only source, compiled
frontend, assets and Linux hardware backends are not included in Playhub.

Handheld Companion was studied as an architectural reference for capability
detection, profile ownership and device-specific controls. Its CC BY-NC-SA 4.0
code and separately licensed controller/driver components are not included.
Playhub does not install its virtual controller, HidHide or hardware drivers.

The new panel navigation and preference handling are original Playhub code.
Tabler icons are supplied through the existing react-icons dependency; the
existing Tabler attribution and license remain applicable.

The experimental MSI Claw 8 EX AI+ CG3EM firmware adapter is an independent
implementation of the ACPI-WMI protocol documented and measured by
Stev3FrencH/ClawConfigurator (MIT), revision
`fdb2e3acfbafe94a584425f1185a616d0e329c42`. Its notice is preserved in
`rgb/LICENSE-ClawConfigurator.txt`. The adapter uses Windows' existing WMI
provider and includes no MSI binaries, third-party kernel driver or firmware.
Hardware references: https://github.com/Stev3FrencH/ClawConfigurator/blob/fdb2e3acfbafe94a584425f1185a616d0e329c42/docs/hardware-notes.md

ASUS Ally preset commands independently implement the public ASUS ACPI-WMI
interface. The `AsusAtkWmi_WMNB` method names and command acknowledgement were
checked against seerge/g-helper, `app/AsusACPI.cs` revision
`0bda6b55317f67c0ad68f3b5366a0e12a9096c53` (GPL-3.0). No G-Helper code or binary
is included. Commands use the device's existing Windows firmware provider;
Playhub does not claim that its acknowledgement measures the active BIOS mode.

The read-only Ally fan sensor uses the same documented DSTS interface. Fan
endpoint identifiers and units were checked against `app/AsusACPI.cs` (GetFan)
and `app/HardwareControl.cs` (ReadSensorsOverlay) at the same G-Helper revision.
This is an independent implementation, not a distribution of G-Helper code.
No battery charge-limit readback is claimed or synthesized from saved settings.

Independent CPU/GPU temperature reads use the separate ASUS endpoints
documented by the same G-Helper revision. Experimental RC73XA sustained/boost
limit transactions were checked against the ASUS protocol reference in
Hooandee/panel-de-control at `ea141c754373629e82471c4d9f54767e40da6da5`.
No source from those projects, ASUS driver or firmware is distributed.
Readback refers to firmware settings, not measured package power.

The experimental OneX type-2 fan adapter independently implements protocol
facts documented by hanxiao1982/steamos-onexplayer at
`69f31be384f11029fe7762ef4c19837637889fbf`, in
`Documentation/wmi/devices/oxp-wmi.rst`, `docs/ec/oxp-wmi.md` and
`docs/ec/onexconsole-dmi-ec-profiles.md`. That project's Linux driver is
GPL-2.0-or-later; its driver code and documentation prose are not included.
Playhub uses the existing Windows firmware provider for fan mode/duty and
independent tachometer/CPU temperature reads. No OneXConsole binary,
Handheld Companion implementation, EC driver or firmware is included.

The experimental Lenovo Go S / Go 2 adapter independently implements the
Other-Mode, capability-data and GameZone WMI protocol facts in Linux revision
`7e1392a42ea288d70a266f6553fe06f57f8647ea`, under
`drivers/platform/x86/lenovo/` and `Documentation/wmi/devices/`.
The Windows MOF/ACPI interface was cross-checked with hhd-dev/hwinfo at
`d9508123bee46ae3a59dc24826030ef51ea95058`; machine identities were checked
against Lenovo PSREF. No kernel implementation, ACPI table, firmware or Lenovo
binary is distributed. Limits and capability bounds come from the machine's
existing Windows firmware provider; they are settings, not measured package
power. Support is experimental and limited to the documented machine identities.

The experimental AYANEO 3 controller adapter adapts the HID wire format and
colour handling from Rayekkk/Ayaneo3Companion at
`bed273c04ccf1c9bfd31caf1ecc4c4c6b20e23c7`. Its BSD-3-Clause license and
attribution are preserved in `quick_settings/licenses/AYANEO3-BSD-3-Clause.txt`
and `AYANEO3-NOTICE.txt`. It configures RGB lighting and vibration intensity
through the existing vendor collection. No gamepad report, driver, firmware or
AYASpace binary is distributed.

## Accade oggi editorial imagery

Bundled editorial images retain their original rights. Per-image source pages, subjects, providers and attribution are recorded in `quick_settings/history_images.json`. Screenshots and covers belong to their respective game publishers and rights holders; IGDB and NFS-Planet are source providers, not copyright owners. Commons portraits retain the attribution and license URLs in that manifest. Editorial text is original Playhub copy, not a Wikipedia extract.

The Shortcuts settings renderer, styles, translations and icon catalog are now
integrated in Playhub Decky, Copyright (C) 2026 LoZazaMastro, GPL-3.0-only.
The complete license is included in LICENSE-Shortcuts. Source is maintained in
src/QamShortcutsView.tsx and src/qamIcons.ts. Tabler icon artwork is MIT; its
original copyright and license notice are preserved in src/qamIcons.ts.

## Steam main-menu integration

Core's Steam menu entries use the shared Steam menu registry from All Access. Its
BSD-3-Clause copyright and license terms are included in
`third-party/steam-menu/LICENSE`.

## GPD V1 controller settings

The optional GPD Win4 / Mini 2024 integration uses protocol facts from
OpenWinControls/libOpenWinControls 63fd9062a41003c2e766f556d058d7ad707fc062
and OpenWinControlsCLI b4b191bc3b1f12e97e34745f8a495343b06ebd0a.
Copyright (C) 2026 kylon. These sources and the corresponding GPD adapter are
GPL-3.0-or-later; the license is included as quick_settings/licenses/GPD-GPL-3.0.txt.
Adapter source is distributed as quick_settings/gpd_v1_controller.py and
quick_settings/gpd_v1_windows_hid.py. No HandheldCompanion code, kernel driver,
HIDAPI binary or GPD vendor executable is distributed by this integration.

## VaporType (swipe typing)

Swipe typing on Steam's keyboard (Quick Access > Core > Swipe typing) is adapted from VaporType 0.3.2
(https://github.com/dmitrii-galantsev/VaporType, commit 53b499c6351d821ab2a3cd3f857387540e70fb4c).
Copyright (c) 2026 VaporType contributors. MIT License; the full license, with its word-data notices, is
included as dist/keyboard/LICENSE. The keyboard runtime under dist/keyboard/ is VaporType's, with one hook added
to patch.js (dist/keyboard/CORE-CHANGES.md); src/swipeTyping.ts is adapted from its loader; its self-update
is not included. Word data (dist/keyboard/swipe/words.js and lm.js) is CC BY-SA 4.0 (wordfreq data by Robyn
Speer, with the SCOWL notices); attribution and sources in dist/keyboard/swipe/DATA-LICENSES.md and
dist/keyboard/swipe/SCOWL-COPYRIGHT.txt. The data was not changed by Core.

## Playhub Notifications (Core's notifications)

Core's notifications (`src/coreNotify.ts`, `src/coreNotifyTypes.ts`, `quick_settings/core_notifications.py`,
`quick_settings/helper/core_toast.ps1`, `quick_settings/helper/core_volume_overlay.ps1`,
`quick_settings/helper/CoreVolumeEvents.cs`) are folded in from Playhub Notifications 1.3.1
(https://github.com/LoZazaMastro/Playhub-Notifications). Kept: Steam toast interception at
`NotificationStore.BShowToast`/`ChooseSound`, the category classification and text extraction, the WPF toast window
and the volume monitor. Not carried: the seven platform themes, their brand marks and their sound files.

    MIT License

    Copyright (c) 2026 LoZazaMastro

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

Playhub Notifications adapted portions of its notification lifecycle from the MIT-licensed "Achievements" project by
JokerVerse; that notice travels with the code derived from it:

    MIT License

    Copyright (c) 2025 JokerVerse

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

## Launch Curtain (Core's launch screen)

Core's launch screen (`src/coreLaunchScreen.ts`, `quick_settings/core_launch_screen.py`) replaces Launch Curtain 3.0.0
(https://github.com/LoZazaMastro/Launch-Curtain). Kept: Steam's GameAction steps as the launch information (its task
map), the close on B from any controller, the fail-open watchdog and the settings it carries over. Not carried: the
Classic desktop overlay, Soundbites, per-game artwork editing and its asset downloaders (PlayStation Store, iiDB,
IGDB, AlphaCoders, SteamGridDB); no iiSU/iiDB or SteamGridDB content is included.

    MIT License

    Copyright (c) 2026 Andrea Sgarro (ZazaMastro)

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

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
