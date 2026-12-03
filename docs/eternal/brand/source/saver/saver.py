import random, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/'; L='/home/claude/scratch/logo/'
W,H=1920,1080; NIGHT=(11,7,16); PLAT=(214,220,228); CRIM=(224,49,74); GUN=(40,44,52)
def font(w,s): return ImageFont.truetype(F+f'Rajdhani-{w}.ttf',s)
def stars(seed):
    im=Image.new('RGBA',(W,H),NIGHT+(255,)); d=ImageDraw.Draw(im); r=random.Random(seed)
    for _ in range(900):
        x,y=r.random()*W,r.random()*H; s=r.choice([.5,.7,.9,1.2,1.6]); a=r.randint(40,200)
        d.ellipse([x-s,y-s,x+s,y+s],fill=(230,236,245,a))
    return im
def glow(im,xy,rad,col,alpha):
    g=Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(g).ellipse([xy[0]-rad,xy[1]-rad,xy[0]+rad,xy[1]+rad],fill=col+(alpha,))
    im.alpha_composite(g.filter(ImageFilter.GaussianBlur(rad*0.6)))
def clock(im,x,y,big=150):
    d=ImageDraw.Draw(im)
    d.text((x,y),'9:41',font=font('Light',big),fill=PLAT)
    tw=d.textlength('9:41',font=font('Light',big))
    d.text((x+tw+14,y+big*0.52),'PM',font=font('Medium',int(big*0.26)),fill=PLAT+(170,))
    d.text((x+4,y+big*1.02),'Thursday  ·  December 3',font=font('Medium',38),fill=PLAT+(210,))
    d.text((x+4,y+big*1.02+50),'52°  Cloudy',font=font('Regular',32),fill=PLAT+(150,))
def card(im,x,y):
    w,h=560,150; c=Image.new('RGBA',(w,h),(0,0,0,0)); d=ImageDraw.Draw(c)
    d.rounded_rectangle([0,0,w-1,h-1],10,fill=(22,24,30,205),outline=(70,76,88,255),width=1)
    art=Image.new('RGB',(110,110)); ad=ImageDraw.Draw(art)
    for i in range(110): ad.line([(0,i),(110,i)],fill=(60+i,20+i//3,90+i//2))
    c.paste(art,(20,20))
    d.rectangle([20,20+110-4,20+110*0.62,20+110],fill=CRIM)
    d.text((150,24),'NOW PLAYING · AWESOME MIX',font=font('SemiBold',20),fill=PLAT+(150,))
    d.text((150,54),'Midnight Drive',font=font('Bold',38),fill=PLAT)
    d.text((150,98),'Placeholder Artist',font=font('Medium',28),fill=PLAT+(180,))
    im.alpha_composite(c,(x,y))
def hint(im,text):
    d=ImageDraw.Draw(im); f=font('Medium',24); t=d.textlength(text,font=f)
    d.text(((W-t)/2,H-60),text,font=f,fill=PLAT+(90,))
# A: starfield
a=stars(1)
glow(a,(1340,400),300,CRIM,38)
m=Image.open(L+'core2/core-mark.png').convert('RGBA').resize((300,300),Image.LANCZOS)
gl=m.copy().filter(ImageFilter.GaussianBlur(18)); 
r,g,b,al=gl.split(); al=al.point(lambda v:int(v*0.5)); tint=Image.new('RGBA',gl.size,CRIM+(0,)); tint.putalpha(al)
a.alpha_composite(tint,(1190,250)); a.alpha_composite(m,(1190,250))
clock(a,110,700); card(a,1250,840); hint(a,'Any button to wake')
a.convert('RGB').save('saver-starfield.png')
# B: orbit
b=stars(2)
cx,cy=W//2,470
hero=Image.open(L+'six/eternal-hero.png').convert('RGB').resize((640,640),Image.LANCZOS)
mask=Image.new('L',(640,640),0); ImageDraw.Draw(mask).ellipse([40,40,600,600],fill=255); mask=mask.filter(ImageFilter.GaussianBlur(40))
b.paste(hero,(cx-320,cy-320),mask)
orb=Image.new('RGBA',(W,H),(0,0,0,0)); od=ImageDraw.Draw(orb)
rx,ry,rot=520,120,math.radians(-12)
pts=[]
for i in range(361):
    t=math.radians(i); x=rx*math.cos(t); y=ry*math.sin(t)
    pts.append((cx+x*math.cos(rot)-y*math.sin(rot), cy+40+x*math.sin(rot)+y*math.cos(rot)))
od.line(pts,fill=PLAT+(60,),width=2)
b.alpha_composite(orb)
cols=[(224,49,74),(139,108,255),(255,138,31),(140,228,58),(57,208,255)]
for k,c in enumerate(cols):
    t=math.radians(200+k*68); x=rx*math.cos(t); y=ry*math.sin(t)
    px,py=cx+x*math.cos(rot)-y*math.sin(rot), cy+40+x*math.sin(rot)+y*math.cos(rot)
    s=26 if k==0 else 15
    glow(b,(px,py),s*2.4,c,150); ImageDraw.Draw(b).ellipse([px-s,py-s,px+s,py+s],fill=c+(255,))
clock(b,110,780,110); hint(b,'Any button to wake')
b.convert('RGB').save('saver-orbit.png')
sheet=Image.new('RGB',(1920,2240),(28,28,32)); d=ImageDraw.Draw(sheet)
d.text((40,22),'Default: Starfield',font=font('SemiBold',40),fill=(230,230,236)); sheet.paste(Image.open('saver-starfield.png'),(0,80))
d.text((40,1182),'Mode: Orbit',font=font('SemiBold',40),fill=(230,230,236)); sheet.paste(Image.open('saver-orbit.png'),(0,1240))
sheet.thumbnail((1600,1867)); sheet.save('/tmp/saver-sheet.jpg',quality=88)
