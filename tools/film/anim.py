import sys,time,json,os; from world import *; import comp
sm=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); mixv=lambda a,b,t: A(*a)*(1-t)+A(*b)*t
def key(t,*k):
    T=[q[0] for q in k]; i=int(np.clip(np.searchsorted(T,t)-1,0,len(k)-2)); u=sm(T[i],T[i+1],t); return np.array(k[i][1],float)*(1-u)+np.array(k[i+1][1],float)*u
def hand(t,amp,seed=0): r=np.random.default_rng(seed); f=r.uniform(.6,2.6,(3,4)); p=r.uniform(0,6.28,(3,4)); return amp*(np.sin(t*f*2*np.pi*.7+p)/np.arange(1,5)).sum(1)
FP=24; VI=(.36,.10,1.0)
def claws(t,k,s=1,base=18): return {f'f{i}{j}': ((base*(.25+.35*j)*k-6,s*(24 if j==0 else 2),0) if i==4 else (base*(.6+.5*j)*k+2*np.sin(t*9+i),s*(i-1.5)*(-9 if s>0 else -5)*(1-k*.4) if j==0 else 0,0)) for i in range(5) for j in range(3)}
class Shot:
    trench=None; fog=.021; ex=2.1; back=(2600,(0,30,9)); n=24; orb=False
    def setup(s): street(seed=3,trench=s.trench); s.curse=Curse(); s.curse.build(); moonlight(); s.bk=point(s.back[1],s.back[0],(.55,.70,1),2.5); s.mk(); return s
    def mk(s): ground()
class Roar(Shot):
    n=30; fog=.03; ex=2.3; back=(3000,(1.5,27,11))
    def mk(s): ground(); s.k=area((3.6,15.6,11.5),(-.2,16.4,8.6),1.6,230,(.72,.82,1)); s.f=point((-3.2,15.4,5.6),110,(1,.42,.22),.8)
    def frame(s,f):
        t=f/FP; j=key(t,(0,[4]),(.25,[2]),(.62,[40]),(.95,[46]),(1.3,[41]))[0]; h=key(t,(0,[14,0,10]),(.28,[24,0,4]),(.62,[-14,0,-5]),(1.3,[-9,3,-9])); q=max(0,t-.5); v=np.sin(t*61)*.6*(t>.5)
        s.curse.pose((0,18,0),0,{'chest':(8+4*np.sin(t*4),0,2),'neck':(6,0,0),'head':tuple(h+[v,v*.7,0]),'jaw':(j+v*2,v,0)},.95); m=hand(t,.02,1)*(1+2.5*(t>.5)); c=camera(A(1.15-.16*t,11.9+.7*sm(.4,.75,t),6.9)+m,A(-.02,16.3,8.78)+m*.5,52,.06); return []
class Lunge(Shot):
    n=62; fog=.024; ex=2.2
    def frame(s,f):
        t=f/FP; S1=1.05; y=key(t,(0,[31]),(.45,[19]),(.95,[8.9]),(1.2,[8.3]),(2.6,[8.1]))[0]; run=1-sm(.75,1.05,t); ph=t*2*np.pi*2.1; bob=abs(np.sin(ph))*.5*run; tr=(t>S1)*np.exp(-(t-S1)*.7)*.02
        tgt=mixv((-3.4,y-3,6),(-.42,1.75,1.75),sm(.35,S1,t)**1.3)+hand(t,tr*3,5); d=sm(.3,1.0,t); push=max(0,t-S1); reach=mixv((.1,-.6,-.8),(.04,-.50,.86),d); rn=mixv((.05,-.8,.6),(0,-.86,-.50),d)
        ik={'aR':(tgt,(-.9,.2,.6),reach,tuple(rn)),'aL':(mixv((3.2,y-1.5,3.0+bob),(4.1,y-3.4,1.1),sm(.6,1.1,t)),(1,.6,.5),(0,-.5,-1),(0,-1,.2))}
        for q,x,o in (('L',.95,0),('R',-.95,np.pi)): st=np.sin(ph+o); ik['l'+q]=((x*1.25,y+.2+run*st*2.1-(1-run)*(x*1.1),.62+max(0,np.cos(ph+o))*1.3*run),(x*.4,-1,.25),(0,-1,-.32),(0,-.3,1))
        rot={'pelvis':(26*d+6,0,0),'s1':(8*d,0,0),'chest':(14*d,0,-10*d),'neck':(-14*d,0,5*d),'head':(-30*d+5*np.sin(t*11)*(t>S1),0,8*d),'jaw':(10+30*sm(.5,.95,t)+3*np.sin(t*37)*(t>S1),0,0)}
        cl=claws(t,key(t,(0,[1.0]),(.8,[.1]),(S1,[-.25]),(1.5,[.55]),(2.6,[.75]))[0]+.06*np.sin(t*33)*(t>S1)); rot.update({k+'R':v for k,v in cl.items()}); rot.update({k+'L':v for k,v in claws(t+3,.5,-1).items()})
        s.curse.pose((0,y,-.55*d-.2+bob*.6),0,rot,.95,ik); m=hand(t,.012+.05*sm(.3,.9,t)*(1-sm(1.05,1.5,t))+.05*np.exp(-abs(t-S1)*9),2); camera(A(.98,-3.35,1.62)+m,A(-.35,14,4.9+.5*sm(.4,1.1,t))+m*2,24,.015); return []
