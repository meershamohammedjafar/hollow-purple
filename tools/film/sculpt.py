import numpy as np, time
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, zoom
rng=np.random.default_rng(4)
def noise3(shape,cells,seed):
    r=np.random.default_rng(seed); g=r.normal(size=tuple(int(np.ceil(c))+3 for c in cells)).astype('f4')
    return zoom(g,[s/(k-3) for s,k in zip(shape,g.shape)],order=2,grid_mode=False)[:shape[0],:shape[1],:shape[2]] if False else resize(g,shape,cells)
def resize(g,shape,cells):
    from scipy.ndimage import map_coordinates
    ax=[np.linspace(1,c+1,s) for s,c in zip(shape,cells)]
    out=g
    for a in range(3):
        idx=ax[a]; i0=np.floor(idx).astype(int); f=(idx-i0).astype('f4'); n=out.shape[a]
        w=[((1-f)**3)/6,(3*f**3-6*f**2+4)/6,(-3*f**3+3*f**2+3*f+1)/6,f**3/6]; acc=0
        for k in range(4):
            t=np.take(out,np.clip(i0+k-1,0,n-1),axis=a); sh=[1,1,1]; sh[a]=-1; acc=acc+t*w[k].reshape(sh)
        out=acc
    return out
class Field:
    def __init__(s,lo,hi,h):
        s.lo=np.array(lo,'f4'); s.h=h; s.n=[int((b-a)/h)+1 for a,b in zip(lo,hi)]; s.d=np.full(s.n,1.0,'f4')
        s.ax=[(lo[i]+np.arange(s.n[i])*h).astype('f4') for i in range(3)]
    def box(s,a,b,pad):
        a=np.array(a);b=np.array(b); lo=np.minimum(a,b)-pad; hi=np.maximum(a,b)+pad
        i=[slice(max(0,int((lo[k]-s.lo[k])/s.h)),min(s.n[k],int((hi[k]-s.lo[k])/s.h)+2)) for k in range(3)]
        return tuple(i),[s.ax[k][i[k]] for k in range(3)]
    def put(s,i,d,k,mode='u'):
        o=s.d[i]
        if mode=='u': h=np.clip(.5+.5*(o-d)/k,0,1); s.d[i]=o*(1-h)+d*h-k*h*(1-h)
        else: h=np.clip(.5-.5*(o+d)/k,0,1); s.d[i]=o*(1-h)-d*h+k*h*(1-h)
    def cone(s,a,b,ra,rb,k=.12,mode='u',flat=None):
        a=np.array(a,'f4');b=np.array(b,'f4'); i,(X,Y,Z)=s.box(a,b,max(ra,rb)+k*2+.12)
        if min(len(X),len(Y),len(Z))<1: return
        X=X[:,None,None]-a[0];Y=Y[None,:,None]-a[1];Z=Z[None,None,:]-a[2]; v=b-a; L=(v@v)+1e-9
        t=np.clip((X*v[0]+Y*v[1]+Z*v[2])/L,0,1); dx=X-t*v[0];dy=Y-t*v[1];dz=Z-t*v[2]
        if flat is not None: n,q=np.array(flat[0],'f4'),flat[1]; n/=np.linalg.norm(n); p=(dx*n[0]+dy*n[1]+dz*n[2])*(q-1); dx=dx+p*n[0];dy=dy+p*n[1];dz=dz+p*n[2]
        s.put(i,np.sqrt(dx*dx+dy*dy+dz*dz)-(ra+(rb-ra)*t),k,mode)
    def path(s,pts,rs,k=.08,mode='u',flat=None):
        for a,b,ra,rb in zip(pts,pts[1:],rs,rs[1:]): s.cone(a,b,ra,rb,k,mode,flat)
    def ell(s,c,r,k=.12,mode='u',R=None):
        c=np.array(c,'f4');r=np.array(r,'f4'); m=float(r.max()); i,(X,Y,Z)=s.box(c,c,m+k*2+.1); X=X[:,None,None]-c[0];Y=Y[None,:,None]-c[1];Z=Z[None,None,:]-c[2]
        if R is not None: R=np.array(R,'f4'); X,Y,Z=X*R[0,0]+Y*R[1,0]+Z*R[2,0],X*R[0,1]+Y*R[1,1]+Z*R[2,1],X*R[0,2]+Y*R[1,2]+Z*R[2,2]
        q=np.sqrt((X/r[0])**2+(Y/r[1])**2+(Z/r[2])**2); g=np.sqrt((X/r[0]**2)**2+(Y/r[1]**2)**2+(Z/r[2]**2)**2)+1e-6
        s.put(i,q*(q-1)/g,k,mode)
    def rough(s,amp,size,seed,ridge=False):
        sh=s.d.shape; n=resize(np.random.default_rng(seed).normal(size=[int(np.ceil(k*s.h/size))+4 for k in sh]).astype('f4'),sh,[k*s.h/size for k in sh])
        if ridge: n=np.abs(n)*1.6-.9
        m=np.abs(s.d)<.35; s.d[m]+=amp*n[m]
    def mesh(s):
        v,f,n,_=marching_cubes(s.d,0.0,spacing=(s.h,)*3); return v.astype('f4')+s.lo,f.copy()
