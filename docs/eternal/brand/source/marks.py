from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
def font(w,sz): return ImageFont.truetype(F+w+'.ttf', int(sz))
STEEL=(201,209,217); HINT=(154,164,174); CRIM=(215,38,61); VIO=(120,90,255)
SS=4
def ell(cx,cy,rx,ry,rot,a0,a1,n=400):
    r=math.radians(rot); pts=[]
    for i in range(n+1):
        t=math.radians(a0+(a1-a0)*i/n); x=rx*math.cos(t); y=ry*math.sin(t)
        pts.append((cx+x*math.cos(r)-y*math.sin(r), cy+x*math.sin(r)+y*math.cos(r)))
    return pts
def band(d,cx,cy,rx,ry,rot,a0,a1,w,fill):
    o=ell(cx,cy,rx+w/2,ry+w/2,rot,a0,a1); i=ell(cx,cy,rx-w/2,ry-w/2,rot,a0,a1)
    d.polygon(o+i[::-1],fill=fill)
def blur(layer,r): return layer.filter(ImageFilter.GaussianBlur(r))
def mark(S0, world=None, glow=True):
    S=S0*SS; im=Image.new('RGBA',(S,S),(0,0,0,0)); cx,cy=S*0.5,S*0.38
    rx,ry,rot=S*0.34,S*0.21,-14; w=max(2,int(S*0.032))
    if glow:
        g=Image.new('RGBA',(S,S),(0,0,0,0)); ImageDraw.Draw(g).ellipse([cx-S*0.3,cy-S*0.24,cx+S*0.3,cy+S*0.26],fill=VIO+(70,)); im.alpha_composite(blur(g,S*0.08))
    # stem: the star's beam falling into the keyhole
    st=Image.new('RGBA',(S,S),(0,0,0,0)); sd=ImageDraw.Draw(st); top=cy+S*0.05; bot=S*0.95
    for i in range(int(bot-top)):
        f=i/(bot-top); y=top+i; half=S*(0.018+0.11*f); a=int(255*(1-f*0.55))
        col=(int(255-70*f),int(255-110*f),255)
        sd.line([(cx-half,y),(cx+half,y)],fill=col+(a,))
    if glow: im.alpha_composite(blur(st,S*0.02))
    im.alpha_composite(st)
    d=ImageDraw.Draw(im)
    # back half of orbit (behind star), dimmer
    band(d,cx,cy,rx,ry,rot,180,360,w,(110,118,140,255))
    # star
    if glow:
        g=Image.new('RGBA',(S,S),(0,0,0,0)); gd=ImageDraw.Draw(g); gd.ellipse([cx-S*0.12,cy-S*0.12,cx+S*0.12,cy+S*0.12],fill=(255,255,255,140)); im.alpha_composite(blur(g,S*0.04)); d=ImageDraw.Draw(im)
    r=S*0.055; t=S*0.016; L=S*0.17
    d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=(255,253,248))
    d.polygon([(cx,cy-L),(cx+t,cy),(cx,cy+L*0.6),(cx-t,cy)],fill=(255,255,255))
    d.polygon([(cx-L*0.9,cy),(cx,cy-t),(cx+L*0.9,cy),(cx,cy+t)],fill=(255,255,255))
    # front half of orbit, bright, passing in front of the stem
    band(d,cx,cy,rx,ry,rot,0,180,w,STEEL+(255,))
    if world:
        a=math.radians(40); x=rx*math.cos(a); y=ry*math.sin(a); rr=math.radians(rot)
        px,py=cx+x*math.cos(rr)-y*math.sin(rr), cy+x*math.sin(rr)+y*math.cos(rr); R=S*0.075
        lit,dark=world
        if glow:
            g=Image.new('RGBA',(S,S),(0,0,0,0)); ImageDraw.Draw(g).ellipse([px-R*1.8,py-R*1.8,px+R*1.8,py+R*1.8],fill=dark+(150,)); im.alpha_composite(blur(g,R*0.6)); d=ImageDraw.Draw(im)
        d.ellipse([px-R-w*0.45,py-R-w*0.45,px+R+w*0.45,py+R+w*0.45],fill=(0,0,0,255))  # clear gap around world
        for k in range(int(R),0,-1):
            f=k/R; col=tuple(int(lit[i]*(1-f)+dark[i]*f) for i in range(3)); o=-(R-k)*0.4
            d.ellipse([px+o-k,py+o-k,px+o+k,py+o+k],fill=col+(255,))
    return im.resize((S0,S0),Image.LANCZOS)
