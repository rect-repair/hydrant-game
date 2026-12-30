# 消火栓 · 硬件调试台

桌面 Chrome 或 Edge 独立窗口打开调试台。可先点「模拟测试」，此时不会连接或写入开发板。退出模拟，选择板型、方向输入，核对版本后点「烧录固件」。每次烧录会覆盖旧程序，S3 还会写入引导程序和分区表。请使用已备份且允许改写的测试板。

## 先测空板

1. 仅接 USB 数据线。ESP32-S3 双口板优先接 UART，也可使用原生 USB 硬件 CDC。关闭占用端口的工具。
2. 选择街机摇杆版。连接失败时，按住 BOOT，点按 RESET / EN，再松开 BOOT，重新选择端口。烧录校验成功后点按 RESET / EN。
3. 点击「连接串口」。约每秒 50 行，未接开关时应看到 `{"ang":512,"cnt":0}`。若系统重新枚举 USB 设备，请重新选择端口。
4. 断电后接常开微动开关。左右 NO 分别接下表的左右输入，两个 COM 接 GND，NC 留空。左右推杆应得到 0 和 1023，松手回 512。中值和方向来自固件，网页里切换模式不会改写板子。
5. 换用电位计时请刷电位计版。用「校准」记录左右端、中心和顺时针一圈计数。校准数据按板型存储在此浏览器，未写回游戏程序。

| 目标板 | 左、右 | 电位计滑动端 | 编码器 A、B | 信号电平 |
|---|---|---|---|---|
| ESP32-S3 Dev Module | GPIO4、5 | GPIO1 | GPIO6、7 | 3.3 V |
| Arduino Uno R3 | D4、D5 | A0 | D2、D3 | 5 V |

S3 仅适用可用 DIO 的 ≥4 MB 通用板，按 4 MB 分区，PSRAM 关闭。不适用 OPI Flash、安全启动或闪存加密设备。检查具体板卡引脚是否已被占用。S3 的电位计固定端接 3V3 和 GND，禁止接入 5V 信号或 Uno 版上拉。编码器须先确认实际型号与输出电压。

## 固件来源与更新

[GitHub Actions](https://github.com/rect-repair/hydrant-game/actions) 会在开发分支或 main 的固件文件更新后编译两种板型，每个包内含两种输入模式，保留 14 天。网页内置的是发布时核对的版本，不会静默更换。切换版本时，仅导入本仓库可信构建的 hydrant-s3 或 hydrant-uno ZIP。校验和验证传输完整性，不能证明未知固件的来源。

## 开发

从工作流下载两份 ZIP，将 s3.json 和 uno.json 解压到 bench/dist。进入 bench 目录，用 Node.js 22+ 运行：

```sh
npm ci
node_modules/.bin/esbuild test.mjs --bundle --platform=node --format=esm --outfile=check.mjs
node check.mjs
node bundle.mjs
python3 -m http.server 8080 --directory dist --bind 127.0.0.1
```

打开 http://localhost:8080 或直接打开构建的 dist/offline.html。串口与校准数据仅在浏览器本地处理。页面源码位于 src，HTML 与 CSS 在 dist。烧录前分别核对 S3 芯片类型或 ATmega328P 签名。S3 采用 esptool-js 分段写入并校验，Uno 采用 STK500v1 分页写入并回读。实板兼容性待测。
