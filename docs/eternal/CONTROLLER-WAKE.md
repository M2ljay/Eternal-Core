# Wake the PC with a controller (3.4.10)

Vonn: "Waking with the controller does not work ... It's the Steam Controller but all of my controllers should be able
to wake the system if possible." The agent log showed Steam's *SuspendPC* sleep at 05:26 and a resume at 14:50 that
came from something else.

Core now turns on Windows' wake permission for every controller path it can, keeps it on, and says plainly when the PC
itself is what stops a controller from waking it.

## What the user sees

- **Settings > Controller** (the Dashboard, Quick Access's tour and Steam Settings' Controller page draw the same body):
  **Wake the PC with a controller**, on by default. Its line under the switch is the status:
  *On · 2 devices can wake the PC*, *Checking…*, or the plain reason it can't:
  - *Bluetooth controllers can't wake this PC from sleep; a USB receiver can*
  - *Turn on USB wake in the PC's BIOS* (S3 PC, and Windows offers wake for none of the connected controllers' USB devices)
  - *This PC uses Modern Standby: Windows decides what wakes it*
  - *Wake is off for a connected controller. Try again.* / *Core couldn't turn wake on. Try again.* (with **Try again**)
  - *No controller receiver or USB controller connected*, *Core needs its one-time permission first (Health: Windows
    updates)*, *Arrives with Core's next update* (an unsigned build, see below), *This PC has no sleep to wake from*.
  Off: the line explains what the switch does, and Core turns off again only what it turned on.
- **Health > Controller wake** (no row while the setting is off): green when armed, amber for information (Bluetooth
  only, Modern Standby, checking), crimson with a fix when a connected controller can't wake the PC:
  - *Wake is off for a connected controller*: **Try again** (`controller-wake-arm`, runs the helper now).
  - *Turn on USB wake in the PC's BIOS*: the step *Turn on USB wake in the PC's BIOS (Resume by USB device or USB wake
    from S3) and turn off ErP; Core arms the receiver after that.*
  Its details list each way a controller can wake the PC (*Steam Controller Puck (receiver): can wake the PC*,
  *Xbox Wireless Adapter (receiver): Windows offers no wake for it*), the Bluetooth note, on an S3 PC the one BIOS check
  Core can't make for you, and *Last woke from: <the source Windows logged>*.
- 12 languages (`WAKE_WORDS` in `src/healthReport.ts`).

## What Vonn should check once, if the controller still doesn't wake the PC

Core cannot read or change firmware settings. If Health says *can wake the PC* for the Puck and pressing the
controller still doesn't wake it (Health's *Last woke from* then names the power button or something else), the
motherboard is cutting the USB port's power or wake signal in sleep. In the BIOS (names vary by vendor):

1. **USB wake on**: *Resume by USB Device* / *Wake Up Event: USB* / *USB Wake from S3* / *USB BT Remote Wakeup*
   (AMD CBS > Chipset > USB Configuration on some ASRock boards) / *Power On By USB*.
2. **ErP / EuP / Deep Sleep off**: with ErP on, many boards cut USB standby power, and a receiver with no power can't
   see the controller.
3. Plug the receiver (Puck) into a **rear motherboard USB port**, not a hub or front-panel port, if it still doesn't work.

When Health says *Turn on USB wake in the PC's BIOS*, Windows already reports that it can't let any of them wake the
PC: do steps 1 and 2, then press **Try again** (or wait; Core re-checks).

## Research (what this relies on)

