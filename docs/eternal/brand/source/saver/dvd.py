exec(open('saver.py').read().split('# A: starfield')[0])
a=stars(1)
m=Image.open(L+'core2/core-mark.png').convert('RGBA').resize((260,260),Image.LANCZOS)
# bounce path: start bottom-left area, reflect off top and right edges
path=[(260,560),(900,40+130),(1660,560+0),(1300,900-130)]
# draw dotted path with fading
pd=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(pd)
segs=list(zip(path,path[1:]))
for si,(p,q) in enumerate(segs):
    n=int(math.dist(p,q)/18)
    for i in range(n):
        t=i/n; x=p[0]+(q[0]-p[0])*t; y=p[1]+(q[1]-p[1])*t
        al=int(25+60*(si+t)/len(segs)); d.ellipse([x-2.5,y-2.5,x+2.5,y+2.5],fill=PLAT+(al,))
a.alpha_composite(pd)
# wall hit sparks with colour change
hits=[((900,40),(139,108,255)),((1880,560),(140,228,58))]
for (x,y),c in hits:
    glow(a,(x,y),60,c,90)
# ghost trail marks (previous positions, earlier colours)
for (x,y),al in [((420,430),40),((620,300),70)]:
    g=m.copy(); g.putalpha(g.split()[3].point(lambda v:int(v*al/255)))
    a.alpha_composite(g,(int(x-130),int(y-130)))
# current mark, its world/heart glow in the colour after the last bounce (Core crimson for now)
cx,cy=1300,770-130
glow(a,(cx,cy),230,CRIM,40)
gl=m.copy().filter(ImageFilter.GaussianBlur(16)); al=gl.split()[3].point(lambda v:int(v*0.5)); tint=Image.new('RGBA',gl.size,CRIM+(0,)); tint.putalpha(al)
a.alpha_composite(tint,(cx-130,cy-130)); a.alpha_composite(m,(cx-130,cy-130))
dd=ImageDraw.Draw(a)
dd.text((W-300,40),'CORNERS  3',font=font('SemiBold',30),fill=PLAT+(110,))
clock(a,110,700); card(a,1300,880-10) if False else None
hint(a,'Any button to wake')
a.convert('RGB').save('saver-bounce.png')
sheet=Image.new('RGB',(1920,2240),(28,28,32)); d=ImageDraw.Draw(sheet)
d.text((40,22),'Default: Bounce (the DVD screensaver, kept for good)',font=font('SemiBold',40),fill=(230,230,236)); sheet.paste(Image.open('saver-bounce.png'),(0,80))
d.text((40,1182),'Mode: Orbit',font=font('SemiBold',40),fill=(230,230,236)); sheet.paste(Image.open('saver-orbit.png'),(0,1240))
sheet.thumbnail((1600,1867)); sheet.save('/tmp/saver-sheet2.jpg',quality=88)
