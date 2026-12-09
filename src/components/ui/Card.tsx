// @ts-nocheck

export const Card = ({ children, className = "", onClick }) => (
  <div onClick={onClick} className={`rounded-2xl ${onClick ? "cursor-pointer transition-all hover:-translate-y-0.5" : ""} ${className}`} style={{ background: "linear-gradient(180deg, rgba(24,52,58,0.62), rgba(13,32,38,0.66))", backdropFilter: "blur(10px)", border: "1px solid rgba(125,211,212,0.14)", boxShadow: "inset 0 1px 0 rgba(180,235,235,0.10), 0 10px 26px rgba(0,0,0,0.34)" }}>{children}</div>
);
