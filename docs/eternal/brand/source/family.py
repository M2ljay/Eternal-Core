import math, subprocess, os
exec(open('rings.py').read().split("PI=math.pi")[0]); PI=math.pi
GY=CY-17
def ring(n,cx,cy,r,w,gapdeg):  # segmented ring as path (for the reactor)
    out=''
    for j in range(n):
        a0=math.radians(j*360/n+gapdeg/2-90); a1=math.radians((j+1)*360/n-gapdeg/2-90)
        ro,ri=r+w/2,r-w/2
        p=[(cx+ro*math.cos(a0),cy+ro*math.sin(a0)),(cx+ro*math.cos(a1),cy+ro*math.sin(a1)),(cx+ri*math.cos(a1),cy+ri*math.sin(a1)),(cx+ri*math.cos(a0),cy+ri*math.sin(a0))]
        out+=f'<path d="M{p[0][0]:.2f},{p[0][1]:.2f} A{ro},{ro} 0 0 1 {p[1][0]:.2f},{p[1][1]:.2f} L{p[2][0]:.2f},{p[2][1]:.2f} A{ri},{ri} 0 0 0 {p[3][0]:.2f},{p[3][1]:.2f} Z" fill="#000"/>'
    return out
HEARTS={
 'star':   f'<path d="{STARX}" fill="#000"/>',
 'reactor':ring(8,CX,GY,11,3.6,14)+f'<circle cx="{CX}" cy="{GY}" r="4.2" fill="#000"/>',
 'visor':  f'<rect x="{CX-17}" y="{GY-5}" width="34" height="10" rx="5" fill="#000"/>',
 'needle': f'<path d="M{CX+6},{GY-14} L{CX+3},{GY+1} L{CX-6},{GY+14} L{CX-3},{GY-1} Z" fill="#000"/><circle cx="{CX}" cy="{GY}" r="13.5" fill="none" stroke="#000" stroke-width="2.6"/>',
 'house':  f'<path d="M{CX},{GY-13} L{CX+13},{GY-1} V{GY+11} H{CX-13} V{GY-1} Z" fill="#000"/>',
 'capsule':f'<rect x="{CX-6.5}" y="{GY-14}" width="13" height="28" rx="6.5" fill="#000" transform="rotate(35 {CX} {GY})"/>',
 'chevrons':f'<path d="M{CX-12},{GY-10} L{CX-2},{GY} L{CX-12},{GY+10}" stroke="#000" stroke-width="5" fill="none"/><path d="M{CX+1},{GY-10} L{CX+11},{GY} L{CX+1},{GY+10}" stroke="#000" stroke-width="5" fill="none"/>',
 'voice':  ''.join(f'<rect x="{CX-14+i*6.2-2}" y="{GY-h/2}" width="4" height="{h}" rx="2" fill="#000"/>' for i,h in enumerate([8,16,24,16,8])),
}
taper=lambda t,u: 4+9*(0.5+0.5*math.sin(t))
WT=math.radians(28)
def mark(fg,heart,world=True,bg=None):
    fp=[band(-0.03,PI+0.03,taper)]; ko=[band(-0.03,PI+0.03,taper,GAP)]; bp=[band(PI,2*PI,taper)]
    wx,wy=pt(WT); Rw=9
    worldsvg=f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw+GAP}" fill="{bg or "#000"}"/><circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw}" fill="{fg}"/>' if world else ''
    m=f'''<mask id="k" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/>{''.join(f'<path d="{p}" fill="#000"/>' for p in ko)}{HEARTS[heart]}</mask>
<mask id="b" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/><path d="{keyhole(GAP)}" fill="#000"/></mask>'''
    body=(f'<rect x="-60" y="-60" width="320" height="320" fill="{bg}"/>' if bg else '')
    body+=''.join(f'<path d="{p}" fill="{fg}" mask="url(#b)"/>' for p in bp)+f'<path d="{keyhole(0)}" fill="{fg}" mask="url(#k)"/>'+''.join(f'<path d="{p}" fill="{fg}"/>' for p in fp)+worldsvg
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200"><defs>{m}</defs>{body}</svg>'
FAM=[('ETERNAL','The maker','#8A6BFF','star',False,'Eternal Atake'),
     ('CORE','Console','#E0314A','reactor',True,'Marvel'),
     ('AINCRAD','VR','#3E8BFF','visor',True,'Sword Art Online'),
     ('LOG POSE','Handheld','#19B6A4','needle',True,'One Piece'),
     ('WAYNE MANOR','Home','#E8B931','house',True,'Batman'),
     ('CAPSULE CORP','Server and storage','#FF8A2A','capsule',True,'Dragon Ball'),
     ('NETRUNNER','Network and streaming','#D9F23A','chevrons',True,'Cyberpunk'),
     ('JARVIS','Assistant','#39D0FF','voice',True,'Iron Man')]
os.chdir('family')
for name,_,col,h,w,_ in FAM:
    k=name.lower().replace(' ','-'); open(f'{k}.svg','w').write(mark(col,h,w)); open(f'{k}-w.svg','w').write(mark('#FFFFFF',h,w))
    subprocess.run(['rsvg-convert','-w','380',f'{k}.svg','-o',f'{k}.png'],check=True)
    subprocess.run(['rsvg-convert','-w','32',f'{k}-w.svg','-o',f'{k}-32.png'],check=True)
print('ok')
