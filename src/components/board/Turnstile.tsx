import { useEffect, useRef, useState } from "react";

type TurnstileApi = {
  render(
    el: HTMLElement,
    options: { sitekey: string; callback: (token: string) => void; "expired-callback": () => void; "error-callback": () => void },
  ): string;
  remove(widget: string): void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | undefined;

function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    const failed = () => {
      // Not kept, so the next widget tries again.
      loading = undefined;
      script.remove();
      reject(new Error("Turnstile did not load"));
    };
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : failed());
    script.onerror = failed;
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Cloudflare's "are you human" check. Hands up a token once it passes, and
 * null when that token expires. A token works once: remount (change `key`)
 * to get another.
 */
export function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (token: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let widget: string | undefined;
    let gone = false;
    loadTurnstile().then(
      (api) => {
        if (gone || !box.current) return;
        widget = api.render(box.current, {
          sitekey: siteKey,
          callback: (token) => {
            setBlocked(false);
            onToken(token);
          },
          "expired-callback": () => onToken(null),
          "error-callback": () => {
            onToken(null);
            setBlocked(true);
          },
        });
      },
      () => {
        if (!gone) setBlocked(true);
      },
    );
    return () => {
      gone = true;
      if (widget) window.turnstile?.remove(widget);
    };
  }, [siteKey, onToken]);

  return (
    <>
      <div ref={box} className="turnstile" />
      {blocked && (
        <p className="form-error" role="alert">
          The human check didn't work. Turn off any content blocker for this page, then reload.
        </p>
      )}
    </>
  );
}
