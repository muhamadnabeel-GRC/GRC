// @ts-nocheck
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleDot } from "lucide-react";

export const Toaster = () => {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const h = (e) => { const it = e.detail; setItems(s => [...s, it]); setTimeout(() => setItems(s => s.filter(x => x.id !== it.id)), 3600); };
    window.addEventListener("ks-toast", h); return () => window.removeEventListener("ks-toast", h);
  }, []);
  const tone = { success: ["#21a87b", CheckCircle2], info: ["#1f9e91", CircleDot], warning: ["#e2772d", AlertTriangle], error: ["#de5555", AlertTriangle] };
  return (
    <div className="fixed bottom-5 right-5 z-[100] space-y-2 w-80 max-w-[calc(100vw-2.5rem)]">
      {items.map(it => { const [c, Icon] = tone[it.type] || tone.success; return (
        <div key={it.id} className="flex items-start gap-2.5 bg-slate-800 border border-slate-700 rounded-xl shadow-lg px-4 py-3 text-sm animate-[slideIn_.2s_ease]" style={{ borderLeftWidth: 3, borderLeftColor: c }}>
          <Icon size={16} style={{ color: c }} className="mt-0.5 flex-shrink-0" />
          <span className="text-slate-200">{it.msg}</span>
        </div>
      ); })}
      <style>{`@keyframes slideIn{from{opacity:0;transform:translateX(12px)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
};
