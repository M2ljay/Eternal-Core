from marks import *
import random
def seg_ring(d,cx,cy,rx,ry,rot,w,n,gap,front_col,back_col,lit=1.0):
    step=360/n
    for i in range(n):
        a0=i*step+gap/2; a1=(i+1)*step-gap/2; mid=(a0+a1)/2%360
        on = i < n*lit
        col = front_col if 0<=mid<=180 else back_col
        if not on: col=(45,48,56,255)
        band(d,cx,cy,rx,ry,rot,a0,a1,w,col)
def segs(d,cx,cy,rx,ry,rot,w,n,gap,fc,bc,front):
    step=360/n
    for i in range(n):
        a0=i*step+gap/2; a1=(i+1)*step-gap/2; mid=((a0+a1)/2)%360
        if (0<=mid<=180)==front: band(d,cx,cy,rx,ry,rot,a0,a1,w,fc if front else bc)
def reactor(S0, world=False, glow=True):
    S=S0*SS; im=Image.new('RGBA',(S,S),(0,0,0,0)); cx,cy=S*0.5,S*0.38; rot=-14
    if glow:
        g=Image.new('RGBA',(S,S),(0,0,0,0)); ImageDraw.Draw(g).ellipse([cx-S*0.32,cy-S*0.24,cx+S*0.32,cy+S*0.26],fill=(150,20,45,80)); im.alpha_composite(blur(g,S*0.08))
    st=Image.new('RGBA',(S,S),(0,0,0,0)); sd=ImageDraw.Draw(st); top=cy+S*0.05; bot=S*0.95
    for i in range(int(bot-top)):
        f=i/(bot-top); y=top+i; half=S*(0.018+0.11*f); a=int(255*(1-f*0.55))
        sd.line([(cx-half,y),(cx+half,y)],fill=(255,int(235-150*f),int(240-140*f),a))
    if glow: im.alpha_composite(blur(st,S*0.02))
    im.alpha_composite(st); d=ImageDraw.Draw(im)
    rings=[(S*0.36,S*0.215,S*0.030,24,4.5,CRIM+(255,),(120,24,40,255)),
           (S*0.25,S*0.15,S*0.022,16,7,STEEL+(255,),(105,112,126,255))]
    for rx,ry,w,n,gap,fc,bc in rings: segs(d,cx,cy,rx,ry,rot,w,n,gap,fc,bc,False)
    band(d,cx,cy,S*0.135,S*0.082,rot,0,360,S*0.016,CRIM+(255,))   # inner containment ring
    if glow:
        g=Image.new('RGBA',(S,S),(0,0,0,0)); ImageDraw.Draw(g).ellipse([cx-S*0.11,cy-S*0.11,cx+S*0.11,cy+S*0.11],fill=(255,230,235,170)); im.alpha_composite(blur(g,S*0.035)); d=ImageDraw.Draw(im)
    r=S*0.055; t=S*0.016; L=S*0.17
    d.ellipse([cx-r,cy-r,cx+r,cy+r],fill=(255,253,248))
    d.polygon([(cx,cy-L),(cx+t,cy),(cx,cy+L*0.6),(cx-t,cy)],fill=(255,255,255))
    d.polygon([(cx-L*0.9,cy),(cx,cy-t),(cx+L*0.9,cy),(cx,cy+t)],fill=(255,255,255))
    for rx,ry,w,n,gap,fc,bc in rings: segs(d,cx,cy,rx,ry,rot,w,n,gap,fc,bc,True)
    if world:
        a=math.radians(40); rx,ry=S*0.36,S*0.215; x=rx*math.cos(a); y=ry*math.sin(a); rr=math.radians(rot)
        px,py=cx+x*math.cos(rr)-y*math.sin(rr), cy+x*math.sin(rr)+y*math.cos(rr); R=S*0.06
        d.ellipse([px-R*1.35,py-R*1.35,px+R*1.35,py+R*1.35],fill=(0,0,0,255))
        for k in range(int(R),0,-1):
            f=k/R; col=tuple(int(CORE[0][i]*(1-f)+CORE[1][i]*f) for i in range(3)); o=-(R-k)*0.4
            d.ellipse([px+o-k,py+o-k,px+o+k,py+o+k],fill=col+(255,))
    return im.resize((S0,S0),Image.LANCZOS)
R1=reactor(1024); R1.save('out/core-reactor-mark.png')
tile(R1).save('out/core-reactor-app-icon.png')
lockup(R1,spaced('CORE'),'by Eternal',1000,300,(0,0,0,0)).save('out/core-reactor-lockup.png')
# power-on strip: segments lighting in sequence
def power(S0,lit):
    m=reactor(S0); return m
W,H=2400,1500; B=Image.new('RGBA',(W,H),(0,0,0,255)); d=ImageDraw.Draw(B); random.seed(3)
for _ in range(900):
    x,y=random.uniform(0,W),random.uniform(0,H); v=random.randint(40,140); r=random.choice([0.6,1,1.4]); d.ellipse([x-r,y-r,x+r,y+r],fill=(v,v,v+10))
d.text((80,50),'Core: the reactor returns',font=font('Bold',56),fill=STEEL)
d.text((80,118),'Same lock as Eternal, but Core\'s orbit is its reactor: segmented rings around the star, lighting in sequence at power-on.',font=font('Medium',26),fill=HINT)
def panel(x,y,w,h,title):
    d.rectangle([x,y,x+w,y+h],outline=(45,50,58),width=2); d.rectangle([x,y-14,x+50,y-10],fill=CRIM); d.text((x,y-58),title,font=font('Bold',30),fill=STEEL)
panel(80,240,700,760,'A  REACTOR'); B.alpha_composite(reactor(560),(150,280))
panel(850,240,700,760,'B  REACTOR + CORE\'S WORLD'); B.alpha_composite(reactor(560,world=True),(920,280))
for px in (80,850):
    cw=d.textlength(spaced('CORE'),font=font('Bold',64)); d.text((px+350-cw/2,840),spaced('CORE'),font=font('Bold',64),fill=STEEL)
    tw=d.textlength('by Eternal',font=font('Medium',28)); d.text((px+350-tw/2,920),'by Eternal',font=font('Medium',28),fill=HINT)
panel(1620,240,700,360,'ETERNAL  BESIDE  CORE'); B.alpha_composite(tile(E1,260),(1680,300)); B.alpha_composite(tile(R1,260),(2000,300))
panel(1620,700,700,300,'SMALL SIZES  (128, 64, 32, 16 px)')
x=1660
for s in (128,64,32,16):
    B.alpha_composite(reactor(s,glow=s>=64),(x,850-s//2)); x+=s+50
panel(80,1110,2240,300,'LOCKUP')
B.alpha_composite(lockup(R1,spaced('CORE'),'by Eternal',760,220,(0,0,0,0)),(140,1150))
d.text((1000,1190),'Power-on: the rings light segment by segment, inner ring first,',font=font('Medium',26),fill=HINT)
d.text((1000,1228),'then the star ignites and the stem falls. The same beat opens Core',font=font('Medium',26),fill=HINT)
d.text((1000,1266),'after the system zoom in the opening sequence.',font=font('Medium',26),fill=HINT)
B.convert('RGB').save('out/Core-reactor.png'); print('ok')
