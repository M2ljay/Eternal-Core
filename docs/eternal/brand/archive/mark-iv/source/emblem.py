import math, subprocess, io
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
PT='#D6DCE4'; NIGHT='#0B0710'; CR='#E0314A'; CRD='#9E1028'; CRL='#FF8A9A'; HOT='#FFE6EA'
C=(100,100)
def segs(n,r,w,gap,fill,phase):
    out=''
    for j in range(n):
        a0=math.radians(j*360/n+gap/2+phase); a1=math.radians((j+1)*360/n-gap/2+phase); ro,ri=r+w/2,r-w/2
        P=lambda R,a:(C[0]+R*math.cos(a),C[1]+R*math.sin(a)); p=[P(ro,a0),P(ro,a1),P(ri,a1),P(ri,a0)]
        out+=f'<path d="M{p[0][0]:.2f},{p[0][1]:.2f} A{ro},{ro} 0 0 1 {p[1][0]:.2f},{p[1][1]:.2f} L{p[2][0]:.2f},{p[2][1]:.2f} A{ri},{ri} 0 0 0 {p[3][0]:.2f},{p[3][1]:.2f} Z" fill="{f if False else fill}"/>'
    return out
ROT=-16; RX,RY=98,24
def arc(t0,t1,w,col,n=90):
    pts=[]
    for i in range(n+1):
        t=math.radians(t0+(t1-t0)*i/n); x=RX*math.cos(t); y=RY*math.sin(t); r=math.radians(ROT)
        pts.append((C[0]+x*math.cos(r)-y*math.sin(r), C[1]+12+x*math.sin(r)+y*math.cos(r)))
    d='M'+' L'.join(f'{x:.2f},{y:.2f}' for x,y in pts)
    return f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round"/>'
def emblem(bg=None, mono=None, orbit=True):
    lock=mono or PT
    b=f'<rect width="200" height="200" fill="{bg}"/>' if bg else ''
    if orbit: b+=arc(180,360,3.6,lock)            # back of the orbit, thin
    b+=f'<circle cx="100" cy="100" r="74" fill="{lock}"/>'   # housing
    b+=f'<circle cx="100" cy="100" r="64" fill="{bg or "#000" if mono else NIGHT}"/>'  # socket gap
    if mono:
        b+=segs(3,47,16,26,lock,-90)+segs(3,29,12,34,lock,-30)+f'<circle cx="100" cy="100" r="13" fill="{lock}"/>'
    else:
        b+=f'<defs><radialGradient id="g"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.3" stop-color="#FFB3C0"/><stop offset="0.62" stop-color="{CR}"/><stop offset="1" stop-color="#6E0A1C"/></radialGradient></defs>'
        b+=f'<circle cx="100" cy="100" r="58" fill="url(#g)"/>'
        b+=segs(3,47,16,26,'#3E0510',-90).replace('/>',' stroke="#FF6F86" stroke-width="1.4" stroke-linejoin="round"/>')
        b+=segs(3,29,12,34,'#5A0A1A',-30).replace('/>',' stroke="#FF8A9A" stroke-width="1.2" stroke-linejoin="round"/>')
        b+=f'<circle cx="100" cy="100" r="15.5" fill="{CR}"/><circle cx="100" cy="100" r="12" fill="#FFFFFF"/>'
    if orbit:
        b+=arc(0,180,15,bg or NIGHT)               # clean gap where the front band crosses
        b+=arc(4,176,9,lock)                       # front of the orbit, thick
        t=math.radians(25); x=RX*math.cos(t); y=RY*math.sin(t); r=math.radians(ROT)
        wx,wy=C[0]+x*math.cos(r)-y*math.sin(r), C[1]+12+x*math.sin(r)+y*math.cos(r)
        b+=f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="12.5" fill="{bg or NIGHT}"/><circle cx="{wx:.2f}" cy="{wy:.2f}" r="9" fill="{lock if mono else CR}"/>'
        if not mono: b+=f'<circle cx="{wx-2.8:.2f}" cy="{wy-2.8:.2f}" r="3.2" fill="{CRL}" opacity="0.8"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 212 212">{b}</svg>'