PA,PB=A(0,1.0,1.45),A(-.15,19.5,3.7)
def orbat(p): return PA+(PB-PA)*p, 0.42+1.55*min(1,p*1.25)**.8
class Rip(Shot):
    n=61; trench=2.0; fog=.026; ex=1.9; back=(1200,(0,34,9)); orb=True
    def mk(s):
        s.xs=np.linspace(-6.4,6.4,120); s.ys=np.arange(-10,60,.12); X,Y=np.meshgrid(s.xs,s.ys); s.X,s.Y=X,Y; s.nz=(comp.vnoise(X*.9+30,Y*.9+30,5,5)-.5); s.nz2=(comp.vnoise(X*3+10,Y*3+10,6,5)-.5)
        v=np.stack([X,Y,X*0],-1).reshape(-1,3); n=len(s.xs); i=np.arange((len(s.ys)-1)*n).reshape(-1,n)[:,:-1].ravel(); z=np.zeros(len(v)); s.g=mesh('ground',v,np.stack([i,i+1,i+n+1,i+n],1),asphalt(True),attrs={'cut':z,'hot':z}); mesh('far',[[-6.4,60,0],[6.4,60,0],[6.4,92,0],[-6.4,92,0]],[[0,1,2,3]],asphalt()); mesh('near',[[-6.4,-46,0],[6.4,-46,0],[6.4,-10,0],[-6.4,-10,0]],[[0,1,2,3]],asphalt())
        s.L=point((0,0,2),9000,VI,.6); s.ball=mesh('ball',*ico(4),emit('pb',(.46,.17,1),4)); r=np.random.default_rng(9); K=[rock(40+i,2) for i in range(6)]; s.rk=[]; F=[];o=0
        for i in range(1500):
            v,f=K[i%6]; sz=.03+.34*r.random()**4; p=r.uniform(.0,1.0); c,R=orbat(p); a=r.choice([-1,1]); s.rk.append((v*sz,p,A(a*r.uniform(.2,1)*R,c[1]+r.normal()*.4,.1),A(a*r.uniform(1,6.5),r.uniform(1,9),r.uniform(2,12))*(1.15-sz*.6),r.normal(size=3)*7,sz)); F.append(f+o); o+=len(v)
        s.rm=mesh('chunks',np.concatenate([q[0] for q in s.rk]),np.concatenate(F),concrete('ch',(.10,.095,.09)),False); s.ember=None
    def prog(s,t): return float(np.interp(t,[0,.12,.9,1.6,2.55],[.0,.02,.30,.62,.985]))
    def tear(s,p,t,pf):
        c,R=orbat(p); Y=s.Y; age=np.zeros_like(Y); pp=np.clip((Y-PA[1])/(PB[1]-PA[1]),0,1.2); W=(.42+1.55*np.minimum(1,pp*1.25)**.8)*1.02+.25*s.nz*2; on=(sm(c[1]+.9,c[1]-1.2,Y) if False else np.clip((c[1]+.7-Y)/1.6,0,1))*(Y>.9+s.nz*.8)
        x=np.abs(s.X+s.nz*.5)/W; bowl=-np.clip(1-x**2.2,0,1)*(.42*W+.35*s.nz2+.18); lip=np.exp(-((x-1.12)/.17)**2)*(.34+.8*s.nz2+.4*s.nz)*W*.62; Z=on*(bowl+np.maximum(lip,-.05)); cut=on*np.clip((1.22-x)/.2+s.nz2*1.4,0,1); te=np.interp(Y,[orbat(q)[0][1] for q in np.linspace(0,1,40)],[pf(q) for q in np.linspace(0,1,40)]); hot=on*np.clip(1.15-x,0,1)*np.exp(-np.clip(t-te,0,9)*1.25)
        m=s.g.data; m.vertices.foreach_set('co',np.stack([s.X,Y,Z],-1).astype('f4').ravel()); m.attributes['cut'].data.foreach_set('value',cut.astype('f4').ravel()); m.attributes['hot'].data.foreach_set('value',hot.astype('f4').ravel()); m.update(); V=[]
        for v,q,x0,ve,w,sz in s.rk:
            a=t-pf(q)
            if a<=0: V.append(v*0+A(0,0,-3)); continue
            g=9.8; h=x0+ve*a-A(0,0,.5*g*a*a); 
            if h[2]<sz*.4: ta=(ve[2]+np.sqrt(ve[2]**2+2*g*(x0[2]-sz*.4+.01)))/g; h=x0+ve*ta-A(0,0,.5*g*ta*ta); a=ta
            V.append(v@Rt.from_rotvec(w*a).as_matrix().T+h)
        s.rm.data.vertices.foreach_set('co',np.concatenate(V).astype('f4').ravel()); s.rm.data.update()
    def light(s,p,vis=1): c,R=orbat(p); s.L.location=c; s.L.data.energy=(2600+9000*p)*vis; s.L.data.shadow_soft_size=R*.8; s.ball.location=c; s.ball.scale=(R*.80*max(vis,.001),)*3; return c,R
    def frame(s,f):
        t=f/FP; p=s.prog(t); ip=lambda q: float(np.interp(q,[.0,.02,.30,.62,.985,1],[0,.12,.9,1.6,2.55,2.6])); s.tear(p,t,ip); c,R=s.light(p)
        d=sm(1.4,2.5,t); y=30-7*sm(.9,2.55,t); w=np.sin(t*15); s.curse.pose((0,y,-1.6),0,{'pelvis':(44,0,0),'chest':(16,0,5*w),'neck':(-26,0,0),'head':(-40,0,4*w),'jaw':(34,0,0)},.95,{'aL':((2.9,y-5.6-w,.75+max(0,w)*.8),(1,.5,.6),(0,-.6,-.8),(0,-.8,.6)),'aR':((-2.9,y-5.6+w,.75+max(0,-w)*.8),(-1,.5,.6),(0,-.6,-.8),(0,-.8,.6)),'lL':((1.3,y+1+w,.62),(.4,-1,.4),(0,-1,-.3),(0,-.3,1)),'lR':((-1.3,y+1-w,.62),(-.4,-1,.4),(0,-1,-.3),(0,-.3,1))})
        if t<.92: m=hand(t,.03+.05*np.exp(-t*3),3); camera(A(1.15,-3.1,1.25)+m,A(-.3,14,2.6)+m*3,24,.02)
        else: u=t-.92; m=hand(t,.05,4)+hand(t*3,.05*np.exp(-abs(u-.35)*4),6); cy=c[1]; camera(A(4.9,5.6+2.5*u,.62)+m,A(-.2+.2*u,max(cy,6.5)*1.0+.2+1.6*u,1.7+.5*u)+m,23,-.05)
        return [(c,VI,.42+.75*p)]
