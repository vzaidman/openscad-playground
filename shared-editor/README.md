# Shared editor deployment

The optional shared build opens one SCAD source in Main, Draft 1 or Draft 2. Each draft copies Main on first use. Saves are explicit and independent for each slot. Promoting a saved draft requires confirmation. Both editors can use either draft.

## Build

1. Follow the root README to install dependencies and build the production Playground, including its WASM engine and library assets in `dist/`.
2. Run `node --test shared-editor/slots.test.mjs`.
3. Run `node shared-editor/build.mjs ../shared-build` from the repository root. Choose a new output directory. The ordinary Playground build remains unchanged.

## Host and initialize

Serve the generated `dist/client` assets and `dist/server/index.js` Worker together at the root of a dedicated private origin. Configure an R2 bucket binding named `BUCKET` and the host's static asset binding named `ASSETS`. Route `/api/model` to the Worker. Use a dedicated origin without an existing offline service worker.

The included Worker expects the authenticated identity headers supplied by a **trusted ChatGPT Sites gateway**. Configure Site sign-in and its audience, and set the private `DESIGN_EDITORS` environment variable to the comma-separated email addresses of authorized editors. Do not expose the Worker directly on an unprotected origin that accepts caller-supplied identity headers. Other hosts must implement verified authentication before using these routes.

Upload the starting UTF-8 SCAD source to `design/main.scad` in that bucket, or point `MAIN_OBJECT_KEY` at an existing Main object. No model, bucket identifier, member list or hosting project is bundled. On Sites, use the destination project's own hosting manifest with `r2` set to `"BUCKET"` and deploy the generated Worker and assets there.

Drafts use `design/slots/draft-1.scad` and `design/slots/draft-2.scad`. Before replacing a file, the Worker stores a copy under `history/` in the same bucket and conditionally writes against the loaded revision. A stale tab can download its draft and reopen the latest version. History has no restore UI and is in the same failure domain as the live files.
