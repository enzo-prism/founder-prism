import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyText({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState("");

  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(() => setState(""), 2400);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <button
      type="button"
      className="db-secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setState("Copied");
        } catch {
          setState("Copy failed. Try again.");
        }
      }}
    >
      {state === "Copied" ? <Check size={15} /> : <Copy size={15} />}
      <span aria-live="polite">{state || label}</span>
    </button>
  );
}
