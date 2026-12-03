import math, subprocess, os
src=open('solid.py').read().split("os.chdir('solid')")[0]; exec(src)
# star with a longer lower point that falls toward the stem
def star2(cx,cy,L,LB,LH,K): return (f"M{cx},{cy-L} Q{cx+K},{cy-K} {cx+LH},{cy} Q{cx+K},{cy+K} {cx},{cy+LB} Q{cx-K},{cy+K} {cx-LH},{cy} Q{cx-K},{cy-K} {cx},{cy-L} Z")
STARX=star2(CX,CY-17,13,19,11,1.8)
r=math.radians(ROT)
def pt(t,rx=ORX,ry=ORY,ocy=None):
    ocy=OCY if ocy is None else ocy; x=rx*math.cos(t); y=ry*math.sin(t); return CX+x*math.cos(r)-y*math.sin(r), ocy+x*math.sin(r)+y*math.cos(r)
def band(t0,t1,wf,extra=0,rx=ORX,ry=ORY,n=240):
    o=[];i=[]
    for k in range(n+1):
        t=t0+(t1-t0)*k/n; a=pt(t,rx,ry); b=pt(t+1e-3,rx,ry); dx,dy=b[0]-a[0],b[1]-a[1]; L=math.hypot(dx,dy); nx,ny=-dy/L,dx/L
        w=wf(t,k/n)/2+extra; o.append((a[0]+nx*w,a[1]+ny*w)); i.append((a[0]-nx*w,a[1]-ny*w))
    pts=o+i[::-1]; return "M"+" L".join(f"{x:.2f},{y:.2f}" for x,y in pts)+" Z"
def isfront(t): return math.sin(t)>0
def build(fg,front_paths,back_paths):
    ko=''.join(f'<path d="{p}" fill="#000"/>' for p in front_paths[1])
    m=f'''<mask id="k" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/>{ko}<path d="{STARX}" fill="#000"/></mask>
<mask id="b" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/><path d="{keyhole(GAP)}" fill="#000"/></mask>'''
    body=''.join(f'<path d="{p}" fill="{fg}" mask="url(#b)"/>' for p in back_paths)
    body+=f'<path d="{keyhole(0)}" fill="{fg}" mask="url(#k)"/>'
    body+=''.join(f'<path d="{p}" fill="{fg}"/>' for p in front_paths[0])
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200"><defs>{m}</defs>{body}</svg>'
PI=math.pi
def opt_current():
    w=lambda t,u:W
    return ([band(-0.03,PI+0.03,w)],[band(-0.03,PI+0.03,w,GAP)]),[band(PI,2*PI,w)]
def opt_taper():   # thick in front, thin behind: perspective
    w=lambda t,u: 4+9*(0.5+0.5*math.sin(t))
    return ([band(-0.03,PI+0.03,w)],[band(-0.03,PI+0.03,w,GAP)]),[band(PI,2*PI,w)]
def opt_swoosh():  # one open sweep: fades in behind, thickest in front, ends in a point
    def w(t,u): return 13*math.sin(min(1,u*1.0)*PI)**0.8
    # from back-right (t=300deg) round the left to the front, ending at the right (t=-20deg+360)
    t0,t1=math.radians(300),math.radians(300-300)
    # split into back part (sin<0) and front part (sin>0)
    tb=math.radians(180)   # crossing from back to front happens at t=180 going downward
    full=lambda t,u: w(t,u)
    pts_back=band(t0,tb,lambda t,u: w(t,u*(300-180)/300),0)
    pts_front=band(tb,t1,lambda t,u: w(t,(120+u*180)/300),0)
    pts_front_ko=band(tb,t1,lambda t,u: w(t,(120+u*180)/300),GAP)
    return ([pts_front],[pts_front_ko]),[pts_back]
def opt_double():
    a=lambda t,u:5.5
    f=[band(-0.03,PI+0.03,a),band(-0.03,PI+0.03,a,rx=ORX-16,ry=ORY-5)]; k=[band(-0.03,PI+0.03,a,GAP),band(-0.03,PI+0.03,a,GAP,rx=ORX-16,ry=ORY-5)]
    b=[band(PI,2*PI,a),band(PI,2*PI,a,rx=ORX-16,ry=ORY-5)]
    return (f,k),b
def opt_sash():    # front only: a single band across the lock, tapering to points
    w=lambda t,u: 13*math.sin(u*PI)**1.1
    return ([band(math.radians(-20),math.radians(184),w)],[band(math.radians(-20),math.radians(184),w,GAP)]),[]
OPTS={'current':opt_current,'taper':opt_taper,'swoosh':opt_swoosh,'double':opt_double,'sash':opt_sash}
os.chdir('rings')
for k,fn in OPTS.items():
    (fp,bp)=fn(); 
    for col,tag in (('#8A6BFF','v'),('#FFFFFF','w')): open(f'{k}-{tag}.svg','w').write(build(col,fp,bp))
    subprocess.run(['rsvg-convert','-w','460',f'{k}-v.svg','-o',f'{k}-460.png'],check=True)
    for z in (64,32,16): subprocess.run(['rsvg-convert','-w',str(z),f'{k}-w.svg','-o',f'{k}-{z}.png'],check=True)
print('ok')
