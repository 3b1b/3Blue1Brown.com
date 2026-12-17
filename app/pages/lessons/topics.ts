import { mapValues, omit } from "lodash-es";
import bestOf from "~/data/best-of.json";
import _topics from "~/data/topics.json";
import { byDate } from "~/pages/lessons/lessons";
import { importAssets } from "~/util/import";

// import topic images
const [getImage] = importAssets(
  import.meta.glob<{ default: string }>("./topics/*.webp", { eager: true }),
  undefined,
  (module) => module.default,
);

// list of topics
export const topics = mapValues(
  omit(_topics, "miscellaneous"),
  // derive extras
  (topic, id) => ({
    id,
    image: getImage(id) ?? "",
    ...topic,
  }),
);

export type TopicId = keyof typeof topics;

// lesson lists that aren't topics
export const views = {
  all: { title: "All", lessons: byDate },
  "best-of": { title: "Best Of", lessons: bestOf },
};

export type ViewId = keyof typeof views;

// get topic or view by id
export const getList = (id: string) =>
  id in topics
    ? topics[id as TopicId]
    : id in views
      ? views[id as ViewId]
      : undefined;

// get topic that lesson is in
export const getTopic = (id: string) => {
  for (const topic of Object.values(topics))
    if (topic.lessons.includes(id)) return topic;
};

// list of lessons not in any topic
export const miscellaneous = byDate.filter((id) => !getTopic(id)).sort();
