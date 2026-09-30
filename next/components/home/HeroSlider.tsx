'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Icon from '@/components/storefront/Icon';
const ids = ['panorama', 'scrapbook', 'collage', 'night', 'spotlight'];
export default function HeroSlider({ slides, labels }: { slides: ReactNode[]; labels: string[] }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(true);
  const [interacting, setInteracting] = useState(false);
  const [visible, setVisible] = useState(true);
  const startX = useRef<number | null>(null);
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPaused(motion.matches);
    const visibility = () => setVisible(!document.hidden);
    update(); motion.addEventListener('change', update); document.addEventListener('visibilitychange', visibility);
    return () => { motion.removeEventListener('change', update); document.removeEventListener('visibilitychange', visibility); };
  }, []);
  const running = !paused && !interacting && visible;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setActive((current) => (current + 1) % slides.length), 6500);
    return () => clearInterval(timer);
  }, [running, active, slides.length]);
  function select(index: number) { setActive((index + slides.length) % slides.length); setPaused(true); }
  return <section className="hero-gallery container" aria-label="Ідеї для дитячої кімнати" aria-roledescription="карусель" onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)} onFocusCapture={() => setInteracting(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }} onKeyDown={(event) => { if (event.key === 'ArrowLeft') { event.preventDefault(); select(active - 1); } if (event.key === 'ArrowRight') { event.preventDefault(); select(active + 1); } }}>
    <h1 className="sr-only">BabyKangaroo — меблі для щасливого дитинства</h1>
    <div className="hero-stage" onTouchStart={(event) => { startX.current = event.touches[0].clientX; }} onTouchEnd={(event) => { if (startX.current !== null) { const distance = event.changedTouches[0].clientX - startX.current; if (Math.abs(distance) > 60) select(active + (distance < 0 ? 1 : -1)); startX.current = null; } }}>
      {slides.map((slide, index) => <article key={ids[index]} className={`hero-panel hero-panel--${ids[index]}${index === active ? ' is-active' : ''}`} role="group" aria-roledescription="слайд" aria-label={`${index + 1} з ${slides.length}: ${labels[index]}`} aria-hidden={index !== active} inert={index !== active}>{slide}</article>)}
    </div>
    <div key={`${active}-${running}`} className={`hero-progress${running ? ' is-running' : ''}`} aria-hidden="true"><span /></div>
    <div className="hero-controls" aria-label="Керування слайдами"><div className="hero-control-intro"><span className="hero-control-index" aria-hidden="true">0{active + 1} <span>/ 0{slides.length}</span></span><span className="hero-control-caption">Знайдіть свій маленький світ</span></div><div className="hero-tabs" aria-label="Вибрати історію">{labels.map((label, index) => <button key={ids[index]} onClick={() => select(index)} aria-label={`Слайд ${index + 1}: ${label}`} aria-current={index === active}><span className="hero-tab-dot" /><span>{label}</span></button>)}</div><div className="hero-arrows"><button onClick={() => setPaused(!paused)} aria-label={paused ? 'Увімкнути зміну слайдів' : 'Призупинити зміну слайдів'} aria-pressed={paused}><Icon name={paused ? 'play' : 'pause'} /></button><button onClick={() => select(active - 1)} aria-label="Попередній слайд"><Icon name="arrow-left" /></button><button onClick={() => select(active + 1)} aria-label="Наступний слайд"><Icon name="arrow-right" /></button></div></div>
    <span className="sr-only" role="status" aria-live={running ? 'off' : 'polite'}>{labels[active]}</span>
  </section>;
}
