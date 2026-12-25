# UI stress test report

25 December 2026, branch `feat/simpler-widget-toolbar`.

**Result: 7,775 of 7,778 browser checks pass**, as do all 304 unit tests and the lint. The checks are 602 cases in 6 views, 26 flows and 4,140 mutations.

| | Before the fixes | After |
| --- | --- | --- |
| Cases | 1,097 of 1,198 (2 views) | 3,612 of 3,612 (6 views) |
| Flows | 16 of 26 | 26 of 26 |
| Mutations | 3,787 of 4,140 | 4,137 of 4,140 |

The three mutations left need no fix: `null` in a program trace is a real value, and two put a map stop at -1°, a valid but wrong place, so the map zooms out and its other pins overlap. Some gains in the "Before" column are corrected test expectations, not fixes.

No performance problem was found: the large-tool flow stays within its limit.

## How it was tested

`npm run stress` opens a headless Chrome and puts each block through the real path: classifier, `ui-mount.js`, bridge, sandbox, widget frame. Look-ups and libraries are answered locally, so runs repeat. Each widget is inspected for clipped, overlapping or unreachable text, low contrast, unnamed controls, stray `null` / `NaN` / `[object Object]`, blank output, console errors and content that should be there.

| Part | What it covers |
| --- | --- |
| Cases (`cases.mjs`) | All 17 formats and every `ui` component: bare, with null or wrong-type data, with very long text, nested, combined, in many languages, with HTML and Markdown inside, malformed |
| Views (`--full`) | 320, 540, 720 and 1280px dark; 360 and 720px light |
| Mutations (`--mutate`) | Every sample with one field missing, null, empty, of another type, nested or negative |
| Flows (`flows.mjs`) | 26 interactions: typing, rapid clicks, shared state, conditional parts, timers, streaming, reload, fullscreen, editing, export, resizing, theme change |

## Problems found

Categories: 1 rendering, 2 layout, 3 interaction and state, 4 malformed LLM output, 5 integration, 6 performance. All are fixed unless the last section says otherwise. "Test" says what now guards each one: `unit` is `tests/stress-fixes.test.mjs`, `browser` a case or flow in the stress suite.

### Critical

| Component | How to reproduce | Expected | Before | Cat. | Cause and fix | Test |
| --- | --- | --- | --- | --- | --- | --- |
| `plot` | `-x^2`, `exp(-x^2)`, `2e^x`, `x²`, `\|x\|`, `y = 2x` | The right curve, or an error | A wrong curve, with no warning | 1, 4 | Expressions were rewritten with regular expressions. New small parser, `compileExpr`; what it can't read is named under the plot | unit |
| `diagram` | Any Mermaid syntax error: `A[Start --> B{` | The error, with the code | An empty box marked as fine | 1, 4 | Chrome never reports a promise that fails inside a script from another origin, as the bundled library is there. The error is thrown again by our own script | unit, browser |

### High

| Component | How to reproduce | Expected | Before | Cat. | Cause and fix | Test |
| --- | --- | --- | --- | --- | --- | --- |
| `ui`, parts with `if` | Type in an input while a part above it appears | Focus, text, timers and charts stay | Everything below was built again and lost its state | 3, 5 | Elements were matched by position. They are now matched by key (`match` in `ui-lang.js`) | unit, browser |
| `ui` number input | Clear the field, then type again | Still a number | It became a text field | 3 | The type came from the current value. It is now remembered | browser |
| `diagram`, reduced motion | Turn on "reduce motion" | Normal size | Drawn about 25 times too wide | 1 | The 0.01 ms transitions were still running when Mermaid measured. They are now 0 s | unit |
| `table` | Columns as `{key, label}` | Filled cells | Every cell empty | 4 | Rows were read by label. They are now read by key | unit |

### Medium

