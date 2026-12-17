import { defineConfig, loadEnv } from 'vite'
import { shareUrls } from './server/share-urls.mjs'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [{
    name: 'share-url',
    apply: 'build',
    transformIndexHtml(html) {
      const { VITE_PUBLIC_URL: address } = loadEnv(mode, '.', 'VITE_PUBLIC_URL')
      if (!address) return html
      const {site:url, signPath} = shareUrls(address)
      const thumb = new URL('wechat/thumb.jpg', url)
      return {
        html: html.replace('content="./wechat/thumb.jpg"', () => 'content="' + thumb.href + '"'),
        tags: [
          { tag: 'meta', attrs: { property: 'og:url', content: url.href } },
          { tag: 'meta', attrs: { name: 'wechat-sign-url', content: signPath } },
        ],
      }
    },
  }],
  build: {
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'] },
      },
    },
  },
}))
