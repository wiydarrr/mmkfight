export function onRequest({ request, next }) {
  const target = new URL(request.url);
  if (target.hostname !== "mmkfight.pages.dev") return next();
  target.hostname = "mmkfight.com";
  return new Response(null, {
    status: 302,
    headers: { Location: target.href, "Cache-Control": "no-store" }
  });
}
