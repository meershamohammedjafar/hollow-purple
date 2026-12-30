import sys; sys.path.insert(0,'.'); from lib import *; import sculpt as S
from scipy.spatial.transform import Rotation as Rt
A=lambda *v: np.array(v,float)
PAR={'pelvis':None,'s1':'pelvis','s2':'s1','chest':'s2','neck':'chest','head':'neck','jaw':'head'}
BONE={'pelvis':('pelvis','s1'),'s1':('s1','s2'),'s2':('s2','chest'),'chest':('chest','neck'),'neck':('neck','head'),'head':('head','face')}
for s in 'LR':
    PAR.update({'ua'+s:'chest','fa'+s:'ua'+s,'ha'+s:'fa'+s,'th'+s:'pelvis','sh'+s:'th'+s,'ft'+s:'sh'+s}); BONE.update({'ua'+s:('sh'+s,'el'+s),'fa'+s:('el'+s,'wr'+s),'ha'+s:('wr'+s,'pa'+s),'th'+s:('hi'+s,'kn'+s),'sh'+s:('kn'+s,'an'+s),'ft'+s:('an'+s,'to'+s)})
    for i in range(5):
        for j in range(3): PAR[f'f{i}{j}'+s]=('ha'+s) if j==0 else f'f{i}{j-1}'+s
PIV={b:S.J[BONE[b][0]] for b in BONE}; SEG={b:(S.J[BONE[b][0]],S.J[BONE[b][1]]) for b in BONE}
for s in 'LR':
    for i in range(5):
        for j in range(3): PIV[f'f{i}{j}'+s]=S.FG[s][i][j]; SEG[f'f{i}{j}'+s]=(S.FG[s][i][j],S.FG[s][i][j+1])
