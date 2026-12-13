import type { TopicId } from "~/pages/lessons/topics";
import { useEffect, useMemo, useRef, useState } from "react";
import { href, useLocation } from "react-router";
import {
  ArrowLeftIcon,
  BookOpenTextIcon,
  CaretDownIcon,
  FunnelIcon,
  HandPointingIcon,
  MagnifyingGlassIcon,
  PlayIcon,
  VideoCameraSlashIcon,
} from "@phosphor-icons/react";
import { useDebounce } from "@reactuses/core";
import clsx from "clsx";
import { FuseWorker } from "fuse.js/worker";
import { useAtom, useAtomValue } from "jotai";
import { omit } from "lodash-es";
import { event as analyticsEvent } from "~/components/Analytics";
import Button from "~/components/Button";
import Card from "~/components/Card";
import CheckBox from "~/components/CheckBox";
import { H2 } from "~/components/Heading";
import Tabs, { Panel } from "~/components/Tabs";
import TextBox from "~/components/TextBox";
import Tooltip from "~/components/Tooltip";
import { setAutoplay } from "~/pages/home/Theater";
import { byDate, getLesson } from "~/pages/lessons/lessons";
import { topics } from "~/pages/lessons/topics";
import { atomWithQuery, getAtom, setAtom } from "~/util/atom";
import { preserveScroll, scrollTo } from "~/util/dom";
import { mergeSearch } from "~/util/url";

// view tabs, by topic param value
const tabs = [
  { id: "best-of", title: "Best Of", limit: 3, more: "More", less: "Less" },
  { id: "all", title: "All", limit: 20, more: "Show All", less: "Show Less" },
  {
    id: "topics",
    title: "Topics",
    limit: 20,
    more: "Show All",
    less: "Show Less",
  },
] as const;

// topics to show in gallery (others are views in tabs)
const galleryTopics = omit(topics, ["all", "best-of"]);

// global selected topic
export const topicAtom = atomWithQuery("topic");
// global search query
export const searchAtom = atomWithQuery("search", 1000);
// global selected lesson
export const lessonAtom = atomWithQuery("lesson");

// lesson search section of home page
export default function Lessons() {
  return (
    <section className="bg-alt-white">
      <H2>
        <hr />
        Lessons
        <hr />
      </H2>

      <Search />
    </section>
  );
}

