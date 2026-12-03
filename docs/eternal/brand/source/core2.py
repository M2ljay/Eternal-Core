import subprocess, os, math
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageFont
exec(open('core.py').read().split("os.chdir('core')")[0])
def turbine(disc,outer,inner,core):
    # Core's own reactor: a glowing chamber, three outer blades, three inner blades turned 60 degrees, a hot core
    return (f'<circle cx="{RC[0]}" cy="{RC[1]}" r="11" fill="{disc}"/>'
            +segs_c(3,8.7,3.2,26,outer,-90)+segs_c(3,5.4,2.4,34,inner,-30)
            +f'<circle cx="{RC[0]}" cy="{RC[1]}" r="2.9" fill="{core}"/>')
def core_mark2(lock,bg=None,mono=False):
    socket=f'<circle cx="{RC[0]}" cy="{RC[1]}" r="12.9" fill="#000"/>'
    wx,wy=pt(WT); Rw=8.5
    defs=M('k',f'<path d="{ko}" fill="#000"/>'+socket)+M('b',f'<path d="{keyhole(GAP)}" fill="#000"/>')
    body=(f'<rect x="-60" y="-60" width="320" height="320" fill="{bg}"/>' if bg else '')
    body+=f'<path d="{bp}" fill="{lock}" mask="url(#b)"/><path d="{keyhole(0)}" fill="{lock}" mask="url(#k)"/>'
    body+=(turbine(lock,bg or '#000',bg or '#000',bg or '#000') if mono else turbine(CR,CRD,CRD,HOT))
    body+=f'<path d="{fp}" fill="{lock}"/><circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw+GAP}" fill="{bg or "#0B0710"}"/><circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw}" fill="{lock if mono else CR}"/>'
    if not mono: body+=f'<circle cx="{wx-2.6:.2f}" cy="{wy-2.6:.2f}" r="3.2" fill="{CRL}" opacity="0.8"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200"><defs>{defs}</defs>{body}</svg>'
