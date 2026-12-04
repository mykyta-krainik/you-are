# pages/

Intentionally empty. Next.js treats `src/pages` as a Pages Router directory unless a root `pages/` exists, so this folder keeps it from routing the Feature-Sliced Design `src/pages` layer.

Routes live in `app/`, which only re-exports page components from `src/pages`.
