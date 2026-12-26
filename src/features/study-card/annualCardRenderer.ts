import type { AnnualCardModel } from '@/lib/annualWrapped';
import { colors, edge, login } from '@/app/components/paperWaves';

const W=1080,H=1920;
const ink='#F9F4FF', dark='#10134C', pale='#CFA5FF';
const sans='Inter, sans-serif', mono='"DM Mono", monospace';
const shortLabels:Record<string,string>={papers:'Past papers',days:'Active days',streak:'Longest streak · days',courses:'Courses explored',stacky:'Stacky requests',downloads:'Saved offline',saved:'Bookmarked courses',contributions:'Papers contributed'};
export function annualCardAccessibleText(model:AnnualCardModel){
  return ['PaperStack Wrapped',model.sessionLabel,model.dateLabel,model.name,model.department,model.school,model.level,
    model.preview?'Sample preview, not student data':'',model.sparse?(model.incomplete?'Not enough recorded activity for a full recap':'No activity recorded in this session'):null,
    ...model.stats.map(s=>s.display+' '+s.label),model.topCourse?model.topCourse.label+': '+model.topCourse.papers+' distinct papers opened':null,model.inviteCode?'Invite code '+model.inviteCode:null,'paperstack.ng'].filter(Boolean).join('. ');
}

export function drawAnnualCard(canvas:HTMLCanvasElement,model:AnnualCardModel) {
  const ctx=canvas.getContext('2d');if(!ctx)return;
  canvas.width=W;canvas.height=H;
  const text=(value:string,x:number,y:number,size:number,weight:number,color=ink,maxWidth=920,align:CanvasTextAlign='left',family=sans)=>{
    if(!value)return;
    ctx.font=`${weight} ${size}px ${family}`;ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillStyle=color;
    const natural=ctx.measureText(value).width;if(natural>maxWidth){size=Math.max(14,Math.floor(size*maxWidth/natural));ctx.font=`${weight} ${size}px ${family}`;}
    ctx.fillText(value,x,y,maxWidth);
  };
  const rule=(y:number)=>{ctx.beginPath();ctx.moveTo(74,y);ctx.lineTo(1006,y);ctx.strokeStyle='#8479C7';ctx.globalAlpha=.55;ctx.lineWidth=2;ctx.stroke();ctx.globalAlpha=1;};
  ctx.fillStyle=dark;ctx.fillRect(0,0,W,H);
  // Sweeping layered paper ribbon, using the original auth curves verbatim.
  // Let the colors carry the artwork rather than hiding them beneath panels.
  ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
  ctx.translate(-110,670);ctx.rotate(-Math.PI*.17);ctx.scale(3.65,3.1);ctx.translate(-30,-75);
  login.slice(0,7).forEach((row,i)=>{
    const [a,b]=colors[i];const g=ctx.createLinearGradient(0,0,400,400);g.addColorStop(0,a);g.addColorStop(1,b);ctx.fillStyle=g;ctx.fill(new Path2D(edge(row)));
  });ctx.restore();
  // Editorial text remains on a contrast-controlled side of the ribbon.
  const veil=ctx.createLinearGradient(0,0,W,0);veil.addColorStop(0,dark);veil.addColorStop(.42,'#10134CE8');veil.addColorStop(.72,'#10134C20');veil.addColorStop(1,'#10134C00');ctx.fillStyle=veil;ctx.fillRect(0,0,W,H);
  const bottom=ctx.createLinearGradient(0,1150,0,1700);bottom.addColorStop(0,'#10134C00');bottom.addColorStop(.5,'#10134CEB');bottom.addColorStop(1,dark);ctx.fillStyle=bottom;ctx.fillRect(0,1150,W,770);
  // Wordmark uses original monochrome stack artwork.
  ctx.save();ctx.translate(76,74);ctx.scale(.145,.145);ctx.fillStyle=ink;
  [
    'M157 13C198 43 244 77 287 93C246 114 198 135 156 146C149 148 143 145 136 140C100 116 66 90 33 65L157 13Z',
    'M33 99L48 92L155 163L273 111L287 120L155 184L33 99Z',
    'M33 131L48 124L155 195L273 142L287 151L155 216L33 131Z',
    'M33 163L48 156L155 228L273 174L287 183L155 249L33 163Z',
    'M48 192L150 263C142 284 138 304 135 324L33 256C35 234 40 212 48 192Z',
  ].forEach(d=>ctx!.fill(new Path2D(d)));ctx.restore();
  text('PaperStack',131,113,40,800,ink,440);
  text(model.preview?'SAMPLE PREVIEW':'ANNUAL RECAP',1006,109,23,600,ink,350,'right',mono);
  rule(153);
  text(model.sparse?'MY YEAR':'THE YEAR',70,288,122,900,ink,942);
  text(model.sparse?'UNFOLDED.':'I SHOWED UP.',70,406,106,900,ink,942);
  text(model.name,76,475,38,800,ink,928);
  text([model.department,model.level,model.school].filter(Boolean).join(' · '),76,521,23,500,'#E6DCFF',926);
  text(model.sessionLabel.toUpperCase(),76,606,27,700,ink,928,'left',mono);
  text(model.dateLabel,76,644,23,500,'#DAD1FF',928,'left',mono);
  text(model.sparse?'THE NEXT CHAPTER':'MY PAPERSTACK WRAPPED',76,758,24,700,pale,927,'left',mono);
  if(model.hero.numeric){
    const value=model.hero.display;
    const size=value.length>6?155:value.length>4?205:365;
    text(value,68,1065,size,900,ink,920);
    text(model.hero.label,76,1144,46,800,ink,920);
  }else{
    text('A FRESH',76,932,126,900,ink,875);
    text('PAGE.',76,1055,155,900,pale,875);
    text(model.incomplete?'Not enough recorded activity for a full recap.':'No activity recorded in this session.',76,1144,31,600,ink,928);
  }
  rule(1210);
  const supporting=model.support.slice(0,4);
  if(supporting.length){
    const columns=supporting.length===1?1:2;
    const cw=934/columns;
    const h=supporting.length>2?142:170;
    supporting.forEach((s,i)=>{
      const x=76+(i%columns)*cw,y=1248+Math.floor(i/columns)*h;
      text(s.display,x,y+61,66,850,ink,cw-30);
      text(shortLabels[s.id]||s.label,x,y+101,25,600,'#DAD1FF',cw-30);
    });
  }else{
    text(model.sparse?'The next chapter is yours to write.':'Small steps count.',75,1328,43,800,ink,927);
    text('Keep showing up for the work.',75,1382,28,500,pale,927);
  }
  rule(1538);
  if(model.topCourse){
    text('MOST OPENED PAPERS',76,1581,20,700,pale,880,'left',mono);
    text(model.topCourse.label,76,1626,35,800,ink,655);
    text(model.topCourse.papers+' papers',1006,1626,29,700,ink,260,'right');
  }else{
    text('Recorded activity only.',74,1589,30,600,'#DAD1FF',925);
    text('Not an academic grade or full study history.',74,1629,22,500,'#DAD1FF',925);
  }
  rule(1668);
  text('READ IT BEFORE',74,1738,44,900,ink,927);
  text('YOU WRITE IT.',74,1793,44,900,pale,927);
  text(model.inviteHost||'paperstack.ng',74,1860,34,800,ink,540);
  text(model.preview?'SAMPLE DATA':model.inviteCode?'JOIN '+model.inviteCode:'Make your own recap',1006,1860,23,600,pale,420,'right',mono);
}
