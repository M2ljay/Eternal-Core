import math, random, subprocess, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
exec(open('six.py').read().split("if __name__")[0])
W,H,FPS=1280,720,30; HS=720; X0=(W-HS)//2; Y0=0
U=lambda u,v:(X0+u/200*HS, Y0+(v+2)/200*HS)
rr=math.radians(ROT)
def orb(t):
    x=ORX*math.cos(t); y=ORY*math.sin(t); return U(CX+x*math.cos(rr)-y*math.sin(rr), OCY+x*math.sin(rr)+y*math.cos(rr))
# ---------- assets ----------
random.seed(3); bg=Image.new('RGB',(W,H),(6,4,10)); d=ImageDraw.Draw(bg)
for _ in range(900):
    x,y=random.uniform(0,W),random.uniform(0,H); v=random.randint(40,150); r=random.choice([0.6,0.9,1.3]); d.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,v+8))
feather=Image.new('L',(HS,HS),0); ImageDraw.Draw(feather).rectangle([70,40,HS-70,HS-40],fill=255); feather=feather.filter(ImageFilter.GaussianBlur(45))
def place(img):
    f=bg.copy(); f.paste(img.resize((HS,HS),Image.LANCZOS).convert('RGB'),(X0,Y0),feather); return f
ETERNAL=place(Image.open('six/eternal-hero.png')); CORE=place(Image.open('six/core-hero.png'))
open('_k.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200" width="{HS}" height="{HS}"><path d="{keyhole(1)}" fill="#fff"/></svg>')
subprocess.run(['rsvg-convert','_k.svg','-o','_k.png'],check=True)
LOCK=Image.new('L',(W,H),0); LOCK.paste(Image.open('_k.png').split()[3],(X0,Y0)); os.remove('_k.svg'); os.remove('_k.png')
def sphere(col,r):
    s=int(r*6); im=Image.new('RGBA',(s,s),(0,0,0,0)); c=np.array([int(col[i:i+2],16) for i in (1,3,5)],np.float32)
    yy,xx=np.mgrid[0:s,0:s].astype(np.float32); cx=cy=s/2; d=np.sqrt((xx-cx)**2+(yy-cy)**2)
    dl=np.sqrt((xx-cx+r*0.35)**2+(yy-cy+r*0.35)**2)/r
    body=(d<=r).astype(np.float32); shade=np.clip(1.25-dl*0.75,0.25,1.3)
    rgb=np.clip(c[None,None,:]*shade[...,None]+255*np.clip(0.6-dl,0,1)[...,None]*0.6,0,255)
    glow=np.exp(-np.clip(d-r,0,None)/(r*0.9))*(d>r)*0.55
    a=np.clip(body+glow,0,1); out=np.dstack([np.where(body[...,None]>0,rgb,c[None,None,:]),a*255]).astype(np.uint8)
    return Image.fromarray(out,'RGBA')
FAMC=[('#E0314A','core'),('#8B6CFF','aincrad'),('#FF8A1F','log-pose'),('#8CE43A','netrunner'),('#39D0FF','jarvis')]
SPR={c:sphere(c,22) for c,_ in FAMC}
def glint(img,x,y,L,a,col=(255,190,230)):
    g=Image.new('L',img.size,0); dd=ImageDraw.Draw(g); w=max(2,L*0.06)
    dd.polygon([(x,y-L),(x+w,y),(x,y+L),(x-w,y)],fill=255); dd.polygon([(x-L*0.75,y),(x,y-w),(x+L*0.75,y),(x,y+w)],fill=255)
    bloom=g.filter(ImageFilter.GaussianBlur(L*0.25)); dd.ellipse([x-L*0.12,y-L*0.12,x+L*0.12,y+L*0.12],fill=255)
    lay=Image.new('RGB',img.size,(0,0,0)); lay.paste(Image.new('RGB',img.size,col),(0,0),bloom); lay.paste(Image.new('RGB',img.size,(255,255,255)),(0,0),g)
    return ImageChops.add(img,Image.eval(lay,lambda v:int(v*a)))
