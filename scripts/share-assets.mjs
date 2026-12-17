// Optional web export. Keep the original artwork and the downloadable kit intact.
import { createRequire } from 'node:module'
import { writeFile } from 'node:fs/promises'

const sharp = createRequire(import.meta.url)('sharp')
const source = sharp('public/wechat/thumb.jpg').toColourspace('srgb').removeAlpha()
const assets = [
  ['share-320.jpg', source.clone().resize(320,320).jpeg({quality:82,progressive:false})],
  ['sail-192.png', source.clone().resize(192,192).png({palette:true,colours:192,dither:0.3})],
  ['sail-48.png', source.clone().resize(48,48).png()],
]
for (const [name,encoder] of assets) {
  const bytes = await encoder.toBuffer()
  if (bytes.length >= 32*1024) throw new Error(name + ' exceeds the preview size budget')
  await writeFile('public/wechat/'+name,bytes)
  console.log(name,bytes.length)
}
