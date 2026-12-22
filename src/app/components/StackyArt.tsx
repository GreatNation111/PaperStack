import { useId } from 'react';

type Scene = 'read' | 'books' | 'calendar' | 'offline' | 'search' | 'saved';

export function StackyArt({ pro = false, scene = 'read', size }: { pro?: boolean; scene?: Scene; size?: number }) {
  const id = useId();
  const coat = pro ? ['#fff2b7','#e9a62b','#985410'] : ['#aea7ff','#494ce7','#10154f'];
  return (
    <svg style={{width: size ?? '100%', flexShrink: 0, display:'block', marginInline:'auto'}} viewBox="0 0 154 160" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx=".32" cy=".16" r=".82">
          {coat.map((color,i) => <stop key={color} offset={[0,.46,1][i]} stopColor={color}/>)}
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="145" rx="62" ry="6" fill="#231073" opacity=".16"/>
      <g transform="rotate(-6 80 85)">
        <path fill="#ffbe27" d="M28 108C-8 81 15 12 68 16Q121 16 126 85Z"/>
        <path fill={pro?'#ffebba':'#b7bafa'} d="M51 65C106 5 164 57 141 102Q120 137 70 126Z"/>
        <path fill={'url(#'+id+')'} d="M29 76C29 44 50 26 80 27C115 27 131 54 128 82C126 111 98 128 64 121Q26 118 29 76"/>
        <path d="M50 46Q57 39 65 39" fill="none" stroke="white" opacity=".44" strokeWidth="5" strokeLinecap="round"/>
        <g className="folio-eyes">
          {[62,98].map(x=><g key={x}><ellipse cx={x} cy="69" rx="8" ry="10" fill="white"/><circle cx={x-2} cy="73" r="4.4" fill="#111231"/><circle cx={x-3} cy="71" r="1.5" fill="white"/></g>)}
        </g>
        <path d={scene==='offline'?'M71 89q8-8 17 0':'M71 88q8 8 17 0'} stroke="white" strokeWidth="3.4" strokeLinecap="round" fill="none"/>
        {scene !== 'search' && <g stroke="#171739" strokeWidth="3.3" fill="none"><circle cx="61" cy="70" r="16"/><circle cx="98" cy="70" r="16"/><path d="M77 69q3-3 5 0m-37-2-15-4m84 6 13-5"/></g>}
      </g>
      {scene === 'read' && <g transform="rotate(6 80 116)">
        <path fill="#5044dc" d="M22 94L77 104L135 88L127 137L79 149L31 141Z"/>
        <path fill="#fff" d="M24 89Q57 88 78 104Q98 87 133 84L124 132Q95 134 79 145Q61 134 33 136Z"/>
        <path fill="#dadcff" d="M78 104L79 145Q61 134 33 136L24 89Q57 88 78 104"/>
        <path d="M40 101l26 6m-24 3 26 6m-23 3 15 4m29-15 30-11m-29 19 26-9m-26 17 17-6" stroke="#9696cf" strokeWidth="3" strokeLinecap="round"/>
        <path d="M101 135l-1 16 6-5 5 3 1-16" fill="#ff7058"/>
        {[31,127].map(x=><ellipse key={x} cx={x} cy="117" rx="10" ry="12" fill={'url(#'+id+')'}/>)}
      </g>}
      {scene === 'books' && <g transform="rotate(-6 75 120)">
        {['#fc7967','#30cdb5','#8074fa'].map((c,i)=><g key={c} transform={'translate('+(i===1?25:14)+' '+(94+i*17)+')'}>
          <rect width="111" height="18" rx="6" fill={c}/>
          <path fill="#fffbeb" d="M32 4h79v10H32q-5-5 0-10"/>
          <path stroke="#fff" strokeWidth="3" d="M12 4v10m6-10v10"/>
        </g>)}
        <path fill="#ffc336" d="M92 117h12v20l-6-5-6 5Z"/>
      </g>}
      {scene === 'calendar' && <g transform="rotate(7 85 123)">
        <rect x="39" y="95" width="88" height="59" rx="10" fill="#dedfff"/>
        <rect x="39" y="91" width="88" height="59" rx="10" fill="white"/>
        <path fill="#ff675e" d="M39 109v-9q0-9 10-9h68q10 0 10 10v8Z"/>
        <path stroke="#37255b" strokeWidth="5" strokeLinecap="round" d="M56 88v10m52-10v10"/>
        {[0,1,2,3,4,5,6,7].map(i=><rect key={i} x={49+i%4*18} y={115+Math.floor(i/4)*15} width="12" height="10" rx="3" fill={i===6?'#5750ee':'#dbdbf7'}/>)}
        <circle cx="91" cy="135" r="12" fill="none" stroke="#ff675e" strokeWidth="3"/>
      </g>}
      {scene === 'search' && <g>
        <path d="M82 95l-37 43" stroke="#ffad25" strokeWidth="14" strokeLinecap="round"/>
        <circle cx="98" cy="73" r="28" fill="#8ef3ff" fillOpacity=".32" stroke="#211e50" strokeWidth="7"/>
        <circle cx="98" cy="73" r="27" fill="none" stroke="white" strokeWidth="3"/>
        <path d="M80 69q2-12 14-14" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round"/>
        <circle cx="50" cy="128" r="12" fill={'url(#'+id+')'}/>
      </g>}
      {scene === 'offline' && <g transform="translate(79 134)" fill="none" stroke="#fb764f" strokeWidth="7" strokeLinecap="round">
        <path d="M-36-19Q0-47 36-19M-21-6Q0-23 21-6M0 6v2"/>
        <path d="M-24-37L22 9" stroke="#ffbf21"/>
      </g>}
      {scene === 'saved' && <>
        <g fill={'url(#'+id+')'}><circle cx="17" cy="43" r="12"/><circle cx="138" cy="54" r="12"/></g>
        <circle cx="82" cy="124" r="26" fill="#00ae88" stroke="white" strokeWidth="4"/>
        <path d="M69 124l9 9 16-19" stroke="white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
        <path d="M10 15l5 7m18 87 6-10m93 19-6-8" stroke="#fe8067" strokeWidth="7"/>
      </>}
      <path d="M116 7l-5 11m20-1-10 8m16 7-11 1" stroke="#ffb628" strokeWidth="4" strokeLinecap="round"/>
    </svg>
  );
}
