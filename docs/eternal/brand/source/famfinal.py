import subprocess, os, math
exec(open('core2.py').read().split("os.makedirs('core2'")[0])
cx,cy=RC
def G(kind,c,dk):
    if kind=='visor': return f'<rect x="{cx-15}" y="{cy-5.2}" width="30" height="10.4" rx="5.2" fill="{c}"/><rect x="{cx-12}" y="{cy-2.6}" width="10" height="2.6" rx="1.3" fill="#ffffff" opacity="0.55"/>','fill'
    if kind=='needle': return (f'<circle cx="{cx}" cy="{cy}" r="12" fill="none" stroke="{c}" stroke-width="2.4"/>'
        f'<path d="M{cx+5},{cy-9} L{cx+2},{cy+1} L{cx-2},{cy-1} Z" fill="{c}"/><path d="M{cx-5},{cy+9} L{cx-2},{cy-1} L{cx+2},{cy+1} Z" fill="{dk}"/>'),'needle'
    if kind=='lancet': return f'<path d="M{cx-7.5},{cy+12} V{cy} Q{cx-7.5},{cy-9} {cx},{cy-15} Q{cx+7.5},{cy-9} {cx+7.5},{cy} V{cy+12} Z" fill="{c}"/>','fill'
    if kind=='stack': return ''.join(f'<ellipse cx="{cx}" cy="{cy-8+i*8}" rx="12.5" ry="3.8" fill="{c if i<2 else dk}"/>' for i in range(3)),'fill'
    if kind=='chevrons': return (f'<path d="M{cx-11},{cy-9} L{cx-2},{cy} L{cx-11},{cy+9}" stroke="{c}" stroke-width="4.4" fill="none"/>'
        f'<path d="M{cx+1},{cy-9} L{cx+10},{cy} L{cx+1},{cy+9}" stroke="{c}" stroke-width="4.4" fill="none"/>'),'stroke'
    if kind=='voice': return ''.join(f'<rect x="{cx-13.2+i*5.8-1.9}" y="{cy-h/2}" width="3.8" height="{h}" rx="1.9" fill="{c}"/>' for i,h in enumerate([7,14,22,14,7])),'fill'
def socket(kind):
    body,_=G(kind,'#000','#000')
    body=body.replace('opacity="0.55"','opacity="0"')
    # widen every shape by the setting gap
    import re
    body=re.sub(r'stroke-width="([\d.]+)"',lambda m:f'stroke-width="{float(m.group(1))+4.2}"',body)
    body=body.replace('fill="#000"/>','fill="#000" stroke="#000" stroke-width="4.2" stroke-linejoin="round"/>')
    body=body.replace('fill="none"/>','fill="none" stroke-linejoin="round"/>')
    return body
def branch_mark(kind,c,dk,lt,bg='#0B0710',lock=PT):
    wx,wy=pt(WT); Rw=8.5; heart,_=G(kind,c,dk)
    defs=M('k',f'<path d="{ko}" fill="#000"/>'+socket(kind))+M('b',f'<path d="{keyhole(GAP)}" fill="#000"/>')
    body=(f'<rect x="-60" y="-60" width="320" height="320" fill="{bg}"/>' if bg else '')
    body+=f'<path d="{bp}" fill="{lock}" mask="url(#b)"/><path d="{keyhole(0)}" fill="{lock}" mask="url(#k)"/>{heart}<path d="{fp}" fill="{lock}"/>'
    body+=f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw+GAP}" fill="{bg}"/><circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw}" fill="{c}"/><circle cx="{wx-2.6:.2f}" cy="{wy-2.6:.2f}" r="3.2" fill="{lt}" opacity="0.85"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200"><defs>{defs}</defs>{body}</svg>'
FAM=[('ETERNAL','The maker','#FF4FB4','Pink diamond','Eternal Atake',None,None),
     ('CORE','Console','#E0314A','Reactor','Marvel',None,None),
     ('AINCRAD','VR','#3E8BFF','Visor','Sword Art Online','visor',('#1F5FD0','#9CC4FF')),
     ('LOG POSE','Handheld','#19B6A4','Compass needle','One Piece','needle',('#0E7468','#8FE6DA')),
     ('NETRUNNER','Network, streaming, storage','#D9F23A','Data chevrons','Cyberpunk','chevrons',('#93A81A','#F2FFB0')),
     ('JARVIS','Assistant and home','#39D0FF','Voice','Iron Man','voice',('#1585B0','#B5EEFF'))]
os.chdir('famfinal')
for n,_,col,_,_,kind,tones in FAM:
    k=n.lower().replace(' ','-')
    if n=='ETERNAL': s=final(PT,'#0B0710')
    elif n=='CORE': s=core_mark2(PT,'#0B0710')
    else: s=branch_mark(kind,col,tones[0],tones[1])
    open(f'{k}.svg','w').write(s)
    subprocess.run(['rsvg-convert','-w','400',f'{k}.svg','-o',f'{k}.png'],check=True)
    subprocess.run(['rsvg-convert','-w','40',f'{k}.svg','-o',f'{k}-40.png'],check=True)
from PIL import Image, ImageDraw, ImageFont
Fn='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(Fn+w+'.ttf',s)
STEEL=(214,220,228); HINT=(154,164,174)
B=Image.new('RGBA',(2400,1640),(11,7,16,255)); d=ImageDraw.Draw(B)
d.text((80,40),'The Eternal family',font=f('Bold',56),fill=STEEL)
d.text((80,108),'One platinum lock and orbit for every branch. Each branch\'s colour lives only in its heart and its world. Eternal, the maker, has no world. Six branches.',font=f('Medium',26),fill=HINT)
for i,(n,role,col,heart,insp,kind,_) in enumerate(FAM):
    x=80+(i%3)*760+115; y=180+(i//3)*700; k=n.lower().replace(' ','-'); c=tuple(int(col[j:j+2],16) for j in (1,3,5))
    d.rectangle([x,y,x+530,y+640],outline=(52,46,62),width=2)
    B.alpha_composite(Image.open(f'{k}.png').convert('RGBA'),(x+65,y+10))
    T=Image.new('RGBA',(64,64),(0,0,0,0)); m=Image.new('L',(64,64),0); ImageDraw.Draw(m).rounded_rectangle([0,0,63,63],radius=14,fill=255)
    tb=Image.new('RGBA',(64,64),(24,18,32,255)); tb.alpha_composite(Image.open(f'{k}-40.png').convert('RGBA'),(12,14)); T.paste(tb,(0,0),m); B.alpha_composite(T,(x+446,y+20))
    d.rectangle([x+30,y+440,x+70,y+444],fill=c); d.text((x+30,y+454),n,font=f('Bold',40),fill=STEEL)
    d.text((x+30,y+508),role,font=f('SemiBold',26),fill=c)
    d.text((x+30,y+550),f'Heart: {heart}',font=f('Medium',22),fill=HINT); d.text((x+30,y+582),f'From {insp}  ·  {col}',font=f('Medium',22),fill=HINT)
B.convert('RGB').save('../out/Eternal-family-final.png'); print('ok')
