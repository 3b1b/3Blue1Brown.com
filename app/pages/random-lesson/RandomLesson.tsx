import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowSquareOutIcon,
  BookOpenIcon,
  DiceFiveIcon,
  PlayIcon,
} from "@phosphor-icons/react";
import clsx from "clsx";
import { sample, sum } from "lodash-es";
import Button from "~/components/Button";
import { celebrate } from "~/components/Celebrate";
import Footer from "~/components/Footer";
import Header from "~/components/Header";
import { H1 } from "~/components/Heading";
import Link from "~/components/Link";
import Main from "~/components/Main";
import Meta from "~/components/Meta";
import PiCreature from "~/components/PiCreature";
import StrokeType from "~/components/StrokeType";
import site from "~/data/site.json";
import some from "~/data/some.json";
import { lessons } from "~/pages/lessons/lessons";
import { getThumbnail, getWatch } from "~/util/youtube";

// chance of picking 3b1b lesson vs summer of math exposition entry
const lessonChance = 0.5;

// how much to favor higher peer-review ranks
const someWeight = (rank: number) => Math.sqrt(1 / rank);

// wheel animation shown while spinning (~5s long)
const spinVideo = `${site.gcp.bucket}/misc/PiWheelOfFortuneSmall-v01MZ.mp4`;

// title spin animation, in ms
// no titles while pi creature winds up at start of spin video
const spinWindup = 600;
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
  source: string;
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
      source: "3Blue1Brown",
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
  weight: someWeight(rank),
}));

// pick random entry, with probability proportional to its weight
const weightedSample = (entries: Entry[]) => {
  let threshold = Math.random() * sum(entries.map(({ weight }) => weight));
  return (
    entries.find(({ weight }) => (threshold -= weight) < 0) ?? entries.at(-1)
  );
};

// pick random entry
const pickEntry = () =>
  Math.random() < lessonChance
    ? sample(lessonEntries)
    : weightedSample(someEntries);

// spin through titles and land on random 3b1b or summer of math exposition entry
// site is pre-rendered, so random pick must happen client-side
export default function RandomLesson() {
  // entry currently flashing by
  const [shown, setShown] = useState<Entry>();
  // final pick
  const [picked, setPicked] = useState<Entry>();

  // pending spin timers
  const timers = useRef<number[]>([]);

  const roll = useCallback(() => {
    const pick = pickEntry();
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
      const entry = pickEntry();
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
    roll();
    return () => timers.current.forEach(window.clearTimeout);
  }, [roll]);

  const action = picked && !picked.video ? "Read" : "Watch";
  const ActionIcon = action === "Read" ? BookOpenIcon : PlayIcon;

  // black (in both color modes, like header) stand-in for thumbnail
  const placeholder = (
    <div className="dark grid aspect-video w-full place-items-center rounded-md bg-white text-theme shadow-md">
      {picked ? (
        <PiCreature emotion="hooray" />
      ) : (
        <video
          src={spinVideo}
          autoPlay
          muted
          playsInline
          preload="auto"
          aria-hidden
          className="size-full rounded-md object-cover"
        />
      )}
    </div>
  );

  return (
    <>
      <Meta title="Random Lesson" />

      <Header />

      <Main>
        <section className="bg-theme/15">
          <hgroup className="flex flex-col items-center gap-4 font-sans">
            <H1>
              <StrokeType>Random Lesson</StrokeType>
            </H1>
            <p className="text-sm text-dark-gray">
              Chosen from 3Blue1Brown or{" "}
              <Link to="https://some.3b1b.co/">SoME</Link>
            </p>
          </hgroup>

          <div className="flex flex-wrap justify-center gap-4">
            {picked ? (
              <Button to={picked.url} color="theme">
                <ActionIcon />
                {action}
                <ArrowSquareOutIcon />
              </Button>
            ) : (
              <Button color="theme" aria-disabled>
                <ActionIcon />
                {action}
                <ArrowSquareOutIcon />
              </Button>
            )}
            <Button
              color="light"
              onClick={() => {
                // here instead of in roll() to avoid set-state-in-effect
                setPicked(undefined);
                roll();
              }}
              aria-disabled={!picked}
            >
              <DiceFiveIcon />
              Re-roll
            </Button>
          </div>

          <div
            className={clsx(
              "flex w-full max-w-200 flex-col items-center gap-2 self-center text-center",
              picked && "text-theme",
            )}
          >
            <div className="mb-2 w-full max-w-240">
              {picked ? (
                <Link
                  to={picked.url}
                  arrow={false}
                  aria-label={`${action} "${picked.title}"`}
                  className="block w-full"
                >
                  {picked.thumbnail ? (
                    <img
                      src={picked.thumbnail}
                      alt=""
                      className="aspect-video w-full rounded-md object-cover shadow-md transition duration-500 starting:scale-90 starting:opacity-0"
                    />
                  ) : (
                    placeholder
                  )}
                </Link>
              ) : (
                placeholder
              )}
            </div>
            <div className="h-lh text-gray">{shown?.source}</div>
            {/* fixed height so varying title lengths don't shift layout */}
            <div className="h-[3lh] text-2xl font-medium sm:text-3xl">
              <div className="line-clamp-3 text-balance">
                {picked ? (
                  <Link to={picked.url} arrow={false} className="no-underline">
                    {picked.title}
                  </Link>
                ) : (
                  (shown?.title ?? "...")
                )}
              </div>
            </div>
          </div>
        </section>
      </Main>

      <Footer />
    </>
  );
}
