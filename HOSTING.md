# Put Tong online

Tong runs on three services. You create the accounts, and everything else is already in this repo.

| Service | What it does | Testing by yourself | With real people |
| --- | --- | --- | --- |
| [Render](https://render.com) | The app and its database | Free | About $13.30 a month |
| [LiveKit Cloud](https://cloud.livekit.io) | Voice and video | Free | Free for 5,000 minutes a month, about 250 ten-minute calls. Then it stops, without charging. |
| [OpenRouter](https://openrouter.ai) | Transcripts, recaps and live help | $5.80 once | About $0.04 per recorded ten-minute call |

Prices were checked on 2026-12-31. $5 of OpenRouter credit covers roughly 125 recorded ten-minute calls, and buying it costs $0.80 more.

**OpenRouter is optional.** Without it, calls, solo practice and written hints still work.

## 1. Merge the code

Render deploys from `main`, so merge the pull request first.

Then put an address people can write to about their data in [contact.ts](web/src/lib/contact.ts). Until you do, the build in step 4 stops and says so.

## 2. LiveKit: voice and video

1. Create a project on the free Build plan.
2. In its settings, create an API key. Keep the page open for step 4: you need the URL (it starts with `wss://`), the key and the secret.

## 3. OpenRouter: recaps and live help

1. Buy $5 of credit. **Leave automatic top-up off**, so it can never spend more than you put in.
2. Create an API key, and give it a spending limit too.
3. Don't turn on any setting that stores or logs your requests. The privacy page says we ask for companies that don't keep them.

## 4. Render: the app

1. In the Render dashboard, choose **New > Blueprint** and connect this repo. It reads [render.yaml](render.yaml).
2. Paste in the four values it asks for. Put secrets only here, never in the repo or a chat.

   | Setting | Value |
   | --- | --- |
   | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | From step 2 |
   | `OPENROUTER_API_KEY` | From step 3 |

3. Choose **Deploy Blueprint**. The first build takes a while. When it's done, Tong is at the `onrender.com` address Render shows.

## 5. Check it before you share it

- [ ] Open it on a phone over mobile data and call yourself from a computer. Check the camera, sound, **Help me** and the recap.
- [ ] Try an iPhone. We haven't tested Safari.
- [ ] Say something wrong on purpose, such as "soy de acuerdo". See whether the transcript keeps the mistake and the recap finds it.
- [ ] Check the sign-up limit. Run this from this PC, with your own address in it. The last lines should say `429`. If they all say `200`, the limit isn't seeing real addresses, so don't share the link yet.

  ```powershell
  1..22 | ForEach-Object { curl.exe -s -o NUL -w "%{http_code}`n" -H "content-type: application/json" -H "cf-connecting-ip: 10.0.0.$_" -d '{\"name\":\"Test\",\"adult\":true,\"tz\":0}' https://YOUR-ADDRESS/api/players }
  ```

  This leaves about 20 unused "Test" people in the database, and you can't sign up from the same network for an hour.
- [ ] Run the tutor test against OpenRouter. Its copy of the model isn't the one we tested, so check that it still leaves good Spanish alone. It costs about a cent. In your own terminal, set `TUTOR_KEY` to your OpenRouter key first.

  ```powershell
  $env:TUTOR_URL = 'https://openrouter.ai/api/v1'; $env:TUTOR_MODEL = 'qwen/qwen3.6-35b-a3b'; cargo test -p tong-server tutor_judgement -- --ignored --nocapture
  ```

## Find a partner

**Find a partner** matches two people who are waiting, by voice only. It's off, and while it's off Home doesn't show it and the server refuses to match anyone. The `MATCHING` setting in Render switches it:

| `MATCHING` | Who can use it |
| --- | --- |
| `off`, or not set | Nobody |
| `testers` | People who open your private link. They're matched only with each other. |
| `on` | **Anyone who says they're 18.** The server writes a warning in its log each time it starts. |

**To test it with people you know,** make up a code of at least 16 random letters and digits, and set it as `MATCHING_CODE` with `MATCHING` on `testers`. Then send them `https://YOUR-ADDRESS/partner#THE-CODE`. Anyone with that link can get in, so share it privately. A new code shuts out everyone who had the old one, and so does `off`. Calls they're in end as soon as their page reconnects. Seats they saved for each other disappear from Home, and close when either of them tries to sit down.

**Before you set it to `on`,** [PLAN.md](PLAN.md) and [STACK.md](STACK.md) ask for all of these. None of them exists yet, and Melih and Aayush decide how each one works:

- [ ] Real accounts, so someone who was banned can't come back with a new name
- [ ] An age check that's more than a checkbox
- [ ] Moderation of what people say
- [ ] A way to ban someone
- [ ] A person who reads every report
- [ ] A privacy page that covers matching for everyone. `/privacy` covers it for testers, and says it needs a private link.

## The free plans

- **The app sleeps** after 15 minutes without use. The next visit takes about a minute.
- **The database expires after 30 days.** Render emails you, and you have 14 more days to upgrade before it's deleted. There are no backups.

Before real people use Tong, change both `plan` lines in [render.yaml](render.yaml), as its first comment says.

## Good to know

- **Limits:** 20 sign-ups an hour per network, 20 invites a day, saved seats included, and 10 matches an hour per person, 50 calls a day in total and 30 minutes a call. Change them with the settings in [.env.example](.env.example).
- **Updates:** every push to `main` deploys by itself. A deploy drops live calls and any recording that's waiting for its recap, so before real people use Tong, set `autoDeployTrigger` to `"off"` in [render.yaml](render.yaml) and choose **Manual Deploy** in Render when nobody is on a call.
- **One copy only:** don't raise the number of instances. Who's in a call, and who's waiting for a partner, is kept in memory.
- **Recordings** stay on Render's temporary storage until the recap is written. Never add a disk, because Render keeps copies of disks for 7 days.
- **Who hears the audio:** OpenRouter passes it to Cohere, and the transcript to a company that runs Qwen. Every request asks only for companies that don't keep data. OpenRouter's one exception is suspected child abuse material, which it may keep and report.
- **Reports:** nobody is alerted when someone files a report. Look in the `reports` table.
- **Before you invite people you don't know,** Tong needs real accounts, age checks and someone reading reports. The privacy page, `/privacy`, says it has none of these yet and names these services. Update it when any of that changes.

## If OpenRouter stops offering the speech model

[speech/modal_app.py](speech/modal_app.py) runs the same model on a rented GPU at [Modal](https://modal.com). It costs more, about $0.15 per recorded call, and we haven't deployed it. First change the recording question and `/privacy`, because they name who hears the audio. Set a monthly budget there first, run `modal deploy speech/modal_app.py`, then set `SPEECH_URL` to the address it prints with `/v1` added, and `SPEECH_KEY` to a Modal proxy token (`wk-….ws-…`).
