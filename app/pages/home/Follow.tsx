import { useRef, useState } from "react";
import {
  ButterflyIcon,
  CaretDownIcon,
  EnvelopeSimpleIcon,
  FacebookLogoIcon,
  GithubLogoIcon,
  InstagramLogoIcon,
  PatreonLogoIcon,
  RedditLogoIcon,
  RssIcon,
  SpotifyLogoIcon,
  TelevisionIcon,
  TiktokLogoIcon,
  XLogoIcon,
  YoutubeLogoIcon,
} from "@phosphor-icons/react";
import clsx from "clsx";
import Button from "~/components/Button";
import { H2 } from "~/components/Heading";
import Tooltip from "~/components/Tooltip";
import site from "~/data/site.json";
import { useAutoHeight } from "~/util/hooks";
import { formatNumber } from "~/util/string";
import stats from "./stats.json";

// most prominent ways to follow, with follower counts (non-youtube updated manually)
const featured = [
  {
    icon: <YoutubeLogoIcon weight="light" />,
    label: "YouTube",
    link: site.socials.channel,
    count: stats.subscribers,
    unit: "subscribers",
  },
  {
    icon: <EnvelopeSimpleIcon weight="light" />,
    label: "Email",
    link: site.socials.newsletter,
    count: 100_000,
    unit: "subscribers",
  },
  {
    icon: <InstagramLogoIcon weight="light" />,
    label: "Instagram",
    link: site.socials.instagram,
    count: 946_000,
    unit: "followers",
  },
  {
    icon: <XLogoIcon weight="light" />,
    label: "X",
    link: site.socials.x,
    count: 463_000,
    unit: "followers",
  },
];

// other ways to follow, shown when expanded
const more = [
  {
    icon: <PatreonLogoIcon />,
    label: "Patreon",
    link: site.socials.patreon,
  },
  {
    icon: <ButterflyIcon />,
    label: "BlueSky",
    link: site.socials.bluesky,
  },
  {
    icon: <TiktokLogoIcon />,
    label: "TikTok",
    link: site.socials.tiktok,
  },
  {
    icon: <RedditLogoIcon />,
    label: "Reddit",
    link: site.socials.reddit,
  },
  {
    icon: <YoutubeLogoIcon />,
    label: "2nd Channel",
    link: site.socials.second_channel,
  },
  {
    icon: <FacebookLogoIcon />,
    label: "Facebook",
    link: site.socials.facebook,
  },
  {
    icon: <SpotifyLogoIcon />,
    label: "Spotify",
    link: site.socials.spotify,
  },
  {
    icon: <GithubLogoIcon />,
    label: "GitHub",
    link: site.socials.github,
  },
  {
    icon: <TelevisionIcon />,
    label: "Bilibili",
    link: site.socials.bilibili,
  },
  { icon: <RssIcon />, label: "RSS", link: site.socials.rss },
];

// shared columns so expanded list lines up with featured row
const grid =
  "grid grid-cols-[repeat(4,--spacing(28))] justify-center max-sm:grid-cols-[repeat(2,--spacing(28))]";

// home page follow section
export default function Follow() {
  const moreRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  // animate height on open/close
  useAutoHeight(moreRef, expanded);

  return (
    <section className="items-center gap-6 bg-theme/10 py-10">
      <H2 className="sr-only">Follow</H2>

      <div className={grid}>
        {featured.map(({ icon, label, link, count, unit }) => (
          <Tooltip
            key={label}
            button={false}
            trigger={
              <Button
                to={link}
                className="flex-col"
                aria-label={`${label}, ${formatNumber(count)} ${unit}`}
              >
                <div className="text-4xl text-theme">{icon}</div>
                <div className="text-lg">{label}</div>
              </Button>
            }
          >
            {formatNumber(count)} {unit}
          </Tooltip>
        ))}
      </div>

      <Button
        size="sm"
        aria-expanded={expanded}
        aria-controls="follow-more"
        onClick={() => setExpanded(!expanded)}
      >
        More
        <CaretDownIcon
          className={clsx("icon transition", expanded && "rotate-180")}
        />
      </Button>

      <div
        id="follow-more"
        ref={moreRef}
        inert={!expanded}
        className={clsx(
          grid,
          "overflow-y-clip transition-all",
          !expanded && "-mt-6 max-h-0 opacity-0",
        )}
      >
        {more.map(({ icon, label, link }) => (
          <Button key={label} to={link} color="none" className="flex-col">
            <div className="text-2xl">{icon}</div>
            <div className="text-base whitespace-nowrap">{label}</div>
          </Button>
        ))}
      </div>
    </section>
  );
}