PIV['jaw']=A(0,-1.45,9.42); ORDER=list(PAR)
class Curse:
    def __init__(c,npz='curse.npz'):
        d=np.load(npz); c.parts={}
        rad={'pelvis':.8,'s1':.6,'s2':.9,'chest':1.2,'neck':.6,'head':.5}; names=[b for b in ORDER if b!='jaw']; V=d['bv']; D=np.empty((len(V),len(names)),'f4')
        for k,b in enumerate(names):
            a,e=SEG[b]; v=e-a; t=np.clip((V-a)@v/(v@v),0,1); D[:,k]=np.linalg.norm(V-a-t[:,None]*v,axis=1)/(rad.get(b) or (.11 if b[0]=='f' and b[1].isdigit() else .3))
            if b[-1] in 'LR': D[:,k]+=3*(V[:,0]*(1 if b[-1]=='L' else -1)<-.05)
        W=np.exp(-3.2*(D-D.min(1,keepdims=True))); W[W<.03]=0; W/=W.sum(1,keepdims=True); c.names=names; c.parts['b']=(V,d['bf'],W)
        for k,b in (('h','head'),('j','jaw'),('u','head'),('l','jaw')): c.parts[k]=(d[k+'v'],d[k+'f'],b)
        hv=d['hv']; w=np.clip((hv[:,1]+.95)/.9,0,1)*(hv[:,2]<9.5); c.hneck=w
        c.eyes=[(A(x,y,z),r,'head') for x,y,z,r in S.EYES]+[(A(*p)+A(0,-q*.55,0),q*.75,'chest') for p,q in S.EYEPODS]
    def build(c):
        m,mp,b,e=skin(),skin(pale=.85),bone(),eyemat(); c.o={}
        for k in c.parts: v,f,_=c.parts[k]; c.o[k]=mesh('curse_'+k,v,f,{'b':m,'h':mp,'j':mp}.get(k,b),attrs={'rest':v})
        V,F=ico(3); c.eo=[(mesh('ce',V*r,F,e),p,r,b2) for p,r,b2 in c.eyes]
    def pose(c,root=(0,0,0),yaw=0,rot={},scale=1.0,ik={},ero=None):
        M={}
        for b in ORDER:
            R=Rt.from_euler('xyz',rot.get(b,(0,0,0)),degrees=True).as_matrix(); L=np.eye(4); L[:3,:3]=R; L[:3,3]=PIV[b]-R@PIV[b]+A(*rot.get(b+'_t',(0,0,0))); M[b]=L if PAR[b] is None else M[PAR[b]]@L
        G=np.eye(4); G[:3,:3]=Rt.from_euler('z',yaw,degrees=True).as_matrix()*scale; G[:3,3]=root; Gi=np.linalg.inv(G); un=lambda v: v/(np.linalg.norm(v)+1e-9)
        def frame(d,n): d=un(d); n=un(n-d*(n@d)); return np.stack([d,n,np.cross(d,n)],1)
        def aim(ra,rb,rn,a,b,n): R=frame(b-a,n)@frame(rb-ra,rn).T; L=np.eye(4); L[:3,:3]=R; L[:3,3]=a-R@ra; return L
        for key,(tgt,pole,end,endn) in ik.items():
            leg=key[0]=='l'; q=key[1]; n1,n2,n3=(('th','sh','ft') if leg else ('ua','fa','ha')); r0,r1,r2=PIV[n1+q],PIV[n2+q],PIV[n3+q]; r3=S.J[('to' if leg else 'pa')+q]
            a=(M[PAR[n1+q]]@np.append(r0,1))[:3]; w=(Gi@np.append(tgt,1))[:3]; po=un(Gi[:3,:3]@A(*pole)); l1,l2=np.linalg.norm(r1-r0),np.linalg.norm(r2-r1); v=w-a; D=np.linalg.norm(v); st=max(1,D/((l1+l2)*.995)); l1s,l2s=l1*st,l2*st; ca=np.clip((l1s**2+D*D-l2s**2)/(2*l1s*D),-1,1); dv=un(v); pp=un(po-dv*(po@dv)); e=a+dv*l1s*ca+pp*l1s*np.sqrt(1-ca*ca)
            rn=un((r1-(r0+r2)/2)-un(r2-r0)*((r1-(r0+r2)/2)@un(r2-r0))); M[n1+q]=aim(r0,r1,rn,a,e,pp); M[n2+q]=aim(r1,r2,rn,e,w,pp); M[n3+q]=aim(r2,r3,A(0,-1,0) if not leg else A(0,0,1),w,w+un(Gi[:3,:3]@A(*end)),Gi[:3,:3]@A(*endn))
            for b in ORDER:
                if b.endswith(q) and b[0]=='f' and b[1].isdigit() and not leg:
                    R=Rt.from_euler('xyz',rot.get(b,rot.get('f'+b[2]+q,(0,0,0))),degrees=True).as_matrix(); L=np.eye(4); L[:3,:3]=R; L[:3,3]=PIV[b]-R@PIV[b]; M[b]=M[PAR[b]]@L
        c.M={b:G@M[b] for b in M}
        ap=lambda M,v: v@M[:3,:3].T+M[:3,3]
        for k,(v,f,w) in c.parts.items():
            if k=='b':
                o=np.zeros_like(v,dtype=float)
                for i,b in enumerate(c.names): q=w[:,i]; m=q>0; o[m]+=q[m,None]*ap(c.M[b],v[m])
            elif k=='h': o=ap(c.M['head'],v)*(1-c.hneck[:,None])+ap(c.M['chest'],v)*c.hneck[:,None]
            else: o=ap(c.M[w],v)
            me=c.o[k].data; me.vertices.foreach_set('co',o.astype('f4').ravel())
            if 'ero' not in me.attributes: me.attributes.new('ero','FLOAT','POINT')
            me.attributes['ero'].data.foreach_set('value',(np.full(len(o),9.,'f4') if ero is None else ero(o).astype('f4'))); me.update()
        for o,p,r,b in c.eo: o.location=ap(c.M[b],p[None])[0]; o.hide_render=ero is not None and float(ero(np.array(o.location)[None])[0])<.05; o.rotation_euler=Rt.from_matrix(c.M[b][:3,:3]/scale).as_euler('xyz'); o.scale=(scale,)*3
    def at(c,b,p): return (c.M[b]@np.append(p,1))[:3]