os.makedirs('core2',exist_ok=True); os.chdir('core2')
open('core-mark.svg','w').write(core_mark2(PT)); open('core-mark-night.svg','w').write(core_mark2(PT,'#0B0710'))
open('core-mark-white.svg','w').write(core_mark2('#FFFFFF','#000000',True))
R=lambda n,w,o: subprocess.run(['rsvg-convert','-w',str(w),n,'-o',o],check=True)
R('core-mark-night.svg',560,'flat.png'); R('core-mark-white.svg',240,'mono.png'); R('core-mark.svg',64,'i64.png'); R('core-mark.svg',32,'i32.png'); R('core-mark.svg',1024,'core-mark.png')
# ---------- hero render: layer masks ----------
S=2048
def svg(body,defs=''): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200" width="{S}" height="{S}"><defs>{defs}</defs>{body}</svg>'
socket=f'<circle cx="{RC[0]}" cy="{RC[1]}" r="12.9" fill="#000"/>'
wx,wy=pt(WT)
L={'lock':svg(f'<path d="{keyhole(0)}" fill="#fff" mask="url(#k)"/>',M('k',f'<path d="{ko}" fill="#000"/>'+socket)),
   'back':svg(f'<path d="{bp}" fill="#fff" mask="url(#b)"/>',M('b',f'<path d="{keyhole(GAP)}" fill="#000"/>')),
   'front':svg(f'<path d="{fp}" fill="#fff"/>'),
   'chamber':svg(f'<circle cx="{RC[0]}" cy="{RC[1]}" r="11" fill="#fff"/>'),
   'blades':svg(segs_c(3,8.7,3.2,26,'#fff',-90)+segs_c(3,5.4,2.4,34,'#fff',-30)),
   'core':svg(f'<circle cx="{RC[0]}" cy="{RC[1]}" r="2.9" fill="#fff"/>'),
   'world':svg(f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="8.5" fill="#fff"/>'),
   'worldgap':svg(f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="{8.5+GAP}" fill="#fff"/>')}
A={}
for k,v in L.items():
    open(f'L{k}.svg','w').write(v); R(f'L{k}.svg',S,f'L{k}.png')
    A[k]=np.asarray(Image.open(f'L{k}.png').convert('RGBA'))[...,3].astype(np.float32)/255; os.remove(f'L{k}.png')
def blurA(a,r): return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
yy,xx=np.mgrid[0:S,0:S].astype(np.float32); cx_,cy_=RC[0]/200*S,(RC[1]+2)/200*S
def shade(mask,r,base,hi,light=(-0.3,-0.8,0.5),rim=None,rimk=1.6):
    h=np.clip(blurA(mask,r)*1.7,0,1); gy,gx=np.gradient(h)
    n=np.dstack([-gx*r*2.2,-gy*r*2.2,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    Lv=np.array(light,np.float32); Lv/=np.linalg.norm(Lv); lam=np.clip((n*Lv).sum(2),0,1)
    hv=Lv+np.array([0,0,1],np.float32); hv/=np.linalg.norm(hv); spec=np.clip((n*hv).sum(2),0,1)**22
    col=np.array(base,np.float32)*(1.05-0.5*yy/S)[...,None]*(0.45+0.7*lam[...,None])+np.array(hi,np.float32)*spec[...,None]*1.6
    if rim is not None:
        dx,dy=cx_-xx,cy_-yy; d=np.sqrt(dx*dx+dy*dy)+1
        face=np.clip((n[...,0]*dx+n[...,1]*dy)/d,0,1)*np.clip(1-d/(S*0.5),0,1); col+=np.array(rim,np.float32)*(face**1.1)[...,None]*rimk
    return col
img=np.zeros((S,S,3),np.float32)
import random; random.seed(7); sf=Image.new('L',(S,S),0); dd=ImageDraw.Draw(sf)
for _ in range(1400):
    x,y=random.uniform(0,S),random.uniform(0,S); r=random.choice([0.8,1.2,1.8,2.4]); dd.ellipse([x-r,y-r,x+r,y+r],fill=random.randint(40,150))
img+=np.asarray(sf,np.float32)[...,None]
dist=np.sqrt((xx-cx_)**2+(yy-cy_)**2)/S
img+=np.exp(-dist*5)[...,None]*np.array([120,15,30])
ring=np.clip(A['back']+A['front'],0,1)
r_=math.radians(ROT); ocy=OCY/200*S; yp=-(xx-cx_)*math.sin(r_)+(yy-ocy)*math.cos(r_)
side=np.clip(0.5+yp/(S*0.06),0,1); side=side*side*(3-2*side); dim=(0.45+0.55*side)[...,None]
RING=shade(ring,6,(205,212,224),(255,255,255),light=(-0.2,-0.9,0.45),rim=(255,70,90))*dim
img=img*(1-A['back'][...,None])+RING*A['back'][...,None]
sh=np.roll(blurA(A['front'],16),36,axis=0)*0.7
LOCK=shade(A['lock'],9,(196,204,218),(255,255,255),rim=(255,60,80),rimk=1.3)
beam=np.exp(-((xx-cx_)/(S*0.07))**2)*np.clip((yy-cy_)/(S*0.08),0,1)*np.exp(-np.clip(yy-cy_,0,None)/(S*0.45))
LOCK=LOCK*(1-beam[...,None]*0.15)+beam[...,None]*np.array([255,60,85])*0.45
LOCK*=(1-sh[...,None]*0.7)
img=img*(1-A['lock'][...,None])+LOCK*A['lock'][...,None]
# the chamber: glowing, hot white in the centre fading to deep crimson at the rim
ch=A['chamber']; rr=dist/(11/200)
glow=np.dstack([np.clip(255-40*rr,0,255),np.clip(235*np.exp(-rr*2.6)+20,0,255),np.clip(235*np.exp(-rr*2.8)+30,0,255)])
glow*=np.clip(1.05-0.7*rr,0.25,1.1)[...,None]
img=img*(1-ch[...,None])+glow*ch[...,None]
# blades: dark crimson machined metal over the light, edges catching it
BL=shade(A['blades'],3,(70,14,24),(255,150,165),rim=(255,90,110),rimk=1.1)
img=img*(1-A['blades'][...,None])+BL*A['blades'][...,None]
img=img*(1-A['core'][...,None])+np.array([255,245,247])*A['core'][...,None]
img+=blurA(ch,60)[...,None]*np.array([255,40,70])*0.55*(1-A['blades'][...,None]*0.8)+blurA(A['core'],14)[...,None]*np.array([255,200,210])*0.6*(1-A['blades'][...,None])
img=img*(1-A['front'][...,None])+RING*A['front'][...,None]
# the world
img=img*(1-A['worldgap'][...,None]*(1-A['world'][...,None]))
wcx,wcy=wx/200*S,(wy+2)/200*S; wd=np.sqrt((xx-wcx+18)**2+(yy-wcy+18)**2)/(8.5/200*S)
W_=np.dstack([np.clip(255-60*wd,90,255),np.clip(120-70*wd,10,255),np.clip(135-70*wd,20,255)])
img=img*(1-A['world'][...,None])+W_*A['world'][...,None]+blurA(A['world'],20)[...,None]*np.array([200,20,40])*0.5
im=Image.fromarray(np.clip(img,0,255).astype(np.uint8))
bl=np.asarray(im.point(lambda v:max(0,v-195)*3).filter(ImageFilter.GaussianBlur(26)),np.float32)
Image.fromarray(np.clip(np.asarray(im,np.float32)+bl*0.2,0,255).astype(np.uint8)).resize((1100,1100),Image.LANCZOS).save('core-hero.png')
# ---------- board ----------
Fn='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(Fn+w+'.ttf',s)
STEEL=(214,220,228); HINT=(154,164,174); CRc=(224,49,74)
Bd=Image.new('RGBA',(2400,1300),(11,7,16,255)); d=ImageDraw.Draw(Bd)
d.text((80,40),'Core: the reactor, pushed further',font=f('Bold',56),fill=STEEL)
d.text((80,108),'Core\'s own reactor: a glowing chamber, three outer blades and three inner blades turned against them, around a white-hot core.',font=f('Medium',26),fill=HINT)
d.rectangle([80,180,700,800],outline=(52,46,62),width=2); Bd.alpha_composite(Image.open('flat.png').convert('RGBA'),(110,210))
d.text((80,830),'FLAT MARK',font=f('Bold',30),fill=STEEL)
d.rectangle([80,900,320,1140],fill=(0,0,0)); Bd.alpha_composite(Image.open('mono.png').convert('RGBA'),(80,900))
Bd.alpha_composite(Image.open('i64.png').convert('RGBA'),(380,990)); Bd.alpha_composite(Image.open('i32.png').convert('RGBA'),(480,1006))
d.text((80,1160),'One colour · 64 px · 32 px',font=f('Medium',22),fill=HINT)
Bd.alpha_composite(Image.open('core-hero.png').convert('RGBA').resize((1080,1080),Image.LANCZOS),(1240,180))
d.text((780,200),'HERO RENDER',font=f('Bold',30),fill=STEEL)
d.multiline_text((780,250),'Boot screen, About,\nthe end of the opening\nsequence.\n\nThe chamber glows; the\nblades are dark crimson\nmetal catching its light;\nthe light falls down the\nplatinum stem.',font=f('Medium',24),fill=HINT,spacing=8)
Bd.convert('RGB').save('../out/Core-reactor-final.png'); print('ok')
