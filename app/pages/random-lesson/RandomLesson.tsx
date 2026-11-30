import { useEffect, useState } from "react";
import { sample, sum } from "lodash-es";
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
import { useClient } from "~/util/hooks";

// chance of picking 3b1b lesson vs summer of math exposition entry
const lessonChance = 0.5;

// how much to favor higher peer-review ranks
const someWeight = (rank: number) => Math.sqrt(1 / rank);

const lessonVideos = Object.values(lessons).flatMap(
  (lesson) => lesson?.frontmatter.video?.trim() || [],
);

const someVideos = some.map(({ id, rank }) => ({
  id,
  weight: someWeight(rank),
}));

// pick random item, with probability proportional to its weight
const weightedSample = <Item extends { weight: number }>(items: Item[]) => {
  let threshold = Math.random() * sum(items.map(({ weight }) => weight));
  return items.find(({ weight }) => (threshold -= weight) < 0) ?? items.at(-1);
};

// pick random video id
const pickVideo = () =>
  (Math.random() < lessonChance
    ? sample(lessonVideos)
    : weightedSample(someVideos)?.id) ?? "";

// redirect to random 3b1b or summer of math exposition video
// site is pre-rendered, so random pick must happen client-side
export default function RandomLesson() {
  // differs between pre-render and client, so only render once on client
  const [url] = useState(() => getWatch(pickVideo()));
  const client = useClient();

  useEffect(() => {
    // replace so back button doesn't bounce to new random video
    window.location.replace(url);
  }, [url]);

  return (
    <>
      <Meta title="Random Lesson" />

      <Header />

      <Main>
        <section className="bg-theme/15">
          <H1>
            <StrokeType>Surprise!</StrokeType>
          </H1>

          <PiCreature emotion="hooray" />

          <p className="max-w-100 self-center">
            Taking you to a random video...{" "}
            {client && <Link to={url}>Click here if nothing happens.</Link>}
          </p>
        </section>
      </Main>

      <Footer />
    </>
  );
}