def concrete(name,base,wet=0.0):
    n=N(name); p=n('NewGeometry').outputs['Position']; a=n('TexNoise',{'Vector':p,'Scale':.35,'Detail':8,'Roughness':.65}).outputs[0]; b=n('TexNoise',{'Vector':p,'Scale':5,'Detail':8,'Roughness':.7}).outputs[0]
    st=n('Mapping',{'Vector':p,'Scale':(1.4,1.4,.06)}).outputs[0]; s=n('TexNoise',{'Vector':st,'Scale':2.2,'Detail':6}).outputs[0]; B=np.array(base)
    c=n.ramp(a,(.3,tuple(B*.45)),(.7,tuple(B*1.25))); c=n.mix(n.ramp(s,(.42,(.75,)*3),(.62,(0,0,0))),c,tuple(B*.22)); c=n.mix(.35,c,n.ramp(b,(.3,(.2,)*3),(.7,(.8,)*3)),'OVERLAY')
    bp=n('Bump',{'Height':b,'Strength':.55,'Distance':.05}).outputs[0]; return n.done(n('BsdfPrincipled',{'Base Color':c,'Roughness':n.ramp(b,(.3,(.55,)*3),(.7,(.9,)*3)),'Normal':bp}).outputs[0])
def asphalt(hot=False):
    n=N('asphalt'); p=n('NewGeometry').outputs['Position']; big=n('TexNoise',{'Vector':p,'Scale':.22,'Detail':5,'Roughness':.55}).outputs[0]; g=n('TexNoise',{'Vector':p,'Scale':38,'Detail':4}).outputs[0]; m=n('TexNoise',{'Vector':p,'Scale':2.5,'Detail':8,'Roughness':.7}).outputs[0]
    warp=n('VectorMath',{0:p,1:n('TexNoise',{'Vector':p,'Scale':1.2,'Detail':4}).outputs[1]},operation='ADD').outputs[0]; cr=n('TexVoronoi',{'Vector':warp,'Scale':.42},feature='DISTANCE_TO_EDGE').outputs[0]; crack=n.ramp(cr,(.0,(0,0,0)),(.022,(1,1,1)))
    pud=n.ramp(big,(.50,(0,0,0)),(.56,(1,1,1))); c=n.mix(1,n.ramp(m,(.3,(.018,.019,.022)),(.7,(.052,.052,.055))),crack,'MULTIPLY'); c=n.mix(n.math('MULTIPLY',pud,.75),c,(.006,.007,.009)); r=n.mix(pud,n.ramp(m,(.3,(.42,)*3),(.7,(.75,)*3)),(.035,)*3)
    h=n.math('ADD',n.math('MULTIPLY',g,.25),n.math('MULTIPLY',crack,.8)); h=n.math('MULTIPLY',h,n.math('SUBTRACT',1.0,n.math('MULTIPLY',pud,.96))); b=n('Bump',{'Height':h,'Strength':.7,'Distance':.035}).outputs[0]
    if hot:
        k=n('Attribute',attribute_name='cut').outputs['Fac']; ht=n('Attribute',attribute_name='hot').outputs['Fac']; rk=n('TexNoise',{'Vector':p,'Scale':3.5,'Detail':9,'Roughness':.75}).outputs[0]; c=n.mix(k,c,n.ramp(rk,(.3,(.02,.017,.018)),(.7,(.11,.095,.085)))); r=n.mix(k,r,(.85,)*3); b=n('Bump',{'Height':n.math('ADD',h,n.math('MULTIPLY',n.math('MULTIPLY',rk,k),4.0)),'Strength':.9,'Distance':.09}).outputs[0]; vein=n.ramp(n('TexVoronoi',{'Vector':n('VectorMath',{0:p,1:n('TexNoise',{'Vector':p,'Scale':3.0,'Detail':8,'Roughness':.75}).outputs[1]},operation='ADD').outputs[0],'Scale':1.5},feature='DISTANCE_TO_EDGE').outputs[0],(0,(1,1,1)),(.05,(0,0,0))); pat=n.ramp(n('TexNoise',{'Vector':p,'Scale':.9,'Detail':6,'Roughness':.7}).outputs[0],(.44,(0,0,0)),(.66,(1,1,1))); e=n.math('MULTIPLY',n.math('MULTIPLY',n.math('POWER',ht,1.6),n.math('ADD',n.math('MULTIPLY',vein,pat),n.math('MULTIPLY',pat,.10))),8.0); return n.done(n('BsdfPrincipled',{'Base Color':c,'Roughness':r,'Normal':b,'Emission Color':(.42,.10,1,1),'Emission Strength':e}).outputs[0])
    return n.done(n('BsdfPrincipled',{'Base Color':c,'Roughness':r,'Normal':b}).outputs[0])
