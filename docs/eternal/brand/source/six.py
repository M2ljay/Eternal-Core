import subprocess, os, math, re
exec(open('core2.py').read().split("os.makedirs('core2'")[0])
cx,cy=RC
def gapped(svg_elems):   # socket: same shapes in black, widened by the setting gap
    s=svg_elems
    s=re.sub(r'fill="(?!none)[^"]+"','fill="#000"',s); s=re.sub(r'stroke="[^"]+"','stroke="#000"',s)
    s=re.sub(r'opacity="[^"]+"','',s)
    s=re.sub(r'stroke-width="([\d.]+)"',lambda m:f'stroke-width="{float(m.group(1))+4.2}"',s)
    s=s.replace('fill="#000"/>','fill="#000" stroke="#000" stroke-width="4.2" stroke-linejoin="round"/>')
    return s
B={}
# ETERNAL: the four-facet diamond
B['eternal']=dict(c=PK,lt='#FF9AD4',dk='#A0166A',heart=FAC,socket=f'<path d="{pth(grow(GEM,2.1))}" fill="#000"/>',world=False)
# CORE: the reactor
B['core']=dict(c=CR,lt=CRL,dk=CRD,heart=turbine(CR,CRD,CRD,HOT),socket=f'<circle cx="{cx}" cy="{cy}" r="12.9" fill="#000"/>',world=True)
# AINCRAD: a visor lens, lit from above, with a scan line of light
c,lt,dk='#8B6CFF','#C6B6FF','#4A2FB8'
v=(f'<rect x="{cx-13.5}" y="{cy-5.8}" width="27" height="11.6" rx="5.8" fill="{dk}"/>'
   f'<rect x="{cx-12.5}" y="{cy-5.2}" width="25" height="7" rx="3.5" fill="{c}"/>'
   f'<rect x="{cx-11}" y="{cy-4.3}" width="12" height="2" rx="1" fill="{lt}"/>'
   f'<rect x="{cx-9}" y="{cy+1.6}" width="18" height="1.5" rx="0.75" fill="#F1ECFF"/>')
B['aincrad']=dict(c=c,lt=lt,dk=dk,heart=v,socket=gapped(f'<rect x="{cx-13.5}" y="{cy-5.8}" width="27" height="11.6" rx="5.8" fill="x"/>'),world=True)
# LOG POSE: a glass compass, needle lit north, a pin at its heart
c,lt,dk='#FF8A1F','#FFC98A','#B4520A'
lp=(f'<circle cx="{cx}" cy="{cy}" r="11" fill="{dk}"/>'
    f'<circle cx="{cx-0.8}" cy="{cy-0.9}" r="9.8" fill="{c}"/>'
    f'<ellipse cx="{cx-0.8}" cy="{cy+4.6}" rx="7.4" ry="3.6" fill="{dk}" opacity="0.35"/>'
    f'<path d="M{cx+2.6},{cy-8.2} L{cx+1.1},{cy+1.2} L{cx-0.6},{cy+0.9} Z" fill="#FFF3E2"/>'
    f'<path d="M{cx-2.6},{cy+7.6} L{cx-0.6},{cy+0.9} L{cx+1.1},{cy+1.2} Z" fill="{dk}"/>'
    f'<ellipse cx="{cx-4.4}" cy="{cy-5.2}" rx="3.4" ry="2" fill="#FFF6EC" opacity="0.85" transform="rotate(-35 {cx-4.4} {cy-5.2})"/>'
    f'<path d="M{cx+7.6},{cy-2.5} A8.6,8.6 0 0 1 {cx+3},{cy+7.6}" stroke="{lt}" stroke-width="1.1" fill="none" stroke-linecap="round" opacity="0.8"/>')
B['log-pose']=dict(c=c,lt=lt,dk=dk,heart=lp,socket=f'<circle cx="{cx}" cy="{cy}" r="13.1" fill="#000"/>',world=True)
# NETRUNNER: data chevrons, the lead one brightest, in acid green
c,lt,dk='#8CE43A','#D4FFA0','#4A8512'
ch=(f'<path d="M{cx-10.5},{cy-8.5} L{cx-2.5},{cy} L{cx-10.5},{cy+8.5}" stroke="{dk}" stroke-width="4.4" fill="none" stroke-linejoin="miter"/>'
    f'<path d="M{cx+0.5},{cy-8.5} L{cx+8.5},{cy} L{cx+0.5},{cy+8.5}" stroke="{c}" stroke-width="4.4" fill="none" stroke-linejoin="miter"/>'
    f'<path d="M{cx+1.6},{cy-6.6} L{cx+7.2},{cy-0.6}" stroke="{lt}" stroke-width="1.3" fill="none" stroke-linecap="round"/>')
