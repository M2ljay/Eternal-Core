import math, subprocess, os
CX,CY=100,78; RH=30; HT=9; HB=24; YB=172; W=7; GAP=5
ORX,ORY,ROT=84,24,-16
def keyhole(off):
    th=math.atan2(HB-HT, YB-CY)              # stem side angle from vertical
    R=RH+off; ht=HT+off/math.cos(th); hb=HB+off/math.cos(th); yb=YB+off
    # right stem line: x = CX+ht + (y-CY)*tan(th); intersect with circle
    t=math.tan(th); a=1+t*t; b=2*(ht*t); c=ht*ht-R*R      # in (y-CY)=u: (ht+u t)^2+u^2=R^2
    u=(-b+math.sqrt(b*b-4*a*c))/(2*a); xr=CX+ht+u*t; y=CY+u; xl=2*CX-xr
    return f"M{xr:.3f},{y:.3f} A{R},{R} 0 1 0 {xl:.3f},{y:.3f} L{CX-hb:.3f},{yb} L{CX+hb:.3f},{yb} Z"
def orbit_pt(p):
    r=math.radians(ROT); x=ORX*math.cos(p); y=ORY*math.sin(p)
    return CX+x*math.cos(r)-y*math.sin(r), CY+x*math.sin(r)+y*math.cos(r)
p0=orbit_pt(0); p1=orbit_pt(math.pi)
FRONT=f"M{p0[0]:.3f},{p0[1]:.3f} A{ORX},{ORY} {ROT} 0 1 {p1[0]:.3f},{p1[1]:.3f}"
BACK =f"M{p1[0]:.3f},{p1[1]:.3f} A{ORX},{ORY} {ROT} 0 1 {p0[0]:.3f},{p0[1]:.3f} A{ORX},{ORY} {ROT} 0 1 {p1[0]:.3f},{p1[1]:.3f}"
L,LH,K=17,15,2.3
STAR=(f"M{CX},{CY-L} Q{CX+K},{CY-K} {CX+LH},{CY} Q{CX+K},{CY+K} {CX},{CY+L} "
      f"Q{CX-K},{CY+K} {CX-LH},{CY} Q{CX-K},{CY-K} {CX},{CY-L} Z")
BEZEL=keyhole(W)+" "+keyhole(0)
def svg(fg,bg,interior=None,parts=('back','bezel','interior','star','front'),size=200):
    defs=f'''<mask id="ko" maskUnits="userSpaceOnUse" x="-50" y="-50" width="300" height="300"><rect x="-50" y="-50" width="300" height="300" fill="#fff"/>
<path d="{FRONT}" stroke="#000" stroke-width="{W+2*GAP}" fill="none"/></mask>
<mask id="kb" maskUnits="userSpaceOnUse" x="-50" y="-50" width="300" height="300"><rect x="-50" y="-50" width="300" height="300" fill="#fff"/>
<path d="{keyhole(W+GAP)}" fill="#000"/></mask>
<radialGradient id="sp" cx="{CX}" cy="{CY}" r="110" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5B3FD6"/><stop offset=".35" stop-color="#24165E"/><stop offset="1" stop-color="#06040F"/></radialGradient>'''
    body=''
    if bg: body+=f'<rect width="200" height="200" fill="{bg}"/>'
    if 'back' in parts: body+=f'<path d="{BACK}" stroke="{fg}" stroke-width="{W}" fill="none" mask="url(#kb)"/>'
    g=''
    if 'interior' in parts and interior: g+=f'<path d="{keyhole(0)}" fill="{interior}"/>'
    if 'interior' in parts and interior=='url(#sp)':
        for x,y,r in ((84,140,1.3),(116,124,1.0),(104,158,1.6)): g+=f'<circle cx="{x}" cy="{y}" r="{r}" fill="#C9D1D9"/>'
    if 'bezel' in parts: g+=f'<path d="{BEZEL}" fill="{fg}" fill-rule="evenodd"/>'
    if 'star' in parts: g+=f'<path d="{STAR}" fill="{fg if fg!="#C9D1D9" else "#FFFFFF"}"/>'
    body+=f'<g mask="url(#ko)">{g}</g>'
    if 'front' in parts: body+=f'<path d="{FRONT}" stroke="{fg}" stroke-width="{W}" fill="none"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="{size}" height="{size}"><defs>{defs}</defs>{body}</svg>'
