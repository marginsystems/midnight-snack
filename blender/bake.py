"""Bake the kitchen once for every light that can go on or off, and export the level.
The moon and the match stay live in the game, so the moon's direct light is left out.
  night    moon bounce, sky and the door left ajar          colour
  candles  tea lights one, two and three, all their light   one channel each
  fairy    the string of bulbs over the table               colour
Every probe holds the same sources, each on its own, so the game can mix them as fires are lit."""
import sys, json, time, bpy, numpy as np
sys.path.insert(0, 'blender'); import world
from mathutils import Vector
STAGES = [tuple(int(v) for v in a.split(':')) for a in sys.argv[sys.argv.index('--') + 1:]]   # 1024:12 4096:64, a rough one to work with first
SIZE, SAMPLES = STAGES[-1]
OUT = world.ROOT / 'public' / 'data'; OUT.mkdir(parents=True, exist_ok=True)
t0 = time.time(); say = lambda *a: print('##', round(time.time() - t0), *a, flush=True)
anchors = world.build(); world.cycles(SAMPLES); sc = bpy.context.scene
sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
WEIGHT = {'table': 1, 'prop': 1, 'back': .2, 'room': .1}
objs = [o for o in sc.objects if o.type == 'MESH' and o['tag'] in WEIGHT]
def select(items):
    bpy.ops.object.select_all(action='DESELECT')
    for o in items: o.select_set(True)
    bpy.context.view_layer.objects.active = items[0]
