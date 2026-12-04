import type { FullConfig } from '@playwright/test';

// next dev compiles a route on its first request. Compile the pages the tests visit up front, so a
// cold compile does not swallow the start of a stream the tests want to watch.
const PAGES = ['/register', '/stories', '/stories/new', '/stories/00000000-0000-4000-8000-000000000000'];

export default async function warmUpWeb(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error('baseURL is not set');
  for (const path of PAGES) {
    const response = await fetch(new URL(path, baseURL));
    if (!response.ok) throw new Error(`Warm-up of ${path} got ${response.status}`);
  }
}
