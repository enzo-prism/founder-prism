import { useEffect, useState } from "react";
import {
  hasConsentChoice,
  analyticsEnabled,
  requestConsentChoice,
  onConsentRequest,
  setConsent,
} from "./analytics";
import "./ConsentBanner.css";

export function ConsentBanner() {
  const [open, setOpen] = useState(() => analyticsEnabled && !hasConsentChoice());

  useEffect(() => {
    const show = () => setOpen(true);
    const stop = onConsentRequest(show);
    return () => {
      stop();
    };
  }, []);

  if (!open) {
    return analyticsEnabled && location.pathname !== "/" ? (
      <footer><button type="button" className="footer-privacy" onClick={requestConsentChoice}>Privacy choices</button></footer>
    ) : null;
  }
  const choose = (choice: "granted" | "denied") => {
    setConsent(choice);
    setOpen(false);
  };
  return (
    <section className="consent" role="region" aria-label="Privacy choices">
      <p>
        Allow Google Analytics to measure clip activity and Hotjar to record how
        you use Founder Prism? You can change your choice in the footer.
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
