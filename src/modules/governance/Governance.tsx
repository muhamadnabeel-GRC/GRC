// @ts-nocheck
import { useState } from "react";
import { ArrowRight, ChevronDown, ChevronRight, Network, Send, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { ORG, allStaff } from "@/data/org";
import { NotifyModal } from "@/modules/governance/NotifyModal";

export const Governance = ({ navigate }) => {
  const [expanded, setExpanded] = useState({ "div-ops": true, "dep-ops": true });
  const [sel, setSel] = useState(null);
  const [notify, setNotify] = useState(null);
  const toggle = (id) => setExpanded(e => ({ ...e, [id]: !e[id] }));
  const taskTone = (s) => s === "Overdue" ? "bg-rose-900 text-rose-300" : s === "In Progress" ? "bg-amber-900 text-amber-300" : "bg-slate-700 text-slate-300";

  const Node = ({ node, depth }) => {
    const hasChildren = (node.children && node.children.length) || (node.staff && node.staff.length);
    const open = expanded[node.id];
    const typeColor = { Division: "#2dd4bf", Department: "#3b82c4", Section: "#a16207" }[node.type];
    return (
      <div>
        <div className="flex items-center gap-2 py-1.5" style={{ paddingLeft: depth * 18 }}>
          {hasChildren ? (
            <button onClick={() => toggle(node.id)} className="text-slate-400 hover:text-slate-200">{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button>
          ) : <span className="w-[15px]" />}
          <div className="flex items-center gap-2 flex-1 rounded-lg px-2 py-1 hover:bg-slate-700">
            <span className="text-xs font-semibold rounded px-1.5 py-0.5" style={{ background: typeColor + "18", color: typeColor }}>{node.type}</span>
            <span className="text-sm font-medium text-slate-100">{node.name}</span>
            <span className="text-xs text-slate-400">· {node.head}</span>
          </div>
        </div>
        {open && (
          <div>
            {(node.staff || []).map(s => {
              const openTasks = (s.tasks || []).filter(t => t.status !== "Closed");
              const overdue = openTasks.filter(t => t.status === "Overdue").length;
              return (
                <button key={s.id} onClick={() => setSel(s)} style={{ marginLeft: (depth + 1) * 18 + 22 }}
                  className="flex items-center gap-2.5 py-1.5 pr-3 group text-left w-[calc(100%-2rem)]">
                  <div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center text-xs font-semibold text-teal-300 flex-shrink-0">{s.name.split(" ").map(w => w[0]).slice(0, 2).join("")}</div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-slate-200 group-hover:text-teal-300 truncate">{s.name} <span className="text-xs text-slate-400">· {s.title}</span></div>
                  </div>
                  {openTasks.length > 0 && <span className="text-xs bg-amber-900 text-amber-300 rounded-full px-1.5 font-semibold flex-shrink-0">{openTasks.length}</span>}
                  {overdue > 0 && <span className="text-xs bg-rose-900 text-rose-300 rounded-full px-1.5 font-semibold flex-shrink-0">{overdue}!</span>}
                </button>
              );
            })}
            {(node.children || []).map(c => <Node key={c.id} node={c} depth={depth + 1} />)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <SectionTitle icon={Network} title="Governance & Accountability" sub="The organization as it really works — divisions, departments, sections and the people under each. Click anyone to see their open work and act on it." />
      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="p-5 lg:col-span-2">
          <div className="font-semibold text-slate-100 text-sm mb-3">Organization structure</div>
          {ORG.map(n => <Node key={n.id} node={n} depth={0} />)}
        </Card>
        <div className="space-y-3">
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-1">Why governance leads</div>
            <p className="text-sm text-slate-300">Every risk, control, BIA, BCP, asset, incident and action traces to a person in this tree. Permissions, approval routes and escalations all flow from where someone sits here.</p>
          </Card>
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-3">Accountability snapshot</div>
            {[["Divisions", ORG.length], ["Departments", ORG.reduce((s, d) => s + (d.children?.length || 0), 0)], ["People with open tasks", allStaff().filter(s => (s.tasks || []).some(t => t.status !== "Closed")).length], ["Overdue across org", allStaff().reduce((s, p) => s + (p.tasks || []).filter(t => t.status === "Overdue").length, 0)]].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-slate-50 py-1.5 text-sm"><span className="text-slate-500">{k}</span><span className="font-semibold text-slate-100">{v}</span></div>
            ))}
          </Card>
        </div>
      </div>

      {sel && (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setSel(null)}>
          <div className="absolute inset-0 bg-slate-900 bg-opacity-25" />
          <div className="relative w-full max-w-md bg-slate-800 h-full overflow-y-auto shadow-2xl p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-slate-700 flex items-center justify-center text-sm font-semibold text-teal-300">{sel.name.split(" ").map(w => w[0]).slice(0, 2).join("")}</div>
                <div><div className="font-semibold text-slate-100">{sel.name}</div><div className="text-xs text-slate-500">{sel.title} · {sel.dept}</div></div>
              </div>
              <button onClick={() => setSel(null)} className="text-slate-400 hover:text-slate-200"><X size={18} /></button>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setNotify(sel)} className="flex-1 bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl py-2 text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"><Send size={13} /> Notify / Remind</button>
              <button onClick={() => navigate({ module: "Dashboard" })} className="flex-1 border border-slate-700 hover:border-teal-400 rounded-xl py-2 text-sm font-medium text-slate-200 transition-colors">Their dashboard</button>
            </div>
            <div className="mt-5 text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Ongoing & pending tasks</div>
            {(sel.tasks || []).filter(t => t.status !== "Closed").length === 0 && <div className="text-sm text-slate-400">No open tasks. ✓</div>}
            <div className="space-y-2">
              {(sel.tasks || []).map((t, i) => (
                <button key={i} onClick={() => navigate(t.go)} className="w-full text-left rounded-xl border border-slate-700 px-3 py-2.5 hover:border-teal-400 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm text-slate-100 flex-1">{t.t}</span>
                    <span className={`text-xs rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${taskTone(t.status)}`}>{t.status}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1"><span className="text-xs text-slate-400">Due {t.due}</span><span className="text-xs text-teal-300 font-medium flex items-center gap-1">Open <ArrowRight size={11} /></span></div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <NotifyModal person={notify} onClose={() => setNotify(null)} />
    </div>
  );
};
