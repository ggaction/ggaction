import { prepareAnimationAppearance, sampleAnimationAppearance } from "./appearance.js";
import { cloneAndFreeze } from "../core/immutable.js";
import { sameCanonicalJSON } from "../core/contentDigest.js";
import { validateTypedRowKeyToken } from "../core/itemIdentity.js";
import { validateUnitInterval, validateGeneratedItemLimit, validateWorkLimit } from "../core/validation.js";
import { prepareGeoInterpolation, sampleGeoInterpolation } from "../grammar/animation/geoState.js";
import { interpolateNumber } from "../grammar/animation/values.js";
import { normalizeGeoAnimationPresentation, resolveSampledGeoPresentation, geoAnimationItemKey } from "../materialization/animation/geoPresentation.js";
import { clipInterpolationCompatible, interpolateNodeFrame } from "./concrete.js";

const prepared = new WeakSet();
const capacityTracks = new WeakSet();
const same = sameCanonicalJSON;
export const emptyAnimationGeos = length => cloneAndFreeze({groups:[],items:Array(length).fill(null)});
function subset(presentation, keys) {
  const indices=presentation.geometry.features.flatMap((feature,index)=>keys.has(feature.key)?[index]:[]);
  return normalizeGeoAnimationPresentation({...presentation,geometry:{...presentation.geometry,features:indices.map(index=>presentation.geometry.features[index])},styles:indices.map(index=>presentation.styles[index])});
}

// A level qualifies its original typed feature token with its own name. Only
// admit one complete level of named point features, including clipped points.
function pointLevel(features) {
  const points = new Map();
  let level;
  for (const feature of features) {
    const { key, geometry } = feature;
    if (geometry?.type !== "Point" || !key.startsWith('["tuple",')) return;
    try {
      const [, parts] = JSON.parse(validateTypedRowKeyToken(key));
      if (parts.length !== 2 || parts[0][0] !== "string" || parts[1][0] !== "string") return;
      const name = parts[0][1], original = validateTypedRowKeyToken(parts[1][1]);
      if (!name || (level !== undefined && level !== name) || points.has(original)) return;
      level = name;
      points.set(original, feature);
    } catch { return; }
  }
  return { level, points };
}

// Reconcile only the local camera input. The original endpoints, resource
// identities and selection keys stay intact. A parent representing a different
// place is not a match, even when it happens to project to the same pixel.
function levelAliases(from, to) {
  if (from.binding.mode !== "point" || to.binding.mode !== "point" ||
      from.logicalId !== to.logicalId || from.binding.geometry.id !== to.binding.geometry.id) return;
  const source = pointLevel(from.features), target = source && pointLevel(to.features);
  if (!target || source.level === target.level) return;
  const aliases = new Map();
  for (const [token, feature] of source.points) {
    const next = target.points.get(token);
    if (next && same(feature.geometry, next.geometry)) aliases.set(feature.key, next.key);
  }
  return aliases.size ? aliases : undefined;
}

