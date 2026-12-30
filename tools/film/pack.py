import sys,json,os,glob,subprocess; import numpy as np, comp
from PIL import Image
OUT='../../film'; os.makedirs(OUT,exist_ok=True)
def plates():
    own=np.min([np.load(f'fin/plate_{i:03d}.npz')['r'][...,:3].astype('f4') for i in (1,2,3)],axis=0)
    for i,(n,g) in enumerate([('moon',2.3),('blue',1.0),('red',1.0),('purple',1.0)]):
        q=np.load(f'fin/plate_{i:03d}.npz'); r=q['r'].astype('f4'); r[...,:3]=np.maximum(r[...,:3]-own,0) if i else r[...,:3]; z=q['z']; M=q['cam']; mm=float(q['mm']); h,w=z.shape; al=np.clip(r[...,3:4],0,1); d,L=comp.rays(M,mm,h,w); dist=np.where(al[...,0]>.02,np.minimum(z,400)*L,400)
        c=np.where(al>.02,r[...,:3]/np.maximum(al,.02),0)*g; nn=comp.vnoise(d[...,0]*3+dist*.02+9,d[...,2]*5+4,21,5); od=dist*.016*(.5+.9*nn)*np.exp(-np.clip(d[...,2],0,1)*2.2); f=(1-np.exp(-od))[...,None]
        if i==0: bg=comp.sky(d*np.array([1,-1,1]),0,moon=.0)*1.3; F=np.array([.030,.041,.062]); c=c*(1-f)+F*f; bg=bg*.6+F*.55; c=c*al+bg*(1-al)
        else:
            c=np.minimum(c,6)*(1-f)*al; o=M[:3,3]; p=np.array([(.62,.55,1.45),(-.62,.55,1.45),(0,.6,1.45)][i-1]); col=np.array([(.03,.12,1),(1,.02,.035),(.32,.07,1)][i-1]); q0=p-o; b=np.clip((d*q0).sum(-1),0,dist); dd=np.linalg.norm(q0-d*b[...,None],axis=-1); c=c+col*(.055/(dd*dd+.5))[...,None]*(.6+.8*nn[...,None])
        if i==0: k=c.max(-1,keepdims=True); c=c*np.where(k>.10,(.10+(k-.10)*.22)/np.maximum(k,1e-6),1)
        c=comp.bloom(c,1.2,.35); Image.fromarray((np.sqrt(np.clip(c/2.5,0,1))*255+.5).astype('u1')).save(f'{OUT}/plate-{n}.jpg',quality=90,subsampling=0); print(n,np.percentile(c,[50,99]))
def stills():
    for a,b in (('fin/after_000.png','after'),('fin_t/lunge_015.png','title')):
        if os.path.exists(a): Image.open(a).convert('RGB').save(f'{OUT}/{b}.jpg',quality=90,subsampling=0)
def films():
    D=json.load(open('tips.json'))
    for n in (os.environ.get('ONLY') or 'roar lunge rip hit').split():
        k=len(glob.glob(f'fin/{n}_*.png'))
        if not k: continue
        subprocess.run(['ffmpeg','-y','-v','error','-framerate','24','-i',f'fin/{n}_%03d.png','-vf',('minterpolate=fps=120:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none,tmix=frames=3:weights=1 1 1,fps=24:round=near,')+'scale=1280:720:flags=lanczos,unsharp=5:5:0.45'+(",curves=all='0/0 0.18/0.035 0.42/0.22 0.70/0.62 1/1',eq=saturation=0.92,vignette=angle=0.62:x0=w*0.44:y0=h*0.42" if n=='roar' else ''),'-c:v','libx264','-preset','slow','-crf','19','-g','6','-pix_fmt','yuv420p','-movflags','+faststart','-map_metadata','-1','-an',f'{OUT}/{n}.mp4'],check=True)
        if n in('rip','hit'): D[n]=[{a:round(b,4) for a,b in json.load(open(f)).items()} for f in sorted(glob.glob(f'fin/{n}_*.json'))] if k>50 else [{'x':.45,'y':.55,'r':.12,'d':9,'v':1}]*61
        print(n,k,os.path.getsize(f'{OUT}/{n}.mp4')//1000,'kB')
    json.dump(D,open(f'{OUT}/film.json','w'),separators=(',',':'))
for a in sys.argv[1:]: globals()[a]()
