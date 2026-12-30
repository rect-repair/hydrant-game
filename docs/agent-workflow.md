# Agent workflow

Practical notes for coding agents (Claude Code, Codex, others) working in this repo. The game and hardware are described in [design.md](design.md). This file covers how to work on them.

## 1. Orientation

Read in this order:

1. `CLAUDE.md` (same as `AGENTS.md`): one-page summary.
2. [design.md](design.md): the game, software brief, serial format, sensor conversion, milestones.
3. [../model/PARTS.md](../model/PARTS.md): parts, movement range, wiring.
4. `model/pictures/mechanism.png` and `model/pictures/section.png`: labelled views.
5. This file, then section 6 below for where things stand.

Where things live:

| Path | What |
|---|---|
| `app/` | The game: `index.html`, `game.js`, `style.css`, `questions.js` |
| `docs/design.md` | Design and software brief |
| `docs/electronics.svg` | Wiring schematic |
| `model/` | CAD: STEP assemblies, per-part STEP, DXF cut sheets, pictures |
| `model/partdown-source/` | CAD source, only useful in Claude's 3D Builds. Edit STEP or DXF instead |

Rules:

- **Simplest thing that works.** No npm, no build step, no framework, no bundler, no TypeScript. Nothing to install beyond what ships on Raspberry Pi OS. Ask the owner before adding a dependency.
- **[proposal]** in design.md marks ideas not yet agreed. Build them so they are easy to change or remove.
- Sizes marked **\*** in PARTS.md are catalogue estimates, not measurements. Don't treat them as measured.

## 2. Coordination

Several people and agents may work on this repo.

- Pull before you start, and work on a branch.
- Record decisions in `docs/design.md`, not just in chat, so the next person finds them.
- Mark undecided ideas **[proposal]** so they stay easy to change.

## 3. Develop and test

Open `app/index.html` directly in a browser (`file://`). No server.

- Use classic `<script>` tags. No ES modules, no `fetch()`, no `.json` files: browsers block these from `file://`.
- Load order matters: `questions.js` before `game.js`.

Simulator controls:

| Input | Acts as |
|---|---|
| Mouse left/right | Hose (far player) |
| Hold mouse button or Space | Valve turning clockwise |
| ArrowDown or Backspace | Valve turning anticlockwise |

Where to change things:

- **Questions:** `app/questions.js`. Chinese for now. Every text field is `{zh, en}`, so translating means filling in `en`.
- **Tunable numbers** (timers, dead zones, drain speed, smoothing): the `CONFIG` object at the top of `app/game.js`. Don't scatter magic numbers through the code.
- **Input:** the game reads one `input` object (see design.md § Input). The simulator and, later, the Arduino both write to it. Keep it that way so hardware drops in without touching game logic.

Test by playing it with two people, or with one person on mouse and keyboard. There is no test suite.

## 4. The Raspberry Pi

State as of 2026-12-31.

### Setup

- Pi 4 Model B, Raspberry Pi OS Trixie **Lite** 64-bit (no desktop).
- Hostname `hydrant`. Reach it as `hydrant.local` on the same Wi-Fi.
- User `viola`. SSH is key-only.
- First boot was configured with cloud-init files (`user-data`, `network-config`) on the SD card's boot partition.
- Installed with `apt install --no-install-recommends`: `chromium`, `cage` (minimal Wayland kiosk compositor), `fonts-noto-cjk` (Chinese text). `git` is installed but unused (see Deploy).

### Kiosk

Console autologin on tty1:

```sh
sudo raspi-config nonint do_boot_behaviour B2
```

And this block in `~/.bash_profile`:

```sh
if [ "$(tty)" = "/dev/tty1" ]; then
  exec cage -- chromium --kiosk --noerrdialogs --no-first-run --password-store=basic \
    --ozone-platform=wayland file:///home/viola/hydrant/app/index.html
fi
```

### Deploy from the Mac

The Pi has no git checkout to pull. Copy `app/` from the Mac over the local Wi-Fi, then restart the kiosk. Run it in a Mac terminal, not inside an SSH session on the Pi: there, it fails with "Permission denied (publickey)".

```sh
rsync -av --delete app/ viola@hydrant.local:~/hydrant/app/ && ssh viola@hydrant.local "sudo systemctl restart getty@tty1"
```

`scp -r app viola@hydrant.local:~/hydrant/` also works. Rebooting also restarts the kiosk.

