# Foldlet

[Open Foldlet on GitHub Pages](https://fuglede.github.io/foldlet/)

Open `Foldlet.html` in a modern browser such as Firefox or Chrome, or serve `dist/` over static HTTP. No back end or network dependencies. Drop one DRM-free EPUB, then download the imposed PDF. Print A4 landscape, 100%, two-sided, short-edge, one PDF page per side, booklet mode off.

The browser unpacks with [fflate 0.8.3](https://github.com/101arrowz/fflate/tree/v0.8.3) ([MIT license](dist/fflate-LICENSE.txt)), reads the package spine, draws fixed-layout XHTML with embedded assets in isolated SVG images and paginates ordinary text with simplified styling. Book Creator empty background pages can be removed. Layout adjustments include hiding empty comic placeholders, fitting short cover titles and keeping dialogue and columns away from folds. The PDF contains JPEG page images at about 254 dpi, without searchable text. For complex books check the output before printing. Limits are 120 MB input, 300 MB expanded, 1500 pages and about 450 MB rendered images. Image-heavy files may require additional memory.

The C module imposes sheets, pads blanks, sets print preferences and writes PDF objects and cross-reference offsets. To rebuild with Clang and wasm-ld available, run `sh build.sh` here. Set WASM_LD to the linker path if necessary. The generated engine.js embeds the same module for file URL usage. Run `python3 standalone.py` from the directory where you want the self-contained Foldlet.html. Run `node test.cjs` to check fold order.

## Publishing updates

GitHub Pages serves the root of the `gh-pages` branch. To publish changes, regenerate the standalone file with `python3 standalone.py`, commit the updated files on `main`, then run the following from the repository root.

```sh
node test.cjs
git push origin main
git subtree push --prefix dist origin gh-pages
```

Only the committed contents of `dist/` go to the Pages branch.
