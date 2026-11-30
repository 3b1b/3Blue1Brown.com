import { useCallback, useEffect, useRef, useState } from "react";
import { PlayIcon, ShuffleIcon } from "@phosphor-icons/react";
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
import { getWatch } from "~/components/YouTube";
import some from "~/data/some.json";
import { lessons } from "~/pages/lessons/lessons";

// chance of picking 3b1b lesson vs summer of math exposition entry
const lessonChance = 0.5;

// how much to favor higher peer-review ranks
const someWeight = (rank: number) => Math.sqrt(1 / rank);

// title spin animation, in ms
// starting time between titles (~30 per sec)
const spinStart = 33;
// how long to stay at full speed
const spinFast = 1000;
// stop once time between titles reaches this
const spinEnd = 500;
// time between titles multiplier, per title, once slowing down
const spinSlowdown = 1.3;

type Video = {
  id: string;
  title: string;
  source: string;
  thumbnail: string;
  weight: number;
};

const lessonVideos: Video[] = Object.values(lessons).flatMap((lesson) => {
  const { video, title = "", image = "" } = lesson?.frontmatter ?? {};
  if (!video?.trim()) return [];
  return [
    {
      id: video.trim(),
      title,
      source: "3Blue1Brown",
      thumbnail: image,
      weight: 1,
    },
  ];
});

const someVideos: Video[] = some.map(({ id, title, year, rank }) => ({
  id,
  title,
  source: `Summer of Math Exposition ${year}`,
  // max res thumbnail not always available for smaller channels
  // this size always is, but letterboxed to 4:3
  thumbnail: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
  weight: someWeight(rank),
}));

// pick random item, with probability proportional to its weight
const weightedSample = (videos: Video[]) => {
  let threshold = Math.random() * sum(videos.map(({ weight }) => weight));
  return (
    videos.find(({ weight }) => (threshold -= weight) < 0) ?? videos.at(-1)
  );
};

// pick random video
const pickVideo = () =>
  Math.random() < lessonChance
    ? sample(lessonVideos)
    : weightedSample(someVideos);

// spin through titles and land on random 3b1b or summer of math exposition video
// site is pre-rendered, so random pick must happen client-side
export default function RandomLesson() {
  // video currently flashing by
  const [shown, setShown] = useState<Video>();
  // final pick
  const [picked, setPicked] = useState<Video>();

  // pending spin timers
  const timers = useRef<number[]>([]);

  const roll = useCallback(() => {
    const pick = pickVideo();
    if (!pick) return;

    // preload so it's ready on landing
    new window.Image().src = pick.thumbnail;

    timers.current.forEach(window.clearTimeout);
    timers.current = [];
    const schedule = (callback: () => void, time: number) =>
      timers.current.push(window.setTimeout(callback, time));

    // flash through titles at full speed, then slow down
    // swapping text in place isn't "motion", so no reduced-motion check
    let time = 0;
    for (let delay = spinStart; delay < spinEnd;) {
      const video = pickVideo();
      schedule(() => setShown(video), time);
      time += delay;
      if (time > spinFast) delay *= spinSlowdown;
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

  return (
    <>
      <Meta title="Random Lesson" />

      <Header />

      <Main>
        <section className="bg-theme/15">
          <H1>
            <StrokeType>Random Lesson</StrokeType>
          </H1>

          <div className="flex flex-wrap justify-center gap-4">
            {picked ? (
              <Button to={getWatch(picked.id)} color="theme">
                <PlayIcon />
                Watch
              </Button>
            ) : (
              <Button color="theme" aria-disabled>
                <PlayIcon />
                Watch
              </Button>
            )}
            <Button
              color="light"
              onClick={() => {
                setPicked(undefined);
                roll();
              }}
              aria-disabled={!picked}
            >
              <ShuffleIcon />
              Re-roll
            </Button>
          </div>

          <div
            className={clsx(
              "flex w-full max-w-200 flex-col items-center gap-2 self-center text-center",
              picked && "text-theme",
            )}
          >
            <div className="mb-2 aspect-video w-full max-w-120">
              {picked ? (
                <Link
                  to={getWatch(picked.id)}
                  arrow={false}
                  aria-label={`Watch "${picked.title}"`}
                  className="block size-full"
                >
                  <img
                    src={picked.thumbnail}
                    alt=""
                    className="size-full rounded-md object-cover shadow-md transition duration-500 starting:scale-90 starting:opacity-0"
                  />
                </Link>
              ) : (
                // creature looks down-right, at title below
                // "dark" so stays black in both color modes, like header
                <div className="dark grid size-full place-items-center rounded-md bg-white shadow-md">
                  <PiCreature emotion="pondering" />
                </div>
              )}
            </div>
            <div className="h-lh opacity-50">{shown?.source}</div>
            {/* fixed height so varying title lengths don't shift layout */}
            <div className="h-[3lh] text-2xl font-medium sm:text-3xl">
              <div className="line-clamp-3 text-balance">
                {picked ? (
                  <Link to={getWatch(picked.id)} arrow={false}>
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
