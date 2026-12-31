// NodeMCU Amica (ESP8266, 4 MB) standalone B5K test.
// Wiper to A0, low end to GND. See bench/README.md for the series resistor.
// The browser converts filtered ADC values to degrees using physical end stops.
#include <Arduino.h>
#include "motion.h"
#if !defined(ARDUINO_ESP8266_NODEMCU_ESP12E)
#error Choose NodeMCU 1.0 (ESP-12E Module)
#endif

PotMotion pot;
uint32_t sampledAt, sentAt;

void setup() {
  Serial.begin(115200);
  pot.update(analogRead(A0), millis());
}

void loop() {
  const uint32_t now = millis();
  if (now - sampledAt >= 5) {
    sampledAt = now;
    pot.update(analogRead(A0), now);
  }
  if (now - sentAt >= 20) {
    sentAt = now;
    // No encoder on this test fixture. dir is the sign of ADC motion.
    Serial.printf("{\"pot\":1,\"ang\":%d,\"cnt\":0,\"dir\":%d}\r\n", pot.value, pot.direction);
  }
  delay(1);
}
