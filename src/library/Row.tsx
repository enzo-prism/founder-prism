import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// One horizontal shelf. The list scrolls natively (touch, trackpad, shift +
// wheel); on fine pointers, edge buttons page through it. Arrow keys move
// focus between cards and the browser keeps the focused card in view.
export function Row({
  title,
  note,
  action,
  variant,
  children,
  style,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
  variant?: "ranked" | "people" | "feature";
  children: ReactNode;
  style?: CSSProperties;
}) {
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const shell = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const element = list.current;
    const host = shell.current;
    if (!element || !host) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = element.scrollWidth - element.clientWidth;
      const start = element.scrollLeft < 8;
      const end = element.scrollLeft > max - 8;
      setEdges((prev) =>
        prev.start === start && prev.end === end ? prev : { start, end },
      );
      host.style.setProperty(
        "--progress",
        max > 0 ? (element.scrollLeft / max).toFixed(3) : "0",
      );
      host.style.setProperty(
        "--visible",
        Math.min(1, element.clientWidth / element.scrollWidth).toFixed(3),
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    element.addEventListener("scroll", schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener("scroll", schedule);
      observer.disconnect();
    };
  }, []);

  function page(direction: 1 | -1) {
    const element = list.current;
    if (!element) return;
    const style = getComputedStyle(element);
    const inner =
      element.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollBy({
      left: direction * inner,
      behavior: reduced ? "auto" : "smooth",
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const item = (event.target as HTMLElement).closest("li");
    const next =
      event.key === "ArrowRight"
        ? item?.nextElementSibling
        : item?.previousElementSibling;
    const target = next?.querySelector<HTMLElement>("button, a");
    if (!target) return;
    event.preventDefault();
    target.focus();
  }

  return (
    <section
      ref={shell}
      className="shelf"
      data-variant={variant}
      aria-labelledby={id}
      style={style}
    >
      <div className="shelf-head">
        <h3 id={id}>{title}</h3>
        {note && <p className="shelf-note">{note}</p>}
        <span className="shelf-progress" aria-hidden="true" />
        {action}
      </div>
      <div className="shelf-track">
        <ul ref={list} className="shelf-list" onKeyDown={onKeyDown}>
          {children}
        </ul>
        <button
          className="shelf-arrow"
          data-side="start"
          tabIndex={-1}
          aria-hidden="true"
          hidden={edges.start}
          onClick={() => page(-1)}
        >
          <ChevronLeft size={26} />
        </button>
        <button
          className="shelf-arrow"
          data-side="end"
          tabIndex={-1}
          aria-hidden="true"
          hidden={edges.end}
          onClick={() => page(1)}
        >
          <ChevronRight size={26} />
        </button>
      </div>
    </section>
  );
}
