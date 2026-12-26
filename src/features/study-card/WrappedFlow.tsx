import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, X, Pause, Play, Share2, RotateCcw, ArrowUpRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { annualChapters, annualShareMessage, type AnnualCardModel, type AnnualChapter } from '@/lib/annualWrapped';
import { lightHaptic } from '@/lib/haptics';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { toast } from '@/lib/toast';
import { PaperStackLogo } from '@/app/components/PaperStackLogo';
import { StudyCardFace } from './StudyCardFace';
import { WrappedWaves } from './WrappedWaves';
import { renderCardPng, shareCardPng } from './shareCard';
import type { createWrappedTracker } from './wrappedClient';
import { CARD_THEMES, REST_TILT } from './themes';
import './cardFonts';
import './studyCard.css';

function FitCard({model}: {model:AnnualCardModel}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width,setWidth] = useState(240);
  useEffect(()=>{
    const node=ref.current;if(!node)return;
    const measure=()=>setWidth(Math.max(1,Math.floor(Math.min(node.clientWidth,node.clientHeight*1080/1920))));
    measure();const observer=new ResizeObserver(measure);observer.observe(node);return()=>observer.disconnect();
  },[]);
  return <div ref={ref} className="ps-wrapped-fit"><StudyCardFace model={model} theme={CARD_THEMES[0]} tilt={REST_TILT} width={width}/></div>;
}

