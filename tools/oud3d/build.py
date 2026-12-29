# The oud as a solid, in decimetres: face, roses, bowl, neck, pegbox, pegs, bridge and strings. Rendered with Cycles.
import bpy, bmesh, json, math, os, sys, numpy as np
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from shape import *
U = .1; D = os.getcwd() + '/' # the painted woods and the roses lie where the work is done
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; ROOT = bpy.data.objects.new('oud', None); sc.collection.objects.link(ROOT)
def img(name, data=False): i = bpy.data.images.load(D + name); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return i
def mat(name, color=(.5, .5, .5), rough=.4, metal=0., coat=0., crough=.12, ior=1.5, spec=.5, trans=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = crough; b.inputs['IOR'].default_value = ior; b.inputs['Specular IOR Level'].default_value = spec; b.inputs['Transmission Weight'].default_value = trans; return m, b
def tex(m, b, col=None, rough=None, bump=None, dist=.01, strength=.35):
    n, l = m.node_tree.nodes, m.node_tree.links
    if col: t = n.new('ShaderNodeTexImage'); t.image = img(col); t.interpolation = 'Cubic'; l.new(t.outputs['Color'], b.inputs['Base Color'])
    if rough: t = n.new('ShaderNodeTexImage'); t.image = img(rough, True); l.new(t.outputs['Color'], b.inputs['Roughness'])
    if bump: t = n.new('ShaderNodeTexImage'); t.image = img(bump, True); q = n.new('ShaderNodeBump'); q.inputs['Strength'].default_value = strength; q.inputs['Distance'].default_value = dist; l.new(t.outputs['Color'], q.inputs['Height']); l.new(q.outputs['Normal'], b.inputs['Normal'])
def darkwood(name, a, c, scale=(1.2, 14, 14), rough=.28, coat=.5):
    """Dark wood that runs along its own axis, from noise: ebony, rosewood."""
    m, b = mat(name, a, rough, coat=coat); n, l = m.node_tree.nodes, m.node_tree.links; tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale; ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 2.4; ns.inputs['Detail'].default_value = 9; ns.inputs['Roughness'].default_value = .62; ns.inputs['Distortion'].default_value = .5; r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .34; r.color_ramp.elements[0].color = (*a, 1); r.color_ramp.elements[1].position = .70; r.color_ramp.elements[1].color = (*c, 1); l.new(tc.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], ns.inputs['Vector']); l.new(ns.outputs['Fac'], r.inputs['Fac']); l.new(r.outputs['Color'], b.inputs['Base Color']); return m
lin = lambda h: tuple((int(h[i:i+2], 16)/255.)**2.2 for i in (1, 3, 5))
def add(name, V, F, m, smooth=True, uv=None, parent=ROOT):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F]); me.update(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.parent = parent; me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True]*len(me.polygons))
    if uv is not None:
        L = me.uv_layers.new(name='uv'); idx = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); L.data.foreach_set('uv', np.asarray(uv, float)[idx].ravel())
    return o
def bevel(o, w, seg=3): b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35); return o
def tube(name, P, r, m, res=6, taper=None, parent=ROOT, cyclic=False):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1.; cu.bevel_resolution = res; cu.use_fill_caps = True; s = cu.splines.new('POLY'); s.points.add(len(P)-1); s.use_cyclic_u = cyclic
    for i, p in enumerate(P): s.points[i].co = (*p, 1); s.points[i].radius = r if taper is None else r*taper[i]
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o); o.parent = parent; cu.materials.append(m); s.use_smooth = True; return o
def lathe(name, prof, m, n=40, flat=1.0, parent=ROOT):
    """A turned piece along X; flat: how thin it is in one direction, given for every step or once."""
    V, F = [], []; fl = flat if hasattr(flat, '__len__') else [flat]*len(prof)
    for i, (x, r) in enumerate(prof):
        for k in range(n): a = 2*math.pi*k/n; V.append((x*U, r*math.cos(a)*U, r*fl[i]*math.sin(a)*U))
    for i in range(len(prof)-1):
        for k in range(n): F.append((i*n+k, i*n+(k+1) % n, (i+1)*n+(k+1) % n, (i+1)*n+k))
    F += [tuple(range(n))[::-1], tuple((len(prof)-1)*n+k for k in range(n))]; return add(name, V, F, m, parent=parent)

