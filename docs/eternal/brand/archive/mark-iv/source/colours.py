import subprocess, os
exec(open('perfect.py').read().split("if __name__")[0])
PK='#FF4FB4'
OPTS=[('platinum','#D6DCE4','Platinum','How pink diamonds are really set.\nCool, precious, quiet.','#0B0710'),
      ('steelblue','#7C9CC4','Steel blue','The artwork\'s other colour: pink\nagainst cold blue.','#0A0D14'),
      ('gunmetal','#3A414C','Gunmetal','A dark lock; the stone is the only\ncolour. Needs a light edge on black.','#05060A'),
      ('rosegold','#E2A98F','Rose gold','Warm jewellery. Soft, but close\nto the pink.','#0F0A0A'),
      ('white','#FFFFFF','White','Maximum contrast; the stone\ndoes all the talking.','#000000')]
os.makedirs('col',exist_ok=True); os.chdir('col')
from PIL import Image, ImageDraw, ImageFont
Fn='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(Fn+w+'.ttf',s)
STEEL=(201,209,217); HINT=(154,164,174); C2=(255,79,180)
W,H=2400,1240; B=Image.new('RGBA',(W,H),(0,0,0,255)); d=ImageDraw.Draw(B)
d.text((80,40),'Eternal: what the pink diamond is set in',font=f('Bold',56),fill=STEEL)
d.text((80,108),'The stone stays Diamond pink. Only the lock changes. Each shown on its own night background, with its app icon.',font=f('Medium',26),fill=HINT)
for i,(k,col,nm,cap,bg) in enumerate(OPTS):
    open(f'{k}.svg','w').write(mark(col,'set',PK,bg)); subprocess.run(['rsvg-convert','-w','430',f'{k}.svg','-o',f'{k}.png'],check=True)
    # app icon: dark tile, coloured lock, pink stone
    open(f'{k}-i.svg','w').write(mark(col,'set',PK)); subprocess.run(['rsvg-convert','-w','150',f'{k}-i.svg','-o',f'{k}-i.png'],check=True)
    x=80+i*455; B.alpha_composite(Image.open(f'{k}.png').convert('RGBA'),(x,180))
    T=Image.new('RGBA',(170,170),(0,0,0,0)); m=Image.new('L',(170,170),0); ImageDraw.Draw(m).rounded_rectangle([0,0,169,169],radius=38,fill=255)
    tb=Image.new('RGBA',(170,170),(20,14,26,255)); tb.alpha_composite(Image.open(f'{k}-i.png').convert('RGBA'),(10,14)); T.paste(tb,(0,0),m)
    B.alpha_composite(T,(x+250,640))
    c=tuple(int(col[j:j+2],16) for j in (1,3,5))
    d.rectangle([x,650,x+70,720],fill=c,outline=(70,76,86)); d.rectangle([x+80,650,x+150,720],fill=C2)
    d.text((x,840),f'{"ABCDE"[i]}  {nm}',font=f('Bold',34),fill=STEEL); d.text((x,888),col,font=f('Medium',22),fill=HINT)
    d.multiline_text((x,925),cap,font=f('Medium',23),fill=HINT,spacing=5)
B.convert('RGB').save('../out/Eternal-colour-pairings.png'); print('ok')
