import { useEffect, useState } from "react";
import {
  analyticsEnabled,
  requestConsentChoice,
  onConsentRequest,
  setConsent,
} from "./analytics";
import "./ConsentBanner.css";

export function ConsentBanner() {
  const [open, setOpen] = useState(false);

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
        Google Analytics measures clip activity. Hotjar records how visitors use the site.
        You can turn both off here.
      </p>
      <div className="consent-actions">
        <button type="button" onClick={() => choose("denied")}>
          Turn off analytics
        </button>
        <button type="button" className="consent-accept" onClick={() => choose("granted")}>
          Allow analytics
        </button>
      </div>
    </section>
  );
}