CORE=((255,140,150),(150,12,36))
def lockup(markim,word,sub,W,H,bg):
    im=Image.new('RGBA',(W,H),bg); m=markim.resize((H,H),Image.LANCZOS); im.alpha_composite(m,(0,0)); d=ImageDraw.Draw(im)
    fo=font('Bold',H*0.42); x=H*(1.08 if sub else 0.92); d.text((x,H*0.16),word,font=fo,fill=STEEL)
    if sub: d.text((x+H*0.02,H*0.62),sub,font=font('Medium',H*0.13),fill=HINT)
    return im
def spaced(s): return ' '.join(s)
# individual exports (transparent)
E1=mark(1024); E1.save('out/eternal-mark.png')
C1=mark(1024,CORE); C1.save('out/core-mark.png')
# app tile for Core
def tile(markim,S=1024):
    t=Image.new('RGBA',(S,S),(0,0,0,0)); m=Image.new('L',(S,S),0); ImageDraw.Draw(m).rounded_rectangle([0,0,S-1,S-1],radius=int(S*0.22),fill=255)
    bg=Image.new('RGBA',(S,S),(8,8,12,255)); g=Image.new('RGBA',(S,S),(0,0,0,0)); ImageDraw.Draw(g).ellipse([S*0.1,S*0.05,S*0.9,S*0.8],fill=(60,30,120,90)); bg.alpha_composite(blur(g,S*0.12))
    bg.alpha_composite(markim.resize((int(S*0.9),int(S*0.9)),Image.LANCZOS),(int(S*0.05),int(S*0.07)))
    t.paste(bg,(0,0),m); return t
tile(C1).save('out/core-app-icon.png'); tile(E1).save('out/eternal-app-icon.png')
lockup(E1,spaced('ETERNAL'),None,1400,300,(0,0,0,0)).save('out/eternal-lockup.png')
lockup(C1,spaced('CORE'),'by Eternal',1000,300,(0,0,0,0)).save('out/core-lockup.png')
# board
W,H=2400,1500; B=Image.new('RGBA',(W,H),(0,0,0,255)); d=ImageDraw.Draw(B)
import random; random.seed(3)
for _ in range(900):
    x,y=random.uniform(0,W),random.uniform(0,H); v=random.randint(40,140); r=random.choice([0.6,1,1.4]); d.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,v+10))
d.text((80,50),'Eternal and Core: the marks',font=font('Bold',56),fill=STEEL)
d.text((80,118),'The system is the lock: the star at the heart, one orbit for the head, its light falling as the stem. Each branch places its own world on the orbit.',font=font('Medium',26),fill=HINT)
def panel(x,y,w,h,title):
    d.rectangle([x,y,x+w,y+h],outline=(45,50,58),width=2); d.rectangle([x,y-14,x+50,y-10],fill=CRIM); d.text((x,y-58),title,font=font('Bold',30),fill=STEEL)
panel(80,240,700,760,'ETERNAL  (the maker)'); B.alpha_composite(mark(560),(150,280))
d.text((80+350-d.textlength(spaced('ETERNAL'),font=font('Bold',64))/2,860),spaced('ETERNAL'),font=font('Bold',64),fill=STEEL)
panel(850,240,700,760,'CORE  (the console)'); B.alpha_composite(mark(560,CORE),(920,280))
cw=d.textlength(spaced('CORE'),font=font('Bold',64)); d.text((850+350-cw/2,840),spaced('CORE'),font=font('Bold',64),fill=STEEL)
tw=d.textlength('by Eternal',font=font('Medium',28)); d.text((850+350-tw/2,920),'by Eternal',font=font('Medium',28),fill=HINT)
panel(1620,240,700,360,'APP ICONS'); B.alpha_composite(tile(E1,260),(1680,300)); B.alpha_composite(tile(C1,260),(2000,300))
panel(1620,700,700,300,'SMALL SIZES  (128, 64, 32, 16 px)')
x=1660
for s in (128,64,32,16):
    B.alpha_composite(mark(s,CORE,glow=s>=64),(x,850-s//2)); x+=s+50
x=1660
panel(80,1110,2240,300,'LOCKUPS')
B.alpha_composite(lockup(E1,spaced('ETERNAL'),None,1050,220,(0,0,0,0)),(140,1150))
B.alpha_composite(lockup(C1,spaced('CORE'),'by Eternal',760,220,(0,0,0,0)),(1400,1150))
B.convert('RGB').save('out/Eternal-Core-logos.png'); print('ok')
