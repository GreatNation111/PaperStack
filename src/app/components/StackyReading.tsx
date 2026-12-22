import { useId } from 'react';

export function StackyReading({ pro }: { pro: boolean }) {
  const id = useId();
  const coat = pro ? ['#fff2b7','#e9a62b','#985410'] : ['#aea7ff','#494ce7','#10154f'];
  return (
    <svg className="folio-reader" viewBox="0 0 154 160" aria-hidden="true">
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
        <path d="M71 88q8 8 17 0" stroke="white" strokeWidth="3.4" strokeLinecap="round" fill="none"/>
        <g stroke="#171739" strokeWidth="3.3" fill="none"><circle cx="61" cy="70" r="16"/><circle cx="98" cy="70" r="16"/><path d="M77 69q3-3 5 0m-37-2-15-4m84 6 13-5"/></g>
      </g>
      <g transform="rotate(6 80 116)">
        <path fill="#5044dc" d="M22 94L77 104L135 88L127 137L79 149L31 141Z"/>
        <path fill="#fff" d="M24 89Q57 88 78 104Q98 87 133 84L124 132Q95 134 79 145Q61 134 33 136Z"/>
        <path fill="#dadcff" d="M78 104L79 145Q61 134 33 136L24 89Q57 88 78 104"/>
        <path d="M40 101l26 6m-24 3 26 6m-23 3 15 4m29-15 30-11m-29 19 26-9m-26 17 17-6" stroke="#9696cf" strokeWidth="3" strokeLinecap="round"/>
        <path d="M101 135l-1 16 6-5 5 3 1-16" fill="#ff7058"/>
        {[31,127].map(x=><ellipse key={x} cx={x} cy="117" rx="10" ry="12" fill={'url(#'+id+')'}/>)}
      </g>
      <path d="M116 7l-5 11m20-1-10 8m16 7-11 1" stroke="#ffb628" strokeWidth="4" strokeLinecap="round"/>
    </svg>
  );
}