def bez(p,n=14):
    p=np.array(p,float); t=np.linspace(0,1,n)[:,None]
    while len(p)>1 and p.ndim==2: p=[p[i] for i in range(len(p))]; break
    q=[np.repeat(np.array(a)[None],n,0) for a in p]
    while len(q)>1: q=[q[i]*(1-t)+q[i+1]*t for i in range(len(q)-1)]
    return q[0]
A=lambda *v: np.array(v,float)
J=dict(pelvis=A(0,.45,5.2),s1=A(0,.55,6.2),s2=A(0,.5,7.3),chest=A(0,.05,8.35),neck=A(0,-.75,9.15),head=A(0,-1.45,9.45),face=A(0,-2.9,9.1))
for s,x in (('L',1),('R',-1)):
    J.update({'sh'+s:A(1.75*x,-.05,8.75),'el'+s:A(2.75*x,.35,6.35),'wr'+s:A(3.05*x,-.75,3.95),'pa'+s:A(3.12*x,-1.0,3.2),'hi'+s:A(.7*x,.4,5.0),'kn'+s:A(1.05*x,-.55,2.85),'an'+s:A(1.05*x,.45,.7),'to'+s:A(1.2*x,-.75,.18)})
def fingers(s,x):
    P=J['pa'+s]; out=[]
    for i,(dx,l) in enumerate([(-.42,1.35),(-.15,1.65),(.13,1.6),(.40,1.35)]):
        b=P+A(dx*1.0,-.02+.05*abs(i-1.5),-.12); d=A(dx*.35,-.18,-1); d/=np.linalg.norm(d); q=[b]; 
        for j,f in enumerate((.42,.33,.36)): d=d+A(0,-.16*j,0); d/=np.linalg.norm(d); q.append(q[-1]+d*l*f)
        out.append(q)
    b=P+A(-.42*x,-.25,.35); d=A(-.55*x,-.62,-.6); d/=np.linalg.norm(d); out.append([b,b+d*.5,b+d*.5+A(-.1*x,-.2,-.42),b+d*.5+A(-.12*x,-.35,-.85)])
    return out
FG={s:fingers(s,x) for s,x in (('L',1),('R',-1))}

