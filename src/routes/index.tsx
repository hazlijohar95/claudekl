import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ClaudeFM } from "../components/ClaudeFM";
import { Clawd } from "../components/Clawd";
import { ClawdLanding } from "../components/ClawdLanding";
import { Clock } from "../components/Clock";
import { Events } from "../components/Events";
import { HeroTitle } from "../components/HeroTitle";
import { Join } from "../components/Join";
import { Kancil } from "../components/Kancil";
import { Programs } from "../components/Programs";
import { Skyline } from "../components/Skyline";
import { SoundToggle } from "../components/SoundToggle";
import { StickerRail } from "../components/StickerRail";
import { Stickers } from "../components/Stickers";
import { TabBar } from "../components/TabBar";
import { Terminal } from "../components/Terminal";
import { host, repo, siteName, siteUrl } from "../site";

export const Route = createFileRoute("/")({
  head: () => ({ links: [{ rel: "canonical", href: siteUrl }] }),
  component: Home,
});

/**
 * Numbers each [data-reveal] section's .rv parts in page order (--i, the
 * stagger step), and marks the section data-in the first time it reaches the
 * upper 65% of the screen, which starts its entrance (app.css, "section
 * entrances"). That test holds for sections of any height, unlike a share of
 * the section being visible. The parts are only hidden once this is running
 * (html.reveals), so if the script never runs the page still shows.
 */
function useSectionReveals() {
  useEffect(() => {
    document.documentElement.classList.add("reveals");
    const sections = document.querySelectorAll("[data-reveal]");
    for (const section of sections) {
      // Parts hidden at this width (desktop-only or phone-only) don't take a step.
      const parts = [...section.querySelectorAll<HTMLElement>(".rv")].filter((part) => part.getClientRects().length > 0);
      parts.forEach((part, i) => part.style.setProperty("--i", String(i)));
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute("data-in", "");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -35% 0px" },
    );
    for (const section of sections) io.observe(section);
    return () => io.disconnect();
  }, []);
}

/**
 * Marks the hero and each section data-offscreen while it's out of view, which
 * pauses its looping CSS animations (app.css). They wake a little before the
 * section scrolls back in.
 */
function usePauseOffscreen() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.target.toggleAttribute("data-offscreen", !e.isIntersecting);
      },
      { rootMargin: "120px 0px" },
    );
    for (const el of document.querySelectorAll("#hero, .section")) io.observe(el);
    return () => io.disconnect();
  }, []);
}

/**
 * Slides the header away while the page scrolls down and brings it back on
 * the way up, so a section can have the whole screen. Near the top, or while
 * focus is inside the header, it always shows.
 */
function useAutoHideBar() {
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>(".bar");
    if (!bar) return;
    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const delta = y - last;
      // Ignore jitter (iOS bounce, sub-pixel snaps); act on a real move.
      if (Math.abs(delta) < 8) return;
      const hide = delta > 0 && y > bar.offsetHeight && !bar.contains(document.activeElement);
      bar.toggleAttribute("data-hidden", hide);
      last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onFocus = () => bar.removeAttribute("data-hidden");
    window.addEventListener("scroll", onScroll, { passive: true });
    bar.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("scroll", onScroll);
      bar.removeEventListener("focusin", onFocus);
      cancelAnimationFrame(frame);
    };
  }, []);
}

