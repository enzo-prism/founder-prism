import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { track } from "./analytics";

// Copies the MCP endpoint. Where the clipboard is unavailable it reveals a
// selected field so the link can be copied by hand.
export function CopyAgentLink({ className }: { className?: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const field = useRef<HTMLInputElement>(null);
  const endpoint = new URL("/mcp", window.location.origin).href;

  useEffect(() => {
    if (status === "manual") {
      field.current?.focus();
      field.current?.select();
    }
    if (status !== "copied") return;
    const timeout = window.setTimeout(() => setStatus("idle"), 2400);
    return () => window.clearTimeout(timeout);
  }, [status]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(endpoint);
      setStatus("copied");
      track("copy_setup", { item: "server URL" });
    } catch {
      setStatus("manual");
    }
  }

  return (
    <>
      <Button
        size="lg"
        className={className}
        data-glow
        data-copied={status === "copied" || undefined}
        onClick={copyLink}
      >
        {status === "copied" ? <Check size={16} /> : <Copy size={16} />}
        <span aria-live="polite">
          {status === "copied" ? "Agent link copied" : "Copy AI agent link"}
        </span>
      </Button>
      {status === "manual" && (
        <label className="manual-link">
          Copy the MCP endpoint
          <input
            ref={field}
            readOnly
            value={endpoint}
            onFocus={(event) => event.target.select()}
          />
        </label>
      )}
    </>
  );
}
