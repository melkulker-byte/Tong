# Tong

Learn Spanish by talking. Two friends meet on a video call with something to sort out. Once it’s settled, one more thing upsets the plan. When you get stuck, **Help me** gives you a hint, then a start, then the full line. Afterwards you get up to three moments worth another look, and those come back in solo practice until you say them in a call without help. **Warm up first** runs through a conversation’s lines before you sit down.

[PLAN.md](PLAN.md) is the long-term plan and [STACK.md](STACK.md) explains the technology.

Home puts one thing first, at most: a seat someone saved for you, then a recap from the last week you haven't opened, then a moment that's due. Without signal it leaves out the seat, and the other two still open.

Choose **Try a demo** on Home for a simulated conversation. Cancel the search to explore Solo, Puzzles, Duels and Ranked. **Invite a friend** opens a real booth with a link you can send right away. You can change the conversation until your friend sits down. **Find a partner** matches you by voice with someone else who is waiting. It's switched off until the safety pieces in PLAN.md exist, and [HOSTING.md](HOSTING.md#find-a-partner) explains how to test it. After a talk, **Save them a seat** on the recap sets up another one with the same partner. They see it on Home for a week, and nobody else can take it. Two people Tong matched both have to say yes first, and stay on voice only. The demo and both kinds of call share the [diner and matchmaking sequence](design/preview/ART.md). The [standalone preview](design/preview/README.md) can also run without the server.

## Run it on this PC

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) running, [Rust](https://rustup.rs), Node 22.17 or newer, and `wasm-bindgen-cli` 0.2.132. LiveKit goes in `.tools/livekit`.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\dev.ps1
```

Open http://127.0.0.1:8080. To try a call alone, open the invite link in a private window. Ctrl+C stops everything.

Add `-Models` for transcripts, recaps that find slips, and help written for your conversation. It needs a 12 GB GPU, about 10 GB of free memory, `speech/.venv` (see [speech/requirements.txt](speech/requirements.txt)), llama.cpp in `.tools/llama` and the tutor model in `.tools/models`. Without it, calls still work with written help.

For quick web changes, keep that running and use `npm --prefix web run dev`, which reloads as you type.

## Put it online

Follow [HOSTING.md](HOSTING.md). Testing by yourself is free, plus $5.80 once if you want recaps. It needs accounts with Render and LiveKit, plus OpenRouter for recaps. A phone only allows the camera on `https://`, so this is also how you test on a real phone.

## Where things are

| Folder | What's in it |
| --- | --- |
| `crates/core` | The learning rules and all Spanish content. No network or database. |
| `crates/wasm` | The same rules for the browser, so practice works without signal. |
| `crates/server` | Accounts, calls, matching, help and recaps. |
| `web` | The app. |
| `speech` | The speech model, behind a small local service. |
| `design` | The concepts. The app follows `design/round-2/3-corner-booth.html`. |

## Tests

```powershell
cargo test
cargo build -p tong-server; node --test tests/api.test.mjs tests/matching.test.mjs tests/seats.test.mjs tests/limits.test.mjs tests/openrouter.test.mjs
npm --prefix web run build; npm --prefix web run test:invite; npm --prefix web run test:partner; npm --prefix web run test:seat; npm --prefix web run test:home; npm --prefix web test
npm --prefix web run test:next
```

`test:invite` goes from Home to a sent link in Chrome, and `test:partner` takes two people from Home to the same booth. `test:seat` saves a seat on a recap and finds it on the partner's Home. `test:home` goes through everything Home can put first, on a phone and without signal. `node --test web/tests/privacy.test.mjs` checks the privacy page. They need the database but not LiveKit. `npm test` opens two Chrome browsers that call each other, and needs LiveKit running. `test:next` checks the order on Home by itself and needs nothing. Before changing the tutor model, run the judgement test in [ai.rs](crates/server/src/ai.rs): it fails if the model corrects good Spanish.

After changing a type in `crates/core`, run `cargo test -p tong-core --features ts` to update the web app's copy. After changing rules or content, run `npm --prefix web run wasm`.

## Your data

Audio is saved only when both people say yes. It's deleted once the recap is written, or as soon as either person says no. Deleting your data in the app also removes your words from your friends' recaps. Who Tong offered you as a partner, even if you skipped, is kept for a day so you don't meet twice in it. Your answer to "Talk to them again?" stays with the call, and the other person sees it only if you both say yes. When you save someone a seat, we keep who it was for and when. If either of you deletes their data, the seat closes. Which recaps you've opened is kept only on your device, and deleting your data clears it.

The app's own page, `/privacy`, tells people all of this and names every service. Change it whenever you change what Tong saves, sends or deletes. Nothing goes online until [contact.ts](web/src/lib/contact.ts) has a real address for people to write to.
