import type { Sentence } from "~/pages/lessons/narration/page";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEventListener } from "@reactuses/core";
import { useAtomValue } from "jotai";
import { throttle, uniq } from "lodash-es";
import { stop as stopVideos, videoPlayingAtom } from "~/components/video";
import {
  contentLeft,
  findSentences,
  findWord,
  onScreen,
} from "~/pages/lessons/narration/page";
import ParagraphButton from "~/pages/lessons/narration/ParagraphButton";
import Player from "~/pages/lessons/narration/Player";
import { getAtom } from "~/util/atom";
import { scrollTo } from "~/util/dom";

type Props = {
  // audio of whole lesson
  src: string;
  // length of audio
  minutes: number;
};

// classes on sentence being read
const highlight = ["bg-theme/15", "box-decoration-clone", "rounded-md"];

// px left of text column that counts as hovering paragraph
const gutter = 48;

// read lesson aloud, highlighting each sentence and word as it's read
export default function Narration({ src, minutes }: Props) {
  const audio = useRef<HTMLAudioElement>(null);

  // highlight over word being read
  const wordHighlight = useRef<HTMLDivElement>(null);

  // sentence being read, or paused on. also kept in ref, for syncing every frame.
  const [current, setCurrent] = useState<Sentence>();
  const currentRef = useRef<Sentence>(undefined);
  const select = (sentence?: Sentence) => {
    currentRef.current = sentence;
    setCurrent(sentence);
  };

  // whether audio is playing
  const [playing, setPlaying] = useState(false);

  // position and length of audio, in seconds
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(minutes * 60);

  // playback speed
  const [rate, setRate] = useState(1);

  // paragraph under mouse
  const [hovered, setHovered] = useState<Element>();

  // all sentences in lesson, in order. looked up once lesson has rendered.
  const sentencesRef = useRef<Sentence[]>(undefined);
  const getSentences = () => (sentencesRef.current ??= findSentences());

  // start reading from sentence
  const playFrom = (sentence?: Sentence) => {
    const element = audio.current;
    if (!element || !sentence) return;
    // only download audio once needed
    if (!element.src) element.src = src;
    const time = sentence.start / 1000;
    element.currentTime = time;
    // some browsers ignore seek before audio has loaded
    if (element.readyState === HTMLMediaElement.HAVE_NOTHING)
      element.addEventListener(
        "loadedmetadata",
        () => (element.currentTime = time),
        { once: true },
      );
    select(sentence);
    play();
  };

  const play = () => {
    // one thing talking at a time
    if (getAtom(videoPlayingAtom)) stopVideos();
    audio.current?.play().catch(console.error);
  };

  const pause = () => audio.current?.pause();

  // play/pause whole lesson
  const toggle = () => {
    if (playing) pause();
    else if (current) play();
    else playFrom(getSentences()[0]);
  };

  // play/pause from paragraph
  const toggleParagraph = (paragraph: Element) => {
    if (paragraph === current?.paragraph) return playing ? pause() : play();
    playFrom(
      getSentences().find((sentence) => sentence.paragraph === paragraph),
    );
  };

  // keep current sentence and word in sync with audio
  const sync = () => {
    const element = audio.current;
    let sentence = currentRef.current;
    if (!element || !sentence) return;
    const time = element.currentTime * 1000;

    // reading past current sentence (with leeway for seeking imprecision)
    if (time < sentence.start - 200 || time >= sentence.end) {
      const sentences = getSentences();
      // audio jumped elsewhere, e.g. from progress bar or system media controls
      if (time < sentence.start || time > sentence.end + 1000) {
        const found = sentences.find(
          ({ start, end }) => time >= start && time < end,
        );
        if (found) select((sentence = found));
      }
      // current sentence ended
      else {
        const next = sentences[sentences.indexOf(sentence) + 1];
        if (!next) {
          pause();
          select(undefined);
          return;
        }
        // next sentence isn't next in audio (e.g. same sentence earlier in lesson), so jump to it
        if (Math.abs(next.start - sentence.end) > 100)
          element.currentTime = next.start / 1000;
        select((sentence = next));
      }
    }

    showWord(sentence, time - sentence.start);
  };

  // move highlight to word being read
  const showWord = (sentence: Sentence, time: number) => {
    const overlay = wordHighlight.current;
    if (!overlay) return;
    const rect = findWord(sentence, time)?.getClientRects()[0];
    if (!rect) {
      overlay.hidden = true;
      return;
    }
    const top = window.scrollY + rect.top;
    const left = window.scrollX + rect.left - 2;
    // glide to next word on same line, jump to other lines
    const jump = overlay.hidden || overlay.dataset.top !== String(top);
    overlay.style.transitionDuration = jump ? "0s" : "";
    overlay.style.transform = `translate(${left}px, ${top}px)`;
    overlay.style.width = `${rect.width + 4}px`;
    overlay.style.height = `${rect.height}px`;
    overlay.dataset.top = String(top);
    overlay.hidden = false;
  };

  // sync every frame while playing, as words go by faster than audio time updates
  const onFrame = useEffectEvent(sync);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const loop = () => {
      onFrame();
      frame = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  // keep word highlight in place when page reflows
  useEventListener("resize", sync);

  // highlight sentence being read
  useEffect(() => {
    const element = current?.element;
    if (!element) return;
    element.classList.add(...highlight);
    return () => element.classList.remove(...highlight);
  }, [current]);

  // follow along when reading reaches a new paragraph, unless user has scrolled elsewhere
  const followed = useRef<Element>(undefined);
  const paragraph = current?.paragraph;
  useEffect(() => {
    if (!playing || !paragraph || paragraph === followed.current) return;
    const following = !followed.current || onScreen(followed.current, true);
    if (following && !onScreen(paragraph)) {
      // center paragraph, or show its start if it's taller than screen
      const tall = paragraph.clientHeight > window.innerHeight * 0.8;
      scrollTo(paragraph, {
        behavior: "smooth",
        block: tall ? "start" : "center",
      });
    }
    followed.current = paragraph;
  }, [playing, paragraph]);

  // stop when a video starts
  const videoPlaying = useAtomValue(videoPlayingAtom);
  useEffect(() => {
    if (videoPlaying) audio.current?.pause();
  }, [videoPlaying]);

  // show play button next to paragraph under mouse
  const onPointerMove = useMemo(
    () =>
      throttle((event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        const { clientX: x, clientY: y } = event;
        const paragraphs = uniq(
          (sentencesRef.current ??= findSentences()).map(
            ({ paragraph }) => paragraph,
          ),
        );
        setHovered(
          paragraphs.find((paragraph) => {
            const { top, bottom, right } = paragraph.getBoundingClientRect();
            const left = contentLeft(paragraph) - gutter;
            return y >= top && y <= bottom && x >= left && x <= right;
          }),
        );
      }, 100),
    [],
  );
  useEventListener("pointermove", onPointerMove);

  // paragraphs to show play buttons next to
  const buttons = uniq([paragraph, hovered]).filter((paragraph) => !!paragraph);

  return (
    <>
      <Player
        playing={playing}
        started={!!current}
        minutes={minutes}
        time={time}
        duration={duration}
        rate={rate}
        onToggle={toggle}
        onSeek={(time) => {
          if (audio.current) audio.current.currentTime = time;
        }}
        onRate={(rate) => {
          if (audio.current)
            audio.current.playbackRate = audio.current.defaultPlaybackRate =
              rate;
          setRate(rate);
        }}
      />

      <audio
        ref={audio}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => {
          setTime(event.currentTarget.currentTime);
          sync();
        }}
        onDurationChange={({ currentTarget: { duration } }) => {
          if (Number.isFinite(duration)) setDuration(duration);
        }}
        onEnded={() => select(undefined)}
        onError={() => console.error("Couldn't load narration", src)}
      >
        {/* text being read is highlighted on page */}
        <track kind="captions" label="Lesson text" />
      </audio>

      {!!current &&
        createPortal(
          <div
            ref={wordHighlight}
            hidden
            className="pointer-events-none absolute top-0 left-0 z-10 rounded-md bg-theme/30 mix-blend-multiply transition-[transform,width,height] duration-100 ease-out dark:mix-blend-screen print:hidden"
          />,
          document.body,
        )}

      {!!buttons.length &&
        createPortal(
          buttons.map((paragraph, key) => (
            <ParagraphButton
              key={key}
              paragraph={paragraph}
              active={paragraph === current?.paragraph && playing}
              onClick={() => toggleParagraph(paragraph)}
            />
          )),
          document.body,
        )}
    </>
  );
}
