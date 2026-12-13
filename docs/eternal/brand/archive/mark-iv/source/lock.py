from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math
S=3; W,H=1920,1080
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
def font(w,sz): return ImageFont.truetype(F+w+'.ttf', int(sz*S))
STEEL=(201,209,217); HINT=(154,164,174); CRIM=(215,38,61); GUN=(26,29,33)
im=Image.new('RGBA',(W*S,H*S),(0,0,0,255)); d=ImageDraw.Draw(im)
def stars(box,n,seed):
    random.seed(seed); x0,y0,x1,y1=box
    for _ in range(n):
        x=random.uniform(x0,x1); y=random.uniform(y0,y1); r=random.choice([1,1,1,1.5,2])*S/2; v=random.randint(70,230)
        d.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,min(255,v+15)))
stars((0,0,W*S,H*S),1400,1)
def glow(x,y,r,col,a):
    g=Image.new('RGBA',im.size,(0,0,0,0)); ImageDraw.Draw(g).ellipse([x-r,y-r,x+r,y+r],fill=col+(a,)); im.alpha_composite(g.filter(ImageFilter.GaussianBlur(r*0.5)))
def star(x,y,r,L):
    global d
    glow(x,y,r*2.2,(255,255,255),120); d=ImageDraw.Draw(im)
    d.ellipse([x-r,y-r,x+r,y+r],fill=(255,252,245)); t=r*0.18
    d.polygon([(x,y-L),(x+t,y),(x,y+L),(x-t,y)],fill=(255,255,255)); d.polygon([(x-L,y),(x,y-t),(x+L,y),(x,y+t)],fill=(255,255,255))
def tilted(x,y,R,T,col,w,a0=0,a1=360):
    d.arc([x-R,y-R*T,x+R,y+R*T],a0,a1,fill=col,width=int(w*S))
cols=[W*S*0.18,W*S*0.5,W*S*0.82]; cy=H*S*0.47
d.text((60*S,40*S),'The lock, formed by the system',font=font('Bold',48),fill=STEEL)
d.text((60*S,100*S),'Three original takes: a keyhole made of Eternal\'s own orbits, light and space, in Core\'s colours.',font=font('Medium',22),fill=HINT)

# A: orbits keyhole - concentric orbits top, light beam stem below
x=cols[0]; top=cy-90*S
for R,c in ((150,(70,76,88)),(118,STEEL),(86,(70,76,88))):
    d.ellipse([x-R*S,top-R*S,x+R*S,top+R*S],outline=c,width=int(3*S))
d.ellipse([x-150*S,top-150*S,x+150*S,top+150*S],outline=(70,76,88),width=int(3*S))
# planet on orbit
a=math.radians(-35); px=x+118*S*math.cos(a); py=top+118*S*math.sin(a); glow(px,py,22*S,CRIM,140); d=ImageDraw.Draw(im); d.ellipse([px-14*S,py-14*S,px+14*S,py+14*S],fill=CRIM)
# beam stem
beam=Image.new('RGBA',im.size,(0,0,0,0)); bd=ImageDraw.Draw(beam)
for k in range(40):
    f=k/40; w0=(40-30*f)*S
    bd.polygon([(x-40*S,top+60*S),(x+40*S,top+60*S),(x+110*S,top+330*S),(x-110*S,top+330*S)],fill=(255,255,255,4))
im.alpha_composite(beam.filter(ImageFilter.GaussianBlur(8*S))); d=ImageDraw.Draw(im)
d.line([(x-40*S,top+70*S),(x-110*S,top+330*S)],fill=STEEL,width=int(3*S)); d.line([(x+40*S,top+70*S),(x+110*S,top+330*S)],fill=STEEL,width=int(3*S)); d.line([(x-110*S,top+330*S),(x+110*S,top+330*S)],fill=STEEL,width=int(3*S))
star(x,top,26*S,70*S)

# B: negative space - glowing nebula disc with a keyhole-shaped void; star inside the void
x=cols[1]; top=cy-90*S
neb=Image.new('RGBA',im.size,(0,0,0,0)); nd=ImageDraw.Draw(neb)
nd.ellipse([x-230*S,top-160*S,x+230*S,top+360*S],fill=(60,40,140,160)); nd.ellipse([x-170*S,top-90*S,x+150*S,top+300*S],fill=(30,70,170,140)); nd.ellipse([x-60*S,top+40*S,x+200*S,top+340*S],fill=(150,30,60,120))
neb=neb.filter(ImageFilter.GaussianBlur(60*S)); im.alpha_composite(neb); d=ImageDraw.Draw(im)
void=Image.new('L',im.size,0); vd=ImageDraw.Draw(void)
vd.ellipse([x-95*S,top-95*S,x+95*S,top+95*S],fill=255); vd.polygon([(x-45*S,top+60*S),(x+45*S,top+60*S),(x+95*S,top+330*S),(x-95*S,top+330*S)],fill=255)
blk=Image.new('RGBA',im.size,(0,0,0,255)); im.paste(blk,(0,0),void); d=ImageDraw.Draw(im)
stars((x-95*S,top-95*S,x+95*S,top+330*S),0,2)
random.seed(7)
for _ in range(140):
    px=random.uniform(x-95*S,x+95*S); py=random.uniform(top-95*S,top+330*S)
    if void.getpixel((int(px),int(py))): v=random.randint(90,230); r=random.choice([1,1.5,2])*S/2; d.ellipse([px-r,py-r,px+r,py+r],fill=(v,v,v))
star(x,top-5*S,18*S,50*S)
tilted(x,top-5*S,62*S,0.38,CRIM,3,10,170); 

# C: the system itself - orbits as the round head, planets aligned down the stem (an alignment = the key)
x=cols[2]; top=cy-90*S
for R in (70,105,140):
    tilted(x,top,R*S,1.0,(70,76,88),2.5)
star(x,top,22*S,58*S)
for i,(yy,r,c) in enumerate(((top+175*S,16,CRIM),(top+225*S,12,STEEL),(top+265*S,9,(150,220,255)),(top+297*S,6,(255,190,90)),(top+322*S,4,(170,140,100)))):
    glow(x,yy,r*2*S,c,90); d=ImageDraw.Draw(im); d.ellipse([x-r*S,yy-r*S,x+r*S,yy+r*S],fill=c)
d.line([(x-48*S,top+130*S),(x-95*S,top+340*S)],fill=(70,76,88),width=int(2*S)); d.line([(x+48*S,top+130*S),(x+95*S,top+340*S)],fill=(70,76,88),width=int(2*S))

labels=[('A  ORBIT LOCK','Eternal\'s orbits form the round head,\na beam of light forms the stem.\nCore rides the orbit in crimson.'),
        ('B  DOOR INTO SPACE','A keyhole-shaped window cut through\na nebula: the star waits inside.\nThe lock is space itself.'),
        ('C  THE ALIGNMENT','The star and its orbits make the head;\nthe worlds line up down the stem.\nThe key is the alignment: a Canon Event.')]
for i,(t,s) in enumerate(labels):
    x=cols[i]-200*S; y=H*S-250*S
    d.rectangle([x,y,x+400*S,y+3*S],fill=CRIM); d.text((x,y+14*S),t,font=font('Bold',30),fill=STEEL); d.multiline_text((x,y+56*S),s,font=font('Medium',19),fill=HINT,spacing=6)
im=im.resize((W,H),Image.LANCZOS); im.convert('RGB').save('/home/claude/scratch/prev/Eternal-lock.png'); print('ok')
