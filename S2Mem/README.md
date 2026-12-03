# S²Mem project page

Official website for **S²Mem: From Sparse Cues to Decision-Relevant Memory in Vision-Language-Action Models**. The page includes the project film, interactive method diagrams, benchmark results, and robot recordings.

[Project page](https://jiahangbai.github.io/s2mem-project-page/) · [Paper (PDF)](assets/S2Mem.pdf) · [LaTeX source](assets/S2Mem_LaTeX.zip)

## Local preview

Start a local server from the repository root.

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000/). The site is plain HTML, CSS, and JavaScript. The local server lets the browser fetch the JSON datasets and video files.

## Editing the site

| Path | Contents |
| --- | --- |
| `index.html` | Page content, navigation, resource links, and social preview metadata |
| `styles/` | Shared styles, paper layout, section details, and media controls |
| `scripts/` | Page initialization, film playback, method walkthroughs, task demos, and benchmarks |
| `data/` | Benchmark results and the real-world and simulation recording catalogs |
| `assets/` | Paper, LaTeX source, figures, posters, and branding |
| `media/` | Project film, captions, previews, and task recordings |

GitHub Pages publishes the root of `main`. Paths in the recording catalogs are relative to the site root. The [original project URL](https://jiahangbai.github.io/s2mem-project/) remains available for readers following links from the paper.