# ---- materials
face, fb = mat('face', rough=.4, coat=.22, crough=.16); tex(face, fb, 'face_col.png', 'face_rough.png', 'face_bump.png', dist=.004, strength=.5)
bowl, bb = mat('bowl', rough=.26, coat=.8, crough=.05); tex(bowl, bb, 'ribs_col.png', None, 'ribs_bump.png', dist=.003, strength=.4)
ebony = darkwood('ebony', lin('#120C09'), lin('#33201A'), (10, 1.0, 10), .30, .55); pegw = darkwood('pegw', lin('#1B0F0A'), lin('#5A2C18'), (1.2, 9, 9), .2, .9); boxw = darkwood('boxw', lin('#2A150C'), lin('#6B3519'), (9, 1.2, 9), .24, .8); rosew = darkwood('rosew', lin('#5E3216'), lin('#A5672E'), (3, 9, 3), .42, .25)
bone, _ = mat('bone', lin('#EFE3C8'), .3, coat=.4); nyl, _ = mat('nylon', lin('#F3EBDD'), .16, coat=.5, spec=.7); wound, _ = mat('wound', lin('#E9DDC6'), .40, metal=.85); wound2, _ = mat('wound2', lin('#E0A968'), .40, metal=.85); dark, _ = mat('inside', lin('#0A0605'), .9, spec=.1); maple, _ = mat('maple', lin('#DDBB82'), .35, coat=.4)

