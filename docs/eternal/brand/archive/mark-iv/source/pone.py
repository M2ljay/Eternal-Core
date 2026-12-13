import subprocess, os
exec(open('famfinal.py').read().split("FAM=[")[0])
_G=G
def G(kind,c,dk):
    if kind=='slab':     # a carved stone block with three rows of glyphs
        rows=[[(0,5),(7,3),(12,6)],[(0,3),(5,7),(14,4)],[(0,6),(8,4),(14,4)]]
        g=''.join(f'<rect x="{cx-9+a}" y="{cy-7+r*6}" width="{w}" height="2.2" rx="1.1" fill="{dk}"/>' for r,row in enumerate(rows) for a,w in row)
        return f'<rect x="{cx-12}" y="{cy-13}" width="24" height="26" rx="3" fill="{c}"/>'+g,'fill'
    if kind=='glyph':    # one stone, one carved sign
        return (f'<rect x="{cx-12}" y="{cy-13}" width="24" height="26" rx="3" fill="{c}"/>'
                f'<path d="M{cx-5},{cy-7} H{cx+5} M{cx},{cy-7} V{cy+7} M{cx-6},{cy+1} L{cx},{cy+7} L{cx+6},{cy+1}" stroke="{dk}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),'fill'
    if kind=='monolith': # the block in perspective: front face and a lit top
        return (f'<path d="M{cx-11},{cy-6} L{cx-3},{cy-12} L{cx+12},{cy-12} L{cx+4},{cy-6} Z" fill="#FFD9A0"/>'
                f'<path d="M{cx+4},{cy-6} L{cx+12},{cy-12} V{cy+8} L{cx+4},{cy+14} Z" fill="{dk}"/>'
                f'<rect x="{cx-11}" y="{cy-6}" width="15" height="20" fill="{c}"/>'
                + ''.join(f'<rect x="{cx-8.5}" y="{cy-2.5+r*5}" width="{w}" height="2" rx="1" fill="{dk}"/>' for r,w in enumerate([8,5,9]))),'fill'
    return _G(kind,c,dk)
AM='#F2A23A'; AMD='#9A5A10'; AML='#FFD9A0'
V=[('slab','A  Carved stone','A block with three rows of glyphs.\nReads as a record, a tablet.'),
   ('glyph','B  One sign','The stone with a single carved\nmark. Simplest; most symbol.'),
   ('monolith','C  Monolith','The block in perspective, lit from\nabove. Rhymes with the orbit\'s 3D.')]
os.chdir('pone')
for k,_,_ in V:
    open(f'{k}.svg','w').write(branch_mark(k,AM,AMD,AML)); subprocess.run(['rsvg-convert','-w','460',f'{k}.svg','-o',f'{k}.png'],check=True)
    subprocess.run(['rsvg-convert','-w','40',f'{k}.svg','-o',f'{k}-40.png'],check=True)
from PIL import Image, ImageDraw, ImageFont
Fn='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(Fn+w+'.ttf',s)
STEEL=(214,220,228); HINT=(154,164,174); AMc=(242,162,58)
Bd=Image.new('RGBA',(2400,1480),(11,7,16,255)); d=ImageDraw.Draw(Bd)
d.text((80,40),'Poneglyph: server and storage',font=f('Bold',56),fill=STEEL)
d.text((80,108),'Records carved in stone that outlast every age: the server and the backups. Amber, like sun-worn stone. Three hearts to choose from.',font=f('Medium',26),fill=HINT)
for i,(k,lab,cap) in enumerate(V):
    x=80+i*760; d.rectangle([x,170,x+720,760],outline=(52,46,62),width=2)
    Bd.alpha_composite(Image.open(f'{k}.png').convert('RGBA'),(x+130,180))
    T=Image.new('RGBA',(64,64),(0,0,0,0)); m=Image.new('L',(64,64),0); ImageDraw.Draw(m).rounded_rectangle([0,0,63,63],radius=14,fill=255)
    tb=Image.new('RGBA',(64,64),(24,18,32,255)); tb.alpha_composite(Image.open(f'{k}-40.png').convert('RGBA'),(12,14)); T.paste(tb,(0,0),m); Bd.alpha_composite(T,(x+630,190))
    d.rectangle([x,790,x+40,794],fill=AMc); d.text((x,806),lab,font=f('Bold',34),fill=STEEL); d.multiline_text((x,856),cap,font=f('Medium',24),fill=HINT,spacing=5)
d.text((80,1010),'IN THE FAMILY  (with A)',font=f('Bold',30),fill=STEEL)
for i,n in enumerate(['eternal','core','aincrad','log-pose','netrunner','jarvis']):
    pass
row=[('../famfinal/eternal.png','Eternal'),('../famfinal/core.png','Core'),('slab.png','Poneglyph'),('../famfinal/aincrad.png','Aincrad'),('../famfinal/log-pose.png','Log Pose'),('../famfinal/netrunner.png','Netrunner'),('../famfinal/jarvis.png','Jarvis')]
for i,(p,nm) in enumerate(row):
    im=Image.open(p).convert('RGBA').resize((300,300),Image.LANCZOS); x=80+i*325; Bd.alpha_composite(im,(x,1060)); d.text((x+90,1370),nm,font=f('SemiBold',26),fill=AMc if nm=='Poneglyph' else HINT)
Bd.convert('RGB').save('../out/Poneglyph-mockup.png'); print('ok')
