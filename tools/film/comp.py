import numpy as np, math
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
from PIL import Image
def vnoise(u,v,seed,oct=5):
    r=np.random.default_rng(seed); o=np.zeros_like(u); a=.5
    for i in range(oct): g=r.random((64,64)); o+=a*map_coordinates(g,[(v*2**i)%64,(u*2**i)%64],order=1,mode='grid-wrap'); a*=.5
    return o/.97
MOON=np.array([-.10,.93,.36]); MOON/=np.linalg.norm(MOON)
def rays(M,mm,h,w):
    x=(np.arange(w)+.5)/w-.5; y=(.5-(np.arange(h)+.5)/h)*h/w; X,Y=np.meshgrid(x,y); d=np.stack([X*36/mm,Y*36/mm,-np.ones_like(X)],-1); L=np.linalg.norm(d,axis=-1); return (d/L[...,None])@M[:3,:3].T,L
def sky(d,t=0,moon=1.0,hole=0):
    el=np.clip(d[...,2],-.05,1); az=np.arctan2(d[...,0],np.abs(d[...,1])+1e-3); u,v=az*5+t*.02,1/(el+.22)*2.2; n=vnoise(u*1.3+20,v*2+9+t*.01,3,6); n=np.clip((n-.38)/.34,0,1)
    a=np.arccos(np.clip(d@MOON,-1,1)); c=np.array([.007,.010,.020])*(1.4-el[...,None])+np.array([.026,.036,.058])*np.exp(-el*4.5)[...,None]
    R=.098; m=np.clip((R-a)/.0025,0,1); up=np.cross(MOON,[0,0,1]); up/=np.linalg.norm(up); vv=np.cross(up,MOON); mu,mv=d@up/R,d@vv/R; cr=vnoise(mu*2.2+31,mv*2.2+17,8,6); cr2=vnoise(mu*7+3,mv*7+5,9,4); lum=(.55+.85*np.clip((cr-.36)/.3,0,1))*(.85+.3*cr2)*np.sqrt(np.clip(1-(a/R)**2*.55,0,1))
    glow=np.exp(-a*7)*.22+np.exp(-a*2.2)*.06; c=c+np.array([.72,.82,1.0])*(glow*(.45+.75*n))[...,None]*moon; c=c*(1-.55*n[...,None]*(1-np.exp(-a*3))[...,None]); return c+np.array([1.0,.95,.84])*(m*lum*.42*(1-.72*n))[...,None]*moon
def tone(x,ex=1.0):
    x=np.maximum(x*ex,0); mx=x.max(-1,keepdims=True); x=x+np.clip(mx-1.2,0,None)*.10; a,b,c,d,e=2.51,.03,2.43,.59,.14; y=np.clip(x*(a*x+b)/(x*(c*x+d)+e),0,1)**(1/2.2); return np.clip(y+(y*y*(3-2*y)-y)*.42,0,1)
def bloom(x,th=.9,g=.5):
    b=np.clip(x-th,0,8); o=0; h=x.shape[0]
    for s,w in ((h/200,.5),(h/60,.3),(h/18,.2)): o=o+w*np.stack([gaussian_filter(b[...,i],s) for i in range(3)],-1)
    return x+o*g
def grade(im,M,mm,t=0,fog=.021,fogc=(.040,.054,.080),lights=(),ex=2.1,seed=0,vig=.42,grain=.012,moon=1.0,low=1.0):
    rgb,z=im; h,w=z.shape; d,L=rays(M,mm,h,w); al=np.clip(rgb[...,3:4],0,1); o=M[:3,3]; dist=np.minimum(z*1.0,400)*1.0
    dist=np.where(al[...,0]>.02,np.minimum(z,400)*L,400.); P=o+d*dist[...,None]
    dz=np.where(np.abs(d[...,2])<1e-4,1e-4,d[...,2]); k=.16; od=fog*np.exp(-k*o[2])*(1-np.exp(-np.clip(k*dz*dist,-30,30)))/(k*dz); mid=o+d*np.minimum(dist*.6,22)[...,None]; nn=vnoise(mid[...,0]*.35+t*.25+40,mid[...,2]*.6+mid[...,1]*.12+20-t*.05,21,4); od=np.clip(od*low*.72*(.35+1.3*nn)+dist*.0024,0,None)
    f=1-np.exp(-od); a=np.clip(d@MOON,0,1); F=np.array(fogc)*(1+3.2*a[...,None]**10*moon+.8*a[...,None]**3*moon)
    c=np.where(al>.02,rgb[...,:3]/np.maximum(al,.02),0); bg=sky(d,t,moon); c=c*(1-f[...,None])+F*f[...,None]; bgf=1-np.exp(-.55*np.exp(-np.clip(d[...,2],0,1)*9)); bg=bg*(1-bgf[...,None])+F*bgf[...,None]; c=c*al+bg*(1-al)
    for p,col,I in lights:
        q=np.array(p)-o; b=np.clip((d*q).sum(-1),0,dist); dd=np.linalg.norm(q-d*b[...,None],axis=-1); vis=np.clip((dist-np.linalg.norm(q)+1.5)/3,.12,1); c=c+np.array(col)*(I*vis/(dd*dd+.35))[...,None]
    c=bloom(c); r=np.random.default_rng(seed); X,Y=np.meshgrid(np.linspace(-1,1,w),np.linspace(-1,1,h)); c=c*(1-vig*np.clip((X*X*.8+Y*Y)*.62,0,1)[...,None]); y=tone(c,ex); g=gaussian_filter(r.normal(size=(h,w)),.6)*grain*1.6; return np.clip(y+g[...,None],0,1)
def save(p,x): Image.fromarray((x*255+.5).astype('u1')).save(p)
if __name__=='__main__':
    import sys; q=np.load(sys.argv[1]); save(sys.argv[2],grade((q['r'],q['z']),q['cam'],float(q['mm'])))
