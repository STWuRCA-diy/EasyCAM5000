# EasyCAM5000 - Browser-Based CAM Tools

> [!IMPORTANT]
> **This is a modified version of EasyCAM5000, not the original.** It is based on v1.7.9 by [Ricardo Marques (Eltryus)](https://github.com/RicardoJCMarques/EasyCAM5000) and was changed in December 2026 and January 2027 by [STWuRCA-diy](https://github.com/STWuRCA-diy), with the help of Claude (AI). The original author is not involved in it and does not endorse it. Please report problems with this version here, not to the original project.
>
> The changes were tested in a browser only, **not on a machine**. Check every G-code file before you run it.

## Hi everyone! :)

I design my own guitar pedal boards and make them from scratch, and I built myself a CNC machine for milling them (the board you see here is for a wah). EasyCAM5000 by Ricardo Marques is free, runs in the browser and looks really friendly, so I went with it. There were just a few things I wanted to change.. and this is what came out of it.

<img src="./images/fork/demo.gif" width="830" alt="Loading a board folder, reordering operations and simulating the board">

And here is the same wah board in real life, soldered and wired up :)

<img src="./images/fork/wah-components.jpg" height="360" alt="The assembled wah board, component side"> <img src="./images/fork/wah-copper.jpg" height="360" alt="The assembled wah board, copper side">

## What is different in this version

### Drop in a board folder and everything is ready

The program matches the files by name and role to the operations you saved before, then generates isolation, drilling and cutout in one go. No more setting up the same thing for every board ;)

<img src="./images/fork/saved-layout.png" width="830" alt="A board loaded from a folder, with isolation, drilling and cutout operations generated">

### Drag things around to change the milling order

Each file is a tile with its tool and its place in the order. Just drag it inside its group (Alt+Up and Alt+Down work too). Export and simulation follow the order.

<img src="./images/fork/reorder-tiles.png" width="830" alt="An isolation operation being dragged above another one">

### One button to simulate the whole board

The EasyView5000 simulator was already in the original, I just added a Simulate button, so you can play all operations (or one file) without exporting anything first. Click a side of the cube to look straight at it, and hide the tool if it gets in the way.

<img src="./images/fork/simulation.png" width="830" alt="The simulation in the middle of milling, with the tool and the toolpaths">

Here is the finished board, still in the stock, with the outline cut out around it:

<img src="./images/fork/board.png" width="830" alt="The finished board from above, with the cut-out outline around it">

You can also turn the material off and look at the toolpaths alone:

<img src="./images/fork/toolpaths.png" width="830" alt="Only the toolpaths of the whole board, without the material">

You can also flip the board over and check if the holes really go all the way through:

<img src="./images/fork/simulation-bottom.png" width="830" alt="The board seen from below, with open drill holes">

### And a few smaller things

- **Isolation:** passes have rounded ends on arcs and a 0.02 mm allowance, so they don't eat into the copper. The program also checks for gaps that are too narrow for your tool.
- **Drilling goes deeper by default:** the length of the drill tip is added to the depth, so the holes come out at full diameter underneath. Put some scrap under the board, your table will thank you ;) You can also turn it off in the drilling settings.
- **Tools and export:** your own tool list, one G-code file per operation in a ZIP, a G-code check before saving, and a PDF tool list.
- **Polish and English interface:** switch with PL | EN in the top right corner. On the first visit it follows your browser's language. The documentation pages are in English only.
- **Different defaults:** it starts in CNC mode, with the origin at the top right.
- **macOS desktop wrapper** (Electron) in [`desktop/`](./desktop/README.md).

If you want to see every changed line, here is the [comparison with the original](https://github.com/RicardoJCMarques/EasyCAM5000/compare/main...STWuRCA-diy:EasyCAM5000:main).

## Why I made this

I'd love to be able to program, but it's not my strong side and I don't really want to get into it (I know, I know ;D). So I did it like Rick Rubin, who is known for his taste and not for playing instruments: I said what I wanted and how it should work, and Claude (yes, AI) wrote the code. I'm really glad that's possible now, because I could make a tool for myself and share it with you.

And Ricardo did a really amazing job with the original! Without it, this version wouldn't exist.

Constructive criticism is very welcome :)

