import math, subprocess, os, random
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
exec(open('fam2.py').read().split("ROWS=[")[0])
S=2048; SC=1.08
MQ=[(0,-16),(6.5,-8.5),(9.5,0),(6.5,8.5),(0,15),(-6.5,8.5),(-9.5,0),(-6.5,-8.5)]
P=lambda pts,k=SC,dy=0:[(CX+x*k,GY+y*k+dy) for x,y in pts]
def pth(pts): return 'M'+' L'.join(f'{x:.3f},{y:.3f}' for x,y in pts)+' Z'
fp=band(-0.03,PI+0.03,taper); ko=band(-0.03,PI+0.03,taper,GAP); bp=band(PI,2*PI,taper)
cut=pth(P(MQ,SC*1.16)); gem=pth(P(MQ))
def svg(body,defs=''): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200" width="{S}" height="{S}"><defs>{defs}</defs>{body}</svg>'
M=lambda i,inner: f'<mask id="{i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/>{inner}</mask>'
layers={
 'lock': svg(f'<path d="{keyhole(0)}" fill="#fff" mask="url(#k)"/>',M('k',f'<path d="{ko}" fill="#000"/><path d="{cut}" fill="#000"/>')),
 'back': svg(f'<path d="{bp}" fill="#fff" mask="url(#b)"/>',M('b',f'<path d="{keyhole(GAP)}" fill="#000"/>')),
 'front':svg(f'<path d="{fp}" fill="#fff"/>'),
 'gemall':svg(f'<path d="{gem}" fill="#fff" mask="url(#g)"/>',M('g',f'<path d="{ko}" fill="#000"/>')),
 'socket':svg(f'<path d="{cut}" fill="#fff" mask="url(#g)"/>',M('g',f'<path d="{ko}" fill="#000"/>')),
}
# facets: fan from a point just above centre to each edge, plus a table
C=(0,-1.5); n=len(MQ)
for j in range(n):
    a,b=MQ[j],MQ[(j+1)%n]; layers[f'f{j}']=svg(f'<path d="{pth(P([a,b,C]))}" fill="#fff"/>')
layers['table']=svg(f'<path d="{pth(P([(x*0.42,y*0.42-1) for x,y in MQ]))}" fill="#fff"/>')
os.chdir('hero2')
A={}
for k,v in layers.items():
    open(f'{k}.svg','w').write(v); subprocess.run(['rsvg-convert',f'{k}.svg','-o',f'{k}.png'],check=True)
    A[k]=np.asarray(Image.open(f'{k}.png').convert('RGBA'))[...,3].astype(np.float32)/255
def blurA(a,r): return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
yy,xx=np.mgrid[0:S,0:S].astype(np.float32)
gx_,gy_=CX/200*S,(GY+2)/200*S
def shade(mask,r,base,hi,light=(-0.3,-0.8,0.5),rim=None):
    h=np.clip(blurA(mask,r)*1.7,0,1); gy,gx=np.gradient(h)
    nrm=np.dstack([-gx*r*2.2,-gy*r*2.2,np.ones_like(h)]); nrm/=np.linalg.norm(nrm,axis=2,keepdims=True)
    L=np.array(light,np.float32); L/=np.linalg.norm(L); lam=np.clip((nrm*L).sum(2),0,1)
    hv=L+np.array([0,0,1],np.float32); hv/=np.linalg.norm(hv); spec=np.clip((nrm*hv).sum(2),0,1)**22
    vg=(1.05-0.55*yy/S)[...,None]
    col=np.array(base,np.float32)*vg*(0.45+0.7*lam[...,None])+np.array(hi,np.float32)*spec[...,None]*1.6
    if rim is not None:
        dx,dy=gx_-xx,gy_-yy; d=np.sqrt(dx*dx+dy*dy)+1
        face=np.clip((nrm[...,0]*dx+nrm[...,1]*dy)/d,0,1)*np.clip(1-d/(S*0.5),0,1)
        col+=np.array(rim,np.float32)*(face**1.1)[...,None]*1.6
    return col
img=np.zeros((S,S,3),np.float32)
# space: deep black with pink and steel-blue haze
random.seed(4); sf=Image.new('L',(S,S),0); d=ImageDraw.Draw(sf)
for _ in range(1500):
    x,y=random.uniform(0,S),random.uniform(0,S); r=random.choice([0.8,1.2,1.8,2.4]); d.ellipse([x-r,y-r,x+r,y+r],fill=random.randint(40,160))
