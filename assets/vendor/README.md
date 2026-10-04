# Offline reader dependencies

- Marked **17.0.5**, `lib/marked.umd.js`, MIT license. Copied from the bundled workspace Node dependencies; upstream package: https://www.npmjs.com/package/marked/v/17.0.5.
- KaTeX **0.16.22**, `dist/katex.min.js`, `dist/katex.min.css`, and `dist/fonts/*.woff2`, MIT license. Retrieved with `npm pack katex@0.16.22 --ignore-scripts --registry=https://registry.npmjs.org`. Archive SHA-1: `d2b3d66464b1e6d69e6463b28a86ced5a02c5ccd`.

Licenses are included beside each library. These files are loaded from the site itself, including math fonts; visitors do not require a CDN or network connection when opening a downloaded copy. Both packages are used without package lifecycle scripts.
