<script lang="ts">
	// Every sentence here has to match the code. If you change what Tong saves, sends or deletes, change this page too.
	import { contact } from '#lib/contact.ts';
</script>

<svelte:head><title>Privacy · Tong</title></svelte:head>

<article class="page">
	<h1>Your privacy</h1>
	<p>Checked January 1, 2027.</p>

	<h2>What we keep</h2>
	<ul>
		<li><b>Your account.</b> Name, time zone and 18+ tick. No email or password.</li>
		<li><b>Your calls and saved seats,</b> even unused. Who, when, length, talking time, topic, goals, and each yes or no to recording.</li>
		<li><b>Your recaps.</b> Tips, and what you both said in recorded calls.</li>
		<li><b>Your practice.</b> Phrases you got stuck on, the words around them, how you did and when.</li>
		<li><b>Your blocks and reports.</b></li>
	</ul>
	<p>Your browser keeps practice, recaps (and which you’ve opened), settings and a sign-in cookie, for anyone using it to read. No ads or trackers.</p>
	<p>To prevent abuse, we remember your internet address for about an hour, outside our database.</p>
	<p>Inviting again can reuse an unused link. Anyone with an invite link can see your name, the topic and if you’re there, and take the free seat.</p>
	<p>After a call, either of you can save the other a seat for up to a week. Home shows them the same details, and only they can take it. Turning it down, or either of you blocking or deleting, closes it.</p>

	<h2>Find a partner</h2>
	<p>This test matches strangers, by voice only, through a private link.</p>
	<ul>
		<li>They see your name before you agree to talk.</li>
		<li>We keep who you were offered for about a day, even if skipped.</li>
		<li>We keep your answer to <b>Talk to them again?</b> It stays private, and seats can’t be saved, unless you both say yes.</li>
		<li>The link leaves a 30-day cookie, with nothing about you, that <b>Delete my data</b> doesn’t clear.</li>
	</ul>

	<h2>Who helps us run Tong</h2>
	<ul>
		<li><b>Render</b> runs our US server and database, holding all this and any recordings. It sees internet addresses and keeps our logs: call numbers, lengths, errors and that someone was reported.</li>
		<li><b>LiveKit</b> carries your calls: voice, video, name and internet address. We never ask it to record.</li>
	</ul>
	<p>The rest write recaps and live help, if you both agreed to record. They get your name only if it’s said.</p>
	<ul>
		<li><b>OpenRouter</b> passes everything on. It may keep and report suspected child abuse material.</li>
		<li><b>Cohere</b> turns the sound into words.</li>
		<li><b>A company that runs Qwen,</b> an AI model, turns the words into tips.</li>
	</ul>
	<p>Otherwise, we ask for companies that keep none of it.</p>

	<h2>Recording</h2>
	<ul>
		<li>Only sound, only if you both say yes.</li>
		<li>Either of you can stop mid-call. That deletes the audio, not help you got.</li>
		<li>While recording, <b>Help me</b> may send the last 15 seconds of both voices.</li>
		<li>We delete the audio once the recap is written, or after three failed tries. <b>The words stay in both recaps.</b></li>
		<li>The other person sees your yes or no, never your corrections.</li>
	</ul>

	<h2>Deleting</h2>
	<p>On <a href="/you">You</a>, <b>Delete my data</b> removes your account, practice, recaps, blocks and audio right away, and your name and words from other people’s recaps.</p>
	<p>These stay:</p>
	<ul>
		<li>Call and seat details, answers, and reports by or about you, without your name attached.</li>
		<li>Your partner’s words and tips, which may repeat yours.</li>
		<li>Copies in their browser, until they next open Tong.</li>
		<li>Backups, for up to 7 days, and Render’s and LiveKit’s logs.</li>
	</ul>
	<p>Wait for unfinished recaps first, or theirs could keep your words.</p>
	<p>Delete <b>before</b> clearing your browser or changing phones. You can’t get back in.</p>
	<p>Never gave a name? Clear your browser’s data.</p>

	<h2>What we don’t do yet</h2>
	<ul>
		<li><b>Check ages.</b> 18+ is only a tick box.</li>
		<li><b>Check what people say,</b> or watch for reports. In danger, call emergency services.</li>
		<li><b>Keep blocked people out.</b> They can sign up again.</li>
		<li><b>Encrypt calls end to end.</b> LiveKit could see and hear them.</li>
		<li><b>Clear out old accounts,</b> or delete single recaps.</li>
	</ul>

	{#if contact.includes('@')}<p>Questions? Write to <a href="mailto:{contact}">{contact}</a>.</p>
	{:else}<p class="todo"><b>Contact address missing.</b> Add it in <code>web/src/lib/contact.ts</code>.</p>{/if}
</article>

<style>
	h2 { margin-top: 20px; font-size: 26px; }
	ul { display: grid; gap: 10px; }
	li { position: relative; padding-left: 20px; color: var(--pale); text-wrap: pretty; }
	li::before { content: ''; position: absolute; left: 3px; top: .6em; width: 6px; height: 6px; border-radius: 50%; background: var(--lamp); }
	b { color: var(--cream); font-weight: 620; }
	a { color: var(--lamp); text-decoration: underline; text-underline-offset: 3px; overflow-wrap: anywhere; }
	.todo { padding: 14px 16px; border: 2px dashed var(--coral); border-radius: 17px; }
	code { overflow-wrap: anywhere; }
</style>
