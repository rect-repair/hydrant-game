# Hydrant consensus game

A two-player gallery piece inside a fire hydrant box. The screen asks a question. The far player swings a 5 m hose left or right to choose. The near player turns the valve wheel to confirm. Both have to agree.

## Read first
1. `docs/design.md`: the game, software brief, serial format, sensor conversion and milestones.
2. `model/PARTS.md`: made parts, bought parts, movement range and wiring.
3. `model/pictures/mechanism.png` and `model/pictures/section.png`: labelled views of the mechanism.
4. `docs/agent-workflow.md`: how to work here: coordination, testing, the Pi kiosk and deploy, current status.

## Start here
Build milestone 1 in `docs/design.md`, the laptop simulator, then stop for a playtest. It needs no hardware.
Items marked **[proposal]** aren't decided yet: keep them easy to change.

## Hardware target
- Raspberry Pi 4 Model B, 7 inch DSI display, USB webcam or Pi camera module (not decided), USB speaker
- Software: plain HTML/CSS/JS in `app/`, no build step, no npm. See `docs/design.md` § Setup
- Arduino Uno over USB serial (also powered by that cable; no separate supply)
- Hose angle: WDD35D4 5K potentiometer on A0
- Valve: E38S6G5 incremental encoder on pins 2 and 3, endless rotation

## Folders
- `model/assembly/`: whole box as STEP, hose stored and hose out
- `model/parts-step/`: each made part
- `model/sheets-dxf/`: flat sheets to send for cutting
- `model/partdown-source/`: source of the CAD model, only useful in Claude's 3D Builds. Edit the STEP or DXF files instead.

Sizes marked * in `model/PARTS.md` are estimates. Don't treat them as measured.
