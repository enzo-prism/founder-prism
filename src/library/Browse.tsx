import { memo, useMemo, type CSSProperties } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { portraitCredits } from "../portraitCredits";
import { companies } from "../companyCredits";
import type { Clip } from "../types";
import { Card } from "./Card";
import { Row } from "./Row";
import {
  clipViews,
  diversify,
  rank,
  topicRow,
  topicSize,
  topicsFor,
  type Topic,
  type TopicId,
} from "./topics";
import { readWatched } from "./watched";
import "./Library.css";

const number = (n: number) => n.toLocaleString("en-US");

// The order follows a founder's path: start, build, sell, staff, lead, fund,
// compete, endure, then the wider view.
const ORDER: (TopicId | "founders" | "quick")[] = [
  "ideas",
  "product",
  "growth",
  "founders",
  "hiring",
  "leadership",
  "fundraising",
  "strategy",
  "quick",
  "resilience",
  "mindset",
  "ai",
  "wealth",
  "life",
  "stories",
];

function BrowseRows({
  data,
  picks,
  topics,
  people,
  play,
  showTopic,
  showFounder,
  showPopular,
}: {
  coveredByPlayer: boolean;
  data: Clip[];
  picks: Clip[];
  topics: Topic[];
  people: [string, number][];
  play: (id: string) => void;
  showTopic: (id: TopicId) => void;
  showFounder: (name: string) => void;
  showPopular: () => void;
}) {
  const shelves = useMemo(() => {
    const top = diversify(
      [...data]
        .filter((clip) => clip.tags?.includes("Popular"))
        .sort((a, b) => clipViews(b) - clipViews(a)),
      10,
    );
    // Each clip leads only one shelf: later topic rows skip clips already shown.
    const used = new Set([...picks, ...top].map((clip) => clip.id));
    const byTopic = new Map(
      ORDER.flatMap((key) => {
        const topic = topics.find((t) => t.id === key);
        return topic
          ? [[topic.id, { topic, clips: topicRow(data, topic.id, 24, used), size: topicSize(data, topic.id) }] as const]
          : [];
      }),
    );
    const quick = diversify(
      rank(
        data.filter(
          (clip) => clip.seconds > 0 && clip.seconds <= 45 && (topicsFor(clip.id)?.s ?? 0) >= 2,
        ),
      ),
      24,
    );
    const recent = diversify(
      [...data]
        .filter((clip) => (topicsFor(clip.id)?.s ?? 0) >= 1)
        .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
      24,
    );
    const founders = people
      .filter(([name]) => name !== "Unattributed" && name !== "Enzo Sison")
      .slice(0, 24)
      .map(([name, count]) => ({
        name,
        count,
        image:
          portraitCredits.get(name)?.image ??
          "/stills/" + (data.find((clip) => clip.people.includes(name) && clip.poster)?.id ?? "") + ".webp",
      }));
    return { byTopic, top, quick, recent, founders };
  }, [data, picks, topics, people]);

  const watchedIds = readWatched();
  const watched = watchedIds
    .map((id) => data.find((clip) => clip.id === id))
    .filter((clip): clip is Clip => !!clip)
    .slice(0, 16);

  const seeAll = (label: string, onClick: () => void) => (
    <button className="shelf-all" onClick={onClick}>
      {label} <ChevronRight size={14} />
    </button>
  );

  return (
    <div className="shelves">
      <Row
        title="Handpicked"
        note="One lesson from each founder, chosen by hand"
        variant="feature"
      >
        {picks.map((clip) => (
          <li key={clip.id}>
            <Card c={clip} curated open={() => play(clip.id)} />
          </li>
        ))}
      </Row>

      {watched.length > 0 && (
        <Row title="Keep watching" note="Picked up where you left off">
          {watched.map((clip) => (
            <li key={clip.id}>
              <Card c={clip} curated={false} open={() => play(clip.id)} />
            </li>
          ))}
        </Row>
      )}

      {shelves.top.length > 0 && (
        <Row
          title="Top 10 most watched"
          note="Ranked by views on a single original post"
          variant="ranked"
          action={seeAll("All popular", showPopular)}
        >
          {shelves.top.map((clip, index) => (
            <li key={clip.id} className="ranked-item">
              <span className="rank-number" aria-hidden="true">
                {index + 1}
              </span>
              <Card c={clip} curated={false} open={() => play(clip.id)} />
            </li>
          ))}
        </Row>
      )}

      {ORDER.map((key) => {
        if (key === "founders")
          return (
            <Row
              key={key}
              title="Learn from the founders"
              note="Every clip from one person"
              variant="people"
              action={
                <a className="shelf-all" href="/founders">
                  Directory <ChevronRight size={14} />
                </a>
              }
            >
              {shelves.founders.map((founder, index) => (
                <li key={founder.name}>
                  <button
                    className="founder-tile"
                    onClick={() => showFounder(founder.name)}
                    style={{ "--i": index } as CSSProperties}
                  >
                    <span className="founder-face">
                      <img src={founder.image} alt="" loading="lazy" decoding="async" />
                    </span>
                    <span className="founder-name">{founder.name}</span>
                    <span className="founder-meta">
                      {companies.get(founder.name)?.company ?? number(founder.count) + " clips"}
                    </span>
                  </button>
                </li>
              ))}
            </Row>
          );
        if (key === "quick")
          return (
            shelves.quick.length > 0 && (
              <Row key={key} title="Under 45 seconds" note="Sharp lessons for a short break">
                {shelves.quick.map((clip) => (
                  <li key={clip.id}>
                    <Card c={clip} curated={false} open={() => play(clip.id)} />
                  </li>
                ))}
              </Row>
            )
          );
        const shelf = shelves.byTopic.get(key);
        if (!shelf || shelf.clips.length < 4) return null;
        return (
          <Row
            key={key}
            title={shelf.topic.title}
            note={shelf.topic.note}
            action={
              <button
                className="shelf-all"
                aria-label={"See all " + number(shelf.size) + " " + shelf.topic.title + " clips"}
                onClick={() => showTopic(key)}
              >
                See all<span className="shelf-count">&nbsp;{number(shelf.size)}</span>
                <ChevronRight size={14} />
              </button>
            }
          >
            {shelf.clips.map((clip) => (
              <li key={clip.id}>
                <Card c={clip} curated={false} open={() => play(clip.id)} />
              </li>
            ))}
            {shelf.size > shelf.clips.length && (
              <li className="more-item">
                <button className="more-tile" onClick={() => showTopic(key)}>
                  <span className="more-count">{number(shelf.size)}</span>
                  <span>clips on {shelf.topic.label.toLowerCase()}</span>
                  <span className="more-go">
                    See all <ArrowRight size={14} />
                  </span>
                </button>
              </li>
            )}
          </Row>
        );
      })}

      <Row title="Recently added" note="The newest clips in the archive">
        {shelves.recent.map((clip) => (
          <li key={clip.id}>
            <Card c={clip} curated={false} open={() => play(clip.id)} />
          </li>
        ))}
      </Row>
    </div>
  );
}

// The modal makes these cards inert. Refresh the shelves (including Keep watching)
// when they become visible again, outside the tap-to-frame path.
export const Browse = memo(BrowseRows, (_previous, next) => next.coveredByPlayer);
