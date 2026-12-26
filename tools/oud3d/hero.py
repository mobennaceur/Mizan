# Pictures for the app itself: a close look at the face for the top of the first page, the whole oud for the entrance, and one tile of the wall. python hero.py which out w h samples
import sys, os, math
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build.py')).read())
which, OUT, RW, RH, SPP = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]); BGC = os.environ.get('BGC', '#0A303A')
def area(name, loc, size, power, col, aim=(0, 0, 0), size_y=None, disk=False):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.color = col; l.size = size
    if size_y: l.shape = 'RECTANGLE'; l.size_y = size_y
    if disk: l.shape = 'DISK'
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(aim)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; return o
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.045, .06, .085, 1); bg.inputs[1].default_value = .5
pm, pb = mat('back', lin(BGC), .62, coat=0, spec=.28); n, l = pm.node_tree.nodes, pm.node_tree.links; tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); ts = .62; mp.inputs['Scale'].default_value = (ts, ts, ts); t = n.new('ShaderNodeTexImage'); t.image = img('girih.png', True); bu = n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .5; bu.inputs['Distance'].default_value = .035; l.new(tc.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], t.inputs['Vector']); l.new(t.outputs['Color'], bu.inputs['Height']); l.new(bu.outputs['Normal'], pb.inputs['Normal'])
mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (*lin(BGC), 1); mx.inputs['B'].default_value = (*[min(1, v*1.6) for v in lin(BGC)], 1); l.new(t.outputs['Color'], mx.inputs['Factor']); l.new(mx.outputs['Result'], pb.inputs['Base Color'])
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -3.4)); bpy.context.object.data.materials.append(pm)
cam = bpy.data.cameras.new('cam'); cam.sensor_width = 36; cam.sensor_fit = 'HORIZONTAL'; cam.shift_y = float(os.environ.get('SHIFT', '0')); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co; sc.view_settings.exposure = float(os.environ.get('EV', '.3')); C = Matrix.Translation(Vector((0, -3.95, .35)))
def pose(turn, tilt, spin, cx, cy): ROOT.matrix_world = Matrix.Translation(Vector((cx, cy, 0))) @ Matrix.Rotation(math.radians(spin), 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'X') @ Matrix.Rotation(math.radians(turn), 4, 'Y') @ C
lights = lambda k=1: (area('key', (-9.5, 7.5, 8.5), 3.6, 2300*k, (1.0, .90, .76)), area('fill', (9, -7, 13), 9, 330*k, (.74, .86, 1.0)), area('rim', (9.5, -8, -1.0), 3.0, 1700*k, (1.0, .84, .66), (1.5, -2, -.8), 9), area('rim2', (-9, 5, -3.0), 3.0, 900*k, (.60, .82, 1.0), (-1, 1, -.9), 9), area('strip', (3.0, 9.5, 8), 1.4, 620*k, (1, .95, .88), (1.6, 1.8, 0), 8))
if which == 'home':
    # close, along the strings, sharp at the rose and soft beyond it
    pose(float(os.environ.get('TURN', '20')), float(os.environ.get('TILT', '16')), float(os.environ.get('SPIN', '-80')), float(os.environ.get('PX', '-1.0')), float(os.environ.get('PY', '.2'))); co.location = (0, 0, 17); cam.lens = float(os.environ.get('LENS', '62')); lights(); h = area('halo', (-1.6, .2, -2.3), 6.5, float(os.environ.get('HALO', '95')), (.42, .86, .95), (-1.6, .2, -9), disk=True); h.data.spread = math.radians(150); cam.dof.use_dof = True; cam.dof.focus_distance = 16.8; cam.dof.aperture_fstop = float(os.environ.get('FSTOP', '.35'))
elif which == 'gate':
    pose(27, 20, -47, float(os.environ.get('PX', '0')), float(os.environ.get('PY', '0'))); co.location = (0, 0, 19.5); cam.lens = float(os.environ.get('LENS', '80')); lights(); h = area('halo', (.3, .2, -2.3), 6.5, 120, (.42, .86, .95), (.3, .2, -9), disk=True); h.data.spread = math.radians(150)
elif which == 'tile':
    # straight on, one light from the side: the tile meets itself on every edge
    for o in list(sc.objects):
        if o.parent == ROOT or o == ROOT or (o.parent and o.parent.parent == ROOT): o.hide_render = True
    co.location = (0.5/ts, 0.5/ts, 10); cam.type = 'ORTHO'; cam.ortho_scale = 1/ts; s_ = bpy.data.lights.new('sun', 'SUN'); s_.energy = float(os.environ.get('SUN', '3.4')); s_.angle = math.radians(12); s_.color = (.86, .96, 1); so = bpy.data.objects.new('sun', s_); sc.collection.objects.link(so); so.rotation_euler = (math.radians(-32), math.radians(-40), 0)
sc.render.engine = 'CYCLES'; cy_ = sc.cycles; cy_.device = 'CPU'; cy_.samples = SPP; cy_.use_denoising = True; cy_.denoiser = 'OPENIMAGEDENOISE'; cy_.max_bounces = 7; cy_.sample_clamp_indirect = 6; cy_.use_adaptive_sampling = True; cy_.adaptive_threshold = .015
sc.render.resolution_x, sc.render.resolution_y = RW, RH; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'; sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
