import { readFileSync } from "node:fs";
import { getErrorDetails } from "ggaction/diagnostics";
import { CHART_KINDS } from "./test/support/appendOnly/requests.js";
import { addressOf } from "./src/core/refusals.js";
const cards = JSON.parse(readFileSync("knowledge/action-cards.json","utf8")).cards;
const program = CHART_KINDS.bar();
const wrongValue = type => { const t=String(type); if (/\bnumber\b/.test(t)&&!/\bstring\b/.test(t)) return "not-a-number"; if (/\bboolean\b/.test(t)&&!/\bstring\b/.test(t)) return "not-a-boolean"; return 12345; };
const noWay = new Set(), callBreaches = [], useFails = [];
const actions = new Set(cards.map(c => c.name));
for (const card of cards) {
  if (typeof program[card.name] !== "function") continue;
  const reqs = [["no request"],["empty",{}],["unknown option",{zzUnknown:1}], ...(card.options??[]).map(o => o.name==="target"?["absent target",{target:"zzAbsent"}]:[`wrong ${o.name}`,{[o.name]:wrongValue(o.type)}])];
  for (const [label, options] of reqs) {
    let error; try { program[card.name](options); continue; } catch (e) { error = e; }
    const d = getErrorDetails(error) ?? {};
    const name = `${card.name} (${label})`;
    if (d.use===undefined && d.expected===undefined && !(d.candidates?.length>0)) noWay.add(card.name), console.log("NOWAY", name, d.reason, error.message.slice(0,140));
    const advised = [...error.message.matchAll(/\b(?:with|[Uu]se|[Cc]all|[Tt]ry|[Rr]un)\s+([a-z][A-Za-z]+)\b|\b([a-z][A-Za-z]+)\(/g)].map(m=>m[1]??m[2]).filter(n => actions.has(n) && n !== card.name && n !== d.use);
    if (advised.length) callBreaches.push(`${name}: advises ${[...new Set(advised)].join(",")} but use is ${d.use}: ${error.message.slice(0,200)}`);
    if (d.use !== undefined) {
      const opt = addressOf(d.use);
      try { program[d.use](d.target===undefined?{}:{[opt]:d.target}); } catch (e) { const f=getErrorDetails(e)??{}; if (!(["invalid-option","invalid-value","missing-input"].includes(f.code) && f.optionPath!==opt)) useFails.push(`${name}: use ${d.use}({${opt}:${d.target}}) fails: ${e.message.slice(0,160)}`); }
    }
  }
}
console.log("NO_WAY", JSON.stringify([...noWay].sort()));
console.log("CALLS\n"+callBreaches.join("\n"));
console.log("USEFAILS\n"+useFails.join("\n"));
