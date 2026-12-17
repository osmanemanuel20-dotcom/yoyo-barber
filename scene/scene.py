"""Camera lui Yoyo: perete cu statui, inel de lumină, neon „yoyo”, scaun în spot."""
import bpy, math, mathutils, sys, os

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.environ.get('ASSETS', os.path.join(HERE, 'assets'))   # igea.obj, bimba.obj, GreatVibes.ttf

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MODE = args[0] if args else 'mobile'          # mobile | desktop
SAMPLES = int(args[1]) if len(args) > 1 else 64
OUT = args[2] if len(args) > 2 else os.path.join(HERE, f'still_{MODE}.png')
FRAME = int(args[3]) if len(args) > 3 else 1
ANIM = len(args) > 4 and args[4] == 'anim'

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
col = sc.collection

def link(o):
    col.objects.link(o)
    return o

# ---------------- materiale ----------------
def mat(name, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    for k, v in kw.items():
        b.inputs[k].default_value = v
    return m

def emission(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (*color, 1)
    e.inputs['Strength'].default_value = strength
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(e.outputs[0], o.inputs[0])
    return m

def marble():
    m = bpy.data.materials.new('Marble')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.32
    b.inputs['Subsurface Weight'].default_value = 0.35
    b.inputs['Subsurface Radius'].default_value = (0.02, 0.015, 0.01)
    b.inputs['Subsurface Scale'].default_value = 0.05
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 7
    n.inputs['Detail'].default_value = 12
    n.inputs['Distortion'].default_value = 3.5
    w = nt.nodes.new('ShaderNodeTexWave')
    w.inputs['Scale'].default_value = 2.2
    w.inputs['Distortion'].default_value = 14
    w.inputs['Detail'].default_value = 8
    nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    nt.links.new(n.outputs['Color'], w.inputs['Vector'])
    r = nt.nodes.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position = 0.0
    r.color_ramp.elements[0].color = (0.55, 0.53, 0.5, 1)
    r.color_ramp.elements[1].position = 0.12
    r.color_ramp.elements[1].color = (0.93, 0.91, 0.87, 1)
    nt.links.new(w.outputs['Fac'], r.inputs['Fac'])
    nt.links.new(r.outputs['Color'], b.inputs['Base Color'])
    return m

def plaster(name, color, scale=60, bump=0.25, rough=0.85):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = 10
    n2 = nt.nodes.new('ShaderNodeTexNoise')
    n2.inputs['Scale'].default_value = 3
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.inputs['A'].default_value = (*color, 1)
    mix.inputs['B'].default_value = tuple(c * 1.6 for c in color) + (1,)
    nt.links.new(n2.outputs['Fac'], mix.inputs['Factor'])
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    nt.links.new(n.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def floor_mat():
    m = bpy.data.materials.new('Floor')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.012, 0.011, 0.013, 1)
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 4
    n.inputs['Detail'].default_value = 6
    r = nt.nodes.new('ShaderNodeMapRange')
    r.inputs['To Min'].default_value = 0.06
    r.inputs['To Max'].default_value = 0.22
    nt.links.new(n.outputs['Fac'], r.inputs['Value'])
    nt.links.new(r.outputs['Result'], b.inputs['Roughness'])
    return m

LEATHER = mat('Leather', **{'Base Color': (0.012, 0.011, 0.014, 1), 'Roughness': 0.42, 'Coat Weight': 0.25, 'Coat Roughness': 0.3})
CHROME = mat('Chrome', **{'Base Color': (0.9, 0.9, 0.93, 1), 'Metallic': 1.0, 'Roughness': 0.07})
BLACKMETAL = mat('BlackMetal', **{'Base Color': (0.02, 0.02, 0.022, 1), 'Metallic': 1.0, 'Roughness': 0.3})
MARBLE = marble()
WALL = plaster('Wall', (0.016, 0.015, 0.017), scale=45, bump=0.35)
PLINTH = plaster('Plinth', (0.008, 0.008, 0.009), scale=30, bump=0.1, rough=0.35)
FLOOR = floor_mat()
RING = emission('Ring', (0.95, 0.6, 1.0), 10)
NEON = emission('Neon', (1.0, 0.08, 0.55), 9)
NEON_CORE = emission('NeonCore', (1.0, 0.6, 0.85), 14)

def cube(name, size, loc, m, bevel=0.0, seg=4, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        bm = o.modifiers.new('bev', 'BEVEL')
        bm.width = bevel
        bm.segments = seg
        bm.limit_method = 'NONE'
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o

def cyl(name, r, h, loc, m, verts=64, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, vertices=verts, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if bevel:
        bm = o.modifiers.new('bev', 'BEVEL')
        bm.width = bevel
        bm.segments = 3
        bm.limit_method = 'ANGLE'
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o

# ---------------- camera (încăperea) ----------------
W, D, H = 5.4, 6.0, 3.4         # lățime, adâncime, înălțime
BACK = 2.6
def plane(name, size, loc, rot, m):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = (*size, 1)
    o.data.materials.append(m)
    return o

plane('Floor', (W, D + 4), (0, BACK - D / 2, 0), (0, 0, 0), FLOOR)
plane('Ceiling', (W, D + 4), (0, BACK - D / 2, H), (math.pi, 0, 0), WALL)
plane('Back', (W, H), (0, BACK, H / 2), (math.pi / 2, 0, 0), WALL)
plane('Left', (D + 4, H), (-W / 2, BACK - D / 2, H / 2), (math.pi / 2, 0, math.pi / 2), WALL)
plane('Right', (D + 4, H), (W / 2, BACK - D / 2, H / 2), (math.pi / 2, 0, -math.pi / 2), WALL)
# plintă
cube('Baseboard', (W, 0.03, 0.12), (0, BACK - 0.015, 0.06), BLACKMETAL)

# ---------------- statui ----------------
def statue(path, loc, height, rot_z, plinth_h):
    before = set(bpy.data.objects)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.wm.obj_import(filepath=path)
    o = [x for x in bpy.data.objects if x not in before][0]
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    # rotația din import + centrare + scalare direct pe mesh
    o.data.transform(o.matrix_basis)
    o.matrix_basis = mathutils.Matrix.Identity(4)
    xs = [v.co for v in o.data.vertices]
    mn = mathutils.Vector([min(v[i] for v in xs) for i in range(3)])
    mx = mathutils.Vector([max(v[i] for v in xs) for i in range(3)])
    s = height / (mx.z - mn.z)
    o.data.transform(mathutils.Matrix.Scale(s, 4) @ mathutils.Matrix.Translation(-(mn + mx) / 2))
    o.data.update()
    o.location = (loc[0], loc[1], plinth_h + height / 2)
    o.rotation_euler = (0, 0, math.radians(rot_z))
    o.data.materials.clear()
    o.data.materials.append(MARBLE)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth()
    # soclu
    cube('Plinth', (0.42, 0.42, plinth_h), (loc[0], loc[1], plinth_h / 2), PLINTH, bevel=0.01)
    cube('PlinthCap', (0.48, 0.48, 0.04), (loc[0], loc[1], plinth_h - 0.02), PLINTH, bevel=0.008)
    return o

SX = 1.2
igea = statue(os.path.join(ASSETS, 'igea.obj'), (-SX, 1.8), 0.62, 24, 1.05)
cyl('IgeaStand', 0.06, 0.14, (-SX, 1.8, 1.12), MARBLE)
igea.location.z += 0.12
bimba = statue(os.path.join(ASSETS, 'bimba.obj'), (SX, 1.8), 0.68, -24, 1.05)
print('BIMBA', bimba.name, tuple(bimba.dimensions), tuple(bimba.location))
print('IGEA', igea.name, tuple(igea.dimensions), tuple(igea.location))

# ---------------- inel de lumină + neon ----------------
RING_Z = 2.22
bpy.ops.mesh.primitive_torus_add(major_radius=0.86, minor_radius=0.03, major_segments=128, minor_segments=24,
                                 location=(0, BACK - 0.12, RING_Z), rotation=(math.pi / 2, 0, 0))
ring = bpy.context.active_object
ring.data.materials.append(RING)
bpy.ops.object.shade_smooth()
# carcasa inelului
bpy.ops.mesh.primitive_torus_add(major_radius=0.86, minor_radius=0.048, major_segments=128, minor_segments=16,
                                 location=(0, BACK - 0.07, RING_Z), rotation=(math.pi / 2, 0, 0))
bpy.context.active_object.data.materials.append(BLACKMETAL)
cyl('RingArm', 0.015, 0.05, (0, BACK - 0.03, RING_Z - 0.88), BLACKMETAL, rot=(math.pi / 2, 0, 0))

bpy.ops.object.text_add(location=(0, BACK - 0.06, RING_Z + 0.04), rotation=(math.pi / 2, 0, 0))
txt = bpy.context.active_object
txt.data.body = 'yoyo'
txt.data.font = bpy.data.fonts.load(os.path.join(ASSETS, 'GreatVibes.ttf'))
txt.data.size = 0.78
txt.data.align_x = 'CENTER'
txt.data.align_y = 'CENTER'
txt.data.extrude = 0.004
txt.data.bevel_depth = 0.006
txt.data.materials.append(NEON)
# tub interior mai alb (miezul neonului)
txt2 = txt.copy()
txt2.data = txt.data.copy()
txt2.data.bevel_depth = 0.0025
txt2.data.materials.clear()
txt2.data.materials.append(NEON_CORE)
txt2.location.y -= 0.004
link(txt2)

# ---------------- scaunul ----------------
chair = bpy.data.objects.new('Chair', None)
link(chair)
parts = []
def cp(o):
    o.parent = chair
    parts.append(o)
    return o

cp(cyl('Base', 0.34, 0.035, (0, 0, 0.0175), CHROME, verts=96, bevel=0.012))
cp(cyl('BaseTop', 0.2, 0.03, (0, 0, 0.05), CHROME, verts=96, bevel=0.01))
cp(cyl('Column', 0.055, 0.36, (0, 0, 0.24), CHROME))
cp(cyl('Collar', 0.085, 0.07, (0, 0, 0.3), CHROME, bevel=0.01))
cp(cyl('Pedal', 0.015, 0.22, (0.12, -0.08, 0.09), CHROME, rot=(0, math.pi / 2.4, 0.5)))
cp(cube('SeatFrame', (0.5, 0.48, 0.05), (0, 0.02, 0.46), CHROME, bevel=0.02))
cp(cube('Seat', (0.56, 0.52, 0.13), (0, 0.0, 0.55), LEATHER, bevel=0.05, seg=6))
cp(cube('Back', (0.54, 0.12, 0.66), (0, 0.27, 0.95), LEATHER, bevel=0.05, seg=6, rot=(math.radians(-8), 0, 0)))
for x in (-0.13, 0, 0.13):   # cusături verticale
    cp(cube('Stitch', (0.008, 0.01, 0.55), (x, 0.2, 0.95), BLACKMETAL, rot=(math.radians(-8), 0, 0)))
cp(cyl('HeadPost', 0.018, 0.2, (0, 0.33, 1.33), CHROME, rot=(math.radians(-8), 0, 0)))
cp(cube('Head', (0.3, 0.09, 0.15), (0, 0.36, 1.45), LEATHER, bevel=0.04, seg=6, rot=(math.radians(-8), 0, 0)))
for sx in (-1, 1):
    cp(cube('Arm', (0.09, 0.46, 0.065), (sx * 0.34, 0.0, 0.76), LEATHER, bevel=0.03, seg=5))
    cp(cube('ArmBar', (0.03, 0.3, 0.025), (sx * 0.34, -0.03, 0.71), CHROME, bevel=0.01))
    cp(cyl('ArmPost', 0.018, 0.2, (sx * 0.34, 0.12, 0.61), CHROME))
cp(cube('Foot', (0.42, 0.16, 0.022), (0, -0.36, 0.2), CHROME, bevel=0.008))
for i in range(5):
    cp(cube('FootRib', (0.4, 0.006, 0.006), (0, -0.42 + i * 0.03, 0.212), BLACKMETAL))
cp(cyl('SeatRoll', 0.07, 0.56, (0, -0.24, 0.53), LEATHER, rot=(0, math.pi / 2, 0), bevel=0.02))
cp(cube('Trim', (0.58, 0.012, 0.012), (0, -0.31, 0.6), CHROME))
cp(cyl('FootPost', 0.015, 0.24, (0, -0.22, 0.29), CHROME, rot=(math.radians(55), 0, 0)))
chair.location = (0, 0.05, 0)

# ---------------- lumini ----------------
def light(name, kind, loc, energy, color=(1, 1, 1), rot=(0, 0, 0), size=0.1, spot=None):
    l = bpy.data.lights.new(name, kind)
    l.energy = energy
    l.color = color
    if kind in ('POINT', 'SPOT'):
        l.shadow_soft_size = size
    if kind == 'AREA':
        l.size = size
    if spot:
        l.spot_size = math.radians(spot)
        l.spot_blend = 0.35
    o = bpy.data.objects.new(name, l)
    if kind == 'AREA':
        o.visible_glossy = False
        o.visible_camera = False
    o.location = loc
    o.rotation_euler = rot
    return link(o)

light('Spot', 'SPOT', (0, -0.25, H - 0.05), 1100, (1, 0.95, 0.92), size=0.05, spot=34)
light('RingGlow', 'AREA', (0, BACK - 0.25, RING_Z), 22, (0.75, 0.3, 1.0), rot=(math.radians(90), 0, 0), size=1.4)
light('NeonGlow', 'POINT', (0, BACK - 0.35, RING_Z - 0.1), 40, (1, 0.15, 0.6), size=0.3)
light('StatueL', 'SPOT', (-SX + 0.3, 0.7, H - 0.1), 110, (1, 0.93, 0.86), size=0.03, spot=22)
light('StatueR', 'SPOT', (SX - 0.3, 0.7, H - 0.1), 110, (1, 0.93, 0.86), size=0.03, spot=22)
for n in ('StatueL', 'StatueR'):
    o = bpy.data.objects[n]
    tgt = igea if n == 'StatueL' else bimba
    d = tgt.location - o.location
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
light('RimL', 'AREA', (-1.6, 0.9, 1.2), 18, (0.65, 0.35, 1.0), rot=(0, math.radians(-70), 0), size=0.6)
light('RimR', 'AREA', (1.6, 0.9, 1.2), 18, (1.0, 0.25, 0.7), rot=(0, math.radians(70), 0), size=0.6)
light('Fill', 'AREA', (0, -3.5, 2.2), 10, (0.7, 0.7, 1.0), rot=(math.radians(70), 0, 0), size=2.5)

# ceață ușoară pentru conul de lumină
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, BACK - D / 2, H / 2))
fog = bpy.context.active_object
fog.scale = (W - 0.02, D + 3.9, H - 0.02)
fm = bpy.data.materials.new('Fog')
fm.use_nodes = True
fm.node_tree.nodes.clear()
vs = fm.node_tree.nodes.new('ShaderNodeVolumePrincipled')
vs.inputs['Density'].default_value = 0.005
vo = fm.node_tree.nodes.new('ShaderNodeOutputMaterial')
fm.node_tree.links.new(vs.outputs[0], vo.inputs['Volume'])
fog.data.materials.append(fm)
if os.environ.get('NOFOG'):
    bpy.data.objects.remove(fog)

sc.world = bpy.data.worlds.new('W')
sc.world.color = (0, 0, 0)

# ---------------- camera foto ----------------
cam_data = bpy.data.cameras.new('Cam')
cam = link(bpy.data.objects.new('Cam', cam_data))
sc.camera = cam
target = bpy.data.objects.new('Target', None)
link(target)
if MODE == 'mobile':
    sc.render.resolution_x, sc.render.resolution_y = 1080, 1920
    cam_data.lens = 24
    cam.location = (0, -2.55, 0.95)
    target.location = (0, 1.5, 1.22)
else:
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    cam_data.lens = 26
    cam.location = (0, -3.4, 1.1)
    target.location = (0, 1.5, 1.12)
tc = cam.constraints.new('TRACK_TO')
tc.target = target
tc.track_axis = 'TRACK_NEGATIVE_Z'
tc.up_axis = 'UP_Y'
cam_data.dof.use_dof = True
cam_data.dof.focus_object = chair
cam_data.dof.aperture_fstop = 4.0

# ---------------- animație ----------------
if ANIM:
    sc.render.fps = 24
    # scaunul se rotește (1–30), camera urcă peste scaun spre neon (16–48)
    chair.rotation_euler = (0, 0, 0)
    chair.keyframe_insert('rotation_euler', frame=1)
    chair.rotation_euler = (0, 0, math.radians(360))
    chair.keyframe_insert('rotation_euler', frame=30)
    cam.keyframe_insert('location', frame=16)
    target.keyframe_insert('location', frame=16)
    cam.location = (0, 1.0, 2.05)
    target.location = (0, BACK, RING_Z + 0.02)
    cam.keyframe_insert('location', frame=48)
    target.keyframe_insert('location', frame=48)
    cam_data.dof.focus_object = None
    cam_data.dof.focus_distance = 2.2
    cam_data.dof.keyframe_insert('focus_distance', frame=16)
    cam_data.dof.focus_distance = 1.55
    cam_data.dof.keyframe_insert('focus_distance', frame=48)
sc.frame_set(FRAME)

# ---------------- randare ----------------
r = sc.render
r.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.03
r.use_persistent_data = True
sc.cycles.max_bounces = 4
sc.cycles.glossy_bounces = 2
sc.cycles.transmission_bounces = 2
sc.cycles.diffuse_bounces = 2

sc.cycles.volume_bounces = 0
sc.cycles.volume_step_rate = 4
sc.view_settings.view_transform = 'AgX'
try:
    sc.view_settings.look = 'AgX - Punchy'
except Exception:
    pass
sc.view_settings.exposure = 0.3
r.resolution_percentage = int(os.environ.get('PCT', '50'))
r.image_settings.file_format = 'PNG'
r.filepath = OUT
if os.environ.get('SAVE_BLEND'):
    bpy.ops.wm.save_as_mainfile(filepath=os.environ['SAVE_BLEND'])
if ANIM:
    sc.frame_start = int(os.environ.get('F0', '1'))
    sc.frame_end = int(os.environ.get('F1', '48'))
    r.filepath = OUT  # prefix, ex. /path/frame_
    bpy.ops.render.render(animation=True)
else:
    bpy.ops.render.render(write_still=True)
print('RENDERED', OUT)
