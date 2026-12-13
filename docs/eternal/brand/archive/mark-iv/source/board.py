from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math
S=4  # supersample
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
def font(w,sz): return ImageFont.truetype(F+w+'.ttf', sz)
BLACK=(0,0,0); GUN=(26,29,33); RAISED=(42,47,54); CRIM=(215,38,61); CRIMT=(234,90,104); STEEL=(201,209,217); HINT=(154,164,174)
VIOLET=(124,77,255); BLUE=(70,130,255)

def stars(im,n,seed=1,box=None):
    random.seed(seed); d=ImageDraw.Draw(im); x0,y0,x1,y1=box or (0,0,im.width,im.height)
    for _ in range(n):
        x=random.uniform(x0,x1); y=random.uniform(y0,y1); r=random.choice([1,1,1,1.5,2])*S/2; v=random.randint(90,235)
        d.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,min(255,v+12)))

def canvas(sz,bg=(0,0,0,0)): return Image.new('RGBA',(sz*S,sz*S),bg)
def down(im,sz): return im.resize((sz,sz),Image.LANCZOS)

# ---- marks, drawn on a transparent square of size sz (final px) ----
def mark_orbit(sz, lit=1.0):
    im=canvas(sz); d=ImageDraw.Draw(im); c=sz*S/2; R=sz*S*0.42
    # orbit ellipse tilted: draw on separate layer and rotate
    orb=canvas(sz); od=ImageDraw.Draw(orb); w=max(2,int(sz*S*0.035))
    box=[c-R,c-R*0.36,c+R,c+R*0.36]
    od.arc(box,200,200+340*lit,fill=CRIM,width=w)
    # orbit markers
    for a in (25,145,265):
        if a<=200+340*lit-360 or a>=200 or lit>=1:
            t=math.radians(a); x=c+R*math.cos(t); y=c+R*0.36*math.sin(t); r=w*1.1
            od.ellipse([x-r,y-r,x+r,y+r],fill=STEEL)
    orb=orb.rotate(-24,resample=Image.BICUBIC,center=(c,c))
    # back half of orbit behind star: draw orbit, then star, then front arc again
    im.alpha_composite(orb)
    r=sz*S*0.15
    d.ellipse([c-r,c-r,c+r,c+r],fill=STEEL)
    r2=r*0.42; d.ellipse([c-r2,c-r2,c+r2,c+r2],fill=CRIM)
    # four-point sparkle
    L=sz*S*0.30; t=sz*S*0.018
    d.polygon([(c,c-L),(c+t,c),(c,c+L),(c-t,c)],fill=(255,255,255))
    d.polygon([(c-L*0.6,c),(c,c-t),(c+L*0.6,c),(c,c+t)],fill=(255,255,255))
    # front part of orbit (lower half) over the star
    front=canvas(sz); fd=ImageDraw.Draw(front); fd.arc(box,20,160,fill=CRIM,width=w)
    front=front.rotate(-24,resample=Image.BICUBIC,center=(c,c)); im.alpha_composite(front)
    return down(im,sz)

def mark_reactor(sz, lit=0.75):
    im=canvas(sz); d=ImageDraw.Draw(im); c=sz*S/2
    def seg_ring(R,w,n,gap,frac,on,off):
        for i in range(n):
            a0=-90+i*360/n+gap/2; a1=-90+(i+1)*360/n-gap/2
            d.arc([c-R,c-R,c+R,c+R],a0,a1,fill=on if i< n*frac else off,width=w)
    seg_ring(sz*S*0.46,int(sz*S*0.06),24,4,lit,CRIM,RAISED)
    seg_ring(sz*S*0.33,int(sz*S*0.045),12,8,1.0,STEEL,RAISED)
    r=sz*S*0.17; d.ellipse([c-r,c-r,c+r,c+r],fill=GUN,outline=CRIM,width=int(sz*S*0.02))
    r=sz*S*0.07; d.ellipse([c-r,c-r,c+r,c+r],fill=(255,255,255))
    return down(im,sz)

