import { isArtistDetailPath } from "./music/artist-routes.ts";

const pageOrder = ["/", "/projects", "/uses", "/music", "/music/artists", "/music/artists/:artist", "/resume"];

export function pageDirection(from: string, to: string): "forward" | "back" | "none" {
  const normalize = (path: string) => path.split(/[?#]/)[0].replace(/\/$/, "") || "/";
  const source = normalize(from), target = normalize(to);
  if (source === target) return "none";
  const route = (path: string) => isArtistDetailPath(path) ? "/music/artists/:artist" : path;
  const sourceIndex = pageOrder.indexOf(route(source)), targetIndex = pageOrder.indexOf(route(target));
  if (sourceIndex >= 0 && sourceIndex === targetIndex) return "none";
  return (targetIndex < 0 ? pageOrder.length : targetIndex) > (sourceIndex < 0 ? pageOrder.length : sourceIndex) ? "forward" : "back";
}
