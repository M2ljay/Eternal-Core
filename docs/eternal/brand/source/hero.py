import numpy as np
from PIL import Image, ImageFilter
import random
def A(n): return np.asarray(Image.open(f'master/L-{n}.png').convert('RGBA'))[...,3].astype(np.float32)/255
S=2048
bez,front,back,inter,star=A('bezel'),A('front'),A('back'),A('interior'),A('star')
def blurA(a,r): return np.asarray(Image.fromarray((a*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
def shade(mask,r,base,hi,light=(-0.35,-0.75,0.55),inner=None):
    h=np.clip(blurA(mask,r)*1.7,0,1); gy,gx=np.gradient(h)
    n=np.dstack([-gx*r*2.2,-gy*r*2.2,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    L=np.array(light); L=L/np.linalg.norm(L); lam=np.clip((n*L).sum(2),0,1)
    hv=(L+np.array([0,0,1])); hv/=np.linalg.norm(hv); spec=np.clip((n*hv).sum(2),0,1)**18
    vg=(0.98-0.3*np.mgrid[0:S,0:S][0]/S)[...,None]
    col=base[None,None,:]*vg*(0.6+0.55*lam[...,None])+hi[None,None,:]*spec[...,None]*1.3
    if inner is not None:   # light from the star onto inward-facing edges
        cx,cy=inner; yy,xx=np.mgrid[0:S,0:S]; dx,dy=cx-xx,cy-yy; d=np.sqrt(dx*dx+dy*dy)+1
        face=np.clip((n[...,0]*dx+n[...,1]*dy)/d,0,1)*np.clip(1-d/(S*0.55),0,1)
        col+=np.array([170,140,255])[None,None,:]*(face**1.2)[...,None]*1.8
    return np.clip(col,0,255)
CX,CY=S*100/200,S*78/200
img=np.zeros((S,S,3),np.float32)
# faint starfield
random.seed(5); sf=Image.new('L',(S,S),0)
from PIL import ImageDraw; d=ImageDraw.Draw(sf)
for _ in range(1400):
    x,y=random.uniform(0,S),random.uniform(0,S); r=random.choice([0.8,1.2,1.8,2.5]); d.ellipse([x-r,y-r,x+r,y+r],fill=random.randint(40,150))
img+=np.asarray(sf,np.float32)[...,None]*np.array([0.85,0.88,1.0])
# outer violet halo behind the lock
halo=blurA(bez,120); img+=halo[...,None]*np.array([70,45,170])*1.1
# interior: deep space lit by the star
yy,xx=np.mgrid[0:S,0:S]; dd=np.sqrt((xx-CX)**2+(yy-CY)**2)/S
spc=np.dstack([np.clip(95*np.exp(-dd*7)+4,0,255),np.clip(55*np.exp(-dd*7)+3,0,255),np.clip(230*np.exp(-dd*6)+12,0,255)])
neb=Image.effect_noise((S//16,S//16),60).resize((S,S),Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))
spc*=(0.55+0.9*np.asarray(neb,np.float32)[...,None]/255)
random.seed(9); st=Image.new('L',(S,S),0); d=ImageDraw.Draw(st)
for _ in range(160):
    x,y=random.uniform(0,S),random.uniform(0,S); r=random.choice([1,1.5,2,3]); d.ellipse([x-r,y-r,x+r,y+r],fill=random.randint(90,230))
spc+=np.asarray(st,np.float32)[...,None]
# shadow of the front orbit cast down onto the lock
sh=np.roll(blurA(front,18),40,axis=0)*0.75
img=img*(1-inter[...,None])+spc*inter[...,None]*(1-sh[...,None])
# back orbit
import math
r_=math.radians(-16); yp=-(xx-CX)*math.sin(r_)+(yy-CY)*math.cos(r_)
side=np.clip(0.5+yp/(S*0.24*0.6),0,1); side=side*side*(3-2*side); dim=(0.55+0.45*side)[...,None]
ring=np.clip(back+front,0,1)
RING=shade(ring,7,np.array([215,222,234]),np.array([255,255,255]),light=(-0.2,-0.9,0.45))*dim
bk=RING
img=img*(1-back[...,None])+bk*back[...,None]
# machined bezel, lit from above and from the star inside
bz=shade(bez,7,np.array([200,207,220]),np.array([255,255,255]),inner=(CX,CY))*(1-sh[...,None]*0.8)
img=img*(1-bez[...,None])+bz*bez[...,None]
# star with bloom
img+=blurA(star,60)[...,None]*np.array([170,140,255])*1.0+blurA(star,10)[...,None]*np.array([255,240,255])*0.35
img=img*(1-star[...,None])+255*star[...,None]
# front orbit: polished ring
fr=RING
img=img*(1-front[...,None])+fr*front[...,None]
# overall bloom
im=Image.fromarray(np.clip(img,0,255).astype(np.uint8))
bl=np.asarray(im.point(lambda v: max(0,v-200)*3).filter(ImageFilter.GaussianBlur(30)),np.float32)
out=np.clip(np.asarray(im,np.float32)+bl*0.3,0,255).astype(np.uint8)
Image.fromarray(out).resize((1024,1024),Image.LANCZOS).save('master/eternal-hero.png'); print('ok')
