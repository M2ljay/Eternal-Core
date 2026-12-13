import math, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
f=lambda w,s: ImageFont.truetype(F+w+'.ttf',int(s))
NIGHT=(9,6,12); GUN=(26,29,33); RAISED=(38,42,49); PLAT=(214,220,228); HINT=(140,148,158); CR=(224,49,74); CRL=(255,138,154)
W,H=1920,1080
def stars(seed,haze=None,hx=200,hy=80):
    im=Image.new('RGB',(W,H),NIGHT); d=ImageDraw.Draw(im); random.seed(seed)
    for _ in range(700):
        x,y=random.uniform(0,W),random.uniform(0,H); v=random.randint(30,110); r=random.choice([0.6,1,1.4]); d.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,v+6))
    if haze:
        g=Image.new('RGB',(W,H)); ImageDraw.Draw(g).ellipse([hx-520,hy-420,hx+520,hy+420],fill=haze); g=g.filter(ImageFilter.GaussianBlur(260))
        from PIL import ImageChops; im=ImageChops.add(im,Image.eval(g,lambda v:int(v*0.55)))
    return im
def mark(name,size): return Image.open(f'{name}.png').convert('RGBA').resize((size,size),Image.LANCZOS)
def topbar(im,title):
    d=ImageDraw.Draw(im); m=mark('core',92); im.paste(m,(36,8),m)
    d.text((132,30),title,font=f('Bold',40),fill=PLAT)
    d.text((W-300,26),'9:41',font=f('Bold',44),fill=PLAT); d.text((W-180,38),'Thu · Dec 3',font=f('Medium',24),fill=HINT)
    for i in range(4): d.rounded_rectangle([W-470+i*13,34+(3-i)*6,W-462+i*13,58],radius=2,fill=PLAT if i<3 else (70,74,82))
def tile(im,x,y,w,h,focus=False,label=None):
    d=ImageDraw.Draw(im)
    if focus:
        g=Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(g).rounded_rectangle([x-14,y-14,x+w+14,y+h+14],radius=22,fill=CR+(140,)); g=g.filter(ImageFilter.GaussianBlur(18))
        base=im.convert('RGBA'); base.alpha_composite(g); im.paste(base.convert('RGB'))
        d=ImageDraw.Draw(im); d.rounded_rectangle([x-5,y-5,x+w+5,y+h+5],radius=16,outline=CR,width=4)
    d.rounded_rectangle([x,y,x+w,y+h],radius=12,fill=RAISED if not focus else (48,40,46))
    # placeholder art: soft diagonal bands
    for k in range(5): d.line([(x+20+k*40,y+h-20),(x+w-20,y+20+k*40)],fill=(52,56,64) if not focus else (70,52,60),width=2)
    if label: d.text((x,y+h+16),label,font=f('SemiBold',28),fill=PLAT if focus else HINT)
# ---------- 1 HOME ----------
home=stars(1,(140,20,40),140,40); topbar(home,'Home')
d=ImageDraw.Draw(home)
tile(home,60,250,420,560,True,'Your most recent game'); x=530
for i in range(6): tile(home,x,430,250,380,False,None); x+=280
d.text((60,880),'Favorites',font=f('Bold',30),fill=PLAT); d.rectangle([60,920,176,924],fill=CR)
d.text((240,880),'Achievements',font=f('SemiBold',30),fill=HINT); d.text((470,880),'Club',font=f('SemiBold',30),fill=HINT)
d.text((60,1000),'A  Play      Y  Details      ≡  Menu',font=f('Medium',24),fill=HINT)
home.save('home.png')
# ---------- 2 CONTROL CENTER ----------
cc=stars(2,(140,20,40),140,40); topbar(cc,'Home')
dim=Image.new('RGB',(W,H),(0,0,0)); cc=Image.blend(cc,dim,0.45); d=ImageDraw.Draw(cc)
px=W-640; d.rectangle([px,0,W,H],fill=(14,12,18)); d.line([(px,0),(px,H)],fill=(48,44,56),width=2)
m=mark('core',150); cc.paste(m,(px+30,30),m); d.text((px+190,62),'CORE',font=f('Bold',62),fill=PLAT); d.text((px+194,130),'by Eternal',font=f('Medium',26),fill=HINT)
rows=[('Notifications appear','Bottom centre'),('Brightness',None),('Quiet mode','On'),('Controller','Battery 82%'),('Now playing','Awesome Mix')]
y=230
for i,(a,b) in enumerate(rows):
    sel=i==0; d.rounded_rectangle([px+30,y,W-30,y+96],radius=14,fill=(40,30,36) if sel else GUN,outline=CR if sel else None,width=3)
    d.text((px+60,y+28),a,font=f('SemiBold',32),fill=PLAT)
    if a=='Brightness':
        d.rounded_rectangle([px+330,y+44,W-70,y+52],radius=4,fill=(60,64,72)); d.rounded_rectangle([px+330,y+44,px+330+(W-70-px-330)*0.7,y+52],radius=4,fill=CR)
        d.ellipse([px+330+(W-70-px-330)*0.7-13,y+35,px+330+(W-70-px-330)*0.7+13,y+61],fill=PLAT)
    elif a=='Quiet mode':
        d.rounded_rectangle([W-150,y+30,W-70,y+66],radius=18,fill=CR); d.ellipse([W-108,y+33,W-74,y+63],fill=PLAT)
    else:
        tw=d.textlength(b,font=f('Medium',28)); d.text((W-70-tw,y+32),b,font=f('Medium',28),fill=CRL if sel else HINT)
    y+=114