def mark_portal(sz, seed=3):
    im=canvas(sz); d=ImageDraw.Draw(im); c=sz*S/2; R=sz*S*0.44; w=int(sz*S*0.09)
    inner=canvas(sz,(0,0,0,255)); stars(inner,int(sz*2.4),seed); stars(inner,int(sz*0.25),seed+7)
    idr=ImageDraw.Draw(inner)
    # planet limb (Earth-like arc) with violet-blue gradient rim, nod to the space art
    pr=sz*S*0.70; py=c+sz*S*0.86
    for k in range(18):
        col=tuple(int(VIOLET[i]+(BLUE[i]-VIOLET[i])*k/17) for i in range(3))
        idr.ellipse([c-pr+k*2,py-pr+k*2,c+pr-k*2,py+pr-k*2],outline=col,width=3)
    idr.ellipse([c-pr+34,py-pr+34,c+pr-34,py+pr-34],fill=(14,18,40))
    mask=Image.new('L',inner.size,0); ImageDraw.Draw(mask).ellipse([c-R+w/2,c-R+w/2,c+R-w/2,c+R-w/2],fill=255)
    im.paste(inner,(0,0),mask)
    # ring with a gap on the right = C
    d.arc([c-R,c-R,c+R,c+R],30,300,fill=STEEL,width=w)
    d.arc([c-R,c-R,c+R,c+R],300,334,fill=CRIM,width=w)
    return down(im,sz)

def mark_eternal(sz):
    # maker mark: an E built from three orbit arcs around a single star point
    im=canvas(sz); d=ImageDraw.Draw(im); c=sz*S/2; w=int(sz*S*0.06)
    for k,yy in enumerate((-0.26,0,0.26)):
        L=sz*S*(0.34 if k!=1 else 0.26); y=c+yy*sz*S
        d.arc([c-L*1.6-sz*S*0.05,y-sz*S*0.10,c+L*0.4,y+sz*S*0.10],200,340,fill=STEEL,width=w) if False else None
        d.rounded_rectangle([c-sz*S*0.30,y-w/2,c-sz*S*0.30+L*1.6,y+w/2],radius=w/2,fill=STEEL)
    d.rounded_rectangle([c-sz*S*0.30,c-sz*S*0.26-w/2,c-sz*S*0.30+w,c+sz*S*0.26+w/2],radius=w/2,fill=STEEL)
    sx=c+sz*S*0.26; sy=c; L=sz*S*0.11; t=sz*S*0.02
    d.polygon([(sx,sy-L),(sx+t,sy),(sx,sy+L),(sx-t,sy)],fill=CRIM); d.polygon([(sx-L,sy),(sx,sy-t),(sx+L,sy),(sx,sy+t)],fill=CRIM)
    return down(im,sz)