img+=np.asarray(sf,np.float32)[...,None]*np.array([0.95,0.9,1.0])
neb=np.asarray(Image.effect_noise((S//32,S//32),80).resize((S,S),Image.BICUBIC).filter(ImageFilter.GaussianBlur(60)),np.float32)/255
dd=np.sqrt((xx-gx_)**2+(yy-gy_)**2)/S
img+=(np.exp(-dd*3.2)*neb)[...,None]*np.array([150,40,120])*0.9
img+=(np.clip(yy/S-0.45,0,1)*neb)[...,None]*np.array([40,70,120])*0.8
img+=np.exp(-dd*6)[...,None]*np.array([120,30,110])
# rear orbit
ring=np.clip(A['back']+A['front'],0,1)
r_=math.radians(ROT); ocy=OCY/200*S; yp=-(xx-gx_)*math.sin(r_)+(yy-ocy)*math.cos(r_)
side=np.clip(0.5+yp/(S*0.06),0,1); side=side*side*(3-2*side); dim=(0.45+0.55*side)[...,None]
RING=shade(ring,6,(160,125,190),(255,245,255),light=(-0.2,-0.9,0.45),rim=(255,90,190))*dim
img=img*(1-A['back'][...,None])+RING*A['back'][...,None]
# the lock: violet-black polished metal, lit pink from the stone
sh=np.roll(blurA(A['front'],16),36,axis=0)*0.7
LOCK=shade(A['lock'],9,(92,62,122),(255,235,255),rim=(255,80,180))
beam=np.exp(-((xx-gx_)/(S*0.07))**2)*np.clip((yy-gy_)/(S*0.08),0,1)*np.exp(-np.clip(yy-gy_,0,None)/(S*0.45))
LOCK+=beam[...,None]*np.array([255,90,190])*0.55*(1-sh[...,None]*0.75)
img=img*(1-A['lock'][...,None])+LOCK*A['lock'][...,None]
# socket: dark setting around the stone
img=img*(1-A['socket'][...,None]*0.92)
# the pink diamond: facets at different brightness, table brightest
gem=A['gemall']; G=np.zeros_like(img)
vals=[1.0,0.62,0.45,0.75,0.95,0.55,0.38,0.82]
for j,v in enumerate(vals): G+=A[f'f{j}'][...,None]*np.array([255,95,190])*v
G=G*(1-A['table'][...,None])+A['table'][...,None]*np.array([255,170,225])
edges=np.clip(blurA(gem,2)-blurA(gem,1)*0.98,0,1)*0
G=np.clip(G,0,255)
img=img*(1-gem[...,None])+G*gem[...,None]
# glow of the stone and two sharp glints at its tips
img+=blurA(gem,70)[...,None]*np.array([255,60,170])*0.9+blurA(gem,22)[...,None]*np.array([255,120,200])*0.5
def glint(cx,cy,L,w,a):
    g=Image.new('L',(S,S),0); dd_=ImageDraw.Draw(g)
    dd_.polygon([(cx,cy-L),(cx+w,cy),(cx,cy+L),(cx-w,cy)],fill=255); dd_.polygon([(cx-L*0.7,cy),(cx,cy-w),(cx+L*0.7,cy),(cx,cy+w)],fill=255)
    gg=np.asarray(g.filter(ImageFilter.GaussianBlur(2)),np.float32)/255
    return gg[...,None]*np.array([255,240,250])*a+blurA(gg,14)[...,None]*np.array([255,140,220])*a*0.8
tip=P([MQ[0]])[0]; tx,ty=tip[0]/200*S,(tip[1]+2)/200*S
img+=glint(tx,ty,110,7,1.0)
side_=P([MQ[2]])[0]; img+=glint(side_[0]/200*S,(side_[1]+2)/200*S,55,4,0.7)
# front orbit over everything
img=img*(1-A['front'][...,None])+RING*A['front'][...,None]
im=Image.fromarray(np.clip(img,0,255).astype(np.uint8))
bl=np.asarray(im.point(lambda v:max(0,v-190)*3).filter(ImageFilter.GaussianBlur(28)),np.float32)
out=np.clip(np.asarray(im,np.float32)+bl*0.35,0,255).astype(np.uint8)
Image.fromarray(out).resize((1200,1200),Image.LANCZOS).save('../out/Eternal-hero-diamond.png'); print('ok')
