import icon from '../../../web/static/icon.svg?inline'
import { mount } from 'svelte'
import '../../../web/src/app.css'
import App from '../../../web/src/lib/demo/App.svelte'
mount(App, { target: document.getElementById('app') })

const favicon = document.createElement('link')
favicon.rel = 'icon'
favicon.href = icon
document.head.append(favicon)