# --- custom wordmark: monoline, same stroke as the bezel
def wordmark(fg,bg=None,h=40,s=W,track=16):
    i=s/2; out=[]; x=0
    def P(d,w): out.append((d,w))
    letters=[]
    E=lambda w:[f"M{w},{i} H{i} V{h-i} H{w}",f"M{i},{h/2} H{w*0.82}"]
    T=lambda w:[f"M0,{i} H{w}",f"M{w/2},{i} V{h}"]
    def R(w):
        r=(h*0.55-i)/2; return [f"M{i},{h} V{i} H{w-r-i} A{r},{r} 0 0 1 {w-r-i},{h*0.55} H{i}",f"M{w*0.5},{h*0.55} L{w-i},{h}"]
    N=lambda w:[f"M{i},{h} V{i*0.6} L{w-i},{h-i*0.6} V0"]
    def A(w): return [f"M{i*0.4},{h} L{w/2},{i*0.6} L{w-i*0.4},{h}"]
    Lw=lambda w:[f"M{i},0 V{h-i} H{w}"]
    seq=[('E',E,26),('T',T,30),('E',E,26),('R',R,30),('N',N,30),('A',A,36),('L',Lw,25)]
    svgp=''
    for ch,fn,w in seq:
        for d in ([] if ch=='N' else fn(w)): svgp+=f'<path transform="translate({x},0)" d="{d}" stroke="{fg}" stroke-width="{s}" fill="none" stroke-linejoin="miter" stroke-miterlimit="10"/>'
        if ch=='N':   # drawn as solid strokes so the joins stay inside the cap height
            sw=s; svgp+=(f'<path transform="translate({x},0)" fill="{fg}" d="M0,0 H{sw} V{h} H0 Z M{w-sw},0 H{w} V{h} H{w-sw} Z '
                         f'M0,0 H{sw*1.25} L{w},{h} H{w-sw*1.25} Z"/>')
        if ch=='A':   # the lock: a keyhole where the crossbar would be
            kx=x+w/2; svgp+=f'<circle cx="{kx}" cy="{h*0.56}" r="4.2" fill="{fg}"/><path d="M{kx-2},{h*0.6} L{kx+2},{h*0.6} L{kx+3.6},{h-0.5} L{kx-3.6},{h-0.5} Z" fill="{fg}"/>'
        x+=w+track
    W_=x-track
    bgr=f'<rect x="-20" y="-20" width="{W_+40}" height="{h+40}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -20 {W_+40} {h+40}">{bgr}{svgp}</svg>'
os.chdir('master')
files={'eternal-master-colour.svg':svg('#C9D1D9',None,'url(#sp)'),
       'eternal-master-white.svg':svg('#FFFFFF',None,None),
       'eternal-master-black.svg':svg('#000000',None,None),
       'eternal-wordmark.svg':wordmark('#C9D1D9')}
for n,s in files.items(): open(n,'w').write(s)
# layer masks for the hero render
for part in ('back','bezel','star','front'):
    open(f'L-{part}.svg','w').write(svg('#FFFFFF',None,None,parts=(part,)))
open('L-interior.svg','w').write(svg('#FFFFFF',None,'#FFFFFF',parts=('interior',)))
for n in list(files)+[f'L-{p}.svg' for p in ('back','bezel','star','front','interior')]:
    w=2048 if n.startswith('L-') else 1024
    subprocess.run(['rsvg-convert','-w',str(w),n,'-o',n.replace('.svg','.png')],check=True)
print('ok')
