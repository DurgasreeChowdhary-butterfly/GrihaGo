// Line icons and the Tirupati illustration. No client code, so these work in server and client components.

const TRADE: Record<string, string> = {
  electrical: "M13 2 5 14h6l-1 8 8-12h-6z", ac: "M12 2v20M4 7l16 10M20 7 4 17M9 3l3 3 3-3M9 21l3-3 3 3", plumbing: "M4 9h9a4 4 0 0 1 4 4v2h-4v-2H4zM8 9V5M5 5h6M15 18v2",
  appliance: "M5 3h14v18H5zM5 7h14M12 10a4 4 0 1 0 .01 0", cleaning: "M14 3 9 13M6 13h8l2 8H4z", pest: "M9 9a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM3 8l6 3M21 8l-6 3M3 18l6-3M21 18l-6-3",
  carpentry: "M4 8l5-5 4 4-2 2 9 9-3 3-9-9-2 2z", painting: "M4 4h13v5H4zM17 6h3v6h-8v3M10 15h4v6h-4z", tank: "M6 6h12v15H6zM6 6c0-4 12-4 12 0M6 13c4-3 8 3 12 0", car: "M4 16v-4l2-6h12l2 6v4zM4 12h16M7 16v3M17 16v3",
};

// First match on the service name wins, so specific words come before general ones.
const BY_NAME: [RegExp, string][] = [
  [/regulator/i, "M4 4h16v16H4zM12 8a4 4 0 1 0 .01 0M12 8v3"],
  [/\bfan\b/i, "M12 10.5a1.5 1.5 0 1 0 .01 0M12 10.5C9 8 9 3 12 3s3 5 0 7.5M13.3 12.8c3.7-1.3 8 1.2 6.5 3.8s-5.8 0-6.5-3.8M10.7 12.8c-.7 3.8-5 6.4-6.5 3.8s2.8-5.1 6.5-3.8"],
  [/chandelier/i, "M12 2v6M5 14c0-8 14-8 14 0M3 14h4l-1 4H4zM17 14h4l-1 4h-2zM10 10h4l-1 5h-2z"],
  [/light|led\b/i, "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"],
  [/mcb|fuse/i, "M6 5h12v14H6zM10 9h4v6h-4zM10 12h4M9 2v3M15 2v3M9 19v3M15 19v3"],
  [/switch/i, "M5 3h14v18H5zM9.5 8h5v8h-5zM9.5 12h5"],
  [/inverter/i, "M3 8h18v11H3zM6 8V5h3v3M15 8V5h3v3M6 13.5h4M16 11.5v4M14 13.5h4"],
  [/geyser/i, "M7 3h10v13a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zM10 19v3M14 19v3M12 7c2.5 2.5 2.5 6 0 6s-2.5-3.5 0-6"],
  [/doorbell/i, "M6 17v-6a6 6 0 0 1 12 0v6l2 1H4zM10 21h4M12 3v2"],
  [/\btv\b/i, "M3 5h18v12H3zM8 21h8M12 17v4"],
  [/leak|gas/i, "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM9 14a3 3 0 0 0 3 3"],
  [/^ac (inspection|general|installation|uninstallation)/i, "M3 5h18v8H3zM6 10h12M7 16c0 2-1 2-1 4M12 16v4M17 16c0 2 1 2 1 4"],
  [/foam|chemical|deep clean.*ac|^ac deep/i, "M3 4h18v7H3zM6 8h12M8 15a1.5 1.5 0 1 0 .01 0M15 14a2 2 0 1 0 .01 0M11 19a1.2 1.2 0 1 0 .01 0"],
  [/washbasin/i, "M3 11h18c0 5-4 7-9 7s-9-2-9-7zM12 18v3M12 11V5h4v2"],
  [/toilet/i, "M5 3h5v8H5zM5 11h14c0 4-3 6-6 6l1 4H8l-1-5c-1.5-1-2-3-2-5z"],
  [/shower|bathroom/i, "M5 21V6a3.5 3.5 0 0 1 7 0v1M8 11a4 4 0 0 1 8 0zM9 14v2M12 14v2M15 14v2M9 19v2M12 19v2M15 19v2"],
  [/pipe/i, "M3 6h9a6 6 0 0 1 6 6v9M3 12h8a1 1 0 0 1 1 1v8M3 4v10M10 21h10"],
  [/drain/i, "M4 8h16M6 8a6 6 0 0 0 12 0M12 14v7M8 21h8M9 5v0M12 3v2M15 5v0"],
  [/motor/i, "M4 8h11v9H4zM15 10h3v5h-3M18 12.5h3M7 8V5h5v3M6 17v3M13 17v3"],
  [/refrigerator|fridge/i, "M6 2h12v20H6zM6 9h12M9 5v2M9 12v4"],
  [/microwave/i, "M3 6h18v12H3zM6 9h8v6H6zM17.5 9v1M17.5 12v1"],
  [/sofa/i, "M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 11h3v4h12v-4h3v7H3zM6 18v2M18 18v2"],
  [/mattress|bed bug/i, "M3 19V7M3 14h18v5M21 14a4 4 0 0 0-4-4H9v4M6 11v0"],
  [/door|lock/i, "M6 3h12v18H6zM14 12v1.5M3 21h18"],
  [/inspection|visit/i, "M10 4a6 6 0 1 0 .01 0M14.5 14.5 20 20"],
];

