from PIL import Image, ImageDraw, ImageFont
F='/home/claude/scratch/fonts/gf/ofl/rajdhani/Rajdhani-'
f=lambda w,s: ImageFont.truetype(F+w+'.ttf',s)
STEEL=(201,209,217); HINT=(154,164,174); CRIM=(215,38,61)
D='solid/'; O=lambda n: Image.open(D+n).convert('RGBA')
W,H=2400,1460; B=Image.new('RGBA',(W,H),(0,0,0,255)); d=ImageDraw.Draw(B)
d.text((80,50),'Eternal: solid, one colour, one idea',font=f('Bold',56),fill=STEEL)
d.text((80,118),'A solid keyhole. The star is cut out of it, so the star is the opening into space. The orbit passes behind the head and in front of it, with a clean gap.',font=f('Medium',26),fill=HINT)
def panel(x,y,w,h,t):
    d.rectangle([x,y,x+w,y+h],outline=(45,50,58),width=2); d.rectangle([x,y-14,x+50,y-10],fill=CRIM); d.text((x,y-58),t,font=f('Bold',30),fill=STEEL)
panel(80,240,620,620,'SOLID MARK  (Eternal violet)'); B.alpha_composite(O('v520.png'),(130,290))
panel(760,240,300,300,'ONE COLOUR'); B.alpha_composite(O('w300.png'),(760,240))
d.rectangle([760,560,1060,860],fill=(255,255,255)); B.alpha_composite(O('b300.png'),(760,560))
T=Image.new('RGBA',(300,300),(0,0,0,0)); m=Image.new('L',(300,300),0); ImageDraw.Draw(m).rounded_rectangle([0,0,299,299],radius=66,fill=255)
bg=Image.new('RGBA',(300,300),(138,107,255,255)); bg.alpha_composite(O('w300.png').resize((260,260),Image.LANCZOS),(20,24)); T.paste(bg,(0,0),m)
panel(1100,240,300,300,'APP ICON'); B.alpha_composite(T,(1100,240))
panel(1460,240,860,620,'BEFORE AND AFTER AT ICON SIZES')
d.text((1490,290),'Line work (current)',font=f('SemiBold',26),fill=HINT); d.text((1490,580),'Solid (new)',font=f('SemiBold',26),fill=STEEL)
x=1500
for s in (128,64,32,16):
    B.alpha_composite(O(f'o{s}.png'),(x,470-s//2)); B.alpha_composite(O(f's{s}.png'),(x,760-s//2))
    d.text((x,820),f'{s} px',font=f('Medium',22),fill=HINT); x+=s+110
panel(80,960,2240,400,'WORDMARK AND LOCKUP  (bold, the A carries the keyhole)')
wm=O('wm.png'); w1=wm.resize((1150,int(wm.height*1150/wm.width)),Image.LANCZOS); B.alpha_composite(w1,(140,1160-w1.height//2))
B.alpha_composite(O('eternal-solid-violet.png').resize((250,250),Image.LANCZOS),(1500,1035))
w2=wm.resize((520,int(wm.height*520/wm.width)),Image.LANCZOS); B.alpha_composite(w2,(1760,1160-w2.height//2))
B.convert('RGB').save('out/Eternal-solid.png'); print('ok')
