import bpy, numpy as np, math
from mathutils import Vector
def reset(w=960,h=540,spp=32):
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.03; c.use_denoising=True
    try: c.denoiser='OPENIMAGEDENOISE'
    except Exception as e: print('oidn',e)
    c.max_bounces=5; c.diffuse_bounces=2; c.glossy_bounces=3; c.transmission_bounces=2; c.volume_bounces=0; c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=4
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.use_persistent_data=True; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.world=bpy.data.worlds.new('w'); s.world.use_nodes=True; return s
def mesh(name,v,f,mat=None,smooth=True,attrs={}):
    m=bpy.data.meshes.new(name); f=np.asarray(f); n=f.shape[1]; m.vertices.add(len(v)); m.vertices.foreach_set('co',np.asarray(v,'f4').ravel()); m.loops.add(f.size); m.loops.foreach_set('vertex_index',f.astype('i4').ravel()); m.polygons.add(len(f)); m.polygons.foreach_set('loop_start',np.arange(0,f.size,n,dtype='i4'))
    m.update(calc_edges=True); m.validate()
    if smooth: m.polygons.foreach_set('use_smooth',np.ones(len(m.polygons),bool))
    for k,a in attrs.items():
        t='FLOAT_VECTOR' if a.ndim==2 else 'FLOAT'; x=m.attributes.new(k,t,'POINT'); x.data.foreach_set('vector' if a.ndim==2 else 'value',a.astype('f4').ravel())
    o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o)
    if mat: m.materials.append(mat)
    return o
class N:
    def __init__(s,name):
        s.m=bpy.data.materials.new(name); s.m.use_nodes=True; s.t=s.m.node_tree; s.t.nodes.clear(); s.out=s.t.nodes.new('ShaderNodeOutputMaterial')
    def __call__(s,typ,inp={},**k):
        n=s.t.nodes.new('ShaderNode'+typ)
        for a,b in k.items(): setattr(n,a,b)
        for a,b in inp.items():
            i=n.inputs[a]
            if hasattr(b,'is_output') or isinstance(b,bpy.types.NodeSocket): s.t.links.new(b,i)
            else: i.default_value=b
        return n
    def ramp(s,fac,*st):
        n=s('ValToRGB',{'Fac':fac}); e=n.color_ramp.elements
        while len(e)<len(st): e.new(.5)
        for q,(p,c) in zip(e,st): q.position=p; q.color=(*c,1) if len(c)==3 else c
        return n.outputs['Color']
    def math(s,op,a,b=0,c=0,clamp=False): n=s('Math',operation=op,use_clamp=clamp); [s.t.links.new(v,n.inputs[i]) if isinstance(v,bpy.types.NodeSocket) else setattr(n.inputs[i],'default_value',v) for i,v in enumerate((a,b,c))]; return n.outputs[0]
    def mix(s,f,a,b,mode='MIX'):
        n=s('Mix',data_type='RGBA',blend_type=mode); 
        for i,v in ((0,f),(6,a),(7,b)):
            if isinstance(v,bpy.types.NodeSocket): s.t.links.new(v,n.inputs[i])
            else: n.inputs[i].default_value=v if i==0 else (*v,1)
        return n.outputs[2]
    def done(s,sh): s.t.links.new(sh,s.out.inputs['Surface']); return s.m
def erode(n,sh,p):
    a=n('Attribute',attribute_name='ero').outputs['Fac']; q=n.math('MULTIPLY',n.math('SUBTRACT',n('TexNoise',{'Vector':p,'Scale':4.5,'Detail':8,'Roughness':.7}).outputs[0],.5),1.1); v=n.math('ADD',a,q)
    edge=n.math('POWER',n.math('SUBTRACT',1.0,n.math('DIVIDE',v,.42,clamp=True),clamp=True),2.2); em=n('Emission',{'Color':(.40,.09,1,1),'Strength':n.math('MULTIPLY',edge,26.0)}).outputs[0]
    s=n('AddShader',{0:sh,1:em}).outputs[0]; bf=n('NewGeometry').outputs['Backfacing']; inner=n('AddShader',{0:n('BsdfPrincipled',{'Base Color':(.10,.012,.02,1),'Roughness':.3}).outputs[0],1:n('Emission',{'Color':(.35,.07,.9,1),'Strength':n.math('MULTIPLY',edge,14.0)}).outputs[0]}).outputs[0]; s=n('MixShader',{0:bf,1:s,2:inner}).outputs[0]
    return n.done(n('MixShader',{0:n.math('LESS_THAN',v,0.0),1:s,2:n('BsdfTransparent').outputs[0]}).outputs[0])
