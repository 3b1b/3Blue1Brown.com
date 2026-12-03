## Background

- Website for popular math education YouTube channel
- High-volume, mixed-device, international traffic
- Mostly static text and assets, occasional dynamic content
- Prominently features video lessons, many with accompanying written versions
- Significant and critical use of math TeX
- Hundreds of pages

## Stack

- Bun (v1.3+)
- Node (v24+)
- TypeScript
- React (v19)
- React Router (v7, in "framework mode")
- Vite
- Tailwind (v4)
- MDX + Remark (frontmatter + math + gfm)
- MathJax
- ESLint
- Prettier
- Playwright
- Deque Axe
- Netlify

## Notes

- Framework
  - All routes pre-rendered (no SSR), with some client-side hydration
  - NOT an SPA
- Platform
  - Bun used as faster platform and package manager alternative to Node
  - Fallback to Node when needed
  - Don't use Bun-only features
- Math
  - Remark generates `<code class="language-math" />` from TeX at build-time
  - MathJax generates math SVGs from code elements at run-time

---

## Commands

```bash
# Basic
bun install                         # Install packages
bun run install-playwright          # Install browsers for integration tests
bun run clean                       # "Hard" uninstall
bun run dev                         # Dev server at localhost:31415
bun run build                       # Build production to /build/client
bun run preview                     # Serve production build

# Auto-fixes
bun run lint                        # Fix linting
bun run format                      # Fix formatting

# Tests (critical)
bun run test:types                  # Test types (except MDX)
bun run test:lint                   # Test linting
bun run test:format                 # Test formatting
bun run test:e2e                    # Integration tests (critical routes only)
bun run test                        # All tests

# e2e variants
ROUTE= bun run test:e2e             # All routes
ROUTE=/route bun run test:e2e       # Routes matching regex
bun run test:e2e some-test.spec     # Specific test

# Checks (many false positives, use discretion)
bun run check:spelling              # Spelling
bun run check:unused                # Unused code
bun run check:links                 # Broken links

# Audio narration of lessons (setup in app/pages/lessons/narration/generate.ts)
bun run narrate linear-algebra      # Record topic or lesson ids, re-run after editing their text
```

## Repo Structure

- `/app`
  - `/api` - Client-side requests
  - `/assets` - General images/videos/etc
  - `/components` - Low-level and widely-used components (buttons, header, etc)
  - `/data` - Top-level site data
  - `/pages` - Hierarchy of site's pages and content/components/assets/data/etc specific to each of them
  - `/util` - Generic, broadly reusable functions

---

- If necessary or appropriate to break guidelines, discuss why in adjacent comments
- If in doubt, follow patterns in existing site

## Minimalism

- Consider not making a change at all if it adds complexity and maintenance burden
- Don't re-invent utils that installed packages (e.g. Lodash or React hooks) or existing components can provide
- Avoid adding something only slightly different from an existing one (e.g. slightly lighter blue to only use in one place)
- Always check for an existing component/util before using a third-party or native HTML element/func (e.g. use our `<Link>` instead of React Router's `<Link>`) for consistent styling and behavior
- Use React idioms where possible, but break when appropriate (e.g. `useState` for local state vs. Jotai for simple shared state)
- When commenting, assume reader has standard web-dev knowledge and don't over-explain, especially for basic/ubiquitous/self-documenting things, e.g. "// add `flex-wrap` to break items to new line"

## Safety

- Avoid unsafe TypeScript: `any` (use `unknown` instead), casting (`as SomeType`), non-null assertions (`value!`)
- Be forward-looking, but only use features with 1+ years of stable Chrome/Firefox/Safari support
- Use explicit imports for type-safety and bundler optimizations, avoid `/public`
- Avoid disabling ESLint

## Styling

- Use Tailwind classes for styling (custom CSS as last resort)
- Use inline CSS only for dynamic values
- Try not to use Tailwind `!` important modifier, prefer conditional classes or `@layer` specificity
- Use Tailwind `--spacing()` function inside `calc()` expressions
- Stay consistent with site's existing design language: gap sizes, color usage, color alphas, font choices, component usage, etc

## Organization

- Collocate by domain, not by type, e.g. `blog/images/` and `blog/components/`, not `images/blog/` and `components/blog/`
- Split page sections into separate components for easier re-ordering and less monoliths
- Put frequently edited data (arrays of info, tweak-able parameters) at top of files
- Use MDX for swaths of static content, React components for everything else

## Syntax

- Use `~/` prefix for all imports (except when files meant to always be colocated)
- Don't use implicit React namespace, i.e. `React.useState()`
- Use named imports when available
- JS/TS funcs in `lowerCamelCase`, components and types in `UpperCamelCase`
- Component filenames in `UpperCamelCase`, other files in `lower-kebab-case`
- Avoid single letter var names e.g. `i` or `<T>`
- Use `function () {}` notation for React components, `() => {}` (arrow) notation for everything else
- Use `clsx` for `className` conditionals

## Logging

- `console.log` - Temporary (easy to grep and remove)
- `console.debug` / `console.info` - In-prod troubleshooting (sparingly)
- `console.warn` / `console.error` - Try/catch or as appropriate