def body(h):
    F=Field((-4.4,-3.2,-.1),(4.4,2.4,10.9),h); r=np.random.default_rng(11)
    F.ell((0,.4,5.35),(.8,.55,.62),.2); F.path([J['pelvis'],J['s1'],J['s2']],[.55,.42,.6],.25); F.ell((0,.15,7.95),(1.18,.92,1.12),.3); F.ell((0,.55,8.55),(1.45,.75,.75),.3)
    F.path([J['chest'],J['neck'],J['head']],[.7,.52,.46],.25)
    F.ell((0,-.35,6.35),(.62,.42,.85),.2,'s')
    sp=bez([(0,1.0,5.1),(0,1.15,6.5),(0,1.35,8.0),(0,1.25,9.0),(0,.5,9.4),(0,-.5,9.5)],17)
    for i,p in enumerate(sp):
        w=.17+.06*np.sin(i*.6); F.ell(p,(w*1.25,w,w),.07); u=A(r.normal()*.12,1.0-.055*i,.25+.06*i); u/=np.linalg.norm(u); L=.35+.75*np.exp(-((i-10)/4.)**2); F.path([p,p+u*L*.55,p+u*L+A(0,0,.12)],[.13,.075,.012],.05)
        for x in (1,-1): F.path([p,p+A(.42*x,-.1,-.06)],[.09,.05],.06)
    for i in range(8):
        z=8.75-i*.27; w=1.22-.05*abs(i-2)-.05*max(0,i-4); fr=-.86+.07*max(0,i-3)
        for x in (1,-1):
            q=bez([(.12*x,1.05,z+.28),(w*1.25*x,.95,z+.25),(w*1.28*x,-.45,z-.05),(.22*x,fr*1.12,z-.22-.03*i)],12); F.path(q,np.linspace(.105,.075,12),.055)
    F.path([(0,-.86,8.7),(0,-.95,8.0),(0,-.78,7.2)],[.12,.1,.05],.08)
    for x in (1,-1): F.path(bez([(.08*x,-.9,8.85),(.8*x,-1.0,9.05),(1.75*x,-.2,9.05)],8),np.full(8,.11),.07)
    for s,x in (('L',1),('R',-1)):
        S,E,W,P=J['sh'+s],J['el'+s],J['wr'+s],J['pa'+s]
        F.ell(S+A(-.05*x,0,.05),(.55,.5,.5),.25); F.path([S,E],[.3,.2],.15); F.path([S+A(0,-.12,-.3),(S+E)/2+A(.05*x,-.2,0),E],[.2,.27,.12],.14); F.path([S+A(0,.2,-.3),(S+E)/2+A(0,.24,.1),E],[.2,.24,.12],.14)
        F.ell(E+A(0,.12,0),(.22,.24,.26),.1); F.path([E+A(0,.25,.1),E+A(.05*x,.75,.45)],[.13,.015],.07)
        F.path([E,E*.6+W*.4+A(.06*x,0,0),W],[.2,.25,.13],.13); F.path([E+A(.1*x,0,0),W+A(.09*x,0,0)],[.13,.08],.06); F.path([E-A(.08*x,.1,0),W-A(.09*x,0,0)],[.13,.08],.06)
        F.ell(P+A(0,0,.05),(.5,.2,.45),.13)
        for q in FG[s]:
            F.path([W,q[0]],[.11,.12],.09); F.path(q[:3]+[q[3]],[.125,.1,.085,.055],.05)
            for j in (0,1,2): F.ell(q[j]+A(0,.03,0),(.145-.02*j,)*3,.05)
            d=q[3]-q[2]; d/=np.linalg.norm(d); F.path([q[3]-d*.12,q[3]+d*.22+A(0,-.02,0),q[3]+d*.5+A(0,-.14,0)],[.075,.05,.004],.025)
        H,K,N,O=[J[k+s] for k in('hi','kn','an','to')]
        F.path([H,K],[.42,.22],.2); F.path([H+A(.1*x,-.2,-.3),(H+K)/2+A(.08*x,-.2,.2),K],[.25,.32,.14],.15); F.ell(K+A(0,-.12,0),(.25,.24,.27),.1); F.path([K,(K+N)/2+A(0,.22,.25),N],[.19,.24,.11],.13); F.path([K+A(0,-.1,-.1),N+A(0,-.1,0)],[.12,.09],.07)
        F.path([N,O],[.17,.2],.12)
        for t in (-.28,0,.28): F.path([O+A(t*.6,.2,.05),O+A(t*1.2,-.45,.02),O+A(t*1.5,-.95,-.05)],[.14,.1,.02],.05)
    bones=[('chest','neck'),('s2','chest')]+[(a+s,b+s) for s in 'LR' for a,b in(('sh','el'),('el','wr'),('hi','kn'),('kn','an'))]
    for a,b in bones:
        a,b=J[a],J[b]; v=b-a; L=np.linalg.norm(v); v/=L; e=np.cross(v,A(.3,1,.2)); e/=np.linalg.norm(e); g=np.cross(v,e); R=.62 if abs(a[0])<.1 else .27
        for _ in range(9):
            t0=r.uniform(0,6.28); tw=r.uniform(-1.2,1.2); m=9; T=np.linspace(-.05,1.05,m); F.path([a+v*L*t+(e*np.cos(t0+tw*t)+g*np.sin(t0+tw*t))*R*(1-.35*t)*(1+.12*np.sin(5*t+t0)) for t in T],np.full(m,r.uniform(.022,.045)),.045)
    for c,q in EYEPODS: F.ell(c,(q,)*3,.13)
    F.rough(.05,.55,1); F.rough(.028,.2,2,True); F.rough(.012,.09,3)
    return F