function Home() {
  useSectionReveals();
  usePauseOffscreen();
  useAutoHideBar();
  const [poke, setPoke] = useState(0);
  const [clawdDance, setClawdDance] = useState(0);
  const [landing, setLanding] = useState(0);

  return (
    <>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header className="bar">
        <a href="/" className="logo" aria-label={`${siteName} home`}>
          <img src="/brand/logo/lockup.svg" alt="" width="640" height="120" fetchPriority="high" />
        </a>
        <nav aria-label="Sections">
          <a href="#terminal" data-sound="tap">
            Terminal
          </a>
          <a href="#programs" data-sound="tap">
            Programs
          </a>
          <a href="#stickers" data-sound="tap">
            Stickers
          </a>
          <a href="/ideas" data-sound="tap">
            Ideas
          </a>
        </nav>
        <Clock />
        <Events />
      </header>

      <main id="main">
        <div className="fold">
          <section id="hero" className="hero" aria-labelledby="hero-title">
            <div className="hero-meta">
              <ClaudeFM />
            </div>
            <div className="hero-head">
              <HeroTitle />
              <p className="hero-lede">
                Meetups, coworking and hands-on sessions for anyone building with Claude in KL.
              </p>
              <button
                type="button"
                className="btn btn-ink hero-cta"
                aria-haspopup="dialog"
                aria-controls="events"
                data-open-events
                data-sound="tap"
              >
                See upcoming events <span aria-hidden="true">→</span>
              </button>
            </div>
            <div className="hero-scene">
              <div className="sky">
                <Skyline className="skyline" />
                <ClawdLanding replay={landing} />
              </div>
            </div>
          </section>
        </div>

        <section id="terminal" className="section section-ink section-term" aria-labelledby="terminal-title" data-reveal>
          <h2 id="terminal-title" className="sr-only">
            Terminal
          </h2>
          <div className="term-stage">
            <Clawd className="clawd-track-term rv rv-drop" dance={clawdDance} />
            <Terminal
              onKancil={() => setPoke((p) => p + 1)}
              onClawd={() => setClawdDance((p) => p + 1)}
              onLanding={() => setLanding((p) => p + 1)}
            />
          </div>
        </section>

        <section id="programs" className="section" aria-labelledby="programs-title" data-reveal>
          <div className="section-head">
            <h2 id="programs-title" className="rv">
              Four ways <em>in.</em>
            </h2>
            <span className="hint rv">
              Tap a card ↻
            </span>
          </div>
          <Programs />
        </section>

        <section id="stickers" className="section section-clay" aria-labelledby="stickers-title" data-reveal>
          <div className="section-head">
            <h2 id="stickers-title" className="rv">
              Stickers. <em className="wide">Drag 'em.</em>
              <em className="narrow">Swipe 'em.</em>
            </h2>
            <span className="hint rv wide">↓ to download</span>
            <span className="hint rv narrow">Hold to save</span>
          </div>
          <Stickers />
          <StickerRail />
        </section>

        <Join />
      </main>

      <footer className="foot">
        <img
          src="/brand/logo/lockup-ivory.svg"
          alt={siteName}
          width="640"
          height="120"
          className="foot-logo"
          loading="lazy"
        />
        <span>{new URL(siteUrl).host}</span>
        <span>
          A Claude Community chapter<span className="foot-sep"> · </span>
          <span className="foot-place">Kuala Lumpur, MY</span>
        </span>
        <span>
          Hosted by {host.name},{" "}
          <a href={host.ambassadors} className="foot-link" target="_blank" rel="noopener">
            Claude Ambassador
          </a>
        </span>
        <a href={repo.url} data-sound="tap">
          Open source ↗
        </a>
        <span>Claude is a trademark of Anthropic.</span>
        <SoundToggle />
      </footer>

      <TabBar />
      <Peek poke={poke} />
    </>
  );
}

/**
 * Corner kancil, shown between the hero and the Join section so it never
 * covers the hero mascot, the Join tiles or the footer. Its own state, so
 * scrolling past those thresholds re-renders only this.
 */
function Peek({ poke }: { poke: number }) {
  const [heroGone, setHeroGone] = useState(false);
  const [joinNear, setJoinNear] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("hero");
    const join = document.getElementById("join");
    if (!hero || !join) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.target === hero) setHeroGone(!e.isIntersecting);
          else setJoinNear(e.isIntersecting);
        }
      },
      { threshold: 0.05 },
    );
    io.observe(hero);
    io.observe(join);
    return () => io.disconnect();
  }, []);

  // Hidden off-screen it's also inert, so Tab never lands on it.
  const shown = heroGone && !joinNear;
  return (
    <div className="peek" data-show={shown ? "" : undefined} inert={!shown}>
      <Kancil poke={poke} />
    </div>
  );
}