class Hit(Rip):
    n=56; fog=.024; ex=1.9; back=(1500,(-3,40,10))
    def frame(s,f):
        t=f/FP; TH=.16; go=t-TH; s.tear(1.0,2.6+t,lambda q: 2.6*q); c0=A(-.15,19.5,3.7); hy=22.6; c=A(-.15,19.0+min(t,TH)/TH*2.0+max(0,go)*34,3.75+max(0,go)*5); R=2.0; vis=1.0 if go<.5 else max(0,1-(go-.5)*4); s.L.location=c if go<.1 else A(0,hy+2.6+go*4,4.5); s.L.data.energy=13000*(1 if go<.1 else max(.10,np.exp(-go*1.9))); s.ball.location=c; s.ball.scale=(R*.8*max(vis,.001),)*3
        k=sm(0,.35,go); q=np.sin(t*50)*.8*(go>0)*np.exp(-go*2); hole=1.72*np.clip(go/.07,0,1)**.6 if go>0 else 0; er=max(0,go-.75)
        def ero(P):
            if hole<=0: return np.full(len(P),9.)
            ax=np.sqrt((P[:,0]+.15)**2+(P[:,2]-3.95-(P[:,1]-21)*.16)**2)-hole; return np.minimum(ax,9)-er*2.9*(1+.12*np.sin(P[:,2]*2))+.12*(er==0)
        s.curse.pose((0,hy+.8*k,-1.6-.25*sm(.8,2,go)),0,{'pelvis':(44-16*k,0,0),'chest':(16-14*k+q,0,5*k),'neck':(-26-8*k,0,0),'head':(-40-22*k+q,0,-9*k),'jaw':(34+14*k,0,0)},.95,{'aL':(mixv((2.9,hy-5.6,.9),(5.2,hy-3.4,5.6),k),(1,.5,.6),mixv((0,-.6,-.8),(.6,-.6,.5),k),(0,-.8,.6)),'aR':(mixv((-2.9,hy-5.6,.9),(-5.0,hy-2.8,6.4),k),(-1,.5,.6),mixv((0,-.6,-.8),(-.6,-.5,.7),k),(0,-.8,.6)),'lL':((1.4,hy+1.4,.62),(.4,-1,.4),(0,-1,-.3),(0,-.3,1)),'lR':((-1.4,hy+1.0,.62),(-.4,-1,.4),(0,-1,-.3),(0,-.3,1))},ero=ero)
        m=hand(t,.03,8)+hand(t*4,.22*np.exp(-max(0,go)*5)*(go>0),9); camera(A(3.1-.25*t,8.2+.5*sm(0,.4,go),1.25+.1*t)+m,A(-.35,22,4.5+.25*t)+m,28,.04); s.orbinfo=(c,R,vis); return [(s.L.location[:],VI,(1.0 if go<.1 else 1.1*max(.06,np.exp(-go*1.8))))]
