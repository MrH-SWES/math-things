"""Draws the Math Things app icon: three place-value cubes on the Garden's warm floor."""
import math, sys
C=math.cos(math.pi/6); S=.5
def shade(h,f):
    r,g,b=(int(h[i:i+2],16) for i in (1,3,5))
    mix=(lambda c:int(c+(255-c)*f)) if f>0 else (lambda c:int(c*(1+f)))
    return '#%02x%02x%02x'%tuple(mix(c) for c in (r,g,b))
def cube(x,y,s,color,r,mono=None):
    # x,y is the front top corner where the three faces meet
    top=[(x,y),(x+C*s,y-S*s),(x,y-s),(x-C*s,y-S*s)]
    left=[(x,y),(x-C*s,y-S*s),(x-C*s,y+S*s),(x,y+s)]
    right=[(x,y),(x+C*s,y-S*s),(x+C*s,y+S*s),(x,y+s)]
    out=''
    for f,face in ((.30,top),(0,left),(-.22,right)):
        cx=sum(p[0] for p in face)/4; cy=sum(p[1] for p in face)/4
        # pull each face in so its round corners stay inside the cube and a seam shows
        k=1-r/s*1.9
        pts=' '.join('%.1f,%.1f'%(cx+(px-cx)*k,cy+(py-cy)*k) for px,py in face)
        c=mono[(.30,0,-.22).index(f)] if mono else shade(color,f)
        a='' if not mono else ' opacity="%s"'%c
        col='#000' if mono else c
        out+=f'<polygon points="{pts}" fill="{col}" stroke="{col}" stroke-width="{2*r}" stroke-linejoin="round"{a}/>'
    return out
def icon(size,scale,bg,mono=False):
    s=size*scale; r=s*.05; cx=size/2
    gold,blue,red='#FFD700','#4169E1','#DC143C'
    # pyramid: two behind-below, one on top. Overall height = 2.5s, width = 4*C*s/... centred
    y0=size/2-s*.25
    m=(1,.62,.36) if mono else None
    g=''
    if not mono: g+=f'<ellipse cx="{cx}" cy="{y0+s*1.42}" rx="{s*1.72}" ry="{s*.34}" fill="#6b5f50" opacity=".22" filter="url(#b)"/>'
    low=cube(cx-C*s,y0+S*s,s,gold,r,m)+cube(cx+C*s,y0+S*s,s,blue,r,m); high=cube(cx,y0-S*s,s,red,r,m)
    if mono:
        # a themed icon is only see-through ink, so the low cubes are cut away behind the top one
        ty=y0-S*s; hexa=' '.join('%.1f,%.1f'%p for p in [(cx,ty-s),(cx+C*s,ty-S*s),(cx+C*s,ty+S*s),(cx,ty+s),(cx-C*s,ty+S*s),(cx-C*s,ty-S*s)])
        low=f'<mask id="m"><rect width="{size}" height="{size}" fill="#fff"/><polygon points="{hexa}" fill="#000" stroke="#000" stroke-width="{r}"/></mask><g mask="url(#m)">{low}</g>'
    g+=low+high
    back='' if not bg else f'<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf9f5"/><stop offset="1" stop-color="#ebe5db"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="{size*.018}"/></filter></defs>'
    rect={'full':f'<rect width="{size}" height="{size}" fill="url(#g)"/>','round':f'<rect width="{size}" height="{size}" rx="{size*.22}" fill="url(#g)"/>','':''}[bg]
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{back}{rect}{g}</svg>'
open('any.svg','w').write(icon(512,.235,'round'))
open('maskable.svg','w').write(icon(512,.205,'full'))
open('mono.svg','w').write(icon(512,.205,'',True))