| Component | How to reproduce | Expected | Before | Cat. | Fix | Test |
| --- | --- | --- | --- | --- | --- | --- |
| Untitled `ui` | Point at the widget, click its top-right control | The click reaches it | The ⋯ button covered it | 2, 3 | The button sits above the widget (`giu-pressable`) | unit, browser |
| `diagram` | `A[Call f(x)]` without quotes | The diagram | Parse error | 4 | If parsing fails, it is tried once more with the labels quoted (`quoteLabels`) | unit, browser |
| `diagram` gantt | No tasks | A clear message | Empty chart, `NaN` in the console | 4 | "This plan has no tasks", with an example | unit, browser |
| `ui` | Nothing drawable, no `type`, too deep, too many parts | The user is told | Blank or partly missing, in silence | 4 | A note under the widget with "Ask Gemini to fix it" | unit, browser |
| `ui` network | A null edge or node; two nodes in one place | The rest is drawn | The component failed; one node hid the other | 4 | Bad entries are left out; overlapping places are laid out again | browser |
| `chart` | Pie with negative values or all zeros; radar with two axes | Data that can be read | Misleading or empty | 4 | Shown as bars, with the reason | unit, browser |
| `chart` | More values than labels | Every value | The extra ones vanished | 4 | Labels `#2`, `#3` | unit |
| `chart` radar | Values without a unit | Plain numbers | Shown as % | 1 | % only when the series says so | browser |
| `chart`, `ui` chart | Labels or series names of a whole sentence | A readable chart | Labels took the space or were cut at the edge | 2 | Cut with "…", whole on hover | unit, browser |
| `table` | Rows with different keys, a null row, a row longer than the header | All the data | Columns or cells lost, or an error | 4 | Columns from every row; extra cells kept | unit |
| `flow`, `flashcards` | One empty step or card; a loop inside a loop | The rest is shown | The whole widget failed, or text was lost | 4 | Empty entries are skipped; a missing side says so | unit |
| `plot` | Range or slider ends the wrong way round, or equal | Something that works | Empty plot, stuck slider | 4 | Swapped, or the default range | unit |
| `ui` map, `travel` | Coordinates that are a list or `true` | The place is left out | A pin at 0°, 0° that zoomed the map out | 4 | Only numbers and numeric text count | unit, browser |
| All data formats | An object or null where text is expected | Readable text | `null`, `[object Object]` | 4 | One shared `plainText` | unit |

### Low

| Component | Problem | Fix |
| --- | --- | --- |
| All formats | Words longer than the widget were cut, mainly at 320 and 360px | They wrap (`base.js`, plus pills, tabs, tags, buttons, schema and travel) |
| `ui` code | The Copy button covered the first line | It has its own place beside the code |
| `ui` flow, sideways | Six or more steps ran out of the frame at 540px | They stack below 700px |
| `ui` meter | A long value broke letter by letter | The value keeps up to 60% of the row |
| Formulas | A long one ran out of the frame | It scrolls sideways |
| Photos | A long name was cut mid-line | Cut after three lines, with "…" |
| Gantt | The first date was cut | Moved inside the drawing |
| Contrast | Map pins, blue labels, "REQ", unreadable formulas: 2.8 to 3.0 | Colours changed |
| Screen readers | Unnamed sliders, tabs and options when Gemini sends no label | They have a name |
| Drawings | Negative or non-numeric sizes gave console errors | Checked first |
| `giu` kit | `NaN` shown as a value | "–" |
| Wording | "1 days"; `No rows match ""` in an empty table | "1 day"; "This table has no rows" |

## What is still open

- **Not tried on the live Gemini page.** The suite uses a copy of its markup, so streaming into Gemini's own page and switching chats still need a check by hand.
- Only Chrome was tested, and real photo, map and route services were not called.
- **Very large diagrams are too small to read**: a Mermaid chart of 40 boxes in a row, or a `network` of 40 nodes, needs fullscreen and zoom.
- A `graph` with an edge to a node that doesn't exist still shows an error, on purpose: an existing test asks for it.
- `plot` cuts off very steep curves (`exp(x)` up to 800) without saying so.
- In a `ui` split, a negative part is listed but takes no room in the bar.
- An `html` block with nothing in it is an empty box: we can't tell what the page was meant to show.
- Mermaid reads HTML inside a label as HTML, so such a label can come out empty.
