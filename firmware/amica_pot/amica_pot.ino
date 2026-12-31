// B5K bench test for NodeMCU Amica or ESP32-S3 N16R8.
// Amica: A0, see bench/README.md for the series resistor.
// S3: two separate potentiometer inputs on GPIO1 and GPIO2, 3V3 only.
// The browser converts ADC codes to degrees with per-input end stops.
#include <Arduino.h>
#include "motion.h"
#if defined(CONFIG_IDF_TARGET_ESP32S3)
#if !ARDUINO_USB_CDC_ON_BOOT || !ARDUINO_USB_MODE
#error Enable hardware CDC on boot
#endif
constexpr uint8_t kFirst = 1;
constexpr uint8_t kSecond = 2;
PotMotion second;

// Temporary valve substitute. BOOT is active low after normal startup.
// Send the held state on every frame so the game can time its own ring.
constexpr uint8_t kBootPin = 0;
constexpr uint32_t kDebounceMs = 25;
bool bootHeld = false;

void sampleBoot(uint32_t now) {
  static bool candidate = false;
  static uint32_t changedAt = 0;
  const bool pressed = digitalRead(kBootPin) == LOW;
  if (pressed != candidate) {
    candidate = pressed;
    changedAt = now;
  }
  if (now - changedAt >= kDebounceMs) bootHeld = candidate;
}
#elif defined(ARDUINO_ESP8266_NODEMCU_ESP12E)
constexpr uint8_t kFirst = A0;
#else
#error Select ESP32-S3 or NodeMCU 1.0
#endif

PotMotion pot;
uint32_t sampledAt, sentAt;

int readPot(uint8_t pin) {
#if defined(CONFIG_IDF_TARGET_ESP32S3)
  // Discard the first conversion after multiplexing. Reject isolated spikes.
  analogRead(pin);
  int a = analogRead(pin), b = analogRead(pin), c = analogRead(pin);
  if (a > b) { int tmp = a; a = b; b = tmp; }
  return c < a ? a : c > b ? b : c;
#else
  return analogRead(pin);
#endif
}

void samplePots(uint32_t now) {
  pot.update(readPot(kFirst), now);
#if defined(CONFIG_IDF_TARGET_ESP32S3)
  second.update(readPot(kSecond), now);
  sampleBoot(now);
#endif
}

void setup() {
  Serial.begin(115200);
#if defined(CONFIG_IDF_TARGET_ESP32S3)
  pinMode(kBootPin, INPUT_PULLUP);
  Serial0.begin(115200);
  analogReadResolution(10);
  analogSetPinAttenuation(kFirst, ADC_11db);
  analogSetPinAttenuation(kSecond, ADC_11db);
#endif
  samplePots(millis());
}

void loop() {
  const uint32_t now = millis();
  if (now - sampledAt >= 5) {
    sampledAt = now;
    samplePots(now);
  }
  if (now - sentAt >= 20) {
    sentAt = now;
    // No encoder on this test fixture. dir is the sign of ADC motion.
#if defined(CONFIG_IDF_TARGET_ESP32S3)
    char frame[96];
    const int len = snprintf(frame, sizeof(frame),
      "{\"pot\":1,\"ang\":%d,\"cnt\":0,\"dir\":%d,\"ang2\":%d,\"dir2\":%d,\"boot\":%d}\r\n",
      pot.value, pot.direction, second.value, second.direction, bootHeld ? 1 : 0);
    if (len > 0 && len < int(sizeof(frame))) {
      Serial0.write((const uint8_t*)frame, len);
      if (Serial && Serial.availableForWrite() >= len)
        Serial.write((const uint8_t*)frame, len);
    }
#else
    Serial.printf("{\"pot\":1,\"ang\":%d,\"cnt\":0,\"dir\":%d}\r\n", pot.value, pot.direction);
#endif
  }
  delay(1);
}
