import { useState } from "react";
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
import site from "~/data/site.json";
import { formatNumber } from "~/util/string";
import stats from "./stats.json";

// most prominent ways to follow, with follower counts (non-youtube updated manually)
const featured = [
  {
    icon: <YouTubeIcon />,
    label: "YouTube",
    link: site.socials.channel,
    count: stats.subscribers,
  },
  {
    icon: <EnvelopeSimpleIcon weight="fill" />,
    label: "Mailing List",
    link: site.socials.newsletter,
    count: 100_000,
  },
  {
    icon: <InstagramLogoIcon weight="fill" />,
    label: "Instagram",
    link: site.socials.instagram,
    count: 946_000,
  },
  {
    // filled variant doesn't resemble brand mark
    icon: <XLogoIcon weight="bold" />,
    label: "X",
    link: site.socials.x,
    count: 463_000,
  },
];

// other ways to follow, shown when expanded
const links = [
  { icon: <PatreonLogoIcon />, label: "Patreon", link: site.socials.patreon },
  { icon: <ButterflyIcon />, label: "BlueSky", link: site.socials.bluesky },
  { icon: <TiktokLogoIcon />, label: "TikTok", link: site.socials.tiktok },
  { icon: <RedditLogoIcon />, label: "Reddit", link: site.socials.reddit },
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
  { icon: <SpotifyLogoIcon />, label: "Spotify", link: site.socials.spotify },
  { icon: <GithubLogoIcon />, label: "GitHub", link: site.socials.github },
  { icon: <TelevisionIcon />, label: "Bilibili", link: site.socials.bilibili },
  { icon: <RssIcon />, label: "RSS", link: site.socials.rss },
];

// shared columns so expanded list lines up with featured row
const grid =
  "grid grid-cols-[repeat(4,--spacing(24))] justify-center gap-2 max-sm:grid-cols-[repeat(2,--spacing(24))]";

// home page follow section
export default function Follow() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="items-center gap-6 bg-theme/10 py-10">
      <H2>
        <hr />
        Follow
        <hr />
      </H2>

      <div className={grid}>
        {featured.map(({ icon, label, link, count }) => (
          <Button
            key={label}
            to={link}
            color="none"
            className="flex-col gap-1 [&>svg]:text-4xl [&>svg]:text-theme"
            aria-label={`${label}, ${formatNumber(count)} followers`}
          >
            {icon}
            <span className="text-base opacity-75 trim">
              {formatNumber(count)}
            </span>
          </Button>
        ))}
      </div>

      <Button
        color="none"
        size="sm"
        className="opacity-75 hocus:opacity-100"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        All
        <CaretDownIcon
          className={clsx("icon transition", expanded && "rotate-180")}
        />
      </Button>

      {expanded && (
        <div className={grid}>
          {links.map(({ icon, label, link }) => (
            <Button
              key={label}
              to={link}
              color="none"
              className="flex-col gap-1 px-0 [&>svg]:text-2xl"
            >
              {icon}
              <span className="text-sm whitespace-nowrap trim">{label}</span>
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}

// phosphor's youtube logo has bulging sides, so draw plain rounded rect on same 256 grid
function YouTubeIcon() {
  return (
    <svg
      viewBox="0 0 256 256"
      width="1em"
      height="1em"
      fill="currentColor"
      className="icon"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M72 40h112a48 48 0 0 1 48 48v80a48 48 0 0 1-48 48H72a48 48 0 0 1-48-48V88a48 48 0 0 1 48-48ZM104 88v80l68-40Z"
      />
    </svg>
  );
}