B['netrunner']=dict(c=c,lt=lt,dk=dk,heart=ch,socket=gapped(ch.split('<path d="M{0}'.format(cx+1.6))[0]),world=True)
# JARVIS: a voice, brightest at its centre
c,lt,dk='#39D0FF','#B8F0FF','#137FAA'
hs=[6,12,19,12,6]; cols=[dk,c,lt,c,dk]
jv=''.join(f'<rect x="{cx-11.6+i*5.8-1.9}" y="{cy-h/2}" width="3.8" height="{h}" rx="1.9" fill="{cols[i]}"/>' for i,h in enumerate(hs))
B['jarvis']=dict(c=c,lt=lt,dk=dk,heart=jv,socket=gapped(jv),world=True)
NAMES={'eternal':('ETERNAL','The maker'),'core':('CORE','Console'),'aincrad':('AINCRAD','VR'),'log-pose':('LOG POSE','Handheld'),
       'netrunner':('NETRUNNER','Network, streaming, storage'),'jarvis':('JARVIS','Assistant and home')}
def leaf(wx,wy,bg):
    lx,ly=wx+1.5,wy-8.2
    return (f'<path d="M{lx},{ly+1.6} C{lx+1.2},{ly-2.8} {lx+5.6},{ly-4.2} {lx+7.6},{ly-2.6} C{lx+6.4},{ly+0.6} {lx+3},{ly+2.4} {lx},{ly+1.6} Z" fill="#46A84F" stroke="{bg or "#0B0710"}" stroke-width="1.6" paint-order="stroke"/>'
            f'<path d="M{lx-0.4},{ly+2.2} L{lx-0.8},{ly-1.4}" stroke="#2F6B32" stroke-width="1.2" stroke-linecap="round"/>')
def flat(k,bg='#0B0710',lock=PT):
    b=B[k]; wx,wy=pt(WT); Rw=8.5
    defs=M('k',f'<path d="{ko}" fill="#000"/>'+b['socket'])+M('b',f'<path d="{keyhole(GAP)}" fill="#000"/>')
    body=(f'<rect x="-60" y="-60" width="320" height="320" fill="{bg}"/>' if bg else '')
    body+=f'<path d="{bp}" fill="{lock}" mask="url(#b)"/><path d="{keyhole(0)}" fill="{lock}" mask="url(#k)"/>{b["heart"]}<path d="{fp}" fill="{lock}"/>'
    if b['world']:
        body+=(f'<circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw+GAP}" fill="{bg or "#0B0710"}"/><circle cx="{wx:.2f}" cy="{wy:.2f}" r="{Rw}" fill="{b["dk"]}"/>'
               f'<circle cx="{wx-0.9:.2f}" cy="{wy-0.9:.2f}" r="{Rw-1.4}" fill="{b["c"]}"/><circle cx="{wx-2.8:.2f}" cy="{wy-2.8:.2f}" r="2.8" fill="{b["lt"]}"/>')
        if b.get('leaf'): body+=leaf(wx,wy,bg)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200"><defs>{defs}</defs>{body}</svg>'
if __name__=='__main__':
    os.chdir('six')
    for k in B:
        open(f'{k}.svg','w').write(flat(k)); open(f'{k}-clear.svg','w').write(flat(k,None))
        subprocess.run(['rsvg-convert','-w','1400',f'{k}.svg','-o',f'{k}-big.png'],check=True)
    from PIL import Image
    S=Image.new('RGBA',(2400,400),(11,7,16,255))
    for i,k in enumerate(B):
        im=Image.open(f'{k}-big.png').convert('RGBA'); gx,gy=CX/200*1400,(GY+2.6)/200*1400
        S.alpha_composite(im.crop((int(gx-200),int(gy-200),int(gx+200),int(gy+200))),(i*400,0)); os.remove(f'{k}-big.png')
    S.save('/tmp/hearts.png'); print('ok')
