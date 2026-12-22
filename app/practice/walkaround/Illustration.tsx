import { useId } from "react";

function Fastener({ x, y, r = 7 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(-35)`}>
      <circle r={r} fill="#95a3aa" stroke="#5b6a74" strokeWidth={1.5} />
      <path d={`M${-r * .64} 0H${r * .64}`} stroke="#384552" strokeWidth="2" />
    </g>
  );
}

function Gear({ metal }: { metal: string }) {
  return (
    <>
      <path fill="#8499a3" d="M0 172h900v80H0z" />
      <path fill="#475866" d="M0 200l116-42 132 49v40H0zm720 34v-75l74-23 106 27v70Z" />
      <path fill="#a2a5a4" d="M0 227h900v333H0z" />
      <path d="M0 288h900M0 378l900-17M82 227l133 333M768 227L607 560" stroke="#7c8286" strokeWidth="3" fill="none" />
      <path d="M0 326l900-36" stroke="#e3bb56" strokeWidth="12" />
      <ellipse cx="545" cy="498" rx="241" ry="23" fill="#45505b" opacity=".48" />
      <path fill="#445461" d="M0 0h900v42L570 75 193 56 0 21z" />
      <path fill="#ced5d9" d="M285-12h242l-71 154H352z" />
      <path fill={metal} stroke="#455461" strokeWidth="4" d="M358 94h85l-8 212h-66Z" />
      <path fill="#607280" stroke="#394553" strokeWidth="4" d="M349 78h106v44H349zM361 265h99v76l-13 12h-86z" />
      <path stroke="#171f26" fill="none" strokeWidth="11" d="M299 0c20 124 72 196 47 259s-10 110 57 108h60" />
      <path fill={metal} stroke="#455461" strokeWidth="4" d="M352 135h97v13h-97zm1 107h95v13h-95zM334 320h105v15H334Z" />
      <Fastener x={382} y={305} r={14} />
      <path fill="#222932" d="M506 174h63c82 0 144 85 144 164s-42 143-84 163H459c-70-41-106-106-96-187 9-72 56-140 143-140Z" />
      <path d="M533 179c-142 10-211 218-42 319m82-319c-149-1-214 223-48 319" stroke="#111920" strokeWidth="9" fill="none" />
      <ellipse cx="585" cy="342" rx="130" ry="161" fill="#323a44" stroke="#141b21" strokeWidth="5" />
      <ellipse cx="585" cy="342" rx="108" ry="137" fill="none" stroke="#49515b" strokeWidth="3" />
      <ellipse cx="585" cy="342" rx="84" ry="104" fill={metal} stroke="#202830" strokeWidth="12" />
      <ellipse cx="585" cy="342" rx="56" ry="72" fill="#5a6975" stroke="#8798a2" strokeWidth="5" />
      <ellipse cx="585" cy="342" rx="28" ry="36" fill={metal} stroke="#4b5a69" strokeWidth="5" />
      {Array.from({ length: 6 }, (_, i) => <Fastener key={i} x={585 + Math.cos(i * Math.PI / 3) * 43} y={342 + Math.sin(i * Math.PI / 3) * 53} />)}
      <path stroke="#dfac4a" strokeWidth="7" d="M637 423l16 24" />
    </>
  );
}

function Wing({ paint, metal }: { paint: string; metal: string }) {
  return (
    <>
      <path fill="#6c828b" d="M0 75h900v150H0z" />
      <path fill={paint} d="M0 142L900 15v545H0z" />
      <g transform="rotate(-8 450 300)" stroke="#82919a" fill="none">
        <path d="M-60 151H960M-60 435H960M140 0V600M700 0v600" strokeWidth="2" />
        <path d="M-60 163H960M-60 423H960M152 0V600M712 0v600" strokeDasharray="2 27" strokeLinecap="round" strokeWidth="5" />
        <path fill="#365770" stroke="none" d="M745-20h92v610h-92z" />
        <path fill="#eba739" stroke="none" d="M844-20h19v610h-19z" />
        <ellipse cx="418" cy="300" rx="167" ry="101" fill="#a7b4bb" strokeWidth="3" />
        <ellipse cx="418" cy="300" rx="130" ry="78" fill="#35434d" />
        <ellipse cx="418" cy="294" rx="119" ry="71" fill={metal} stroke="#536470" strokeWidth="4" />
        <path fill="#455661" strokeWidth="3" d="M347 293h143l-17 22H360Z" />
        <path fill="#c5cfd3" stroke="#4f5d66" strokeWidth="2" d="M347 293l4-18h134l5 18Z" />
        {Array.from({ length: 10 }, (_, i) => <Fastener key={i} x={418 + Math.cos(i * Math.PI / 5) * 150} y={300 + Math.sin(i * Math.PI / 5) * 89} r={5} />)}
      </g>
    </>
  );
}

function Cowling({ paint }: { paint: string }) {
  return (
    <>
      <path fill="#89999e" d="M0 432h900v128H0z" />
      <path fill="#253342" d="M125-40h49l-9 270-40 24Z" />
      <path fill="#32404d" d="M172 288h37L143 584H72Z" />
      <path fill={paint} stroke="#627483" strokeWidth="4" d="M910 40Q587 25 292 107Q210 129 198 240L210 349Q255 467 491 500L910 542Z" />
      <path fill="#244c68" d="M205 277Q588 303 920 259v113q-356 39-690-18Z" />
      <path fill="#e6a341" d="M210 309Q610 330 920 296v13q-352 42-708 13Z" />
      <path fill="#415266" d="M43 294Q34 222 201 185l7 158Q78 336 43 294Z" />
      <path d="M220 224Q408 161 576 181L900 197M330 99Q300 116 289 207M745 37Q690 130 713 496" fill="none" stroke="#617786" strokeWidth="3" />
      <g fill="#243746">
        <path d="M235 223q7-72 78-91l-15 48Z" />
        {Array.from({ length: 5 }, (_, i) => <path key={i} d={`M${420 + i * 38} 379l22 4-23 62-20-4Z`} />)}
      </g>
      {[[353, 193], [423, 182], [502, 179], [576, 181], [674, 186], [760, 190], [845, 194], [723, 117], [713, 259], [710, 407]].map(([x, y]) =>
        <Fastener key={x} x={x} y={y} r={10} />)}
    </>
  );
}

// Original schematic views for study. They don't depict a particular type.
export function Illustration({ scene }: { scene: "gear" | "wing" | "cowling" }) {
  const id = useId();
  const paint = `url(#${id}paint)`;
  const metal = `url(#${id}metal)`;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}paint`} x2="0" y2="1">
          <stop stopColor="#fafbfb" /><stop offset=".5" stopColor="#d6dfe4" /><stop offset="1" stopColor="#8d9aa6" />
        </linearGradient>
        <linearGradient id={`${id}metal`}>
          <stop stopColor="#586b7c" /><stop offset=".35" stopColor="#eff4f6" /><stop offset=".8" stopColor="#9eaab4" /><stop offset="1" stopColor="#617381" />
        </linearGradient>
      </defs>
      <rect width="900" height="560" fill="#9cc0d6" />
      {scene === "gear" ? <Gear metal={metal} /> : scene === "wing" ? <Wing paint={paint} metal={metal} /> : <Cowling paint={paint} />}
    </g>
  );
}
