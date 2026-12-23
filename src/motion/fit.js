// The Lost Storm contributors (MIT), 44ccbdc8c, src/render/clip-fit.ts. See LICENSE.
import {
  AnimationClip,
  Matrix3,
  PropertyBinding,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from "three";
export const CLIP_FIT = {
  sameTurn: 1e-6,
  sameMetres: 1e-5,
  carriedFromMetres: 0.25,
  quaternionWidth: 4,
  vectorWidth: 3,
};
function targetOf(track) {
  const parsed = PropertyBinding.parseTrackName(track.name);
  return {
    node: parsed.nodeName,
    property: parsed.propertyName,
  };
}
function worldTurn(node) {
  return node === null
    ? new Quaternion()
    : node.getWorldQuaternion(new Quaternion());
}
function worldLinear(node) {
  return node === null
    ? new Matrix3()
    : new Matrix3().setFromMatrix4(node.matrixWorld);
}
function isIdentity(turn) {
  return 1 - Math.abs(turn.w) < CLIP_FIT.sameTurn;
}
function fitTurns(track, from, to) {
  const before = worldTurn(to.parent).invert().multiply(worldTurn(from.parent));
  const after = worldTurn(from).invert().multiply(worldTurn(to));
  const width = CLIP_FIT.quaternionWidth;
  if (
    (isIdentity(before) && isIdentity(after)) ||
    track.values.length !== track.times.length * width
  )
    return track;
  const values = new Float32Array(track.values.length);
  const turn = new Quaternion();
  for (let key = 0; key < track.times.length; key += 1) {
    turn
      .fromArray(track.values, key * width)
      .premultiply(before)
      .multiply(after)
      .normalize()
      .toArray(values, key * width);
  }
  const fitted = new QuaternionKeyframeTrack(track.name, track.times, values);
  fitted.setInterpolation(track.getInterpolation());
  return fitted;
}
function carriedRatio(from, to) {
  const sourceHeight = from.getWorldPosition(new Vector3()).y;
  const targetHeight = to.getWorldPosition(new Vector3()).y;
  return sourceHeight > CLIP_FIT.carriedFromMetres &&
    targetHeight > CLIP_FIT.carriedFromMetres
    ? targetHeight / sourceHeight
    : 1;
}
function fitMoves(track, from, to) {
  const width = CLIP_FIT.vectorWidth;
  if (track.values.length !== track.times.length * width) return track;
  const outward = worldLinear(from.parent);
  const inward = worldLinear(to.parent).invert();
  const ratio = carriedRatio(from, to);
  const values = new Float32Array(track.values.length);
  const move = new Vector3();
  let changed = false;
  for (let key = 0; key < track.times.length; key += 1) {
    move
      .fromArray(track.values, key * width)
      .sub(from.position)
      .applyMatrix3(outward)
      .multiplyScalar(ratio)
      .applyMatrix3(inward)
      .add(to.position)
      .toArray(values, key * width);
    for (let axis = 0; axis < width; axis += 1) {
      if (
        Math.abs(
          (values[key * width + axis] ?? 0) -
            (track.values[key * width + axis] ?? 0),
        ) > CLIP_FIT.sameMetres
      )
        changed = true;
    }
  }
  if (!changed) return track;
  const fitted = new VectorKeyframeTrack(track.name, track.times, values);
  fitted.setInterpolation(track.getInterpolation());
  return fitted;
}
export function fitClip(clip, source, target) {
  source.updateWorldMatrix(true, true);
  target.updateWorldMatrix(true, true);
  let changed = false;
  const tracks = [];
  for (const track of clip.tracks) {
    const aim = targetOf(track);
    const from = source.getObjectByName(aim.node);
    const to = target.getObjectByName(aim.node);
    if (to === undefined) {
      changed = true;
      continue;
    }
    if (
      from === undefined ||
      (aim.property !== "quaternion" && aim.property !== "position")
    ) {
      tracks.push(track);
      continue;
    }
    const fitted =
      aim.property === "quaternion"
        ? fitTurns(track, from, to)
        : fitMoves(track, from, to);
    if (fitted !== track) changed = true;
    tracks.push(fitted);
  }
  return changed
    ? new AnimationClip(clip.name, clip.duration, tracks, clip.blendMode)
    : clip;
}
