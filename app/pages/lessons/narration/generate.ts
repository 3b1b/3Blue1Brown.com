import { execFileSync } from "child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import type { PhrasingContent, Root } from "mdast";
import { createProcessor } from "@mdx-js/mdx";
import { format, resolveConfig } from "prettier";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import topics from "~/data/topics.json";
import {
  getSentences,
  getWords,
  readNarration,
} from "~/pages/lessons/narration/sentences";
import { hasSymbols, speak } from "~/pages/lessons/narration/speech";

// record audio narration of lessons with kokoro text-to-speech
//
//   bun run narrate linear-algebra   (topic and/or lesson ids)
//   bun run narrate vectors --text   (only print what would be spoken, to check speech rules in speech.ts)
//   options: --voice am_michael, --speed 1
//
// writes narration.mp3 and narration.json (timing of each sentence and word) next to each lesson, commit both
// (maintainers can then move mp3s to bucket, see bucket/README.md).
// sentences are matched to audio by their text, so a sentence edited after recording is
// just not read until this is re-run (unchanged sentences come from cache, so re-running is quick).
//
// speech is made by narrate.py, on this machine or on another one over ssh. env vars:
//   NARRATION_HOST     ssh host to run on (default: this machine)
//   NARRATION_PYTHON   python with kokoro-onnx, soundfile, numpy, and (for align.py) torch, torchaudio, and av
//                      (default: python3)
//   KOKORO_MODEL, KOKORO_VOICES, NARRATION_CACHE, NARRATION_ALIGN_PYTHON, TORCH_HOME   see narrate.py, align.py

// seconds of silence after each sentence, and after each paragraph
const sentencePause = 0.3;
const paragraphPause = 0.7;

const defaultVoice = "am_michael";

const here = dirname(fileURLToPath(import.meta.url));
const lessonsFolder = join(here, "..");
const scripts = ["narrate.py", "align.py"].map((name) => join(here, name));

const { NARRATION_HOST: host, NARRATION_PYTHON: python = "python3" } =
  process.env;

// args
const args = process.argv.slice(2);
const option = (name: string) => {
  const index = args.indexOf(name);
  if (index === -1) return;
  return args.splice(index, 2)[1];
};
const voiceOption = option("--voice");
const speed = Number(option("--speed") ?? 1);
const textOnly = args.includes("--text");

// lesson ids from topic and lesson ids
const ids = args
  .filter((arg) => !arg.startsWith("--"))
  .flatMap(
    (arg) =>
      Object.entries(topics).find(([id]) => id === arg)?.[1].lessons ?? [arg],
  );

if (!ids.length) throw Error("No lessons given");

// find lesson's mdx file
const findLesson = (id: string) => {
  for (const year of readdirSync(lessonsFolder).filter((name) =>
    /^20\d\d$/.test(name),
  )) {
    const path = join(lessonsFolder, year, id, "index.mdx");
    if (existsSync(path)) return path;
  }
  throw Error(`No lesson "${id}"`);
};

// sentences of lesson, parsed the same way as mdx build
const getLessonSentences = (path: string) => {
  let sentences: ReturnType<typeof getSentences> = [];
  createProcessor({
    remarkPlugins: [
      remarkFrontmatter,
      remarkMath,
      remarkGfm,
      () => (tree: Root) => {
        sentences = getSentences(tree);
      },
    ],
  }).processSync(readFileSync(path, "utf8"));
  return sentences;
};

// sentence to record
type Job = {
  hash: string;
  speech: string;
  pause: number;
  // sentence's words on page
  words: PhrasingContent[];
};

// start and end of sentence in mp3, and of each word of its speech (null if not timed), in ms
type Timing = {
  start: number;
  end: number;
  words: ([number, number] | null)[];
};

// run command, showing its progress
const run = (command: string, args: string[]) =>
  execFileSync(command, args, { stdio: ["ignore", "pipe", "inherit"] })
    .toString()
    .trim();

// quote for remote shell
const quote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;

