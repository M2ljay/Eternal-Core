import math, subprocess, os
exec(open('fam2.py').read().split("ROWS=[")[0])
MQ=[(0,-16),(5.4,-8.5),(7.8,-1.5),(5.6,7.5),(0,15),(-5.6,7.5),(-7.8,-1.5),(-5.4,-8.5)]
def P(pts,k,dy=0): return [(CX+x*k,GY+y*k+dy) for x,y in pts]
def pth(pts): return 'M'+' L'.join(f'{x:.3f},{y:.3f}' for x,y in pts)+' Z'
def grow(pts,g):   # offset a convex polygon outward by g
    cx=sum(p[0] for p in pts)/len(pts); cy=sum(p[1] for p in pts)/len(pts); n=len(pts); lines=[]
    for i in range(n):
        a,b=pts[i],pts[(i+1)%n]; dx,dy=b[0]-a[0],b[1]-a[1]; L=math.hypot(dx,dy); nx,ny=dy/L,-dx/L
        if (a[0]-cx)*nx+(a[1]-cy)*ny<0: nx,ny=-nx,-ny
        lines.append(((a[0]+nx*g,a[1]+ny*g),(dx,dy)))
    out=[]
    for i in range(n):
        (p1,d1),(p2,d2)=lines[i-1],lines[i]; den=d1[0]*d2[1]-d1[1]*d2[0]
        t=((p2[0]-p1[0])*d2[1]-(p2[1]-p1[1])*d2[0])/den; out.append((p1[0]+d1[0]*t,p1[1]+d1[1]*t))
    return out
K=0.9; GEM=P(MQ,K,1.2); DY=0
fp=band(-0.03,PI+0.03,taper); ko=band(-0.03,PI+0.03,taper,GAP); bp=band(PI,2*PI,taper)
def M(i,inner): return f'<mask id="{i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/>{inner}</mask>'
def mark(fg,style='set',gem_col=None,bg=None,guides=False):
    top,bot=GEM[0],GEM[4]; left,right=GEM[6],GEM[2]
    keel=f'<path d="M{top[0]},{top[1]} L{bot[0]},{bot[1]}" stroke="#000" stroke-width="2.2"/>'
    girdle=f'<path d="M{left[0]},{left[1]} L{right[0]},{right[1]}" stroke="#000" stroke-width="2.2"/>'
    gc=gem_col or fg
    if style=='cut':
        cut=f'<path d="{pth(GEM)}" fill="#000"/>'; gem=''
    elif style=='set':   # a solid stone in a setting: a gap all round, one facet line
        cut=f'<path d="{pth(grow(GEM,2.1))}" fill="#000"/>'
        gem=f'<path d="{pth(GEM)}" fill="{gc}" mask="url(#f)"/>'
    elif style=='table': # cut stone with a solid table inside
        cut=f'<path d="{pth(GEM)}" fill="#000"/>'; gem=f'<path d="{pth(P([(x*0.46,y*0.46) for x,y in MQ],K))}" fill="{gc}"/>'
    defs=M('k',f'<path d="{ko}" fill="#000"/>'+cut)+M('b',f'<path d="{keyhole(GAP)}" fill="#000"/>')+M('f',girdle.replace('stroke-width="2.2"','stroke-width="2.6"'))
    body=(f'<rect x="-60" y="-60" width="320" height="320" fill="{bg}"/>' if bg else '')
    body+=f'<path d="{bp}" fill="{fg}" mask="url(#b)"/><path d="{keyhole(0)}" fill="{fg}" mask="url(#k)"/>{gem}<path d="{fp}" fill="{fg}"/>'
    if guides:
        g='stroke="#39D0FF" stroke-width="0.45" fill="none" stroke-dasharray="2 1.5"'
        body+=f'<circle cx="{CX}" cy="{CY}" r="{RH}" {g}/><circle cx="{CX}" cy="{GY}" r="{19*K}" {g}/>'
        body+=f'<line x1="{CX}" y1="0" x2="{CX}" y2="200" {g}/><line x1="0" y1="{CY}" x2="200" y2="{CY}" {g}/><line x1="0" y1="{GY}" x2="200" y2="{GY}" {g}/>'
        body+=f'<ellipse cx="{CX}" cy="{OCY}" rx="{ORX}" ry="{ORY}" transform="rotate({ROT} {CX} {OCY})" {g}/>'
        th=math.atan2(HB-HT,YB-CY); body+=f'<line x1="{CX+HT-30*math.tan(th)}" y1="{CY-30}" x2="{CX+HB+12*math.tan(th)}" y2="{YB+12}" {g}/><line x1="{CX-HT+30*math.tan(th)}" y1="{CY-30}" x2="{CX-HB-12*math.tan(th)}" y2="{YB+12}" {g}/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200"><defs>{defs}</defs>{body}</svg>'
if __name__=='__main__':
    os.chdir('perfect')
    for st in ('cut','set','table'):
        open(f'{st}.svg','w').write(mark('#B65CFF',st)); open(f'{st}-w.svg','w').write(mark('#FFFFFF',st))
        subprocess.run(['rsvg-convert','-w','400',f'{st}.svg','-o',f'{st}.png'],check=True)
        for z in (64,32,16): subprocess.run(['rsvg-convert','-w',str(z),f'{st}-w.svg','-o',f'{st}-{z}.png'],check=True)
    from PIL import Image
    B=Image.new('RGBA',(1200,520),(0,0,0,255))
    for i,st in enumerate(('cut','set','table')):
        B.alpha_composite(Image.open(f'{st}.png').convert('RGBA'),(i*400,0)); x=i*400+80
        for z in (64,32,16): B.alpha_composite(Image.open(f'{st}-{z}.png').convert('RGBA'),(x,450-z//2)); x+=z+40
    B.save('/tmp/gemcheck.png'); print('ok')
