from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math
S=2; W,H=1920,1200
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
def font(w,sz): return ImageFont.truetype(F+w+'.ttf', int(sz*S))
STEEL=(201,209,217); HINT=(154,164,174); CRIM=(215,38,61)
im=Image.new('RGBA',(W*S,H*S),(0,0,0,255))
def layer(): return Image.new('RGBA',im.size,(0,0,0,0))
def comp(l,blur=0):
    global im; im.alpha_composite(l.filter(ImageFilter.GaussianBlur(blur)) if blur else l)
random.seed(1); bg=layer(); bd=ImageDraw.Draw(bg)
for _ in range(2600):
    x=random.uniform(0,W*S); y=random.uniform(0,H*S); r=random.choice([0.7,1,1,1.4,2])*S/2; v=random.randint(60,220)
    bd.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,min(255,v+15),255))
comp(bg)
cx=W*S*0.5; cy=H*S*0.36   # centre of the keyhole head
TILT=0.30                  # orbital plane seen at an angle -> 3D
def pt(a,R,lift=0): t=math.radians(a); return cx+R*math.cos(t), cy+R*TILT*math.sin(t)-lift
def depth(a): return math.sin(math.radians(a))  # >0 front, <0 back
# --- nebula behind the head, violet/blue/crimson (space look)
nb=layer(); nd=ImageDraw.Draw(nb)
nd.ellipse([cx-520*S,cy-330*S,cx+520*S,cy+330*S],fill=(70,40,160,70)); nd.ellipse([cx-300*S,cy-200*S,cx+420*S,cy+260*S],fill=(30,80,190,60)); nd.ellipse([cx-80*S,cy+40*S,cx+380*S,cy+420*S],fill=(150,25,60,55))
comp(nb,110*S)
# --- the stem: a cone of light + asteroid stream falling away in perspective (vanishing below)
vx,vy=cx,H*S*0.84
cone=layer(); cd=ImageDraw.Draw(cone)
for k in range(30):
    f=k/30; w0=(150-60*f)*S
    cd.polygon([(cx-110*S,cy+230*S),(cx+110*S,cy+230*S),(cx+230*S,vy-60*S),(cx-230*S,vy-60*S)],fill=(120,140,255,5))
comp(cone,30*S)
st=layer(); sd=ImageDraw.Draw(st); random.seed(11)
for _ in range(2600):
    f=random.random()**0.8                     # 0 top .. 1 bottom
    y=cy+230*S+f*(vy-60*S-(cy+230*S))
    half=(105+120*f)*S
    x=cx+random.uniform(-half,half)*random.choice([1,1,1,0.92])
    if abs(x-cx)>half*0.98: continue
    near=f; r=(0.6+2.6*near*random.random())*S
    c=random.choice([(170,140,100),(130,120,110),(90,150,160),(200,170,120),(160,170,190)])
    a=int(120+120*near); sd.ellipse([x-r,y-r,x+r,y+r],fill=c+(a,))
comp(st)
# Netrunner lanes: neon lines converging from the head down the stem edges (perspective)
ln=layer(); ld=ImageDraw.Draw(ln)
for sgn,col in ((-1,(0,210,230)),(1,(230,60,210))):
    ld.line([(cx+sgn*110*S,cy+250*S),(cx+sgn*228*S,vy-62*S)],fill=col+(200,),width=int(2.2*S))
ld.line([(cx-230*S,vy-60*S),(cx+230*S,vy-60*S)],fill=(0,210,230,140),width=int(2*S))
comp(ln,1.2*S); comp(ln)
# --- orbits (head): draw back halves first, then star, then front halves -> real 3D layering
orbits=[(150,(90,98,112)),(215,(90,98,112)),(285,(90,98,112))]
GYRO=[(285,(120,128,142),60,0.32),(285,(120,128,142),-60,0.32),(285,(160,168,182),0,0.20)]
def ring(R,col,front,w=2.4,rot=0,tilt=TILT):
    l=layer(); d=ImageDraw.Draw(l); box=[cx-R*S,cy-R*S*tilt,cx+R*S,cy+R*S*tilt]
    if front: d.arc(box,0,180,fill=col+(255,),width=int(w*S))
    else: d.arc(box,180,360,fill=col+(150,),width=int(w*S))
    if rot: l=l.rotate(rot,resample=Image.BICUBIC,center=(cx,cy))
    comp(l)
# asteroid ring = Capsule Corp around the head (3D band)
def belt(front):
    l=layer(); d=ImageDraw.Draw(l); random.seed(21 if front else 22)
    for _ in range(900):
        a=random.uniform(0,180) if front else random.uniform(180,360)
        R=(300+random.gauss(0,10))*S; x,y=pt(a,R); y+=random.gauss(0,4*S)
        r=random.choice([1,1.4,2,2.6])*S*(1.2 if front else 0.8); c=random.choice([(170,140,100),(120,110,100),(90,150,150)])
        d.ellipse([x-r,y-r,x+r,y+r],fill=c+(255 if front else 150,))
    comp(l)
