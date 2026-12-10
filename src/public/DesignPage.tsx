import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { PublicLayout } from './PublicSite';
import { HomeHero, ToolsThatSpeakElt } from './HomeTop';
import home from './design-pages/home.html?raw';
import homeCss from './design-pages/home.css?raw';
import explore from './design-pages/explore.html?raw';
import exploreCss from './design-pages/explore.css?raw';
import learning from './design-pages/learning.html?raw';
import learningCss from './design-pages/learning.css?raw';
import schools from './design-pages/schools.html?raw';
import schoolsCss from './design-pages/schools.css?raw';
import pricing from './design-pages/pricing.html?raw';
import pricingCss from './design-pages/pricing.css?raw';
import about from './design-pages/about.html?raw';
import aboutCss from './design-pages/about.css?raw';
import help from './design-pages/help.html?raw';
import helpCss from './design-pages/help.css?raw';
import contact from './design-pages/contact.html?raw';
import contactCss from './design-pages/contact.css?raw';
import ai from './design-pages/ai.html?raw';
import aiCss from './design-pages/ai.css?raw';

const PAGES = {
  home: [home, homeCss], explore: [explore, exploreCss], learning: [learning, learningCss],
  schools: [schools, schoolsCss], pricing: [pricing, pricingCss], about: [about, aboutCss],
  help: [help, helpCss], contact: [contact, contactCss], ai: [ai, aiCss],
} as const;

export type DesignPageName = keyof typeof PAGES;

export function DesignPage({ page, lead, drop }: { page: DesignPageName; lead?: ReactNode; drop?: string }) {
  const navigate = useNavigate();
  const [full, css] = PAGES[page];
  // A page being rebuilt section by section: its new React sections come first (lead) and the old
  // section they replace is left out (drop, the section's class).
  const html = drop ? full.replace(new RegExp(`<section[^>]*class="${drop}"[\\s\\S]*?</section>\\s*`), '') : full;
  const main = useRef<HTMLElement>(null);
  // Product recordings: load and play only while on screen. With reduced motion they stay as
  // their still picture and get the browser's controls, so they play only when asked.
  useEffect(() => {
    const videos = [...(main.current?.querySelectorAll<HTMLVideoElement>('video[data-demo]') ?? [])];
    if (!videos.length) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (still || typeof IntersectionObserver === 'undefined') {
      videos.forEach((v) => { v.controls = true; v.preload = 'none'; });
      return;
    }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      const v = e.target as HTMLVideoElement;
      if (e.isIntersecting) { if (v.preload === 'none') v.preload = 'auto'; void v.play().catch(() => { v.controls = true; }); }
      else v.pause();
    }), { rootMargin: '120px 0px', threshold: 0.25 });
    videos.forEach((v) => io.observe(v));
    return () => io.disconnect();
  }, [page]);
  const followInternalLink = (event: MouseEvent<HTMLElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    event.preventDefault();
    if (url.pathname === window.location.pathname && url.hash) {
      document.getElementById(url.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
    } else {
      navigate(url.pathname + url.search + url.hash);
    }
  };
  return <PublicLayout><style>{css}</style><main ref={main} id="public-main" className={`pub-design pub-design-${page}`} onClick={followInternalLink}>{lead}<div className="pub-design-body" dangerouslySetInnerHTML={{ __html: html }} /></main></PublicLayout>;
}

export const DesignHome = () => <DesignPage page="home" drop="hm-hero" lead={<><HomeHero /><ToolsThatSpeakElt /></>} />;
export const DesignExplore = () => <DesignPage page="explore" />;
export const DesignLearning = () => <DesignPage page="learning" />;
export const DesignSchools = () => <DesignPage page="schools" />;
export const DesignPricing = () => <DesignPage page="pricing" />;
export const DesignAbout = () => <DesignPage page="about" />;
export const DesignHelp = () => <DesignPage page="help" />;
export const DesignContact = () => <DesignPage page="contact" />;
export const DesignAi = () => <DesignPage page="ai" />;
