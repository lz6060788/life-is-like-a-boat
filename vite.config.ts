import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [{
    name: 'share-url',
    apply: 'build',
    transformIndexHtml(html) {
      const { VITE_PUBLIC_URL: address } = loadEnv(mode, '.', 'VITE_PUBLIC_URL')
      if (!address) return html
      const url = new URL(address)
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        throw new Error('VITE_PUBLIC_URL 需要站点地址，请勿包含凭据、查询参数或片段')
      }
      if (!url.pathname.endsWith('/')) url.pathname += '/'
      const thumb = new URL('wechat/thumb.jpg', url)
      return {
        html: html.replace('content="./wechat/thumb.jpg"', () => 'content="' + thumb.href + '"'),
        tags: [{ tag: 'meta', attrs: { property: 'og:url', content: url.href } }],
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
