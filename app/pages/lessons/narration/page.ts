// reading the lesson page's narrated sentences and words, marked at build time (see sentences.ts)

export type Sentence = {
  element: HTMLElement;
  // paragraph or list item it's in
  paragraph: Element;
  // ms in audio
  start: number;
  end: number;
  // start of each word, in ms from start of sentence. empty if words aren't timed.
  words: number[];
};

// math before and after mathjax renders it
const math = "code.language-math, mjx-container";

// sentences with audio, in order
export const findSentences = () =>
  [...document.querySelectorAll<HTMLElement>("main [data-narration]")].map(
    (element): Sentence => {
      const [start = 0, end = 0] = (element.dataset.narration ?? "")
        .split("-")
        .map(Number);
      return {
        element,
        paragraph: element.closest("p, li") ?? element,
        start,
        end,
        words: element.dataset.narrationWords?.split(" ").map(Number) ?? [],
      };
    },
  );

// words of sentence, split the same way as when recorded (see getWords in sentences.ts)
const findWords = (sentence: Element) => {
  const words: Range[] = [];
  // word that next text continues, e.g. "<strong>v</strong>'s"
  let word: Range | undefined;
  const walk = (node: Node) => {
    if (node instanceof Text)
      for (const { 0: piece, index } of node.data.matchAll(/\s+|\S+/g)) {
        if (/\s/.test(piece)) word = undefined;
        else {
          if (!word) {
            word = document.createRange();
            word.setStart(node, index);
            words.push(word);
          }
          word.setEnd(node, index + piece.length);
        }
      }
    else if (node instanceof Element) {
      if (node.matches(math)) {
        const range = document.createRange();
        range.selectNode(node);
        words.push(range);
        word = undefined;
      } else if (node.matches("br")) word = undefined;
      // footnote numbers aren't read
      else if (!node.matches("sup > button")) node.childNodes.forEach(walk);
    }
  };
  sentence.childNodes.forEach(walk);
  return words;
};

const wordsCache = new WeakMap<Element, Range[]>();

// part of sentence being read, at time in ms from start of sentence. words that start together are said together,
// e.g. math and punctuation right after it.
export const findWord = (sentence: Sentence, time: number) => {
  let words = wordsCache.get(sentence.element);
  // find again if math was rendered since
  if (!words || words.some((word) => word.collapsed)) {
    words = findWords(sentence.element);
    wordsCache.set(sentence.element, words);
  }
  // page doesn't match recording, e.g. a component renders text differently
  if (words.length !== sentence.words.length) return;

  const last = sentence.words.findLastIndex((start) => start <= time);
  const first = sentence.words.indexOf(sentence.words[last] ?? -1);
  const start = words[first];
  const end = words[last];
  if (!start || !end) return;
  const range = document.createRange();
  range.setStart(start.startContainer, start.startOffset);
  range.setEnd(end.endContainer, end.endOffset);
  return range;
};

// box of paragraph's first letter, in viewport coordinates
export const firstLetter = (paragraph: Element) => {
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const index = node.textContent?.search(/\S/) ?? -1;
    if (index === -1) continue;
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + 1);
    return range.getBoundingClientRect();
  }
};

// left edge of text column paragraph is in, in viewport coordinates
export const contentLeft = (paragraph: Element) => {
  const section = paragraph.closest("section");
  if (!section) return paragraph.getBoundingClientRect().left;
  const { left } = section.getBoundingClientRect();
  return left + parseFloat(getComputedStyle(section).paddingLeft);
};

// is element fully (or partly) on screen
export const onScreen = (element: Element, partly = false) => {
  const { top, bottom } = element.getBoundingClientRect();
  return partly
    ? bottom > 0 && top < window.innerHeight
    : top >= 0 && bottom <= window.innerHeight;
};
