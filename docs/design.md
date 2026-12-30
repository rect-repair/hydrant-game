# 消火栓 consensus game (working title): two-player hydrant quiz

A street arcade hidden in a fake 消火栓 cabinet. The screen asks a question. One player walks a long hose left or right to choose an answer. The other turns a valve at the cabinet to confirm it. Nothing is locked in until both agree.

**Build first:** a laptop version playable with mouse and keyboard, no hardware.

**[proposal]** marks a detail suggested in this file that the team hasn't decided. Everything else in section 1 is the agreed direction.

## 1. The game

### Players

| | Near player | Far player |
|---|---|---|
| Where | In front of the screen | Out on the hose, far from the screen |
| Control | Valve | Hose |
| Does | Confirms by turning | Moves left or right to select |

### One question

1. The screen shows a question.
2. The far player moves with the hose. The marker on screen follows.
   - **Binary:** left half or right half.
   - **Spectrum:** any position between two ends.
3. The near player turns the valve to confirm. Some questions take one turn, others several.
4. The answer locks and the next question appears.

### How consensus works [proposal]

- Turning clockwise fills a ring around the marker. A full ring locks the answer.
- If the far player leaves the chosen area while the valve is turning, the ring drains.
- Turning anticlockwise also drains it, so either player can back out.
- No timer. Holding out is allowed, and arguing is the game.
- Bigger questions need more turns. A serious one might take five.
- The text can be too small to read from the hose, so the near player has to read it aloud. They can also misreport it.

### A full session [proposal]

1. **Idle:** the screen is dark or very quiet. It looks like a hydrant.
2. **Someone turns the valve:** screen wakes, asks for two players.
3. **Photo:** both stand at the cabinet, before the hose goes out. The valve is the shutter: one turn takes the picture, so nobody is photographed without doing something.
4. **Questions:** about 7, starting easy and becoming harder to agree on.
5. **Result:** the photo with their joint answers.
6. **Reset:** after 30 seconds without input.

## 2. Software brief for Claude Code

### Setup

- **Raspberry Pi 4** runs a local Node server and Chromium in kiosk mode.
- **Arduino Leonardo** reads the sensors and sends them to the Pi over USB.
- Node reads the serial port and passes input to the browser by WebSocket. It also stores photos.
- **Frontend:** Vite, TypeScript, plain DOM/Canvas. No game engine. Runs offline.

### Input

```ts
interface HydrantInput {
  select: number;     // -1 = far left, 0 = centre, 1 = far right (near player's view)
  turns: number;      // running total of valve turns, clockwise positive
  connected: boolean;
}
```

The game uses only the *change* in `turns`, never its absolute value, because the encoder restarts from zero at power-on.

Simulator: mouse left/right is the hose, scroll wheel is the valve.

### Serial messages

115200 baud, about 50 per second:

```json
{"ang":512,"cnt":1840}
```

`ang` is the raw 0-1023 reading. `cnt` is the raw encoder count. Convert both on the Pi, using saved calibration (left, centre, right, counts per turn), so the Arduino never needs reflashing on site.

### Question format

```json
{
  "id": "q01",
  "type": "binary",
  "text": { "zh": "…", "en": "…" },
  "left": { "zh": "…", "en": "…" },
  "right": { "zh": "…", "en": "…" },
  "turns": 1
}
```

`type` is `binary` or `spectrum`. Keep questions in one JSON file so they can be edited without touching code.

### Starting values to tune

| Setting | Start with |
|---|---|
| Dead zone in the middle (binary) | ±0.15 |
| Allowed drift while confirming (spectrum) | ±0.1 |
| Drain speed when they disagree | 1 turn per second |
| Smoothing on `select` | about 150 ms |

### Milestones

1. **Consensus test:** simulator, three placeholder questions, ring fill and drain. *Done when two people can play and disagree on one laptop.*
2. **Full session:** idle, photo, questions, result, reset.
3. **Hardware:** Arduino input, calibration screen. *Done when unplugging and reconnecting USB recovers by itself.*
4. **Kiosk:** Pi starts straight into the game. *Done when it runs a day unattended and survives losing power.*

Stop after milestone 1 and playtest.

### Photos

