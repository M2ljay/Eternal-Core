from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math, random
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
def font(w,sz): return ImageFont.truetype(F+w+'.ttf', int(sz))
STEEL=(201,209,217); HINT=(154,164,174); CRIM=(215,38,61)
SS=3
def blur(l,r): return l.filter(ImageFilter.GaussianBlur(r))
def ell(cx,cy,rx,ry,rot,a0,a1,n=300):
    r=math.radians(rot); p=[]
    for i in range(n+1):
        t=math.radians(a0+(a1-a0)*i/n); x=rx*math.cos(t); y=ry*math.sin(t)
        p.append((cx+x*math.cos(r)-y*math.sin(r), cy+x*math.sin(r)+y*math.cos(r)))
    return p
def band(d,cx,cy,rx,ry,rot,a0,a1,w,fill):
    o=ell(cx,cy,rx+w/2,ry+w/2,rot,a0,a1); i=ell(cx,cy,rx-w/2,ry-w/2,rot,a0,a1); d.polygon(o+i[::-1],fill=fill)
def keyhole(d,cx,cy,R,top,bot,ht,hb,grow,fill):
    d.ellipse([cx-R-grow,cy-R-grow,cx+R+grow,cy+R+grow],fill=fill)
    d.polygon([(cx-ht-grow,top),(cx+ht+grow,top),(cx+hb+grow,bot+grow),(cx-hb-grow,bot+grow)],fill=fill)