def skin(co='rest',pale=0.0):
    n=N('skin'); p=n('Attribute',attribute_name=co).outputs['Vector']; g=n('NewGeometry')
    big=n('TexNoise',{'Vector':p,'Scale':1.3,'Detail':6,'Roughness':.62}).outputs[0]; mid=n('TexNoise',{'Vector':p,'Scale':7,'Detail':8,'Roughness':.65,'Distortion':.6}).outputs[0]; vor=n('TexVoronoi',{'Vector':p,'Scale':26},feature='DISTANCE_TO_EDGE').outputs[0]; fine=n('TexNoise',{'Vector':p,'Scale':60,'Detail':4}).outputs[0]
    vein=n.ramp(n('TexNoise',{'Vector':p,'Scale':3.2,'Detail':3,'Distortion':2.2}).outputs[0],(.47,(0,0,0)),(.5,(1,1,1)),(.53,(0,0,0)))
    cav=n.ramp(g.outputs['Pointiness'],(.42,(0,0,0)),(.5,(.45,)*3),(.6,(1,1,1)))
    c=n.ramp(big,(.3,(.018,.014,.022)),(.5,(.05,.036,.045)),(.7,(.105,.078,.075))); c=n.mix(n.ramp(mid,(.45,(0,0,0)),(.75,(.7,)*3)),c,(.15,.045,.05)); c=n.mix(n.math('MULTIPLY',vein,.5),c,(.03,.008,.03)); c=n.mix(1,c,cav,'OVERLAY'); c=n.mix(n.ramp(g.outputs['Pointiness'],(.54,(0,0,0)),(.66,(.8,)*3)),c,(.42,.36,.30))
    if pale: c=n.mix(pale,c,n.mix(1,n.ramp(big,(.3,(.20,.17,.16)),(.55,(.36,.31,.27)),(.75,(.46,.41,.35))),n.ramp(g.outputs['Pointiness'],(.40,(.05,.02,.02)),(.5,(.62,.55,.5)),(.6,(1,1,1))),'MULTIPLY')); c=n.mix(n.math('MULTIPLY',vein,.35),c,(.10,.04,.06))
    wet=n.ramp(mid,(.35,(.16,)*3),(.62,(.5,)*3)); b1=n('Bump',{'Height':vor,'Strength':.25,'Distance':.012}).outputs[0]; b2=n('Bump',{'Height':mid,'Strength':.5,'Distance':.04,'Normal':b1}).outputs[0]; b3=n('Bump',{'Height':fine,'Strength':.25,'Distance':.008,'Normal':b2}).outputs[0]
    s=n('BsdfPrincipled',{'Base Color':c,'Roughness':wet,'Normal':b3,'Subsurface Weight':.2,'Subsurface Radius':(.12,.04,.03),'Subsurface Scale':.35 if pale else .8,'Coat Weight':.35,'Coat Roughness':.18})
    return erode(n,s.outputs[0],p)
def bone():
    n=N('bone'); g=n('TexCoord').outputs['Object']; a=n('TexNoise',{'Vector':g,'Scale':9,'Detail':6}).outputs[0]; c=n.ramp(a,(.35,(.10,.07,.045)),(.65,(.52,.43,.31))); return erode(n,n('BsdfPrincipled',{'Base Color':c,'Roughness':.28,'Coat Weight':.6,'Coat Roughness':.1,'Subsurface Weight':.2,'Subsurface Radius':(.05,.03,.02)}).outputs[0],g)
def emit(name,col,st):
    n=N(name); return n.done(n('Emission',{'Color':(*col,1),'Strength':st}).outputs[0])
def eyemat():
    n=N('eye'); lw=n('LayerWeight',{'Blend':.5}).outputs['Facing']; c=n.ramp(lw,(0,(1,.75,.45)),(.12,(1.0,.22,.05)),(.35,(.30,.01,.004)),(.6,(.01,.0,.0))); e=n('Emission',{'Color':c,'Strength':6}).outputs[0]; g=n('BsdfPrincipled',{'Base Color':(.02,.01,.01,1),'Roughness':.04,'Coat Weight':1}).outputs[0]; return n.done(n('AddShader',{0:e,1:g}).outputs[0])
def area(loc,to,size,power,col):
    l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=power; l.color=col; o=bpy.data.objects.new('a',l); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o); return o
def camera(loc,to,mm,roll=0,fstop=None,focus=None):
    c=bpy.context.scene.camera
    if c is None: d=bpy.data.cameras.new('c'); c=bpy.data.objects.new('c',d); bpy.context.collection.objects.link(c); bpy.context.scene.camera=c
    c.location=loc; q=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y'); c.rotation_euler=q.to_euler(); 
    if roll: c.rotation_euler.rotate_axis('Z',roll)
    c.data.lens=mm; c.data.sensor_width=36; c.data.clip_end=2000
    if fstop: c.data.dof.use_dof=True; c.data.dof.aperture_fstop=fstop; c.data.dof.focus_distance=focus
    return c
def ico(sub=2):
    import bmesh; b=bmesh.new(); bmesh.ops.create_icosphere(b,subdivisions=sub,radius=1); b.verts.ensure_lookup_table(); v=np.array([x.co for x in b.verts]); f=np.array([[q.index for q in p.verts] for p in b.faces]); b.free(); return v,f
def render(path,samples=None):
    s=bpy.context.scene; s.render.filepath=path; s.render.image_settings.file_format='PNG'
    if samples: s.cycles.samples=samples
    bpy.ops.render.render(write_still=True)