function AnimatedCounter({value, reduced, paused}: {value:number; reduced:boolean; paused:boolean}) {
  const [shown,setShown] = useState(reduced ? value : 0);
  const elapsed=useRef(0);
  useEffect(()=>{
    if(reduced){setShown(value);return;}
    if(paused)return;
    let frame=0,last=performance.now();
    const tick=(now:number)=>{elapsed.current+=Math.min(64,now-last);last=now;const progress=Math.min(1,elapsed.current/850);setShown(Math.round(value*(1-(1-progress)**3)));if(progress<1)frame=requestAnimationFrame(tick);};
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[value,reduced,paused]);
  return <><span aria-hidden="true">{shown.toLocaleString('en-NG')}</span><span className="sr-only">{value.toLocaleString('en-NG')}</span></>;
}

function BrandMark(){return <span className="ps-wrapped-brand"><PaperStackLogo className="size-6" /><span>PaperStack</span></span>;}

function ChapterArt({chapter,model}: {chapter:AnnualChapter;model:AnnualCardModel}) {
  switch(chapter.type){
    case 'papers': return <div className="ps-wrapped-art ps-paper-art" aria-hidden>
      <span className="ps-page-sheet ps-page-back"/><span className="ps-page-sheet ps-page-mid"/>
      <span className="ps-page-sheet ps-page-front"><i/><i/><i/><i/></span>
      <span className="ps-art-spark spark-one">✳</span><span className="ps-art-spark spark-two">✦</span>
    </div>;
    case 'days': return <div className="ps-wrapped-art ps-day-art" aria-hidden>
      <div className="ps-orbit-ring ring1"/><div className="ps-orbit-ring ring2"/><div className="ps-orbit-ring ring3"/>
      {Array.from({length:12},(_,i)=><span key={i} className="ps-orbit-point" style={{'--angle':i*30+'deg','--i':i} as React.CSSProperties}/>)}
      <span className="ps-art-spark spark-one">✦</span>
    </div>;
    case 'courses':return <div className="ps-wrapped-art ps-course-art" aria-hidden>
      {['#cfa5ff','#686aff','#7ddcff','#ffb6ea'].map((color,i)=><div key={color} style={{'--book-color':color,'--i':i} as React.CSSProperties} className="ps-book"><span/><span/><span/></div>)}
    </div>;
    case 'stacky':return <div className="ps-wrapped-art ps-stacky-art" aria-hidden>
      <div className="ps-stacky-orb"/><div className="ps-stacky-ring ring1"/><div className="ps-stacky-ring ring2"/><span className="ps-art-spark spark-one">✳</span><span className="ps-art-spark spark-two">✦</span>
    </div>;
    case 'toolkit':return <div className="ps-wrapped-art ps-toolkit-art" aria-hidden><WrappedWaves variant="toolkit"/></div>;
    case 'intro': return <div className="ps-wrapped-art ps-intro-art" aria-hidden><WrappedWaves /><div className="ps-intro-outline"/><span className="ps-art-spark spark-one">✦</span></div>;
    case 'quiet':return <div className="ps-wrapped-art ps-quiet-art" aria-hidden><WrappedWaves variant="quiet"/><div className="ps-quiet-page"/></div>;
    default:return null;
  }
}

function Chapter({chapter,model,reduced,paused}: {chapter:AnnualChapter;model:AnnualCardModel;reduced:boolean;paused:boolean}) {
  const stat=chapter.stat;
  const valueLen=stat?.value.toLocaleString('en-NG').length||0;
  const counter=stat ? <div className={'ps-wrapped-count '+(valueLen>5?'ps-count-small':valueLen>3?'ps-count-medium':'')}><AnimatedCounter key={chapter.id} value={stat.value} reduced={reduced} paused={paused}/></div>:null;
  return <section className={'ps-wrapped-chapter ps-chapter-'+chapter.type} aria-label={chapter.title.replace('\n',' ')} data-paused={paused}>
    <ChapterArt chapter={chapter} model={model}/>
    <div className="ps-wrapped-content">
      <div className="ps-wrapped-kicker">{chapter.kicker}</div>
      {chapter.type==='intro' ? <>
        <div className="ps-wrapped-session-pill">{model.sessionLabel}</div>
        <h1 className="ps-wrapped-intro-title">Your year.<br/><em>Unfolded.</em></h1>
        <p className="ps-wrapped-intro-name">{model.firstName==='Hey'?'Your story starts here.':model.firstName+', this is yours.'}</p>
        <p className="ps-wrapped-caption">{model.dateLabel}</p>
      </> : chapter.type==='quiet' ? <>
        <h1 className="ps-wrapped-quiet-title">A fresh<br/><em>page.</em></h1><p className="ps-wrapped-caption">{chapter.caption}</p>
      </> : <>
        <h1 className="ps-wrapped-chapter-title">{chapter.title}</h1>
        {counter}
        {stat && <p className="ps-wrapped-stat-label">{stat.label}</p>}
        {chapter.type==='courses' && model.topCourse && <div className="ps-wrapped-top-course"><span>MOST OPENED PAPERS</span><strong>{model.topCourse.label}</strong><small>{model.topCourse.papers.toLocaleString('en-NG')} distinct papers</small></div>}
        {chapter.items && chapter.items.length>0 && <div className={'ps-wrapped-metric-grid '+(chapter.type==='days'?'ps-wrapped-streak':'')}>{chapter.items.map(item=><div key={item.id} className="ps-wrapped-mini"><strong>{item.display}{item.id==='streak'?' days':''}</strong><span>{item.label}</span></div>)}</div>}
        <p className="ps-wrapped-caption">{chapter.type==='courses' && model.topCourse ? 'Most distinct papers opened, not your best grade.' : chapter.caption}</p>
      </>}
    </div>
  </section>;
}

export function WrappedFlow({model,onBack,sharing=true,tracker=null,analytics=false}: {model:AnnualCardModel;onBack:()=>void;sharing?:boolean;tracker?:ReturnType<typeof createWrappedTracker>|null;analytics?:boolean}) {
  const reduced=usePrefersReducedMotion();
  const chapters=useMemo(()=>annualChapters(model),[model]);
  const [index,setIndex]=useState(0);
  const [paused,setPaused]=useState(false);
  const [held,setHeld]=useState(false);
  const [hidden,setHidden]=useState(false);
  const [progress,setProgress]=useState(0);
  const [exporting,setExporting]=useState(false);
  const [ready,setReady]=useState(false);
  const exportBusy=useRef(false), preparedBlob=useRef<Blob|null>(null);
  const elapsed=useRef(0);
  const pointer=useRef<{at:number;x:number;y:number}|null>(null);
  const chapter=chapters[Math.min(index,chapters.length-1)];
  const stopped=paused||held||hidden||reduced;
  const isCard=chapter.type==='recap';
  const last=chapters.length-1;
  const go=(next:number)=>{const n=Math.min(last,Math.max(0,next));if(n===index)return;elapsed.current=0;setProgress(0);setIndex(n);setHeld(false);lightHaptic();};
  useEffect(()=>{if(analytics)tracker?.record('view');},[tracker,analytics]);
  useEffect(()=>{if(analytics&&isCard)tracker?.record('finish');},[tracker,analytics,isCard]);
  useEffect(()=>{
    const onVisibility=()=>setHidden(document.visibilityState!=='visible');
    document.addEventListener('visibilitychange',onVisibility);onVisibility();
    return()=>document.removeEventListener('visibilitychange',onVisibility);
  },[]);
  useEffect(()=>{
    if(stopped||isCard)return;
    let frame=0,lastTime=performance.now(), lastPaint=0;
    const tick=(now:number)=>{elapsed.current+=Math.min(100,now-lastTime);lastTime=now;const p=Math.min(1,elapsed.current/chapter.duration);if(now-lastPaint>30||p===1){setProgress(p);lastPaint=now;}if(p===1)go(index+1);else frame=requestAnimationFrame(tick);};
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[index,stopped,isCard,chapter.duration]);
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='ArrowRight'){e.preventDefault();go(index+1);}
      if(e.key==='ArrowLeft'){e.preventDefault();go(index-1);}
      if(e.key==='Escape'){e.preventDefault();onBack();}
      if(e.code==='Space' && !['BUTTON','INPUT','A'].includes((e.target as HTMLElement)?.tagName)){e.preventDefault();setPaused(v=>!v);}
    };
    window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);
  },[index,last,onBack]);
  useEffect(()=>{
    if(!isCard||!sharing||model.preview)return;
    let cancelled=false; preparedBlob.current=null;setReady(false);
    void renderCardPng(model).then(blob=>{if(!cancelled){preparedBlob.current=blob;setReady(true);}}).catch(()=>{if(!cancelled)setReady(true);});
    return()=>{cancelled=true;};
  },[model,isCard,sharing]);
  async function share(){
    if(exportBusy.current||!sharing||model.preview)return;
    exportBusy.current=true;setExporting(true);
    const shareId=tracker?.shareId();if(shareId)tracker?.record('attempt',shareId);lightHaptic(16);
    try{const blob=preparedBlob.current||await renderCardPng(model);const result=await shareCardPng(blob,annualShareMessage(model));if(shareId)tracker?.record(result,shareId);if(result==='downloaded')toast.success('Download requested. Check your files.');if(result==='shared')lightHaptic(18);}
    catch(error){if(shareId)tracker?.record('failed',shareId);toast.error('Could not prepare the image. Try again.');}
    finally{exportBusy.current=false;setExporting(false);}
  }
  const down=(e:PointerEvent<HTMLElement>)=>{if(isCard||e.button!==0)return;pointer.current={at:performance.now(),x:e.clientX,y:e.clientY};setHeld(true);};
  const up=(e:PointerEvent<HTMLElement>)=>{setHeld(false);const start=pointer.current;pointer.current=null;if(!start||isCard||performance.now()-start.at>360||Math.hypot(e.clientX-start.x,e.clientY-start.y)>16)return;const box=e.currentTarget.getBoundingClientRect();go(index+(e.clientX-box.left<box.width*.32?-1:1));};
  return <div className="ps-wrapped-root" data-theme={chapter.type} data-reduced={reduced}>
    <div className="ps-wrapped-stage" data-paused={stopped}>
      <header className="ps-wrapped-header">
        <div className="ps-wrapped-bars" aria-label={'Story '+(index+1)+' of '+chapters.length}>
          {chapters.map((item,i)=><span key={item.id} aria-hidden><i style={{width:(i<index||i===index&&(reduced||isCard)?100:i===index?progress*100:0)+'%'}}/></span>)}
        </div>
        <div className="ps-wrapped-topbar">
          <button type="button" className="ps-wrapped-icon" onClick={onBack} aria-label="Close Wrapped"><X size={22}/></button>
          <BrandMark/>
          {model.preview?<span className="ps-wrapped-preview">SAMPLE</span>:null}
          {!isCard&&!reduced && <button type="button" className="ps-wrapped-icon" onClick={()=>setPaused(v=>!v)} aria-label={paused?'Play story':'Pause story'}>{paused?<Play size={19}/>:<Pause size={19}/>}</button>}
          {!isCard?<button type="button" className="ps-wrapped-skip" onClick={()=>go(last)}>Skip</button>:<span className="ps-wrapped-index">{index+1}/{chapters.length}</span>}
        </div>
      </header>
      <main className="ps-wrapped-main" onPointerDown={down} onPointerUp={up} onPointerLeave={()=>{setHeld(false);pointer.current=null;}} onPointerCancel={()=>{setHeld(false);pointer.current=null;}}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div className="ps-wrapped-slide" key={chapter.id} initial={reduced?false:{opacity:0,scale:.975,y:12}} animate={{opacity:1,scale:1,y:0}} exit={reduced?undefined:{opacity:0,scale:1.025,y:-10}} transition={{duration:reduced?0:.28,ease:[.22,1,.36,1]}}>
            {isCard?<section className="ps-wrapped-recap" aria-label="Your shareable Wrapped card">
              <div className="ps-wrapped-recap-heading"><span className="ps-wrapped-kicker">THE TAKEAWAY</span><h1>Your story to share.</h1></div>
              <FitCard model={model}/>
              {model.preview ? <p className="ps-wrapped-preview-note">Admin preview · sample data only</p> : sharing ? <button type="button" className="ps-wrapped-share" onClick={()=>void share()} disabled={exporting||!ready}><Share2 size={19}/>{exporting||!ready?'Preparing…':'Share my Wrapped'}<ArrowUpRight size={18}/></button> : <p className="ps-wrapped-preview-note">Sharing is turned off for this event.</p>}
            </section>:<Chapter chapter={chapter} model={model} reduced={reduced} paused={stopped}/>}
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="ps-wrapped-footer">
        <button type="button" className="ps-wrapped-icon" disabled={index===0} onClick={()=>go(index-1)} aria-label="Previous chapter"><ChevronLeft size={23}/></button>
        <span>{isCard?'Your academic session, in one card.':reduced?'Use next to continue':paused?'Paused':(index+1)+' / '+chapters.length+' · Tap to advance'}</span>
        <button type="button" className="ps-wrapped-icon" onClick={()=>go(isCard?0:index+1)} aria-label={isCard?'Replay Wrapped':'Next chapter'}>{isCard?<RotateCcw size={20}/>:<ChevronRight size={23}/>}</button>
      </footer>
    </div>
  </div>;
}