// Pair whole owners before looking at visible nodes. A hidden feature has an
// explicit collection slot and source identity, never a fabricated scene index.
export function prepareGeoTracks(from,to,capacityEnabled=false) {
  const groups=[],pairs=new Map(),skipFrom=new Set(),skipTo=new Set(),sourceGroups=new Map(from.groups.map((group,index)=>[group.presentation.geometry.key,index]));
  let work=from.items.length+to.items.length;validateWorkLimit(work,"Animation Geo track preparation");
  const indices=state=>{const result=state.groups.map(()=>[]);state.items.forEach((item,index)=>{if(item!==null)result[item.group].push(index);});return result;};
  const fromIndex=indices(from),toIndex=indices(to);
  for(const [targetGroup,target] of to.groups.entries()) {
    const sourceGroup=sourceGroups.get(target.presentation.geometry.key);
    if(sourceGroup===undefined)continue;
    const source=from.groups[sourceGroup],original=source.presentation,b=target.presentation;
    validateWorkLimit(work+=original.geometry.features.length+b.geometry.features.length,"Animation Geo track preparation");
    const aliases = levelAliases(original.geometry, b.geometry);
    const a = aliases === undefined ? original : { ...original, geometry: { ...original.geometry,
      features: original.geometry.features.map(feature => aliases.has(feature.key) ?
        { ...feature, key: aliases.get(feature.key) } : feature) } };
    const interpolation=prepareGeoInterpolation(a.geometry,b.geometry);
    const reason=source.reason??target.reason??(!clipInterpolationCompatible(a.frame,b.frame)?"clip-topology":interpolation.kind==="crossfade"?interpolation.reason:undefined);
    const failures=new Map(interpolation.failures?.map(failure=>[failure.key,failure.reason])??[]),old=new Map(a.geometry.features.map((feature,index)=>[feature.key,index]));
    const eligible=new Set(),fallback=[],styles=new Map();
    for(const [index,feature] of b.geometry.features.entries()) {
      const previous=old.get(feature.key);
      const appearance=previous===undefined||same(a.styles[previous],b.styles[index])?null:prepareAnimationAppearance(a.styles[previous],b.styles[index]);
      const failure=reason??failures.get(feature.key)??(previous===undefined?"geo-feature-topology":appearance?.kind==="crossfade"?appearance.reason:undefined);
      if(!failure)styles.set(feature.key,appearance);
      if(failure)fallback.push({key:feature.key,reason:failure});else eligible.add(feature.key);
    }
    const targetIndices=new Map();
    for (const index of fromIndex[sourceGroup]) {
      const key = from.items[index].key;
      if (eligible.has(aliases?.get(key) ?? key)) skipFrom.add(index);
    }
    for(const index of toIndex[targetGroup]){const item=to.items[index];if(!targetIndices.has(item.key))targetIndices.set(item.key,index);if(eligible.has(item.key))skipTo.add(index);}
    const allIndices=toIndex[targetGroup];
    let next=allIndices.length?allIndices.at(-1)+1:target.insertion;
    const slots=[];
    for(const feature of [...b.geometry.features].reverse()){
      next=targetIndices.get(feature.key)??next;
      if(eligible.has(feature.key))slots.push({key:feature.key,index:next});
    }
    slots.reverse();
    const first=subset(a,eligible),last=subset(b,eligible),index=groups.length;
    groups.push({sourceGroup,targetGroup,from:first,to:last,interpolation:eligible.size?prepareGeoInterpolation(first.geometry,last.geometry):null,appearances:last.geometry.features.map(feature=>styles.get(feature.key)),slots,fallback});
    pairs.set(JSON.stringify([sourceGroup,targetGroup]),index);
  }
  validateGeneratedItemLimit(groups.length,"Animation Geo paired groups");
  const value=cloneAndFreeze({groups});prepared.add(value);if(capacityEnabled)capacityTracks.add(value);
  const reasons=value.groups.map(group=>new Map(group.fallback.map(failure=>[failure.key,failure.reason])));
  const fallbackTrack=match=>{
    const a=from.items[match.sourceIndex],b=to.items[match.targetIndex];
    if(a===null&&b===null)return undefined;
    const pair=a===null||b===null?undefined:pairs.get(JSON.stringify([a.group,b.group]));
    const reason=pair===undefined?"geo-identity":reasons[pair].get(b.key);
    return reason===undefined?undefined:{...match,kind:"crossfade",reason};
  };
  return {state:value,skipFrom,skipTo,fallbackTrack};
}

// Native geometry is resolved once per group and sample. Current paint bounds
// and projection clipping come from their existing materialization owners.
export function sampleGeoTracks(state,progress,accountWork,timeline) {
  validateUnitInterval(progress,"Animation Geo progress");
  if(!prepared.has(state))throw new TypeError("Geo sampling requires authentic prepared tracks.");
  const groups=[];let work=0,points=0;
  for(const group of state.groups){
    if(group.interpolation===null)continue;
    const current=timeline?.progress(group.to.geometry.key)??progress;
    const geometry=sampleGeoInterpolation(group.interpolation,current).group;
    const {presentation,resolved}=resolveSampledGeoPresentation({...group.to,geometry,
      styles:group.to.styles.map((style,index)=>{const native=group.appearances[index]===null?style:{...style,...sampleAnimationAppearance(group.appearances[index],current)};
        const patch=timeline?.geoStyle(group.targetGroup,geometry.features[index].key);return patch===undefined?native:{...native,...patch};}),
      plotOrigin:group.from.plotOrigin.map((value,index)=>interpolateNumber(value,group.to.plotOrigin[index],current)),
      frame:interpolateNodeFrame(group.from.frame,group.to.frame,current)},capacityTracks.has(state));
    validateWorkLimit(work+=resolved.diagnostics.work,"Animation Geo sampled work");
    accountWork?.(resolved.diagnostics.work);
    if(!capacityTracks.has(state)||!Object.hasOwn(geometry.binding,"capacity"))validateGeneratedItemLimit(points+=resolved.diagnostics.points,"Animation Geo sampled points");
    const byFeature=new Map(presentation.geometry.features.map(feature=>[geoAnimationItemKey(geometry,feature.key),[]]));
    for(const graphic of resolved.graphics)byFeature.get(graphic.identity.key).push(graphic);
    const emissions=group.slots.map(slot=>({slot:slot.index,key:slot.key,graphics:byFeature.get(geoAnimationItemKey(geometry,slot.key))}));
    groups.push({sourceGroup:group.sourceGroup,targetGroup:group.targetGroup,presentation,emissions});
  }
  return cloneAndFreeze(groups);
}