def badge(text,w=150,h=44):
    im=Image.new('RGBA',(w*S,h*S),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.rectangle([0,0,w*S,h*S],fill=GUN); d.rectangle([0,h*S-4*S,w*S,h*S],fill=CRIM)
    f=font('SemiBold',int(h*0.55)*S); tw=d.textlength(text,font=f); d.text(((w*S-tw)/2,h*0.12*S),text,font=f,fill=STEEL)
    return im.resize((w,h),Image.LANCZOS)

def tile(mk,size=200):
    t=Image.new('RGBA',(size,size),GUN+(255,)); m=mk(int(size*0.72)); t.alpha_composite(m,((size-m.width)//2,(size-m.height)//2)); return t

def boot(mk,w=420,h=236,seed=9):
    b=Image.new('RGBA',(w*S,h*S),(0,0,0,255)); stars(b,260,seed); b=b.resize((w,h),Image.LANCZOS)
    m=mk(int(h*0.46)); b.alpha_composite(m,((w-m.width)//2,int(h*0.12)))
    d=ImageDraw.Draw(b); f=font('Bold',30); t='CORE'; tw=d.textlength(t,font=f); d.text(((w-tw)/2,h*0.62),t,font=f,fill=STEEL)
    f2=font('Medium',13); t2='by  ETERNAL'; tw2=d.textlength(t2,font=f2); d.text(((w-tw2)/2,h*0.62+36),t2,font=f2,fill=HINT)
    return b

W,H=1920,1240
B=Image.new('RGBA',(W*S,H*S),(0,0,0,255)); stars(B,900,42); B=B.resize((W,H),Image.LANCZOS); d=ImageDraw.Draw(B)
d.text((60,40),'Core logo — four directions',font=font('Bold',46),fill=STEEL)
d.text((60,98),'Original marks for Core by Eternal. Row 1: icon tile.  Row 2: TV size on black.  Row 3: boot frame.  Crimson #D7263D · steel #C9D1D9 · gunmetal #1A1D21',font=font('Medium',22),fill=HINT)
cols=[('1  ORBIT','A star core inside a tilted crimson orbit;\nticks become orbit markers. Boot: the orbit\ndraws itself, then the star ignites.',mark_orbit),
      ('2  REACTOR','Segmented rings around a bright centre;\nsegments light in sequence like a power-on.\nThe current ring, evolved.',mark_reactor),
      ('3  PORTAL','A window into space: starfield and a planet\nlimb inside, a gap in the ring forms the C.\nThe stars inside move on screen.',mark_portal),
      ('4  MONOGRAM SYSTEM','Eternal maker mark (an E with a star) +\nCore platform mark + a Roman-numeral badge\nfor each Mark. Pairs with 1, 2 or 3.',None)]
cw=(W-120)//4
for i,(title,desc,mk) in enumerate(cols):
    x=60+i*cw
    d.rectangle([x,150,x+cw-30,154],fill=CRIM)
    d.text((x,168),title,font=font('Bold',30),fill=STEEL)
    d.multiline_text((x,210),desc,font=font('Medium',19),fill=HINT,spacing=4)
    if mk:
        B.alpha_composite(tile(mk,180),(x,300))
        big=mk(300); B.alpha_composite(big,(x+(cw-30-300)//2,500))
        bt=boot(mk); B.alpha_composite(bt,(x,830))
    else:
        B.alpha_composite(tile(mark_eternal,180),(x,300))
        d.text((x+192,350),'ETERNAL',font=font('Bold',30),fill=STEEL); d.text((x+192,388),'maker mark',font=font('Medium',18),fill=HINT)
        # lockup: eternal mark | divider | core portal mark + badge
        lk=Image.new('RGBA',(cw-30,300),(0,0,0,0))
        lk.alpha_composite(mark_eternal(120),(0,90)); ld=ImageDraw.Draw(lk); ld.rectangle([132,100,134,200],fill=RAISED)
        lk.alpha_composite(mark_orbit(120),(150,90))
        ld.text((280,105),'CORE',font=font('Bold',44),fill=STEEL); ld.text((282,158),'by ETERNAL',font=font('Medium',18),fill=HINT)
        B.alpha_composite(lk,(x,500))
        for j,t in enumerate(['MARK III','MARK IV']):
            B.alpha_composite(badge(t),(x+j*165,700))
        d.text((x,760),'Update 18 shows only in About and\nupdate screens, under the Mark badge.',font=font('Medium',18),fill=HINT)
        bt=boot(mark_orbit); bd=ImageDraw.Draw(bt); bb=badge('MARK IV',110,32); bt.alpha_composite(bb,(420-110-14,236-32-16)); B.alpha_composite(bt,(x,830))
d.text((60,1090),'Boot frames show each mark on Core\'s starfield with the Rajdhani wordmark. Event colours can replace crimson on Canon Event days.',font=font('Medium',20),fill=HINT)
d.text((60,1124),'All four are original shapes; none reuses the Eternal Atake keyhole or an Iron Man design.',font=font('Medium',20),fill=HINT)
B.convert('RGB').save('/home/claude/scratch/prev/CoreLogo-directions.png')
print('ok')
