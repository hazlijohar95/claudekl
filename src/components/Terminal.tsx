import { type KeyboardEvent, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { channels, coords, credits, creditsLive, programs, repo } from "../site";
import { play } from "../sound";

/**
 * A terminal in two phases, like the real thing: a zsh prompt first, and
 * typing `claude` starts a Claude Code session with its welcome box, ruled
 * prompt, slash-command menu, spinner and ⎿ results. /exit drops back to zsh.
 */

type Mode = "shell" | "claude";

type Line =
  | { kind: "shell"; input: string; output: ReactNode }
  | { kind: "prompt"; input: string; output: ReactNode; as: "result" | "reply" }
  | { kind: "block"; output: ReactNode };

type Entry = { id: number; line: Line };

type Hooks = {
  onKancil: () => void;
  onClawd: () => void;
  onLanding: () => void;
};

const COMMANDS = [
  { name: "/programs", desc: "What we run" },
  { name: "/join", desc: "Find the group" },
  { name: "/contribute", desc: "Share an idea, or help build this site" },
  { name: "/where", desc: "Where we meet" },
  { name: "/landing", desc: "Fly Clawd in from SFO" },
  { name: "/clawd", desc: "Make Clawd do a flip" },
  { name: "/kancil", desc: "Summon the kancil" },
  { name: "/clear", desc: "Clear the conversation" },
  { name: "/help", desc: "Show all commands" },
  { name: "/exit", desc: "Back to the shell" },
] as const;

const SHORTCUTS = [
  ["/", "for commands"],
  ["↑ ↓", "history"],
  ["tab", "to complete"],
  ["esc", "to close"],
  ["ctrl+l", "to clear"],
  ["ctrl+c", "to exit"],
] as const;

const SPINNER = ["·", "✢", "✳", "✶", "✻", "✽", "✻", "✶", "✳", "✢"];
const VERBS = ["Brewing", "Clauding", "Percolating", "Tarik-ing", "Simmering", "Noodling"];
const THINK_MS = 650;

const PS1 = "guest@kl kuala-lumpur %";
const CWD = "~/kuala-lumpur";

const KANCIL_ASCII = String.raw`  (\ /)
 ( o.o)  ~ jom!
__/ >  \___
(___________)
  ||     ||`;

const CLAWD_ASCII = [" ▐▛███▜▌ ", "▝▜█████▛▘", "  ▘▘ ▝▝  "];

// Loaded on first /credit, so the QR encoder stays out of the first load.
const CreditQR = lazy(() => import("./CreditQR"));

type Ran = ReactNode | "clear" | "exit";

function runClaude(raw: string, hooks: Hooks & { onCredit: () => void }): { out: Ran; as: "result" | "reply" } {
  const text = raw.trim();
  const slash = text.startsWith("/");
  const cmd = text.toLowerCase().replace(/^\//, "");
  const result = (out: Ran) => ({ out, as: "result" as const });
  switch (cmd) {
    case "help":
      return result(
        <div className="tui-table">
          {COMMANDS.map((c) => (
            <div key={c.name}>
              <span>{c.name}</span>
              <span className="t-dim">{c.desc}</span>
            </div>
          ))}
        </div>,
      );
    case "programs":
      return result(
        <div className="tui-table">
          {programs.map((p, i) => (
            <div key={p.slug}>
              <span>
                <span className="t-clay">0{i + 1}</span> {p.name}
              </span>
              <span className="t-dim">{p.tagline}</span>
            </div>
          ))}
        </div>,
      );
    case "join": {
      const live = channels.filter((c) => c.href);
      if (live.length === 0) return result(<span className="t-dim">Links drop soon. Watch this space.</span>);
      return result(
        live.map((c) => (
          <div key={c.label}>
            <a href={c.href ?? undefined}>{c.label}</a> <span className="t-dim">{c.hint}</span>
          </div>
        )),
      );
    }
    case "contribute":
      return result(
        <>
          <div>
            <a href="/ideas">Share an idea</a>{" "}
            <span className="t-dim">events, content, anything. Join the ones you'd turn up for.</span>
          </div>
          <div>
            <a href={repo.contributing}>Help build this site</a>{" "}
            <span className="t-dim">it's open source, first-timers welcome</span>
          </div>
        </>,
      );
    case "where":
      return result(
        <>
          <div>Kuala Lumpur, Malaysia</div>
          <div className="t-dim">{coords} · UTC+8 · venue rotates</div>
        </>,
      );
    case "landing":
      hooks.onLanding();
      return result(
        <span>
          <span className="t-clay">✈ SFO → KUL</span> Clawd inbound. <span className="t-dim">Scroll up ↑</span>
        </span>,
      );
    case "clawd":
      hooks.onClawd();
      return result(<span className="t-clay">✻ Clawd does a flip.</span>);
    case "kancil":
      hooks.onKancil();
      return result(<pre className="t-clay">{KANCIL_ASCII}</pre>);
    case "teh-tarik":
    case "teh tarik":
      return result(<span>☕ Kurang manis, satu. Brewing…</span>);
    // Hidden from /help: the host runs it at an event to put the credits QR on screen.
    case "credit":
    case "credits": {
      if (!credits || !creditsLive()) {
        return result(<span className="t-dim">No credits running right now. Catch the next event: /join</span>);
      }
      hooks.onCredit();
      return result(
        <span>
          <span className="t-clay">✻ {credits.amount} API credits</span> · scan the QR{" "}
          <button type="button" className="t-link" onClick={hooks.onCredit}>
            show again
          </button>
        </span>,
      );
    }
    case "clear":
      return result("clear");
    case "exit":
    case "quit":
      return result("exit");
    case "sudo":
    case "sudo rm -rf /":
      return result(<span className="t-clay">Nice try.</span>);
    default:
      if (slash) return result(<span className="t-dim">Unknown slash command: /{cmd}. Type /help for all commands.</span>);
      return {
        out: (
          <span>
            I'm a demo running in your browser, so I can't do much more than slash commands. Try <b>/help</b>, or say hi
            in person: <b>/join</b>
          </span>
        ),
        as: "reply",
      };
  }
}

function runShell(raw: string): ReactNode | "clear" | "launch" {
  const text = raw.trim();
  const [word = "", ...rest] = text.split(/\s+/);
  switch (word) {
    case "":
      return null;
    case "claude":
      return "launch";
    case "clear":
      return "clear";
    case "ls":
      return "README.md  ideas  programs  stickers";
    case "pwd":
      return "/Users/guest/kuala-lumpur";
    case "whoami":
      return "guest";
    case "echo":
      return rest.join(" ");
    case "cd":
      return null;
    case "help":
      return <Hint />;
    case "exit":
    case "logout":
    case "sudo":
      return "Nice try.";
    default:
      if (word.startsWith("/")) {
        return (
          <>
            <div>zsh: no such file or directory: {word}</div>
            <Hint />
          </>
        );
      }
      return (
        <>
          <div>zsh: command not found: {word}</div>
          <Hint />
        </>
      );
  }
}

function Hint({ onLaunch }: { onLaunch?: () => void }) {
  const cmd = onLaunch ? (
    <button type="button" className="t-link t-clay" onClick={onLaunch}>
      claude
    </button>
  ) : (
    <b className="t-clay">claude</b>
  );
  return <div className="t-dim">Type {cmd} and press return to start Claude Code.</div>;
}

function Welcome() {
  return (
    <div className="tui-welcome">
      <span className="tui-legend">Claude Code KL</span>
      <div className="tui-welcome-main">
        <b>Welcome, guest!</b>
        <pre className="tui-clawd t-clay" aria-hidden="true">
          {CLAWD_ASCII.join("\n")}
        </pre>
        <div className="t-dim">Opus 5.5 · Claude Community</div>
        <div className="t-dim">{CWD}</div>
      </div>
      <div className="tui-welcome-side">
        <div className="t-clay">Tips for getting started</div>
        <div>
          Run <b>/programs</b> to see what we run
        </div>
        <div>
          Run <b>/join</b> to find the group
        </div>
        <hr />
        <div className="t-clay">Recent activity</div>
        <div className="t-dim">Type / for all commands</div>
      </div>
    </div>
  );
}

function Spinner({ verb }: { verb: string }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setFrame((f) => (f + 1) % SPINNER.length), 110);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="tui-spinner t-clay">
      <span className="tui-gutter" aria-hidden="true">
        {SPINNER[frame]}
      </span>
      <span>
        {verb}… <span className="t-dim">(esc to interrupt)</span>
      </span>
    </div>
  );
}