// lesson search sub section
export function Search({ dialog = false, close = () => {} }) {
  const searchBox = useRef<HTMLInputElement>(null);

  // current topic
  const topicId = useAtomValue(topicAtom) || "best-of";

  // current topic details
  const topic = topicId in topics ? topics[topicId as TopicId] : undefined;

  // is specific topic from gallery selected
  const galleryTopic = topicId in galleryTopics;

  // current tab
  const tab =
    tabs.find(({ id }) => id === (galleryTopic ? "topics" : topicId)) ??
    tabs[0];

  // fallback to all lessons when searching/filtering from curated views
  const fallbackTopic = () => {
    if (!topic || topicId === "best-of") setAtom(topicAtom, "all");
  };

  // current lesson
  const lessonId = useAtomValue(lessonAtom);

  // current topic lesson details
  const lessons = useMemo(
    // make stable reference
    () =>
      (topic?.lessons ?? byDate)
        ?.map((id) => getLesson(id)?.frontmatter)
        .filter((lesson) => !!lesson),
    [topic],
  );

  // current search
  const [_search, setSearch] = useAtom(searchAtom);
  const search = useDebounce(_search.trim(), 300);

  // other filters
  const [interactive, setInteractive] = useState(false);
  const [readable, setReadable] = useState(false);

  // make fuzzy search worker
  const searcher = useMemo(
    () =>
      new FuseWorker(lessons, {
        keys: ["title", "author", "description"],
        threshold: 0.2,
        ignoreLocation: true,
      }),
    [lessons],
  );

  // search results
  let [results, setResults] = useState<typeof lessons>([]);

  useEffect(() => {
    let latest = true;

    (async () => {
      // track analytics event
      analyticsEvent("lesson_search", { search });

      // filter by free text search
      let results = (await searcher.search(search)).map(
        (result) => result.item,
      );
      // if stale, ignore result
      if (!latest) return;

      // filter by other filters
      if (readable) results = results.filter((lesson) => lesson.readable);
      if (interactive) results = results.filter((lesson) => lesson.interactive);

      setResults(results);
    })();

    return () => {
      latest = false;
    };
  }, [searcher, search, readable, interactive]);

  // display certain topics in reverse order
  if (topicId === "all") results = results.toReversed();

  // show all or truncate results, per topic
  const [expanded, setExpanded] = useState("");
  const all = expanded === topicId;

  // current route
  const location = useLocation();

  // on page load
  useEffect(() => {
    // if user just navigated to topic/search, scroll to section
    if ((getAtom(topicAtom) || getAtom(searchAtom)) && !getAtom(lessonAtom))
      scrollTo(searchBox.current, { behavior: "instant" });
  }, []);

  // tab content
  const content = (
    <>
      {/* selected topic */}
      {galleryTopic && topic && (
        <div className="relative isolate flex flex-col items-center py-4">
          <div className="absolute top-0 -z-10 h-full w-screen self-center bg-secondary/10" />

          <div className="grid w-full grid-cols-3 gap-8 max-sm:grid-cols-1">
            <Button
              to={{
                search: mergeSearch(location.search, `topic=topics&search=`),
              }}
              className="self-center max-md:justify-self-center"
              onClick={() => {
                // clear search so user doesn't forget they're filtering by search
                setSearch("");
              }}
              aria-label="Back to all topics"
            >
              <ArrowLeftIcon />
              Topics
            </Button>
            <div className="col-span-2 flex flex-col gap-2">
              <div className="font-sans text-lg font-medium">{topic.title}</div>
              <div>{topic.description}</div>
            </div>
          </div>
        </div>
      )}

      {/* topic cards */}
      {topicId === "topics" && !search ? (
        <div id="results" className="grid grid-cols-3 gap-8 max-sm:grid-cols-2">
          {Object.entries(galleryTopics).map(([id, { title, image }]) => (
            <Card
              key={id}
              to={{ search: mergeSearch(location.search, `topic=${id}`) }}
              image={image}
              title={title}
              onClick={(event) => {
                // so user doesn't forget they're filtering by search
                setSearch("");
                // if in header search popup
                if (!event.currentTarget?.closest("section")) return;
                // don't conflict with selected lesson scroll
                if (lessonId) return;
                // scroll up to search box
                scrollTo(searchBox.current, { behavior: "instant" });
                // track analytics event
                analyticsEvent("select_topic", { id });
              }}
              aria-label={`Explore topic "${title}"`}
            />
          ))}
        </div>
      ) : results.length ? (
        <>
          {/* search result cards */}
          <div id="results" className="flex flex-col items-start gap-8">
            {results
              .slice(0, all ? Infinity : tab.limit)
              .map(
                ({
                  id = "",
                  title = "",
                  description = "",
                  image = "",
                  readable,
                  interactive,
                }) => {
                  // has video
                  const video = getLesson(id)?.frontmatter.video;

                  return (
                    <div
                      key={id}
                      className="relative flex flex-col items-start gap-4"
                    >
                      <Card
                        to={
                          video
                            ? {
                                pathname: "/",
                                search: mergeSearch(
                                  location.search,
                                  `lesson=${id}`,
                                ),
                              }
                            : ""
                        }
                        direction="row"
                        image={image}
                        title={title}
                        description={description}
                        className={clsx(lessonId === id && "opacity-50")}
                        onClick={() => {
                          close();
                          setAutoplay(true);
                        }}
                        aria-label={`Play lesson "${title}"`}
                        aria-current={lessonId === id}
                      >
                        {!video && (
                          <div className="flex items-center gap-2 text-sm text-gray">
                            <VideoCameraSlashIcon />
                            Text only
                          </div>
                        )}
                        {lessonId === id && (
                          <div className="absolute -top-4 -left-4 grid size-8 place-items-center rounded-full bg-theme text-white">
                            <PlayIcon />
                          </div>
                        )}
                      </Card>
                      {(readable || interactive) && (
                        <div
                          className={clsx(
                            "absolute bottom-1/2 left-full w-max translate-x-8 translate-y-1/2 max-lg:contents",
                            dialog && "contents",
                          )}
                        >
                          <Button
                            size="sm"
                            to={href("/lessons/:id", { id })}
                            className="justify-self-start"
                            onClick={close}
                          >
                            {readable ? (
                              <BookOpenTextIcon />
                            ) : interactive ? (
                              <HandPointingIcon />
                            ) : null}
                            <div
                              className={clsx(
                                "whitespace-nowrap",
                                readable && interactive && "text-sm",
                              )}
                            >
                              {[readable && "Read", interactive && "Interact"]
                                .filter(Boolean)
                                .join(" + ")}
                            </div>
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                },
              )}
          </div>

          {/* expand/collapse results */}
          {results.length > tab.limit && (
            // lightweight, like follow section
            <Button
              color="none"
              size="sm"
              className="self-center opacity-75 hocus:opacity-100"
              aria-expanded={all}
              aria-controls="results"
              onClick={(event) => {
                if (all) preserveScroll(event.currentTarget);
                setExpanded(all ? "" : topicId);
              }}
            >
              {all ? tab.less : tab.more}
              <CaretDownIcon
                className={clsx("icon transition", all && "rotate-180")}
              />
            </Button>
          )}
        </>
      ) : (
        // empty
        <div className="text-center text-gray">No results</div>
      )}
    </>
  );

  // search box and filters
  const searchBar = (
    <div className="flex grow gap-4 self-stretch">
      <TextBox
        ref={searchBox}
        icon={<MagnifyingGlassIcon />}
        value={_search}
        onChange={(value) => {
          setSearch(value);
          fallbackTopic();
        }}
        className="grow text-lg"
        placeholder="Search lessons..."
        aria-controls="results"
        autoComplete="off"
      />
      <Tooltip
        hover={false}
        trigger={
          <Button aria-label="More lesson filters">
            <FunnelIcon />
          </Button>
        }
      >
        <CheckBox
          value={readable}
          onChange={(value) => {
            setReadable(value);
            fallbackTopic();
          }}
        >
          Readable
        </CheckBox>
        <CheckBox
          value={interactive}
          onChange={(value) => {
            setInteractive(value);
            fallbackTopic();
          }}
        >
          Interactive
        </CheckBox>
      </Tooltip>
    </div>
  );

  return (
    <Tabs
      beside={searchBar}
      value={tabs.indexOf(tab)}
      onValueChange={(value: number) => {
        const id = tabs[value]?.id ?? "";
        // so user doesn't forget they're filtering by search
        if (id === "topics") setSearch("");
        setAtom(topicAtom, id);
      }}
    >
      {tabs.map(({ title }) => (
        <Panel key={title} title={title}>
          {content}
        </Panel>
      ))}
    </Tabs>
  );
}