def mark(S0, kind='eternal', glow=True):
    S=S0*SS; im=Image.new('RGBA',(S,S),(0,0,0,0)); cx,cy=S*0.5,S*0.36
    R=S*0.19; top=cy+R*0.55; bot=S*0.93; ht=S*0.075; hb=S*0.155; bw=S*0.03; rot=-16
    accent=(130,95,255) if kind=='eternal' else CRIM
    orx,ory=S*0.47,S*0.13; ow=S*0.022
    if glow:
        g=Image.new('RGBA',(S,S),(0,0,0,0)); keyhole(ImageDraw.Draw(g),cx,cy,R,top,bot,ht,hb,S*0.03,accent+(110,)); im.alpha_composite(blur(g,S*0.05))
    d=ImageDraw.Draw(im)
    # orbit, back half (behind the lock)
    band(d,cx,cy,orx,ory,rot,180,360,ow,(95,102,118,255))
    # lock plate bezel
    plate=Image.new('RGBA',(S,S),(0,0,0,0)); pd=ImageDraw.Draw(plate)
    keyhole(pd,cx,cy,R,top,bot,ht,hb,bw,(150,158,172,255))
    hl=Image.new('L',(S,S),0); hd=ImageDraw.Draw(hl)
    for y in range(S): hd.line([(0,y),(S,y)],fill=int(255*max(0,1-y/S*1.3)))
    plate.alpha_composite(Image.composite(Image.new('RGBA',(S,S),(235,240,248,255)),Image.new('RGBA',(S,S),(0,0,0,0)),hl).point(lambda v:v) if False else Image.new('RGBA',(S,S),(0,0,0,0)))
    im.alpha_composite(plate)
    # the window into space
    m=Image.new('L',(S,S),0); keyhole(ImageDraw.Draw(m),cx,cy,R,top,bot,ht,hb,0,255)
    sp=Image.new('RGBA',(S,S),(4,3,10,255)); sd=ImageDraw.Draw(sp)
    neb=Image.new('RGBA',(S,S),(0,0,0,0)); nd=ImageDraw.Draw(neb)
    nd.ellipse([cx-R*1.2,cy-R*1.1,cx+R*1.2,cy+R*1.3],fill=accent+(120,)); nd.ellipse([cx-hb,top+S*0.2,cx+hb,bot+S*0.1],fill=(60,30,120,90))
    sp.alpha_composite(blur(neb,S*0.06)); sd=ImageDraw.Draw(sp); random.seed(11)
    for _ in range(int(S*0.35)):
        x=random.uniform(cx-hb,cx+hb); y=random.uniform(cy-R,bot); r=random.choice([0.5,0.8,1.2,1.8])*S/1000*2
        v=random.randint(120,255); sd.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,255))
    # beam of light down the stem
    bm=Image.new('RGBA',(S,S),(0,0,0,0)); bd=ImageDraw.Draw(bm)
    for i in range(int(bot-cy)):
        f=i/(bot-cy); y=cy+i; half=S*(0.01+0.09*f); a=int(200*(1-f)**1.3)
        col=(255,255,255) if kind=='eternal' else (255,150,160)
        bd.line([(cx-half,y),(cx+half,y)],fill=col+(a,))
    sp.alpha_composite(blur(bm,S*0.012))
    hd=ImageDraw.Draw(sp)
    if kind=='core':
        # the reactor in the keyhole's head
        RR=R*0.86
        for k,(rr,w,n,gap,col) in enumerate([(RR*0.92,RR*0.13,10,9,CRIM),(RR*0.70,RR*0.08,16,6,STEEL),(RR*0.50,RR*0.07,1,0,CRIM)]):
            if n==1: band(hd,cx,cy,rr,rr,0,0,360,w,col+(255,))
            else:
                for j in range(n):
                    a0=j*360/n+gap/2-90; band(hd,cx,cy,rr,rr,0,a0,a0+360/n-gap,w,col+(255,))
        g=Image.new('RGBA',(S,S),(0,0,0,0)); ImageDraw.Draw(g).ellipse([cx-RR*0.55,cy-RR*0.55,cx+RR*0.55,cy+RR*0.55],fill=(255,90,110,200)); sp.alpha_composite(blur(g,RR*0.18))
        hd=ImageDraw.Draw(sp)
    sl=Image.new('RGBA',(S,S),(0,0,0,0)); sl.alpha_composite(sp); out=Image.new('RGBA',(S,S),(0,0,0,0)); out.paste(sl,(0,0),m); im.alpha_composite(out)
    d=ImageDraw.Draw(im)
    # star at the heart
    g=Image.new('RGBA',(S,S),(0,0,0,0)); ImageDraw.Draw(g).ellipse([cx-S*0.09,cy-S*0.09,cx+S*0.09,cy+S*0.09],fill=(255,255,255,160)); im.alpha_composite(blur(g,S*0.03)); d=ImageDraw.Draw(im)
    r=S*(0.04 if kind=='eternal' else 0.035); t=S*0.013; L=S*(0.15 if kind=='eternal' else 0.1)
    d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=(255,253,248))
    d.polygon([(cx,cy-L),(cx+t,cy),(cx,cy+L),(cx-t,cy)],fill=(255,255,255)); d.polygon([(cx-L,cy),(cx,cy-t),(cx+L,cy),(cx,cy+t)],fill=(255,255,255))
    # orbit, front half (in front of the lock)
    band(d,cx,cy,orx,ory,rot,0,180,ow,STEEL+(255,))
    if kind=='core':
        a=math.radians(25); x=orx*math.cos(a); y=ory*math.sin(a); rr=math.radians(rot)
        px,py=cx+x*math.cos(rr)-y*math.sin(rr), cy+x*math.sin(rr)+y*math.cos(rr); Rp=S*0.045
        d.ellipse([px-Rp*1.35,py-Rp*1.35,px+Rp*1.35,py+Rp*1.35],fill=(0,0,0,255))
        for k in range(int(Rp),0,-1):
            f=k/Rp; col=tuple(int((255,140,150)[i]*(1-f)+(150,12,36)[i]*f) for i in range(3)); o=-(Rp-k)*0.4
            d.ellipse([px+o-k,py+o-k,px+o+k,py+o+k],fill=col+(255,))
    return im.resize((S0,S0),Image.LANCZOS)