HX,HY=U(*RC)
# Core with its reactor dark: heart region and its light dimmed
ca=np.asarray(CORE,np.float32); yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
dist=np.sqrt((xx-HX)**2+(yy-HY)**2)
glowmask=np.clip(1-(dist-10)/180,0,1)**1.5
beam=np.exp(-((xx-HX)/60)**2)*np.clip((yy-HY)/60,0,1)*np.clip(1-(yy-HY)/600,0,1)
dim=np.clip(glowmask+beam*0.8,0,1)[...,None]
COREDARK=ca*(1-dim*0.72)
heartR=13.5/200*HS; ang=(np.arctan2(yy-HY,xx-HX)+math.pi/2)%(2*math.pi)
inheart=(dist<heartR).astype(np.float32)
# ---------- Home mock ----------
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
def home_layer():
    im=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(im); f=lambda w,s: ImageFont.truetype(F+w+'.ttf',s)
    d.text((48,28),'Home',font=f('Bold',30),fill=(214,220,228)); d.text((W-220,26),'9:41',font=f('Bold',32),fill=(214,220,228)); d.text((W-140,34),'Thu · Dec 3',font=f('Medium',18),fill=(154,164,174))
    x=48
    for i in range(6):
        w,h=(300,420) if i==0 else (190,270); y=H-130-h
        d.rounded_rectangle([x,y,x+w,y+h],radius=10,fill=(42,47,54) if i else (26,29,33),outline=(60,66,76))
        if i==0: d.rectangle([x,y+h+8,x+w,y+h+12],fill=(224,49,74))
        x+=w+22
    d.text((48,H-70),'Favorites      Achievements      Club',font=f('SemiBold',22),fill=(154,164,174))
    return im
HOME=home_layer()
# ---------- timeline ----------
def ease(t): t=min(1,max(0,t)); return t*t*(3-2*t)

# new timing: Eternal 1.6 s, family 1.2 s, dive 0.6 s, CORE 2.6 s, Home 1.0 s
T1,T2,T3,T4,T5,T6=0.9,2.3,3.9,4.7,7.7,8.7
DUR=T6; N=int(DUR*FPS)
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
                    '-c:v','libx264','-crf','18','-preset','veryfast','-pix_fmt','yuv420p','anim/_boot.mp4'],stdin=subprocess.PIPE)
