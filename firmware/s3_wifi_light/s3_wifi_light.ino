// Standalone ESP32-S3 N16R8 phone demo. Arduino-ESP32 2.0.17.
#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>
#include <esp_system.h>
#include <esp32-hal-rmt.h>
#include "page.h"
#if !defined(CONFIG_IDF_TARGET_ESP32S3) || !ARDUINO_USB_CDC_ON_BOOT || !ARDUINO_USB_MODE
#error Select ESP32-S3 with hardware CDC enabled
#endif

WebServer server(80);
String apKey;
const char *apState="starting";
const char *ssid="Hydrant-S3";
int level=30, pin=48;
char color='B';
uint32_t lastReport=0;
unsigned long taps=0;
bool ledOK=false;
rmt_obj_t *outputs[2]={nullptr,nullptr};

// Allocate the alternate pin only on request. The core's neopixelWrite
// caches the first pin, so switching requires independent RMT outputs.
bool pixel(int gpio, int percent, char hue) {
  if(gpio!=48 && gpio!=38)return false;
  rmt_obj_t *&out=outputs[gpio==48?0:1];
  if(!out){
    out=rmtInit(gpio,RMT_TX_MODE,RMT_MEM_64);
    if(!out)return false;
    rmtSetTick(out,100);
  }
  // Conservative bench limit, 100% on the phone means 96/255 per channel.
  int v=(percent*96+50)/100;
  uint32_t grb=((hue=='G'||hue=='W')?v<<16:0)|
               ((hue=='R'||hue=='W')?v<<8:0)|
               ((hue=='B'||hue=='W')?v:0);
  rmt_data_t pulse[24]={};
  for(int i=0;i<24;i++){
    bool bit=grb&(1UL<<(23-i));
    pulse[i].level0=1; pulse[i].duration0=bit?8:4;
    pulse[i].level1=0; pulse[i].duration1=bit?4:8;
  }
  bool ok=rmtWriteBlocking(out,pulse,24);
  delayMicroseconds(300);
  return ok;
}

String snapshot() {
  char buf[190];
  snprintf(buf,sizeof(buf),"{\"wifi\":\"%s\",\"level\":%d,\"color\":\"%c\",\"pin\":%d,\"taps\":%lu,\"driver\":%s}",
           apState,level,color,pin,taps,ledOK?"true":"false");
  return String(buf);
}

void report() {
  String state=snapshot();
  Serial0.println(state);
  if(Serial && Serial.availableForWrite()>0)Serial.println(state);
  lastReport=millis();
}

void applyLight(int brightness,char hue,int gpio) {
  if(pin!=gpio)pixel(pin,0,color);
  pin=gpio;color=hue;level=brightness;
  ledOK=pixel(pin,level,color);
  report();
}

// Only a physical serial connection can request the local test password.
void serialPoll(Stream &port,uint8_t &matched) {
  static const char request[]="HYDRANT?\n";
  for(unsigned i=0;i<32 && port.available();i++){
    int c=port.read();
    matched=(c==request[matched])?matched+1:(c=='H'?1:0);
    if(!request[matched]){
      matched=0;
      if(apKey.length()==12){
        port.print("{\"apKey\":\"");port.print(apKey);port.println("\"}");
      }
    }
  }
}

void sendState(){
  server.sendHeader("Cache-Control","no-store");
  server.send(200,"application/json",snapshot());
}
void setLight(){
  String l=server.arg("l"),p=server.arg("p"),c=server.arg("c");
  if(server.header("X-Hydrant")!="light" || server.hostHeader()!="192.168.4.1" ||
     !l.length() || l.length()>3 || String(l.toInt())!=l || l.toInt()<0 || l.toInt()>100 ||
     (p!="48"&&p!="38") || !(c=="R"||c=="G"||c=="B"||c=="W")){
    server.send(400,"text/plain","Invalid light request");return;
  }
  applyLight(l.toInt(),c[0],p.toInt());
  sendState();
}

void startAP(){
  WiFi.persistent(false);
  if(!WiFi.mode(WIFI_AP)){apState="ap_error";return;}
  // Generate after enabling the radio. No shared key in the firmware pack.
  Preferences prefs;
  bool saved=prefs.begin("hydrantlight",false);
  if(saved)apKey=prefs.getString("apkey","");
  if(apKey.length()!=12){
    apKey="";
    uint8_t rnd[6];esp_fill_random(rnd,sizeof(rnd));
    for(auto b:rnd){
      apKey+="0123456789abcdef"[b>>4];apKey+="0123456789abcdef"[b&15];
    }
    if(saved)prefs.putString("apkey",apKey);
  }
  if(saved)prefs.end();
  IPAddress ip(192,168,4,1);
  if(!WiFi.softAPConfig(ip,ip,IPAddress(255,255,255,0)) ||
     !WiFi.softAP(ssid,apKey.c_str(),1,0,2)){
    WiFi.softAPdisconnect(true);apState="ap_error";return;
  }
  const char *headers[]={"X-Hydrant"};
  server.collectHeaders(headers,1);
  server.on("/",HTTP_GET,[]{
    server.sendHeader("Cache-Control","no-store");
    server.sendHeader("X-Frame-Options","DENY");
    server.send_P(200,"text/html; charset=utf-8",PAGE);
  });
  server.on("/state",HTTP_GET,sendState);
  server.on("/set",HTTP_POST,setLight);
  server.onNotFound([]{server.send(404,"text/plain","Not found");});
  server.begin();
  apState="ready";
}

void setup(){
  Serial0.begin(115200);Serial.begin(115200);
  pinMode(0,INPUT_PULLUP);
  startAP();
  applyLight(level,color,pin);
}

void loop(){
  static uint8_t uart=0,usb=0;
  serialPoll(Serial0,uart);
  if(Serial)serialPoll(Serial,usb);
  if(!strcmp(apState,"ready"))server.handleClient();
  // After boot only. Use this button to verify the link even on boards
  // with an open RGB jumper. Do not hold BOOT during reset.
  static bool prev=true,stable=true;
  static uint32_t changed=0;
  bool now=digitalRead(0);
  if(prev!=now){prev=now;changed=millis();}
  if(stable!=now && millis()-changed>=35){
    stable=now;
    if(!stable){++taps;applyLight(level==0?30:0,color,pin);}
  }
  if(millis()-lastReport>=1000)report();
  delay(2);
}
