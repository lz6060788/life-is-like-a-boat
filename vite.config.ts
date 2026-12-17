import { defineConfig, loadEnv } from 'vite'
import { shareUrls } from './server/share-urls.mjs'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [{
    name: 'share-url',
    apply: 'build',
    transformIndexHtml(html) {
      const { VITE_PUBLIC_URL: address, VITE_WECHAT_SIGN_URL: signUrl } = loadEnv(mode, '.', ['VITE_PUBLIC_URL','VITE_WECHAT_SIGN_URL'])
      if (!address) return html
      const {site:url, endpoint} = shareUrls(address, signUrl)
      const thumb = new URL('wechat/thumb.jpg', url)
      return {
        html: html.replace('content="./wechat/thumb.jpg"', () => 'content="' + thumb.href + '"'),
        tags: [
          { tag: 'meta', attrs: { property: 'og:url', content: url.href } },
          { tag: 'meta', attrs: { name: 'wechat-sign-url', content: endpoint.href } },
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