for o in objs:
    me = o.data
    if len(me.uv_layers) > 1:
        for l in list(me.uv_layers)[1:]: me.uv_layers.remove(l)
    if me.uv_layers: me.uv_layers[0].name = 'UVMap'
    else: me.uv_layers.new(name='UVMap')
    me.uv_layers.new(name='lm'); me.uv_layers.active = me.uv_layers['lm']
    select([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    me.calc_loop_triangles(); uv = np.empty(len(me.loops) * 2, 'f'); layer = me.uv_layers['lm']; layer.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    tri = np.array([t.loops for t in me.loop_triangles]); a, b, c = uv[tri[:, 0]], uv[tri[:, 1]], uv[tri[:, 2]]
    ua = np.abs((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]).sum() / 2; wa = sum(p.area for p in me.polygons)
    uv *= (wa / max(ua, 1e-9)) ** .5 * WEIGHT[o['tag']]; layer.data.foreach_set('uv', uv.ravel())
select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=1.6 / SIZE, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
cover = 0
for o in objs:
    me = o.data; me.calc_loop_triangles(); uv = np.empty(len(me.loops) * 2, 'f'); me.uv_layers['lm'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); tri = np.array([t.loops for t in me.loop_triangles]); a, b, c = uv[tri[:, 0]], uv[tri[:, 1]], uv[tri[:, 2]]
    mine = np.abs((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]).sum() / 2; cover += mine
    if o['tag'] == 'table': say('table', round(float(mine), 4), 'of the map')
say('packed', len(objs), 'covered', round(float(cover), 3))
# ---- export
for o in objs: o.data.uv_layers.active_index = 0; o.data.uv_layers['UVMap'].active_render = True
for key, name in (('cable', 'cables'), ('drop', 'cables2'), ('cap', 'caps'), ('bulb', 'bulbs')):
    group = [o for o in sc.objects if o.type == 'MESH' and o['tag'] == 'light' and o.name.split('.')[0].split(' ')[0] == key]; select(group); bpy.ops.object.join(); bpy.context.view_layer.objects.active.name = name
for o in sc.objects:
    if o.type == 'MESH': o.name = o['tag'] + ':' + o.name
select([o for o in sc.objects if o.type == 'MESH'])
bpy.ops.export_scene.gltf(filepath=str(world.SRC / 'world.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=False, export_image_format='AUTO', export_extras=False)
say('exported')
# Bounce light needs the colour of things, not their detail.
for i in list(bpy.data.images):
    if i.size[0] > 256 and i.source == 'FILE' and not i.filepath.endswith('.hdr'): i.scale(256, 256)
say('small pictures')

def aim(materials, img):
    made = []
    for m in materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; made.append((m, n))
    return made
copies = []
for o in objs:
    c = o.copy(); c.data = o.data.copy(); sc.collection.objects.link(c); copies.append(c)
select(copies); bpy.ops.object.join(); bakery = bpy.context.view_layer.objects.active; bakery.name = 'bakery'
for o in objs: o.hide_render = True
bakery.data.uv_layers.active = bakery.data.uv_layers['lm']
nodes = aim({s.material for s in bakery.material_slots}, None)
strength = world.principled(bpy.data.materials['bulb']).inputs['Emission Strength']; lit = strength.default_value
background = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[1]; sky = background.default_value
def shine(*on):
    for name in ('moon', 'house', 'tea 0', 'tea 1', 'tea 2'): bpy.data.objects[name].hide_render = name not in on
    strength.default_value = lit if 'bulbs' in on else 0; background.default_value = sky if 'sky' in on else 0
def bake(ob, img, margin, kinds, *on):
    shine(*on); select([ob]); assert 'FINISHED' in bpy.ops.object.bake(type='DIFFUSE', pass_filter=kinds, margin=margin, use_clear=True)
    px = np.empty(img.size[0] * img.size[1] * 4, 'f'); img.pixels.foreach_get(px); say(*on); return px.reshape(img.size[1], img.size[0], 4)[..., :3].copy()
ALL = {'DIRECT', 'INDIRECT'}; W = np.array([.2126, .7152, .0722], 'f')
# Kept as it comes out of the bake. tools/lights.py packs it.
RAW = world.SRC / 'raw'; RAW.mkdir(exist_ok=True)
def store(light, name):
    assert np.isfinite(light).all() and light.max() > .001, name
    np.save(RAW / name, light.astype('float16')); say(name, 'max', light.max())

# ---- six hemispheres at every probe
origin, spacing, counts = (-1.04, .012, -.6), (.08, .08, .08), (27, 12, 16)
axes = [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0)]
nx, ny, nz = counts; cols = 256; rows = (nx * ny * nz * 6 + cols - 1) // cols; verts, faces, uvs = [], [], []
corner = ((0, 0), (1, 0), (1, 1), (0, 1)); quads = []
for a in axes:
    n = Vector(a); u = n.orthogonal().normalized(); v = n.cross(u); quads.append([(n + u * (2 * i - 1) + v * (2 * j - 1)) * .001 for i, j in corner])
for z in range(nz):
    for y in range(ny):
        for x in range(nx):
            p = Vector((origin[0] + x * spacing[0], -(origin[2] + z * spacing[2]), origin[1] + y * spacing[1]))
            for q in quads:
                r, k = divmod(len(faces), cols); f = len(verts); verts += [p + w for w in q]; faces.append((f, f + 1, f + 2, f + 3)); uvs += [((k + i) / cols, (r + j) / rows) for i, j in corner]
me = bpy.data.meshes.new('probes'); me.from_pydata(verts, [], faces); me.uv_layers.new().data.foreach_set('uv', np.asarray(uvs, 'f').ravel())
ob = bpy.data.objects.new('probes', me); sc.collection.objects.link(ob); white = bpy.data.materials.new('probe'); white.use_nodes = True; me.materials.append(white)
for ch in ('diffuse', 'glossy', 'transmission', 'shadow', 'volume_scatter'): setattr(ob, 'visible_' + ch, False)
faces_img = bpy.data.images.new('faces', cols * 2, rows * 2, float_buffer=True, alpha=False); aim([white], faces_img)
for SIZE, SAMPLES in STAGES:
    say('stage', SIZE, SAMPLES); image = bpy.data.images.new('atlas', SIZE, SIZE, float_buffer=True, alpha=False); sc.cycles.samples = SAMPLES
    for m, n in nodes: n.image = image; m.node_tree.nodes.active = n
    store(bake(bakery, image, 6, {'INDIRECT'}, 'moon') + bake(bakery, image, 6, ALL, 'sky', 'house'), 'night')
    store(np.stack([bake(bakery, image, 6, ALL, 'tea %d' % i) @ W for i in range(3)], axis=2), 'candles')
    store(bake(bakery, image, 6, ALL, 'bulbs'), 'fairy')
    bpy.data.images.remove(image)
    sc.cycles.samples = SAMPLES * 4
    shape = lambda px: px.reshape(rows, 2, cols, 2, 3).mean(axis=(1, 3)).reshape(-1, 3)[:len(faces)].reshape(nz, ny, nx, 6, 3)
    night = shape(bake(ob, faces_img, 0, {'INDIRECT'}, 'moon')) + shape(bake(ob, faces_img, 0, ALL, 'sky', 'house'))
    teas = [shape(bake(ob, faces_img, 0, {'INDIRECT'}, 'tea %d' % i)) @ W for i in range(3)]
    fairy = shape(bake(ob, faces_img, 0, ALL, 'bulbs'))
    every = np.concatenate([night, np.stack(teas, axis=-1), fairy], axis=-1)   # z y x face 9
    # Probes buried inside a cake see nothing. Fill them from their neighbours.
    dead = night.max(axis=(3, 4)) < np.percentile(night.max(axis=(3, 4)), 50) * .08; say('buried probes', int(dead.sum()), 'of', dead.size)
    for _ in range(8):
        if not dead.any(): break
        acc = np.zeros_like(every); cnt = np.zeros(dead.shape)
        for ax in range(3):
            for s in (-1, 1):
                ok = np.roll(~dead, s, ax); edge = [slice(None)] * 3; edge[ax] = 0 if s == 1 else -1; ok[tuple(edge)] = False
                acc += np.roll(every, s, ax) * ok[..., None, None]; cnt += ok
        fix = dead & (cnt > 0); every[fix] = acc[fix] / cnt[fix][:, None, None]; dead &= ~fix
    spread = [float(every[..., k:k + 3].max()) for k in (0, 3, 6)]; every = np.sqrt(np.clip(every / np.repeat(spread, 3), 0, 1))
    np.rint(every * 65535).astype('<u2').tofile(OUT / 'probes.bin'); say('probe spreads', spread)
    json.dump({'probes': {'origin': origin, 'spacing': spacing, 'counts': counts, 'spread': spread}, 'atlas': SIZE, 'moon': [world.to_sun.x, world.to_sun.z, -world.to_sun.y], 'moonEnergy': world.MOON_ENERGY,
        'tea': [[x, world.FLAME, -y] for x, y in world.TEA], 'teaPower': .2, 'skyYaw': world.SKY_YAW, 'skyStrength': world.SKY_STRENGTH, 'bulbs': anchors}, open(OUT / 'level.json', 'w'))
say('done')
