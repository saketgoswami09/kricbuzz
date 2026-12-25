// Vite resolves existing files at build time, so empty slots never request missing URLs.
const files = import.meta.glob<string>("./images/*.{webp,jpg,jpeg,png,avif}", {
  eager: true,
  query: "?url",
  import: "default"
});

const images = new Map(
  Object.entries(files).map(([path, url]) => [path.slice("./images/".length, path.lastIndexOf(".")), url])
);

export function imageFor(name: string) {
  return images.get(name);
}
