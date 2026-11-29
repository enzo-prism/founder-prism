import { useEffect, useState } from "react";
import { ArrowDownAZ, ArrowLeft, ChevronRight, DollarSign, Search } from "lucide-react";
import { portraitCredits } from "./portraitCredits";
import { slugify } from "../shared/slug.mjs";
import { Input } from "@/components/ui/input";
import { MobileNavigation } from "./MobileNavigation";
import PrismMark from "./PrismMark";
import "./Founders.css";

type Person = {
  name: string;
  slug?: string;
  clips: number;
  previewClipId: string | null;
  companies: { company: string; source: string }[];
  netWorth: { usd: number; asOf: string; source: string } | null;
};

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});
const dates = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const fold = (s: string) =>
  s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

export default function Founders() {
  const [people, setPeople] = useState<Person[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [guests, setGuests] = useState(false);
  const [sortBy, setSortBy] = useState<"clips" | "name" | "worth">("clips");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/data/founders.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((entries: Person[]) =>
        setPeople(
          entries.sort(
            (a, b) => b.clips - a.clips || a.name.localeCompare(b.name),
          ),
        ),
      )
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);
  const founders = people.filter((p) => p.companies.length);
  const group = guests ? people.filter((p) => !p.companies.length) : founders;
  const rows = group
    .filter((p) =>
      fold([p.name, ...p.companies.map((c) => c.company)].join(" ")).includes(
        fold(query.trim()),
      ),
    )
    .sort((a, b) =>
      sortBy === "name"
        ? a.name.localeCompare(b.name)
        : sortBy === "worth"
          ? (b.netWorth?.usd ?? -1) - (a.netWorth?.usd ?? -1) || b.clips - a.clips
          : 0,
    );

  return (
    <>
      <MobileNavigation current="founders" />
      <header className="site-header">
        <div className="topbar">
          <a className="brand" href="/">
            <PrismMark /> Founder Prism.
          </a>
          <a className="agent-link" href="/#library">
            <ArrowLeft size={15} /> Library
          </a>
        </div>
      </header>
      <main className="founder-directory">
        <h1>
          Founders<span aria-hidden="true">.</span>
        </h1>
        <div className="directory-tools">
          <label className="directory-search">
            <Search aria-hidden="true" size={17} />
            <Input
              aria-label="Search by name or company"
              placeholder="Search by name or company"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div
            className="directory-groups"
            role="group"
            aria-label="Browse people"
          >
            <button aria-pressed={!guests} onClick={() => setGuests(false)}>
              Founders{people.length > 0 && <span>{founders.length}</span>}
            </button>
            <button aria-pressed={guests} onClick={() => setGuests(true)}>
              Other speakers
              {people.length > 0 && (
                <span>{people.length - founders.length}</span>
              )}
            </button>
          </div>
          <button
            className="directory-sort"
            aria-pressed={sortBy === "name"}
            onClick={() => setSortBy(sortBy === "name" ? "clips" : "name")}
          >
            <ArrowDownAZ size={16} aria-hidden="true" /> A–Z
          </button>
          <button
            className="directory-sort"
            aria-pressed={sortBy === "worth"}
            onClick={() => setSortBy(sortBy === "worth" ? "clips" : "worth")}
          >
            <DollarSign size={15} aria-hidden="true" /> Net worth
          </button>
        </div>
        {failed ? (
          <p role="alert">
            The directory could not load.{" "}
            <button onClick={() => location.reload()}>Try again</button>
          </p>
        ) : !people.length ? (
          <p role="status">Loading founders…</p>
        ) : !rows.length ? (
          <p role="status">No matches in this group.</p>
        ) : (
          <table className="founder-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Companies founded</th>
                <th scope="col">Est. net worth · USD</th>
                <th scope="col">Videos</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const url = "/founders/" + (p.slug ?? slugify(p.name));
                return (
                  <tr key={p.name} data-glow>
                    <th scope="row">
                      <a className="directory-person" href={url}>
                        {portraitCredits.get(p.name) || p.previewClipId ? (
                          <img
                            loading="lazy"
                            alt=""
                            width="42"
                            height="42"
                            src={
                              portraitCredits.get(p.name)?.image ??
                              "/stills/" + p.previewClipId + ".webp"
                            }
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="directory-initial"
                          >
                            {p.name[0]}
                          </span>
                        )}
                        {p.name}
                      </a>
                    </th>
                    <td className="directory-companies">
                      {p.companies.length
                        ? p.companies.map((c) => (
                            <a key={c.company} href={c.source}>
                              {c.company}
                            </a>
                          ))
                        : "No verified founding credit"}
                    </td>
                    <td className="directory-worth">
                      <span className="mobile-field">Est. net worth </span>
                      {p.netWorth ? (
                        <a href={p.netWorth.source}>
                          {money.format(p.netWorth.usd)}
                          <small>
                            {dates.format(new Date(p.netWorth.asOf))}
                          </small>
                        </a>
                      ) : (
                        <span className="unreported">No verified estimate</span>
                      )}
                    </td>
                    <td className="directory-count">
                      <a
                        aria-label={
                          "Watch " + p.clips + " clips featuring " + p.name
                        }
                        href={url}
                      >
                        {p.clips}
                        <span className="mobile-field"> videos</span>
                        <ChevronRight size={15} />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </main>
    </>
  );
}
