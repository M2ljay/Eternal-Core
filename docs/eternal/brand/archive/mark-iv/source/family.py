import math, subprocess, io
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
exec(open('emblem.py').read().split("open('core-emblem.svg'")[0])
def chamber(gid,c0,c1,c2,c3):
    return (f'<defs><radialGradient id="{gid}"><stop offset="0" stop-color="{c0}"/><stop offset="0.3" stop-color="{c1}"/>'
            f'<stop offset="0.62" stop-color="{c2}"/><stop offset="1" stop-color="{c3}"/></radialGradient></defs><circle cx="100" cy="100" r="58" fill="url(#{gid})"/>')
def heart_eternal(mono):
    if mono: return f'<path d="M100,50 L119,90 L100,128 L81,90 Z" fill="{mono}"/>'
    dark=chamber('ge','#3A1030','#24091E','#160612','#0B0710')
    return dark+('<path d="M100,48 L100,90 L80,90 Z" fill="#FF9AD4"/><path d="M100,48 L120,90 L100,90 Z" fill="#FF4FB4"/>'
                 '<path d="M80,90 L100,90 L100,128 Z" fill="#F0379F"/><path d="M120,90 L100,128 L100,90 Z" fill="#A0166A"/>')
def heart_aincrad(mono):
    v='M58,92 Q58,78 74,78 L126,78 Q142,78 142,92 L142,108 Q142,122 126,122 L110,122 Q104,122 100,114 Q96,122 90,122 L74,122 Q58,122 58,108 Z'
    if mono: return f'<path d="{v}" fill="{mono}"/>'
    return chamber('ga','#D46BFF','#B44CFF','#5B1FA8','#200B3D')+f'<path d="{v}" fill="#210C34" stroke="#E6C3FF" stroke-width="1.6"/><path d="M66,94 L134,94" stroke="#D294FF" stroke-width="5" stroke-linecap="round"/><path d="M66,94 L96,94" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>'
def heart_logpose(mono):
    needle='M100,70 L106,100 L100,130 L94,100 Z'
    if mono: return f'<circle cx="100" cy="100" r="42" fill="none" stroke="{mono}" stroke-width="7"/><path d="{needle}" fill="{mono}"/>'
    return (chamber('gl','#FFE2C2','#FF8A1F','#B04A06','#3A1704')+'<circle cx="100" cy="100" r="42" fill="#FFFFFF" fill-opacity="0.10" stroke="#FFD2A6" stroke-width="2"/>'
            '<path d="M100,70 L106,100 L100,100 Z" fill="#FFFFFF"/><path d="M100,70 L94,100 L100,100 Z" fill="#FFE2C2"/><path d="M94,100 L100,130 L106,100 Z" fill="#7A3A0A"/>'
            '<ellipse cx="86" cy="80" rx="11" ry="6" fill="#FFFFFF" fill-opacity="0.55" transform="rotate(-35 86 80)"/>')
def heart_netrunner(mono):
    def ch(x,col): return f'<path d="M{x},74 L{x+20},100 L{x},126 L{x+10},126 L{x+30},100 L{x+10},74 Z" fill="{col}"/>'
    if mono: return ch(62,mono)+ch(82,mono)+ch(102,mono)
    return chamber('gn','#F2FFA3','#D9F23A','#7A8C10','#1C2705')+ch(62,'#3A4048')+ch(82,'#D6DCE4')+ch(102,'#EAF892')
def heart_jarvis(mono):
    hs=[22,40,58,40,22]; out=''
    for i,h in enumerate(hs):
        x=70+i*15; col=mono or ('#FFFFFF' if i==2 else '#BFF0FF')
        out+=f'<rect x="{x-4.5}" y="{100-h/2}" width="9" height="{h}" rx="4.5" fill="{col}"/>'
    return out if mono else chamber('gj','#B8F2FF','#39D0FF','#0E6E96','#04202E')+out
def heart_core(mono):
    if mono: return segs(3,47,16,26,mono,-90)+segs(3,29,12,34,mono,-30)+f'<circle cx="100" cy="100" r="13" fill="{mono}"/>'
    return (chamber('gc','#FFFFFF','#FFB3C0',CR,'#6E0A1C')+segs(3,47,16,26,'#3E0510',-90).replace('/>',' stroke="#FF6F86" stroke-width="1.4" stroke-linejoin="round"/>')
            +segs(3,29,12,34,'#5A0A1A',-30).replace('/>',' stroke="#FF8A9A" stroke-width="1.2" stroke-linejoin="round"/>')+f'<circle cx="100" cy="100" r="15.5" fill="{CR}"/><circle cx="100" cy="100" r="12" fill="#FFFFFF"/>')
