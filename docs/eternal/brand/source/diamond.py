import math, subprocess, os
exec(open('fam2.py').read().split("ROWS=[")[0])
def marq(cx,cy,h_top,h_bot,w,fill):
    return f'<path d="M{cx},{cy-h_top} Q{cx+w},{cy-1} {cx},{cy+h_bot} Q{cx-w},{cy-1} {cx},{cy-h_top} Z" fill="{fill}"/>'
def glint(x,y,s,fill): return f'<path d="M{x},{y-s} Q{x+s*0.14},{y-s*0.14} {x+s},{y} Q{x+s*0.14},{y+s*0.14} {x},{y+s} Q{x-s*0.14},{y+s*0.14} {x-s},{y} Q{x-s*0.14},{y-s*0.14} {x},{y-s} Z" fill="{fill}"/>'
def marqF(cx,cy,ht,hb,w,fill):
    return (f'<path d="M{cx},{cy-ht} C{cx+w*1.05},{cy-ht*0.5} {cx+w*1.05},{cy+hb*0.5} {cx},{cy+hb} '
            f'C{cx-w*1.05},{cy+hb*0.5} {cx-w*1.05},{cy-ht*0.5} {cx},{cy-ht} Z" fill="{fill}"/>')
def pear(cx,cy,ht,r,fill):
    by=cy+ht*0.15
    return (f'<path d="M{cx},{cy-ht} C{cx+r*0.45},{cy-ht*0.55} {cx+r},{by-r*0.55} {cx+r},{by} A{r},{r} 0 0 1 {cx-r},{by} '
            f'C{cx-r},{by-r*0.55} {cx-r*0.45},{cy-ht*0.55} {cx},{cy-ht} Z" fill="{fill}"/>')
def poly(pts,cx,cy,fill): return '<path d="M'+' L'.join(f'{cx+x:.2f},{cy+y:.2f}' for x,y in pts)+f' Z" fill="{fill}"/>'
MQ=[(0,-16),(6.5,-8.5),(9.5,0),(6.5,8.5),(0,15),(-6.5,8.5),(-9.5,0),(-6.5,-8.5)]
PR=[(0,-16),(5.5,-8.5),(9.5,-1),(9.5,4),(6,9.5),(0,12),(-6,9.5),(-9.5,4),(-9.5,-1),(-5.5,-8.5)]
def facets(pts,cx,cy,gy):
    L=lambda a,b:f'<path d="M{cx+a[0]:.2f},{cy+a[1]:.2f} L{cx+b[0]:.2f},{cy+b[1]:.2f}" stroke="#fff" stroke-width="1.5"/>'
    top=pts[0]; return (L(top,(0,pts[len(pts)//2][1]))+L((-9.5,gy),(9.5,gy))+L(pts[1],(0,gy))+L(pts[-1],(0,gy)))
H.update({
 'g-marq': poly(MQ,CX,GY,'#000')+facets(MQ,CX,GY,0),
 'g-pear': poly(PR,CX,GY,'#000')+facets(PR,CX,GY,-1),
 'p-marq': marqF(CX,GY,15,13,10,'#000'),
 'p-pear': pear(CX,GY-1,15,9.5,'#000'),
 'p-pearcut': pear(CX,GY-1,15,9.5,'#000')+pear(CX,GY+1,9,5.4,'#fff')+f'<rect x="{CX-0.8}" y="{GY-12}" width="1.6" height="9" fill="#000"/>',
 'd-plain':  marq(CX,GY,17,16,13,'#000'),
 'd-cut':    marq(CX,GY,17,16,13,'#000')+marq(CX,GY,10.5,9.5,7.2,'#fff')+f'<rect x="{CX-0.9}" y="{GY-10}" width="1.8" height="19" fill="#000"/>',
 'd-glint':  marq(CX,GY,16,15,12,'#000')+glint(CX+9,GY-13,5.5,'#000'),
})
def mark2(fg,heart,gem=None):
    s=mark(fg,heart,False)
    if gem:   # colour version: the diamond itself shown in pink inside the cut
        g=poly(PR,CX,GY,gem)+facets(PR,CX,GY,-1).replace('#fff',fg)
        s=s.replace('</svg>',f'<g transform="translate({CX} {GY}) scale(1.22) translate({-CX} {-GY})">{g}</g></svg>')
    return s
PINKV='#C46BFF'; PINK='#FF5CC6'
V=[('g-marq','#8A6BFF',None,'A  Marquise, faceted','Straight edges and facet lines:\na cut stone, not an eye.'),
   ('g-pear','#8A6BFF',None,'B  Pear, faceted','The cut in the artwork, faceted.\nRound-shouldered base, sharp top.'),
   ('p-pear','#8A6BFF',None,'C  Pear, smooth (before)','For comparison: without facets\nit reads as a water drop.'),
   ('g-pear',PINKV,PINK,'D  The pink stone','Colour version: pink-violet lock,\nthe stone itself in pink.')]
os.makedirs('dia',exist_ok=True); os.chdir('dia')
for i,(h,col,gem,_,_) in enumerate(V):
    open(f'{i}.svg','w').write(mark2(col,h,gem)); open(f'{i}-w.svg','w').write(mark('#FFFFFF',h,False))
    subprocess.run(['rsvg-convert','-w','460',f'{i}.svg','-o',f'{i}.png'],check=True)
    subprocess.run(['rsvg-convert','-w','64',f'{i}-w.svg','-o',f'{i}-64.png'],check=True)
from PIL import Image, ImageDraw, ImageFont
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(F+w+'.ttf',s)
STEEL=(201,209,217); HINT=(154,164,174)
B=Image.new('RGBA',(2400,1000),(0,0,0,255)); d=ImageDraw.Draw(B)
d.text((80,40),'Eternal: the pink diamond at the heart of the lock',font=f('Bold',52),fill=STEEL)
d.text((80,102),'A cut pink diamond replaces the star. The treasure behind the lock: two Eternal Atake ideas saying one thing.',font=f('Medium',26),fill=HINT)
for i,(h,col,gem,lab,cap) in enumerate(V):
    x=80+i*570; d.rectangle([x,170,x+530,860],outline=(70,76,86),width=2)
    B.alpha_composite(Image.open(f'{i}.png').convert('RGBA'),(x+35,180)); B.alpha_composite(Image.open(f'{i}-64.png').convert('RGBA'),(x+440,590))
    d.text((x+30,700),lab,font=f('Bold',32),fill=STEEL); d.multiline_text((x+30,750),cap,font=f('Medium',23),fill=HINT,spacing=5)
B.convert('RGB').save('../out/Eternal-diamond.png'); print('ok')
