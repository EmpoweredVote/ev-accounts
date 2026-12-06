# Second reader (local inventory) — two briefs, pass 1 and pass 2

<!-- Orchestrator: this file holds TWO briefs. Each pass is run by its own fresh agent, and that agent is handed
     ONLY its own section below (from its "## Pass N" heading to the end of that section) and ONLY its own
     worklist file. Never give one agent both passes. Fill every {{…}} in the section you hand over and delete
     these comments.
     - {{CODEBOOK}}: paste PART A ONLY of docs/codebook/local-inventory-tagging.md, from its `## 1. Purpose`
       heading to the END OF PART A marker. Never paste Part B: it describes the checks.
     - {{TOPIC_QUESTIONS}}: paste <research root>/local-inventory/topic-questions.md (key and question only,
       never the rungs).
     - {{WORKLIST_PATH}}: the pass's worklist, written by backend/scripts/local-inventory/sample.ts
       (pass 1: `draw/pass1-worklist.json` from `draw`; pass 2: `draw/pass2-worklist.json` from `worklist2`,
       run after hidden.json exists). Both are plain JSON arrays. Never hand over `pass2-missing-text.json`.
     - {{OUT_PATH}}: where the agent writes its tags; read by backend/scripts/local-inventory/agreement.ts.
     - {{STORE_ROOT}} (pass 2 only): <abs city>/store-staging, the city's staging store, which the worklist's
       text_store_path values are relative to.
     Do not add anything that says how the worklist was made. Keep each agent's session transcript (its JSONL
     file; LOCAL.md step 8 says where it is and how to get its path): `local:trust write` takes them as --transcript-pass1 / --transcript-pass2 and runs the blindness
     check itself, forbidding everything in the city folder except that pass's worklist, the texts its rows
     name and its own output. The transcript must show the agent reading {{WORKLIST_PATH}} and writing
     {{OUT_PATH}}, so leave the "Read the worklist" and "Write the file" lines below as they are. A forbidden
     read voids the run. A pass-2 row marked TEXT NOT READ blocks G8 until the text is saved and the row
     re-read. Design: docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md, "G8". -->

## Pass 1 — titles

🔴 **Read only two things: the worklist file named below, and the codebook pasted below.** Do not open
`draw.json`, `hidden.json`, any other worklist, any inventory file (`full.json`, `deep.json`, any `tags-*.json`),
any other reader's output, or any other file in the research folder. Do not search the web. Do not fetch any page.

You tag council items by subject. You only COUNT and TAG. Do NOT judge anyone's stance, rate, rank or place
anyone on any scale. No party names anywhere in your output.

Another reader has tagged these items. You never see that reader's tags, and you must not try to find them. Tag
each item from its own row alone.

### Your worklist

`{{WORKLIST_PATH}}`. Open it with the Read tool, at that exact path. It is a JSON array. Each row has `id`, `date`, `title` and `summary` (the summary may be
empty). Tag from the title and the summary only.

### What to write for each row

Follow the codebook's order of work: subject first, then topic.

- `subject`: plain words, 12 or fewer, by the codebook's rule 1. Use the codebook's exact wording for routine
  kinds and for `annual budget adoption`.
- `topic_key`: one key from the topic list below, or `none`, by the codebook's rule 2. Do not stretch.

Do **not** give an `item_kind` in this pass. A title is never enough to set one.

### Output: ONE JSON file at `{{OUT_PATH}}`

One object. Each key is a worklist `id`, copied exactly. Every worklist id appears exactly once. No other keys.

```json
{"<id>": {"subject": "..", "topic_key": ".."}}
```

Write the file with the Write tool, at that exact path, early and in chunks if the list is long. Then check it:

