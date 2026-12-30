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
- Bigger questions need more turns. A serious one might take five.

### Timer and failing (decided 2026-12-31)

- Each question has a big countdown, starting at 20 seconds, in the spirit of *Queers in Love at the End of the World*.
- If the countdown runs out before they agree, the round fails, and every later question gets 5 seconds less (never under 5).
- Three failed rounds and the game is over.
- Numbers live in `CONFIG` at the top of `app/game.js`.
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

**Principle: simplest thing that works.** No build step, no npm, nothing to download beyond what ships on Raspberry Pi OS.

- **The game is plain HTML, CSS and JavaScript** in `app/`: `index.html`, `game.js`, `style.css`, `questions.js`. No framework, no bundler, no TypeScript. Canvas and DOM only. Runs offline.
- **On a laptop:** double-click `app/index.html`. Use classic `<script>` tags, not ES modules or `fetch()`, so it works from `file://` with no server.
- **On the Pi:** Chromium in kiosk mode opens the same files.
- **Arduino Uno** (we have spares) reads the sensors and sends them to the Pi over one USB cable, which also powers it. No separate Arduino power supply.
- **Reading the Uno: Web Serial first.** Chromium can read the USB serial port directly (`navigator.serial`), so no server is needed. A Chromium policy file pre-allows the Uno, so the kiosk never shows a permission prompt. Try this at milestone 3. If it misbehaves, fall back to a small Python script (Python ships with Pi OS) that reads the port and serves the page.
- An Uno restarts when the port opens, so ignore input for about 2 seconds after connecting.

### Input

```js
// What the game reads every frame, from the simulator or the Uno
const input = {
  select: 0,         // -1 = far left, 0 = centre, 1 = far right (near player's view)
  turns: 0,          // running total of valve turns, clockwise positive
  connected: true,
};
```

The game uses only the *change* in `turns`, never its absolute value, because the encoder restarts from zero at power-on.

Simulator: mouse left/right (or arrow keys) is the hose. Holding the mouse button, Space or ↑ turns the valve clockwise at 1 turn per second, and ↓ or Backspace turns it back. For two people on one laptop, one moves the mouse and the other holds Space.

### Serial messages

115200 baud, about 50 per second:

```json
{"ang":512,"cnt":1840}
```

`ang` is the raw 0-1023 reading. `cnt` is the raw encoder count. Convert both on the Pi, using saved calibration (left, centre, right, counts per turn), so the Arduino never needs reflashing on site.

### Converting the hose sensor to an angle

- The arm goes from -90° (parked, hose stored) through 0° (straight out) to +30° (right). Play uses -30° to +30°.
- The potentiometer is set to its middle at -30°, and gives about 3 counts per degree.
- Expected readings: about 334 parked, 512 at -30°, 601 straight out, 690 at +30°. If it's wired the other way round they run backwards, so always use calibrated values.
- `select = clamp((angle) / 30, -1, 1)`. Treat anything below about -45° as "hose stored" and ignore it as an answer.
- There is no return spring, so a still arm doesn't prove that someone is holding the hose.

### Question format

All questions live in `app/questions.js`, so they can be edited without touching the game code. It's a plain list, not a `.json` file, because browsers won't load JSON from `file://`:

```js
const QUESTIONS = [
  {
    id: "q01",
    type: "binary",            // or "spectrum"
    text:  { zh: "…", en: "…" },
    left:  { zh: "…", en: "…" },
    right: { zh: "…", en: "…" },
    turns: 1,
  },
];
```

### Starting values to tune

| Setting | Start with |
|---|---|
| Dead zone in the middle (binary) | ±0.15 |
| Allowed drift while confirming (spectrum) | ±0.1 |
| Drain speed when they disagree | 1 turn per second |
| Smoothing on `select` | about 150 ms |

### Milestones

1. **Consensus test:** simulator, placeholder questions (Chinese for now), ring fill and drain, countdown and three strikes. *Done when two people can play and disagree on one laptop.*
2. **Full session:** idle, photo, questions, result, reset.
3. **Hardware:** Arduino Uno input, calibration screen. *Done when unplugging and reconnecting USB recovers by itself.*
4. **Kiosk:** Pi starts straight into the game. *Done when it runs a day unattended and survives losing power.*

Stop after milestone 1 and playtest.

### Photos

- **Camera: USB webcam or Pi camera module, not decided.**
  - **USB webcam (simplest):** works directly in Chromium. The game shows a live mirror so players can frame themselves, and nothing needs installing.
  - **Pi camera module (small, neater to hide):** plugs into the Pi 4's CSI ribbon port, which is separate from the display's DSI port. Chromium can't see it directly, so a small Python helper runs `rpicam-still` and hands the photo to the page. A live mirror is harder, so players would get a countdown instead of seeing themselves. Most modules have no light, so add an LED or a clear on-screen "camera on" sign.
- Say clearly on screen that a photo is about to be taken and what happens to it. Offer "skip".
- Never take pictures while idle: a hidden camera in fake safety equipment is a real problem.
- Delete at reset by default. Saving, printing or displaying photos needs a separate yes.

