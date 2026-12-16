from pathlib import Path
from PIL import Image, ImageDraw

ROOT=Path(__file__).parent; assets=ROOT/'assets'; icons=ROOT/'web'/'icons'; assets.mkdir(exist_ok=True); icons.mkdir(parents=True,exist_ok=True)
size=1024; im=Image.new('RGBA',(size,size)); d=ImageDraw.Draw(im)
d.rounded_rectangle((80,80,944,944),radius=190,fill='#1769e0')
d.rounded_rectangle((218,218,806,806),radius=80,fill='white')
d.rectangle((310,310,714,714),fill='#dfeaff');d.rectangle((310,310,512,512),fill='#b5d0fa');d.rectangle((512,512,714,714),fill='#b5d0fa')
d.line((225,512,799,512),fill='#1769e0',width=36);d.line((512,225,512,799),fill='#1769e0',width=36)
im.save(assets/'app_icon_master.png')
sizes=[16,20,24,32,40,48,64,128,256]
im.save(assets/'app.ico',sizes=[(x,x) for x in sizes])
for x in [32,64,128,256,512]: im.resize((x,x),Image.Resampling.LANCZOS).save(icons/f'icon_{x}.png')
print('icons:', ','.join(map(str,sizes)))
