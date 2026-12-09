// @ts-nocheck
import { useState } from "react";
import { ArrowRight, BookOpen, GraduationCap, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { LEARN } from "@/data/constants";

export const Learning = ({ navigate }) => {
  const [learn, setLearn] = useState(null);
  return (
    <div>
      <SectionTitle icon={GraduationCap} title="Learning & Development" sub="Built-in, practical guides for every discipline — read the steps, then open the module to do it for real." />
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
        {Object.entries(LEARN).map(([k, v]) => (
          <Card key={k} className="p-5 cursor-pointer" onClick={() => setLearn(k)}>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3" style={{ background: "rgba(139,92,246,.14)" }}><BookOpen size={17} className="text-violet-300" /></div>
            <div className="font-semibold text-slate-100 text-sm">{v.title}</div>
            <div className="text-xs text-slate-400 mt-1">{v.steps.length}-step guide · hands-on walkthrough</div>
            <div className="text-xs text-teal-300 mt-3 flex items-center gap-1 font-medium">Start guide <ArrowRight size={12} /></div>
          </Card>
        ))}
      </div>
      {learn && (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setLearn(null)}>
          <div className="absolute inset-0 bg-slate-900 bg-opacity-50" />
          <div className="relative w-full max-w-lg h-full overflow-y-auto shadow-2xl p-6" style={{ background: "linear-gradient(180deg,#0e2a2f,#08161b)" }} onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2"><BookOpen size={18} className="text-violet-300" /><h3 className="text-lg font-semibold text-slate-100">{LEARN[learn].title}</h3></div>
              <button onClick={() => setLearn(null)} className="text-slate-400 hover:text-slate-200"><X size={18} /></button>
            </div>
            <p className="text-sm text-slate-500 mt-1">A simple, practical guide. Follow the steps, then open the module to do it for real.</p>
            <div className="mt-5 space-y-3">
              {LEARN[learn].steps.map((s, i) => (
                <div key={i} className="flex gap-3">
                  <div className="w-7 h-7 rounded-full text-sm font-semibold flex items-center justify-center flex-shrink-0" style={{ background: "rgba(139,92,246,.18)", color: "#c4b5fd" }}>{i + 1}</div>
                  <p className="text-sm text-slate-200 pt-0.5">{s}</p>
                </div>
              ))}
            </div>
            <button onClick={() => { navigate(LEARN[learn].go); setLearn(null); }} className="mt-6 w-full bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors">
              <ArrowRight size={15} /> Open the {LEARN[learn].title} module
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
