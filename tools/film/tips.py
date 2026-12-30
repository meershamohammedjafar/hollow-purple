import sys,json; sys.argv=['x']; from anim import *
reset(1024,576,1); s=Lunge(); s.curse=Curse(); s.curse.build(); out=[]
for f in range(24,62):
    s.frame(f); bpy.context.view_layer.update(); M=np.linalg.inv(np.array(bpy.context.scene.camera.matrix_world)); mm=24
    pr=lambda p:(lambda v:[round(float(.5+v[0]/-v[2]*mm/36),4),round(float(.5-v[1]/-v[2]*mm/36*16/9),4),round(float(-v[2]),2)])(M@np.append(p,1))
    q=[]
    for i in range(5): a=S.FG['R'][i]; d=a[3]-a[2]; q.append(pr(s.curse.at(f'f{i}2R',a[3]+d/np.linalg.norm(d)*.45)))
    q.append(pr(s.curse.at('haR',S.J['paR']))); out.append(q)
json.dump({'tips0':24,'tips':out},open('tips.json','w')); print(out[2],out[-1])
