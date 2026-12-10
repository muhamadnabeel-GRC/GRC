// @ts-nocheck
import { Shield } from "lucide-react";

export const GrcEmblem = () => {
  const ring = (size, color, dur, rev, node) => (
    <div className="absolute left-1/2 top-1/2" style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, transform: `rotateX(72deg) rotateY(${rev ? 58 : -52}deg)`, transformStyle: "preserve-3d" }}>
      <div style={{ width: "100%", height: "100%", borderRadius: "50%", border: `1.5px solid ${color}`, position: "relative", animation: `grcSpin ${dur}s linear infinite ${rev ? "reverse" : ""}` }}>
        {node && <span style={{ position: "absolute", top: -4, left: "50%", marginLeft: -4, width: 8, height: 8, borderRadius: "50%", background: node, boxShadow: `0 0 8px ${node}66` }} />}
      </div>
    </div>
  );
  return (
    <div className="relative mx-auto pointer-events-none" style={{ width: 260, height: 220, perspective: 900 }}>
      <div className="absolute inset-0" style={{ animation: "grcFloat 6s ease-in-out infinite", transformStyle: "preserve-3d" }}>
        <div className="absolute left-1/2 top-1/2 rounded-full" style={{ width: 230, height: 230, marginLeft: -115, marginTop: -115, background: "radial-gradient(circle at 50% 45%, rgba(124,132,220,0.32), transparent 62%)", filter: "blur(18px)" }} />
        {ring(248, "rgba(47,150,207,0.38)", 20, true, "#2f96cf")}
        {ring(214, "rgba(35,44,71,0.30)", 14, false, "#232c47")}
        {ring(184, "rgba(124,85,224,0.38)", 17, true, "#7c55e0")}
        <div className="absolute left-1/2 top-1/2 flex items-center justify-center" style={{ width: 100, height: 100, marginLeft: -50, marginTop: -50, borderRadius: "50%", background: "radial-gradient(circle at 36% 30%, #5b6aa3, #2c3657 52%, #1b2236 100%)", boxShadow: "0 18px 40px -12px rgba(35,44,71,0.55), inset -8px -10px 22px rgba(10,14,30,0.35), inset 6px 8px 18px rgba(255,255,255,0.22)" }}>
          <Shield size={38} className="text-white" style={{ filter: "drop-shadow(0 2px 4px rgba(10,14,30,0.35))" }} />
        </div>
      </div>
      <style>{`@keyframes grcFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}@keyframes grcSpin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
};
