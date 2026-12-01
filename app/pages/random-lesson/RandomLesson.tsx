import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { DiceFiveIcon } from "@phosphor-icons/react";
import clsx from "clsx";
import { sum } from "lodash-es";
import Button from "~/components/Button";
import { celebrate } from "~/components/Celebrate";
import Footer from "~/components/Footer";
import Header from "~/components/Header";
import { H1 } from "~/components/Heading";
import Link from "~/components/Link";
import Main from "~/components/Main";
import Meta from "~/components/Meta";
import StrokeType from "~/components/StrokeType";
import Tabs, { Panel } from "~/components/Tabs";
import site from "~/data/site.json";
import some from "~/data/some.json";
import { lessons } from "~/pages/lessons/lessons";
import { getThumbnail, getWatch } from "~/util/youtube";

// how much to favor higher peer-review ranks
const someWeight = (rank: number) => Math.sqrt(1 / rank);

// wheel animation shown while spinning (~5s long)
const spinVideo = `${site.gcp.bucket}/misc/PiWheelOfFortuneSmall-v01MZ.mp4`;

// title spin animation, in ms
// no titles while pi creature winds up at start of spin video
const spinWindup = 650;
// starting time between titles
const spinStart = 50;
// how long to stay at full speed, after windup
const spinFast = 2100;
// stop once time between titles reaches this
const spinEnd = 500;
// time between titles multiplier, per title, once slowing down
const spinSlowdown = 1.2;

type Entry = {
  url: string;
  title: string;
  // label shown above title, if any
  source?: string;
  // link for source, if any
  sourceUrl?: string;
  // empty if none
  thumbnail: string;
  // watch vs read
  video: boolean;
  weight: number;
};

const lessonEntries: Entry[] = Object.values(lessons).flatMap((lesson) => {
  const { video = "", title = "", image = "" } = lesson?.frontmatter ?? {};
  const id = video.trim();
  if (!id) return [];
  return [
    {
      url: getWatch(id),
      title,
      thumbnail: image,
      video: true,
      weight: 1,
    },
  ];
});

const someEntries: Entry[] = [
  ...some.videos.map(({ id, ...entry }) => ({
    ...entry,
    url: getWatch(id),
    // max res not always available for smaller channels
    thumbnail: getThumbnail(id, "hqdefault"),
    video: true,
  })),
  ...some.nonVideos.map((entry) => ({ ...entry, video: false })),
].map(({ year, rank, ...entry }) => ({
  ...entry,
  source: `Summer of Math Exposition ${year}`,
  sourceUrl: "https://some.3b1b.co/",
  weight: someWeight(rank),
}));

// pick random entry, with probability proportional to its weight
const weightedSample = (entries: Entry[]) => {
  let threshold = Math.random() * sum(entries.map(({ weight }) => weight));
  return (
    entries.find(({ weight }) => (threshold -= weight) < 0) ?? entries.at(-1)
  );
};

// user-selectable pools to pick from
const pools = [
  { title: "3Blue1Brown", entries: lessonEntries },
  { title: "Summer of Math Exposition", entries: someEntries },
];

// spin through titles and land on random entry from selected pool
// site is pre-rendered, so random pick must happen client-side
export default function RandomLesson() {
  // entry currently flashing by
  const [shown, setShown] = useState<Entry>();
  // final pick
  const [picked, setPicked] = useState<Entry>();
  // index of selected pool
  const [pool, setPool] = useState(0);

  // pending spin timers
  const timers = useRef<number[]>([]);

  const roll = useCallback((poolIndex: number) => {
    const entries = pools[poolIndex]?.entries ?? [];
    const pick = weightedSample(entries);
    if (!pick) return;

    // preload so it's ready on landing
    if (pick.thumbnail) new window.Image().src = pick.thumbnail;

    timers.current.forEach(window.clearTimeout);
    timers.current = [];
    const schedule = (callback: () => void, time: number) =>
      timers.current.push(window.setTimeout(callback, time));

    // flash through titles at full speed, then slow down
    // swapping text in place isn't "motion", so no reduced-motion check
    schedule(() => setShown(undefined), 0);
    let time = spinWindup;
    for (let delay = spinStart; delay < spinEnd;) {
      const entry = weightedSample(entries);
      schedule(() => setShown(entry), time);
      time += delay;
      if (time > spinWindup + spinFast) delay *= spinSlowdown;
    }

    // land on pick
    schedule(() => {
      setShown(pick);
      setPicked(pick);
      celebrate();
    }, time);
  }, []);

  // roll on page load
  useEffect(() => {
    roll(0);
    return () => timers.current.forEach(window.clearTimeout);
  }, [roll]);

  // here instead of in roll() to avoid set-state-in-effect
  const reroll = (poolIndex: number) => {
    setPicked(undefined);
    roll(poolIndex);
  };

  const content = (
    <>
      <div className="flex w-full max-w-200 flex-col items-center gap-2 self-center text-center">
        <div className="mb-2 w-full">
          <Tile picked={picked} />
        </div>

        <div className="h-lh text-gray">
          {picked?.sourceUrl ? (
            <Link to={picked.sourceUrl}>{picked.source}</Link>
          ) : (
            picked?.source
          )}
        </div>

        {/* fixed height so varying title lengths don't shift layout */}
        <div className="line-clamp-3 h-[3lh] text-2xl font-medium text-balance sm:text-3xl">
          {picked ? (
            <Link to={picked.url} arrow={false} className="no-underline">
              {picked.title}
            </Link>
          ) : (
            (shown?.title ?? "...")
          )}
        </div>
      </div>

      {/* hidden instead of removed so footer doesn't shift on landing */}
      <div className={clsx("flex justify-center", !picked && "invisible")}>
        <Button color="light" onClick={() => reroll(pool)}>
          <DiceFiveIcon />
          Re-roll
        </Button>
      </div>
    </>
  );

  return (
    <>
      <Meta title="Random Lesson" />

      <Header />

      <Main>
        <section className="bg-theme/15">
          <H1>
            <StrokeType>Random Lesson</StrokeType>
          </H1>

          <Tabs
            value={pool}
            onValueChange={(value: number) => {
              setPool(value);
              reroll(value);
            }}
          >
            {pools.map(({ title }) => (
              <Panel key={title} title={title}>
                {content}
              </Panel>
            ))}
          </Tabs>
        </section>
      </Main>

      <Footer />
    </>
  );
}

// spin animation, then picked entry's thumbnail (or title, if none)
function Tile({ picked }: { picked?: Entry }) {
  if (!picked)
    return (
      <Box>
        <video
          src={spinVideo}
          autoPlay
          muted
          playsInline
          preload="auto"
          aria-hidden
          className="size-full object-cover"
        />
      </Box>
    );

  return (
    <Link
      to={picked.url}
      arrow={false}
      aria-label={`${picked.video ? "Watch" : "Read"} "${picked.title}"`}
      className="block w-full no-underline"
    >
      {picked.thumbnail ? (
        <img
          src={picked.thumbnail}
          alt=""
          className="aspect-video w-full rounded-md object-cover shadow-md transition duration-500 starting:scale-90 starting:opacity-0"
        />
      ) : (
        <Box>
          <div className="line-clamp-4 p-8 text-2xl font-medium text-balance text-black sm:text-3xl">
            {picked.title}
          </div>
        </Box>
      )}
    </Link>
  );
}

// black (in both color modes, like header) stand-in for thumbnail
function Box({ children }: { children: ReactNode }) {
  return (
    <div className="dark grid aspect-video w-full place-items-center overflow-hidden rounded-md bg-white shadow-md">
      {children}
    </div>
  );
}