- Use a USB webcam. It works directly in Chromium, unlike the Pi's ribbon-cable cameras, which need extra setup.
- Say clearly on screen that a photo is about to be taken and what happens to it. Offer "skip".
- Never take pictures while idle: a hidden camera in fake safety equipment is a real problem.
- Delete at reset by default. Saving, printing or displaying photos needs a separate yes.

## 3. Electronics

| Input | Part | Connects to |
|---|---|---|
| Valve | Incremental encoder, 6 mm shaft, NPN, 5-24 V (E38S6G5 or LPD3806) | A → pin 2, B → pin 3, each with 4.7 kΩ to 5 V |
| Hose left/right | WDD35D4 5K potentiometer | Pin 1 → 5 V, pin 2 → A0, pin 3 → GND (check with a multimeter) |

**The load cell is no longer needed.** The game only uses left and right. It could come back later as a "tug to disagree".

**Screen:** the 7 inch DSI display, with the 7 inch HDMI one as a backup. The DSI ribbon is short and delicate, so mount the Pi directly behind the screen. If the Pi has to sit elsewhere in the box, use the HDMI display. At 7 inches only the near player can read it, which suits the game.

### Everything inside the box

| Part | Mounting |
|---|---|
| 7 inch DSI display | Behind a window in the top panel |
| Raspberry Pi 4 Model B | On the back of the display, with a heatsink or small fan. Leave room beside it for the USB and USB-C plugs |
| Arduino Leonardo | Small ventilated case, near the valve |
| USB webcam | Behind a small hole in the panel, above the screen, with a visible light |
| Small speaker + amplifier | Behind a slotted area of the panel |
| Pi 4 power supply (5.1 V, 3 A, USB-C) | Low in the box, tied down, away from the valve |
| Mains inlet with fuse and switch | Enclosed. Have someone qualified wire it, and earth the metal box |
| Hose sensor cable | Enters through a rubber grommet, with slack and strain relief |

The box is metal and the door closes, so add vents low and high. Check the Pi's temperature after an hour of running with the door shut. A metal box also weakens Wi-Fi, so don't rely on it.

## 4. Mechanics

**The box we bought:** 650 mm tall × 450 mm wide × 220 mm deep (outside, from the listing), with a glazed steel-framed door. It also lists a hose with couplings, a nozzle and a size 65 hydrant valve. Everything inside has to be fabricated.

**Measure when it arrives:** inside width, height and depth, the clear door opening, and the gap between the glass and anything behind it.

### How to make it: simplest first

1. **Buy it** if it exists: bearing blocks, couplers, shafts, hex standoffs, L brackets, screws.
2. **Order it flat** if it doesn't: plywood, acrylic or aluminium sheet, cut by an online service from a DXF file.
3. **No bending and no welding.** Join flat parts with standoffs and L brackets.

- The valve and hose pivot mount on a thick plywood or aluminium shelf on standoffs, never on acrylic, which can crack under pulling.
- Clear acrylic covers the electronics and wiring, so they're visible but out of reach.
- The screen and Raspberry Pi 4 hang from the top as one piece that lifts out.
- Leave a clear route for cables down the back, with room for plugs, slack and tie-down points.

### Layout inside the box

- **Top:** a removable panel with screen, camera and speaker. Pi and Arduino behind it.
- **Bottom right:** the size 65 hydrant valve, standing upright, turned by its own black wheel.
- **Bottom left:** the coiled hose in an open cradle, with the hose pivot under it.
- **Under a false floor:** encoder, hose sensor, power supply. Needs roughly 80-100 mm of height; check with the real parts.

### Valve: the real size 65 hydrant valve, altered

As sold, it can't turn forever: its stem is a screw that moves up and down and stops when fully open or closed. So use it as a shell:

1. Take off the black wheel, unscrew the top (bonnet), and remove the stem and disc.
2. Run a plain 12 mm shaft down through the body, on two bearings or bushes. A metal shop can turn bushes to fit the holes.
3. Fix the wheel to the top of the new shaft.
4. Join the bottom of the shaft to the encoder with the 6*12 coupler, under the false floor.
5. Keep or add packing or felt around the shaft, so it still feels heavy to turn.

The wheel now turns forever and no longer rises. Leave about 40 mm of hand room around it. The altered valve is a prop and must never go back into fire service. Only alter the one bought for this.

### Hose: rests in the box, comes out to play

