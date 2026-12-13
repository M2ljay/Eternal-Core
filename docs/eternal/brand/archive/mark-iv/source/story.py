from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
def font(w,sz): return ImageFont.truetype(F+w+'.ttf', int(sz))
STEEL=(201,209,217); HINT=(154,164,174); CRIM=(215,38,61); GUN=(26,29,33); RAISED=(42,47,54)
FW,FH=1200,675   # frame drawn at 2x, shown at 600x338
def blank(): return Image.new('RGBA',(FW,FH),(0,0,0,255))
def stars(im,n,seed,bright=1.0,streak=0,cx=None,cy=None):
    d=ImageDraw.Draw(im); random.seed(seed)
    for _ in range(n):
        x=random.uniform(0,FW); y=random.uniform(0,FH); v=int(random.randint(60,220)*bright); r=random.choice([0.7,1,1.3,2])
        if streak and cx is not None:
            dx,dy=x-cx,y-cy; L=math.hypot(dx,dy)+1; k=streak*L/FW
            d.line([(x,y),(x+dx/L*k*60,y+dy/L*k*60)],fill=(v,v,min(255,v+15)),width=max(1,int(r)))
        else: d.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,min(255,v+15)))
def glow(im,x,y,r,col,a):
    g=Image.new('RGBA',im.size,(0,0,0,0)); ImageDraw.Draw(g).ellipse([x-r,y-r,x+r,y+r],fill=col+(a,)); im.alpha_composite(g.filter(ImageFilter.GaussianBlur(max(1,r*0.5))))
def star(im,x,y,r,L):
    glow(im,x,y,r*3,(120,90,255),90); glow(im,x,y,r*1.8,(255,255,255),150); d=ImageDraw.Draw(im)
    d.ellipse([x-r,y-r,x+r,y+r],fill=(255,252,245)); t=max(1,r*0.16)
    d.polygon([(x,y-L),(x+t,y),(x,y+L),(x-t,y)],fill=(255,255,255)); d.polygon([(x-L,y),(x,y-t),(x+L,y),(x,y+t)],fill=(255,255,255))
def planet(im,x,y,r,lit,dark,halo=None):
    if halo: glow(im,x,y,r*1.6,halo,120)
    l=Image.new('RGBA',im.size,(0,0,0,0)); d=ImageDraw.Draw(l)
    for k in range(int(r),0,-2):
        f=k/r; col=tuple(int(lit[i]*(1-f)+dark[i]*f) for i in range(3)); ox=-(r-k)*0.45
        d.ellipse([x+ox-k,y+ox-k,x+ox+k,y+ox+k],fill=col+(255,))
    m=Image.new('L',im.size,0); ImageDraw.Draw(m).ellipse([x-r,y-r,x+r,y+r],fill=255); b=Image.new('RGBA',im.size,(0,0,0,0)); b.paste(l,(0,0),m); im.alpha_composite(b)
def mini_system(im,cx,cy,s=1.0,lock=True):
    d=ImageDraw.Draw(im); T=0.30
    nb=Image.new('RGBA',im.size,(0,0,0,0)); nd=ImageDraw.Draw(nb); nd.ellipse([cx-300*s,cy-200*s,cx+300*s,cy+220*s],fill=(70,40,160,70)); im.alpha_composite(nb.filter(ImageFilter.GaussianBlur(70*s)))
    if lock:
        st=Image.new('RGBA',im.size,(0,0,0,0)); sd=ImageDraw.Draw(st); random.seed(4)
        for _ in range(int(900*s)):
            f=random.random()**0.8; y=cy+80*s+f*260*s; half=(60+70*f)*s; x=cx+random.uniform(-half,half); r=(0.6+1.8*f)*s
            sd.ellipse([x-r,y-r,x+r,y+r],fill=random.choice([(170,140,100),(90,150,160),(160,170,190)])+(int(110+120*f),))
        im.alpha_composite(st); d=ImageDraw.Draw(im)
        d.line([(cx-60*s,cy+85*s),(cx-130*s,cy+340*s)],fill=(0,210,230),width=max(1,int(2*s))); d.line([(cx+60*s,cy+85*s),(cx+130*s,cy+340*s)],fill=(230,60,210),width=max(1,int(2*s)))
    for R in (80,120,165):
        d.ellipse([cx-R*s,cy-R*s*T,cx+R*s,cy+R*s*T],outline=(110,118,132),width=max(1,int(1.6*s)))
    random.seed(8)
    for _ in range(int(500*s)):
        a=random.uniform(0,6.283); R=(200+random.gauss(0,7))*s; x=cx+R*math.cos(a); y=cy+R*T*math.sin(a); r=random.choice([0.8,1.2,1.8])*s
        d.ellipse([x-r,y-r,x+r,y+r],fill=random.choice([(170,140,100),(120,110,100),(90,150,150)]))
    star(im,cx,cy,22*s,80*s)
    planet(im,cx+75*s,cy+18*s,14*s,(255,130,140),(140,15,35),CRIM)
    planet(im,cx-110*s,cy+16*s,16*s,(170,180,195),(35,38,46))
    planet(im,cx+120*s,cy-34*s,11*s,(170,230,255),(25,60,130)); d=ImageDraw.Draw(im); d.ellipse([cx+100*s,cy-40*s,cx+140*s,cy-28*s],outline=(170,230,255),width=max(1,int(1.5*s)))