B=[('eternal','Eternal',heart_eternal,None,'#FF4FB4'),('core','Core',heart_core,'#E0314A','#E0314A'),('aincrad','Aincrad',heart_aincrad,'#B44CFF','#B44CFF'),
   ('log-pose','Log Pose',heart_logpose,'#FF8A1F','#FF8A1F'),('netrunner','Netrunner',heart_netrunner,'#D9F23A','#D9F23A'),('jarvis','Jarvis',heart_jarvis,'#39D0FF','#39D0FF')]
def mark(heart,world,bg=None,mono=None,orbit=True):
    lock=mono or PT
    b=f'<rect width="200" height="200" fill="{bg}"/>' if bg else ''
    if orbit: b+=arc(180,360,3.6,lock)
    b+=f'<circle cx="100" cy="100" r="74" fill="{lock}"/><circle cx="100" cy="100" r="64" fill="{(bg or "#000") if mono else NIGHT}"/>'
    b+=heart(mono)
    if orbit:
        b+=arc(0,180,15,bg or NIGHT)+arc(4,176,9,lock)
        if world:
            t=math.radians(25); x=RX*math.cos(t); y=RY*math.sin(t); r=math.radians(ROT)
            wx,wy=C[0]+x*math.cos(r)-y*math.sin(r), C[1]+12+x*math.sin(r)+y*math.cos(r)
            b+=f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="12.5" fill="{bg or NIGHT}"/><circle cx="{wx:.2f}" cy="{wy:.2f}" r="9" fill="{lock if mono else world}"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 212 212">{b}</svg>'
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/'; f=lambda w,s: ImageFont.truetype(F+f'Rajdhani-{w}.ttf',s)
def glowed(svgtxt,size,col):
    im=Image.new('RGBA',(size,size),(11,7,16,255)); c=size/2; r=size*0.30
    g=Image.new('RGBA',(size,size),(0,0,0,0)); rgb=tuple(int(col[i:i+2],16) for i in (1,3,5))
    ImageDraw.Draw(g).ellipse([c-r,c-r,c+r,c+r],fill=rgb+(130,)); im.alpha_composite(g.filter(ImageFilter.GaussianBlur(size*0.08)))
    e=png(svgtxt,int(size*0.86)); o=(size-e.width)//2; im.alpha_composite(e,(o,o)); return im
S=Image.new('RGB',(2400,860),(18,18,22)); d=ImageDraw.Draw(S)
d.text((60,36),'THE FAMILY  ·  every emblem on its own',font=f('Bold',52),fill=(230,232,238))
import os; os.makedirs('family',exist_ok=True)
for i,(slug,name,heart,world,col) in enumerate(B):
    x=60+i*388; y=130
    sv=mark(heart,world,'#0B0710'); open(f'family/{slug}-emblem.svg','w').write(mark(heart,world)); open(f'family/{slug}-emblem-night.svg','w').write(sv)
    open(f'family/{slug}-emblem-white.svg','w').write(mark(heart,world,'#000000','#FFFFFF'))
    g=glowed(sv,360,col); g.convert('RGB').save(f'family/{slug}-emblem-hero.png'); S.paste(g.convert('RGB'),(x,y))
    d.text((x,y+372),name,font=f('Bold',40),fill=(230,232,238)); d.text((x,y+418),col if world or slug=='eternal' else '',font=f('Medium',26),fill=tuple(int(col[k:k+2],16) for k in (1,3,5)))
    m=png(mark(heart,world,'#000000','#FFFFFF'),170); S.paste(m.convert('RGB'),(x,y+480))
    sx=x+190
    for sz in (64,32,16):
        t=png(sv,sz); S.paste(t.convert('RGB'),(sx,y+500)); sx+=sz+14
d.text((60,800),'Top: emblem with glow  ·  middle: one colour  ·  right: 64, 32 and 16 px.  Each heart becomes the head of the lock in its family mark; Eternal alone has no world on its orbit.',font=f('Medium',28),fill=(160,166,176))
S.save('/tmp/family-emblems.jpg',quality=88)
