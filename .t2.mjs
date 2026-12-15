import { chart } from "ggaction";
const rows = [{ c: "A", g: "u", s: "p", v: 1, w: 4 }, { c: "A", g: "w", s: "q", v: 3, w: 6 },{ c: "B", g: "u", s: "p", v: 2, w: 5 }];
const obs = Array.from({ length: 40 }, (_, i) => ({ g: i % 2 ? "A" : "B", k: `k${i % 4}`, v: ((i * 37) % 23) + (i % 2) * 5, u:(i*7)%11 }));
const base = (values = rows) => chart().createCanvas({ width: 600, height: 450 }).createData({ id: "d", values });
const r = base(obs).createBoxPlot({ id: "box", x: "g", y: "v" }).repeatCharts({ target: "box", channel: "y", fields: ["v", "u"] });
console.log(Object.keys(r).filter(k=>!k.startsWith("_")).slice(0,20), r.programs?.length, r.children?.length, r.constructor.name);
for (const p of [base().createBarPlot({ id: "m", x: "c", y: "v" }).editPlot({ fill: "#ff0000" }), base().createBarPlot({ id: "m", x: "c", y: "v", color: "#ff0000" })]) { const s=JSON.stringify(p.semanticSpec ?? {}); console.log(s.length, /ff0000/i.test(JSON.stringify(p.markConfigs)), /ff0000/i.test(s)); }
console.log(JSON.stringify(Object.keys(r.children)), JSON.stringify(r.compositionSpec).slice(0,300));
