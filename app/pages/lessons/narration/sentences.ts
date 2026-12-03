import { createHash } from "crypto";
import { existsSync, readFileSync } from "fs";
import { dirname, join } from "path";
import type { Paragraph, PhrasingContent, Root, Text } from "mdast";
import type { MdxJsxTextElement } from "mdast-util-mdx-jsx";
import type { Node } from "unist";
import type { VFile } from "vfile";
import { toString } from "mdast-util-to-string";
import { SKIP, visitParents } from "unist-util-visit-parents";

// splits lesson paragraphs into sentences. used at build time (to mark sentences that have audio) and by
// generate script (to record them), so both always agree on what a sentence is.

// timings of lesson's recorded audio (narration.mp3), saved next to its mdx by generate script
type Narration = {
  // kokoro voice used
  voice: string;
  // sentence hash -> start and end time in mp3, in ms
  sentences: Record<string, [number, number]>;
  // sentence hash -> start time of each of its words (see getWords), in ms from start of sentence
  words?: Record<string, number[]>;
};

// containers whose paragraphs are read aloud. all components (figure captions, questions, answers,
// collapsibles, etc.) are skipped.
const isReadable = (node: Node) =>
  ["root", "blockquote", "list", "listItem"].includes(node.type) ||
  (node.type === "mdxJsxFlowElement" &&
    "name" in node &&
    node.name === "section");

