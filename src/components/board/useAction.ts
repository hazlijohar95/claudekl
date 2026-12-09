import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import type { Result } from "../../ideas/domain";

/**
 * Runs one server action from a form or button: tracks that it's in flight,
 * keeps the message when it's refused, and when it worked runs `after`, then
 * reloads the data of whichever page is showing.
 */
export function useAction<Arg, Value>(action: (arg: Arg) => Promise<Result<Value>>, after?: (value: Value, arg: Arg) => void | Promise<void>) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(arg: Arg) {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await action(arg);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      await after?.(result.value, arg);
      await router.invalidate();
    } catch {
      setError("Unable to reach the server. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return { run, pending, error };
}