## Running this version

The live links below open the original app, not this version. To run this one, use `python3 serve.py` and open `http://127.0.0.1:8000/easytrace5000/`.

The licence is unchanged: AGPL-3.0-or-later. Some example files have their own licences, see [examples/README.md](./examples/README.md).

---

![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)
![Status: Active](https://img.shields.io/badge/status-active-success.svg)
![Tech: VanillaJS](https://img.shields.io/badge/tech-Vanilla_JS-yellow.svg)
![Tech: WebAssembly](https://img.shields.io/badge/tech-WebAssembly-blueviolet.svg)
![Accessibility: WCAG 2.1 AA Partial](https://img.shields.io/badge/accessibility-WCAG_2.1_AA_partial-yellow.svg)

A suite of CAM tools that run entirely in your browser. No installation, no accounts, no cloud processing - your files never leave your machine.

Every app shares one engine: analytic file parsing, a Clipper2/WASM geometry pipeline that keeps true arcs through boolean operations, toolpath planning with G2/G3 output, and ten post-processors.

---

## The apps

### EasyTrace5000 - PCB fabrication

Turns Gerber, Excellon and SVG into G-code for isolation milling, or into precision SVG/PNG for laser and vinyl work. Meant as an alternative to FlatCAM.

<div align="center">
  <img src="./images/EasyTrace5000.webp" width="830" height="467" alt="EasyTrace5000 workspace screenshot">
</div>

**[Open EasyTrace5000](https://cam.eltryus.design/easytrace5000/)** · [Documentation](https://cam.eltryus.design/easytrace5000/doc/) · [Repository README](./easytrace5000/README.md)

Isolation routing · copper clearing · drilling · board cutout with tabs · solder paste stencils · a fiber/UV laser pipeline (beta).

### EasyShape5000 - CNC routing

General routing from vector and mesh sources, from flat SVG cutting through 3D surfacing and 4th-axis work. Planned as a replacement for Easel, it now offers more operations and better toolpaths thanks to analytic G2/G3 arcs.

<div align="center">
  <img src="./images/EasyShape5000.webp" width="830" height="467" alt="EasyShape5000 workspace screenshot">
</div>

**[Open EasyShape5000](https://cam.eltryus.design/easyshape5000/)** · [Documentation](https://cam.eltryus.design/easyshape5000/doc/) · [Repository README](./easyshape5000/README.md)

Profile · pocket · drilling · engraving · v-carve · 3D relief · rotary (continuous radial and indexed 3+1), with a 3D toolpath preview.

### EasyView5000 - G-code viewer

Plays a G-code program from any CAM back the way a control runs it: every move in 3D, timed with the machine's acceleration, with the material each tool removes. Programs from the two CAM apps carry their tools and stock, so they open ready to simulate.

<div align="center">
  <img src="./images/EasyView5000.webp" width="830" height="467" alt="EasyShape5000 workspace screenshot">
</div>

**[Open EasyView5000](https://cam.eltryus.design/easyview5000/)** · [Repository README](./easyview5000/README.md)

Arcs, canned cycles and work offsets · 4th-axis programs · program lines in step with playback · stock removal on a block or rotary blank (beta).

### Which one do I need?

|  | EasyTrace5000 | EasyShape5000 |
|---|---|---|
| **Input** | Gerber, Excellon, SVG | SVG, STL |
| **Model** | one file per operation | per-shape operation buckets |
| **Transforms** | board-level | per-shape/nested group |
| **Undo/redo** | no | full command history |
| **Machines** | CNC router, laser/drag knife | CNC router |
| **3D operations** | no | V-carve, relief, rotary |
| **Output** | G-code, plus SVG/PNG | G-code |

EasyView5000 plays generic G-code from any CAM, but can load tool parameters from EasyCAM5000 apps's verbose comments.

---

## The shared engine

* **Parsing** - Gerber (RS-274X), Excellon, SVG (full path spec including arcs and Béziers), STL (binary and ASCII).
* **Geometry** - [Clipper2](https://github.com/AngusJohnson/Clipper2) via [WebAssembly](https://github.com/ErikSom/Clipper2-WASM) for booleans, with arc reconstruction, so curves leave as G2/G3 arcs instead of tessellated polylines.
* **Toolpaths** - translate geometry to motion, optimize (staydown clustering, nearest-neighbour ordering, collinear simplification), then inject machine specifics: rapids, plunges or helical entries, holding tabs, rotary routes.
* **Rendering** - a custom 2D canvas renderer with batching, level-of-detail and viewport culling, plus a three.js 3D preview for toolpaths and stock. With simulation to come soon™.
* **Frontend** - vanilla JavaScript (ES6+), HTML5, CSS3. No framework, and no build step required for development or local deployment.
* **Languages** - English, German, Spanish, French, Portuguese and Arabic; a key a pack lacks shows in English. G-code comments are always English, folded to plain ASCII. Adding or reviewing a pack: [language/README.md](./language/README.md).
* **Custom files** - drop a JSON "kind" file onto an app to add a theme, language pack, post-processor setup, laser profile or tool library (EasyView5000 takes themes and language packs). Each is checked before it takes effect, and one of each kind is kept: [core/CUSTOM.md](./core/CUSTOM.md).
* **Accessibility** - the CAM apps work from the keyboard alone and with screen readers. Shortcuts and WCAG 2.1 status: [EasyTrace5000](https://cam.eltryus.design/easytrace5000/doc/accessibility) · [EasyShape5000](https://cam.eltryus.design/easyshape5000/doc/accessibility).

### File support

| Format | Extensions | Used by |
|---|---|---|
| Gerber | `.gbr` `.ger` `.gtl` `.gbl` `.gbx` `.gts` `.gbs` `.gtp` `.gbp` `.gko` `.gml` `.gm1` | EasyTrace5000 |
| Excellon | `.drl` `.xln` `.txt` `.tap` `.drill` `.exc` | EasyTrace5000 |
| SVG | `.svg` | EasyTrace5000, EasyShape5000 |
| STL | `.stl` (binary and ASCII) | EasyShape5000 |
| G-code | `.nc` `.ngc` `.gcode` `.gc` `.g` `.tap` `.cnc` `.iso` `.eia` `.mpt` `.din` | EasyView5000 |

### Post-processors

With only a few machines to test on, the posts rely on community reports. The geometry is well tested; tool changes and 4th-axis output haven't run on every controller yet, so check the first program a post writes for your machine and report anything unexpected.

| Post | Tool change | 4th axis | state |
|---|---|---|---|
| GRBL | no | replacement | (mostly) tested |
| Roland RML | no | no | (more) experimental |
| grblHAL | yes | a-word / repl. | experimental |
| Makera (Carvera) | yes | a-word / repl. | (less) experimental |
| UCCNC | yes | a-word / repl. | experimental |
| Mach3 | yes | a-word / repl. | experimental |
| LinuxCNC | yes | a-word / repl. | (less) experimental |
| Marlin | no | replacement | experimental |
| g2core | - | - | very experimental |
| tinyg | - | - | very experimental |
| Fanuc | yes | a-word / repl. | radioactive |
| WinPC-NC | yes | a-word / repl. | radioactive |

Each post is a machine setup JSON run by one of a few logic families, so a machine needs no code: [export/processors/README.md](./export/processors/README.md). Laser programs have the same in laser profiles: [export/profiles/README.md](./export/profiles/README.md).

---

## For developers

One shared engine at the repository root; each app directory adds a UI, an operation set and a profile. Repository layout, local setup, the production build and debugging are in **[ARCHITECTURE.md](./ARCHITECTURE.md)**.

```bash
git clone https://github.com/RicardoJCMarques/EasyCAM5000.git
cd EasyCAM5000 && npx serve # a local server is required; file:// will not work
```

## Status and known limitations

**Suite version 1.7.9.** Versions track the suite as a whole; the [changelog](./CHANGELOG.md) names the apps each entry affects and lists known problems. Anything else lives in the [issue tracker](https://github.com/RicardoJCMarques/EasyCAM5000/issues).

## Roadmap

* Documentation in the interface languages
* Tool library management *tools*
* Playback and material removal integrated in the CAM apps' 3D preview
* EasyReverse5000 - G-code back into a draft geometry solid
* Service Worker for offline use

## Security

EasyCAM5000 runs entirely in your browser, with no server-side processing. Custom `.json` files are plain data, but load only ones from sources you trust: [SECURITY.md](./SECURITY.md).

## Contributing

I am not actively seeking code contributions, but **testing reports are the most useful thing anyone can send** - especially confirmation that a post-processor works on real hardware.

* [Report a bug or request a feature](https://github.com/RicardoJCMarques/EasyCAM5000/issues/new/choose) · [Ask a question](https://github.com/RicardoJCMarques/EasyCAM5000/discussions)
* [Review/add a translation](./language/README.md#reviewing-or-adding-a-language) with the [pack comparator tool](https://cam.eltryus.design/language/comparator/)
* [CONTRIBUTING.md](./CONTRIBUTING.md) · [SUPPORT.md](./SUPPORT.md) · [Code of Conduct](./CODE_OF_CONDUCT.md)

## Obvious CTA

If you use and like EasyCAM5000, don't forget to star the repository so more people can find it.

## Sponsorship

EasyCAM5000 is free software. If this tool saves you time or patience, [Github Sponsors](https://github.com/sponsors/RicardoJCMarques) and [Ko-fi contributions](https://ko-fi.com/eltryus) fund development time and test hardware. Manufacturers and industry partners can get visibility on the welcome screen and in the documentation.

<table width="830px">
  <tr>
    <td align="center" width="33%">
      <a href="https://fablabbenfica.pt/fabacademyLisboa/" target="_blank" rel="noopener noreferrer">
        <img src="./images/sponsors/sponsor-FabAcademy@FabLabBenfica.webp" alt="Sponsor - FabAcademy @ Fab Lab Benfica" width="260" height="125" />
      </a>
    </td>
    <td align="center" width="33%">
      <a href="https://cam.eltryus.design/#support">
        <img src="https://placehold.co/260x125/f8f9fa/666666?text=Your+Logo&font=roboto" alt="Your Logo" />
      </a>
    </td>
    <td align="center" width="33%">
      <a href="https://cam.eltryus.design/#support">
        <img src="https://placehold.co/260x125/f8f9fa/666666?text=Your+Logo&font=roboto" alt="Your Logo" />
      </a>
    </td>
  </tr>
</table>

[**Contact us regarding sponsorship →**](https://cam.eltryus.design/#support)

---

## License

Copyright © 2025-2026 Eltryus - Ricardo Marques

The application is licensed under the **GNU Affero General Public License v3.0 or later** ([`LICENSE`](./LICENSE)). Free to use commercially, free to modify and redistribute - but a modified version served over a network must make its source available to the people using it.

Third-party components keep their own licenses, listed in [`NOTICE`](./NOTICE): Clipper2 (Boost 1.0), three.js (MIT), delaunator (ISC).

Example files carry their own terms: `examples/exampleThroughHole1` is [CC0](./examples/exampleThroughHole1/LICENSE); `examples/exampleSMD1` and `LineTest.svg` are [CC BY-NC](./examples/LICENSE).

**Trademarks.** "Eltryus" is a trademark. You may not use the name to endorse or promote derived products without written permission, beyond describing the software's origin.

## Acknowledgments

* Angus Johnson for Clipper2, and Erik Sombroek for the WASM build
* Delaunator library developers
* The open-source and Fab Lab / Makerspace communities
* Krisjanis and Marcela, for outstanding contributions to naming this thing
* Marcela again, for the through-hole example board
* A [standalone Clipper2-WASM test page](https://github.com/RicardoJCMarques/Clipper2-WASM-Example) built during early development, still useful as living documentation for the library's API - [live version](https://ricardojcmarques.github.io/Clipper2-WASM-Example/)