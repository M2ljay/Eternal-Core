import subprocess, os, math, random
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
exec(open('six.py').read().split("if __name__")[0])
S=1600
def svg(body,defs=''): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200" width="{S}" height="{S}"><defs>{defs}</defs>{body}</svg>'
def rast(name,s,rgba=False):
    open('_t.svg','w').write(s); subprocess.run(['rsvg-convert','_t.svg','-o','_t.png'],check=True)
    a=np.asarray(Image.open('_t.png').convert('RGBA')).astype(np.float32); os.remove('_t.png'); os.remove('_t.svg')
    return a if rgba else a[...,3]/255
def blurA(a,r): return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
yy,xx=np.mgrid[0:S,0:S].astype(np.float32); hx,hy=RC[0]/200*S,(RC[1]+2)/200*S
def hexrgb(h): return np.array([int(h[i:i+2],16) for i in (1,3,5)],np.float32)
def shade(mask,r,base,hi,light=(-0.3,-0.8,0.5),rim=None,rimk=1.4):
    h=np.clip(blurA(mask,r)*1.7,0,1); gy,gx=np.gradient(h)
    n=np.dstack([-gx*r*2.2,-gy*r*2.2,np.ones_like(h)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    Lv=np.array(light,np.float32); Lv/=np.linalg.norm(Lv); lam=np.clip((n*Lv).sum(2),0,1)
    hv=Lv+np.array([0,0,1],np.float32); hv/=np.linalg.norm(hv); spec=np.clip((n*hv).sum(2),0,1)**22
    col=np.array(base,np.float32)*(1.05-0.5*yy/S)[...,None]*(0.45+0.7*lam[...,None])+np.array(hi,np.float32)*spec[...,None]*1.6
    if rim is not None:
        dx,dy=hx-xx,hy-yy; d=np.sqrt(dx*dx+dy*dy)+1
        face=np.clip((n[...,0]*dx+n[...,1]*dy)/d,0,1)*np.clip(1-d/(S*0.5),0,1); col+=np.array(rim,np.float32)*(face**1.1)[...,None]*rimk
    return col
def hero(k):
    b=B[k]; c=hexrgb(b['c']); lt=hexrgb(b['lt']); dk=hexrgb(b['dk'])
    A=dict(lock=rast('l',svg(f'<path d="{keyhole(0)}" fill="#fff" mask="url(#k)"/>',M('k',f'<path d="{ko}" fill="#000"/>'+b['socket']))),
           back=rast('b',svg(f'<path d="{bp}" fill="#fff" mask="url(#b)"/>',M('b',f'<path d="{keyhole(GAP)}" fill="#000"/>'))),
           front=rast('f',svg(f'<path d="{fp}" fill="#fff"/>')))
    H=rast('h',svg(b['heart']),rgba=True); hm=H[...,3]/255; hc=H[...,:3]
    img=np.zeros((S,S,3),np.float32)
    random.seed(len(k)); sf=Image.new('L',(S,S),0); d=ImageDraw.Draw(sf)
    for _ in range(1100):
        x,y=random.uniform(0,S),random.uniform(0,S); r=random.choice([0.7,1,1.5,2]); d.ellipse([x-r,y-r,x+r,y+r],fill=random.randint(40,150))
    img+=np.asarray(sf,np.float32)[...,None]
    dist=np.sqrt((xx-hx)**2+(yy-hy)**2)/S
    img+=np.exp(-dist*5)[...,None]*c*0.42
    ring=np.clip(A['back']+A['front'],0,1)
    r_=math.radians(ROT); ocy=OCY/200*S; yp=-(xx-hx)*math.sin(r_)+(yy-ocy)*math.cos(r_)
    side=np.clip(0.5+yp/(S*0.06),0,1); side=side*side*(3-2*side); dim=(0.45+0.55*side)[...,None]
    RING=shade(ring,5,(205,212,224),(255,255,255),light=(-0.2,-0.9,0.45),rim=c,rimk=1.1)*dim
    img=img*(1-A['back'][...,None])+RING*A['back'][...,None]
    sh=np.roll(blurA(A['front'],13),28,axis=0)*0.7
    LOCK=shade(A['lock'],7,(196,204,218),(255,255,255),rim=c,rimk=1.1)
    beam=np.exp(-((xx-hx)/(S*0.07))**2)*np.clip((yy-hy)/(S*0.08),0,1)*np.exp(-np.clip(yy-hy,0,None)/(S*0.45))
    LOCK=LOCK*(1-beam[...,None]*0.15)+beam[...,None]*c*0.42
    LOCK*=(1-sh[...,None]*0.7)
    img=img*(1-A['lock'][...,None])+LOCK*A['lock'][...,None]
    # the heart: its own toned colours, given depth by a top-left sheen and an inner shade
    hh=np.clip(blurA(hm,4)*1.6,0,1); gy,gx=np.gradient(hh); sheen=np.clip(-(gx+gy)*30,0,1)
    HEART=hc*(0.78+0.22*hh[...,None])+lt*sheen[...,None]*0.3
    img=img*(1-hm[...,None])+np.clip(HEART,0,255)*hm[...,None]
    img+=blurA(hm,48)[...,None]*c*0.6+blurA(hm,14)[...,None]*c*0.25*(1-hm[...,None])
    if k=='eternal':   # the diamond's glints
        tip=P([MQ[0]],K,0.6)[0]; tx,ty=tip[0]/200*S,(tip[1]+2)/200*S
        for (gx_,gy_,L,w,a) in ((tx,ty,90,5,1.0),):
            g=Image.new('L',(S,S),0); dd=ImageDraw.Draw(g)
            dd.polygon([(gx_,gy_-L),(gx_+w,gy_),(gx_,gy_+L),(gx_-w,gy_)],fill=255); dd.polygon([(gx_-L*0.7,gy_),(gx_,gy_-w),(gx_+L*0.7,gy_),(gx_,gy_+w)],fill=255)
            gg=np.asarray(g.filter(ImageFilter.GaussianBlur(1.6)),np.float32)/255; img+=gg[...,None]*255*a+blurA(gg,10)[...,None]*lt*a*0.8
    img=img*(1-A['front'][...,None])+RING*A['front'][...,None]
    if b['world']:
        wx,wy=pt(WT); wm=rast('w',svg(f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="8.5" fill="#fff"/>')); wg=rast('g',svg(f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="{8.5+GAP}" fill="#fff"/>'))
        img*=(1-wg[...,None]*(1-wm[...,None]))
        wcx,wcy=wx/200*S,(wy+2)/200*S; wd=np.clip(np.sqrt((xx-wcx+0.3*8.5/200*S)**2+(yy-wcy+0.3*8.5/200*S)**2)/(8.5/200*S*1.3),0,1)[...,None]
        W_=lt*0.55*(1-wd)**2+c*np.clip(1.15-wd,0,1)+dk*wd**2*0.8
        img=img*(1-wm[...,None])+np.clip(W_,0,255)*wm[...,None]+blurA(wm,16)[...,None]*c*0.45
        if b.get('leaf'):
            LF=rast('lf',svg(leaf(wx,wy,'#0B0710')),rgba=True); la=LF[...,3:]/255
            img=img*(1-la)+LF[...,:3]*la
    im=Image.fromarray(np.clip(img,0,255).astype(np.uint8))
    bl=np.asarray(im.point(lambda v:max(0,v-195)*3).filter(ImageFilter.GaussianBlur(20)),np.float32)
    Image.fromarray(np.clip(np.asarray(im,np.float32)+bl*0.22,0,255).astype(np.uint8)).save(f'{k}-hero.png')
os.chdir('six')
OPTS={'aincrad-hp':('#3DDC84','#A8F5C8','#168A4C'),'aincrad-violet':('#8B6CFF','#C6B6FF','#4A2FB8'),'aincrad-sky':('#4F7CFF','#B3C6FF','#1E3FB0')}
base=dict(B['aincrad'])
for nk,(c_,l_,d_) in OPTS.items():
    v_=base['heart'].replace('#3E8BFF',c_).replace('#9CC4FF',l_).replace('#1A4FB8',d_)
    B[nk]=dict(base,c=c_,lt=l_,dk=d_,heart=v_)
for k in list(OPTS):
    hero(k); print(k)
