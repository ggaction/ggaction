import { shareGeometry } from "./sharedGeometry.js";
import { isGuideAnimationFallbackReason } from "../grammar/animation/guideState.js";
import { isPartitionAnimationFallbackReason } from "../grammar/animation/partitionState.js";
import { isGeoAnimationFallbackReason } from "../grammar/animation/geoState.js";
import { isPolarAnimationFallbackReason } from "../grammar/animation/polarState.js";
import { isCartesianAnimationFallbackReason } from "../grammar/animation/cartesianState.js";
import { cloneAndFreeze } from "../core/immutable.js";
import { interpolateNumber } from "../grammar/animation/values.js";
import { translateWeightedBlendSources } from "../grammar/schemas/weightedBlend.js";
import { validateConcreteGraphicProperties } from "../grammar/schemas/concreteGraphic.js";
import { isPointAnimationFallbackReason } from "../grammar/animation/pointState.js";

import { isGraphAnimationFallbackReason } from "../grammar/animation/graphState.js";

const reasons=new Set(["geo-text-layout","geo-text-membership","primitive-kind","topology","clip-topology","appearance","scale-clamp","scale-parameters",
  "degenerate-domain","scale-direction","log-sign","canvas-background","collapsed-domain","nonfinite-position"]);
export function validateAnimationFallbackReason(reason) {
  if(!isGuideAnimationFallbackReason(reason)&&!isGeoAnimationFallbackReason(reason)&&!isPolarAnimationFallbackReason(reason)&&!isPartitionAnimationFallbackReason(reason)&&!isCartesianAnimationFallbackReason(reason)&&!isPointAnimationFallbackReason(reason)&&!isGraphAnimationFallbackReason(reason)&&!reasons.has(reason))throw new TypeError("Unknown animation crossfade reason.");
}

export const sameConcreteValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rectangle = value => Array.isArray(value) ? { x:value[0], y:value[1], width:value[2], height:value[3] } : value;
function sources(node, weight) {
  const { blend: _blend, ...properties } = node.properties;
  if (node.type !== "weighted-blend") return [{ weight, type:node.type, properties,
    offset:node.offset, clip:rectangle(node.clip), clips:node.clips.map(rectangle) }];
  return translateWeightedBlendSources(node.properties.sources, ...node.offset).map(source => ({ ...source,
    weight:source.weight*weight, properties:{...source.properties,opacity:(source.properties.opacity??1)*(node.properties.opacity??1)},
    clips:[...node.clips.map(rectangle), rectangle(node.clip), ...source.clips] }));
}

// Incompatible items retain their concrete sources. The shared primitive owns
// linear-light compositing, retained assets and bounded flattening.
export function blendAnimationNodes(from, to, progress, width, height, reason) {
  const a = from.properties.blend ?? "normal", b = to.properties.blend ?? "normal";
  if (a !== b) throw new TypeError("Animation crossfade cannot combine different backdrop blend modes.");
  const first = sources(from, 1 - progress), last = sources(to, progress);
  const moving = reason && shareGeometry(first, last, progress, reason);
  const properties = { sources: moving ?? [...first, ...last], ...(a === "normal" ? {} : {blend:a}) };
  validateConcreteGraphicProperties("weighted-blend",properties);
  return cloneAndFreeze({key:to.key,type:"weighted-blend",topology:to.topology,properties,offset:[0,0],clip:[0,0,width,height],clips:[]});
}
export function fadeAnimationNode(node, opacity, key = node.key) {
  const properties = {...node.properties,opacity:(node.properties.opacity??1)*opacity};
  validateConcreteGraphicProperties(node.type,properties);
  return cloneAndFreeze({...node,key,properties});
}
export function clipInterpolationCompatible(from,to) {
  return from.clips.length === to.clips.length && from.clips.every((clip,i) =>
    Array.isArray(clip) && Array.isArray(to.clips[i]) || sameConcreteValue(clip,to.clips[i]));
}
export function interpolateNodeFrame(from,to,progress) {
  const vector = (a,b) => a.map((value,i)=>interpolateNumber(value,b[i],progress));
  return {offset:vector(from.offset,to.offset),clip:vector(from.clip,to.clip),
    clips:from.clips.map((clip,i)=>Array.isArray(clip)?vector(clip,to.clips[i]):clip)};
}

// A panel permutation can move each owner while the visible axis or canvas
// stays identical. Only pin complete multisets of equal local ink and frames.
// This preserves multiplicity, clip chains and the original scoped owners.
export function stationaryPanelTargets(matches, from, to, eligible) {
  const groups = new Map(), stationary = new Set();
  const placement = node => JSON.stringify([node.offset, node.clip, node.clips]);
  for (const { sourceIndex, targetIndex, role } of matches) {
    const a = from.scene.nodes[sourceIndex], b = to.scene.nodes[targetIndex];
    if (sameConcreteValue(a.offset, b.offset) || a.type !== b.type || a.topology !== b.topology ||
        !sameConcreteValue(a.properties, b.properties) || !eligible(sourceIndex, targetIndex)) continue;
    const key = JSON.stringify([role, a.type, a.topology, a.properties]);
    if (!groups.has(key)) groups.set(key, { counts: new Map(), targets: [] });
    const { counts, targets } = groups.get(key);
    const left = placement(a), right = placement(b);
    counts.set(left, (counts.get(left) ?? 0) + 1);
    counts.set(right, (counts.get(right) ?? 0) - 1);
    targets.push(targetIndex);
  }
  for (const { counts, targets } of groups.values()) {
    if ([...counts.values()].every(count => count === 0)) for (const target of targets) stationary.add(target);
  }
  return stationary;
}

// During a panel swap, a later sibling's opaque canvas must not hide a
// series crossing it. The same applies when reversing from a sampled frame.
export function needsPanelUnderlay(plan) {
  if (plan.frameTracks.length < 2 || plan.frameTracks.length !== plan.to.backgrounds.length ||
      !plan.frameTracks.every(track => track.kind === "exact")) return false;
  const moves = track => !sameConcreteValue(plan.from.scene.nodes[track.sourceIndex].offset,
    plan.to.scene.nodes[track.targetIndex].offset);
  return plan.frameTracks.some(moves) || plan.tracks.some(moves);
}
