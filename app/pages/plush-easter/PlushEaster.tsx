import { useEffect, useState } from "react";
import { sample } from "lodash-es";
import Footer from "~/components/Footer";
import Header from "~/components/Header";
import { H1 } from "~/components/Heading";
import Link from "~/components/Link";
import Main from "~/components/Main";
import Meta from "~/components/Meta";
import PiCreature from "~/components/PiCreature";
import StrokeType from "~/components/StrokeType";
import { getWatch } from "~/components/YouTube";
import { lessons } from "~/pages/lessons/lessons";
import { useClient } from "~/util/hooks";

// all lesson videos to pick from
const videos = Object.values(lessons).flatMap(
  (lesson) => lesson?.frontmatter.video?.trim() || [],
);

// easter egg for nfc chip in plushies, redirects to random video
// site is pre-rendered, so random pick must happen client-side
export default function PlushEaster() {
  // differs between pre-render and client, so only render once on client
  const [url] = useState(() => getWatch(sample(videos) ?? ""));
  const client = useClient();

  useEffect(() => {
    // replace so back button doesn't bounce to new random video
    window.location.replace(url);
  }, [url]);

  return (
    <>
      <Meta title="Surprise!" />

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