def tile(mk,S=1024):
    m=Image.new('L',(S,S),0); ImageDraw.Draw(m).rounded_rectangle([0,0,S-1,S-1],radius=int(S*0.22),fill=255)
    bg=Image.new('RGBA',(S,S),(10,10,14,255)); bg.alpha_composite(mk.resize((int(S*0.92),int(S*0.92)),Image.LANCZOS),(int(S*0.04),int(S*0.05)))
    t=Image.new('RGBA',(S,S),(0,0,0,0)); t.paste(bg,(0,0),m); return t
def lockup(mk,word,sub,W,H):
    im=Image.new('RGBA',(W,H),(0,0,0,0)); im.alpha_composite(mk.resize((H,H),Image.LANCZOS),(0,0)); d=ImageDraw.Draw(im); x=H*(1.12 if sub else 1.0)
    d.text((x,H*0.16),word,font=font('Bold',H*0.42),fill=STEEL)
    if sub: d.text((x+H*0.02,H*0.62),sub,font=font('Medium',H*0.13),fill=HINT)
    return im
sp=lambda s:' '.join(s)
E1=mark(1024,'eternal'); C1=mark(1024,'core')
E1.save('out/eternal-mark.png'); C1.save('out/core-mark.png'); tile(E1).save('out/eternal-app-icon.png'); tile(C1).save('out/core-app-icon.png')
lockup(E1,sp('ETERNAL'),None,1400,300).save('out/eternal-lockup.png'); lockup(C1,sp('CORE'),'by Eternal',1000,300).save('out/core-lockup.png')
W,H=2400,1500; B=Image.new('RGBA',(W,H),(0,0,0,255)); d=ImageDraw.Draw(B); random.seed(3)
for _ in range(900):
    x,y=random.uniform(0,W),random.uniform(0,H); v=random.randint(40,140); r=random.choice([0.6,1,1.4]); d.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,v+10))
d.text((80,50),'Eternal and Core: the lock',font=font('Bold',56),fill=STEEL)
d.text((80,118),'A keyhole cut into the dark, with space showing through. The orbit wraps the lock in 3D. Eternal\'s star sits in the head; Core\'s head holds its reactor.',font=font('Medium',26),fill=HINT)
def panel(x,y,w,h,t):
    d.rectangle([x,y,x+w,y+h],outline=(45,50,58),width=2); d.rectangle([x,y-14,x+50,y-10],fill=CRIM); d.text((x,y-58),t,font=font('Bold',30),fill=STEEL)
panel(80,240,700,760,'ETERNAL  (the maker)'); B.alpha_composite(mark(600,'eternal'),(130,250))
panel(850,240,700,760,'CORE  (the console)'); B.alpha_composite(mark(600,'core'),(900,250))
for px,w,s in ((80,'ETERNAL',None),(850,'CORE','by Eternal')):
    tw=d.textlength(sp(w),font=font('Bold',60)); d.text((px+350-tw/2,850),sp(w),font=font('Bold',60),fill=STEEL)
    if s: tw=d.textlength(s,font=font('Medium',26)); d.text((px+350-tw/2,925),s,font=font('Medium',26),fill=HINT)
panel(1620,240,700,360,'APP ICONS'); B.alpha_composite(tile(E1,260),(1680,300)); B.alpha_composite(tile(C1,260),(2000,300))
panel(1620,700,700,300,'SMALL SIZES  (128, 64, 32, 16 px)'); x=1660
for s in (128,64,32,16): B.alpha_composite(mark(s,'core',glow=s>=64),(x,850-s//2)); x+=s+50
panel(80,1110,2240,300,'LOCKUPS')
B.alpha_composite(lockup(E1,sp('ETERNAL'),None,1050,230),(140,1145)); B.alpha_composite(lockup(C1,sp('CORE'),'by Eternal',760,230),(1400,1145))
B.convert('RGB').save('out/Eternal-Core-lock.png'); print('ok')
