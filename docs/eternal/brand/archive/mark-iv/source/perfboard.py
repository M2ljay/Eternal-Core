import subprocess, os
exec(open('perfect.py').read().split("if __name__")[0])
src=open('solid.py').read().split("os.chdir('solid')")[0]
src=src.replace("""kx=x+w/2; out+=f'<circle cx="{kx}" cy="{h*0.6}" r="5" fill="{fg}"/><path d="M{kx-2.4},{h*0.62} H{kx+2.4} L{kx+4.4},{h} H{kx-4.4} Z" fill="{fg}"/>'""",
"""kx=x+w/2; ky=h*0.72; out+=f'<path d="M{kx},{ky-7.5} L{kx+4.2},{ky} L{kx},{ky+7.5} L{kx-4.2},{ky} Z" fill="{gemfill}"/>'""")
src=src.replace("def wordmark(fg,h=40,s=8,track=12):","def wordmark(fg,h=40,s=8,track=12,gemfill=None):\n    gemfill=gemfill or fg")
ns={}; exec(src,ns); wordmark=ns['wordmark']
PV='#B65CFF'; PK='#FF4FB4'
os.chdir('perfect')
F={'eternal-mark.svg':mark(PV,'set',PK),'eternal-mark-white.svg':mark('#FFFFFF','set'),'eternal-mark-black.svg':mark('#000000','set'),
   'eternal-mark-guides.svg':mark('#3A2450','set',None,'#0B0710',True),
   'eternal-wordmark.svg':wordmark('#E9E3F2',gemfill=PK),'eternal-wordmark-white.svg':wordmark('#FFFFFF')}
for n,v in F.items(): open(n,'w').write(v)
R=lambda n,w,o: subprocess.run(['rsvg-convert','-w',str(w),n,'-o',o],check=True)
R('eternal-mark.svg',560,'m560.png'); R('eternal-mark-guides.svg',560,'g560.png'); R('eternal-mark-white.svg',280,'w280.png'); R('eternal-mark-black.svg',280,'b280.png')
R('eternal-mark.svg',1024,'eternal-mark.png'); R('eternal-wordmark.svg',1300,'wm.png'); R('eternal-mark-white.svg',250,'wt.png')
for z in (128,64,32,16): R('eternal-mark-white.svg',z,f'z{z}.png')
from PIL import Image, ImageDraw, ImageFont
Fn='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(Fn+w+'.ttf',s)
STEEL=(201,209,217); HINT=(154,164,174); C1=(182,92,255); C2=(255,79,180)
O=lambda n: Image.open(n).convert('RGBA')
W,H=2400,1720; B=Image.new('RGBA',(W,H),(0,0,0,255)); d=ImageDraw.Draw(B)
d.text((80,40),'Eternal: the master mark',font=f('Bold',56),fill=STEEL)
d.text((80,108),'A solid keyhole, a perspective orbit, and a pink diamond set in the head. One silhouette, built on one grid, that holds from a TV boot screen down to 16 px.',font=f('Medium',26),fill=HINT)
def panel(x,y,w,h,t):
    d.rectangle([x,y,x+w,y+h],outline=(45,50,58),width=2); d.rectangle([x,y-14,x+50,y-10],fill=C2); d.text((x,y-58),t,font=f('Bold',30),fill=STEEL)
panel(80,240,620,620,'MASTER  (two colour)'); B.alpha_composite(O('m560.png'),(110,260))
panel(760,240,620,620,'CONSTRUCTION'); B.alpha_composite(O('g560.png'),(790,260))
for i,t in enumerate(['Head and diamond share a centre line','Stem sides run to the head\'s tangents','Orbit: one ellipse, tilted 16°, centred on the stone','One gap width wherever shapes meet']):
    d.text((790,770+i*0) if False else (1400+40,0),'',font=f('Medium',1))
panel(1440,240,880,300,'ONE COLOUR')
d.rectangle([1442,242,1880,538],fill=(0,0,0)); B.alpha_composite(O('w280.png'),(1520,250))
d.rectangle([1880,242,2318,538],fill=(255,255,255)); B.alpha_composite(O('b280.png'),(1960,250))
panel(1440,620,880,240,'128 · 64 · 32 · 16 PX'); x=1480
for z in (128,64,32,16): B.alpha_composite(O(f'z{z}.png'),(x,740-z//2)); x+=z+90
panel(80,960,300,300,'APP ICON')
T=Image.new('RGBA',(300,300),(0,0,0,0)); m=Image.new('L',(300,300),0); ImageDraw.Draw(m).rounded_rectangle([0,0,299,299],radius=66,fill=255)
bg=Image.new('RGBA',(300,300),C1+(255,)); bg.alpha_composite(O('wt.png'),(25,30)); T.paste(bg,(0,0),m); B.alpha_composite(T,(80,960))
panel(440,960,1880,300,'WORDMARK  (bold, the A holds a small diamond)')
wm=O('wm.png'); wm=wm.resize((1250,int(wm.height*1250/wm.width)),Image.LANCZOS); B.alpha_composite(wm,(560,1110-wm.height//2))
panel(80,1360,2240,280,'COLOURS')
for i,(nm,c,hx,use) in enumerate([('Eternal violet',C1,'#B65CFF','The lock, the orbit, the app tile'),('Diamond pink',C2,'#FF4FB4','The stone only. Never the lock.'),('Night',(11,7,16),'#0B0710','Backgrounds, boot screen'),('Steel',(201,209,217),'#C9D1D9','Wordmark on dark, UI text')]):
    x=120+i*550; d.rectangle([x,1400,x+90,1490],fill=c,outline=(70,76,86)); d.text((x+110,1400),nm,font=f('Bold',28),fill=STEEL); d.text((x+110,1440),hx,font=f('Medium',22),fill=HINT); d.text((x,1510),use,font=f('Medium',22),fill=HINT)
B.convert('RGB').save('../out/Eternal-master-mark.png'); print('ok')
