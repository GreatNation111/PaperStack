import { useId } from 'react';

const inks = {
  timetable:['#162d87','#5689ff','#91dcff'],
  repeated:['#00463e','#00ae83','#8ef6b6'],
  pastquestions:['#452490','#9054fa','#ffc0f4'],
  calculator:['#832736','#ef6647','#ffce77'],
};
export type ToolName = keyof typeof inks;

export function ToolArt({name, compact=false}:{name:ToolName;compact?:boolean}) {
  const [base,tint,shine]=inks[name];
  const id=useId();
  return (
    <svg aria-hidden="true" width={compact?49:'100%'} height={compact?49:'100%'}
      viewBox={compact?'35 0 130 130':'0 0 200 200'} preserveAspectRatio={compact?'xMidYMid slice':'xMidYMin meet'}
      style={compact?{borderRadius:15}:{position:'absolute',inset:0,height:'auto',background:base}}>
      <defs>
        <linearGradient id={id} x2=".22" y2="1"><stop stopColor={tint}/><stop offset=".92" stopColor={base}/></linearGradient>
        <linearGradient id={id+'page'} x2=".25" y2="1"><stop stopColor="white"/><stop offset="1" stopColor={shine}/></linearGradient>
      </defs>
      <path fill={'url(#'+id+')'} d="M0 0H200V200H0Z"/>
      {[0,1,2,3].map(i=><path key={i} transform={'translate(0 '+i*12+')'} fill={shine} opacity=".28" d="M0 26Q38 12 102 48T200 26V50Q148 94 95 61T0 44Z"/>)}
      <g transform="translate(100 66)">
        <ellipse cy="50" rx="48" ry="6" fill="#02123c" opacity=".23"/>
        <path fill="#ffdf78" d="M-58-38l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z M59 0l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>
        <g transform={name==='calculator'?'rotate(12)':'rotate(-10)'}>
          {name==='timetable' && <>
            <rect x="-44" y="-33" width="88" height="79" rx="14" fill={shine}/>
            <rect x="-44" y="-39" width="88" height="79" rx="14" fill="white"/>
            <path fill="#ff6450" d="M-44-15v-12q0-12 14-12h60q14 0 14 12v12Z"/>
            <path stroke={base} strokeLinecap="round" strokeWidth="8" d="M-23-46v16m46-16v16"/>
            {[0,1,2,3,4,5].map(i=><rect key={i} x={-32+i%3*25} y={-6+Math.floor(i/3)*21} width="15" height="14" rx="4" fill={i===1?'#ffc536':shine}/>)}
            <circle cx="29" cy="29" r="21" fill={base} stroke="white" strokeWidth="4"/>
            <path d="M29 16v13l8 6" fill="none" stroke="white" strokeLinecap="round" strokeWidth="4"/>
          </>}
          {name==='pastquestions' && <>
            <rect transform="rotate(27)" x="-32" y="-43" width="68" height="89" rx="10" fill={shine}/>
            <rect x="-37" y="-45" width="67" height="87" rx="10" fill="white"/>
            <path d="M-24-26h23m-23 16h40m-40 13h40m-40 13H-7" stroke={tint} strokeWidth="7" strokeLinecap="round"/>
            <g transform="rotate(45 32 8)"><rect x="23" y="-30" width="17" height="68" rx="4" fill="#ffba30"/><path d="M23 38h17l-9 17Z" fill="#fff5d1"/><path d="M23-15h17" stroke={base} strokeWidth="6"/></g>
          </>}
          {name==='repeated' && <>
            <circle r="33" fill="white"/>
            <path stroke={base} fill="none" strokeWidth="8" strokeLinecap="round" d="M-11-10C-8-27 20-17 9-3L0 5v3M0 19v1"/>
            <path d="M-46 1A46 46 0 0 1 31-34M46-1A46 46 0 0 1-31 34" stroke="#ffdf70" strokeWidth="9" fill="none"/>
            <path d="M41-22l-27-4 22-21ZM-41 22l27 4-22 21Z" fill="#ffdf70"/>
          </>}
          {name==='calculator' && <>
            <rect x="-35" y="-43" width="70" height="94" rx="14" fill={base}/>
            <rect x="-35" y="-48" width="70" height="94" rx="14" fill={'url(#'+id+'page)'}/>
            <rect x="-26" y="-37" width="52" height="23" rx="6" fill="#342744"/>
            <path d="M-6-23h6m4 0h6m4 0h6" stroke="#fff" strokeWidth="4"/>
            {[0,1,2,3,4,5,6,7,8].map(i=><rect key={i} x={-25+i%3*19} y={-6+Math.floor(i/3)*16} width="12" height="12" rx="4" fill={i%3===2?tint:base}/>)}
          </>}
        </g>
      </g>
    </svg>
  );
}
