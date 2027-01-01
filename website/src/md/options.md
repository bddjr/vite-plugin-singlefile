# Options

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
