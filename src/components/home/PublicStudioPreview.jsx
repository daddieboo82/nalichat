import { useEffect, useRef, useState } from 'react';
import { Play, Square, Music } from 'lucide-react';
import { trackProductEvent } from '@/lib/productAnalytics';

// Short, original synthesized demonstration; no microphone, upload or account.
export default function PublicStudioPreview() {
  const [playing, setPlaying] = useState(false);
  const [level, setLevel] = useState(65);
  const [error, setError] = useState('');
  const active = useRef(null);
  const volume = useRef(65);
  const stop = () => {
    const current = active.current;
    active.current = null;
    if (current) {
      clearTimeout(current.timer);
      current.context.close().catch(() => {});
    }
    setPlaying(false);
  };
  useEffect(() => () => {
    const current = active.current;
    active.current = null;
    if (current) { clearTimeout(current.timer); current.context.close().catch(() => {}); }
  }, []);
  async function play() {
    if (active.current) return;
    setError('');
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) { setError('Audio preview is unavailable on this browser.'); return; }
    let current;
    try {
      const context = new AudioContext();
      current = {context,gain:null,timer:null};
      active.current = current;
      setPlaying(true);
      const gain = context.createGain();
      current.gain = gain;
      gain.gain.value = volume.current / 100 * .18;
      gain.connect(context.destination);
      await context.resume();
      if (active.current !== current) return;
      const start = context.currentTime + .04;
      for (let i=0;i<16;i++) {
        const osc=context.createOscillator(), envelope=context.createGain();
        osc.type='triangle'; osc.frequency.value=[261.63,329.63,392,523.25,220,329.63,440,523.25][i%8];
        const when=start+i*.25;
        envelope.gain.setValueAtTime(0,when); envelope.gain.linearRampToValueAtTime(.7,when+.015); envelope.gain.exponentialRampToValueAtTime(.001,when+.23);
        osc.connect(envelope); envelope.connect(gain); osc.start(when); osc.stop(when+.24);
      }
      setPlaying(true);
      current.timer=setTimeout(()=>{if(active.current===current)stop();},4100);
      trackProductEvent('homepage_demo_click',{source:'public_studio_preview',cta:'play_sample'});
    } catch {
      if (active.current===current) {stop();setError('Unable to play the preview. Try again.');}
    }
  }
  function changeLevel(event) {
    const next=Number(event.target.value); volume.current=next;setLevel(next);
    const current=active.current;
    if(current?.gain)current.gain.gain.setTargetAtTime(next/100*.18,current.context.currentTime,.02);
  }
  return <section aria-label="Interactive Studio preview" className="rounded-2xl border border-primary/30 bg-card/80 p-4 shadow-sm sm:p-5">
    <div className="flex items-center gap-2"><Music className="h-5 w-5 text-primary" aria-hidden="true"/><h2 className="font-heading text-lg font-bold">Try the Studio sound preview</h2></div>
    <p className="mt-1 text-sm text-muted-foreground">Play an original sample and adjust its volume. No account or microphone needed.</p>
    <div aria-hidden="true" className="my-4 flex h-14 items-center gap-1 overflow-hidden rounded-xl bg-background/70 px-3">{Array.from({length:32},(_,i)=><span key={i} className={`flex-1 rounded-full ${playing?'bg-primary':'bg-primary/40'}`} style={{height:`${20+((i*17+11)%75)}%`}}/>)}</div>
    <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={playing?stop:play} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">{playing?<Square className="h-4 w-4"/>:<Play className="h-4 w-4"/>}{playing?'Stop sample':'Play sample'}</button><label className="flex min-w-28 flex-1 flex-col gap-1 text-xs text-muted-foreground">Volume {level}%<input type="range" min="0" max="100" value={level} onChange={changeLevel} className="w-full accent-primary"/></label></div>
    {error&&<p role="alert" className="mt-2 text-sm text-muted-foreground">{error}</p>}
  </section>;
}
