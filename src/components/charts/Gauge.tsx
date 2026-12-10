// @ts-nocheck

const Gauge = ({ value }) => {
  const r = 52, c = 2 * Math.PI * r;
  const tone = value >= 75 ? "#21a87b" : value >= 60 ? "#dea020" : "#e2772d";
  return (
    <svg viewBox="0 0 140 140" className="w-36 h-36">
      <circle cx="70" cy="70" r={r} fill="none" stroke="#eef2f7" strokeWidth="11" />
      <circle cx="70" cy="70" r={r} fill="none" stroke={tone} strokeWidth="11" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform="rotate(-90 70 70)" />
      <text x="70" y="66" textAnchor="middle" fontSize="26" fontWeight="600" fill="#414b66">{value}%</text>
      <text x="70" y="86" textAnchor="middle" fontSize="10" fill="#8a94ab">overall posture</text>
    </svg>
  );
};