- Cut the hose to about 4-5 m. A full-length one is too big and heavy for this box. Laid flat, 65 mm hose is about 100 mm wide, so the coil fits the 220 mm depth.
- Coil it in an open-front cradle so it lifts straight out with one hand.
- The inner end stays joined to the pivot arm. The outer end has the nozzle or a soft handle.
- To reset, someone rolls it up and puts it back. Show this on screen at the end of a game.

### Hose pivot, inside the box

- Upright 12 mm shaft between two KFL001 bearings, one on the shelf and one on a small flat plate above it, held apart by standoffs.
- Short arm, clamped between the bearings, reaching just past the front edge so the hose clears the frame as it swings.
- WDD35D4 underneath, joined with a second 6*12 coupler.
- The arm swings from straight ahead to 45° **away from the valve**, never toward it. Otherwise the hose runs into the near player.
- Rubber-sleeved stops at both ends, and light springs that return the arm to the middle of that range.
- The listing photo shows the door hinged on the right, so the valve is on the right and the hose on the left. The door has to open to about 165° to clear the near player's knee. Check that the real hinges allow it.

### How far the far player walks

Side-to-side distance = hose length × sin(45°), because the hose only swings to one side.

| Hose | Distance |
|---|---|
| 3 m | 2.1 m |
| 4 m | 2.8 m |
| 5 m | 3.5 m |

Start with 4 m. On screen, the middle of the swing (about 22°) is the centre. Only a taut hose turns the arm, so test how the hose drags on the floor.

### Safety

- **The pull now goes into the box,** so whatever holds the box must take it. See the two setups below.
- **For testing, standing on the floor:** no bottom plate for now. Tie the back of the box to a wall or something heavy and solid before anyone pulls the hose, because the box alone may tip, especially if someone leans on the open door.
- **Later, on 天地撑:** use **two** steel poles, one each side, not one. A steady 5 kg pull is small for a well-tightened pole, but a single pole lets the box twist as the hose swings. Use it only between a solid floor and a solid ceiling (never a suspended one), add a safety cable to a fixed point, and re-check the tightness daily.
- **Breakaway:** the hose joins the arm through a link that lets go at about 5 kg of pull. Sensing direction needs very little force.
- **On a weighted stand instead, rough estimate:** 5 kg of pull at 1 m high needs about 50 N·m to resist. A 50 kg stand whose base reaches 300 mm forward of its centre of weight resists about 147 N·m. Test it with a real pull before anyone plays.
- **Trip hazard:** the hose sweeps a wide area. Mark it and keep it out of walkways.
- **Not real fire equipment:** make that obvious up close, keep it away from exits and real hydrants, and clear it with the venue.

**3D model:** "Hydrant game mechanics" on Claude has the parts, assembly steps and wiring. Its valve, screen, sensor and inside-box sizes are estimates, so measure first.

### Safety check of the 3D model (30 Dec 2026)

Not yet changed in the model. It can miss things, so have someone qualified check the design too.

1. **Power:** mains inside the box is badly solved. Suggested: keep the Pi 4's own uncut supply in a wall socket outside, and bring in only its USB-C lead. Then no mains enters the box.
2. **Tipping:** loose, the box tips with only about 2-3 kg of forward pull at the top. Always tie it back, or bolt it to a wide board reaching about 400 mm in front.
3. **Glass door:** it stands open low down in the play area. Suggested: leave it off, or swap the glass for polycarbonate.
4. **Looks real when shut:** cover the hydrant lettering and put a large 游戏装置 · 非消防设备 sign outside.

Also: test the magnet's release regularly, watch fingers near the arm's stops, and design the 天地撑 mounting separately.

## 5. Build order

1. Laptop simulator with two people.
2. Pivot clamped to a table with a rope: does left/right feel clear?
3. Valve on a board: how many turns are fun before they're annoying?
4. Altered valve, pivot, breakaway and real hose in the box, with the box firmly fixed.
5. Screen, Pi, camera and wiring.

## 6. Open questions

- Should opening the door do anything? Not planned for now. If it should later, add a reed switch.
- What are the questions about, and who writes them?
- Is there a score, or only a portrait of what they agreed on?
- Real inside dimensions of the box, once it arrives
- Does the far player get any feedback, such as a sound for left and right?
- What happens to the photos?
- Which venue, and is its ceiling solid enough for 天地撑?
- Is the door hinged on the right, as in the photo, and how far does it open?
- Is the door glass safety glass?