def glass(): n=N('win'); p=n('NewGeometry').outputs['Position']; q=n('TexNoise',{'Vector':p,'Scale':.8}).outputs[0]; return n.done(n('BsdfPrincipled',{'Base Color':(.008,.01,.014,1),'Roughness':n.ramp(q,(.35,(.12,)*3),(.65,(.45,)*3))}).outputs[0])
BOX=np.array([[x,y,z] for x in(-.5,.5) for y in(-.5,.5) for z in(-.5,.5)]); BF=np.array([[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])
class Boxes:
    def __init__(s): s.v=[];s.f=[];s.n=0
    def add(s,c,d,R=None): v=BOX*np.array(d); v=v@R.T if R is not None else v; s.v.append(v+np.array(c)); s.f.append(BF+s.n); s.n+=8
    def make(s,name,mat): return mesh(name,np.concatenate(s.v),np.concatenate(s.f),mat,False) if s.v else None
def tube(pts,r,k=6):
    P=np.array(pts,float); V=[];F=[]
    for i,p in enumerate(P): d=P[min(i+1,len(P)-1)]-P[max(i-1,0)]; d/=np.linalg.norm(d); e=np.cross(d,A(.1,.2,1) if abs(d[2])<.9 else A(1,0,0)); e/=np.linalg.norm(e); g=np.cross(d,e); V+= [p+(e*np.cos(a)+g*np.sin(a))*r for a in np.linspace(0,2*np.pi,k,endpoint=False)]
    for i in range(len(P)-1): F+=[[i*k+j,i*k+(j+1)%k,(i+1)*k+(j+1)%k,(i+1)*k+j] for j in range(k)]
    return np.array(V),np.array(F)
def rock(seed,sub=3):
    v,f=ico(sub); r=np.random.default_rng(seed); v=v.copy()
    for _ in range(9): d=r.normal(size=3); d/=np.linalg.norm(d); t=r.uniform(.12,.5); h=v@d; v-=np.outer(np.clip(h-t,0,None),d)
    v/=np.abs(v).max(); return v*r.uniform([.7,.6,.25],[1.2,1.1,.8]),f
def street(trench=None,seed=3,span=(-46,92)):
    r=np.random.default_rng(seed); mats=[concrete('c%d'%i,b) for i,b in enumerate([(.16,.15,.145),(.11,.115,.125),(.20,.175,.15),(.085,.08,.085)])]; W=glass(); M=[Boxes() for _ in mats]; Wn=Boxes(); lit=[Boxes(),Boxes(),Boxes()]; metal=Boxes(); wires=[]
    for side in (-1,1):
        y=span[0]
        while y<span[1]:
            w=r.uniform(7,13); h=r.uniform(11,30); d=9; x0=side*(8.4+r.uniform(0,.7)); k=r.integers(len(mats)); B=M[k]; cy=y+w/2; fl=r.uniform(3.0,3.5); nf=int(h/fl); h=nf*fl+1.0; tilt=Rt.from_euler('xyz',(r.normal()*1.0,side*abs(r.normal())*1.2,0),degrees=True).as_matrix() if r.random()<.35 else np.eye(3); piv=A(x0+side*d/2,cy,0); ad=lambda b,c,s: b.add(tilt@(np.array(c)-piv)+piv,s,tilt)
            ad(B,(x0+side*d/2,cy,h/2),(d-.5,w-.25,h)); nw=max(2,int(w/r.uniform(1.5,2.6))); gw=(w-.8)/nw; style=r.random()
            for f in range(nf):
                z=f*fl+.55; ad(B,(x0-side*.0,cy,z-.45),(.62,w-.2,.34))
                if style<.4 and f>0: ad(B,(x0-side*.55,cy,z+.12),(1.1,w-.5,.12)); ad(metal,(x0-side*1.05,cy,z+.95),(.05,w-.5,.06)); [ad(metal,(x0-side*1.05,cy-w/2+.35+q*(w-.7)/16,z+.55),(.03,.03,.85)) for q in range(17)]
                for q in range(nw):
                    yy=cy-(w-.8)/2+gw*(q+.5); ad(B,(x0-side*.05,yy-gw/2,z+1.1),(.5,.26,fl))
                    u=r.random(); jr=Rt.from_euler('xyz',r.normal(size=3)*[0,2.2,2.6],degrees=True).as_matrix(); (Wn if u>.045 else lit[0]).add(tilt@(np.array((x0+side*.12,yy,z+1.15))-piv)+piv,(.3,gw*.82,1.75),tilt@jr)
                    if u>.8: ad(metal,(x0-side*.35,yy,z+.25),(.5,.75,.55))
            if r.random()<.75: s=r.integers(1,3); hh=r.uniform(3,7); ad(metal,(x0-side*.95,y+.5,5+hh/2),(1.2,.34,hh+.2)); ad(lit[s] if r.random()<.45 else Wn,(x0-side*.95,y+.5,5+hh/2),(1.06,.38,hh))
            for _ in range(4): ad(metal,(x0+side*r.uniform(1,7),cy+r.uniform(-w/3,w/3),h+r.uniform(.4,1)),(r.uniform(.8,2),r.uniform(.8,2),r.uniform(1,2.4)))
            y+=w+r.uniform(-.1,.5)
    for i,(b,m) in enumerate(zip(M,mats)): b.make('bld%d'%i,m)
    Wn.make('wins',W); 
    for i,(b,(c,s)) in enumerate(zip(lit,[((1,.55,.22),1.5),((.75,.10,.07),.22),((.16,.42,.75),.20)])):
        k=N('lit%d'%i); p=k('NewGeometry').outputs['Position']; a=k('TexNoise',{'Vector':p,'Scale':1.1 if i else 2.5,'Detail':7,'Roughness':.7}).outputs[0]; ln=k('TexWave',{'Vector':p,'Scale':1.3,'Distortion':1.5,'Detail':3},wave_type='BANDS',bands_direction='Z').outputs[1]; m=k.math('MULTIPLY',k.ramp(a,(.42,(.02,)*3),(.62,(1,1,1))),k.math('ADD',k.math('MULTIPLY',ln,.7),.3) if i else 1.0)
        b.make('lit',k.done(k('BsdfPrincipled',{'Base Color':(.05,.05,.055,1),'Roughness':.35,'Emission Color':(*c,1),'Emission Strength':k.math('MULTIPLY',m,s*2.2)}).outputs[0]))
    dark=N('metal'); q=dark('TexNoise',{'Vector':dark('NewGeometry').outputs['Position'],'Scale':4,'Detail':6}).outputs[0]; dark=dark.done(dark('BsdfPrincipled',{'Base Color':dark.ramp(q,(.35,(.03,.03,.034)),(.7,(.10,.055,.035))),'Metallic':.5,'Roughness':.55}).outputs[0]); metal.make('metal',dark)
    tops=[]
    for side in (-1,1):
        pr=None
        for i,y in enumerate(np.arange(span[0],span[1],15)):
            ln=A(side*6.7,y+side*3,0); tp=ln+A(r.normal()*.5,r.normal()*.5,9.2); wires.append(tube([ln,tp],.15,10)); arms=[tp+A(0,0,-.5-.7*k) for k in range(2)]; [wires.append(tube([a-A(1.0,0,0),a+A(1.0,0,0)],.05)) for a in arms]; wires.append(tube([tp+A(.35,0,-2.2),tp+A(.35,0,-3.1)],.27,12))
            if pr is not None:
                for a,b in zip(pr,arms):
                    for o in (-.9,-.3,.35,.9):
                        if r.random()<.12: continue
                        q0,q1=a+A(o,0,.05),b+A(o,0,.05); sag=r.uniform(.5,1.3); wires.append(tube([q0*(1-t)+q1*t-A(0,0,sag*4*t*(1-t)) for t in np.linspace(0,1,14)],.018,4))
            pr=arms
    o=0;V=[];F=[]
    for v,f in wires: V.append(v);F.append(f+o);o+=len(v)
    mesh('wires',np.concatenate(V),np.concatenate(F),dark)
    P=Boxes(); [P.add((s*7.7,(span[0]+span[1])/2,.08),(2.7,span[1]-span[0],.18)) for s in (-1,1)]; P.make('kerb',mats[1])
    V=[];F=[];o=0; K=[rock(i,2) for i in range(7)]
    for i in range(1500):
        v,f=K[i%7]; s=.03+.42*r.random()**5; side=r.choice([-1,1]); x=side*(8.0-abs(r.normal())*1.9) if r.random()<.8 else r.uniform(-7,7); y=r.uniform(*span)
        if trench and abs(x)<trench+.6 and s>.12: continue
        q=Rt.random(random_state=int(r.integers(1<<30))).as_matrix(); V.append(v*s@q.T+A(x,y,s*.35)); F.append(f+o); o+=len(v)
    mesh('rubble',np.concatenate(V),np.concatenate(F),mats[1],False)
def ground(span=(-46,92),fn=None,mat=None,attrs=None):
    ys=np.concatenate([np.arange(span[0],span[1],.16)]); xs=np.linspace(-6.4,6.4,96); X,Y=np.meshgrid(xs,ys); Z=np.zeros_like(X); 
    if fn is not None: Z=fn(X,Y)
    v=np.stack([X,Y,Z],-1).reshape(-1,3); n=len(xs); i=np.arange((len(ys)-1)*n).reshape(-1,n)[:,:-1].ravel(); return mesh('ground',v,np.stack([i,i+1,i+n+1,i+n],1),mat or asphalt(),attrs=attrs or {})
def moonlight(power=3.2,rot=(52,0,196),col=(.60,.74,1.0),amb=.05):
    l=bpy.data.lights.new('sun','SUN'); l.energy=power; l.angle=.03; l.color=col; o=bpy.data.objects.new('sun',l); o.rotation_euler=[math.radians(a) for a in rot]; bpy.context.collection.objects.link(o); w=bpy.context.scene.world.node_tree.nodes['Background']; w.inputs[0].default_value=(.22,.32,.60,1); w.inputs[1].default_value=amb; return o
def point(loc,power,col,r=.3): l=bpy.data.lights.new('p','POINT'); l.energy=power; l.color=col; l.shadow_soft_size=r; l.specular_factor=0.0 if r>2 else 1.0; o=bpy.data.objects.new('p',l); o.location=loc; bpy.context.collection.objects.link(o); return o
def exr(path):
    s=bpy.context.scene; s.view_layers[0].use_pass_z=True; s.render.film_transparent=True; f=s.render.image_settings
    try: f.media_type='MULTI_LAYER_IMAGE'
    except Exception: pass
    f.file_format='OPEN_EXR_MULTILAYER'; f.color_depth='16'; s.render.filepath=path; bpy.ops.render.render(write_still=True)
def read(path):
    import OpenEXR; p=OpenEXR.File(path).parts[0].channels if len(OpenEXR.File(path).parts)==1 else {k:c for q in OpenEXR.File(path).parts for k,c in q.channels.items()}
    C={k:c.pixels for k,c in p.items()}; k=[q for q in C if 'Combined' in q]; z=[q for q in C if q.endswith('Z') or 'Depth' in q]; rgba=C[k[0]] if len(k)==1 else np.stack([C[[q for q in k if q.endswith(c)][0]] for c in 'RGBA'],-1); zz=C[z[0]]; return rgba.astype('f4'),(zz if zz.ndim==2 else zz[...,0]).astype('f4')
