"""Bake the light on the fruit bowl alone, onto a free patch of the map that blender/bake.py has laid out, and export the bowl.
Then `node tools/bowl.mjs` puts it into the packed kitchen and tools/lights.py packs the light. A whole new bake does all this by itself.
blender -b --python blender/bowl.py -- 256"""
import sys, json, time, bpy, numpy as np
sys.path.insert(0, 'blender'); import world
SAMPLES = int(sys.argv[sys.argv.index('--') + 1]); SIZE, X, Y, W, H, EDGE = 3072, 1845, 603, 384, 160, 10   # the patch, in pixels from the left and from the bottom
t0 = time.time(); say = lambda *a: print('##', round(time.time() - t0), *a, flush=True)
world.build(); world.cycles(SAMPLES); sc = bpy.context.scene; sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False; say('kitchen')
for i in list(bpy.data.images):
    if i.size[0] > 256 and i.source == 'FILE' and not i.filepath.endswith('.hdr'): i.scale(256, 256)
bowl = bpy.data.objects['bowl']; me = bowl.data; w, h = W - 2 * EDGE, H - 2 * EDGE; say('bowl', len(me.vertices), 'corners', len(me.polygons), 'faces')
uv = np.empty(len(me.loops) * 2, 'f'); me.uv_layers['UVMap'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
place = lambda of, at, size: ((uv * (np.array([w, h]) - 1) + .5 + at) / size).astype('f').ravel()
lm = me.uv_layers.new(name='lm'); lm.data.foreach_set('uv', place(None, 0, np.array([w, h]))); me.uv_layers.active = lm
m = me.materials[0]; image = bpy.data.images.new('bowl', w, h, float_buffer=True, alpha=False); n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = image; m.node_tree.nodes.active = n
# The three tall candles, as in blender/tall.py: their scan has a small shape for each flame, which must not stand in its own light.
for k in bpy.data.materials:
    if 'flame' in k.name: k.use_nodes = True; t = k.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(t.nodes.new('ShaderNodeBsdfTransparent').outputs[0], out.inputs[0])
talls = []
for x, y, z in json.load(open(world.ROOT / 'public' / 'data' / 'level.json'))['tall']:
    l = bpy.data.lights.new('tall', 'POINT'); l.energy = .2; l.color = (1, 1, 1); l.shadow_soft_size = .0045; o = bpy.data.objects.new('tall', l); o.location = (x, -z, y + .012); sc.collection.objects.link(o); talls.append(o)
strength = world.principled(bpy.data.materials['bulb']).inputs['Emission Strength']; lit = strength.default_value
background = next(q for q in sc.world.node_tree.nodes if q.type == 'BACKGROUND').inputs[1]; sky = background.default_value
bpy.ops.object.select_all(action='DESELECT'); bowl.select_set(True); bpy.context.view_layer.objects.active = bowl
def bake(kinds, *on):
    for name in ('moon', 'house', 'tea 0', 'tea 1', 'tea 2'): bpy.data.objects[name].hide_render = name not in on
    for o in talls: o.hide_render = 'tall' not in on
    strength.default_value = lit if 'bulbs' in on else 0; background.default_value = sky if 'sky' in on else 0
    assert 'FINISHED' in bpy.ops.object.bake(type='DIFFUSE', pass_filter=kinds, margin=2, use_clear=True)
    px = np.empty(w * h * 4, 'f'); image.pixels.foreach_get(px); px = px.reshape(h, w, 4)[..., :3].copy(); say(*on, 'max', px.max(), 'middle', float(np.median(px))); return px
ALL = {'DIRECT', 'INDIRECT'}; grey = np.array([.2126, .7152, .0722], 'f')
light = {'night': bake({'INDIRECT'}, 'moon') + bake(ALL, 'sky', 'house'), 'candles': np.stack([bake(ALL, 'tea %d' % i) @ grey for i in range(3)], axis=2), 'fairy': bake(ALL, 'bulbs'), 'tall': bake(ALL, 'tall') @ grey}
for name, px in light.items():
    assert np.isfinite(px).all() and px.max() > 0, name
    # It goes once round, so it goes on at the sides. place() puts u = 0 and u = 1 on the middle of the first and the last column: both are the same line of the bowl, so what comes next is one column further in. Above and below, the last row is repeated.
    px = px if px.ndim == 3 else px[..., None]; px = np.concatenate([px[:, -1 - EDGE:-1], px, px[:, 1:1 + EDGE]], axis=1); px = np.pad(px, ((EDGE, EDGE), (0, 0), (0, 0)), 'edge')
    file = world.SRC / 'raw' / (name + '.npy'); whole = np.load(file); whole = whole.copy(); whole[Y:Y + H, X:X + W] = px if whole.ndim == 3 else px[..., 0]; np.save(file, whole)
lm.data.foreach_set('uv', place(None, np.array([X + EDGE, Y + EDGE]), SIZE)); m.node_tree.nodes.remove(n); me.uv_layers.active_index = 0; me.uv_layers['UVMap'].active_render = True; bowl.name = 'prop:bowl'
bpy.ops.export_scene.gltf(filepath=str(world.SRC / 'bowl.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=False); say('done')
