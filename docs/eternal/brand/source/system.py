from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math
S=3; W,H=1920,1180
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
def font(w,sz): return ImageFont.truetype(F+w+'.ttf', int(sz*S))
STEEL=(201,209,217); HINT=(154,164,174); CRIM=(215,38,61); GUN=(26,29,33)
im=Image.new('RGBA',(W*S,H*S),(0,0,0,255)); d=ImageDraw.Draw(im)
random.seed(5)
for _ in range(1700):
    x=random.uniform(0,W*S); y=random.uniform(0,H*S); r=random.choice([1,1,1,1.5,2.2])*S/2; v=random.randint(70,230)
    d.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,min(255,v+15)))
cx,cy=W*S*0.42,H*S*0.56; T=0.42  # tilt (y squash)
def P(a,R): t=math.radians(a); return cx+R*math.cos(t), cy+R*T*math.sin(t)
def orbit(R,col=(60,66,76),w=2,dash=None):
    if dash:
        for a in range(0,360,dash[0]+dash[1]):
            d.arc([cx-R,cy-R*T,cx+R,cy+R*T],a,a+dash[0],fill=col,width=int(w*S))
    else: d.ellipse([cx-R,cy-R*T,cx+R,cy+R*T],outline=col,width=int(w*S))
def glow(x,y,r,col,a=110,blur=1.0):
    g=Image.new('RGBA',im.size,(0,0,0,0)); gd=ImageDraw.Draw(g); gd.ellipse([x-r,y-r,x+r,y+r],fill=col+(a,))
    g=g.filter(ImageFilter.GaussianBlur(r*0.5*blur)); im.alpha_composite(g)
def planet(x,y,r,c1,c2):
    for k in range(int(r),0,-1):
        f=k/r; col=tuple(int(c2[i]+(c1[i]-c2[i])*(1-f)) for i in range(3))
        ox=-(r-k)*0.35; oy=-(r-k)*0.35
        d.ellipse([x-k+ox*0.0-(r-k)*0.0,y-k,x+k,y+k],fill=col) if False else d.ellipse([x+ox-k,y+oy-k,x+ox+k,y+oy+k],fill=col)
def label(x,y,name,sub,col,anchor='l'):
    f1=font('Bold',30); f2=font('Medium',17)
    w1=d.textlength(name,font=f1); w2=d.textlength(sub,font=f2)
    if anchor=='r': x=x-max(w1,w2)
    d.text((x,y),name,font=f1,fill=STEEL); d.rectangle([x,y+40*S,x+38*S,y+43*S],fill=col); d.text((x,y+50*S),sub,font=f2,fill=HINT)
R=dict(core=230,home=360,belt=505,ain=640)
# Netrunner lanes: neon dashed orbits between all
orbit(R['core']*S,(60,66,76),1.5); orbit(R['home']*S,(60,66,76),1.5); orbit(R['ain']*S,(60,66,76),1.5)
orbit((R['core']+R['home'])/2*S,(0,200,220),1.4,(6,10)); orbit((R['home']+R['belt'])/2*S*1.0+20*S,(220,60,200),1.4,(6,10))
# asteroid belt
random.seed(9)
for _ in range(900):
    a=random.uniform(0,360); rr=R['belt']*S+random.gauss(0,16*S); x,y=P(a,rr); s=random.choice([1.2,1.6,2.2,3])*S
    c=random.choice([(150,120,90),(120,110,100),(90,150,150),(170,140,100)]); d.ellipse([x-s,y-s,x+s,y+s],fill=c)