## 3. Electronics

![Electronics schematic](electronics.svg)

All pins are on the Arduino Uno. Pins 2 and 3 are the Uno's two interrupt pins, so the encoder must use them.

| Input | Part | Connects to |
|---|---|---|
| Valve | Incremental encoder, 6 mm shaft, NPN, 5-24 V (E38S6G5 or LPD3806) | Red → Uno 5 V, black → GND, A → pin 2, B → pin 3, each with 4.7 kΩ to 5 V |
| Hose left/right | WDD35D4 5K potentiometer | Pin 1 → 5 V, pin 2 → A0, pin 3 → GND (check with a multimeter) |

### Power: one supply, the Pi's

Everything runs from the Pi 4's own 5.1 V 3 A USB-C supply. The Uno takes power and data through one USB-A to USB-B cable from the Pi, and the sensors take 5 V from the Uno.

| Load | About |
|---|---|
| Pi 4 | 0.6-1.0 A |
| 7 inch DSI display (from the Pi's 5 V pins) | 0.5 A |
| USB webcam or camera module | 0.2 A or less |
| USB speaker | 0.1-0.3 A, more when loud |
| Uno + encoder + potentiometer | 0.15 A |
| **Total** | **1.6-2.2 A** |

That fits in 3 A, but only with a good supply: use the official one. After an hour of running, `vcgencmd get_throttled` should print `0x0`; anything else means the voltage dipped.

Why not wire the sensors straight to the Pi's GPIO: the Pi has no analog input for the potentiometer, its pins are 3.3 V and would be damaged by 5 V, and a wiring mistake would kill the Pi instead of a spare Uno.

**The load cell is no longer needed.** The game only uses left and right. It could come back later as a "tug to disagree".

**Screen:** the 7 inch DSI display, with the 7 inch HDMI one as a backup. The DSI ribbon is short and delicate, so mount the Pi directly behind the screen. If the Pi has to sit elsewhere in the box, use the HDMI display. At 7 inches only the near player can read it, which suits the game.

### Everything inside the box

| Part | Mounting |
|---|---|
| 7 inch DSI display | Behind a window in the top panel |
| Raspberry Pi 4 Model B | On the back of the display, with a heatsink or small fan. Leave room beside it for the USB and USB-C plugs |
| Arduino Uno | Small case on the screen sheet (same footprint as the Leonardo it replaces). Leave room for the USB-B plug, which is bulkier than Micro-USB |
| USB webcam or Pi camera module | Behind a small hole in the panel, above the screen, with a visible light. A camera module sits close to the Pi on a short CSI ribbon |
| USB speaker | On the screen sheet |
| Pi 4 power supply (5.1 V, 3 A, USB-C) | Outside the box. Only its USB-C lead comes in |
| Hose sensor cable | Enters through a rubber grommet, with slack and strain relief |

The box is metal and the door closes, so add vents low and high. Check the Pi's temperature after an hour of running with the door shut. A metal box also weakens Wi-Fi, so don't rely on it.

## 4. Mechanics

**The box we bought:** 650 mm tall × 450 mm wide × 220 mm deep (outside, from the listing), with a glazed steel-framed door. It also lists a hose with couplings, a nozzle and a size 65 hydrant valve. Everything else inside is made or bought: see `model/PARTS.md`.

**Measure when it arrives:** inside width, height and depth, the clear door opening, and the gap between the glass and anything behind it.

### How to make it: simplest first

1. **Buy it** if it exists: bearing blocks, couplers, shafts, hex standoffs, L brackets, screws.
2. **Order it flat** if it doesn't: polycarbonate, acrylic or aluminium sheet, cut by an online service from a DXF file.
3. **No bending and no welding.** Join flat parts with standoffs and L brackets.

- The valve and hose pivot mount on a clear 10 mm polycarbonate (PC) shelf on standoffs, so the mechanism shows. Don't swap it for acrylic, which can crack under pulling.
- Clear acrylic covers the electronics and wiring, so they're visible but out of reach.
- The screen and Raspberry Pi 4 hang from the top as one piece that lifts out.
- Leave a clear route for cables down the back, with room for plugs, slack and tie-down points.

### Layout inside the box

- **Top:** a removable panel with screen, camera and speaker. Pi and Arduino Uno behind it.
- **Bottom right:** the size 65 hydrant valve, standing upright, turned by its own black wheel.
- **Bottom left:** the rolled hose, resting on a plate, with the hose pivot under it.
- **Under the clear shelf:** encoder and hose sensor, with 100 mm of height.

### Valve: the real size 65 hydrant valve, altered

As sold, it can't turn forever: its stem is a screw that moves up and down and stops when fully open or closed. So use it as a shell:

1. Take off the black wheel, unscrew the top (bonnet), and remove the stem and disc.
2. Run a plain 12 mm shaft down through the body, on two bearings or bushes. A metal shop can turn bushes to fit the holes.
3. Fix the wheel to the top of the new shaft.
4. Join the bottom of the shaft to the encoder with the 6*12 coupler, under the shelf.
5. Keep or add packing or felt around the shaft, so it still feels heavy to turn.

The wheel now turns forever and no longer rises. Leave about 40 mm of hand room around it. The altered valve is a prop and must never go back into fire service. Only alter the one bought for this.

### Hose: rolled up in the box, unrolled to play

**Length:** 5 m, cut from the 10 m hose. The box end is cut flat with no metal coupling. Keep the coupling (接扣) on the player's end only.

**At the arm:** the arm is **one flat T-shaped plate**, fixed straight to the pivot shaft that turns the potentiometer. The hose's cut end is folded once and lies on the wide part of the T. **One top plate** and three bolts go down through both layers. If the bolt holes tear in a hard pull test, add a steel rod inside the fold.

**At the player's end:** the chunky metal coupling, to hold on to. Pad its edges, since it can hurt if swung or dropped. Leave the long nozzle off for now.

**Stored:** a roll, like a real fire hose, about 180-200 mm across by calculation (5 m of hose about 3 mm thick, wound round the metal coupling). It lies against nothing but its own turns: it rests on the plate, low posts stop it rolling off, and one velcro cable tie (魔术贴扎带) round it is optional, if it springs open. The arm turns sideways to store it, so the last turn runs straight into the clamp without a twist.

**Playing:** lift the roll out, and walk backwards while it unrolls, or put it on the floor and push it so it rolls away. The metal coupling is in the middle, so it comes out last, in the player's hands. The arm swings round to the front by itself.

**Putting it back:** start at the metal coupling and roll towards the box. The roll arrives at the box as it finishes. Lift it in. Test this early with the real hose: a stiff one may make a bigger roll.

### Hose pivot, inside the box

- Upright 12 mm shaft in two KFL001 bearings, one on top of the shelf and one underneath, sharing the same two bolts. One alone would let the shaft tip, because this kind swivels in its housing.
- The T-shaped arm sits on top, with nothing above it but the clear plate that holds the roll.
- WDD35D4 underneath, joined with a second 6*12 coupler.
- The arm swings 30° **to both sides** for play, and on to 90° left to park with the rolled hose. The software should read anything past 30° left as "hose stored". When the hose comes toward the valve, the near player has to get out of its way. That's part of the game.
- Rubber-sleeved stops at 30° right and 90° left. No return spring: a dropped hose leaves the arm where it was, so the game should wait for movement, not trust a still arm.
- The listing photo shows the door hinged on the right, so the valve is on the right and the hose on the left. The door has to open to about 165° to clear the near player's knee. Check that the real hinges allow it.

### How far the far player walks

Side-to-side distance = 2 × hose length × sin(angle). 

| Hose | 15° each side | 20° each side | 30° each side |
|---|---|---|---|
| 5 m | 2.6 m | 3.4 m | 5.0 m |
| 10 m | 5.2 m | 6.8 m | 10 m |

Start with 5 m and up to 30°. The software sets the range, so it can change to fit each room.

**Slack:** the sensor reads the hose's direction close to the box, not where the player is. A long hose lying on the floor bends and lags, so the player must stand almost the full 5 m away and keep it fairly tight. Test this first.

### The near player gets out of the way

The box works on the floor or on the wall with no change to its insides. What changes is where the hose passes the near player when it swings toward the valve.

- **Box on the wall:** the screen is at a readable height, and the hose's pull goes into the wall, so the box can't tip. Near the box, the hose passes at about waist height, too high to step over. The near player stands to the right of the valve or steps back.
- **Box on the floor:** the screen is low, so the near player crouches to read it. The hose passes at ankle height, so it can catch their feet. Keep it slow, on a clear floor.
- **Either way:** the game can warn them on screen and by sound before a question that may bring the hose their way. Or the software can keep play to the left of straight-out, so the hose never comes toward the valve. That's a setting, not a structural change.

### Safety

- **Later, on 天地撑:** use **two** steel poles, one each side, not one. A steady 5 kg pull is small for a well-tightened pole, but a single pole lets the box twist as the hose swings. Use it only between a solid floor and a solid ceiling (never a suspended one), add a safety cable to a fixed point, and re-check the tightness daily.
- **Trip hazard:** the hose sweeps a wide area. Mark it and keep it out of walkways.

**CAD files:** in `model/`. The valve, screen, sensor and inside-box sizes are estimates, so measure the real parts before cutting.

### Notes for the mockup

This is a mockup of the inside, shown in a gallery with its own signage.

- Fix the box in place before pulling the hose hard.
- Mind fingers between the arm, its stop and the valve while someone swings the hose.
- Power comes from the Pi 4's own supply outside the box, through one cable hole. Nothing else in the box needs its own power.

## 5. Build order

1. Laptop simulator with two people.
2. Pivot clamped to a table with a rope: does left/right feel clear?
3. Valve on a board: how many turns are fun before they're annoying?
4. Altered valve, pivot and real hose in the box, with the box firmly fixed.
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
- Floor or wall mount?
