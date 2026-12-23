"""Draws the Math Things app icon: a hundred flat on edge, a ten standing flush against it, a one flush against the ten.
True proportions: 10x10x1, 1x10x1, 1x1x1 in one real perspective view."""
import math
GOLD,BLUE,RED='#FFD700','#4169E1','#DC143C'
def sh(h,f):
    c=[int(h[i:i+2],16) for i in (1,3,5)]
    return '#%02x%02x%02x'%tuple(int(v+(255-v)*f) if f>0 else int(v*(1+f)) for v in c)
def sub(a,b): return [x-y for x,y in zip(a,b)]
def dot(a,b): return sum(x*y for x,y in zip(a,b))
def cross(a,b): return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
def norm(a):
    l=math.sqrt(dot(a,a)); return [x/l for x in a]
class Cam:
    def __init__(s,pos,look):
        s.p=pos; s.f=norm(sub(look,pos)); s.r=norm(cross(s.f,[0,1,0])); s.u=cross(s.r,s.f)
    def __call__(s,q):
        d=sub(q,s.p); z=dot(d,s.f); return (dot(d,s.r)/z,-dot(d,s.u)/z)
def lerp(a,b,t): return [x+(y-x)*t for x,y in zip(a,b)]
def quadpt(q,u,v): return lerp(lerp(q[0],q[1],u),lerp(q[3],q[2],u),v)
def rounded(q,u0,u1,v0,v1,r,n=4):
    """outline of a rounded cell on the face q, in face units, as 3d points"""
    pts=[]
    for (cu,cv,a0) in ((u1-r[0],v0+r[1],-90),(u1-r[0],v1-r[1],0),(u0+r[0],v1-r[1],90),(u0+r[0],v0+r[1],180)):
        for k in range(n+1):
            a=math.radians(a0+90*k/n); pts.append(quadpt(q,cu+r[0]*math.cos(a),cv+r[1]*math.sin(a)))
    return pts
def block(x,y,z,w,h,d,color,seam=.05,rad=.16):
    X,Y,Z=x+w,y+h,z+d
    F=[('front',[[x,Y,Z],[X,Y,Z],[X,y,Z],[x,y,Z]],w,h,0),
       ('right',[[X,Y,Z],[X,Y,z],[X,y,z],[X,y,Z]],d,h,-.24),
       ('top',[[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]],w,d,.38)]
    out=[]
    for name,q,nu,nv,f in F:
        out.append((q,sh(color,f-.30 if f<=0 else -.12),name))
        for i in range(nu):
            for j in range(nv):
                g=seam
                out.append((rounded(q,(i+g)/nu,(i+1-g)/nu,(j+g)/nv,(j+1-g)/nv,(rad/nu,rad/nv)),sh(color,f),name))
    return out
def icon(size,fill,bg,cam,tx,mono=False,seam=.05,dy=0,ox=0):
    flat=block(0,0,-1,10,10,1,GOLD,seam); ten=block(tx,0,0,1,10,1,BLUE,seam); one=block(tx,0,1,1,1,1,RED,seam)
    corners=[cam(p) for x in(0,10) for y in(0,10) for z in(-1,0) for p in[[x,y,z]]]+[cam([a,b,2]) for a in(tx,tx+1) for b in(0,1)]+[cam([a,b,1]) for a in(tx,tx+1) for b in(0,10)]
    x0,x1=min(c[0] for c in corners),max(c[0] for c in corners); y0,y1=min(c[1] for c in corners),max(c[1] for c in corners)
    k=size*fill/max(x1-x0,y1-y0); cx,cy=(x0+x1)/2,(y0+y1)/2
    P=lambda q:(lambda c:(size/2+(c[0]-cx)*k+ox*size,size/2+(c[1]-cy)*k+dy*size))(cam(q))
    S=lambda pts:' '.join('%.2f,%.2f'%P(p) for p in pts)
    poly=lambda pts,c,extra='':f'<polygon points="{S(pts)}" fill="{c}" {extra}/>'
    g=''
    if not mono:
        # soft floor shadow, then each block with a contact shadow on what it touches
        g+=poly([[-.3,0,-1.2],[11.2,0,-1.6],[11.6,0,.9],[-.2,0,.9]],'#5a4c3a','opacity=".30" filter="url(#b)"')
        g+=poly([[tx-.2,0,0],[tx+2.0,0,0],[tx+2.1,0,2.4],[tx-.2,0,2.4]],'#5a4c3a','opacity=".34" filter="url(#b)"')
        g+=''.join(poly(q,c) for q,c,_ in flat)
        fq=S([[0,10,0],[10,10,0],[10,0,0],[0,0,0]])
        g+=f'<clipPath id="f"><polygon points="{fq}"/></clipPath><g clip-path="url(#f)">'+poly([[tx+.8,10,0],[tx+2.0,9.6,0],[tx+2.0,0,0],[tx+.8,0,0]],'#6b4a00','opacity=".42" filter="url(#c)"')+'</g>'
        g+=''.join(poly(q,c) for q,c,_ in ten)+''.join(poly(q,c) for q,c,_ in one)
    else:
        op={'front':1,'right':.7,'top':.85}
        def ink(b,m): return ''.join(poly(q,'#000',f'opacity="{op[n]*m}"') for q,c,n in b if len(q)>4)
        cut=lambda box:''.join(poly(q,'#000','stroke="#000" stroke-width="%s" stroke-linejoin="round"'%(size*.022)) for q,_,_ in box if len(q)==4)
        W=f'<rect width="{size}" height="{size}" fill="#fff"/>'
        g+=f'<mask id="m1">{W}{cut(ten)}{cut(one)}</mask><mask id="m2">{W}{cut(one)}</mask>'
        g+=f'<g mask="url(#m1)">{ink(flat,.5)}</g><g mask="url(#m2)">{ink(ten,1)}</g>{ink(one,1)}'
    defs=f'<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf9f5"/><stop offset="1" stop-color="#e9e2d6"/></linearGradient><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{size*.016}"/></filter><filter id="c" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{size*.010}"/></filter></defs>'
    rect={'full':f'<rect width="{size}" height="{size}" fill="url(#g)"/>','round':f'<rect width="{size}" height="{size}" rx="{size*.22}" fill="url(#g)"/>','':''}[bg]
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{defs}{rect}{g}</svg>'
cam=Cam([12.6,8.2,11.6],[4.5,8.2,0]); tx=4
open('any.svg','w').write(icon(512,.84,'round',cam,tx,seam=.035,dy=-.012))
open('maskable.svg','w').write(icon(512,.74,'full',cam,tx,seam=.035,dy=-.012))
open('mono.svg','w').write(icon(512,.74,'',cam,tx,mono=True,seam=.05,dy=-.012))