d.text((px+40,H-70),'B  Back',font=f('Medium',24),fill=HINT)
cc.save('control.png')
# ---------- 3 UPDATE ----------
up=stars(3,(150,20,40),W//2,H//2-60); d=ImageDraw.Draw(up)
M=mark('core',460); mx,my=W//2-230,150
# the orbit as a progress ring: draw a lit arc along the orbit ellipse (front half) over the mark
up.paste(M,(mx,my),M)
cx,cy=mx+230,my+(64+2)/200*460; rx,ry=86/200*460,20/200*460; rot=math.radians(-16)
def ep(t): x=rx*math.cos(t); y=ry*math.sin(t); return (cx+x*math.cos(rot)-y*math.sin(rot), cy+x*math.sin(rot)+y*math.cos(rot))
prog=0.64; t0=math.pi; pts=[ep(t0-k/200*(2*math.pi*prog)) for k in range(201)]
g=Image.new('RGBA',(W,H),(0,0,0,0)); gd=ImageDraw.Draw(g)
for a,b in zip(pts,pts[1:]): gd.line([a,b],fill=CR+(255,),width=7)
glow=g.filter(ImageFilter.GaussianBlur(10)); base=up.convert('RGBA'); base.alpha_composite(glow); base.alpha_composite(g); up=base.convert('RGB'); d=ImageDraw.Draw(up)
t='Updating Core'; d.text(((W-d.textlength(t,font=f('Bold',56)))/2,680),t,font=f('Bold',56),fill=PLAT)
t='Mark III  ·  Update 18'; d.text(((W-d.textlength(t,font=f('Medium',30)))/2,752),t,font=f('Medium',30),fill=HINT)
t='64%'; d.text(((W-d.textlength(t,font=f('Bold',40)))/2,820),t,font=f('Bold',40),fill=CRL)
t='Core will restart when it\'s done. You can keep playing.'; d.text(((W-d.textlength(t,font=f('Medium',26)))/2,900),t,font=f('Medium',26),fill=HINT)
up.save('update.png')
# ---------- 4 ABOUT ----------
ab=stars(4); d=ImageDraw.Draw(ab); topbar(ab,'Settings')
hero=Image.open('../six/core-hero.png').convert('RGB').resize((760,760),Image.LANCZOS)
fm=Image.new('L',(760,760),0); ImageDraw.Draw(fm).rounded_rectangle([40,40,720,720],radius=40,fill=255); fm=fm.filter(ImageFilter.GaussianBlur(30))
ab.paste(hero,(90,190),fm)
X=930; d.text((X,250),'CORE',font=f('Bold',110),fill=PLAT); d.text((X+6,372),'by Eternal',font=f('Medium',36),fill=HINT)
d.text((X,460),'Mark III',font=f('Bold',48),fill=CR); d.text((X+190,474),'Update 18',font=f('Medium',30),fill=HINT)
d.text((X,560),'Your console, made for the couch.',font=f('Medium',30),fill=PLAT)
d.text((X,612),'Based on Playhub by Andrea Sgarro (LoZazaMastro).',font=f('Medium',24),fill=HINT)
d.text((X,700),'THE FAMILY',font=f('Bold',24),fill=HINT)
for i,(n,lab) in enumerate([('eternal','Eternal'),('core','Core'),('aincrad','Aincrad'),('log-pose','Log Pose'),('netrunner','Netrunner'),('jarvis','Jarvis')]):
    m=mark(n,130); ab.paste(m,(X-10+i*150,735),m); tw=d.textlength(lab,font=f('Medium',22)); d.text((X-10+i*150+65-tw/2,870),lab,font=f('Medium',22),fill=CRL if n=='core' else HINT)
ab.save('about.png')
# ---------- board ----------
B=Image.new('RGB',(2040,1300),(5,4,8)); bd=ImageDraw.Draw(B)
bd.text((40,24),'Core: the new marks in the interface',font=f('Bold',48),fill=PLAT)
bd.text((40,84),'Platinum text and marks, crimson for focus and action only, night and starfield behind. Mocked at TV size.',font=f('Medium',24),fill=HINT)
for k,(n,lab) in enumerate([('home','Home: the Core mark leads the top bar; focus glows crimson'),('control','Control Center: the Core lockup heads the panel'),('update','Updates: the orbit fills like a progress ring'),('about','About: the hero render, Mark and Update, and the family')]):
    x=40+(k%2)*1000; y=140+(k//2)*575
    B.paste(Image.open(f'{n}.png').resize((960,540),Image.LANCZOS),(x,y)); bd.rectangle([x,y,x+959,y+539],outline=(50,46,58))
    bd.text((x,y+546),lab,font=f('SemiBold',24),fill=HINT)
B.save('../out/Core-UI-mockups.png'); print('ok')
