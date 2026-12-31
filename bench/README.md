# 消火栓 · 硬件调试台

[下位机串口协议](../docs/serial-protocol.md)列出了传感器字段、点阵指令和树莓派接入方法。切换到游戏前，请先断开调试台串口。

桌面 Chrome 或 Edge 独立窗口打开调试台。可先点「模拟测试」，此时不会连接或写入开发板。退出模拟，选择板型和测试程序，核对版本后点「烧录固件」。每次烧录会覆盖旧程序，S3 还会写入引导程序和分区表。请使用已备份且允许改写的测试板。

## 2026-12-31 · 树莓派联调记录

在树莓派 3B 的浏览器里打开 [Hydrant-BOOT.html](Hydrant-BOOT.html)，通过 USB 串口连接 ESP32-S3，已实测电位计选位置、板载 BOOT 键确认可以配合使用。今天先用长按 BOOT 约 1 秒、圆环填满的方式，临时代替编码器转三圈确认。实体编码器留待后续联调。

## ESP32-S3 N16R8 · B5K 双路测试

[打开 S3 电位计测试](https://hydrant-bench-rect.mixedcloak64.chatgpt.site/?board=s3n16&mode=pot) · [与 Amica 共享的源码](../firmware/amica_pot/amica_pot.ino) · [本分支的固件构建](https://github.com/rect-repair/hydrant-game/actions/workflows/hydrant-build.yml?query=branch%3Ahardware%2Funo-starter)

1. 断电。面向轴端，焊脚朝下。左脚接 GND，中脚接 GPIO1，右脚接 3V3。第二只旋钮可共用 3V3 和 GND，中脚单独接 GPIO2。仅一只旋钮时，两个信号脚任选一个。禁止接 5V，不能将两路滑动端并在一起。
2. 用一根 USB 数据线，优先选 UART 接口。选 ESP32-S3 N16R8、B5K 角度与转向。仅适用于支持 DIO、可改写的 16 MB 测试板。烧录将替换旧程序、引导和分区表。若连接超时，按住 BOOT，短按 RST，保持按住 BOOT 重试，识别芯片后松开。完成后松开所有按键并点按 RST。
3. 点「连接串口」，选择同一设备。在角度表上选中实际接线的 GPIO。未接的通道可能有随机读数。切换查看不用重刷，移动接线前务必断电。
4. 逆时针转到左端停稳，记录左端。顺时针转到右端停稳，记录右端。再转回中间，观察角度和左右转向。按实测行程修改默认 270°。两路分别校准，设置保存在当前浏览器。如果右端提前达到 1023，可在 3V3 与电位计右脚间串 1 kΩ 电阻，重新校准。两只旋钮应各自串电阻。
5. 本程序只通过 USB 串口输出读数。WiFi 调光、通用摇杆和编码器是独立程序。S3 的 GPIO1、GPIO2 均属 [ADC1](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/peripherals/gpio.html)，本程序不占用摇杆的 GPIO4/5 或编码器的 GPIO6/7。

### 用 BOOT 键临时确认答案

1. 先连接串口。已能看到 `boot` 字段的板子可直接使用。若只有角度数据，可用本分支的 `firmware/amica_pot/amica_pot.ino` 和同目录的 `motion.h` 编译，或在调试台导入含 BOOT 改动的 `hydrant-s3n16` 固件包，选择 B5K 程序。正常启动时松开 BOOT。新版调试台会在角度表下显示按键和进度环。
2. 关闭调试台串口和串口监视器。下载 [Hydrant-BOOT.html](Hydrant-BOOT.html) 后用桌面 Chromium 打开，点击「连接 ESP32」，选串口和接线对应的 GPIO。转动电位计到左右两端，分别记录端点。校准只在本次页面有效。
3. 松开再按住 BOOT 约 1 秒开始游戏。转动电位计选择答案，保持位置并按住 BOOT 至圆环充满。提前松手会清零，确认后必须松手才能再次确认。
4. 若本地文件无法使用串口，可在本目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，再访问 [本机测试页](http://127.0.0.1:8000/Hydrant-BOOT.html)。

## NodeMCU Amica · B5K 独立测试

[打开 ESP8266 专用烧录页](https://hydrant-bench-rect.mixedcloak64.chatgpt.site/?board=amica) · [固件源码](../firmware/amica_pot/) · [编译记录](https://github.com/rect-repair/hydrant-game/actions/runs/52947604581)

1. 拔掉 USB。以轴朝向自己、三个焊脚朝下为准。左端接 GND，中间滑动端接板上 A0，右端通过 22 kΩ 串联电阻接 3V3。不要接 5V、VIN、GPIO4、D4 或 SD 引脚。面向元件，USB 朝右时 A0 在下排最左端。按丝印逐一复核。
2. 用 Micro-USB 数据线连接。选择 NodeMCU Amica 和「B5K 角度与转向」。允许覆盖原程序时再烧录，选择 CP2102 对应的串口。网页核对 ESP8266 和 4 MB 闪存。若连不上，见下方手动模式。
3. 烧录后点按 RST，点击「连接串口」。面向轴端，逆时针转到左端，等数值稳定后点「记录左端」。顺时针转到右端，停稳后点「记录右端」。两次读数至少相差 50。把总行程改为实测值或规格书标出的有效角度。暂用 270° 时只可作估算。
4. 向左转一点、停住、向右转回去，检查转向和角度。两端数值递减时网页也会校正方向。换板或换接线后重新校准。校准只存在当前浏览器。没有接线时可点「模拟测试」预览。

[裸芯片 ADC](https://arduino-esp8266.readthedocs.io/en/latest/reference.html#analog-input) 量程为 0–1 V。[标准 NodeMCU 1.0](https://arduino-esp8266.readthedocs.io/en/latest/boards.html#nodemcu-1-0-esp-12e-module) 在 A0 上带有 220 kΩ / 100 kΩ 分压。初测采用 22 kΩ 串在电源和 5 kΩ 电位计之间，标称输出最高约 0.61 V，标准板预期约 0–195。仅在确认板载分压后，才可换用 1 kΩ 串在同一位置以提高分辨率，并重新校准。未实测的板子不要向 A0 直接送 3.3 V。

### 看得到 CP2102，烧录却提示 Failed to connect with the device

能选中 CP2102 只表示电脑识别了 USB 转串口芯片。此报错发生在 ESP8266 握手期间，本次尚未写入。调试台的「连接串口」只用来读运行中的测试程序，无法让芯片进入下载模式。

1. 先断开串口并关闭占用它的其他页面或程序。拔掉 USB，把电位计和所有外接线移除，再用 USB 数据线直连裸板。
2. 打开[手动烧录入口](https://hydrant-bench-rect.mixedcloak64.chatgpt.site/?board=amica&reset=manual)，点击「烧录固件」。确认勾选「手动进入下载模式」，确认允许覆盖后选择本板的 CP2102。
3. 等网页弹出按键提示，再按住 FLASH，短按并松开 RST。等一秒后松开 FLASH，点击「已按完，继续烧录」。手动模式仅在开串口后释放控制线，不再自动复位进入下载模式。写入期间不要按键或拔线。
4. 成功后点按 RST，点「连接串口」。检查是否收到含 pot、ang、cnt、dir 的消息，未接电位计时角度无效。断电后按接线表重新接线并校准。

如果依然没有应答，核对拔插时出现的端口，再换数据线和 USB 口。进阶诊断时，可在支持 74880 波特的串口工具中按 RST 观察启动日志。boot mode:(1,x) 表示进入下载模式，(3,x) 表示运行闪存程序。再次烧录前关闭该工具。参考[乐鑫启动模式说明](https://docs.espressif.com/projects/esptool/en/latest/esp8266/advanced-topics/boot-mode-selection.html)。

## 独立测试 · 手机 WiFi 调光

1. 开发板只接一根 USB 数据线。选 [ESP32-S3 N16R8](https://hydrant-bench-rect.mixedcloak64.chatgpt.site/?board=s3n16) 或 [UNO R4 WiFi](https://hydrant-bench-rect.mixedcloak64.chatgpt.site/?board=r4&mode=wifi)，核对程序为「手机 WiFi 调光」。先备份原程序和数据。S3 写入会替换引导程序和分区表。
2. 点击「烧录固件」。S3 优先选 UART 桥接口，若不能进入下载模式，按住 BOOT，点按 RST，再松开 BOOT 重试。烧完松开 BOOT 并点按 RST。R4 等约 10 秒，出现爱心。
3. 在电脑点「连接串口」，选相同设备，等热点密码和二维码出现。用手机先扫热点码，提示没有互联网时保持连接，再扫控制页码或打开 `http://192.168.4.1/`。如果手机要求允许访问本地网络，确认所连设备后允许。
4. 只在受控环境测试。二维码含热点密码，勿转发。连入热点的任何客户端都能控制灯。测试后断电，或刷回所需的其他程序。此固件不发送游戏输入。

| 目标 | WiFi 名称 | 验证动作 |
|---|---|---|
| [S3 N16R8](../firmware/s3_wifi_light/) | Hydrant-S3 | 默认蓝色 30%。试红、绿、蓝、白和 0–100% 滑块。每个通道最高取 96/255，亮度百分比相对本次测试上限。短按 BOOT 切换关灯和 30%，检查按键次数。 |
| [UNO R4 WiFi](../firmware/r4_wifi_light/) | Hydrant-Light | 默认 50% 爱心。试五档亮度和三种图案，观察点阵和 L 灯。电源灯常亮。 |

N16R8 版仅适用支持 DIO 的 16 MB ESP32-S3，采用 16 MB 分区，调光不使用 PSRAM。网页先检查芯片及 Flash 容量。不要用于 OPI Flash、开启安全启动或闪存加密的设备。切勿将 UNO 的 5 V 信号接到 S3 的 GPIO。

灯光不变时先看网页的 BOOT 次数。能增加表示手机能读到板子。仅在裸板无外接线时，从 GPIO48 切换到 GPIO38 重试。不同底板的 RGB 走线与供电焊盘有差异，需核对实物电路图，不要盲目短接。参考 [乐鑫 DevKitC-1 版本区别](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html)。

## UNO R4 WiFi 点阵测试

1. 只接 USB-C 数据线。关闭其他串口工具，无需接传感器或配置 WiFi。选择「Arduino UNO R4 WiFi」和「板载点阵」。
2. 点「烧录固件」，确认允许覆盖，选择该板的串口。不要用 ESP32-S3 选项烧录板载通信模块。写入期间不要拔线。
3. 板上应出现跳动的红色爱心，L 灯同步闪烁。点击「连接串口」并再次选中同一块板。等待「板上回传」出现，点击「笑脸」验证双向通信。熄灯只关闭点阵和 L 灯，电源指示灯保持原状。
4. 如果没有端口，先换 USB 数据线或接口。连接超时可快速按两次 RESET 后重试。若仅显示「写入结束」，表示引导程序没有返回校验结果，请用图案和串口回传确认运行情况。

[点阵源码](../firmware/r4_lights/r4_lights.ino) 通过 115200 波特串口接收单字节 H、S、O，每 450 ms 或接到指令时报告图案和大小。改测传感器时先断开串口，再选择对应程序重新烧录。

## 传感器测试

1. 仅接 USB 数据线。ESP32-S3 双口板优先接 UART，也可使用原生 USB 硬件 CDC。关闭占用端口的工具。
2. 选择街机摇杆版。连接失败时，按住 BOOT，点按 RESET / EN，再松开 BOOT，重新选择端口。烧录校验成功后点按 RESET / EN。
3. 点击「连接串口」。约每秒 50 行，未接开关时应看到 `{"ang":512,"cnt":0}`。若系统重新枚举 USB 设备，请重新选择端口。
4. 断电后接常开微动开关。左右 NO 分别接下表的左右输入，两个 COM 接 GND，NC 留空。左右推杆应得到 0 和 1023，松手回 512。中值和方向来自固件，网页里切换模式不会改写板子。
5. 换用电位计时请刷电位计版。用「校准」记录左右端、中心和顺时针一圈计数。校准数据按板型存储在此浏览器，未写回游戏程序。

| 目标板 | 左、右 | 电位计滑动端 | 编码器 A、B | 信号电平 |
|---|---|---|---|---|
| ESP32-S3 Dev Module | GPIO4、5 | GPIO1 | GPIO6、7 | 3.3 V |
| Arduino UNO R4 WiFi | D4、D5 | A0 | D2、D3 | 5 V |
| Arduino Uno R3 | D4、D5 | A0 | D2、D3 | 5 V |

S3 通用传感器版仅适用可用 DIO 的 ≥4 MB 通用板，按 4 MB 分区，PSRAM 关闭。不适用 OPI Flash、安全启动或闪存加密设备。检查具体板卡引脚是否已被占用。S3 的电位计固定端接 3V3 和 GND，禁止接入 5V 信号或 Uno 版上拉。编码器须先确认实际型号与输出电压。

## 固件来源与更新

[GitHub Actions](https://github.com/rect-repair/hydrant-game/actions) 会在开发分支或 main 的固件文件更新后编译五个包，保留 14 天。Uno、通用 S3 和 R4 包都有两种传感器模式。R4 另含 USB 点阵与 WiFi 调光。S3 N16R8 专用包提供 WiFi 调光和 B5K 双路测试，二选一烧录。Amica 专用包仅含 B5K 测试。网页内置的是发布时核对的版本，不会静默更换。切换版本时，仅导入本仓库可信构建的 hydrant-amica、hydrant-r4、hydrant-s3n16、hydrant-s3 或 hydrant-uno ZIP。校验和验证传输完整性，不能证明未知固件的来源。

## 开发

从工作流下载五份 ZIP，将 amica.json、s3n16.json、r4.json、s3.json 和 uno.json 解压到 bench/dist。进入 bench 目录，用 Node.js 22+ 运行：

```sh
npm ci
node_modules/.bin/esbuild test.mjs --bundle --platform=node --format=esm --outfile=check.mjs
node check.mjs
node bundle.mjs
python3 -m http.server 8080 --directory dist --bind 127.0.0.1
```

打开 http://localhost:8080 或直接打开构建的 dist/offline.html。串口与校准数据仅在浏览器本地处理。页面源码位于 src，HTML 与 CSS 在 dist。R4 WiFi 使用 USB VID/PID 和 SAM-BA 版本检查，通过板载串口桥向 RA4M1 写入程序。若引导程序支持 Z 命令，逐块检查 CRC。S3 采用 esptool-js 分段写入并校验，Uno 采用 STK500v1 分页写入并回读。实板兼容性待测。
