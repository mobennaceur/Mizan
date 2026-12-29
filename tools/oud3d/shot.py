# One picture of the oud. python shot.py out.png size samples [turn tilt spin zoom cx cy] ; env BG=plain|night|none
import sys, os, math
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build.py')).read())
A = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]; OUT, SIZE, SPP = A[0], int(A[1]), int(A[2]); turn, tilt, spin, zoom, cx, cy = [float(v) for v in (A[3:9] + ['-24', '-14', '-40', '1.0', '0', '0'][len(A[3:9]):])]; BG = os.environ.get('BG', 'plain')
C = Matrix.Translation(Vector((0, -3.95, .35))); ROOT.matrix_world = Matrix.Translation(Vector((cx, cy, 0))) @ Matrix.Rotation(math.radians(spin), 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'X') @ Matrix.Rotation(math.radians(turn), 4, 'Y') @ C
cam = bpy.data.cameras.new('cam'); cam.lens = 85; cam.sensor_width = 36; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); co.location = (0, 0, 19.5/zoom); sc.camera = co
# the whole instrument, with the same margin on every side
from bpy_extras.object_utils import world_to_camera_view as w2c
if os.environ.get('FIT'):
    sc.render.resolution_x = sc.render.resolution_y = 1000; bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); mar = float(os.environ['FIT'])
    for _ in range(3):
        B = []
        for o in sc.objects:
            if o.type in ('MESH', 'CURVE') and o.name.split('.')[0] in ('plate', 'bowl', 'pegbody', 'bead', 'cap', 'wall', 'neck'):
                ev = o.evaluated_get(dg); me_ = ev.to_mesh(); mw = o.matrix_world; step = max(1, len(me_.vertices)//400); B += [w2c(sc, co, mw @ v.co)[:2] for v in list(me_.vertices)[::step]]; ev.to_mesh_clear()
        B = np.array(B); lo, hi = B.min(0), B.max(0); k = (1-2*mar)/max(hi-lo); c0 = (lo+hi)/2; cam.lens *= k; cam.shift_x = (cam.shift_x + (c0[0]-.5))*k; cam.shift_y = (cam.shift_y + (c0[1]-.5))*k; bpy.context.view_layer.update()
    ox, oy = [float(v) for v in os.environ.get('OFF', '0,0').split(',')]; cam.shift_x -= ox; cam.shift_y -= oy; print('box', lo, hi, 'lens', round(cam.lens, 1))
def area(name, loc, size, power, col, aim=(0, 0, 0), size_y=None):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.color = col; l.size = size; 
    if size_y: l.shape = 'RECTANGLE'; l.size_y = size_y
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(aim)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.045, .06, .085, 1); bg.inputs[1].default_value = .55
KEY = float(os.environ.get('KEY', '2300')); area('key', (-9.5, 7.5, 8.5), 3.6, KEY, (1.0, .90, .76)); area('fill', (9, -7, 13), 9, 330, (.74, .86, 1.0)); area('rim', (9.5, -8, -1.0), 3.0, 1700, (1.0, .84, .66), (1.5, -2, -.8), 9); area('rim2', (-9, 5, -3.0), 3.0, 900, (.60, .82, 1.0), (-1, 1, -.9), 9); area('strip', (3.0, 9.5, 8), 1.4, 620, (1, .95, .88), (1.6, 1.8, 0), 8)
hl = area('halo', (float(os.environ.get('HX', '.3')), .2, -2.3), 4.6, float(os.environ.get('HALO', '190')), (.42, .86, .95), (.3, .2, -9)); hl.visible_camera = False; hl.data.shape = 'DISK'; hl.data.size = 6.5; hl.data.spread = math.radians(150)
BGC = os.environ.get('BGC', '#0E3038')
if BG != 'none':
    pm, pb = mat('back', lin(BGC), .62, coat=0, spec=.28); n, l = pm.node_tree.nodes, pm.node_tree.links; tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); ts = float(os.environ.get('TILE', '.62')); mp.inputs['Scale'].default_value = (ts, ts, ts); mp.inputs['Rotation'].default_value = (0, 0, 0); t = n.new('ShaderNodeTexImage'); t.image = img('girih.png', True); bu = n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = float(os.environ.get('REL', '.5')); bu.inputs['Distance'].default_value = .035; l.new(tc.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], t.inputs['Vector']); l.new(t.outputs['Color'], bu.inputs['Height']); l.new(bu.outputs['Normal'], pb.inputs['Normal'])
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (*lin(BGC), 1); mx.inputs['B'].default_value = (*[min(1, v*float(os.environ.get('LINE', '1.6'))) for v in lin(BGC)], 1); l.new(t.outputs['Color'], mx.inputs['Factor']); l.new(mx.outputs['Result'], pb.inputs['Base Color'])
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, float(os.environ.get('WALL', '-3.4')))); pl = bpy.context.object; pl.data.materials.append(pm)
sc.render.engine = 'CYCLES'; cy_ = sc.cycles; cy_.device = 'CPU'; cy_.samples = SPP; cy_.use_denoising = True; cy_.denoiser = 'OPENIMAGEDENOISE'; cy_.max_bounces = 7; cy_.sample_clamp_indirect = 6; cy_.use_adaptive_sampling = True; cy_.adaptive_threshold = .012
sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.render.film_transparent = BG == 'none'; sc.view_settings.view_transform = os.environ.get('VT', 'AgX'); sc.view_settings.look = os.environ.get('LOOK', 'AgX - Medium High Contrast'); sc.view_settings.exposure = float(os.environ.get('EV', '0')); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA' if BG == 'none' else 'RGB'; 
if os.environ.get('CROP'): x0, y0, x1, y1 = [float(v) for v in os.environ['CROP'].split(',')]; sc.render.use_border = True; sc.render.use_crop_to_border = True; sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = x0, x1, 1-y1, 1-y0
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
