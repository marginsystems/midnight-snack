// Puts the bowl from blender/bowl.py into the packed kitchen, in place of the one that is there: `node tools/bowl.mjs`, then tools/split.mjs.
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions'
import {mergeDocuments, prune, quantize, reorder, unpartition, weld} from '@gltf-transform/functions'
import {MeshoptDecoder, MeshoptEncoder} from 'meshoptimizer'
import {statSync} from 'node:fs'
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder}), file = 'assets-src/kitchen.glb'
const kitchen = await io.read(file), bowl = await io.read('assets-src/bowl.glb'), root = kitchen.getRoot(), scene = root.listScenes()[0]
await bowl.transform(weld(), reorder({encoder: MeshoptEncoder}), quantize({quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16}))
for (const node of root.listNodes()) if (/^prop:(wooden_)?bowl/.test(node.getName())) { node.getMesh()?.dispose(); node.dispose() }
const from = mergeDocuments(kitchen, bowl)
for (const s of root.listScenes()) if (s !== scene) { for (const n of s.listChildren()) scene.addChild(n); s.dispose() }
await kitchen.transform(prune({keepAttributes: true}), unpartition())
kitchen.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.QUANTIZE})
const own = root.listNodes().find(n => n.getName() === 'prop:bowl')?.getMesh()?.listPrimitives()[0]
if (!own) throw new Error('There is no prop:bowl in assets-src/bowl.glb. The kitchen was left as it is.')
await io.write(file, kitchen)
console.log(file, (statSync(file).size / 1048576).toFixed(2), 'MB, things', root.listNodes().length, 'pictures', root.listTextures().length, 'bowl', own.getAttribute('POSITION').getCount(), 'corners', own.getIndices().getCount() / 3, 'triangles', own.listSemantics().join())
