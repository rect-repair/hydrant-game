"""Run from repository root. Build a versioned, data-only firmware pack."""
import argparse,base64,hashlib,json,os,subprocess,tempfile
from pathlib import Path

ap=argparse.ArgumentParser()
ap.add_argument('target',choices=['s3','uno','r4','s3n16','amica'])
ap.add_argument('revision')
ap.add_argument('output',type=Path)
args=ap.parse_args()
s3=args.target in ['s3','s3n16']
fqbn=('esp32:esp32:esp32s3:USBMode=hwcdc,CDCOnBoot=cdc,FlashMode=dio,FlashSize=4M,PSRAM=disabled'
      if s3 else 'arduino:avr:uno')
if args.target=='amica': fqbn='esp8266:esp8266:nodemcuv2:eesz=4M2M'
if args.target=='r4': fqbn='arduino:renesas_uno:unor4wifi'
if args.target=='s3n16':
    fqbn=('esp32:esp32:esp32s3:USBMode=hwcdc,CDCOnBoot=cdc,FlashMode=dio,FlashSize=16M,'
          'PartitionScheme=app3M_fat9M_16MB,PSRAM=disabled')
source=Path('firmware/hydrant/hydrant.ino').read_text()
pack={'board':args.target,'revision':args.revision,'fqbn':fqbn,'images':{}}
def image(offset,path):
    raw=path.read_bytes()
    assert len(raw)>0
    return dict(offset=offset,sha256=hashlib.sha256(raw).hexdigest(),
                data=base64.b64encode(raw).decode())
with tempfile.TemporaryDirectory() as tmp:
    sketch=Path(tmp)/'hydrant'
    sketch.mkdir()
    out=Path(tmp)/'bin'
    def compile_sketch(folder):
        subprocess.run([os.environ.get('CLI','arduino-cli'),'compile','--jobs','4','--fqbn',fqbn,
                        '--output-dir',str(out),str(folder)],check=True)
    def esp_parts(name):
        ota=Path.home()/'.arduino15/packages/esp32/hardware/esp32/2.0.17/tools/partitions/boot_app0.bin'
        return [image(0,out/(name+'.ino.bootloader.bin')),image(0x8000,out/(name+'.ino.partitions.bin')),
                image(0xe000,ota),image(0x10000,out/(name+'.ino.bin'))]
    if args.target=='r4':
        compile_sketch('firmware/r4_lights')
        pack['images']['lights']=[image(0x4000,out/'r4_lights.ino.bin')]
        compile_sketch('firmware/r4_wifi_light')
        binary=out/'r4_wifi_light.ino.bin'
        assert binary.read_bytes().count(b'HYDRANT:____________')==1
        pack['images']['wifi']=[image(0x4000,binary)]
    if args.target=='s3n16':
        compile_sketch('firmware/s3_wifi_light')
        pack['images']['wifi']=esp_parts('s3_wifi_light')
        compile_sketch('firmware/amica_pot')
        pack['images']['pot']=esp_parts('amica_pot')
    if args.target=='amica':
        compile_sketch('firmware/amica_pot')
        pack['images']['pot']=[image(0,out/'amica_pot.ino.bin')]
    modes=[] if args.target in ['s3n16','amica'] else [('stick','true'),('pot','false')]
    for mode,value in modes:
        key='const bool USE_JOYSTICK = true;'
        assert source.count(key)==1
        (sketch/'hydrant.ino').write_text(source.replace(key,key.replace('true',value)))
        compile_sketch(sketch)
        if s3:
            parts=esp_parts('hydrant')
        elif args.target=='r4':
            parts=[image(0x4000,out/'hydrant.ino.bin')]
        else:
            parts=[image(0,out/'hydrant.ino.hex')]
        pack['images'][mode]=parts
args.output.parent.mkdir(parents=True,exist_ok=True)
args.output.write_text(json.dumps(pack,separators=(',',':')))