Sleep state. `SYSTEM_POWER_CAPABILITIES` (what `powercfg /a` reads) says whether the OS supports S3 (`SystemS3`) and
whether the PC uses the S0 low-power idle model, Modern Standby (`AoAc`) ([Microsoft: SYSTEM_POWER_CAPABILITIES](https://learn.microsoft.com/windows/win32/api/winnt/ns-winnt-system_power_capabilities)).
Modern Standby systems do not support S3 ([Microsoft: Bluetooth power management for Modern Standby](https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/bluetooth-power-management-for-modern-standby-platforms)).
Core reads it with `GetPwrCapabilities` (no rights needed) and words the status by it.

The switch Core turns. Device Manager's *Allow this device to wake the computer* is the driver's
`GUID_POWER_DEVICE_WAKE_ENABLE` WMI block; with it on the driver sends `IRP_MN_WAIT_WAKE`. It "generally does not impact
the device's ability to wake the system from modern standby but rather low power system states (Sx, where x > 0)"
([Microsoft: WMI and the Power Management tab](https://learn.microsoft.com/en-au/windows-hardware/drivers/kernel/wmi-and-the-power-management-tab)).
`powercfg -devicequery wake_programmable` lists the devices that offer it and `-deviceenablewake` turns it on by
friendly name ([Microsoft: Powercfg command-line options](https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-vista/cc748940(v=ws.10))).
Friendly names repeat ("USB Input Device", "USB Composite Device"), so the helper uses the same block by instance ID
(WMI `root\wmi` `MSPower_DeviceWakeEnable`, `InstanceName` = instance ID + `_0`). The note on the same page about
*Allow the computer to turn off this device* (`GUID_POWER_DEVICE_ENABLE`): Microsoft recommends users not change it on
Modern Standby systems, and nothing says it blocks wake, so Core leaves it and USB selective suspend alone.

Hubs. "If a USB leaf device on the bus is armed for wake, the USB stack will also arm the USB host controller for
wake, but it will not necessarily arm any of the USB hubs upstream of the device. The USB hub driver arms a hub for
remote wake-up only if the USB stack is configured to wake up the system on attach and detach (plug/unplug) events"
([Microsoft: Remote wakeup of USB devices](https://learn.microsoft.com/en-us/Windows-hardware/drivers/usbcon/remote-wakeup-of-usb-devices));
the parent bus drivers arm themselves along the wait/wake path ([Microsoft: the path of wait/wake IRPs](https://learn.microsoft.com/en-my/windows-hardware/drivers/kernel/understanding-the-path-of-wait-wake-irps-through-a-device-tree)).
So **Core arms the controller's and receiver's own USB nodes and never a hub**: arming a hub would make plugging or
unplugging anything wake the PC. (The brief asked for the parent hubs too; this is the documented reason not to.)

Bluetooth. Windows supports Bluetooth keyboards and mice waking the PC from S3/S4 only when "the Bluetooth module must
be self-powered and must have enough power to wake the computer"; a radio without a Power Management tab "might
support wake, but it is unlikely" ([Microsoft: Bluetooth FAQ](https://learn.microsoft.com/en-us/windows-hardware/drivers/bluetooth/bluetooth-faq)).
Remote wake from Sx/D2 is optional for the radio ([Microsoft: Bluetooth power transitions](https://learn.microsoft.com/en-us/windows-hardware/drivers/bluetooth/bluetooth-core-driver-layer-and-supported-power-transitions)).
On Modern Standby, paired Bluetooth HID devices may wake the PC through the radio armed in D2 (same Modern Standby page
above; [Microsoft: wake sources](https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/modern-standby-wake-sources)).
In practice an Xbox controller over a motherboard's Intel Bluetooth could not wake a Windows 11 S3 PC, the option
greyed out ([Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/4030464/allow-xbox-controller-integrated-bluetooth-to-wake)).
Core arms the radio when Windows offers wake for it (only the Power Management switch; it does not write the OEM
registry values the FAQ lists) and otherwise says *Bluetooth controllers can't wake this PC from sleep; a USB receiver can*.

Steam Controller (2026). Its puck is both a 2.4 GHz receiver and a charging stand ([heise](https://heise.de/-11076590)).
Linux lists the Puck as `28de:1304` and the controller over USB as `28de:1302`, and the Puck woke a sleeping PC once its
wake setting was enabled ([Bazzite #4873](https://github.com/ublue-os/bazzite/issues/4873)). On another PC the Puck
could not wake it from S3 because the port had no power in standby ([Arch forum](https://bbs.archlinux.org/viewtopic.php?id=314798)),
and on an ASRock board wake needed *USB BT Remote Wakeup* in the BIOS ([Level1Techs](https://forum.level1techs.com/t/console-like-resume-on-custom-steam-machine/253466)).
Valve documents nothing about wake. The original Steam Controller's receiver is `28DE:1142` (wired `28DE:1102`).

Other receivers. Xbox Wireless Adapter for Windows `045E:02E6` / `045E:02FE`, Xbox 360 receiver `045E:0719`, Sony's
DualShock 4 USB Wireless Adaptor `054C:0BA0`; Sony, 8BitDo and Nintendo by vendor ID (`054C`, `2DC8`, `057E`). Whether
a receiver can wake the PC depends on its firmware: a Q&A answer says older Xbox wireless dongle firmware had wake and
newer firmware does not (unconfirmed; [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/4030464/allow-xbox-controller-integrated-bluetooth-to-wake)).
Core can only arm what Windows offers; Health shows *Windows offers no wake for it* for the rest. 8BitDo's manuals say
nothing about wake ([8BitDo](https://manual.8bitdo.com/ultimate-3-mode-controller-xbox/ultimate-3-mode-windows-24g.html)).

Firmware. Board makers document *ErP Ready* (disable it) and *Resume By USB Device* (enable it) for USB power and wake
in sleep ([MSI](https://www.msi.com/support/technical_details/MB_BIOS_Sleep_Hibernate)); ASUS describes ErP as cutting USB
standby power ([ASUS](https://rog.asus.com/support/faq/1042220/)). Software can't change these, and Windows can't report
ErP. What Windows can report: whether a device offers wake at all (on an S3 PC, none of the controllers' USB devices
offering it points at the BIOS), and the last wake source (`Microsoft-Windows-Power-Troubleshooter` event 1).

## How it works

| Step | Where | What |
| --- | --- | --- |
| Device tree | `ControllerWake.Windows.cs` (`WindowsDeviceTree`, SetupAPI + CfgMgr32, no rights, opens no device) | Every present device: instance ID, parent, hardware and compatible IDs, class, service, name |
| Choose | `ControllerWakePlanner.Plan` (pure) | Each game controller (HID gamepad/joystick/multi-axis collection, XInput `IG_`, Valve controller IDs, Xbox drivers `xusb22`/`xboxgip`/`dc1-controller`) is walked up the tree: Bluetooth → the radio; USB → its USB nodes up to (not including) the first hub; nothing physical above it (Steam's virtual pad) → nothing. Receivers and USB controllers known by VID:PID are added even with no controller connected (a sleeping pad's receiver). Microsoft's vendor ID counts only by Xbox product IDs or drivers (not mice and keyboards), Valve's only by controller IDs (not VR hardware). At most 64 devices; one *path* per receiver or controller |
| Arm | helper job `controller-wake` (SYSTEM, `\Core\Windows updates`) | Request `{op, nonce, mode: arm|disarm, devices: [USB instance IDs]}`. The script takes only `USB\` IDs (letters, digits, `&_.#{}\-`), at most 64; changes only devices in `MSPower_DeviceWakeEnable` (wake-programmable); arm leaves a device already on alone (idempotent); disarm turns off only devices Core turned on itself (`core` list). It reads every state back and writes `%ProgramData%\Core\WindowsUpdates\controller-wake.json` (users read): `devices` (id, programmable, armed, core, error), `core`, `programmable` (count on the PC), `lastWake`, `lastWakeAt`. It never writes `last-job.json` (the Windows updates card keeps its result) and lifts nothing |
| When | `MarkIIIHost.ControllerWake.cs` (`ControllerWakePolicy.Due`) | 90 s after the agent starts; a new controller or receiver (device arrival: a candidate not in the record, checked every minute, at most every 2 minutes); 60 s after a resume; 2 minutes after any Windows updates job (driver updates reset the setting); every 6 hours; the setting changed; **Try again**. Never during a game, never beside a Windows updates job or check. Helper runs are serialized (`WuHelperRunner`'s gate) so they never overwrite each other's request |
| Status | `ControllerWakePolicy.Evaluate` (pure) | off, no sleep, permission, helper outdated, nothing connected, checking/failed, not armed (fix), BIOS (S3, none offered), Modern Standby (none offered), armed, Bluetooth only |
| Show | `GET /controller/wake`, `POST /controller/wake?on=1\|0`, `POST /controller/wake/arm`; relays `core_controller_wake`, `core_controller_wake_set`, `core_controller_wake_arm`; Health row `controller-wake`, action `controller-wake-arm` | `src/ControllerWakeSetting.tsx`, words and view in `src/healthReport.ts` |
| Setting | `%APPDATA%\GamingMode\controller-wake.json` `{"enabled": false}` | Absent means on |

`agent.log` gets one line when the result changes: *Controller wake (arm, asked): armed; armed 2 of 3: Steam Controller
Puck (receiver): can wake; Xbox Wireless Adapter (receiver): Windows offers no wake; ...; sleep s3; last wake source:
Device -USB Composite Device.*

### The helper (version 7) and its self-update

The job is in helper script 7 (`WindowsUpdateHelper.Version`, `$Version`). Per [WINDOWS-UPDATES.md](WINDOWS-UPDATES.md)
"The helper updates itself", a task from version 4 on runs the signed script of the installed Core release, so a signed
release brings 7 with no desktop step. The script inside the task was at Task Scheduler's argument budget (about
29.2k of the 30k the tests allow), so the job sits between `#core-helper-signed-only` markers: the signed script carries
it, and the task's own compressed copy (`WindowsUpdateHelper.Compact`) carries one line instead,
`if ($op -eq 'controller-wake') { Fail 'signed-only' }`. Only an unsigned build (no signed offer) or a task older than
4 answers that, and Core shows *Arrives with Core's next update*. A helper before 7 refuses the unknown op as
`bad-request`; Core reads that the same way. Nothing else in the self-update scheme changed: same key, same payload
format, same loader, same anti-replay floor.

## Tests

`Source/ControllerWake.Tests` (Linux, 45 checks): a realistic tree (Puck with its interface under a hub, Xbox adapter,
wired Xbox pad, DualSense over Intel Bluetooth, Steam's virtual pad, a keyboard, a Microsoft mouse, a Valve Index):
the candidates, hubs never armed, roles, paths, the receiver with its controller off, Sony/Nintendo/8BitDo by vendor, a
parent loop, the request's ID filter and limits, the record (including PowerShell's one-element array), sleep
capabilities from the buffer, every status, and when to ask. `WindowsUpdates.Tests`: script 7's job (arm/disarm, USB IDs
only, wake-programmable only, disarm only Core's, no `last-job.json`, nothing lifted), the signed-only section kept out
of the task's copy and present in the signed payload, the argument budget. `CoreHealth.Tests`: the row's fixes.
`tests/controllerWake.test.mjs`: status lines, details, the Health row and its translated button, 12 languages, the
wiring in Settings and main.py.

## TV checks (Windows only)

1. After installing a signed release: within two minutes `agent.log` has a *Controller wake (arm, ...)* line and
   `%ProgramData%\Core\WindowsUpdates\status.json` reports `helper` 7. No window, console or prompt appears.
2. Settings > Controller shows *Wake the PC with a controller* on, with *On · N devices can wake the PC*. Health shows
   *Controller wake* with the Puck as *can wake the PC*. Device Manager (for the check only) > the Puck's *USB Input
   Device* (and its *USB Composite Device*, where it has the tab) > Power Management: *Allow this device to wake the
   computer* is ticked.
   `powercfg -devicequery wake_armed` lists them; no USB hub is in that list because of Core.
3. Sleep from Steam (Power > Sleep); press the Steam Controller's Steam button: the PC wakes. Health's *Last woke from*
   names the USB device. If it doesn't wake: Health's *Last woke from* names what did wake it; do the BIOS check above
   once, then try again.
4. Repeat 3 with each other controller: Xbox (wired, and through its adapter if present), DualSense on a cable, any
   8BitDo receiver. A receiver Windows offers no wake for shows *Windows offers no wake for it*.
5. A controller over Bluetooth only: the status says *Bluetooth controllers can't wake this PC from sleep; a USB
   receiver can* (or, if the radio offers wake, it is counted).
6. Unplug the Puck and plug it into another port: within about three minutes it is armed again (`agent.log`).
7. Turn the setting off: the devices Core armed are no longer ticked in Device Manager (devices that were ticked before
   Core stay ticked); Health's row goes away. On again: armed again.
8. After a Windows updates job that installs a driver: about two minutes later `agent.log` shows a new arm line.
9. Start a game, plug in a receiver: nothing runs until the game ends.
10. `powercfg /a` on Vonn's PC: note whether it says *Standby (S3)* or *Standby (S0 Low Power Idle)*; Health's details
    word the BIOS hint only for S3.