function Result({ children }: { children: ReactNode }) {
  return (
    <div className="tui-row tui-result">
      <span className="tui-elbow" aria-hidden="true">
        ⎿
      </span>
      <div>{children}</div>
    </div>
  );
}

function Shell({ value }: { value: string }) {
  return (
    <span>
      {PS1} {value}
    </span>
  );
}

export function Terminal(hooks: Hooks) {
  const [mode, setMode] = useState<Mode>("shell");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [value, setValue] = useState("");
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [exitArmed, setExitArmed] = useState(false);
  // The block cursor is drawn after the text, so it only stands in for the
  // caret while the caret sits at the end of a line that fits.
  const [blockCaret, setBlockCaret] = useState(true);
  // null until the first /credit, then the dialog stays mounted.
  const [credit, setCredit] = useState<boolean | null>(null);
  const nextId = useRef(1);
  const history = useRef<string[]>([]);
  const historyAt = useRef(-1);
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingText = useRef("");
  const exitTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Focus follows a mode switch, but never steals it on first paint.
  const started = useRef(false);

  const matches =
    mode === "claude" && /^\/\S*$/.test(value) ? COMMANDS.filter((c) => c.name.startsWith(value.toLowerCase())) : [];
  const menuOpen = matches.length > 0;
  const showShortcuts = mode === "claude" && value === "?";

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries, busy, menuOpen, showShortcuts, mode]);

  useEffect(() => {
    if (started.current) inputRef.current?.focus({ preventScroll: true });
  }, [mode]);

  const syncCaret = () => {
    const el = inputRef.current;
    if (!el) return;
    const end = el.value.length;
    setBlockCaret(el.selectionStart === end && el.selectionEnd === end && el.scrollWidth <= el.clientWidth);
  };
  // Values set from code (history, tab, submit) move no selection, so fire no select event.
  useEffect(syncCaret, [value, mode]);

  // claudekl.com/#credit opens the credits card straight away, for sharing in the group chat.
  useEffect(() => {
    const check = () => {
      if (window.location.hash === "#credit" && creditsLive()) setCredit(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);

  useEffect(
    () => () => {
      clearTimeout(pending.current);
      clearTimeout(exitTimer.current);
    },
    [],
  );

  const push = (line: Line) => setEntries((prev) => [...prev, { id: nextId.current++, line }]);

  const interrupt = () => {
    clearTimeout(pending.current);
    setBusy(null);
    push({
      kind: "prompt",
      input: pendingText.current,
      output: <span className="t-dim">Interrupted by user</span>,
      as: "result",
    });
  };

  const launch = (input: string) => {
    push({ kind: "shell", input, output: null });
    push({ kind: "block", output: <Welcome /> });
    setMode("claude");
  };

  const submit = (raw: string) => {
    if (busy) return;
    started.current = true;
    play("enter");
    setValue("");
    setSel(0);
    historyAt.current = -1;
    if (raw.trim()) history.current = [raw, ...history.current.filter((h) => h !== raw)].slice(0, 50);

    if (mode === "shell") {
      const out = runShell(raw);
      if (out === "clear") setEntries([]);
      else if (out === "launch") launch(raw);
      else push({ kind: "shell", input: raw, output: out });
      return;
    }

    const text = raw.trim();
    if (!text) return;
    const cmd = text.toLowerCase().replace(/^\//, "");
    // Screen commands act at once; everything else "thinks" first, as Claude would.
    if (cmd === "clear") {
      setEntries([]);
      return;
    }
    if (cmd === "exit" || cmd === "quit") {
      push({
        kind: "prompt",
        input: text,
        output: <span className="t-dim">Bye! See you at the next meetup.</span>,
        as: "result",
      });
      setMode("shell");
      return;
    }
    pendingText.current = text;
    setBusy(VERBS[Math.floor(Math.random() * VERBS.length)] ?? "Brewing");
    pending.current = setTimeout(() => {
      setBusy(null);
      const { out, as } = runClaude(text, {
        ...hooks,
        onCredit: () => setCredit(true),
      });
      if (out === "clear" || out === "exit") return;
      push({ kind: "prompt", input: text, output: out, as });
    }, THINK_MS);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key.length === 1 || e.key === "Backspace") play("key", { jitter: { detune: 250, volume: 0.3 } });

    if (e.ctrlKey && e.key === "l") {
      e.preventDefault();
      setEntries([]);
      return;
    }
    if (e.ctrlKey && e.key === "c") {
      e.preventDefault();
      if (busy) {
        interrupt();
      } else if (mode === "shell") {
        push({ kind: "shell", input: `${value}^C`, output: null });
        setValue("");
      } else if (value) {
        setValue("");
      } else if (exitArmed) {
        clearTimeout(exitTimer.current);
        setExitArmed(false);
        setMode("shell");
      } else {
        setExitArmed(true);
        exitTimer.current = setTimeout(() => setExitArmed(false), 1500);
      }
      return;
    }
    if (e.key === "Escape") {
      if (busy) interrupt();
      else if (menuOpen || showShortcuts) setValue("");
      return;
    }

    if (menuOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setSel((s) => (s + step + matches.length) % matches.length);
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const pick = matches[Math.min(sel, matches.length - 1)];
        if (pick) setValue(`${pick.name} `);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const pick = matches[Math.min(sel, matches.length - 1)];
        submit(pick?.name ?? value);
        return;
      }
    }

    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const list = history.current;
      if (list.length === 0) return;
      e.preventDefault();
      const at = Math.max(-1, Math.min(list.length - 1, historyAt.current + (e.key === "ArrowUp" ? 1 : -1)));
      historyAt.current = at;
      setValue(at === -1 ? "" : (list[at] ?? ""));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      submit(value);
    }
  };

  const input = (
    <>
      <label htmlFor="term-cmd" className="sr-only">
        {mode === "shell" ? "Shell command" : "Message Claude"}
      </label>
      <span className="tui-line" data-block={blockCaret || undefined}>
        <input
          id="term-cmd"
          ref={inputRef}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSel(0);
            setExitArmed(false);
          }}
          onSelect={syncCaret}
          onKeyDown={onKeyDown}
          role={mode === "claude" ? "combobox" : undefined}
          aria-expanded={mode === "claude" ? menuOpen : undefined}
          aria-controls={menuOpen ? "term-menu" : undefined}
          aria-autocomplete={mode === "claude" ? "list" : undefined}
          aria-activedescendant={menuOpen ? `term-opt-${Math.min(sel, matches.length - 1)}` : undefined}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder={mode === "claude" ? 'Try "/programs"' : undefined}
        />
        <span className="tui-mirror" aria-hidden="true">
          {value}
          <i className="tui-caret" />
        </span>
      </span>
    </>
  );

  return (
    <div className="term rv rv-boot" data-mode={mode}>
      <div className="term-bar">
        <span className="term-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="term-title">{mode === "claude" ? "✳ Claude Code — kuala-lumpur" : "kuala-lumpur — -zsh"}</span>
      </div>
      <div
        className="term-body"
        ref={scrollRef}
        // Focusable so keyboard users can scroll back: ↑↓ in the prompt belong to history.
        tabIndex={0}
        role="region"
        aria-label="Terminal output"
        onClick={() => {
          if (!window.getSelection()?.toString()) inputRef.current?.focus({ preventScroll: true });
        }}
      >
        <div className="term-log" aria-live="polite">
          <div className="t-dim">Last login on ttys001</div>
          <Hint onLaunch={mode === "shell" ? () => submit("claude") : undefined} />
          {entries.map(({ id, line: e }) => {
            if (e.kind === "block")
              return (
                <div key={id} className="tui-block">
                  {e.output}
                </div>
              );
            if (e.kind === "shell")
              return (
                <div key={id}>
                  <Shell value={e.input} />
                  {e.output !== null && e.output !== "" && <div className="term-out">{e.output}</div>}
                </div>
              );
            return (
              <div key={id} className="tui-turn">
                <div className="tui-user">
                  <span className="tui-gutter">&gt;</span>
                  <span>{e.input}</span>
                </div>
                {e.as === "reply" ? (
                  <div className="tui-row">
                    <span className="tui-gutter">●</span>
                    <div>{e.output}</div>
                  </div>
                ) : (
                  <Result>{e.output}</Result>
                )}
              </div>
            );
          })}
        </div>

        {mode === "shell" ? (
          <div className="term-input">
            <span aria-hidden="true">{PS1}</span>
            {input}
          </div>
        ) : (
          <div className="tui-prompt-wrap">
            {busy && <Spinner verb={busy} />}
            <div className="tui-prompt">
              <span className="tui-gutter" aria-hidden="true">
                &gt;
              </span>
              {input}
            </div>
            {menuOpen ? (
              <div className="tui-menu" id="term-menu" role="listbox" aria-label="Commands">
                {matches.map((c, i) => (
                  <button
                    key={c.name}
                    id={`term-opt-${i}`}
                    type="button"
                    tabIndex={-1}
                    role="option"
                    aria-selected={i === sel}
                    onMouseEnter={() => setSel(i)}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      submit(c.name);
                    }}
                  >
                    <span>{c.name}</span>
                    <span>{c.desc}</span>
                  </button>
                ))}
              </div>
            ) : showShortcuts ? (
              <div className="tui-shortcuts t-dim">
                {SHORTCUTS.map(([k, d]) => (
                  <div key={k}>
                    {k} {d}
                  </div>
                ))}
              </div>
            ) : (
              <div className="tui-footer t-dim">
                {exitArmed ? (
                  <span>Press Ctrl-C again to exit</span>
                ) : (
                  <button
                    type="button"
                    className="tui-footer-btn"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setValue("/");
                      inputRef.current?.focus({ preventScroll: true });
                    }}
                  >
                    / for commands · ? for shortcuts
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {credit !== null && (
        <Suspense fallback={null}>
          <CreditQR
            open={credit}
            onClose={() => {
              setCredit(false);
              // Drop #credit so the same link opens the card again.
              if (window.location.hash === "#credit") {
                window.history.replaceState(null, "", window.location.pathname + window.location.search);
              }
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
