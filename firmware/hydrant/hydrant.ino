// Hydrant game · Arduino Uno R3 / ESP32-S3
// 默认使用街机摇杆。换成电位计时，把 true 改为 false，重新上传。
const bool USE_JOYSTICK = true;

const uint8_t LEFT_PIN = 4;   // 左微动开关 NO，COM 接 GND
const uint8_t RIGHT_PIN = 5;  // 右微动开关 NO，COM 接 GND
#if defined(ARDUINO_ARCH_ESP32)
#if !defined(CONFIG_IDF_TARGET_ESP32S3) || !ARDUINO_USB_CDC_ON_BOOT || !ARDUINO_USB_MODE
#error "Select ESP32-S3 Dev Module, USB mode Hardware CDC and JTAG, CDC on boot enabled"
#endif
// ESP32-S3 uses GPIO numbers and 3.3 V logic only.
const uint8_t HOSE_PIN = 1;
const uint8_t VALVE_A = 6;
const uint8_t VALVE_B = 7;
#else
const uint8_t HOSE_PIN = A0;
const uint8_t VALVE_A = 2;
const uint8_t VALVE_B = 3;
#endif
const uint32_t FRAME_MS = 20;

volatile int32_t valveCount = 0;
volatile uint8_t previousAB = 0;
uint32_t lastFrame = 0;

// 两个开关只能表达三档位置。连续稳定 10 ms 后才采用新状态。
int readJoystick(uint32_t now) {
  static int previous = 512;
  static int stable = 512;
  static uint32_t changedAt = 0;
  const bool left = digitalRead(LEFT_PIN) == LOW;
  const bool right = digitalRead(RIGHT_PIN) == LOW;
  // 两边都松开或同时闭合时，均按居中处理。
  const int raw = (left == right) ? 512 : (left ? 0 : 1023);
  if (raw != previous) {
    previous = raw;
    changedAt = now;
  }
  if (now - changedAt >= 10) stable = raw;
  return stable;
}

uint8_t readAB() {
  // A 是高位，B 是低位。在 Uno R3 上一次读取两路，避免跨过边沿。
#if defined(__AVR_ATmega328P__)
  const uint8_t pins = PIND;
  return ((pins >> VALVE_A) & 1) * 2 + ((pins >> VALVE_B) & 1);
#else
  return digitalRead(VALVE_A) * 2 + digitalRead(VALVE_B);
#endif
}

void onValveChange() {
  // 行是上一次的 AB，列是本次的 AB。00 → 10 → 11 → 01 → 00 记为 +4。
  // 重复状态或两位同时跳变记 0。方向是否对应顺时针，装好后实测。
  static const int8_t STEP[4][4] = {
    { 0, -1,  1,  0},
    { 1,  0,  0, -1},
    {-1,  0,  0,  1},
    { 0,  1, -1,  0}
  };
  const uint8_t currentAB = readAB();
  valveCount += STEP[previousAB][currentAB];
  previousAB = currentAB;
}

void setup() {
  Serial.begin(115200);
#if defined(ARDUINO_ARCH_ESP32)
  Serial0.begin(115200);
  analogReadResolution(10);
#endif
  if (USE_JOYSTICK) {
    pinMode(LEFT_PIN, INPUT_PULLUP);
    pinMode(RIGHT_PIN, INPUT_PULLUP);
  }
  pinMode(VALVE_A, INPUT_PULLUP);
  pinMode(VALVE_B, INPUT_PULLUP);
  previousAB = readAB();
  attachInterrupt(digitalPinToInterrupt(VALVE_A), onValveChange, CHANGE);
  attachInterrupt(digitalPinToInterrupt(VALVE_B), onValveChange, CHANGE);
}

void emitSample(Print &output, int angleRaw, int32_t count) {
  output.print(F("{\"ang\":"));
  output.print(angleRaw);
  output.print(F(",\"cnt\":"));
  output.print(count);
  output.println('}');
}

void loop() {
  const uint32_t now = millis();
  // 开关持续采样，串口每 20 ms 发送一行。
  const int joystick = USE_JOYSTICK ? readJoystick(now) : 512;
  if (now - lastFrame < FRAME_MS) return;
  lastFrame = now;

  const int angleRaw = USE_JOYSTICK ? joystick : analogRead(HOSE_PIN);
  // Uno 分多次读取 32 位计数，复制期间暂停中断，打印前立即恢复。
  noInterrupts();
  const int32_t count = valveCount;
  interrupts();

#if defined(ARDUINO_ARCH_ESP32)
  emitSample(Serial0, angleRaw, count); // USB-UART bridge
  if (Serial && Serial.availableForWrite() >= 36) emitSample(Serial, angleRaw, count);
#else
  emitSample(Serial, angleRaw, count);
#endif
}
