// youtube helpers, usable in browser and node

// get video watch url
export const getWatch = (id: string, time = 0) =>
  `https://www.youtube.com/watch?v=${id}&t=${time}s`;

// get thumbnail image url
// maxresdefault not available for all videos (e.g. from smaller channels)
// hqdefault always is, but letterboxed to 4:3
export const getThumbnail = (
  id: string,
  size: "maxresdefault" | "hqdefault" = "maxresdefault",
) => `https://img.youtube.com/vi/${id}/${size}.jpg`;

// get video id from various youtube url formats
export const getId = (url: string) =>
  url.match(
    /youtu(?:\.be\/|be\.com\/(?:embed\/|shorts\/|watch\?v=))([\w-]{11})/,
  )?.[1];

// check if video still exists and is public
export const isAvailable = async (id: string) =>
  (await fetch(getThumbnail(id, "hqdefault"), { method: "HEAD" })).ok;