def png(svg,w):
    return Image.open(io.BytesIO(subprocess.run(['rsvg-convert','-w',str(w)],input=svg.encode(),capture_output=True).stdout)).convert('RGBA')
open('core-emblem.svg','w').write(emblem())
open('core-emblem-night.svg','w').write(emblem(NIGHT))
open('core-emblem-white.svg','w').write(emblem('#000000','#FFFFFF'))
open('core-emblem-plain.svg','w').write(emblem(NIGHT,orbit=False))
# hero: glow + light falling
def hero(size=1400):
    im=Image.new('RGBA',(size,size),(11,7,16,255))
    e=png(emblem(NIGHT),int(size*0.78)); o=(size-e.width)//2
    g=Image.new('RGBA',(size,size),(0,0,0,0)); d=ImageDraw.Draw(g); c=size/2; r=size*0.30
    d.ellipse([c-r,c-r,c+r,c+r],fill=(224,49,74,150)); g=g.filter(ImageFilter.GaussianBlur(size*0.08))
    im.alpha_composite(g); im.alpha_composite(e,(o,o))
    from PIL import ImageChops
    core=Image.new('RGB',(size,size),(0,0,0)); ImageDraw.Draw(core).ellipse([c-size*0.07,c-size*0.07,c+size*0.07,c+size*0.07],fill=(255,120,140))
    core=core.filter(ImageFilter.GaussianBlur(size*0.04))
    im=Image.merge('RGBA',(*ImageChops.add(im.convert('RGB'),core).split(),Image.new('L',(size,size),255)))
    return im
h=hero(); h.convert('RGB').save('core-emblem-hero.png')
# sheet
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/'
f=lambda w,s: ImageFont.truetype(F+f'Rajdhani-{w}.ttf',s)
S=Image.new('RGB',(2400,1500),(18,18,22)); d=ImageDraw.Draw(S)
d.text((60,40),'CORE  ·  the emblem on its own, and in the family',font=f('Bold',52),fill=(230,232,238))
hh=h.resize((900,900),Image.LANCZOS); S.paste(hh.convert('RGB'),(60,140))
d.text((60,1060),'Hero: boot, About, update screen',font=f('Medium',30),fill=(160,166,176))
fl=png(emblem(NIGHT),420); S.paste(fl.convert('RGB'),(1020,140)); d.text((1020,580),'Flat',font=f('Medium',30),fill=(160,166,176))
mw=png(emblem('#000000','#FFFFFF'),420); S.paste(mw.convert('RGB'),(1480,140)); d.text((1480,580),'One colour',font=f('Medium',30),fill=(160,166,176))
x=1940
for sz in (128,64,32,16):
    t=png(emblem(NIGHT),sz); S.paste(t.convert('RGB'),(x,160)); x+=sz+24
d.text((1940,330),'128 · 64 · 32 · 16 px',font=f('Medium',30),fill=(160,166,176))
fam=Image.open('/home/claude/scratch/logo/core2/core-mark.png').convert('RGBA').resize((560,560),Image.LANCZOS)
bgp=Image.new('RGBA',(560,560),(11,7,16,255)); bgp.alpha_composite(fam); S.paste(bgp.convert('RGB'),(1020,700))
d.text((1020,1270),'Family mark: the lock with the reactor as its heart',font=f('Medium',30),fill=(160,166,176))
pl=png(emblem(NIGHT,orbit=False),380); S.paste(pl.convert('RGB'),(1700,760)); d.text((1700,1160),'Reactor alone (tiny sizes,\nQuick Access tab)',font=f('Medium',30),fill=(160,166,176))
S.save('/tmp/core-emblem-sheet.jpg',quality=88)