# the star
glow(cx,cy,150*S,(120,80,255),90,1.2); glow(cx,cy,95*S,(80,150,255),110); glow(cx,cy,60*S,(255,255,255),160)
r=44*S; d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=(255,252,245))
L=120*S; t=5*S
d.polygon([(cx,cy-L),(cx+t,cy),(cx,cy+L),(cx-t,cy)],fill=(255,255,255)); d.polygon([(cx-L,cy),(cx,cy-t),(cx+L,cy),(cx,cy+t)],fill=(255,255,255))
# Core (inner, crimson)
x,y=P(-35,R['core']*S); glow(x,y,46*S,CRIM,120); planet(x,y,30*S,(255,120,130),(150,20,38))
# Wayne Manor (home planet, dark steel with lit cities)
hx,hy=P(150,R['home']*S); planet(hx,hy,42*S,(150,160,175),(40,44,52))
random.seed(3)
for _ in range(26):
    a=random.uniform(0,6.28); rr=random.uniform(0,34*S); px=hx+rr*math.cos(a)+8*S; py=hy+rr*math.sin(a)+8*S
    if (px-hx)**2+(py-hy)**2<(40*S)**2: d.ellipse([px-1.6*S,py-1.6*S,px+1.6*S,py+1.6*S],fill=(255,200,120))
# Jarvis satellites around Core and Home and Aincrad
for (px,py,rr) in ((x,y,48*S),(hx,hy,62*S)):
    d.ellipse([px-rr,py-rr*0.5,px+rr,py+rr*0.5],outline=(255,170,60),width=int(1.2*S))
    for a in (20,140,260):
        sx=px+rr*math.cos(math.radians(a)); sy=py+rr*0.5*math.sin(math.radians(a)); d.rectangle([sx-3*S,sy-3*S,sx+3*S,sy+3*S],fill=(255,190,90))
# Aincrad (ringed outer world)
ax,ay=P(20,R['ain']*S)
ring=lambda w,c: d.ellipse([ax-88*S,ay-22*S,ax+88*S,ay+22*S],outline=c,width=int(w*S))
planet(ax,ay,46*S,(150,220,255),(30,70,140)); ring(6,(170,230,255)); 
d.arc([ax-88*S,ay-22*S,ax+88*S,ay+22*S],200,340,fill=(0,0,0,0),width=1)
planet_cover=Image.new('RGBA',im.size,(0,0,0,0))
# Log Pose comet with tail
kx,ky=W*S*0.86,H*S*0.20
for i in range(60):
    f=i/60; tx=kx-(1-f)*0 + f*(-330*S); ty=ky+f*(150*S); rr=(14-11*f)*S
    col=(255,int(190-90*f),int(90-60*f),int(220*(1-f)))
    g=Image.new('RGBA',im.size,(0,0,0,0)); gd=ImageDraw.Draw(g); gd.ellipse([tx-rr,ty-rr,tx+rr,ty+rr],fill=col); im.alpha_composite(g) if i%3==0 else None
glow(kx,ky,30*S,(255,190,90),160); d.ellipse([kx-11*S,ky-11*S,kx+11*S,ky+11*S],fill=(255,245,225))
d=ImageDraw.Draw(im)
# labels
d.text((60*S,40*S),'The Eternal system',font=font('Bold',50),fill=STEEL)
d.text((60*S,104*S),'Every branch orbits one star. A Mark is one full orbit; Canon Events are alignments.',font=font('Medium',22),fill=HINT)
label(cx-80*S,cy+70*S,'ETERNAL','the star · maker and identity',(255,255,255))
label(x+46*S,y-62*S,'CORE','inner planet · console · Marvel',CRIM)
label(hx-60*S,hy+60*S,'WAYNE MANOR','home planet · the house · Batman',(150,160,175),'r')
label(ax-30*S,ay+58*S,'AINCRAD','ringed outer world · VR · Sword Art Online',(150,220,255))
label(kx+0*S,ky+36*S,'LOG POSE','comet · handhelds · One Piece',(255,190,90),'r')
bx,by=P(235,R['belt']*S); label(bx-10*S,by-90*S,'CAPSULE CORP','asteroid belt · server and storage · Dragon Ball',(170,140,100))
label(60*S,H*S-150*S,'NETRUNNER','orbital lanes · streaming, remote, sync · Cyberpunk',(0,200,220))
label(560*S,H*S-150*S,'JARVIS','satellites · the assistant on every world',(255,170,60))
d.text((1040*S,H*S-140*S),'Names and colours only: no franchise symbols are used.\nEvery world shares Eternal\'s starfield sky.',font=font('Medium',18),fill=HINT,spacing=6)
im=im.resize((W,H),Image.LANCZOS); im.convert('RGB').save('/home/claude/scratch/prev/Eternal-system-map.png'); print('ok')