**Don't plan around git on the Pi.** The Pi's network (in China, no VPN) blocks github.com, so `git clone` and `git pull` hang at `Trying …:443`. The rect-repair org also disables deploy keys. The repo (`rect-repair/hydrant-game`) is public, so there must be no secrets in its history. Keep it that way.

**Agent sandboxes may block the local network.** The rsync above worked from an agent after the owner approved a sandbox override. Otherwise the human runs it.

**Not on the same Wi-Fi:** the owner has Tailscale on the Mac and has reached the Pi through it: Tailscale into the Mac, then `ssh viola@hydrant.local` from there. Options for later, not set up: install Tailscale on the Pi, or let the Pi use the Mac's VPN as an HTTP proxy for git and apt.

### Wi-Fi

The game runs offline. Wi-Fi is only for SSH and deploys.

Saved networks (NetworkManager, all autoconnect): the owner's home Wi-Fi and the two Cedar networks. Passwords: ask the owner. Add another while you have SSH:

```sh
sudo nmcli connection add type wifi con-name "NAME" ifname wlan0 ssid "NAME" wifi-sec.key-mgmt wpa-psk wifi-sec.psk "PASSWORD"
```

Without SSH, at the Pi: plug in a USB keyboard, press Ctrl+Alt+F2, log in as `viola`, run `sudo nmtui`, then press Ctrl+Alt+F1 to return to the game.

### Debug

```sh
journalctl -b -t cage        # kiosk / Chromium logs for this boot
vcgencmd get_throttled       # should print throttled=0x0; anything else means voltage dipped
```

### Gotchas

- **Writing the SD card from an agent shell on macOS fails.** `sudo` has no TTY, and macOS privacy controls (TCC) block privileged access to `/dev/rdiskN` and `~/Downloads`. The human should flash it with Raspberry Pi Imager ("Use custom") or in Terminal.app.
- **Agent sandboxes may block the local network.** SSH to `hydrant.local` may need the human to run it, or a sandbox override the owner approves.
- **The Pi can't reach GitHub.** See Deploy. A hanging `git clone ~/hydrant` that fails or is cancelled deletes `~/hydrant`, including a deployed `app/`.
- **The Mac's VPN can capture the home network.** Then `ssh hydrant.local` says "Network is unreachable" (check with `route -n get 192.168.1.12`: it shows `utun…` instead of `en0`). The owner can't turn the VPN off, so pin the connection to Wi-Fi instead: add `-o ProxyCommand="python3 tools/ssh-via-wifi.py 192.168.1.12 22"` to `ssh`, or `-e 'ssh -o ProxyCommand=…'` to `rsync`. The Pi's IP may change; `ping -b en0 hydrant.local` finds it.
- **Slow internet/VPN on the Mac.** apt can be slow. Don't switch apt to China mirrors: the owner declined.

### Recreate the SD card from scratch

1. Flash Raspberry Pi OS Trixie Lite 64-bit with Raspberry Pi Imager (the human does this, see Gotchas).
2. On the `bootfs` partition, add `user-data` (hostname `hydrant`, user `viola`, SSH public key, SSH password login off) and `network-config` (Wi-Fi). Ask the owner for the Wi-Fi details and public key. Never commit these files.
3. Boot, wait a few minutes, then `ssh viola@hydrant.local`.
4. `sudo apt update && sudo apt install --no-install-recommends chromium cage fonts-noto-cjk`
5. Set autologin and add the `~/.bash_profile` block from Kiosk above.
6. Deploy `app/` from the Mac and reboot.

## 5. Secrets

Never write the Wi-Fi password, user password, private keys or filled-in `user-data`/`network-config` into the repo, the board, or commit messages. Write "ask the owner" instead. Check your diff for credentials before you finish.

## 6. Milestone status

Snapshot, 2026-12-31. May be out of date: check `git log` and the board.

| Milestone (design.md) | Status |
|---|---|
| 1. Consensus test (simulator) | In progress on branch `milestone-1-game`, not merged to `main` yet |
| 2. Full session | Not started |
| 3. Hardware (Arduino Uno input, calibration) | Not started |
| 4. Kiosk | Pi boot-to-browser done early. "Runs a day unattended, survives power loss" not yet tested |

## 7. Conventions

- Commit or push only when the owner asks.
- Commit messages: short, imperative ("Add timer to game", not "Added…").
- Docs: plain, short sentences, no filler. Link to design.md instead of repeating it.
- Update this file when the Pi setup or workflow changes.