class After(Rip):
    n=1; fog=.026; ex=2.3; orb=False; back=(1500,(0,40,9))
    def frame(s,f):
        s.tear(1.0,3.9,lambda q: 2.6*q); s.L.data.energy=0; s.ball.hide_render=True; [setattr(o,'hide_render',True) for o in list(s.curse.o.values())+[e[0] for e in s.curse.eo]]; camera(A(.95,-3.3,1.6),A(-.35,14,3.9),24,.01); return []
class Plate(Shot):
    n=4; fog=.02; ex=1.0
    def mk(s): ground(); s.p=[point(A(.62,.55,1.45),420,(.05,.22,1),.12),point(A(-.62,.55,1.45),420,(1,.035,.05),.12),point(A(0,.6,1.45),1500,VI,.2)]
    def frame(s,f):
        for i,l in enumerate(s.p): l.hide_render=(i!=f-1)
        [setattr(o,'hide_render',f!=0) for o in bpy.data.objects if o.name.startswith('sun') or o.name=='p' and o is s.bk]; s.bk.hide_render=f!=0; bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value=.05 if f==0 else 0
        [setattr(o,'hide_render',True) for o in list(s.curse.o.values())+[e[0] for e in s.curse.eo]]; camera(A(0,3.6,1.5),A(0,0,1.62),35); return []
SH=dict(roar=Roar,lunge=Lunge,rip=Rip,hit=Hit,after=After,plate=Plate)
if __name__=='__main__':
    name=sys.argv[1]; w,h,spp=[int(q) for q in sys.argv[2].split('x')]; fr=sys.argv[3]; out=sys.argv[4]; os.makedirs(out,exist_ok=True); reset(w,h,spp); s=SH[name]().setup(); n=s.n; L=range(n) if fr=='all' else [int(q) for q in fr.split(',')] if ',' in fr or fr.isdigit() else range(*[int(q) for q in fr.split(':')]); t0=time.time()
    for f in L:
        dst=f'{out}/{name}_{f:03d}'
        if os.path.exists(dst+'.png') and fr=='all': continue
        li=s.frame(f); bpy.context.view_layer.update(); M=np.array(bpy.context.scene.camera.matrix_world); mm=bpy.context.scene.camera.data.lens; exr(dst+'.exr'); im=read(dst+'.exr')
        if name=='plate': np.savez_compressed(dst+'.npz',r=im[0].astype('f2'),z=im[1],cam=M,mm=mm); comp.save(dst+'.png',comp.tone(im[0][...,:3]*im[0][...,3:4],2)); os.remove(dst+'.exr'); continue
        comp.save(dst+'.png',comp.grade(im,M,mm,f/FP,s.fog,lights=li,ex=s.ex,seed=f)); os.remove(dst+'.exr')
        if s.orb:
            c,R=(s.orbinfo[0],s.orbinfo[1]) if name=='hit' else orbat(s.prog(f/FP)); v=np.linalg.inv(M)@np.append(np.array(c),1); json.dump({'x':float(.5+v[0]/-v[2]*mm/36),'y':float(.5-v[1]/-v[2]*mm/36*w/h),'r':float(R/-v[2]*mm/36*w/h),'d':float(-v[2]),'v':float(s.orbinfo[2]) if name=='hit' else 1.0},open(dst+'.json','w'))
        if name=='after': np.savez_compressed(dst+'.npz',z=im[1])
        print(name,f,round((time.time()-t0)),flush=True)