```bash
python3 -I -c "import json;w=json.load(open('{{WORKLIST_PATH}}'));o=json.load(open('{{OUT_PATH}}'));ids={r['id'] for r in w};bad=[k for k,v in o.items() if 'item_kind' in v];print(len(w),'rows',len(o),'tags','match' if ids==set(o) and len(w)==len(ids) else 'MISMATCH',len(bad),'kind errors')"
```

It must print `match` and `0 kind errors`. Reply with one line: the row count, the tag count, and how many you tagged `none`.

### The tagging codebook

{{CODEBOOK}}

### Topic keys

{{TOPIC_QUESTIONS}}

## Pass 2 — full text

🔴 **Read only three things: the worklist file named below, the codebook pasted below, and the text files the
worklist names.** Open a text file only at the exact path a worklist row gives, under `{{STORE_ROOT}}`. Do not
open `draw.json`, `hidden.json`, any other worklist, any inventory file (`full.json`, `deep.json`, any
`tags-*.json`), any other reader's output, or any other file in the research folder or the store. Do not search the web. Do not fetch any page.

You tag council items by subject. You only COUNT and TAG. Do NOT judge anyone's stance, rate, rank or place
anyone on any scale. No party names anywhere in your output.

Another reader has tagged these items. You never see that reader's tags, and you must not try to find them. Tag
each item from its own text alone.

### Your worklist

`{{WORKLIST_PATH}}`. Open it with the Read tool, at that exact path. It is a JSON array. Each row has `id`, `date`, `title` and `text_store_path`. The text is
at `{{STORE_ROOT}}/<text_store_path>`. Read the whole text of each item: the ordinance, resolution or motion
itself. Tag from what the text does, not from its title.

### What to write for each row

Follow the codebook's order of work: subject first, then topic, then kind.

- `subject`: plain words, 12 or fewer, by the codebook's rule 1, from the text.
- `topic_key`: one key from the topic list below, or `none`, by the codebook's rule 2. Do not stretch.
- `item_kind`: only when `topic_key` is not `none`. One of `policy`, `project`, `step`, `statement`, by the
  codebook's section 4. Leave it out when `topic_key` is `none`. When the row's `id` or `title` names a procedural
  motion (to introduce, read by title, refer, send to second reading, postpone, continue or table) or a meeting
  motion that names the item (to suspend the rules for it, for example), the text is the
  item's own text: take the topic from it, and the kind is `step` (codebook sections 3 and 4).

Some items have no document of their own (a motion made from the floor, a committee report adopted by motion, an
amendment printed in no packet). For such an item the saved file holds the minutes passage that states the motion
in full: that passage is the item's text. Read it and tag from it; it is not `TEXT NOT READ`.

If a text file is missing, empty or cannot be read, still write the row. Start its `subject` with
`TEXT NOT READ:` and the reason, tag it from the title, and leave out `item_kind`. Name every such id in your
reply.

### Output: ONE JSON file at `{{OUT_PATH}}`

One object. Each key is a worklist `id`, copied exactly. Every worklist id appears exactly once. No other keys.

```json
{"<id>": {"subject": "..", "topic_key": "..", "item_kind": "policy"},
 "<id>": {"subject": "..", "topic_key": "none"}}
```

Write the file with the Write tool, at that exact path, early and in chunks if the list is long. Then check it:

```bash
python3 -I -c "import json;w=json.load(open('{{WORKLIST_PATH}}'));o=json.load(open('{{OUT_PATH}}'));ids={r['id'] for r in w};bad=[k for k,v in o.items() if not v['subject'].startswith('TEXT NOT READ') and (v['topic_key']=='none')==('item_kind' in v)];print(len(w),'rows',len(o),'tags','match' if ids==set(o) and len(w)==len(ids) else 'MISMATCH',len(bad),'kind errors')"
```

It must print `match` and `0 kind errors`. Reply with one line: the row count, the tag count, how many you tagged
`none`, and any `TEXT NOT READ` ids.

### The tagging codebook

{{CODEBOOK}}

### Topic keys

{{TOPIC_QUESTIONS}}
