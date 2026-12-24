"""Bake the three tall candles by the window, on the map that blender/bake.py has laid out. It starts from the exported level,
so every patch of light lands where the game looks for it.
blender -b --python blender/tall.py -- 3072 48"""
import sys, json, time, bpy, numpy as np
sys.path.insert(0, 'blender'); import world
from mathutils import Vector
SIZE, SAMPLES = (int(v) for v in sys.argv[sys.argv.index('--') + 1:][:2])
t0 = time.time(); say = lambda *a: print('##', round(time.time() - t0), *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=str(world.SRC / 'world.glb')); say('level')
world.cycles(SAMPLES); sc = bpy.context.scene; sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
for i in list(bpy.data.images):
    if i.size[0] > 256: i.scale(256, 256)
# Where the flames are: the scan has three small shapes there. They must not stand in their own light.
holder = next(o for o in bpy.data.objects if o.name.startswith('prop:candles')); parts = [o for o in ([holder] if holder.type == 'MESH' else []) + list(holder.children_recursive)]
points = [p.matrix_world @ p.data.vertices[v].co for p in parts for f in p.data.polygons if 'flame' in p.data.materials[f.material_index].name for v in f.vertices]
wicks = []
for q in points:
    near = next((w for w in wicks if (w[0] - q).to_2d().length < .03), None)
    if near: near.append(q)
    else: wicks.append([q])
assert len(wicks) == 3, len(wicks); flames = []
for w in wicks:
    lo, hi = min(q.z for q in w), max(q.z for q in w); mid = sum(((q - w[0]).to_2d() for q in w[1:]), (w[0] - w[0]).to_2d()) / len(w) + w[0].to_2d(); flames.append((mid.x, mid.y, lo, hi)); say('flame', *[round(v, 5) for v in (mid.x, lo, -mid.y, hi)])
for m in bpy.data.materials:
    if 'flame' in m.name:
        m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(t.nodes.new('ShaderNodeBsdfTransparent').outputs[0], out.inputs[0])
    elif m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED': n.inputs['Emission Strength'].default_value = 0
w = bpy.data.worlds.new('dark'); sc.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = 0
for i, (x, y, lo, hi) in enumerate(flames):
    l = bpy.data.lights.new('tall %d' % i, 'POINT'); l.energy = .2; l.color = (1, 1, 1); l.shadow_soft_size = .0045; o = bpy.data.objects.new('tall %d' % i, l); o.location = (x, y, lo + .012); sc.collection.objects.link(o)
objs = [o for o in sc.objects if o.type == 'MESH' and (o.name if ':' in o.name else o.parent.name if o.parent else '').split(':')[0] in ('table', 'prop', 'back', 'room')]; say('things', len(objs))
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.data = o.data.copy(); o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); bakery = bpy.context.view_layer.objects.active; layers = bakery.data.uv_layers; say('maps', [l.name for l in layers]); layers.active = layers[1]
image = bpy.data.images.new('atlas', SIZE, SIZE, float_buffer=True, alpha=False)
for m in {s.material for s in bakery.material_slots if s.material}:
    m.use_nodes = True; n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = image; m.node_tree.nodes.active = n
assert 'FINISHED' in bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True)
px = np.empty(SIZE * SIZE * 4, 'f'); image.pixels.foreach_get(px); light = px.reshape(SIZE, SIZE, 4)[..., :3] @ np.array([.2126, .7152, .0722], 'f')
assert np.isfinite(light).all() and light.max() > .001; np.save(world.SRC / 'raw' / 'tall.npy', light.astype('float16')); say('map, max', light.max())

# ---- six hemispheres at every probe, as in bake.py
grid = json.load(open(world.ROOT / 'public' / 'data' / 'level.json'))['probes']; origin, spacing, (nx, ny, nz) = grid['origin'], grid['spacing'], grid['counts']
axes = [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0)]; cols = 256; rows = (nx * ny * nz * 6 + cols - 1) // cols; verts, faces, uvs = [], [], []; corner = ((0, 0), (1, 0), (1, 1), (0, 1)); quads = []
for a in axes:
    n = Vector(a); u = n.orthogonal().normalized(); v = n.cross(u); quads.append([(n + u * (2 * i - 1) + v * (2 * j - 1)) * .001 for i, j in corner])
for z in range(nz):
    for y in range(ny):
        for x in range(nx):
            p = Vector((origin[0] + x * spacing[0], -(origin[2] + z * spacing[2]), origin[1] + y * spacing[1]))
            for q in quads:
                r, k = divmod(len(faces), cols); f = len(verts); verts += [p + w for w in q]; faces.append((f, f + 1, f + 2, f + 3)); uvs += [((k + i) / cols, (r + j) / rows) for i, j in corner]
me = bpy.data.meshes.new('probes'); me.from_pydata(verts, [], faces); me.uv_layers.new().data.foreach_set('uv', np.asarray(uvs, 'f').ravel()); ob = bpy.data.objects.new('probes', me); sc.collection.objects.link(ob)
white = bpy.data.materials.new('probe'); white.use_nodes = True; me.materials.append(white); shot = bpy.data.images.new('faces', cols * 2, rows * 2, float_buffer=True, alpha=False); n = white.node_tree.nodes.new('ShaderNodeTexImage'); n.image = shot; white.node_tree.nodes.active = n
for ch in ('diffuse', 'glossy', 'transmission', 'shadow', 'volume_scatter'): setattr(ob, 'visible_' + ch, False)
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; sc.cycles.samples = SAMPLES * 4
assert 'FINISHED' in bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True)
px = np.empty(cols * 2 * rows * 2 * 4, 'f'); shot.pixels.foreach_get(px); px = px.reshape(rows, 2, cols, 2, 4)[..., :3].mean(axis=(1, 3)).reshape(-1, 3)[:len(faces)] @ np.array([.2126, .7152, .0722], 'f')
np.save(world.SRC / 'raw' / 'tall-probes.npy', px.reshape(-1, 6)); json.dump([[round(v, 5) for v in (x, lo, -y)] for x, y, lo, hi in flames], open(world.SRC / 'raw' / 'tall.json', 'w')); say('done, probes max', px.max(), 'middle', float(np.median(px)))
