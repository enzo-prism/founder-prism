import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { track } from "./analytics";
export function CopyBlock({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied");
      track("copy_setup", { item: label });
    } catch {
      setStatus("Select the text to copy it");
    }
  }
  return (
    <div className="code-box">
      <pre>{text}</pre>
      <button onClick={copy} aria-label={"Copy " + label}>
        {status === "Copied" ? <Check size={16} /> : <Copy size={16} />}
      </button>
      <span className="sr-only" role="status">
        {status}
      </span>
    </div>
  );
}