EYEPODS=[((1.55,-.55,9.0),.15),((1.85,-.42,8.85),.11),((1.36,-.72,8.8),.09),((-1.72,-.5,8.95),.12),((-1.5,-.62,8.72),.07),((2.05,-.2,9.05),.08)]

EYES=[(.18,-1.93,9.75,.034),(-.185,-1.93,9.76,.034),(.24,-1.94,9.70,.014),(.13,-1.96,9.70,.012),(-.13,-1.96,9.71,.014),(-.245,-1.93,9.73,.011)]
MU=lambda x: [(.36*x,-1.56,9.34),(.35*x,-1.95,9.27),(.2*x,-2.2,9.25),(.015*x,-2.27,9.25)]
ML=lambda x: [(.35*x,-1.62,9.06),(.33*x,-1.95,8.86),(.18*x,-2.14,8.80),(.015*x,-2.2,8.79)]
def head(h):
    lo,hi=(-2.0,-2.85,7.9),(2.0,.75,12.1); F=Field(lo,hi,h); r=np.random.default_rng(5); B=Field((-.8,-2.7,8.1),(.8,-.8,9.9),h)
    F.ell((0,-1.45,9.88),(.44,.6,.5),.15); F.ell((0,-1.75,9.72),(.39,.42,.42),.15); F.path([(0,-1.25,9.65),(0,-.75,9.3),(0,-.2,8.9)],[.32,.3,.36],.2)
    F.ell((0,-1.98,9.42),(.24,.24,.2),.1)
    for x in (1,-1):
        F.path(bez([(.03*x,-2.2,9.85),(.22*x,-2.24,9.95),(.42*x,-1.9,9.84)],8),np.linspace(.03,.04,8),.05)
        F.path(bez([(.16*x,-2.17,9.5),(.4*x,-2.08,9.56),(.45*x,-1.55,9.62)],10),np.linspace(.045,.06,10),.05)
        F.ell((.19*x,-2.12,9.745),(.14,.26,.13),.05,'s'); F.ell((.33*x,-1.95,9.36),(.12,.2,.1),.08,'s'); F.path([(.035*x,-2.36,9.56),(.03*x,-2.1,9.63)],[.045,.06],.02,'s')
        F.ell((.4*x,-1.5,9.95),(.1,.26,.2),.1,'s')
        for i in range(7): t=i/6; F.path(bez([(.40*x,-1.5-.34*t,9.60),(.39*x,-1.52-.3*t,9.35),(.36*x,-1.5-.26*t,9.08)],7),np.full(7,.012+.012*r.random()),.02)
    F.path([(0,-2.2,9.95),(0,-2.2,9.66)],[.02,.012],.06)
    F.path(bez([(0,-2.16,9.98),(.02,-1.92,10.36),(0,-1.2,10.4)],9),np.full(9,.012),.05); F.ell((0,-1.9,9.16),(.26,.42,.12),.05,'s')
    for x in (1,-1): F.path(bez(MU(x),10),np.full(10,.02),.025)
    for i in range(40):
        x=r.choice([-1,1]); z=r.uniform(9.5,10.35); F.path(bez([(.1*x*r.random(),-2.1+.5*(z-9.6)**2,z),(.4*x,-1.75,z+r.normal()*.1),(.42*x,-1.1,z-.15+r.normal()*.12)],6),np.full(6,r.uniform(.008,.018)),.02)
    for i in range(30): t0=r.uniform(0,6.28); F.path([A(np.cos(t0)*.32,-1.25,9.5+np.sin(t0)*.3),A(np.cos(t0+.25)*.36,-.6,9.15+np.sin(t0+.25)*.34),A(np.cos(t0+.4)*.42,0,8.9+np.sin(t0+.4)*.4)],[.025,.035,.045],.03)
    C=A(0,-.55,10.05); R=1.42; seg=54
    for i in range(seg):
        t=i/seg*2*np.pi+.5*np.pi; u=(i/seg); 
        if .40<u<.60 or .735<u<.80: continue
        c=lambda q: C+A(np.cos(q)*R*(1+.03*np.sin(5*q)),.10*np.sin(3*q),np.sin(q)*R*(1+.03*np.cos(4*q))); p,q=c(t),c(t+2*np.pi/seg*1.05); w=.062+.022*np.sin(i*1.9)+.012*r.normal(); F.path([p,q],[w,w],.035); F.ell(p,(w*1.35,w*1.2,w*1.35),.03)
        if i%2==0: d=(p-C)/R; L=(.22+.55*r.random()**1.6)*(1.25 if d[2]>.2 else .7); F.path([p,p+d*L*.6+A(0,.05,0),p+d*L+A(r.normal()*.05,.12,0)],[.05,.028,.004],.03)
        if i%6==1: d=(C+A(0,.1,-.1)-p); F.path(bez([p,p+d*.35+A(0,.16,0),C+A(np.cos(t)*.36,.0,np.sin(t)*.36-.1)],8),np.linspace(.035,.05,8),.04)
    for x in (1,-1):
        B.path(bez(ML(x),14),np.linspace(.05,.04,14),.04); B.path(bez([(.4*x,-1.42,9.42),(.42*x,-1.45,9.2),(.35*x,-1.62,9.0)],8),np.linspace(.06,.08,8),.05); B.path(bez([(.3*x,-1.95,8.78),(.2*x,-2.1,8.7),(0,-2.16,8.66)],8),np.full(8,.03),.04)
    B.ell((0,-1.95,8.76),(.24,.28,.045),.05); B.path(bez([(0,-1.45,9.0),(0,-1.85,8.98),(.05,-2.12,8.9),(.1,-2.42,8.62)],12),np.linspace(.11,.025,12),.04)
    for i in range(12): x=r.choice([-1,1]); B.path(bez([(.28*x,-1.7-.3*r.random(),8.8),(.2*x,-1.6,8.55),(.12*x,-1.0,8.5)],6),np.full(6,r.uniform(.012,.028)),.025)
    for G,s in ((F,20),(B,30)): G.rough(.012,.16,s); G.rough(.009,.05,s+1,True); G.rough(.0035,.022,s+2)
    return F,B
