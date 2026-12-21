# anti-slop

A Claude Code skill for auditing, designing, building and polishing web UI that does not look generated. It works from the user's task and from measurements of the rendered page. Claude replies in your language; Indonesian triggers are included.

## Install

macOS, Linux, Git Bash:

```bash
git clone https://github.com/Alphine/anti-slop.git
mkdir -p ~/.claude/skills
cp -r anti-slop/skills/anti-slop ~/.claude/skills/
```

Windows PowerShell:

```powershell
git clone https://github.com/Alphine/anti-slop.git
New-Item -ItemType Directory -Force "$HOME/.claude/skills" | Out-Null
Copy-Item anti-slop/skills/anti-slop "$HOME/.claude/skills/" -Recurse -Force
```

For one project only, copy the folder into that project's `.claude/skills/`. If both exist, the personal copy wins. If the skill does not appear, run `/reload-skills`.

## Use

```text
/anti-slop audit the home page. Can a new member find a discussion and reply from a phone?
/anti-slop design two compositions for the studio landing page, then pick one
/anti-slop build prototipe pengecekan meter air dengan data demo lokal
/anti-slop polish panel kontrol simulator, pertahankan shortcut dan logikanya
```

## The probe

`ui-probe.min.js` measures the open page: contrast, sideways overflow, target size, unnamed controls, clipped and tiny text, heading order, missing alt, and a few style signals such as gradient text and nested panels. It only reads the page and sends nothing. You can also paste it into the DevTools console and call `uiProbe()`.

## Test results

### Probe

v1.3, 2026-12-20, Edge via Playwright, compared with axe-core on live pages. Live pages change, so counts will drift.

| Check | Result |
| --- | --- |
| `tests/broken.html` | Every planted defect reported |
| `tests/clean.html` | No false reports |
| Low contrast, 8 page and width combinations | 216 of 217 axe violations found, none that axe passes. The miss is a lone "\|" separator, skipped on purpose. |
| Controls without a name, Wikipedia and Hacker News | 17 of 17 and 2 of 2 |
| Crowded small targets, basyid.dev | 2 of 2. Elsewhere the probe reports more than axe, which applies more exemptions. |
| Read-only | DOM, scroll, focus and storage unchanged, no network requests |
| Strict content security policy | `addScriptTag` is blocked; `addInitScript` works |
| Run time | 7 to 159 ms per page |

### Audits with and without the skill

2026-12-21, v1.3. Six Claude Opus 5.5 subagents audited the same small meter-reading app, three with the skill and three without, using the same task and tools. The app had 15 planted defects and 2 false-positive traps, and the scoring list was fixed before the runs.

| Average of 3 runs | With skill | Without |
| --- | --- | --- |
| Planted defects found | 15 of 15 | 15 of 15 |
| False positives | 0 | 0 |
| Found an unplanned real bug | 3 of 3 runs | 3 of 3 runs |
| Every finding says how to confirm the fix | 3 of 3 runs | 0 of 3 runs |
| Checked 320 px | 3 of 3 runs | 0 of 3 runs |
| Flagged the customer count as unsourced | 3 of 3 runs | 0 of 3 runs |
| Report length | about 10,500 characters | about 7,600 characters |
| Tokens | 81,957 | 75,159 |
| Time | 103 s | 93 s |

The skill did not find more problems. It made reports more uniform and easier to verify, for about 9% more tokens. The test was too easy to separate the two on detection, the sample is small, and the scorer knew which runs used the skill.

Not tested: whether `design`, `build` and `polish` produce less generic interfaces, and other models.

## Token cost

Approximate counts from the `o200k_base` tokenizer. Claude's own tokenizer gives different numbers.

| Part | v1.1 | v1.3.1 | Loaded |
| --- | --- | --- | --- |
| SKILL.md | 2183 | 1462 | Every run |
| compose.md | part of SKILL.md | 317 | New screens and redesigns |
| Probe script | 2815, resent at each width | 2228, sent once per page load | Never with a Playwright code tool, which loads it by path |

Probe results also omit empty checks and merge repeated hits.

## Limits

- Audit mode is an instruction, not a permission lock. Use plan mode for a guarantee.
- Without a browser tool, results come from code only.
- Passing the probe is not WCAG conformance. Check focus, hover, iframes and shadow DOM by hand.

## Develop

Edit `src/ui-probe.js`, then rebuild:

```bash
npx esbuild src/ui-probe.js --minify --target=es2022 --charset=utf8 --line-limit=180 --outfile=skills/anti-slop/scripts/ui-probe.min.js
```

To test, serve the repository locally and run the probe on both fixtures at 360 px wide. `tests/broken.html` must report exactly what its opening comment lists. `tests/clean.html` must return `{"width":360}`.

## License

GPL-3.0. See [LICENSE](LICENSE).
