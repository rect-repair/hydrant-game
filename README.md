# 消火栓 consensus game

Two-player hydrant quiz hidden in a fake 消火栓 cabinet. One player walks a hose left/right to pick an answer; the other turns a valve to confirm. Nothing locks in until both agree.

![Inside the box](model/pictures/front_door_open.png)

- **Design doc:** [docs/design.md](docs/design.md)
- **Mechanics / CAD:** [model/](model/): parts list in [model/PARTS.md](model/PARTS.md), STEP assemblies, DXF sheets for cutting, labelled pictures
- **下位机串口协议 / USB serial protocol** · [Arduino → Raspberry Pi](docs/serial-protocol.md) · [网页调试台 / Test bench](bench/README.md)
- **Arduino Uno:** [硬件测试与接线 / Bench guide](hardware/README.md) · [hydrant.ino](firmware/hydrant/hydrant.ino). Starts in arcade joystick mode (D4/D5). Switch to A0 for the hose potentiometer.
- **Software:** `app/` (coming): plain HTML/JS, no build step or installs. Double-click `app/index.html` to play on a laptop, then Pi 4 kiosk + Arduino Uno over USB

Sizes marked * in `model/PARTS.md` are catalogue estimates. Measure the real parts before ordering cut sheets.

## Electronics

One supply (the Pi 4's USB-C) powers everything. The Arduino Uno reads the valve encoder and hose pot and sends them to the Pi over USB. Details in [docs/design.md § Electronics](docs/design.md#3-electronics).

![Electronics schematic](docs/electronics.svg)