def teeth():
    r=np.random.default_rng(8); up,lo=[],[]
    def cone(base,d,l,w):
        d=d/np.linalg.norm(d); e=np.cross(d,A(0,1,.1)); e/=np.linalg.norm(e); g=np.cross(d,e); m,k=10,8; V=[];Fc=[]; bend=A(0,r.uniform(.05,.25),0)*l+e*r.normal()*.06*l
        for i in range(k):
            t=i/(k-1); R=w*(1-t**1.6)**.8+.0015; c=base+d*l*t+bend*t*t
            for j in range(m): a=j/m*6.283; V.append(c+(e*np.cos(a)+g*np.sin(a)*.7)*R)
        for i in range(k-1):
            for j in range(m): Fc.append((i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j))
        return np.array(V),np.array(Fc)
    for x in (1,-1):
        for i in range(17):
            t=(i+.35*r.random())/17; p=bez(MU(x),60)[int(t*59)]; up.append(cone(p+A(0,.01,.02),A(r.normal()*.1,-.06+r.normal()*.08,-1),(.10+.13*t)*r.uniform(.6,1.25),r.uniform(.014,.025)))
            t=(i+.35*r.random())/17; p=bez(ML(x),60)[int(t*59)]; lo.append(cone(p+A(0,.01,.03),A(r.normal()*.1,-.05+r.normal()*.08,1),(.09+.13*t)*r.uniform(.6,1.3),r.uniform(.013,.024)))
    def merge(L): V=np.concatenate([a for a,_ in L]); o=np.cumsum([0]+[len(a) for a,_ in L[:-1]]); return V,np.concatenate([f+k for (_,f),k in zip(L,o)])
    return merge(up),merge(lo)
if __name__=='__main__':
    import sys; hb,hh=float(sys.argv[1]),float(sys.argv[2]); t=time.time(); b=body(hb).mesh(); print('body',len(b[0]),time.time()-t); f,j=head(hh); f,j=f.mesh(),j.mesh(); print('head',len(f[0]),len(j[0]),time.time()-t); u,l=teeth()
    np.savez('curse.npz',bv=b[0],bf=b[1],hv=f[0],hf=f[1],jv=j[0],jf=j[1],uv=u[0],uf=u[1],lv=l[0],lf=l[1])