# ---- the face: a plate with holes, a little arched
def arch(x, y): h = max(1e-3, float(half(min(max(y, .02), LB)))); return .30*max(0., 1-(x/h)**2)*math.sin(math.pi*min(1, max(0, (y+4)/(LB+10))))
cu = bpy.data.curves.new('plate', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = .0
def ring2(P): s = cu.splines.new('POLY'); s.points.add(len(P)-1); s.use_cyclic_u = True; [setattr(s.points[i], 'co', (p[0]*U, p[1]*U, 0, 1)) for i, p in enumerate(P)]
ring2(line(500)); circ = lambda cx, cy, r, n=160: [(cx+r*math.cos(2*math.pi*i/n), cy+r*math.sin(2*math.pi*i/n)) for i in range(n)]
for q in (circ(0, YR, RR), circ(-XS, YS, RS, 100), circ(XS, YS, RS, 100)): ring2(q)
o = bpy.data.objects.new('plate', cu); sc.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
bm = bmesh.new(); bm.from_mesh(me); 
for a in np.arange(-19, 19.1, 1.0): bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(a*U, 0, 0), plane_no=(1, 0, 0))
for a in np.arange(0, 49.1, 1.0): bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, a*U, 0), plane_no=(0, 1, 0))
for v in bm.verts: v.co.z = arch(v.co.x/U, v.co.y/U)*U
bm.faces.ensure_lookup_table()
if bm.faces[0].normal.z < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
bm.normal_update(); e = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:]); low = [v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)]; [setattr(v.co, 'z', v.co.z-.24*U) for v in low]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
V = np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)/U; uvs = np.stack([(V[:, 0]+19.5)/39, (V[:, 1]+.5)/50], 1); [me.uv_layers.remove(l) for l in list(me.uv_layers)]; L = me.uv_layers.new(name='uv'); idx = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); L.data.foreach_set('uv', uvs[idx].ravel()); L.active = True; L.active_render = True; me.materials.clear(); me.materials.append(face); po = bpy.data.objects.new('plate', me); sc.collection.objects.link(po); po.parent = ROOT
# ---- the roses, set a little below the face
R = json.load(open(D+'roses.json'))
def rose(kind, cx, cy, z):
    c = bpy.data.curves.new('rose', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = .10*U; c.bevel_depth = .022*U; c.bevel_resolution = 2; c.materials.append(rosew)
    for p in R[kind]:
        for r in p: s = c.splines.new('POLY'); s.points.add(len(r)-1); s.use_cyclic_u = True; [setattr(s.points[i], 'co', (v[0]*U, v[1]*U, 0, 1)) for i, v in enumerate(r)]
    o = bpy.data.objects.new('rose', c); sc.collection.objects.link(o); o.parent = ROOT; o.location = (cx*U, cy*U, z*U)
rose('big', 0, YR, .30-.36); rose('small', -XS, YS, .21-.33); rose('small', XS, YS, .21-.33)
# ---- the bowl: every rib is nearly flat across, so that the light breaks at their edges
NR = 21; ny, npr = 150, 6; V, F, uv = [], [], []; ya = LB*(1-np.cos(np.linspace(0.02, math.pi, ny)))/2; nph = NR*npr+1
for y in ya:
    h = float(half(min(max(y, .01), LB-1e-3))); dep = h*1.03 if y < 40 else h*(1.03+.02*(y-40)/9)
    for k in range(nph):
        a = math.pi*k/(nph-1); loc = (a % (math.pi/NR))-math.pi/NR/2; loc = loc if k < nph-1 else -math.pi/NR/2; f = math.cos(math.pi/NR/2)/math.cos(loc); f = .72*f/math.cos(math.pi/NR/2)*math.cos(math.pi/NR/2)+.28; V.append((-h*math.cos(a)*f*U, y*U, (-.12-dep*math.sin(a)*f)*U)); uv.append((k/(nph-1), y/LB))
for i in range(ny-1):
    for k in range(nph-1): a = i*nph+k; F.append((a, a+1, a+nph+1, a+nph))
b = add('bowl', V, F, bowl, uv=uv); b.data.polygons.foreach_set('use_smooth', [True]*len(b.data.polygons)); es = b.modifiers.new('e', 'EDGE_SPLIT'); es.split_angle = math.radians(5.5)
inner = add('inner', [(v[0]*.985, v[1], v[2]*.985-.02) for v in V], F, dark)
# ---- the edge between face and bowl
P = line(500, .02); tube('edge', [(x*U, y*U, -.06*U) for x, y in P], .19*U, ebony, 5, cyclic=True); tube('edge2', [(x*U, y*U, -.26*U) for x, y in line(500, -.02)], .09*U, maple, 4, cyclic=True)
# ---- the neck, with its board
def sweep(name, st, m, uvs=False):
    """Skins a list of rings of points, each the same length."""
    V, F, n = [], [], len(st[0]); [V.extend(r) for r in st]
    for i in range(len(st)-1):
        for k in range(n): F.append((i*n+k, i*n+(k+1) % n, (i+1)*n+(k+1) % n, (i+1)*n+k))
    F += [tuple(range(n))[::-1], tuple((len(st)-1)*n+k for k in range(n))]; return add(name, [tuple(np.array(v)*U) for v in V], F, m)
rings = []
for t in np.linspace(0, 1, 24): y = LB-.9+(LN+.9)*t; h = NH+(NN-NH)*t; dp = 3.0+(2.35-3.0)*t; a = np.linspace(0, math.pi, 28); rings.append([(-h*math.cos(q)*(1 if q in (0, math.pi) else 1), y, -.05-dp*math.sin(q)**.86) for q in a])
nk = sweep('neck', rings, boxw)
def plate(name, pts, z0, z1, m, bev=.05): V = [(x*U, y*U, z0*U) for x, y in pts]+[(x*U, y*U, z1*U) for x, y in pts]; n = len(pts); F = [tuple(range(n))[::-1], tuple(range(n, 2*n))]+[(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]; return bevel(add(name, V, F, m, smooth=False), bev*U)
tip = [(NH, LB-.1), (NH*.80, LB-1.2), (NH*.42, LB-2.0), (NH*.16, LB-3.1), (0, LB-4.4), (-NH*.16, LB-3.1), (-NH*.42, LB-2.0), (-NH*.80, LB-1.2), (-NH, LB-.1)]
plate('board', [(-NN, YN), (NN, YN)]+tip, .06, .30, ebony, .06)
for v in (-1, 1): tube('line', [((NH-.16)*v*U, (LB+.1)*U, .30*U), ((NN-.14)*v*U, (YN-.1)*U, .30*U)], .035*U, maple, 3)
# ---- the nut
nut = [(-NN, YN), (NN, YN), (NN, YN+.55), (-NN, YN+.55)]; plate('nut', nut, -.2, .62, bone, .08)
# ---- the pegbox, bent back
ANG, PL = math.radians(47), 20.5; N = 40; path, dirs = [], []; p = np.array([0., YN+.5, -.15]); 
for i in range(N+1): s = i/N; a = -ANG-math.radians(9)*math.sin(math.pi*s*1.05)+math.radians(17)*s**3; d = np.array([0, math.cos(a), math.sin(a)]); path.append(p.copy()); dirs.append(d); p = p+d*PL/N
def frame(s): i = min(N, max(0, s*N)); j = int(min(N-1, i)); f = i-j; P_ = path[j]*(1-f)+path[j+1]*f; d = dirs[j]*(1-f)+dirs[j+1]*f; d = d/np.linalg.norm(d); n = np.array([0, -d[2], d[1]]); return P_, d, n
bw = lambda s: 2.05+(1.22-2.05)*s; bd = lambda s: 3.1+(1.75-3.1)*s; WL = .42
def boxpart(name, f, m, sm=False): return bevel(sweep(name, [f(s) for s in np.linspace(0, 1, 30)], m), .07*U)
at = lambda s, x, z: tuple(frame(s)[0]+frame(s)[2]*z+np.array([x, 0, 0]))
for v in (-1, 1): boxpart('wall', lambda s, v=v: [at(s, v*bw(s), .25), at(s, v*bw(s), .25-bd(s)), at(s, v*(bw(s)-WL), .25-bd(s)), at(s, v*(bw(s)-WL), .25)][::v], boxw)
boxpart('floor', lambda s: [at(s, bw(s)-.05, .25-bd(s)+.45), at(s, bw(s)-.05, .22-bd(s)), at(s, -bw(s)+.05, .22-bd(s)), at(s, -bw(s)+.05, .25-bd(s)+.45)], boxw)
# its end: a small scroll cap
e0, ed, en = frame(1.0); cap = lathe('cap', [(-1.24, .0), (-1.24, .95), (-1.0, 1.08), (1.0, 1.08), (1.24, .95), (1.24, .0)], boxw, 36); cap.location = tuple((e0+ed*.15-en*.62)*U)
for v in (-1, 1): bt = lathe('button', [(0, .55), (.12, .5), (.2, .3), (.22, 0)], bone, 24); bt.location = tuple((e0+ed*.15-en*.62+np.array([v*1.24, 0, 0]))*U); bt.rotation_euler = (0, 0, 0 if v > 0 else math.pi)
# ---- the pegs: turned, with a flat leaf-shaped head and a bead
head = [(0, .0), (0, .40), (1.0, .43), (4.3, .52), (4.45, .74), (4.7, .78), (4.85, .52), (5.05, .44), (5.3, .60), (5.7, 1.02), (6.2, 1.27), (6.75, 1.24), (7.2, .92), (7.5, .50), (7.62, .30), (7.7, .0)]; flat = [1, 1, 1, 1, 1, 1, 1, .95, .70, .50, .44, .44, .50, .7, 1, 1]
pegs = []; rng = np.random.default_rng(5); order = []
for i in range(12):
    v = -1 if i % 2 else 1; s = .085+.072*i; P_, d, n = frame(s); hw_ = bw(s); g = bpy.data.objects.new('peg', None); sc.collection.objects.link(g); g.parent = ROOT; o = lathe('pegbody', head, pegw, 40, flat, parent=g); bd_ = lathe('bead', [(7.6, 0), (7.6, .20), (7.72, .27), (7.88, .24), (7.98, .1), (8.0, 0)], bone, 20, parent=g)
    X = Vector((v, 0, 0)); Y = Vector(tuple(d)); Z = X.cross(Y); M = Matrix((X, Y, Z)).transposed().to_4x4(); tw = Matrix.Rotation(rng.uniform(-.55, .55)+(math.pi/2 if rng.random() < .0 else .35), 4, 'X'); g.matrix_local = Matrix.Translation(Vector(tuple((P_-n*(bd(s)*.40)+np.array([-v*(hw_+.05), 0, 0]))*U))) @ M @ tw @ Matrix.Scale(.86, 4, (1, 0, 0)); order.append((s, v, P_-n*(bd(s)*.40)))
# ---- the bridge
bz = arch(0, YB); H = .95; bl = 5.9; pr = [(-bl-1.0, .18, .0), (-bl-.35, .36, .0), (-bl+.2, .8, .0), (-bl+.9, 1.0, 1)]
brV = []; st = []
for x, hh, _ in pr+[(-x, h_, q) for x, h_, q in pr[::-1]]: hh = hh*H; wd = .62 if abs(x) < bl else .62-.42*(abs(x)-bl); st.append([(x, YB-wd, bz-.08), (x, YB-wd, bz+hh*.55), (x, YB-wd*.55, bz+hh), (x, YB+wd*.72, bz+hh), (x, YB+wd, bz+hh*.8), (x, YB+wd, bz-.08)])
bevel(sweep('bridge', st, ebony), .06*U)
bevel(sweep('bridgeline', [[(x, YB-.22, bz+H-.02), (x, YB+.22, bz+H-.02), (x, YB+.22, bz+H+.035), (x, YB-.22, bz+H+.035)] for x in (-4.9, 4.9)], bone), .02*U)
# ---- the strings: five pairs and one bass alone
cs = [(-4.05, 1)]+[(-2.62+1.66*i, 2) for i in range(5)]; cn = [(-1.55, 1)]+[(-.98+.645*i, 2) for i in range(5)]; rad = [.068, .060, .054, .048, .044, .040]; mt = [wound, wound, wound2, wound2, nyl, nyl]; K = 0; zb = bz+H*.72
for i in range(6):
    for j in range(cs[i][1]):
        dx = 0 if cs[i][1] == 1 else (j-.5); x0, x1 = cs[i][0]+dx*.40, cn[i][0]+dx*.25; r = rad[i]*U*1.18; s, v, Pp = order[[11, 9, 7, 5, 3, 1, 0, 2, 4, 6, 8][K]] if K < 11 else order[10]; K += 1
        tube('string', [(x0*U, (YB+.55)*U, zb*U), (x0*U, (YB+.9)*U, (zb+.03)*U), (x1*U, (YN+.10)*U, .67*U), (x1*U, (YN+.50)*U, .60*U), ((x1*.55-v*.0)*U, Pp[1]*U, (Pp[2]+.42)*U)], r, mt[i], 4)
        lo = [(x0+.11*math.cos(q), YB+.62+.05*math.sin(2*q), zb+.02+.13*math.sin(q)) for q in np.linspace(0, 2*math.pi, 14)]; tube('knot', [tuple(np.array(p_)*U) for p_ in lo], r*.95, mt[i], 3)
        tube('tail', [(x0*U, (YB-.55)*U, zb*U), (x0*U, (YB-.2)*U, (zb+.30)*U), (x0*U, (YB+.45)*U, (zb+.28)*U), (x0*U, (YB+.72)*U, (zb+.02)*U)], r*.95, mt[i], 3)
        tube('wind', [tuple((Pp+np.array([.55*(q/20-.5)*(-v)*1.2, .50*math.cos(q*.9), .50*math.sin(q*.9)]))*U) for q in range(0, 21)], r, mt[i], 3)
# ---- the strap of wood at the tail
