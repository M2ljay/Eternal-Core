import subprocess, os
exec(open('perfect.py').read().split("if __name__")[0])
PT='#D6DCE4'; BASE='#FF4FB4'; LIGHT='#FF9AD4'; MID='#F0379F'; DARK='#C81E82'; DEEP='#A0166A'
T,UR,R,LR,Bt,LL,L,UL=MQ
C=(0,-1.5)
def poly(pts,fill): return f'<path d="{pth(P(pts,K,1.2))}" fill="{fill}"/>'
GEMS={
 'solid':   poly(MQ,BASE),
 'halves':  poly([T,UL,L,LL,Bt],LIGHT)+poly([T,UR,R,LR,Bt],DARK),
 'quarters':poly([T,UL,L,C],LIGHT)+poly([T,UR,R,C],BASE)+poly([C,L,LL,Bt],MID)+poly([C,R,LR,Bt],DEEP),
 'table':   poly(MQ,DARK)+poly([(x*0.5,y*0.5-1) for x,y in MQ],LIGHT),
 'glint':   poly(MQ,BASE)+poly([(-1.2,-12.5),(-4.6,-7.6),(-4.2,-3.4),(-1.2,-7.2)],'#FFD3EC'),
}
NAMES=[('solid','A  Solid','Sharp outline, one pink. The\ncleanest, but it can look flat.'),
       ('halves','B  Two halves','Light on one side, shadow on\nthe other. Shows the edge.'),
       ('quarters','C  Four facets','Four tones, lit from the top left.\nThe cut, without a single line.'),
       ('table','D  Table','A bright top face inside a deeper\nstone. Reads as cut from the front.'),
       ('glint','E  One highlight','Solid pink with one bright facet\ncatching the light.')]
os.makedirs('gem',exist_ok=True); os.chdir('gem')
from PIL import Image, ImageDraw, ImageFont
Fn='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(Fn+w+'.ttf',s)
STEEL=(201,209,217); HINT=(154,164,174)
base=mark(PT,'set',BASE,'#0B0710'); old=f'<path d="{pth(GEM)}" fill="{BASE}" mask="url(#f)"/>'
assert old in base
W,H=2400,1200; B=Image.new('RGBA',(W,H),(0,0,0,255)); d=ImageDraw.Draw(B)
d.text((80,40),'Eternal: finishing the diamond',font=f('Bold',56),fill=STEEL)
d.text((80,108),'Platinum lock. No line through the stone: the cut is shown with tones of pink, the way light shows a facet. Close-up above, full mark below.',font=f('Medium',26),fill=HINT)
for i,(k,lab,cap) in enumerate(NAMES):
    s=base.replace(old,GEMS[k]); open(f'{k}.svg','w').write(s)
    subprocess.run(['rsvg-convert','-w','1800',f'{k}.svg','-o',f'{k}-big.png'],check=True)
    subprocess.run(['rsvg-convert','-w','300',f'{k}.svg','-o',f'{k}.png'],check=True)
    big=Image.open(f'{k}-big.png').convert('RGBA')
    gx,gy=CX/200*1800,(GY+3.2)/200*1800; cr=big.crop((int(gx-190),int(gy-190),int(gx+190),int(gy+190))).resize((420,420),Image.LANCZOS)
    x=80+i*455; B.alpha_composite(cr,(x,170)); B.alpha_composite(Image.open(f'{k}.png').convert('RGBA'),(x+60,600))
    d.text((x,910),lab,font=f('Bold',32),fill=STEEL); d.multiline_text((x,956),cap,font=f('Medium',23),fill=HINT,spacing=5)
B.convert('RGB').save('../out/Eternal-diamond-finish.png'); print('ok')
