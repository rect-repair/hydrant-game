# 消火栓 consensus game

Two-player hydrant quiz hidden in a fake 消火栓 cabinet. One player walks a hose left/right to pick an answer; the other turns a valve to confirm. Nothing locks in until both agree.

![Inside the box](model/pictures/front_door_open.png)

- **Design doc:** [docs/design.md](docs/design.md)
- **Mechanics / CAD:** [model/](model/): parts list in [model/PARTS.md](model/PARTS.md), STEP assemblies, DXF sheets for cutting, labelled pictures
- **下位机串口协议 / USB serial protocol** · [Arduino → Raspberry Pi](docs/serial-protocol.md) · [网页调试台 / Test bench](bench/README.md)
- **Arduino Uno:** [硬件测试与接线 / Bench guide](hardware/README.md) · [hydrant.ino](firmware/hydrant/hydrant.ino). Starts in arcade joystick mode (D4/D5). Switch to A0 for the hose potentiometer.
- **2026-12-31 · 树莓派联调** · [调试台与实测记录](bench/README.md) · [离线游戏 Hydrant-BOOT.html](bench/Hydrant-BOOT.html)。树莓派 3B 通过 USB 串口连接 ESP32-S3，电位计控制位置，长按 BOOT 约 1 秒临时代替编码器转三圈确认。
- **Software:** [Laptop simulator on main](https://github.com/rect-repair/hydrant-game/tree/main/app) · For the temporary S3 test on this branch, download the standalone HTML above.

Sizes marked * in `model/PARTS.md` are catalogue estimates. Measure the real parts before ordering cut sheets.

## Electronics

One supply (the Pi 4's USB-C) powers everything. The Arduino Uno reads the valve encoder and hose pot and sends them to the Pi over USB. Details in [docs/design.md § Electronics](docs/design.md#3-electronics).

![Electronics schematic](docs/electronics.svg)
