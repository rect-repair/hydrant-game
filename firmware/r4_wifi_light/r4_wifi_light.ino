// UNO R4 WiFi standalone phone test. Build with firmware/build.py r4.
#include <Arduino_LED_Matrix.h>
#include <WiFiS3.h>

#include "page.h"
#ifndef ARDUINO_UNOR4_WIFI
#error Select Arduino UNO R4 WiFi
#endif
// The USB installer fills this reserved field locally before writing the binary.
volatile char configKey[]="HYDRANT:____________";
char apKey[13]={};
WiFiServer server(80);
ArduinoLEDMatrix matrix;
FspTimer scanTimer;
const uint16_t heart[] = {0x36c,0x7fe,0x7fe,0x7fe,0x3fc,0x1f8,0xf0,0x60};
const uint16_t smile[] = {0,0x198,0x198,0,0x402,0x204,0x1f8,0};
volatile uint8_t level = 0;
volatile char pattern = 'H';
const char *apState = "starting";
uint32_t lastReport;

// The core normally scans 96 LEDs at one slot per 100 us. Keep that
// limit and split each slot into four 25 us periods. Do not call
// matrix.begin() as it would start a second, competing scan timer.
void scan(timer_callback_args_t *) {
  static uint8_t phase=0, index=0, duty=0, lamp=0;
  if (phase==0) {
    duty=level;
    const char shape=pattern;
    const uint16_t row=shape=='H'?heart[index/12]:shape=='S'?smile[index/12]:0xfff;
    if (duty && (row & (0x800 >> (index%12)))) matrix.on(index);
    else matrix.off(index);
    if (lamp==0) digitalWrite(LED_BUILTIN,duty?HIGH:LOW);
    if (lamp==duty*5) digitalWrite(LED_BUILTIN,LOW);
    lamp=(lamp+1)%20;
  } else if (phase==duty) matrix.off(index);
  if (++phase==4) {
    phase=0;
    if (++index==96) index=0;
  }
}

bool startLights() {
  pinMode(LED_BUILTIN,OUTPUT);
  digitalWrite(LED_BUILTIN,LOW);
  uint8_t type;
  int8_t ch=FspTimer::get_available_timer(type);
  return ch>=0 && scanTimer.begin(TIMER_MODE_PERIODIC,type,ch,40000.0f,50.0f,scan)
    && scanTimer.setup_overflow_irq() && scanTimer.open() && scanTimer.start();
}

void report() {
  Serial.print("{\"wifi\":\"");Serial.print(apState);
  Serial.print("\",\"level\":");Serial.print(level);
  Serial.print(",\"pattern\":\"");Serial.print(pattern);Serial.println("\"}");
  lastReport=millis();
}

void setup() {
  Serial.begin(115200);
  report();
  if (!startLights()) {apState="timer_error";report();return;}
  if (WiFi.status()==WL_NO_MODULE) {apState="module_error";report();return;}
  for(uint8_t i=0;i<12;i++)apKey[i]=configKey[8+i];
  if(apKey[0]=='_'){apState="key_error";report();return;}
  WiFi.config(IPAddress(192,168,4,1));
  if (WiFi.beginAP("Hydrant-Light", apKey)!=WL_AP_LISTENING) {
    apState="ap_error";report();return;
  }
  for(int i=0;i<10;i++){delay(1000);report();}
  server.begin();
  if(!server){apState="server_error";report();return;}
  level=2;
  apState="ready";
  report();
}

void reply(WiFiClient &client, const char *status, const char *mime, const char *body) {
  const size_t n=strlen(body);
  char head[260];
  snprintf(head,sizeof(head),"HTTP/1.1 %s\r\nContent-Type: %s; charset=utf-8\r\nContent-Length: %u\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\nConnection: close\r\n\r\n",status,mime,(unsigned)n);
  if(client.write((const uint8_t*)head,strlen(head))!=strlen(head))return;
  for(size_t pos=0;pos<n;pos+=512){
    size_t len=(n-pos>512)?512:n-pos;
    if(client.write((const uint8_t*)body+pos,len)!=len)break;
  }
}

void serve(WiFiClient &client) {
  // Bounded HTTP/1 request. No body, arbitrary file access or CORS.
  char first[80]={},line[100]={};
  unsigned at=0,total=0;
  bool request=true,complete=false,host=false,command=false;
  uint32_t start=millis();
  while (!complete && millis()-start<1800 && total<4096) {
    int avail=client.available();
    if (avail<=0){delay(2);continue;}
    while(avail-->0 && total<4096){
      int c=client.read();
      if(c<0)break;
      ++total;
      if(c=='\r')continue;
      if(c!='\n'){
        if(c<32 || c>126) {if(request)return;}
        if(at<sizeof(line)-1)line[at++]=char(c);
        else if(request)return;
        continue;
      }
      line[at]=0;
      if(request){
        if(at>=sizeof(first))return;
        strcpy(first,line);request=false;
      }else if(at==0){complete=true;break;}
      else if(!strcasecmp(line,"Host: 192.168.4.1") || !strcasecmp(line,"Host: 192.168.4.1:80"))host=true;
      else if(!strcasecmp(line,"X-Hydrant: light"))command=true;
      at=0;
    }
  }
  if(!complete||!host)return;
  if(!strcmp(first,"GET / HTTP/1.1")||!strcmp(first,"GET / HTTP/1.0")){
    reply(client,"200 OK","text/html",PAGE);return;
  }
  // POST /set/2H HTTP/1.1
  if(command && !strncmp(first,"POST /set/",10) && first[10]>='0' && first[10]<='4'
      && (first[11]=='H'||first[11]=='S'||first[11]=='F') && !strcmp(first+12," HTTP/1.1")){
    pattern=first[11];level=first[10]-'0';report();
  }else if(strcmp(first,"GET /state HTTP/1.1")!=0){
    reply(client,"404 Not Found","text/plain","Not found");return;
  }
  char json[48];
  snprintf(json,sizeof(json),"{\"level\":%u,\"pattern\":\"%c\"}",(unsigned)level,(char)pattern);
  reply(client,"200 OK","application/json",json);
}

void loop() {
  static uint8_t matched=0;
  static const char request[]="HYDRANT?\n";
  while(Serial.available()){
    int c=Serial.read();
    matched=(c==request[matched])?matched+1:(c=='H'?1:0);
    if(!request[matched]){
      matched=0;
      if(!strcmp(apState,"ready")){
        Serial.print("{\"apKey\":\"");Serial.print(apKey);Serial.println("\"}");
      }
    }
  }
  if(millis()-lastReport>=1000)report();
  if(!strcmp(apState,"ready")){
    WiFiClient client=server.available();
    if(client){serve(client);delay(5);client.stop();}
  }
  delay(4);
}
