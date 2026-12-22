# apps/web-placeholder

Placeholder "in progress" page served at https://ember-ai.dev. This is not the web app. The real frontend lives in `apps/web`. Delete this folder once `apps/web` is deployed to the domain.

One static `public/index.html` with no build step, served by a Cloudflare Worker (`wrangler.jsonc`).

```sh
npx wrangler deploy
```