frames=[]
# 1 ignition
f=blank(); stars(f,500,1,0.6); star(f,FW/2,FH/2,10,40); frames.append(f)
# 2 the system as the lock + mark
f=blank(); stars(f,900,2); mini_system(f,FW/2,FH*0.34,1.15)
d=ImageDraw.Draw(f); t='ETERNAL'; fo=font('Bold',38); d.text((FW*0.06,FH*0.84),t,font=fo,fill=STEEL); frames.append(f)
# 3 approach: system shifted left, Core big & coming, streaking stars
f=blank(); stars(f,900,3,1.0,streak=1.2,cx=FW*0.62,cy=FH*0.52); mini_system(f,FW*0.24,FH*0.36,0.8,lock=False)
planet(f,FW*0.62,FH*0.52,95,(255,140,150),(120,10,30),CRIM); frames.append(f)
# 4 Core fills the screen: limb with atmosphere
f=blank(); stars(f,700,4); planet(f,FW*0.5,FH*1.35,FW*0.75,(255,120,130),(90,8,24)); glow(f,FW*0.5,FH*1.35,FW*0.77,(255,80,100),70)
d=ImageDraw.Draw(f); d.arc([FW*0.5-FW*0.76,FH*1.35-FW*0.76,FW*0.5+FW*0.76,FH*1.35+FW*0.76],200,340,fill=(255,170,180),width=3); frames.append(f)
# 5 descent: crimson flash with cloud streaks
f=Image.new('RGBA',(FW,FH),(40,4,10,255)); d=ImageDraw.Draw(f); random.seed(5)
for _ in range(220):
    y=random.uniform(0,FH); x=random.uniform(-100,FW); L=random.uniform(80,400); c=random.choice([(215,38,61),(255,120,130),(120,10,30),(255,200,205)])
    d.line([(x,y),(x+L,y-L*0.08)],fill=c,width=random.choice([1,2,3,5]))
glow(f,FW/2,FH/2,FW*0.35,(255,230,235),120); frames.append(f)
# 6 arrival: Core Home on its starfield
f=blank(); stars(f,700,6,0.8); d=ImageDraw.Draw(f)
d.text((40,24),'Home',font=font('Bold',30),fill=STEEL); d.text((FW-250,22),'9:41',font=font('Bold',34),fill=STEEL); d.text((FW-160,30),'Wed · Dec 2',font=font('Medium',18),fill=HINT)
for i in range(6):
    x=40+i*190; y=FH*0.40; w,h=(220,330) if i==0 else (160,240); yy=y-(90 if i==0 else 0)
    d.rectangle([x if i==0 else x+40,yy,(x if i==0 else x+40)+w,yy+h],fill=RAISED if i else GUN)
    if i==0: d.rectangle([x,yy+h+6,x+w,yy+h+10],fill=CRIM)
d.text((40,FH-60),'Favorites      Achievements      Club',font=font('SemiBold',22),fill=HINT); frames.append(f)
caps=[('1  IGNITION','0.0–1.0 s','Black. The starfield fades in and the\nEternal star ignites.'),
      ('2  THE SYSTEM','1.0–2.5 s','The worlds turn; the system holds the\nlock shape for a beat as the Eternal mark.'),
      ('3  APPROACH','2.5–4.0 s','The camera breaks away toward Core\'s\ncrimson world; the stars streak past.'),
      ('4  ARRIVAL IN ORBIT','4.0–5.0 s','Core fills the screen; its atmosphere\nglows along the edge.'),
      ('5  DESCENT','5.0–6.0 s','Through the atmosphere: crimson cloud\nstreaks and a flash of light.'),
      ('6  HOME','6.0–7.0 s','The light settles into Core\'s starfield and\nHome rises into place. No cut.')]
W,H=1920,1260; B=Image.new('RGBA',(W,H),(0,0,0,255)); stars_b=Image.new('RGBA',(W,H)); dB=ImageDraw.Draw(B)
dB.text((60,36),'Opening sequence: Core (cold boot, about 7 s)',font=font('Bold',44),fill=STEEL)
dB.text((60,92),'Waking from sleep plays a 1–2 s version (frames 2 to 6). Any button skips. Shutting down plays it in reverse.',font=font('Medium',22),fill=HINT)
for i,fr in enumerate(frames):
    x=60+(i%3)*610; y=150+(i//3)*540
    B.alpha_composite(fr.resize((580,326),Image.LANCZOS),(x,y)); dB.rectangle([x,y,x+579,y+325],outline=(50,55,64),width=1)
    t,tm,s=caps[i]; dB.rectangle([x,y+340,x+40,y+343],fill=CRIM); dB.text((x,y+352),t,font=font('Bold',26),fill=STEEL); dB.text((x+400,y+356),tm,font=font('Medium',20),fill=HINT)
    dB.multiline_text((x,y+390),s,font=font('Medium',19),fill=HINT,spacing=5)
B.convert('RGB').save('/home/claude/scratch/prev/Core-opening-storyboard.png'); print('ok')
