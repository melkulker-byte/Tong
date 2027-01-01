# Tong · After Hours

A playable design study for the language exchange described in [the product plan](../../PLAN.md) and [the idea notebook](../../IDEAS.md). The demo follows a learner from a conversation to a private recap, into practice and back to a new partner. It uses the same [Svelte scenes](../../web/src/lib/demo) and [diner renderer](../../web/src/lib/diner) as the main app. This directory contains the portable entry point, capture tools and interactive tests.

## Open the preview

In the main app, choose **Try a demo** to enter matchmaking. **Cancel** opens all five demo modes. **Exit demo** returns to real practice, invitations and talks. The main app's **Invite a friend** creates a real booth, which stays open until a partner arrives or the invitation ends. See the [project setup](../../README.md) for the server and its dependencies.

For the standalone demo, run these commands from this directory with Node 20 or later.

```sh
npm ci
npm run dev
```

Open [Tong on this computer](http://127.0.0.1:5199/). For a portable offline copy, run `npm run build` and open `dist/index.html` in a browser. The file embeds the code, typefaces, illustration, shader and sound effects.

## Fly to Booth 09

Choose **Talk → Find a partner**. The sound control is on the home screen and in the top right during the search. Headphones make it easier to follow the conversations on either side. The preferences button beside **Find a partner** lets you change the scenario.

| Preview matchmaking | What to expect |
| --- | --- |
| Standard search | A result arrives at about 10.6 seconds. The selected lamp lights up, the soul turns and the partner appears by 14.8 seconds. |
| Quick match | A partner is ready before the doors open. The short version of the transition completes in the exterior. |
| Wait until I simulate a match | Stay in the aisle as long as you like. Choose **Simulate match** to see which unoccupied table the camera can reach from here. |
| No partner available | The search ends with options to try again, practice alone or start a duel. |

**Pause** holds the picture and quiets the room while the search continues. People who prefer reduced motion start with a still scene. **Cancel** or Escape ends a search. Switching tabs preserves the point in the animation and silences the mix. The lobby becomes interactive after the reveal.

The demo subscription in [matchmaking.js](../../web/src/lib/demo/matchmaking.js) also listens for `tong:match` and `tong:unavailable` window events. Only the first result counts. Ending the search removes the timer, event listeners, renderer and audio sources.

## Explore the product

- **Talk** lets you set mic, video and recap preferences in the lobby. In the booth, tap a caption to hear Spanish, try **Rescue** for progressively stronger help or **Demo reply** to continue. End the conversation to review it and save a correction.
- **Solo** offers six quiet exercises. Two jigsaw pieces snap together on **Puzzles**, where you give a spoken reply with a target phrase. Edit the sample transcript to see how the feedback and puzzle rating respond.
- **Duels** has a voice-note inbox, retakes and replay. **Ranked** switches speakers on a timer, confirms an early pass and keeps coaching out of the match.
- A film reel spins up on **Moments**, where you can replay saved phrases. **Mentor** offers example coaching about a moment or a learner's progress. **Friends** opens with a toast between two coffee mugs. Invite a friend, schedule practice or start a demo call.
- Swipe the home screen, use the arrow keys or select a mode in the dock. On a phone, the header menu opens the other destinations. The avatar opens progress, onboarding and settings.

## Scope

Spanish is the sample course. Partners, dialogue, recordings, video, coaching, ratings, safety decisions, invitations and purchases are simulated. The preview never asks for a camera or microphone. Spanish playback uses an available browser speech voice. Demo preferences and progress live under `tong.diner.v1` where storage is available. The effects switch uses `tong.sound` across views on the same origin. Personal practice, consent, calls and recaps stay separate. There is no external matching service, AI call, payment or production account.

See the [art and motion notes](ART.md) for the assets and rendering approach and the [viewing list](MOTION.md) for the motion and sound studies.

## Run the checks

Install Chrome and run the dev server for the interactive tests. To target the portable build instead, run `npm run build` and set `PREVIEW_URL` to the absolute file URL for `dist/index.html`.

| Command | Coverage |
| --- | --- |
| `npm test` | Camera continuity, booth selection, guest timing, adaptive quality and the main user journeys at 1440 × 900 and 390 × 844. |
| `npm run test:accents` | Checks the timing of the puzzle snap, film reel and cups on desktop and phone, including interruption, mute and reduced motion. Use `WEBKIT=1` for WebKit. |
| `npm run test:flight` | Widths from 320 to 1920, frame-by-frame window and portrait continuity, early and late results, cancellation, backgrounding, keyboard navigation, rotation while paused, reduced motion, WebGL context loss and vector refraction. |
| `WEBKIT=1 npm run test:flight` | Same checks in Playwright WebKit. Install that engine first with `npx playwright-core install webkit`. |
| `npm run test:pace` | Measures browser frame intervals for the approach, doorway, aisle, booth turn and reveal. Run after a build. Set `WEBKIT=1` for WebKit, `CPU_SLOWDOWN=6` for throttled Chrome or `SOFTWARE=1` for Chrome without GPU acceleration. |
| `npm run record` | Builds and records the desktop and phone cuts with FFmpeg and WebGL 2 in Chrome. Pass `-- phone` or `-- desktop` to record one. |

Captures go to the ignored `checks/` directory. The recorder advances the actual preview at 60 frames per second and renders its Web Audio graph offline against the same clock. Each frame can take as long as needed to encode. Measure live performance separately. Phone captures use a touch-enabled browser viewport and do not establish physical device performance.
