import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { build } from 'vite'

// A single classic script works from file:// even where module requests are blocked.
const result = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: 'src/main.ts', name: 'Adrift', formats: ['iife'] },
  },
})
const { output } = Array.isArray(result) ? result[0] : result
const js = output.find(file => file.type === 'chunk' && file.isEntry)
const css = output.find(file => file.fileName.endsWith('.css'))
if (!js || js.imports.length || js.dynamicImports.length || !css) {
  throw new Error('Expected a self-contained script and stylesheet')
}
const icon = (await readFile('public/sail.svg')).toString('base64')
const poster = (await readFile('public/wechat/share-320.jpg')).toString('base64')
// Share the same public URL as the web build without loading any remote files.
const online = await readFile('dist/index.html','utf8')
const publicLink = online.match(/<meta property="og:url" content="[^"]+">/)?.[0] ?? ''
const license = await readFile(new URL('../LICENSE', import.meta.resolve('three')), 'utf8')
const projectLicense = await readFile('LICENSE', 'utf8')
const page = (await readFile('index.html', 'utf8'))
  // Keep the offline edition independent of the SDK and signature service.
  .replace(/^[ \t]*<meta property="og:image.*\n/gm, '')
  .replace(/^[ \t]*<link rel="(?:image_src|icon|apple-touch-icon)".*\n/gm, '')
  .replaceAll('./wechat/share-320.jpg', 'data:image/jpeg;base64,' + poster)
  .replace('</head>', () => publicLink + '<link rel="icon" href="data:image/svg+xml;base64,' + icon + '"></head>')
  .replace('</head>', () => '<style>' + css.source + '</style></head>')
  .replace('<script type="module" src="/src/entry.ts"></script>', () =>
    '<script>/*!\n' + projectLicense + '\n' + license + '\n*/\n' +
    js.code.replaceAll('</script', '<\\/script') + '</script>')
if (page.includes('src="/src/') || !page.includes('<script>')) throw new Error('HTML entry has changed')
await mkdir('dist', { recursive: true })
await writeFile('dist/sail.html', page)
console.log('Offline edition: dist/sail.html')
