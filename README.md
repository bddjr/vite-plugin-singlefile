# vite plugin singlefile

Embed all assets into `dist/index.html`

Preview: https://bddjr.github.io/vite-plugin-singlefile/#/

> [!TIP]  
> You may need: [vite-plugin-singlefile-compression](https://github.com/bddjr/vite-plugin-singlefile-compression)  

## Setup

```
npm i -D @bddjr/vite-plugin-singlefile@latest
```

Then modify `vite.config.ts`, like [website/vite.config.ts](website/vite.config.ts)

```diff
+ import singleFile from '@bddjr/vite-plugin-singlefile'

  export default defineConfig({
    plugins: [
      vue(),
      vueDevTools(),
+     singleFile(),
    ],
```

Then use hash history, like [website/src/router/index.ts](website/src/router/index.ts)

```diff
  const router = createRouter({
-   history: createWebHistory(),
+   history: createWebHashHistory(),
```

## Options

Example:

```ts
singleFile({
  rename: 'example.html',
  minifyHTML: true,
  minifyInlineJS: true,
})
```

### rename

Rename index.html

type: `string`

### minifyHTML

Default: `true` (boolean, since 3.1.0)

Remove ordinary comments, shorten attributes and omit optional HTML tags.
Keep spaces between inline words and preserve preformatted text.
Set `minifyHTML: false` if your page depends on exact whitespace or custom comment markers.

### minifyInlineJS

Default: `true` (boolean, since 3.1.0)

Minify classic inline scripts in place using Vite's built-in minifier
(Oxc on Vite 8, esbuild on Vite 3–7). Global names and script order are preserved.
This option skips modules, scripts with `src`, import maps and JSON data.

Set `minifyInlineJS: false` to leave classic scripts unchanged.
This option works independently of `minifyHTML`.

### tryInlineHtmlAssets

Try inline html used assets, if inlined or not used in JS.

default: `true`

type: `boolean`

### removeInlinedAssetFiles

Remove inlined asset files.

default: `true`

type: `boolean`

### tryInlineHtmlPublicIcon

Try inline html icon, if icon is in public dir.

default: `true`

type: `boolean`

### removeInlinedPublicIconFiles

Remove inlined html icon files.

default: `true`

type: `boolean`


## Effect

Preview: https://bddjr.github.io/vite-plugin-singlefile/#/

```
vite v8.2.2 building client environment for production...
✓ 44 modules transformed.
computing gzip size...
dist/index.html  124.09 kB │ gzip: 43.61 kB

✓ built in 380ms
```

## Clone

```
git clone https://github.com/bddjr/vite-plugin-singlefile
cd vite-plugin-singlefile
pnpm i
pnpm build
```