tc_front=math.pi/2
for i in range(N):
    t=i/FPS
    if t<T1:
        f=Image.blend(Image.new('RGB',(W,H)),bg,ease(t/T1)*0.6); f=glint(f,HX,HY,40+120*ease(t/T1),ease(t/(T1*0.6)))
    elif t<T2:
        u=(t-T1)/(T2-T1); k=ease(u/0.7); f=Image.blend(Image.blend(Image.new('RGB',(W,H)),bg,0.6),ETERNAL,k)
        head=-math.pi/2+u*2*math.pi; lay=Image.new('L',(W,H),0); dd=ImageDraw.Draw(lay)
        pts=[orb(head-j*0.04) for j in range(28)]
        for j in range(len(pts)-1): dd.line([pts[j],pts[j+1]],fill=int(255*(1-j/28)),width=int(9-j*0.25))
        if math.sin(head)<0: lay=ImageChops.multiply(lay,Image.eval(LOCK,lambda v:255-v))
        glow=lay.filter(ImageFilter.GaussianBlur(6)).point(lambda v,fa=min(1,ease(u/0.15))*(1-ease((u-0.7)/0.3)):int(v*fa))
        f=ImageChops.add(f,Image.merge('RGB',[glow,Image.eval(glow,lambda v:int(v*0.75)),Image.eval(glow,lambda v:int(v*0.9))])); f=glint(f,HX,HY,160-90*ease(u),max(0,1-ease(u/0.85)))
    elif t<T3:
        f=ETERNAL.copy(); u=(t-T2)/(T3-T2); s_=ease(u); a=ease(u/0.4)
        base=tc_front+(1-s_)*(-2.0*math.pi)
        for j in sorted(range(5),key=lambda j: math.sin(base+j*2*math.pi/5)):
            tt=base+j*2*math.pi/5; x,y=orb(tt); front=math.sin(tt)>0
            sc=0.75+0.25*(math.sin(tt)+1)/2; sp=SPR[FAMC[j][0]]; sp=sp.resize((int(sp.width*sc*0.8),)*2,Image.LANCZOS)
            alpha=sp.split()[3].point(lambda v:int(v*a*(1 if front else 0.55)))
            if front: f.paste(sp.convert('RGB'),(int(x-sp.width/2),int(y-sp.height/2)),alpha)
            else:
                m=Image.new('L',(W,H),0); m.paste(alpha,(int(x-sp.width/2),int(y-sp.height/2))); m=ImageChops.multiply(m,Image.eval(LOCK,lambda v:255-v))
                lay=Image.new('RGB',(W,H)); lay.paste(sp.convert('RGB'),(int(x-sp.width/2),int(y-sp.height/2))); f=Image.composite(lay,f,m)
    elif t<T4:
        u=(t-T3)/(T4-T3); s_=ease(u); x,y=orb(tc_front); z=1+s_*14
        f=ETERNAL.copy(); fade=1-ease(u/0.45)
        for j in sorted(range(1,5),key=lambda j: math.sin(tc_front+j*2*math.pi/5)):
            tt=tc_front+j*2*math.pi/5; xx_,yy_=orb(tt); front=math.sin(tt)>0; sc=0.75+0.25*(math.sin(tt)+1)/2
            spj=SPR[FAMC[j][0]].resize((int(SPR[FAMC[j][0]].width*sc*0.8),)*2,Image.LANCZOS)
            al=spj.split()[3].point(lambda v:int(v*fade*(1 if front else 0.55)))
            m=Image.new('L',(W,H),0); m.paste(al,(int(xx_-spj.width/2),int(yy_-spj.height/2)))
            if not front: m=ImageChops.multiply(m,Image.eval(LOCK,lambda v:255-v))
            lay=Image.new('RGB',(W,H)); lay.paste(spj.convert('RGB'),(int(xx_-spj.width/2),int(yy_-spj.height/2))); f=Image.composite(lay,f,m)
        sp=SPR['#E0314A'].resize((int(SPR['#E0314A'].width*0.8),)*2,Image.LANCZOS); f.paste(sp.convert('RGB'),(int(x-sp.width/2),int(y-sp.height/2)),sp.split()[3])
        cw,ch=W/z,H/z; f=f.resize((W,H),Image.BICUBIC,box=(x-cw*(x/W),y-ch*(y/H),x-cw*(x/W)+cw,y-ch*(y/H)+ch))
        f=Image.blend(f,Image.new('RGB',(W,H),(224,49,74)),ease((u-0.4)/0.6))
    elif t<T5:   # CORE, the longest beat: emerge, blades one by one, ignition, light floods, a breath
        c=t-T4                       # 0 .. 2.6 s
        c=c*2.6/3.0
        zf=1.7-0.7*ease(c/1.0)
        sweep=ease((c-0.35)/1.05)*2*math.pi
        lit=(ang<sweep).astype(np.float32)*inheart
        power=ease((c-1.5)/0.6)
        breath=0.06*math.sin(max(0,c-2.1)*math.pi/0.5) if c>2.1 else 0
        mix=np.clip(lit*0.85+power,0,1)[...,None]*dim+(1-dim)
        fa=COREDARK*(1-mix)+ca*mix
        flash=max(0,1-abs(c-1.45)/0.25)
        fa=fa+np.exp(-(dist/(18+50*power))**2)[...,None]*np.array([255,220,225])*(flash*0.95+breath*3)
        fa=fa*(1+breath*dim)
        f=Image.fromarray(np.clip(fa,0,255).astype(np.uint8))
        if zf>1.001:
            cw,ch=W/zf,H/zf; f=f.resize((W,H),Image.BICUBIC,box=(HX-cw*(HX/W),HY-ch*(HY/H),HX-cw*(HX/W)+cw,HY-ch*(HY/H)+ch))
        if c<0.35: f=Image.blend(Image.new('RGB',(W,H),(224,49,74)),f,ease(c/0.35))
    else:
        u=ease((t-T5)/0.9); f=Image.blend(CORE,bg,u)
        hl=HOME.copy(); hl.putalpha(HOME.split()[3].point(lambda v:int(v*u)))
        lay=Image.new('RGBA',(W,H),(0,0,0,0)); lay.paste(hl,(0,int(40*(1-u))),hl); f=f.convert('RGBA'); f.alpha_composite(lay); f=f.convert('RGB')
    p.stdin.write(f.tobytes())
p.stdin.close(); rc=p.wait()
if rc==0: os.replace('anim/_boot.mp4','anim/Core-boot-preview.mp4'); print('ok')
else: print('ffmpeg failed',rc)
