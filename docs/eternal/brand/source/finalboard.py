import subprocess, os
exec(open('final_mark.py').read())
PT='#D6DCE4'; PK='#FF4FB4'; LIGHT='#FF9AD4'; MID='#F0379F'; DEEP='#A0166A'
T,UR,R,LR,Bt,LL,L,UL=MQ; C=(0,-1.5)
poly=lambda pts,fill: f'<path d="{pth(P(pts,K,0.6))}" fill="{fill}"/>'
FAC=poly([T,UL,L,C],LIGHT)+poly([T,UR,R,C],PK)+poly([C,L,LL,Bt],MID)+poly([C,R,LR,Bt],DEEP)
def final(lock,bg=None,facets=True,gem=PK):
    s=mark(lock,'set',gem,bg); old=f'<path d="{pth(GEM)}" fill="{gem}" mask="url(#f)"/>'
    return s.replace(old,FAC if facets else f'<path d="{pth(GEM)}" fill="{gem}"/>')
src=open('solid.py').read().split("os.chdir('solid')")[0]
src=src.replace("""kx=x+w/2; out+=f'<circle cx="{kx}" cy="{h*0.6}" r="5" fill="{fg}"/><path d="M{kx-2.4},{h*0.62} H{kx+2.4} L{kx+4.4},{h} H{kx-4.4} Z" fill="{fg}"/>'""",
"""kx=x+w/2; ky=h*0.72; out+=f'<path d="M{kx},{ky-7.5} L{kx+4.2},{ky} L{kx},{ky+7.5} L{kx-4.2},{ky} Z" fill="{gemfill}"/>'""")
src=src.replace("def wordmark(fg,h=40,s=8,track=12):","def wordmark(fg,h=40,s=8,track=12,gemfill=None):\n    gemfill=gemfill or fg")
ns={}; exec(src,ns); wordmark=ns['wordmark']
os.chdir('final')
F={'eternal-mark.svg':final(PT),'eternal-mark-on-night.svg':final(PT,'#0B0710'),
   'eternal-mark-white.svg':final('#FFFFFF',facets=False,gem='#FFFFFF'),'eternal-mark-black.svg':final('#000000',facets=False,gem='#000000'),
   'eternal-wordmark.svg':wordmark(PT,gemfill=PK),'eternal-wordmark-white.svg':wordmark('#FFFFFF')}
for n,v in F.items(): open(n,'w').write(v)
R=lambda n,w,o: subprocess.run(['rsvg-convert','-w',str(w),n,'-o',o],check=True)
R('eternal-mark.svg',1024,'eternal-mark.png'); R('eternal-mark.svg',600,'m.png'); R('eternal-mark-white.svg',280,'w.png'); R('eternal-mark-black.svg',280,'b.png')
R('eternal-wordmark.svg',1300,'wm.png'); R('eternal-mark.svg',250,'ti.png')
for z in (128,64,32,16): R('eternal-mark.svg',z,f'z{z}.png')
from PIL import Image, ImageDraw, ImageFont
Fn='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'; f=lambda w,s: ImageFont.truetype(Fn+w+'.ttf',s)
STEEL=(214,220,228); HINT=(154,164,174); PKc=(255,79,180)
O=lambda n: Image.open(n).convert('RGBA')
W,H=2400,1640; B=Image.new('RGBA',(W,H),(11,7,16,255)); d=ImageDraw.Draw(B)
d.text((80,40),'Eternal: the final mark',font=f('Bold',56),fill=STEEL)
d.text((80,108),'A platinum keyhole with its orbit, and a pink diamond set in the head. The cut is shown in four tones of pink, lit from the top left.',font=f('Medium',26),fill=HINT)
def panel(x,y,w,h,t):
    d.rectangle([x,y,x+w,y+h],outline=(52,46,62),width=2); d.rectangle([x,y-14,x+50,y-10],fill=PKc); d.text((x,y-58),t,font=f('Bold',30),fill=STEEL)
panel(80,240,680,680,'THE MARK'); B.alpha_composite(O('m.png'),(120,270))
panel(820,240,600,300,'ONE COLOUR')
d.rectangle([822,242,1120,538],fill=(0,0,0)); B.alpha_composite(O('w.png'),(832,252)); d.rectangle([1120,242,1418,538],fill=(255,255,255)); B.alpha_composite(O('b.png'),(1130,252))
panel(820,620,600,300,'128 · 64 · 32 · 16 PX'); x=850
for z in (128,64,32,16): B.alpha_composite(O(f'z{z}.png'),(x,770-z//2)); x+=z+60
panel(1480,240,300,300,'APP ICON')
T_=Image.new('RGBA',(300,300),(0,0,0,0)); m=Image.new('L',(300,300),0); ImageDraw.Draw(m).rounded_rectangle([0,0,299,299],radius=66,fill=255)
tb=Image.new('RGBA',(300,300),(24,18,32,255)); tb.alpha_composite(O('ti.png'),(25,30)); T_.paste(tb,(0,0),m); B.alpha_composite(T_,(1480,240))
panel(1840,240,480,680,'COLOURS')
for i,(nm,c,hx) in enumerate([('Platinum',(214,220,228),'#D6DCE4'),('Diamond pink',PKc,'#FF4FB4'),('Night',(11,7,16),'#0B0710')]):
    y=280+i*120; d.rectangle([1870,y,1950,y+80],fill=c,outline=(80,76,90)); d.text((1970,y+4),nm,font=f('Bold',28),fill=STEEL); d.text((1970,y+44),hx,font=f('Medium',22),fill=HINT)
d.text((1870,650),'Facet tones (the stone only)',font=f('SemiBold',22),fill=HINT)
for i,hx in enumerate(['#FF9AD4','#FF4FB4','#F0379F','#A0166A']):
    c=tuple(int(hx[j:j+2],16) for j in (1,3,5)); d.rectangle([1870+i*110,690,1960+i*110,760],fill=c); d.text((1870+i*110,770),hx,font=f('Medium',18),fill=HINT)
d.text((1870,830),'Pink belongs to the stone.\nThe lock is never pink.',font=f('Medium',22),fill=HINT)
panel(1480,620,300,300,'RULES')
d.multiline_text((1500,640),'Platinum lock\nPink stone only\nFour facets in colour,\nsolid in one colour\nNo line in the stone',font=f('Medium',22),fill=HINT,spacing=8)
panel(80,1020,2240,320,'WORDMARK AND LOCKUP')
wm=O('wm.png'); w1=wm.resize((1100,int(wm.height*1100/wm.width)),Image.LANCZOS); B.alpha_composite(w1,(140,1180-w1.height//2))
B.alpha_composite(O('eternal-mark.png').resize((280,280),Image.LANCZOS),(1450,1040)); w2=wm.resize((560,int(wm.height*560/wm.width)),Image.LANCZOS); B.alpha_composite(w2,(1720,1180-w2.height//2))
d.text((80,1420),'Wordmark: bold, platinum, with the same pink diamond in the A. Use the mark alone on icons and boot screens; the lockup in About and on the web.',font=f('Medium',24),fill=HINT)
B.convert('RGB').save('../out/Eternal-final-mark.png'); print('ok')
