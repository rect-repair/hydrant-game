// Desktop smoke test. Simulates pin levels and time, not an AVR build.
#include <cassert>
#include <cstdint>
#include <iostream>
#include <sstream>
#include <string>

constexpr int A0 = 14, INPUT_PULLUP = 2, CHANGE = 1, LOW = 0;
#define F(s) s
uint32_t clockMs = 0;
uint8_t PIND = 0xff;
int pot = 601;
bool enabled = true;
void (*handlers[8])() = {};
uint32_t millis() { return clockMs; }
void noInterrupts() { enabled = false; }
void interrupts() { enabled = true; }
void pinMode(int pin, int mode) { assert(pin >= 2 && pin <= 5 && mode == INPUT_PULLUP); }
int digitalRead(int pin) { return (PIND >> pin) & 1; }
int analogRead(int pin) { assert(pin == A0); return pot; }
int digitalPinToInterrupt(int pin) { return pin - 2; }
void attachInterrupt(int n, void (*fn)(), int mode) {
  assert((n == 0 || n == 1) && mode == CHANGE);
  handlers[n] = fn;
}
struct MockSerial {
  std::ostringstream line;
  void begin(unsigned long baud) { assert(baud == 115200); }
  template <typename T> void print(T value) { assert(enabled); line << value; }
  void println(char end) { print(end); print('\n'); }
} Serial;
using Print = MockSerial;

#include "../hydrant/hydrant.ino"

void level(int pin, bool high) {
  if (high) PIND |= 1 << pin;
  else PIND &= ~(1 << pin);
}
void edge(int pin) {
  level(pin, !digitalRead(pin));
  handlers[digitalPinToInterrupt(pin)]();
}
void advance(int ms, int position, int count) {
  while (ms-- > 0) {
    ++clockMs;
    loop();
  }
  const std::string expected = position < 0 ? "" :
    "{\"ang\":" + std::to_string(position) + ",\"cnt\":" + std::to_string(count) + "}\n";
  assert(Serial.line.str() == expected);
  Serial.line.str("");
}

int main() {
  setup();
  advance(19, -1, 0);
  advance(1, USE_JOYSTICK ? 512 : pot, 0);
  if (USE_JOYSTICK) {
    level(4, false);
    advance(6, -1, 0);
    level(4, true);
    advance(14, 512, 0);  // short bounce
    level(4, false);
    advance(20, 0, 0);
    level(5, false);
    advance(20, 512, 0);  // simultaneous
    level(4, true);
    advance(20, 1023, 0);
    level(5, true);
  } else {
    for (int value : {0, 334, 601, 690, 1023}) {
      pot = value;
      advance(20, value, 0);
    }
  }
  const int center = USE_JOYSTICK ? 512 : pot;
  for (int pin : {2, 3, 2, 3}) edge(pin);
  advance(20, center, 4);
  for (int pin : {3, 2, 3, 2, 3, 2, 3, 2}) edge(pin);
  advance(20, center, -4);
  level(2, false);
  level(3, false);
  handlers[0]();  // invalid two-bit jump
  handlers[1]();  // no new edge
  advance(20, center, -4);
  lastFrame = clockMs = UINT32_MAX - 9;
  advance(20, center, -4);  // millis rollover
  std::cout << (USE_JOYSTICK ? "joystick" : "potentiometer") << " OK\n";
}
