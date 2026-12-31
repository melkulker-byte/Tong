/// <reference types="node" />
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Tests point this at their own server.
const server = process.env.TONG_SERVER ?? 'http://127.0.0.1:8080';

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter({ fallback: '200.html', precompress: true }),
			csp: {
				mode: 'hash',
				// wasm-unsafe-eval only allows our own WebAssembly, not eval.
				directives: { 'script-src': ['self', 'wasm-unsafe-eval'], 'object-src': ['none'], 'base-uri': ['none'] }
			}
		})
	],
	server: { host: '127.0.0.1', port: 5173, proxy: { '/api': { target: server, ws: true } } }
});