// sentence end punctuation (and any closing quotes/brackets), then whitespace
const sentenceEnd = /[.?!]["'”’)\]]*\s+/g;

// words ending in a period that don't end a sentence
const abbreviation =
  /\b(e\.g|i\.e|etc|vs|cf|Mr|Mrs|Ms|Dr|St|Fig|Eq|approx)\.$/i;

// read lesson's narration file, if it has been recorded
export const readNarration = (mdxPath: string) => {
  const path = join(dirname(mdxPath), "narration.json");
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  const narration: unknown = JSON.parse(text);
  if (!isNarration(narration)) throw Error(`Invalid narration file ${path}`);
  // length of audio
  const end = Math.max(
    ...Object.values(narration.sentences).map(([, end]) => end),
  );
  return {
    ...narration,
    minutes: Math.round(end / 1000 / 60),
    // changes whenever audio is re-recorded, to bust cache of mp3 hosted in bucket
    version: createHash("sha1").update(text).digest("hex").slice(0, 8),
  };
};

const isNarration = (value: unknown): value is Narration =>
  typeof value === "object" &&
  value !== null &&
  "sentences" in value &&
  typeof value.sentences === "object";

// remark plugin that wraps each sentence that has audio in a span with its timing, for player to find
export const remarkNarration = () => (tree: Root, file: VFile) => {
  const narration = readNarration(file.path);
  // lessons without audio keep their markup exactly as written
  if (!narration) return;

  forEachParagraph(tree, (paragraph) => {
    paragraph.children = splitSentences(paragraph.children).flatMap(
      (sentence) => {
        const hash = hashSentence(sentence);
        const timing = narration.sentences[hash];
        if (!timing) return sentence;
        const words = narration.words?.[hash];
        return wrap(sentence, {
          // when sentence is read, as "start-end" in ms
          "data-narration": timing.join("-"),
          // when each word is read, in ms from start of sentence
          ...(words?.length === getWords(sentence).length && {
            "data-narration-words": words.join(" "),
          }),
        });
      },
    );
  });
};

// all readable sentences of lesson, in order
export const getSentences = (tree: Root) => {
  const sentences: {
    hash: string;
    nodes: PhrasingContent[];
    // whether sentence ends its paragraph
    last: boolean;
  }[] = [];

  forEachParagraph(tree, (paragraph) => {
    const split = splitSentences(paragraph.children);
    split.forEach((nodes, index) =>
      sentences.push({
        hash: hashSentence(nodes),
        nodes,
        last: index === split.length - 1,
      }),
    );
  });

  return sentences;
};

// words of sentence as player highlights them while they're read: each run of text between whitespace, and each
// bit of math. player splits page's text into words the same way (see findWords in Narration.tsx).
export const getWords = (nodes: PhrasingContent[]) => {
  const words: PhrasingContent[] = [];
  // whether next text continues last word, e.g. "**v**'s"
  let joined = false;
  const walk = (node: PhrasingContent) => {
    if (node.type === "inlineMath") {
      words.push(node);
      joined = false;
    } else if (node.type === "break") joined = false;
    else if (node.type === "text" || node.type === "inlineCode") {
      for (const [piece] of node.value.matchAll(/\s+|\S+/g)) {
        const last = words.at(-1);
        if (/\s/.test(piece)) joined = false;
        else if (joined && last?.type === "text") last.value += piece;
        else {
          words.push({ type: "text", value: piece });
          joined = true;
        }
      }
    } else if ("children" in node) node.children.forEach(walk);
  };
  nodes.forEach(walk);
  return words;
};

// run func on each paragraph that is read aloud
const forEachParagraph = (tree: Root, func: (paragraph: Paragraph) => void) =>
  visitParents(tree, "paragraph", (paragraph, ancestors) => {
    if (ancestors.every(isReadable)) func(paragraph);
    return SKIP;
  });

// identify sentence by its text (tex source for math), so audio survives edits to other sentences
const hashSentence = (nodes: PhrasingContent[]) =>
  createHash("sha1")
    .update(toString(nodes).replace(/\s+/g, " ").trim())
    .digest("hex")
    .slice(0, 10);

// split inline content into sentences. whitespace between sentences stays at end of each one.
const splitSentences = (nodes: PhrasingContent[]) => {
  const sentences: PhrasingContent[][] = [[]];

  // start new sentence, unless current one is still empty
  const next = () => {
    if (sentences.at(-1)?.length) sentences.push([]);
  };
  const add = (node: PhrasingContent) => sentences.at(-1)?.push(node);

  for (const node of nodes) {
    if (node.type === "text") {
      // sentence ended inside previous element, e.g. "**Why?** Because..."
      const current = sentences.at(-1) ?? [];
      if (/^\s/.test(node.value) && /[.?!]["'”’)\]]*$/.test(toString(current)))
        next();
      splitText(node.value).forEach((value, index) => {
        if (index) next();
        if (value) add({ ...node, value });
      });
    }
    // split inside formatting, e.g. "**First. Second.**" -> "**First.** **Second.**"
    else if (
      node.type === "emphasis" ||
      node.type === "strong" ||
      node.type === "delete"
    ) {
      splitSentences(node.children).forEach((children, index) => {
        if (index) next();
        add({ ...node, children });
      });
    } else if (node.type === "break") {
      add(node);
      next();
    }
    // math, links, etc. stay whole
    else add(node);
  }

  return sentences.filter((sentence) => toString(sentence).trim());
};

// split text at sentence ends. last piece is empty if text ends a sentence, so next node starts a new one.
const splitText = (value: string) => {
  const pieces: string[] = [];
  let start = 0;
  for (const match of value.matchAll(sentenceEnd)) {
    const end = match.index + match[0].length;
    // not end of sentence
    if (/^[a-z]/.test(value.slice(end))) continue;
    if (abbreviation.test(value.slice(0, match.index + 1))) continue;
    pieces.push(value.slice(start, end));
    start = end;
  }
  pieces.push(value.slice(start));
  return pieces;
};

// wrap sentence in span with attributes, leaving surrounding whitespace outside so highlight hugs text
const wrap = (
  nodes: PhrasingContent[],
  attributes: Record<string, string>,
): PhrasingContent[] => {
  nodes = [...nodes];
  const before = takeSpace(nodes, 0);
  const after = takeSpace(nodes, -1);
  const span: MdxJsxTextElement = {
    type: "mdxJsxTextElement",
    name: "span",
    attributes: Object.entries(attributes).map(([name, value]) => ({
      type: "mdxJsxAttribute",
      name,
      value,
    })),
    children: nodes,
  };
  return [...before, span, ...after];
};

// remove whitespace from start (0) or end (-1) of sentence, and return it as text node
const takeSpace = (nodes: PhrasingContent[], index: 0 | -1): Text[] => {
  const node = nodes.at(index);
  if (node?.type !== "text") return [];
  const [space = ""] = node.value.match(index === 0 ? /^\s+/ : /\s+$/) ?? [];
  if (!space) return [];
  const rest =
    index === 0
      ? node.value.slice(space.length)
      : node.value.slice(0, -space.length);
  nodes.splice(
    index === 0 ? 0 : nodes.length - 1,
    1,
    ...(rest ? [{ ...node, value: rest }] : []),
  );
  return [{ type: "text", value: space }];
};
