import math, subprocess, os
CX,CY=100,74; RH=36; HT=13; HB=31; YB=176
W,GAP=10,4.5; ORX,ORY,ROT=86,20,-16
def keyhole(off):
    th=math.atan2(HB-HT,YB-CY); R=RH+off; ht=HT+off/math.cos(th); hb=HB+off/math.cos(th); yb=YB+off
    t=math.tan(th); a=1+t*t; b=2*ht*t; c=ht*ht-R*R; u=(-b+math.sqrt(b*b-4*a*c))/(2*a)
    xr=CX+ht+u*t; y=CY+u; xl=2*CX-xr
    return f"M{xr:.3f},{y:.3f} A{R},{R} 0 1 0 {xl:.3f},{y:.3f} L{CX-hb:.3f},{yb} L{CX+hb:.3f},{yb} Z"
OCY=CY-12
def op(p):
    r=math.radians(ROT); x=ORX*math.cos(p); y=ORY*math.sin(p); return CX+x*math.cos(r)-y*math.sin(r), OCY+x*math.sin(r)+y*math.cos(r)
p0,p1=op(0),op(math.pi)
FRONT=f"M{p0[0]:.3f},{p0[1]:.3f} A{ORX},{ORY} {ROT} 0 1 {p1[0]:.3f},{p1[1]:.3f}"
RING=FRONT+f" A{ORX},{ORY} {ROT} 0 1 {p0[0]:.3f},{p0[1]:.3f}"
def star(cx,cy,L,LH,K): return (f"M{cx},{cy-L} Q{cx+K},{cy-K} {cx+LH},{cy} Q{cx+K},{cy+K} {cx},{cy+L} Q{cx-K},{cy+K} {cx-LH},{cy} Q{cx-K},{cy-K} {cx},{cy-L} Z")
STAR=star(CX,CY-15,14,12,1.9)
def mark(fg,bg=None,size=200,cut=None):
    m=f'''<mask id="k" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/>
<path d="{FRONT}" stroke="#000" stroke-width="{W+2*GAP}" fill="none"/><path d="{STAR}" fill="#000"/></mask>
<mask id="b" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/><path d="{keyhole(GAP)}" fill="#000"/></mask>'''
    body=(f'<rect x="-60" y="-60" width="320" height="320" fill="{bg}"/>' if bg else '')
    body+=f'<path d="{RING}" stroke="{fg}" stroke-width="{W}" fill="none" mask="url(#b)"/>'
    body+=f'<path d="{keyhole(0)}" fill="{fg}" mask="url(#k)"/>'
    body+=f'<path d="{FRONT}" stroke="{fg}" stroke-width="{W}" fill="none"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200" width="{size}" height="{size}"><defs>{m}</defs>{body}</svg>'
def wordmark(fg,h=40,s=8,track=12):
    i=s/2; x=0; out=''
    def stroke(d): return f'<path transform="translate({x},0)" d="{d}" stroke="{fg}" stroke-width="{s}" fill="none" stroke-linejoin="miter"/>'
    def poly(d): return f'<path transform="translate({x},0)" d="{d}" fill="{fg}"/>'
    for ch,w in [('E',27),('T',31),('E',27),('R',32),('N',33),('A',40),('L',26)]:
        if ch=='E': out+=stroke(f"M{w},{i} H{i} V{h-i} H{w}")+stroke(f"M{i},{h/2} H{w*0.85}")
        if ch=='T': out+=stroke(f"M0,{i} H{w}")+stroke(f"M{w/2},{i} V{h}")
        if ch=='R':
            r=(h*0.56-i)/2; out+=stroke(f"M{i},{h} V{i} H{w-r-i} A{r},{r} 0 0 1 {w-r-i},{h*0.56} H{i}")+poly(f"M{w*0.42},{h*0.56-i} H{w*0.42+s*1.2} L{w},{h} H{w-s*1.3} Z")
        if ch=='N': out+=poly(f"M0,0 H{s} V{h} H0 Z M{w-s},0 H{w} V{h} H{w-s} Z M0,0 H{s*1.3} L{w},{h} H{w-s*1.3} Z")
        if ch=='L': out+=stroke(f"M{i},0 V{h-i} H{w}")
        if ch=='A':
            a=s*0.65; out+=poly(f"M0,{h} L{w/2-a},0 H{w/2+a} L{w},{h} H{w-s*1.25} L{w/2},{s*1.6} L{s*1.25},{h} Z")
            kx=x+w/2; out+=f'<circle cx="{kx}" cy="{h*0.6}" r="5" fill="{fg}"/><path d="M{kx-2.4},{h*0.62} H{kx+2.4} L{kx+4.4},{h} H{kx-4.4} Z" fill="{fg}"/>'
        x+=w+track
    Wd=x-track; return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 {Wd+20} {h+20}">{out}</svg>'
os.chdir('solid')
V='#8A6BFF'
files={'eternal-solid-violet.svg':mark(V),'eternal-solid-white.svg':mark('#FFFFFF'),'eternal-solid-black.svg':mark('#000000'),
       'eternal-wordmark-heavy.svg':wordmark('#C9D1D9'),'eternal-wordmark-heavy-violet.svg':wordmark(V)}
for n,s in files.items(): open(n,'w').write(s)
R=lambda n,w,o: subprocess.run(['rsvg-convert','-w',str(w),n,'-o',o],check=True)
R('eternal-solid-violet.svg',520,'v520.png'); R('eternal-solid-white.svg',300,'w300.png'); R('eternal-solid-black.svg',300,'b300.png')
R('eternal-solid-violet.svg',1024,'eternal-solid-violet.png'); R('eternal-wordmark-heavy.svg',1100,'wm.png')
for s in (128,64,32,16):
    R('eternal-solid-white.svg',s,f's{s}.png'); R('../master/eternal-master-white.svg',s,f'o{s}.png')
print('ok')
