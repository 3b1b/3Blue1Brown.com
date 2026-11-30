import { writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { chunk } from "lodash-es";

// node/server script to fetch ranked summer of math exposition entries

const path = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "app",
  "data",
  "some.json",
);

// where some.3b1b.co hosts entry thumbnails
const thumbnailBase = "https://some-assets.nyc3.digitaloceanspaces.com/";

type Base = { title: string; year: number; rank: number };
type Video = Base & { id: string };
// empty thumbnail if none
type NonVideo = Base & { url: string; thumbnail: string };

type ArchivePage = {
  pages: number;
  entries: {
    title: string;
    url: string | null;
    thumbnail: string | null;
    rank: number | null;
  }[];
};

// youtube id from various youtube url formats
const getId = (url = "") =>
  url.match(
    /youtu(?:\.be\/|be\.com\/(?:embed\/|shorts\/|watch\?v=))([\w-]{11})/,
  )?.[1];

// fetch sveltekit page data and un-flatten devalue format
// https://github.com/Rich-Harris/devalue
const fetchSvelteData = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw Error(`${response.status} ${url}`);
  const { nodes } = await response.json();
  const data: unknown[] = nodes.at(-1).data;
  const hydrate = (index: number): unknown => {
    const value = data[index];
    if (Array.isArray(value)) return value.map(hydrate);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value).map(([key, index]) => [key, hydrate(index)]),
      );
    return value;
  };
  return hydrate(0);
};

// get all ranked entries of category from archive
const getEntries = async (category: "video" | "non-video") => {
  const entries: (ArchivePage["entries"][number] & Base)[] = [];
  for (let year = 2021; year <= new Date().getFullYear(); year++) {
    for (let page = 1, pages = 1; page <= pages; page++) {
      const url = `https://some.3b1b.co/archive/__data.json?year=${year}&category=${category}&page=${page}`;
      // known shape from some.3b1b.co/archive load function
      const data = (await fetchSvelteData(url)) as ArchivePage;
      pages = data.pages;
      for (const entry of data.entries)
        if (entry.url && entry.rank)
          entries.push({
            ...entry,
            title: entry.title.trim(),
            year,
            rank: entry.rank,
          });
    }
  }
  return entries;
};

// keep only items that pass async check, in parallel batches
const filterAsync = async <Item>(
  items: Item[],
  check: (item: Item) => Promise<boolean>,
) => {
  const kept: Item[] = [];
  for (const batch of chunk(items, 50)) {
    const checks = await Promise.all(batch.map(check));
    kept.push(...batch.filter((_, index) => checks[index]));
  }
  return kept;
};

const videos: Video[] = await filterAsync(
  (await getEntries("video")).flatMap(({ url, title, year, rank }) => {
    const id = getId(url ?? "");
    return id ? [{ id, title, year, rank }] : [];
  }),
  // youtube has thumbnail at this size for every available video
  async ({ id }) =>
    (
      await fetch(`https://img.youtube.com/vi/${id}/hqdefault.jpg`, {
        method: "HEAD",
      })
    ).ok,
);

const nonVideos: NonVideo[] = await filterAsync(
  (await getEntries("non-video")).map(
    ({ url, title, year, rank, thumbnail }) => ({
      url: url ?? "",
      title,
      year,
      rank,
      thumbnail: thumbnail ? thumbnailBase + thumbnail : "",
    }),
  ),
  // only remove if definitely gone
  // many sites block bots (e.g. 403) or are slow, keep those
  async ({ url }) => {
    try {
      const { status } = await fetch(url, {
        signal: AbortSignal.timeout(15 * 1000),
      });
      return status !== 404 && status !== 410;
    } catch (error) {
      // dead domain or broken https
      return !String(error).match(/unable to connect|certificate|tls/i);
    }
  },
);

writeFileSync(path, JSON.stringify({ videos, nonVideos }, null, 2) + "\n");
