# Gig Book Setup for Windows (prototype)

`GigBookSetup.exe` is a small per-user installer (about 65 KB). It needs no admin rights and installs no extra software.

Gig Book is a web app, so installing it means:

- an app window (Edge, or Chrome, in `--app` mode) that opens from the Start menu and, optionally, a desktop icon;
- an entry in Settings › Apps, so Gig Book can be removed like any other program.

The songs stay where they are now: in that browser's storage, and in the cloud when you are signed in. Google sign-in works because it runs in the real browser, not in an embedded web view.

## Build

Run `build.cmd`. It uses the C# compiler that comes with every Windows 10/11 (.NET Framework 4.8), so no SDK is needed.

## Switches

| Command | What it does |
|---|---|
| `GigBookSetup.exe` | opens the window with Install / Remove |
| `GigBookSetup.exe /silent` | installs without the window |
| `GigBookSetup.exe /uninstall` | removes Gig Book (Settings › Apps calls this) |
| `GigBookSetup.exe /test:<folder>` | installs into `<folder>` with a test registry key, for checking the installer |

## Before giving it to people

The exe is not signed, so Windows SmartScreen shows "Windows protected your PC / Unknown publisher" until the user clicks "More info › Run anyway".

Signing needs one of these:

- a code-signing certificate (paid, every year);
- a signing service such as Azure Artifact Signing.

The Microsoft Store does not have this problem, because the Store signs the package itself.