const Svg = ({ d, size }: { d: string; size: number }) => <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
export const Icon = ({ trade, size = 40 }: { trade: string; size?: number }) => <Svg d={TRADE[trade] || TRADE.carpentry} size={size} />;
export const ServiceIcon = ({ name, trade, size = 40 }: { name: string; trade: string; size?: number }) => <Svg d={BY_NAME.find(([re]) => re.test(name))?.[1] || TRADE[trade] || TRADE.carpentry} size={size} />;

export const TINT: Record<string, string> = {
  electrical: "bg-[#fbf1dc]", ac: "bg-[#e6eff8]", plumbing: "bg-[#e2f1ef]", appliance: "bg-[#ece8f4]", cleaning: "bg-[#e8f2e6]",
  pest: "bg-[#f3ebe4]", carpentry: "bg-[#f6ebdd]", painting: "bg-[#f7e8ea]", tank: "bg-[#e2f1ef]", car: "bg-[#e9ecf1]",
};

const UI = {
  home: "M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6", grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", cart: "M3 4h2l2.4 11h10.2L20 7H6M9 19.5v.01M17 19.5v.01",
  list: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6", chat: "M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5", phone: "M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3z",
  menu: "M4 7h16M4 12h16M4 17h16", search: "M10 4a6 6 0 1 0 .01 0M14.5 14.5 20 20", check: "M5 12.5 10 17l9-10", rupee: "M7 4h10M7 8h10M7 4c8 0 8 9 0 9l8 7", shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5", calendar: "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4", pin: "M12 21c5-6 7-9 7-12a7 7 0 0 0-14 0c0 3 2 6 7 12zM12 7a2.5 2.5 0 1 0 .01 0",
};
export const UiIcon = ({ name, size = 22 }: { name: keyof typeof UI; size?: number }) => <Svg d={UI[name]} size={size} />;

/** Local homes below the Seshachalam hills: an apartment block, a tiled family house and a villa. Decorative. */
export function TirupatiHomes({ className = "" }: { className?: string }) {
  const windows = (x: number, y: number, cols: number, rows: number, dx: number, dy: number) =>
    Array.from({ length: cols * rows }, (_, i) => <rect key={i} x={x + (i % cols) * dx} y={y + Math.floor(i / cols) * dy} width="11" height="14" rx="1.5" fill={i % 5 === 3 ? "#7b5a9c" : "#f0c877"} />);
  const palm = (x: number, y: number, s: number) => <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke="#2a5146" strokeWidth="5" strokeLinecap="round"><path d="M0 0C3-30-2-55 4-84" stroke="#6d5136" /><path d="M4-84c-14-14-30-10-38 4M4-84c-18-4-30 8-32 24M4-84c14-14 30-10 38 4M4-84c18-4 28 10 30 24M4-84c-2-12 6-22 16-24" /></g>;
  return (
    <svg aria-hidden viewBox="0 0 640 260" preserveAspectRatio="xMidYMax slice" className={className}>
      <rect width="640" height="260" fill="#fbeedb" />
      <circle cx="486" cy="70" r="27" fill="#f0c877" />
      <path d="M0 140 48 112l34 3 40-37 96-6 30 21 54-7 42-31 112-4 34 27 62-4 88 30v170H0z" fill="#c9b3d8" />
      <path d="M0 172l70-24 62 8 80-30 92 6 70 24 90-22 82 4 94 30v100H0z" fill="#a285ba" />
      <path d="M0 214c120-18 240-10 330-4s210 4 310-8v58H0z" fill="#6f9a7d" />
      {palm(44, 232, 1)}{palm(604, 236, .9)}{palm(262, 230, .72)}
      <g><rect x="92" y="78" width="128" height="156" rx="3" fill="#fffaf2" /><rect x="84" y="70" width="144" height="10" rx="2" fill="#35105c" /><rect x="186" y="50" width="26" height="20" rx="3" fill="#35105c" />{windows(106, 94, 5, 4, 22, 30)}<path d="M92 120h128M92 150h128M92 180h128" stroke="#dccfe5" strokeWidth="3" /><rect x="144" y="210" width="24" height="24" fill="#4b2a70" /></g>
      <g><path d="M282 176l68-42 68 42z" fill="#b5593c" /><path d="M296 168h108M312 158h76M328 148h44" stroke="#9c4830" strokeWidth="2" /><rect x="294" y="176" width="112" height="60" fill="#fdf3e1" /><rect x="338" y="192" width="24" height="44" fill="#7a4b2c" /><rect x="307" y="192" width="20" height="20" fill="#f0c877" /><rect x="373" y="192" width="20" height="20" fill="#f0c877" /><path d="M286 236h128" stroke="#d9c3a4" strokeWidth="5" /></g>
      <g><rect x="452" y="164" width="124" height="72" fill="#fffaf2" /><rect x="470" y="120" width="92" height="48" fill="#efe6f3" /><rect x="444" y="160" width="140" height="8" fill="#35105c" /><rect x="462" y="114" width="108" height="8" fill="#35105c" /><rect x="482" y="130" width="42" height="30" fill="#f0c877" /><path d="M503 130v30" stroke="#35105c" strokeWidth="2" /><rect x="464" y="182" width="34" height="26" fill="#f0c877" /><rect x="516" y="184" width="46" height="52" fill="#4b2a70" /></g>
      <path d="M0 236h640v24H0z" fill="#4f7a60" />
    </svg>
  );
}
