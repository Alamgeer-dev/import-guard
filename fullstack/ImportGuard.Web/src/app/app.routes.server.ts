import { RenderMode, ServerRoute } from '@angular/ssr';
import { GUIDES } from './core/guides';

/**
 * Public pages are prerendered so crawlers receive the real title, canonical,
 * description and content in the initial HTML. Account pages stay client-only.
 */
export const serverRoutes: ServerRoute[] = [
  { path: 'dashboard', renderMode: RenderMode.Client },
  { path: 'admin', renderMode: RenderMode.Client },
  { path: 'login', renderMode: RenderMode.Client },
  { path: 'register', renderMode: RenderMode.Client },
  {
    path: 'guides/:slug',
    renderMode: RenderMode.Prerender,
    async getPrerenderParams() {
      return GUIDES.map(guide => ({ slug: guide.slug }));
    },
  },
  { path: '**', renderMode: RenderMode.Prerender },
];
