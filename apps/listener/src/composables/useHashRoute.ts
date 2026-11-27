import { onScopeDispose, ref } from "vue";

export type Route = { name: "catalog" } | { name: "lesson"; id: string };

function parseHash(hash: string): Route {
  const value = hash.replace(/^#\/?/, "");
  if (value.startsWith("lesson/")) {
    const id = decodeURIComponent(value.slice("lesson/".length));
    if (id) return { name: "lesson", id };
  }
  return { name: "catalog" };
}

export function useHashRoute() {
  const route = ref<Route>(
    typeof window === "undefined" ? { name: "catalog" } : parseHash(window.location.hash),
  );

  function apply() {
    route.value = parseHash(window.location.hash);
  }

  function goCatalog() {
    if (window.location.hash !== "#/") window.location.hash = "#/";
    else apply();
  }

  function goLesson(id: string) {
    const hash = `#/lesson/${encodeURIComponent(id)}`;
    if (window.location.hash !== hash) window.location.hash = hash;
    else apply();
  }

  if (typeof window !== "undefined") {
    window.addEventListener("hashchange", apply);
    onScopeDispose(() => window.removeEventListener("hashchange", apply));
  }

  return { route, goCatalog, goLesson };
}
