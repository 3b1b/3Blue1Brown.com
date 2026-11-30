import { writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

// node/server script to fetch ranked summer of math exposition video entries

const path = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "app",
  "data",
  "some.json",
);

type Entry = { id: string; year: number; rank: number };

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
  entries: { url: string | null; rank: number | null }[];
};

// get all ranked video entries from archive
const entries: Entry[] = [];
for (let year = 2021; year <= new Date().getFullYear(); year++) {
  for (let page = 1, pages = 1; page <= pages; page++) {
    const url = `https://some.3b1b.co/archive/__data.json?year=${year}&category=video&page=${page}`;
    // known shape from some.3b1b.co/archive load function
    const data = (await fetchSvelteData(url)) as ArchivePage;
    pages = data.pages;
    for (const { url, rank } of data.entries) {
      const id = getId(url ?? "");
      if (id && rank) entries.push({ id, year, rank });
    }
  }
}

writeFileSync(path, JSON.stringify(entries, null, 2) + "\n");
