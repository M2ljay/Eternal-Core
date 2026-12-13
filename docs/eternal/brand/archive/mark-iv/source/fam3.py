import math, subprocess, os
exec(open('fam2.py').read().split("ROWS=[")[0])
H.update({
 # Capsule Corp: storage, things kept small and safe
 'cc-contained': f'<rect x="{CX-13}" y="{GY-13}" width="26" height="26" rx="8" fill="#000"/><rect x="{CX-8.5}" y="{GY-8.5}" width="17" height="17" rx="4.5" fill="#fff"/><circle cx="{CX}" cy="{GY}" r="4.6" fill="#000"/>',
 'cc-offset':    f'<path d="M{CX-14},{GY-2} A14,14 0 0 1 {CX+14},{GY-2} Z" fill="#000" transform="translate(-3 -1.5)"/><path d="M{CX-14},{GY+2} A14,14 0 0 0 {CX+14},{GY+2} Z" fill="#000" transform="translate(3 1.5)"/>',
 'cc-stack':     ''.join(f'<ellipse cx="{CX}" cy="{GY-10+i*9}" rx="14" ry="4.2" fill="#000"/>' for i in range(3)),
 'cc-nested':    f'<circle cx="{CX}" cy="{GY}" r="14" fill="#000"/><circle cx="{CX}" cy="{GY+3.5}" r="10" fill="#fff"/><circle cx="{CX}" cy="{GY+6.5}" r="6.5" fill="#000"/><circle cx="{CX}" cy="{GY+8.6}" r="3.2" fill="#fff"/>',
 # Wayne Manor: night, shelter, a light kept burning
 'wm-lancet':    f'<path d="M{CX-8},{GY+14} V{GY} Q{CX-8},{GY-10} {CX},{GY-17} Q{CX+8},{GY-10} {CX+8},{GY} V{GY+14} Z" fill="#000"/>',
 'wm-crescent':  f'<circle cx="{CX}" cy="{GY}" r="14" fill="#000"/><circle cx="{CX+6.5}" cy="{GY-4}" r="12" fill="#fff"/>',
 'wm-lit':       f'<path d="M{CX-10},{GY+14} V{GY-1} Q{CX-10},{GY-11} {CX},{GY-17} Q{CX+10},{GY-11} {CX+10},{GY-1} V{GY+14} Z" fill="#000"/><path d="M{CX-5},{GY+14} V{GY+1} Q{CX-5},{GY-5} {CX},{GY-9} Q{CX+5},{GY-5} {CX+5},{GY+1} V{GY+14} Z" fill="#fff"/>',
 'wm-signal':    f'<path d="M{CX-4},{GY+15} L{CX+4},{GY+15} L{CX+12},{GY-6} L{CX-12},{GY-6} Z" fill="#000" transform="rotate(-18 {CX} {GY+15})"/><circle cx="{CX+5}" cy="{GY-11}" r="6.2" fill="#000"/>',
})
ROWS=[('CAPSULE CORP','#FF8A2A',[('cc-contained','Kept safe','Something held inside a\nsoft vault. Storage as care.'),('cc-offset','The pop','A sphere split and sliding\napart: a capsule opening, abstracted.'),('cc-stack','The stack','Three discs in the orbit\'s\nperspective: drives, stacked.'),('cc-nested','Fits inside','Worlds inside worlds, each\nsmaller: compression.')]),
      ('WAYNE MANOR','#E8B931',[('wm-lancet','Lancet','The gothic window reduced\nto its one pointed arch.'),('wm-crescent','Night','A crescent: the house after\ndark, when it does its work.'),('wm-lit','Light on','An arch with a light still\nburning inside it. Someone\'s home.'),('wm-signal','The signal','A beam cast up into the\nnight sky.')])]
os.chdir('fam2')
for _,col,opts in ROWS:
    for h,_,_ in opts:
        open(f'{h}.svg','w').write(mark(col,h,True)); open(f'{h}-w.svg','w').write(mark('#FFFFFF',h,True))
        subprocess.run(['rsvg-convert','-w','440',f'{h}.svg','-o',f'{h}.png'],check=True)
        subprocess.run(['rsvg-convert','-w','64',f'{h}-w.svg','-o',f'{h}-64.png'],check=True)
from PIL import Image, ImageDraw, ImageFont
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(F+w+'.ttf',s)
STEEL=(201,209,217); HINT=(154,164,174)
B=Image.new('RGBA',(2400,1360),(0,0,0,255)); d=ImageDraw.Draw(B)
d.text((80,40),'Capsule Corp and Wayne Manor: hints, not pictures',font=f('Bold',52),fill=STEEL)
d.text((80,102),'Each heart says what the branch is about without drawing the object or the symbol.',font=f('Medium',26),fill=HINT)
for r,(name,col,opts) in enumerate(ROWS):
    y=170+r*590; c=tuple(int(col[j:j+2],16) for j in (1,3,5))
    d.rectangle([80,y+30,84,y+540],fill=c); d.text((100,y+20),name,font=f('Bold',34),fill=STEEL)
    for i,(h,lab,cap) in enumerate(opts):
        x=330+i*510; d.rectangle([x,y,x+480,y+560],outline=(70,76,86),width=2)
        B.alpha_composite(Image.open(f'{h}.png').convert('RGBA'),(x+10,y-30)); B.alpha_composite(Image.open(f'{h}-64.png').convert('RGBA'),(x+400,y+340))
        d.text((x+20,y+420),f'{"ABCD"[i]}  {lab}',font=f('Bold',30),fill=STEEL); d.multiline_text((x+20,y+466),cap,font=f('Medium',22),fill=HINT,spacing=5)
B.convert('RGB').save('../out/Family-hints.png'); print('ok')
