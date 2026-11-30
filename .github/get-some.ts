import { writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { chunk } from "lodash-es";

// node/server script to fetch ranked summer of math exposition video entries

const path = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "app",
  "data",
  "some.json",
);

type Entry = { id: string; title: string; year: number; rank: number };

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

type ArchivePage = {
  pages: number;
  entries: { title: string; url: string | null; rank: number | null }[];
};

// get all ranked video entries from archive
const entries: Entry[] = [];
for (let year = 2021; year <= new Date().getFullYear(); year++) {
  for (let page = 1, pages = 1; page <= pages; page++) {
    const url = `https://some.3b1b.co/archive/__data.json?year=${year}&category=video&page=${page}`;
    // known shape from some.3b1b.co/archive load function
    const data = (await fetchSvelteData(url)) as ArchivePage;
    pages = data.pages;
    for (const { title, url, rank } of data.entries) {
      const id = getId(url ?? "");
      if (id && rank) entries.push({ id, title: title.trim(), year, rank });
    }
  }
}

// youtube has thumbnail at this size for every available video
const isAvailable = async ({ id }: Entry) =>
  (
    await fetch(`https://img.youtube.com/vi/${id}/hqdefault.jpg`, {
      method: "HEAD",
    })
  ).ok;

// remove deleted/private videos
const available: Entry[] = [];
for (const batch of chunk(entries, 50)) {
  const checks = await Promise.all(batch.map(isAvailable));
  available.push(...batch.filter((_, index) => checks[index]));
}

writeFileSync(path, JSON.stringify(available, null, 2) + "\n");
