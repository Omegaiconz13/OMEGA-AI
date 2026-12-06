/**
 * Freebuff Sites entrypoint for the static Omega AI frontend.
 *
 * The app is a client-side Vite SPA. Sites serves the built assets through
 * env.ASSETS and the manifest's `spa` flag handles the index fallback for
 * client routes. The Python API is intentionally not part of this deployment.
 */
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
