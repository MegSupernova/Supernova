import { gsap } from 'gsap';
import { SplitText } from "gsap/SplitText";
import { ScrollTrigger } from 'gsap/ScrollTrigger';
gsap.registerPlugin(SplitText);
gsap.registerPlugin(ScrollTrigger);


export function setupClientHeroHome() { 
  let selectors = ['.HeroHome__Hi', '.HeroHome__Span', '.HeroHome__Title', '.HeroHome__FD']
  gsap.set(selectors, {opacity: 1});

  selectors.forEach((selector) => {
    const el = document.querySelector(selector);
    if (!el) return;


    // Con autoSplit SplitText rifà lo split quando i font finiscono di caricarsi
    // (o al resize): l'animazione va creata in onSplit, altrimenti anima le
    // vecchie righe, che vengono sostituite, e il titolo compare senza entrata.
    SplitText.create(el, {
      type: "lines",
      linesClass: "line",
      autoSplit: true,
      onSplit: (self) =>
        gsap.from(self.lines, {
          duration: 0.6,
          yPercent: 100,
          opacity: 0,
          stagger: 0.05,
          ease: "power2.out",
        }),
    })
  }); 
}