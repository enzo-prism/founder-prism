import { track } from "../analytics";
import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyText({ label, value, exportKind }: {
  label: string;
  value: string;
  exportKind?: "decision_brief" | "adapted_decision";
}) {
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
          if (exportKind) track("copy_for_ai", { item: exportKind });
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