// speak jobs into one mp3, and return path to it and timings
const record = (jobs: Job[], voice: string) => {
  const local = mkdtempSync(join(tmpdir(), "narration-"));
  writeFileSync(
    join(local, "jobs.json"),
    JSON.stringify(
      jobs.map(({ hash, speech, pause }) => ({ hash, speech, pause })),
    ),
  );
  const files = ["jobs.json", "narration.mp3", "timings.json"];
  const params = [...files, voice, String(speed)];

  if (host) {
    const remote = run("ssh", [host, "mktemp -d"]);
    run("scp", [
      "-q",
      ...scripts,
      join(local, "jobs.json"),
      `${host}:${remote}`,
    ]);
    // pass on config for narrate.py and align.py
    const env = [
      "KOKORO_MODEL",
      "KOKORO_VOICES",
      "NARRATION_CACHE",
      "NARRATION_ALIGN_PYTHON",
      "TORCH_HOME",
    ]
      .filter((name) => process.env[name])
      .map((name) => `${name}=${quote(process.env[name] ?? "")}`);
    const command = [
      `cd ${remote} &&`,
      ...env,
      python,
      "narrate.py",
      ...params,
    ];
    try {
      // retry dropped connections. spoken sentences are cached, so retry picks up where it stopped.
      for (let attempt = 1; ; attempt++) {
        try {
          execFileSync(
            "ssh",
            ["-o", "ServerAliveInterval=30", host, command.join(" ")],
            { stdio: "inherit" },
          );
          break;
        } catch (error) {
          if (attempt === 3) throw error;
          console.info(`  ssh failed, retrying (${attempt}/3)`);
        }
      }
      run("scp", [
        "-q",
        `${host}:${remote}/narration.mp3`,
        `${host}:${remote}/timings.json`,
        local,
      ]);
    } finally {
      run("ssh", [host, `rm -rf ${remote}`]);
    }
  } else
    execFileSync(python, [scripts[0] ?? "", ...params], {
      cwd: local,
      stdio: "inherit",
    });

  // [start, end, words] of each job, in order
  const json: unknown = JSON.parse(
    readFileSync(join(local, "timings.json"), "utf8"),
  );
  const timings = (Array.isArray(json) ? json : []).map(
    (timing: unknown, index): Timing => {
      const [start, end, words] = Array.isArray(timing) ? timing : [];
      const spoken = jobs[index]?.speech.trim().split(/\s+/) ?? [];
      if (
        typeof start !== "number" ||
        typeof end !== "number" ||
        !Array.isArray(words) ||
        words.length !== spoken.length
      )
        throw Error(`Bad timing for sentence ${index}`);
      return {
        start,
        end,
        words: words.map((word: unknown) =>
          Array.isArray(word) ? [Number(word[0]), Number(word[1])] : null,
        ),
      };
    },
  );
  if (timings.length !== jobs.length)
    throw Error("Timings don't match sentences");

  return { folder: local, mp3: join(local, "narration.mp3"), timings };
};

// spoken words of text, compared without case or punctuation
const tokens = (speech: string) =>
  speech
    .trim()
    .split(/\s+/)
    .map((word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));

// longest common subsequence of two word lists, as pairs of indices into them. empty words never match.
const commonWords = (first: string[], second: string[]) => {
  const width = second.length + 1;
  // length of longest common subsequence of first from row on and second from column on
  const lengths = new Array<number>((first.length + 1) * width).fill(0);
  const length = (row: number, column: number) =>
    lengths[row * width + column] ?? 0;
  const equal = (row: number, column: number) =>
    !!first[row] && first[row] === second[column];
  for (let row = first.length - 1; row >= 0; row--)
    for (let column = second.length - 1; column >= 0; column--)
      lengths[row * width + column] = equal(row, column)
        ? length(row + 1, column + 1) + 1
        : Math.max(length(row + 1, column), length(row, column + 1));
  const pairs: [number, number][] = [];
  for (let row = 0, column = 0; row < first.length && column < second.length;) {
    if (equal(row, column)) pairs.push([row++, column++]);
    else if (length(row + 1, column) >= length(row, column + 1)) row++;
    else column++;
  }
  return pairs;
};

