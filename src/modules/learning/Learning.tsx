// @ts-nocheck
import { useState } from "react";
import { ArrowRight, BookOpen, GraduationCap, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { LEARN } from "@/data/constants";
import { SidePanelSurface } from "@/components/ui/SidePanel";

export const Learning = ({ navigate }) => {
  const [learn, setLearn] = useState(null);
  return (
    <div>
      <SectionTitle icon={GraduationCap} title="Learning & Development" sub="Built-in, practical guides for every discipline — read the steps, then open the module to do it for real." />
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
        {Object.entries(LEARN).map(([k, v]) => (
          <Card key={k} className="p-5 cursor-pointer" onClick={() => setLearn(k)}>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3" style={{ background: "rgba(175,106,132,0.14)" }}><BookOpen size={17} className="text-violet-300" /></div>
            <div className="font-semibold text-slate-100 text-sm">{v.title}</div>
            <div className="text-xs text-slate-400 mt-1">{v.steps.length}-step guide · hands-on walkthrough</div>
            <div className="text-xs text-teal-300 mt-3 flex items-center gap-1 font-medium">Start guide <ArrowRight size={12} /></div>
          </Card>
        ))}
      </div>
      {learn && (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setLearn(null)}>
          <div className="absolute inset-0 bg-[rgba(27,34,54,0.34)] backdrop-blur-[3px]" />
          <SidePanelSurface width="max-w-lg" className="p-6" style={{ background: "linear-gradient(180deg,#fbfaf8,#f5f4f0)" }}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2"><BookOpen size={18} className="text-violet-300" /><h3 className="text-lg font-semibold text-slate-100">{LEARN[learn].title}</h3></div>
              <button onClick={() => setLearn(null)} className="text-slate-400 hover:text-slate-200"><X size={18} /></button>
            </div>
            <p className="text-sm text-slate-500 mt-1">A simple, practical guide. Follow the steps, then open the module to do it for real.</p>
            <div className="mt-5 space-y-3">
              {LEARN[learn].steps.map((s, i) => (
                <div key={i} className="flex gap-3">
                  <div className="w-7 h-7 rounded-full text-sm font-semibold flex items-center justify-center flex-shrink-0" style={{ background: "rgba(175,106,132,0.18)", color: "#6d3c52" }}>{i + 1}</div>
                  <p className="text-sm text-slate-200 pt-0.5">{s}</p>
                </div>
              ))}
            </div>
            <button onClick={() => { navigate(LEARN[learn].go); setLearn(null); }} className="mt-6 w-full btn-primary text-white rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors">
              <ArrowRight size={15} /> Open the {LEARN[learn].title} module
            </button>
          </SidePanelSurface>
        </div>
      )}
    </div>
  );
};
