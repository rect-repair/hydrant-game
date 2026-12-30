# Hydrant game: CAD package

All sizes in mm. Artifact version 1798627898-80e5. Axes: x right, y back, z up, seen from the front; z = 0 is the ground.
Lines marked * were drawn from typical catalogue sizes. Measure the real part before ordering the sheets that bolt to it.
Have someone qualified check the design before it's used.

## Made parts
| Part | Material | Thickness / size | Count | Files |
|---|---|---|---|---|
| Shelf | Clear polycarbonate | 10, 390 x 162 | 1 | shelf-PC-10mm |
| Hose plate | Clear polycarbonate | 5, 205 x 160 | 1 | hose-plate-PC-5mm |
| Hose arm | Aluminium 5052 | 5, 104 x 122 | 1 | hose-arm-AL5052-5mm |
| Hose top plate | Aluminium 5052 | 5, 104 x 18 | 1 | hose-top-plate-AL5052-5mm |
| Sensor plate | Aluminium 5052 | 3, 56 x 56 | 2 | sensor-plate-AL5052-3mm-x2 |
| Screen sheet | Clear acrylic | 5, 390 x 225 | 1 | screen-sheet-acrylic-5mm |
| Lower cover | Clear acrylic | 3, 390 x 76 | 1 | lower-cover-acrylic-3mm |
| Pivot shaft | 1045 steel | 12 dia x 82 | 1 | pivot-shaft-steel-d12x82 (STEP only) |
| Valve shaft | 1045 steel | 12 dia x 244 | 1 | valve-shaft-steel-d12x244 (STEP only) |
| Felt washer | Wool felt | 4, 28 outside, 12.5 inside | 1 | felt-washer-4mm (STEP only) |

Rout or waterjet the polycarbonate. A laser browns its edges. Laser the aluminium and acrylic.
Workshop jobs: drill the box, bore the valve neck to 18, drill the valve wheel for its mount.

## Bought parts
- 1 hydrant box 650 x 450 x 220 with door, SN65 valve*, valve wheel*, KD65 couplings* and 65 hose, cut to 5.05 m
- 3 flange bearings KFL001*, 12 bore. 2 flange couplings 12 bore, 44 flange*. 2 jaw couplers D25 L30, 6 x 12
- 1 floor flange G2 1/2 male, 130*. 1 flanged bronze bush 12 x 18 x 30
- 1 WDD35D4 5K potentiometer, no stopper*. 1 E38S6G5 encoder, NPN, 5-24 V*. 2 resistors 4.7 k
- Raspberry Pi 4 Model B, 7 inch DSI display*, Arduino Uno with case (we have spares; same footprint as the Leonardo), USB webcam or Pi camera module with CSI ribbon (not decided), USB speaker about 70 x 36
- M6 hex standoffs, female both ends: 6 of 100, 4 of 50, 4 of 15. M4 female standoffs: 4 of 50, 4 of 40
- 2 rubber tubes 12 inside, 16 outside, 49 long. 4 rubber feet 30 x 10
- Brackets 25 wide, 3 thick, 5.5 holes: 2 of 30 x 30, 4 of 50 x 50
- M6 socket screws: 10 x12, 3 x14, 10 x20, 2 x25, 6 x30. 8 M6 lock nuts and washers, 6 large M6 washers 24
- M5 socket screws: 4 x10, 6 x12, 4 x16, 6 x20, 3 x25. 9 M5 lock nuts and washers, 7 M5 clip-on nuts (1 spare)
- M4 socket screws: 8 x16. M4 x 8: 8. M3 x 6 flat head: 6. M2.5 x 5: 4
  (written as count x length, so "10 x12" is ten screws 12 long)
- Pi 4 supply 5.1 V 3 A USB-C with 1.5 m lead or longer, USB-A to USB-B 0.5 m (for the Uno), microSD 32 GB, 4-core and 3-core signal cable 1 m each
- Rubber grommet and cable clamp for a 16 hole, edge trim, VHB foam tape, cable ties and mounts, thread seal tape, thread locker (metal joints only, never on polycarbonate), foam pipe sleeve and tape
- Optional: 1 reusable hook-and-loop tie round the rolled hose

## Movement and wiring
- Hose arm: -90 deg parked (left), 0 straight out, +30 right. Play uses -30 to +30. Rubber stops at -90 and +30.
- All sensor pins are on the Arduino Uno, which is powered over USB from the Pi.
- Potentiometer: pin 1 to 5 V, pin 2 to A0, pin 3 to GND. Set its middle at -30 deg, so it stays 60 deg either side.
- Encoder: A to pin 2, B to pin 3, each with 4.7 k to 5 V. The wheel turns without an end stop.
