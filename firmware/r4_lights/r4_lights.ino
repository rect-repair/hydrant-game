// Arduino UNO R4 WiFi only. USB serial, no WiFi credentials or external wiring.
#include <Arduino_LED_Matrix.h>
#ifndef ARDUINO_UNOR4_WIFI
#error Select Arduino UNO R4 WiFi
#endif

ArduinoLEDMatrix matrix;
uint8_t pixels[8][12];
// Each row uses 12 bits, from the leftmost LED to the rightmost.
const uint16_t heartLarge[] = {0x36C,0x7FE,0x7FE,0x7FE,0x3FC,0x1F8,0x0F0,0x060};
const uint16_t heartSmall[] = {0,0x198,0x3FC,0x3FC,0x1F8,0x0F0,0x060,0};
const uint16_t smile[] = {0,0x198,0x198,0,0x402,0x204,0x1F8,0};
const uint16_t dark[] = {0,0,0,0,0,0,0,0};
char mode = 'H';
uint32_t lastBeat;
bool big = true;

void showFrame() {
  const uint16_t *rows = mode == 'H' ? (big ? heartLarge : heartSmall) :
                         mode == 'S' ? smile : dark;
  for (int y = 0; y < 8; ++y)
    for (int x = 0; x < 12; ++x)
      pixels[y][x] = (rows[y] >> (11 - x)) & 1;
  matrix.renderBitmap(pixels, 8, 12);
  digitalWrite(LED_BUILTIN, mode == 'S' || (mode == 'H' && big) ? HIGH : LOW);
  Serial.print("{\"matrix\":\"");
  Serial.print(mode);
  Serial.print("\",\"big\":");
  Serial.print(big ? 1 : 0);
  Serial.println("}");
}

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
  matrix.begin();
  lastBeat = millis();
  showFrame();
}

void loop() {
  bool changed = false;
  while (Serial.available()) {
    int c = Serial.read();
    if (c == 'H' || c == 'S' || c == 'O') {
      mode = char(c);
      big = true;
      changed = true;
    }
  }
  const uint32_t now = millis();
  if (changed || now - lastBeat >= 450) {
    if (!changed && mode == 'H') big = !big;
    lastBeat = now;
    showFrame();
  }
}
