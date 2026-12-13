import math, subprocess, os
exec(open('family.py').read().split("FAM=[")[0])
def segs(n,r,w,gap,phase=-90):
    out=''
    for j in range(n):
        a0=math.radians(j*360/n+gap/2+phase); a1=math.radians((j+1)*360/n-gap/2+phase); ro,ri=r+w/2,r-w/2
        P=lambda R,a:(CX+R*math.cos(a),GY+R*math.sin(a))
        p=[P(ro,a0),P(ro,a1),P(ri,a1),P(ri,a0)]
        out+=f'<path d="M{p[0][0]:.2f},{p[0][1]:.2f} A{ro},{ro} 0 0 1 {p[1][0]:.2f},{p[1][1]:.2f} L{p[2][0]:.2f},{p[2][1]:.2f} A{ri},{ri} 0 0 0 {p[3][0]:.2f},{p[3][1]:.2f} Z" fill="#000"/>'
    return out
dot=lambda r,cy=None:f'<circle cx="{CX}" cy="{GY if cy is None else cy}" r="{r}" fill="#000"/>'
W_=lambda s:s.replace('fill="#000"','fill="#fff"')
H=HEARTS
H.update({
 'reactor-bold': segs(6,12.5,6,16)+dot(5),
 'reactor-tri':  segs(3,12.5,6,22,-90)+dot(5.5),
 'reactor-core': segs(10,13.5,4,12)+f'<circle cx="{CX}" cy="{GY}" r="8.5" fill="#000"/>'+f'<circle cx="{CX}" cy="{GY}" r="4.5" fill="#fff"/>'+dot(2.4),
 # capsule: a seam splits it into two halves
 'capsule-seam': f'<g transform="rotate(35 {CX} {GY})"><rect x="{CX-7.5}" y="{GY-15}" width="15" height="30" rx="7.5" fill="#000"/><rect x="{CX-9}" y="{GY-1.4}" width="18" height="2.8" fill="#fff"/></g>',
 # capsule with its button on top
 'capsule-button': f'<g transform="rotate(35 {CX} {GY})"><rect x="{CX-7.5}" y="{GY-12}" width="15" height="27" rx="7.5" fill="#000"/><rect x="{CX-2.5}" y="{GY-17}" width="5" height="6" rx="1.2" fill="#000"/><rect x="{CX-9}" y="{GY+1}" width="18" height="2.6" fill="#fff"/></g>',
 # capsule popping open: two halves with a gap and a spark
 'capsule-open': f'<g transform="rotate(35 {CX} {GY})"><path d="M{CX-7.5},{GY-3.5} V{GY-8} A7.5,7.5 0 0 1 {CX+7.5},{GY-8} V{GY-3.5} Z" fill="#000"/><path d="M{CX-7.5},{GY+3.5} V{GY+8} A7.5,7.5 0 0 0 {CX+7.5},{GY+8} V{GY+3.5} Z" fill="#000"/></g><circle cx="{CX}" cy="{GY}" r="2.2" fill="#000"/>',
 # manor with a tall spired tower
 'manor-tower': f'<path d="M{CX-15},{GY+12} V{GY-1} L{CX-11},{GY-9} V{GY-14} L{CX-8},{GY-20} L{CX-5},{GY-14} V{GY-5} L{CX+3},{GY-12} L{CX+15},{GY-1} V{GY+12} Z" fill="#000"/><rect x="{CX+1}" y="{GY+3}" width="5" height="9" fill="#fff"/>',
 # a gothic window: pointed arch with mullions
 'manor-window': f'<path d="M{CX-11},{GY+13} V{GY-2} Q{CX-11},{GY-12} {CX},{GY-17} Q{CX+11},{GY-12} {CX+11},{GY-2} V{GY+13} Z" fill="#000"/><rect x="{CX-1.2}" y="{GY-12}" width="2.4" height="25" fill="#fff"/><rect x="{CX-11}" y="{GY-0.5}" width="22" height="2.4" fill="#fff"/>',
 # twin-gabled manor front with a central tower
 'manor-gables': f'<path d="M{CX-16},{GY+12} V{GY} L{CX-10},{GY-7} L{CX-4},{GY} V{GY-8} L{CX},{GY-17} L{CX+4},{GY-8} V{GY} L{CX+10},{GY-7} L{CX+16},{GY} V{GY+12} Z" fill="#000"/><path d="M{CX-2.2},{GY+12} V{GY+5} A2.2,2.2 0 0 1 {CX+2.2},{GY+5} V{GY+12} Z" fill="#fff"/>',
})
ROWS=[('CORE','#E0314A',[('reactor','Today'),('reactor-bold','Bold six'),('reactor-tri','Tri-segment'),('reactor-core','Core within core')]),
      ('CAPSULE CORP','#FF8A2A',[('capsule','Today'),('capsule-seam','Seam'),('capsule-button','Button and seam'),('capsule-open','Opening')]),
      ('WAYNE MANOR','#E8B931',[('house','Today'),('manor-tower','Spired tower'),('manor-window','Gothic window'),('manor-gables','Gables and tower')])]
for k in list(H): H[k]=f'<g transform="translate({CX} {GY}) scale(1.22) translate({-CX} {-GY})">'+H[k]+'</g>'
os.chdir('fam2')
for _,col,opts in ROWS:
    for h,_ in opts:
        open(f'{h}.svg','w').write(mark(col,h,True)); open(f'{h}-w.svg','w').write(mark('#FFFFFF',h,True))
        subprocess.run(['rsvg-convert','-w','440',f'{h}.svg','-o',f'{h}.png'],check=True)
        subprocess.run(['rsvg-convert','-w','64',f'{h}-w.svg','-o',f'{h}-64.png'],check=True)
from PIL import Image, ImageDraw, ImageFont
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(F+w+'.ttf',s)
STEEL=(201,209,217); HINT=(154,164,174)
B=Image.new('RGBA',(2400,1760),(0,0,0,255)); d=ImageDraw.Draw(B)
d.text((80,40),'Core, Capsule Corp and Wayne Manor: more love',font=f('Bold',52),fill=STEEL)
d.text((80,102),'Same lock and orbit; only the heart changes. Today\'s version on the left of each row, then three options.',font=f('Medium',26),fill=HINT)
for r,(name,col,opts) in enumerate(ROWS):
    y=160+r*530; c=tuple(int(col[j:j+2],16) for j in (1,3,5))
    d.rectangle([80,y+30,84,y+480],fill=c); d.text((100,y+20),name,font=f('Bold',34),fill=STEEL)
    for i,(h,lab) in enumerate(opts):
        x=330+i*510; d.rectangle([x,y,x+480,y+500],outline=(70,76,86) if i else (45,50,58),width=2)
        B.alpha_composite(Image.open(f'{h}.png').convert('RGBA'),(x+10,y-4)); B.alpha_composite(Image.open(f'{h}-64.png').convert('RGBA'),(x+400,y+16))
        d.text((x+20,y+452),f'{chr(65+i-1)+"  " if i else ""}{lab}',font=f('Bold' if i else 'Medium',28),fill=STEEL if i else HINT)
B.convert('RGB').save('../out/Family-more-love.png'); print('ok')
