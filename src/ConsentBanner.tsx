import { useEffect, useState } from "react";
import {
  hasConsentChoice,
  needsConsent,
  onConsentRequest,
  setConsent,
} from "./analytics";
import "./ConsentBanner.css";

// Asked only where the law expects it (Europe, by time zone); a "Privacy
// choices" link anywhere can reopen it.
export function ConsentBanner() {
  const [open, setOpen] = useState(() => needsConsent() && !hasConsentChoice());

  useEffect(() => {
    const show = () => setOpen(true);
    const stop = onConsentRequest(show);
    return () => {
      stop();
    };
  }, []);

  if (!open) return null;
  const choose = (choice: "granted" | "denied") => {
    setConsent(choice);
    setOpen(false);
  };
  return (
    <section className="consent" role="region" aria-label="Privacy choices">
      <p>
        Can we measure your visit? Founder Prism uses Google Analytics and Hotjar
        to learn which clips help. No ads, nothing sold.
      </p>
      <div className="consent-actions">
        <button type="button" onClick={() => choose("denied")}>
          Decline
        </button>
        <button type="button" className="consent-accept" onClick={() => choose("granted")}>
          Accept
        </button>
      </div>
    </section>
  );
}
