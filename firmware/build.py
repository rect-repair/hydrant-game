"""Run from repository root. Build a versioned, data-only firmware pack."""
import argparse,base64,hashlib,json,os,subprocess,tempfile
from pathlib import Path

ap=argparse.ArgumentParser()
ap.add_argument('target',choices=['s3','uno','r4'])
ap.add_argument('revision')
ap.add_argument('output',type=Path)
args=ap.parse_args()
s3=args.target=='s3'
fqbn=('esp32:esp32:esp32s3:USBMode=hwcdc,CDCOnBoot=cdc,FlashMode=dio,FlashSize=4M,PSRAM=disabled'
      if s3 else 'arduino:avr:uno')
if args.target=='r4': fqbn='arduino:renesas_uno:unor4wifi'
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
    if args.target=='r4':
        subprocess.run([os.environ.get('CLI','arduino-cli'),'compile','--jobs','4','--fqbn',fqbn,
                        '--output-dir',str(out),'firmware/r4_lights'],check=True)
        pack['images']['lights']=[image(0x4000,out/'r4_lights.ino.bin')]
    for mode,value in [('stick','true'),('pot','false')]:
        key='const bool USE_JOYSTICK = true;'
        assert source.count(key)==1
        (sketch/'hydrant.ino').write_text(source.replace(key,key.replace('true',value)))
        subprocess.run([os.environ.get('CLI','arduino-cli'),'compile','--jobs','4','--fqbn',fqbn,
                        '--output-dir',str(out),str(sketch)],check=True)
        if s3:
            ota=Path.home()/'.arduino15/packages/esp32/hardware/esp32/2.0.17/tools/partitions/boot_app0.bin'
            parts=[image(0,out/'hydrant.ino.bootloader.bin'),image(0x8000,out/'hydrant.ino.partitions.bin'),
                   image(0xe000,ota),image(0x10000,out/'hydrant.ino.bin')]
        elif args.target=='r4':
            parts=[image(0x4000,out/'hydrant.ino.bin')]
        else:
            parts=[image(0,out/'hydrant.ino.hex')]
        pack['images'][mode]=parts
args.output.parent.mkdir(parents=True,exist_ok=True)
args.output.write_text(json.dumps(pack,separators=(',',':')))
