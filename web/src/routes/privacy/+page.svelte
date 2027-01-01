<script lang="ts">
	// Every sentence here has to match the code. If you change what Tong saves, sends or deletes, change this page too.
	import { contact } from '#lib/contact.ts';
</script>

<svelte:head><title>Privacy · Tong</title></svelte:head>

<article class="page">
	<h1>Your privacy</h1>
	<p>Checked December 31, 2026.</p>

	<h2>What we keep</h2>
	<ul>
		<li><b>Your account.</b> The name you type, your time zone and your 18+ tick. No email or password.</li>
		<li><b>Your calls.</b> Who, when, how long, who spoke how much, topic, goals, and each yes or no to recording.</li>
		<li><b>Your recaps.</b> After a recorded call, they can hold what you both said.</li>
		<li><b>Your practice.</b> Phrases you got stuck on, the words around them, how you did and when.</li>
		<li><b>Your blocks and reports.</b></li>
	</ul>
	<p>Your browser also keeps your practice, recaps, a sign-in cookie and settings. Anyone using it can read them. No ads or trackers.</p>
	<p>To limit sign-ups, we remember your internet address for about an hour, never in our database.</p>
	<p>Anyone with your invite link can see your name and the topic, and take the empty seat.</p>

	<h2>Who helps us run Tong</h2>
	<ul>
		<li><b>Render</b> runs our server and database in the US, so it holds all this and any recordings. It sees your internet address and keeps our logs: call numbers, lengths, errors, and that a report was made.</li>
		<li><b>LiveKit</b> carries your calls. It gets your voice, video, name and internet address. We never ask it to record.</li>
	</ul>
	<p>The rest are used only for recaps and live help, in calls you both agreed to record. They get your name only if someone says it.</p>
	<ul>
		<li><b>OpenRouter</b> passes the sound and words on.</li>
		<li><b>Cohere</b> turns the sound into words.</li>
		<li><b>A company that runs Qwen,</b> an AI model, gets the words and writes the tips.</li>
	</ul>
	<p>We ask for companies that keep none of it. But OpenRouter may keep and report suspected child abuse material.</p>

	<h2>Recording</h2>
	<ul>
		<li>Only sound, and only if you both say yes.</li>
		<li>Either of you can stop it during the call. That deletes the audio, but not help you already got.</li>
		<li><b>Help me</b> may send the last 15 seconds of both voices, if you’re recording.</li>
		<li>The audio is deleted once the recap is written, or after three failed tries. <b>The written words stay in both your recaps.</b></li>
		<li>Your friend sees your yes or no, never your corrections.</li>
	</ul>

	<h2>Deleting</h2>
	<p>Open <a href="/you">You</a> and choose <b>Delete my data</b>. Your account, practice, recaps, blocks and audio go right away. Your name and words leave your friends’ recaps.</p>
	<p>These stay:</p>
	<ul>
		<li>Each call’s details, such as topic and times, without your name.</li>
		<li>The text of reports by or about you, without your names attached.</li>
		<li>Your friend’s words and tips, which may repeat your name or words.</li>
		<li>Copies in your friend’s browser, until they next open Tong.</li>
		<li>Any database backups, for up to 7 days.</li>
		<li>Render’s and LiveKit’s own logs.</li>
	</ul>
	<p>Wait for any unfinished recap first, or your friend’s could keep your words.</p>
	<p>Delete <b>before</b> you clear your browser or change phones. After that, you can’t get back in.</p>
	<p>Never gave us a name? Your practice is only in this browser. Clear its data.</p>

	<h2>What we don’t do yet</h2>
	<ul>
		<li><b>Check ages.</b> 18+ is only a tick box.</li>
		<li><b>Watch for reports.</b> Nobody is alerted. In danger, call emergency services.</li>
		<li><b>Keep blocked people out for good.</b> They can sign up again.</li>
		<li><b>Encrypt calls end to end.</b> LiveKit could see and hear them.</li>
		<li><b>Clear out old accounts,</b> or let you delete just one recap.</li>
	</ul>

	{#if contact.includes('@')}<p>Questions? Write to <a href="mailto:{contact}">{contact}</a>.</p>
	{:else}<p class="todo"><b>Contact address missing.</b> Tong can’t go online until there’s one in <code>web/src/lib/contact.ts</code>.</p>{/if}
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
