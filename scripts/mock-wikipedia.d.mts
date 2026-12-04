/** Types for the dependency-free mock Wikipedia server, so TypeScript tests can reuse its fixtures. */
export function handleWikipediaRequest(url: string | URL): { status: number; body: unknown };
