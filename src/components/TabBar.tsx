import { type ReactNode, useEffect, useRef, useState } from "react";

/** A tab scrolls to a section of this page, or opens another page. */
type Tab = { label: string; icon: ReactNode } & ({ id: string; href?: undefined } | { id?: undefined; href: string });

// Pixel icons on a 24px grid, drawn like the sound toggle's speaker.
const TABS: readonly Tab[] = [
  {
    id: "programs",
    label: "Programs",
    icon: <path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z" />,
  },
  {
    id: "terminal",
    label: "Shell",
    icon: <path fillRule="evenodd" d="M2 4h20v16H2zM4 6v12h16V6zM6 9h2v2H6zm2 2h2v2H8zm-2 2h2v2H6zm6 1h6v2h-6z" />,
  },
  {
    href: "/ideas",
    label: "Ideas",
    icon: <path fillRule="evenodd" d="M8 2h8v2h2v2h2v8h-2v2h-2v2H8v-2H6v-2H4V6h2V4h2zm0 4v2H6v4h2v2h2v2h4v-2h2v-2h2V8h-2V6h-2V4h-4v2zM9 20h6v2H9z" />,
  },
  {
    id: "join",
    label: "Join",
    icon: <path fillRule="evenodd" d="M2 6h20v12H2zM4 8v8h10V8zm12 0v8h4V8zm-1 1h1v2h-1zm0 4h1v2h-1zM6 10h6v2H6zm0 3h4v1H6z" />,
  },
];

// The Events button sits in the middle slot, between the second and third tab.
const EVENTS_SLOT = 2;
const slotOf = (i: number) => (i < EVENTS_SLOT ? i : i + 1);

/**
 * Phone navigation, in the thumb zone: three section tabs and the Ideas page
 * around a raised Events button. Five slots is what fits a 390px screen, so
 * the stickers section has no tab. The ink block marks the section crossing
 * the middle of the screen and slides between tabs; none is marked over a
 * section without one.
 */
export function TabBar() {
  const [active, setActive] = useState<string | null>(null);
  // A tapped tab owns the marker until its smooth scroll ends, so the marker
  // goes straight there instead of visiting every section on the way.
  const held = useRef(false);
  const unhold = useRef<() => void>(() => {});

  useEffect(() => {
    // Every section is watched, with or without a tab, so the marker lets go
    // over the ones that have none (the hero, the stickers).
    const sections = document.querySelectorAll("main section[id]");
    const io = new IntersectionObserver(
      (entries) => {
        if (held.current) return;
        for (const e of entries) {
          if (e.isIntersecting) setActive(e.target.id);
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const el of sections) io.observe(el);
    return () => io.disconnect();
  }, []);

  const index = TABS.findIndex((t) => t.id === active);

  return (
    <nav className="tabbar" aria-label="Sections">
      <span
        className="tabbar-mark"
        aria-hidden="true"
        data-on={index >= 0 ? "" : undefined}
        style={{ translate: `${slotOf(Math.max(index, 0)) * 100}% 0` }}
      />
      {TABS.map((t, i) => (
        <a
          key={t.label}
          href={t.href ?? `#${t.id}`}
          className="tab"
          style={{ gridColumn: slotOf(i) + 1 }}
          aria-current={t.id && t.id === active ? "location" : undefined}
          data-sound="tap"
          onClick={() => {
            // Only a section tab scrolls this page.
            if (!t.id) return;
            unhold.current();
            held.current = true;
            setActive(t.id);
            // On scrollend, or after a timer for browsers without it and taps that don't scroll.
            const release = () => {
              held.current = false;
              window.clearTimeout(timer);
              window.removeEventListener("scrollend", release);
            };
            const timer = window.setTimeout(release, 1500);
            window.addEventListener("scrollend", release);
            unhold.current = release;
          }}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
            {t.icon}
          </svg>
          <span>{t.label}</span>
        </a>
      ))}
      <button
        type="button"
        className="tab tab-events"
        style={{ gridColumn: EVENTS_SLOT + 1 }}
        aria-haspopup="dialog"
        aria-controls="events"
        data-open-events
        data-sound="tap"
      >
        <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
          <path fillRule="evenodd" d="M3 5h18v16H3zM5 10v9h14v-9zM7 2h2v5H7zm8 0h2v5h-2zm-2 11h4v4h-4z" />
        </svg>
        <span>Events</span>
      </button>
    </nav>
  );
}
