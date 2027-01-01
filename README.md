# Emmenwood Home Designer

Wishful-thinking home design software: draw a floor plan, then see it in elevation and 3-D.
A static, offline web app that keeps designs in local `.mnhd` files.

- Concept: [`docs/concept.md`](docs/concept.md)
- Requirements: [`docs/requirements.md`](docs/requirements.md)
- Design: [`docs/design.md`](docs/design.md)
- Implementation plan: [`docs/implementation-plan.md`](docs/implementation-plan.md)
- Architecture decisions: [`docs/adr/`](docs/adr/)

Much of the infrastructure is copied from
[Emmenwood Designer](https://github.com/martin-nordberg/mnwood-designer). Copied files name
their origin in their first line.

`samples/` has three finished homes to open: a colonial, a modern farmhouse and a homestead.

## Development

Tools are pinned in `mise.toml`. With [mise](https://mise.jdx.dev) installed:

```sh
mise install        # bun, node, wrangler, gh
mise run install    # bun install
mise run dev        # dev server
mise run check      # lint, type-check, unit and geometry tests
mise run build      # type-check and build into dist/
mise run e2e        # build, then the Playwright suite against the production build
mise run deploy     # build, then deploy to home-designer.emmenwood.com
```

`mise run e2e` uses headless Chrome's software renderer. Set `E2E_GPU=1` to use the GPU.

## License

Apache-2.0. See [`LICENSE`](LICENSE).
