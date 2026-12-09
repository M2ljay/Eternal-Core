import subprocess, os
from PIL import Image, ImageDraw, ImageFont
os.chdir('/home/claude/scratch/logo/six')
Fn='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(Fn+w+'.ttf',s)
STEEL=(214,220,228); HINT=(154,164,174)
INFO=[('eternal','ETERNAL','The maker','Pink diamond','#FF4FB4'),('core','CORE','Console','Reactor','#E0314A'),('aincrad','AINCRAD','VR','Visor','#B44CFF'),
      ('log-pose','LOG POSE','Handheld','Glass orb','#FF8A1F'),('netrunner','NETRUNNER','Network, streaming, storage','Data chevrons','#D9F23A'),('jarvis','JARVIS','Assistant and home','Voice','#39D0FF')]
for k,*_ in INFO:
    subprocess.run(['rsvg-convert','-w','200',f'{k}.svg','-o',f'_{k}-f.png'],check=True); subprocess.run(['rsvg-convert','-w','40',f'{k}.svg','-o',f'_{k}-i.png'],check=True)
Bd=Image.new('RGBA',(2400,2140),(11,7,16,255)); d=ImageDraw.Draw(Bd)
d.text((80,40),'The Eternal family: every mark finished',font=f('Bold',56),fill=STEEL)
d.text((80,108),'Each branch gets what Core has: a heart drawn in tones of its colour, a lit world, and a hero render. Flat mark and app icon beside each.',font=f('Medium',26),fill=HINT)
for i,(k,n,role,heart,col) in enumerate(INFO):
    x=80+(i%3)*760; y=180+(i//3)*980; c=tuple(int(col[j:j+2],16) for j in (1,3,5))
    Bd.alpha_composite(Image.open(f'{k}-hero.png').convert('RGBA').resize((720,720),Image.LANCZOS),(x,y)); d.rectangle([x,y,x+719,y+719],outline=(52,46,62),width=2)
    Bd.alpha_composite(Image.open(f'_{k}-f.png').convert('RGBA'),(x+520,y+740))
    T=Image.new('RGBA',(64,64),(0,0,0,0)); m=Image.new('L',(64,64),0); ImageDraw.Draw(m).rounded_rectangle([0,0,63,63],radius=14,fill=255)
    tb=Image.new('RGBA',(64,64),(24,18,32,255)); tb.alpha_composite(Image.open(f'_{k}-i.png').convert('RGBA'),(12,14)); T.paste(tb,(0,0),m); Bd.alpha_composite(T,(x+440,y+800))
    d.rectangle([x,y+750,x+40,y+754],fill=c); d.text((x,y+764),n,font=f('Bold',40),fill=STEEL); d.text((x,y+816),role,font=f('SemiBold',26),fill=c)
    d.text((x,y+856),f'Heart: {heart}  ·  {col}',font=f('Medium',22),fill=HINT)
Bd.convert('RGB').save('../out/Eternal-family-heroes.png')
for k,*_ in INFO: os.remove(f'_{k}-f.png'); os.remove(f'_{k}-i.png')
im=Image.open('log-pose-hero.png'); im.crop((360,120,1340,900)).save('/tmp/lp.png'); print('ok')
