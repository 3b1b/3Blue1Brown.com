import { ArrowRightIcon, PatreonLogoIcon } from "@phosphor-icons/react";
import Button from "~/components/Button";
import { H2 } from "~/components/Heading";
import Image from "~/components/Image";
import site from "~/data/site.json";
import support from "./images/support.png";

// home page patreon section
export default function Patreon() {
  return (
    <section className="items-center bg-theme/15">
      <H2>
        <hr />
        <PatreonLogoIcon />
        Patreon
        <hr />
      </H2>
      <p>
        Viewers never have to pay for these lessons, but they can choose to. We
        hope they bring you the kind of value you'd get from a textbook, a
        course, or maybe just a really nerdy movie. The difference is that here,
        paying is optional. Supporters get early video access, store discounts,
        and some have their names at the end of a video.
      </p>

      <div className="grid w-full grid-cols-2 items-center justify-center justify-items-center gap-x-12 gap-y-8 max-md:grid-cols-1">
        <Image image={support} alt="" className="w-50" />

        <div className="flex flex-col gap-4 self-center">
          <Button to={site.socials.patreon} color="theme">
            Become a Supporter
            <ArrowRightIcon />
          </Button>
          <Button
            to="https://members.3blue1brown.com/posts/158885046"
            color="light"
          >
            New Video (Early Access)
            <ArrowRightIcon />
          </Button>
        </div>
      </div>
    </section>
  );
}
