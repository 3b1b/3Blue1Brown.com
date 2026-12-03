import { PauseIcon, PlayIcon } from "@phosphor-icons/react";
import clsx from "clsx";
import { contentLeft, firstLetter } from "~/pages/lessons/narration/page";

type Props = {
  paragraph: Element;
  // whether paragraph is being read
  active: boolean;
  onClick: () => void;
};

// px between button and text
const gap = 8;

// smallest size of button, in px
const minSize = 20;

// play/pause button in margin next to first line of paragraph
export default function ParagraphButton({ paragraph, active, onClick }: Props) {
  const { top, height } = paragraph.getBoundingClientRect();
  // about as big as text, never bigger than paragraph
  const fontSize = parseFloat(getComputedStyle(paragraph).fontSize) || minSize;
  const size = Math.min(Math.max(fontSize, minSize), height);
  // center on text of first line
  const letter = firstLetter(paragraph);
  const center = letter ? letter.top + letter.height / 2 : top + size / 2;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={active ? "Pause reading" : "Read aloud from here"}
      className={clsx(
        "absolute z-10 grid place-items-center rounded-full bg-white shadow-md transition starting:opacity-0 print:hidden",
        active ? "text-theme" : "text-black hocus:text-theme",
      )}
      style={{
        width: size,
        height: size,
        top: window.scrollY + center - size / 2,
        // keep on screen when margin is narrow
        left: Math.max(
          window.scrollX + contentLeft(paragraph) - gap - size,
          gap / 4,
        ),
      }}
    >
      {active ? (
        <PauseIcon weight="fill" className="size-7/10" />
      ) : (
        <PlayIcon weight="fill" className="size-3/4" />
      )}
    </button>
  );
}