// when each word of sentence on page starts, in ms from start of sentence. page text and speech differ (math is
// said in words, abbreviations are expanded, etc.), so words are matched up by what they say.
const timeWords = ({ speech, words }: Job, timing: Timing) => {
  // start of each spoken word, untimed ones (e.g. a dash) starting when previous one ended
  const starts: number[] = [];
  let previous = timing.start;
  for (const word of timing.words) {
    starts.push(word?.[0] ?? previous);
    previous = word?.[1] ?? previous;
  }

  // what each page word says, e.g. one bit of math says several words
  const says = words.map((word) => tokens(speak([word])).filter(Boolean));
  const page = says.flatMap((said, word) =>
    said.map((token) => ({ token, word })),
  );
  const spoken = tokens(speech);

  // spoken word of each said token: matched one, or else one in proportion between neighboring matches
  const matches = commonWords(
    page.map(({ token }) => token),
    spoken,
  );
  const matched = new Map(matches);
  const anchors = [[-1, -1], ...matches, [page.length, spoken.length]];
  const spokenIndex = (index: number) => {
    const after = anchors.findIndex(([pageIndex = 0]) => pageIndex >= index);
    const [pageEnd = 0, spokenEnd = 0] = anchors[after] ?? [];
    const [pageStart = 0, spokenStart = 0] = anchors[after - 1] ?? [];
    const fraction = (index - pageStart) / (pageEnd - pageStart);
    return Math.round(spokenStart + fraction * (spokenEnd - spokenStart));
  };

  // page word starts with its first matched token (some, like "the vector" of math, can be dropped from speech),
  // else its first token, else (if it says nothing, e.g. a dash) with previous word
  let start = timing.start;
  return says.map((_, word) => {
    const indices = page.flatMap((token, index) =>
      token.word === word ? [index] : [],
    );
    const first = indices.find((index) => matched.has(index)) ?? indices[0];
    if (first !== undefined) {
      const spokenWord = matched.get(first) ?? spokenIndex(first);
      const clamped = Math.min(Math.max(spokenWord, 0), starts.length - 1);
      start = Math.max(start, starts[clamped] ?? start);
    }
    return start - timing.start;
  });
};

for (const id of ids) {
  const path = findLesson(id);
  const voice = voiceOption ?? readNarration(path)?.voice ?? defaultVoice;

  // sentences to record, once each
  const jobs = new Map<string, Job>();
  for (const { hash, nodes, last } of getLessonSentences(path)) {
    const speech = speak(nodes);
    // nothing to say, e.g. only an image
    if (!/[a-z0-9]/i.test(speech) || jobs.has(hash)) continue;
    jobs.set(hash, {
      hash,
      speech,
      pause: last ? paragraphPause : sentencePause,
      words: getWords(nodes),
    });
  }

  if (textOnly) {
    for (const { speech } of jobs.values())
      console.info(`${hasSymbols(speech) ? "SYMBOLS " : ""}${speech}`);
    continue;
  }

  console.info(`${id}: ${jobs.size} sentences, voice ${voice}`);
  const { folder, mp3, timings } = record([...jobs.values()], voice);

  // save audio and timings next to lesson
  copyFileSync(mp3, join(dirname(path), "narration.mp3"));
  const recorded = [...jobs.values()].map((job, index) => {
    const timing = timings[index];
    if (!timing) throw Error(`No timing for sentence ${index}`);
    return { hash: job.hash, timing, words: timeWords(job, timing) };
  });
  const file = join(dirname(path), "narration.json");
  const narration = {
    voice,
    sentences: Object.fromEntries(
      recorded.map(({ hash, timing }) => [hash, [timing.start, timing.end]]),
    ),
    words: Object.fromEntries(recorded.map(({ hash, words }) => [hash, words])),
  };
  writeFileSync(
    file,
    await format(JSON.stringify(narration), {
      ...(await resolveConfig(file)),
      filepath: file,
    }),
  );
  rmSync(folder, { recursive: true });
}