def planet(x,y,r,c_lit,c_dark,ring_col=None,halo=None):
    if halo:
        h=layer(); ImageDraw.Draw(h).ellipse([x-r*2,y-r*2,x+r*2,y+r*2],fill=halo+(110,)); comp(h,r*0.9)
    l=layer(); d=ImageDraw.Draw(l)
    for k in range(int(r),0,-1):
        f=k/r; col=tuple(int(c_lit[i]*(1-f)+c_dark[i]*f) for i in range(3))
        ox=-(r-k)*0.45; oy=-(r-k)*0.45
        d.ellipse([x+ox-k,y+oy-k,x+ox+k,y+oy+k],fill=col+(255,))
    m=Image.new('L',im.size,0); ImageDraw.Draw(m).ellipse([x-r,y-r,x+r,y+r],fill=255)
    base=layer(); base.paste(l,(0,0),m); comp(base)
    if ring_col:
        rl=layer(); ImageDraw.Draw(rl).ellipse([x-r*2.1,y-r*0.55,x+r*2.1,y+r*0.55],outline=ring_col+(230,),width=int(3*S)); comp(rl)
belt(False)
for R,c in orbits: ring(R,c,False)
for R,c,rt,tl in GYRO: ring(R,c,False,2.0,rt,tl)
# planets on back half (smaller, dimmer)
ax,ay=pt(-40,240*S); ay-=60*S; planet(ax,ay,22*S,(170,230,255),(25,60,130),(170,230,255))          # Aincrad, ringed, far
# the star
h=layer(); hd=ImageDraw.Draw(h); hd.ellipse([cx-170*S,cy-170*S,cx+170*S,cy+170*S],fill=(120,90,255,90)); comp(h,70*S)
h=layer(); hd=ImageDraw.Draw(h); hd.ellipse([cx-80*S,cy-80*S,cx+80*S,cy+80*S],fill=(255,255,255,170)); comp(h,30*S)
d=ImageDraw.Draw(im); r=46*S; d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=(255,252,245))
L=150*S; t=5*S
d.polygon([(cx,cy-L),(cx+t,cy),(cx,cy+L*0.75),(cx-t,cy)],fill=(255,255,255)); d.polygon([(cx-L,cy),(cx,cy-t),(cx+L,cy),(cx,cy+t)],fill=(255,255,255))
# front halves
for R,c in orbits: ring(R,c,True, 2.6)
for R,c,rt,tl in GYRO: ring(R,c,True,2.2,rt,tl)
belt(True)
hx,hy=pt(150,215*S); planet(hx,hy,30*S,(170,180,195),(35,38,46))                          # Wayne Manor
for _ in range(14):
    random.seed(_); a=random.uniform(0,6.28); rr=random.uniform(0,24*S); px=hx+rr*math.cos(a)+6*S; py=hy+rr*math.sin(a)+6*S
    ImageDraw.Draw(im).ellipse([px-1.4*S,py-1.4*S,px+1.4*S,py+1.4*S],fill=(255,200,120))
kx,ky=pt(55,150*S); planet(kx,ky,26*S,(255,130,140),(140,15,35),None,CRIM)                 # Core, closest
# Jarvis satellites
d=ImageDraw.Draw(im)
for (px,py,rr) in ((kx,ky,44*S),(hx,hy,52*S)):
    d.arc([px-rr,py-rr*0.38,px+rr,py+rr*0.38],0,180,fill=(255,170,60),width=int(1.4*S))
    for a in (30,150):
        sx=px+rr*math.cos(math.radians(a)); sy=py+rr*0.38*math.sin(math.radians(a)); d.rectangle([sx-3*S,sy-3*S,sx+3*S,sy+3*S],fill=(255,190,90))
# Log Pose comet diving down the stem (the key going in)
cxk,cyk=cx+40*S,H*S*0.66
for i in range(40):
    f=i/40; tx=cxk-f*90*S; ty=cyk-f*230*S; rr=(9-7*f)*S
    l=layer(); ImageDraw.Draw(l).ellipse([tx-rr,ty-rr,tx+rr,ty+rr],fill=(255,int(190-80*f),int(90-50*f),int(200*(1-f)))); comp(l,2*S) if i%4==0 else None
l=layer(); ImageDraw.Draw(l).ellipse([cxk-22*S,cyk-22*S,cxk+22*S,cyk+22*S],fill=(255,190,90,170)); comp(l,10*S)
ImageDraw.Draw(im).ellipse([cxk-7*S,cyk-7*S,cxk+7*S,cyk+7*S],fill=(255,245,225))
# caption
d=ImageDraw.Draw(im)
d.text((60*S,44*S),'The Eternal system, as a lock',font=font('Bold',46),fill=STEEL)
d.text((60*S,100*S),'The orbital plane, seen at an angle, is the round head. The stem is the system falling away into depth:\nCapsule Corp\'s stream, Netrunner\'s lanes converging, Log Pose diving in like a key.',font=font('Medium',21),fill=HINT,spacing=6)
items=[('ETERNAL','the star at the centre of the head',(255,255,255)),('CORE','closest world, crimson, front of the orbit',CRIM),('WAYNE MANOR','home world, lit cities',(170,180,195)),('AINCRAD','ringed world at the far side',(170,230,255)),('CAPSULE CORP','the belt around the head, streaming down',(170,140,100)),('NETRUNNER','neon lanes forming the stem edges',(0,210,230)),('LOG POSE','the comet entering the lock',(255,190,90)),('JARVIS','satellites around the worlds you live on',(255,170,60))]
x0=60*S; y0=H*S-210*S
for i,(n,s,c) in enumerate(items):
    x=x0+(i%4)*455*S; y=y0+(i//4)*90*S
    d.rectangle([x,y,x+30*S,y+3*S],fill=c); d.text((x,y+10*S),n,font=font('Bold',24),fill=STEEL); d.text((x,y+42*S),s,font=font('Medium',17),fill=HINT)
im=im.resize((W,H),Image.LANCZOS); im.convert('RGB').save('/home/claude/scratch/prev/Eternal-lock-3d.png'); print('ok')
