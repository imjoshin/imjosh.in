"use client";

import { ScrollView } from "./scroll-view";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { itemId, itemName, monthAt, monthIndex, readTimelineMonth, timelineStartYear, usesAt, usesSizingSnapshots, type GearCategorySnapshot } from "@/lib/uses";
import { AnimatedDate } from "@/components/animated-date";
import { AnimatedGearItems } from "@/components/animated-gear-items";
import { GearDetails } from "@/components/gear-details";
import { trackEvent } from "@/lib/analytics";
import { GearCategoryIcon } from "@/components/gear-category-icon";
import { GearItemSummary, gearItemHeadingClassName } from "@/components/gear-item-summary";
import styles from "./uses-explorer.module.css";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const GearSizingReserve = memo(function GearSizingReserve({ snapshots }: { snapshots: GearCategorySnapshot[] }) {
  return <div className={styles.gearReserve} aria-hidden="true" inert>
    {snapshots.map((snapshot, index) => <div key={index} className={styles.sizingSnapshot}>
      {snapshot.items.length ? snapshot.items.map((item) => <GearItemSummary key={item.id} item={item}><div className={gearItemHeadingClassName}>{item.name}</div></GearItemSummary>) : <p className="font-display text-[22px] text-muted italic">{snapshot.hasHistory ? "nothing currently" : "nothing yet"}</p>}
    </div>)}
  </div>;
});

