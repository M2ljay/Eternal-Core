import subprocess, os, math
exec(open('final_mark.py').read())
exec(open('finalboard.py').read().split("src=open('solid.py')")[0].split("exec(open('final_mark.py').read())")[1])
CR='#E0314A'; CRL='#FF8A9A'; CRD='#9E1028'; HOT='#FFE6EA'
RC=(CX,GY+0.6)
def segs_c(n,r,w,gap,fill,phase=-90):
    out=''
    for j in range(n):
        a0=math.radians(j*360/n+gap/2+phase); a1=math.radians((j+1)*360/n-gap/2+phase); ro,ri=r+w/2,r-w/2
        Pp=lambda R,a:(RC[0]+R*math.cos(a),RC[1]+R*math.sin(a)); p=[Pp(ro,a0),Pp(ro,a1),Pp(ri,a1),Pp(ri,a0)]
        f=fill[j] if isinstance(fill,list) else fill
        out+=f'<path d="M{p[0][0]:.2f},{p[0][1]:.2f} A{ro},{ro} 0 0 1 {p[1][0]:.2f},{p[1][1]:.2f} L{p[2][0]:.2f},{p[2][1]:.2f} A{ri},{ri} 0 0 0 {p[3][0]:.2f},{p[3][1]:.2f} Z" fill="{f}"/>'
    return out
def reactor(n,accent,mono=None):
    if mono: return segs_c(n,9.6,4.4,18 if n==3 else 14,mono)+f'<circle cx="{RC[0]}" cy="{RC[1]}" r="4.3" fill="{mono}"/>'
    tones=[CRL,accent,CRD] if n==3 else [CRL,CRL,accent,CRD,CRD,accent]
    return segs_c(n,9.6,4.4,18 if n==3 else 14,tones)+f'<circle cx="{RC[0]}" cy="{RC[1]}" r="4.6" fill="{accent}"/><circle cx="{RC[0]-0.6}" cy="{RC[1]-0.6}" r="2.6" fill="{HOT}"/>'
def core_mark(lock,accent,n=3,bg=None,mono=False):
    socket=f'<circle cx="{RC[0]}" cy="{RC[1]}" r="12.8" fill="#000"/>'
    wx,wy=pt(WT); Rw=8.5
    defs=M('k',f'<path d="{ko}" fill="#000"/>'+socket)+M('b',f'<path d="{keyhole(GAP)}" fill="#000"/>')
    body=(f'<rect x="-60" y="-60" width="320" height="320" fill="{bg}"/>' if bg else '')
    body+=f'<path d="{bp}" fill="{lock}" mask="url(#b)"/><path d="{keyhole(0)}" fill="{lock}" mask="url(#k)"/>'
    body+=reactor(n,accent,lock if mono else None)+f'<path d="{fp}" fill="{lock}"/>'
    wc=lock if mono else accent
    body+=f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw+GAP}" fill="{bg or "#0B0710"}"/><circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw}" fill="{wc}"/>'
    if not mono: body+=f'<circle cx="{wx-2.6:.2f}" cy="{wy-2.6:.2f}" r="3.2" fill="{CRL}" opacity="0.8"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200"><defs>{defs}</defs>{body}</svg>'
os.chdir('core')
V=[('eternal',None,'ETERNAL','The maker, for reference.'),
   ('a',core_mark(PT,CR,3,'#0B0710'),'A  Platinum, tri reactor','Same platinum lock as Eternal. Crimson\nlives only in the reactor and the world.'),
   ('b',core_mark(PT,CR,6,'#0B0710'),'B  Platinum, six segments','The reactor in six; busier, more\nmechanical.'),
   ('c',core_mark(CR,PT,3,'#0B0710'),'C  Crimson lock','The inverse: a crimson lock with a\nplatinum heart. Louder, less family.')]
open('eternal.svg','w').write(final(PT,'#0B0710'))
for k,s,_,_ in V:
    if s: open(f'{k}.svg','w').write(s)
    subprocess.run(['rsvg-convert','-w','470',f'{k}.svg','-o',f'{k}.png'],check=True)
open('a-white.svg','w').write(core_mark('#FFFFFF',CR,3,'#000000',mono=True))
for z in (64,32): subprocess.run(['rsvg-convert','-w',str(z),'a.svg','-o',f'a{z}.png'],check=True)
subprocess.run(['rsvg-convert','-w','200','a-white.svg','-o','aw.png'],check=True)
from PIL import Image, ImageDraw, ImageFont
Fn='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(Fn+w+'.ttf',s)
STEEL=(214,220,228); HINT=(154,164,174); CRc=(224,49,74)
B=Image.new('RGBA',(2400,1180),(11,7,16,255)); d=ImageDraw.Draw(B)
d.text((80,40),'Core on the Eternal system',font=f('Bold',56),fill=STEEL)
d.text((80,108),'Eternal\'s lock and orbit. The diamond becomes Core\'s reactor; Core\'s crimson world rides the orbit.',font=f('Medium',26),fill=HINT)
for i,(k,s,lab,cap) in enumerate(V):
    x=80+i*570; d.rectangle([x,170,x+530,700],outline=(52,46,62),width=2)
    B.alpha_composite(Image.open(f'{k}.png').convert('RGBA'),(x+30,190))
    d.rectangle([x,730,x+40,734],fill=(255,79,180) if k=='eternal' else CRc)
    d.text((x,746),lab,font=f('Bold',32),fill=STEEL); d.multiline_text((x,794),cap,font=f('Medium',23),fill=HINT,spacing=5)
d.text((80,900),'A at icon size and in one colour:',font=f('SemiBold',26),fill=STEEL)
B.alpha_composite(Image.open('a64.png').convert('RGBA'),(500,890)); B.alpha_composite(Image.open('a32.png').convert('RGBA'),(600,906))
d.rectangle([700,880,900,1080],fill=(0,0,0)); B.alpha_composite(Image.open('aw.png').convert('RGBA'),(700,880))
B.convert('RGB').save('../out/Core-on-Eternal.png'); print('ok')