export function UsesExplorer({ initialMonth }: { initialMonth: string }) {
  const [currentMonth, setCurrentMonth] = useState(initialMonth);
  const [selection, setSelection] = useState({ position: monthIndex(initialMonth), direction: 1 });
  const heading = useRef<HTMLDivElement>(null);
  const timeline = useRef<HTMLDivElement>(null);
  const gearGrid = useRef<HTMLDivElement>(null);
  const [gearRowSpans, setGearRowSpans] = useState<number[] | null>(null);
  const sizingSnapshots = useMemo(() => usesSizingSnapshots(), []);
  const [headerHeight, setHeaderHeight] = useState<number | null>(null);
  const [timelineStuck, setTimelineStuck] = useState(false);

  useLayoutEffect(() => {
    const grid = gearGrid.current;
    if (!grid) return;
    const cards = [...grid.children];
    let frame = 0;
    function measure() {
      const spans = cards.map((card) => Math.ceil(card.getBoundingClientRect().height + 14));
      setGearRowSpans((previous) => previous?.every((span, index) => span === spans[index]) ? previous : spans);
    }
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    cards.forEach((card) => observer.observe(card));
    measure();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => {
    const date = new Date();
    const now = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    setCurrentMonth(now);
    function readMonth() {
      const position = monthIndex(readTimelineMonth(new URLSearchParams(location.search), now));
      setSelection((previous) => ({ position, direction: position >= previous.position ? 1 : -1 }));
    }
    readMonth();
    window.addEventListener("popstate", readMonth);
    return () => window.removeEventListener("popstate", readMonth);
  }, []);

  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    const measure = () => setHeaderHeight(header.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const title = heading.current;
    const controls = timeline.current;
    if (!title || !controls || headerHeight === null) return;
    let observer: IntersectionObserver;
    const observeSticky = () => {
      observer?.disconnect();
      const stickyTop = parseFloat(getComputedStyle(controls).top);
      const gap = parseFloat(getComputedStyle(controls.parentElement!).rowGap) || 0;
      // Watch the fixed heading origin so expanding the sticky bar cannot toggle its own state.
      observer = new IntersectionObserver(([entry]) => setTimelineStuck(entry.boundingClientRect.bottom + gap <= stickyTop), { rootMargin: `${gap - stickyTop}px 0px 0px 0px`, threshold: 0 });
      observer.observe(title);
    };
    observeSticky();
    window.addEventListener("resize", observeSticky);
    return () => { observer.disconnect(); window.removeEventListener("resize", observeSticky); };
  }, [headerHeight]);

  const maximum = monthIndex(currentMonth);
  const month = monthAt(selection.position);
  const selectedYear = Number(month.slice(0, 4));
  const currentYear = Number(currentMonth.slice(0, 4));
  const monthLabel = new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

  function selectPosition(next: number, commit = false) {
    const position = Math.max(0, Math.min(maximum, next));
    setSelection((previous) => previous.position === position ? previous : { position, direction: position > previous.position ? 1 : -1 });
    if (commit) {
      const url = new URL(location.href);
      const selected = monthAt(position);
      url.searchParams.delete("year");
      if (selected === currentMonth) url.searchParams.delete("month");
      else url.searchParams.set("month", selected);
      if (url.href !== location.href) {
        trackEvent("uses_period_change", { month: selected });
        history.pushState(null, "", url);
      }
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const step = event.shiftKey ? 12 : 1;
    const delta: Record<string, number> = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: 12, PageDown: -12 };
    if (event.key === "Home" || event.key === "End" || event.key in delta) {
      event.preventDefault();
      selectPosition(event.key === "Home" ? 0 : event.key === "End" ? maximum : selection.position + delta[event.key]);
    }
  }

  const inventory = useMemo(() => usesAt(month), [month]);
  const changes = useMemo(() => usesAt(selectedYear).changes, [selectedYear]);
  const changeGroups = useMemo(() => {
    const groups = new Map<string, typeof changes>();
    for (const event of changes) {
      const date = event.date.slice(0, 7);
      const events = groups.get(date);
      if (events) events.push(event);
      else groups.set(date, [event]);
    }
    return [...groups].map(([date, events]) => ({ date, events }));
  }, [changes]);
  const tickYears = [...Array.from({ length: Math.ceil((currentYear - timelineStartYear) / 5) }, (_, index) => timelineStartYear + index * 5).filter((year) => year === timelineStartYear || currentYear - year >= 3), currentYear];

  return (
    <>
      <div ref={heading} className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-3">
          <h1 className="page-title">What I <em>use</em></h1>
          <p className="max-w-[34ch] text-[19px] leading-[1.25] text-pretty text-muted">Every piece of gear since {timelineStartYear}. Drag through time.</p>
        </div>
        <AnimatedDate month={month} direction={selection.direction} />
      </div>

      <div ref={timeline} className={`${styles.timeline} uses-timeline panel flex flex-col gap-2 rounded-[20px] px-6 py-5`} data-stuck={timelineStuck || undefined} style={headerHeight === null ? undefined : { "--uses-header-offset": `${headerHeight}px` } as CSSProperties}>
        <span aria-hidden="true" className={styles.timelineDate}>{monthLabel}</span>
        <label className="sr-only" htmlFor="gear-date">Month</label>
        <p id="timeline-help" className="sr-only">Drag freely through months. Arrow keys move one month; Shift and arrow keys move one year.</p>
        <input id="gear-date" type="range" min={0} max={maximum} step="any" value={selection.position} aria-valuetext={`Gear at the end of ${monthLabel}`} aria-describedby="timeline-help" className="m-0 h-6 w-full" onKeyDown={onKeyDown} onChange={(event) => selectPosition(Number(event.target.value))} onPointerUp={(event) => selectPosition(Number(event.currentTarget.value), true)} onPointerCancel={(event) => selectPosition(Number(event.currentTarget.value), true)} onKeyUp={(event) => selectPosition(Number(event.currentTarget.value), true)} onBlur={(event) => selectPosition(Number(event.currentTarget.value), true)} />
        <div className="relative mx-1 h-5 text-[13px] text-muted tabular-nums">
          {tickYears.map((tick) => {
            const position = tick === currentYear ? maximum : monthIndex(`${tick}-01`);
            return <button key={tick} type="button" className="absolute -translate-x-1/2 hover:text-accent first:translate-x-0 last:-translate-x-full" style={{ left: `${position / Math.max(maximum, 1) * 100}%` }} onClick={() => selectPosition(position, true)} aria-label={`Show gear in ${tick === currentYear ? currentMonth : `${tick}-01`}`}>{tick}</button>;
          })}
        </div>
      </div>

      <div className={styles.inventoryLayout}>
        <section aria-label={`Equipment in ${monthLabel}`} className="@container min-w-0 self-start">
          <div ref={gearGrid} data-measured={gearRowSpans ? true : undefined} className={`${styles.gearGrid} [--gear-columns:1] @min-[514px]:[--gear-columns:2] @min-[778px]:[--gear-columns:3]`}>
            {inventory.categories.map((category, index) => (
              <article key={category.key} style={gearRowSpans ? { gridRowEnd: `span ${gearRowSpans[index]}` } : undefined} className={`${styles.gearCard} panel flex min-h-[120px] min-w-0 flex-col gap-[14px] rounded-[20px] px-[22px] py-5`}>
                <h2 className="eyebrow flex items-center gap-2.5"><GearCategoryIcon category={category.key} />{category.label}</h2>
                <div className={styles.gearBody}>
                  <GearSizingReserve snapshots={sizingSnapshots[category.key]} />
                  <div className={styles.gearLive}>
                    <AnimatedGearItems items={category.items} emptyLabel={category.hasHistory ? "nothing currently" : "nothing yet"} month={month} direction={selection.direction} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={`${styles.changes} panel flex min-w-0 flex-col gap-[14px] rounded-[20px] p-6`} aria-labelledby="changes-title">
          <h2 id="changes-title" className="eyebrow">Changes in {selectedYear}</h2>
          <p className="sr-only" role="status">Showing {inventory.categories.reduce((sum, category) => sum + category.items.length, 0)} items in {monthLabel} and {changes.length} changes in {selectedYear}.</p>
          <ScrollView axis="y" role="region" aria-label={`Changes in ${selectedYear}`} tabIndex={0} key={selectedYear} className={styles.changesBody}>
            {changes.length ? <ol className={styles.changesList}>
              {changeGroups.map((group) => <li key={group.date} className={styles.changeMonth}>
                <h3 className={`${styles.changeMonthTitle} text-[13px] leading-5 font-medium text-muted`}>
                  <time dateTime={group.date}>{group.date.length === 4 ? group.date : months[Number(group.date.slice(5, 7)) - 1]}</time>
                </h3>
                <ul className={styles.monthChanges}>
                  {group.events.map((event) => <li key={`${event.date}:${event.op}:${itemId(event.item)}`} className={`${styles.changeEvent} text-base ${event.op === "+" ? "text-accent" : "text-muted"}`}>
                    <span className="font-semibold" aria-label={event.op === "+" ? "Acquired" : "Retired"}>{event.op === "+" ? "+" : "−"}</span>
                    <GearDetails key={`${itemId(event.item)}:${selectedYear}`} item={event.item} className={`${styles.changeItem} flex items-start gap-2`}>
                      <span className="mt-[3px]"><GearCategoryIcon category={event.item.category === "microphone" ? "microphone" : event.category} muted={event.op === "-"} /></span>
                      <span className={event.op === "-" ? "line-through" : ""}>{itemName(event.item)}</span>
                    </GearDetails>
                  </li>)}
                </ul>
              </li>)}
            </ol> : <p className="font-display text-2xl text-muted italic">A quiet year. Nothing in, nothing out.</p>}
          </ScrollView>
        </section>
      </div>
      <noscript><p className="text-muted">You’re viewing the latest gear. Enable JavaScript to explore earlier months.</p></noscript>
    </>
  );
}
