// Optional print export. Run with Node's --experimental-strip-types, sharp
// and Noto Serif SC installed. No browser, save data or game build needed.
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import { fish } from '../src/fishing/fish.ts'
import { invertebrates } from '../src/fishing/invertebrates.ts'

const sharp = createRequire(import.meta.url)('sharp')
const species = [...fish, ...invertebrates]
const columns = 6, cellWidth = 272, rowHeight = 217
const rows = Math.ceil(species.length / columns)
const width = 1800, top = 342, bottom = top + rows * rowHeight, height = bottom + 160
const ink = '#133f51', blue = '#167582', red = '#bf4729', ivory = '#fff7de'
const paper = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
  width="${width}" height="${height}"
  font-family="Noto Serif SC, Songti SC, SimSun, serif" font-weight="700" fill="${ink}"
  stroke-linecap="round" stroke-linejoin="round">
  <defs>
    <radialGradient id="paper"><stop stop-color="#fffcef"/><stop offset=".8" stop-color="#fff9e9"/><stop offset="1" stop-color="#fbf0d7"/></radialGradient>
    <path id="star" d="M0-19L4-4 15 0 4 4 0 19-4 4-15 0-4-4Z"/>
    <path id="gull" d="M0 0Q16-1 26 10Q39-1 56 4Q38 4 26 16Q19 7 0 0Z"/>
    <g id="corner" fill="none" stroke="${blue}">
      <path d="M0 44Q44 44 44 0" stroke-width="4"/>
      <circle cx="14" cy="14" r="6" fill="${blue}"/>
      <path d="M0 55Q55 55 55 0" stroke-width="2"/>
    </g>
    <pattern id="stripe" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
      <path d="M4 0V8" stroke="${ink}" stroke-width="2"/>
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#paper)"/>
  <rect x="28" y="28" width="${width-56}" height="${height-56}" fill="none" stroke="${ink}" stroke-width="4"/>
  <rect x="40" y="40" width="${width-80}" height="${height-80}" fill="none" stroke="${blue}" stroke-width="2"/>
  <use xlink:href="#corner" x="40" y="40"/>
  <use xlink:href="#corner" transform="translate(1760 40) scale(-1 1)"/>
  <use xlink:href="#corner" transform="translate(40 ${height-40}) scale(1 -1)"/>
  <use xlink:href="#corner" transform="translate(1760 ${height-40}) scale(-1)"/>
  <g fill="${red}">
    <use xlink:href="#star" x="141" y="113"/>
    <text x="184" y="126" font-family="Georgia,serif" font-size="35" letter-spacing="8">LIFE IS LIKE A BOAT</text>
    <path d="M760 112H948" stroke="${red}" stroke-width="2"/>
    <use xlink:href="#star" x="980" y="113"/>
  </g>
  <text x="111" y="267" font-size="119" letter-spacing="6">浮舟 · 渔获图鉴</text>
  <g transform="translate(1010 157) rotate(5)" fill="${red}">
    <rect width="58" height="124" rx="8"/>
    <rect x="5" y="5" width="48" height="114" rx="5" stroke="${ivory}" stroke-width="2"/>
    <g text-anchor="middle" fill="${ivory}" font-size="35">
      <text x="29" y="51" font-family="Georgia,serif">${species.length}</text>
      <text x="29" y="98">种</text>
    </g>
  </g>

  <!-- Sun, headland, lighthouse and the little sloop -->
  <g transform="translate(1095 61)">
    <circle cx="359" cy="128" r="84" fill="#f4ae55"/>
    <path fill="none" stroke="${ivory}" stroke-width="4" d="M259 130h44m97 6h66m-74 12h23m-140 8h70"/>
    <path fill="#89b1a5" d="M24 198Q72 183 99 186L165 170 193 174 216 169 245 181 292 175 335 168 405 161 458 186 553 202Z"/>
    <path fill="url(#stripe)" d="M104 196L208 174 268 188 300 184 381 192V198Z"/>
    <g fill="${ink}">
      <use xlink:href="#gull" transform="translate(74 96) rotate(-13)"/>
      <use xlink:href="#gull" transform="translate(30 55) scale(.72)"/>
      <use xlink:href="#gull" transform="translate(94 31) scale(1.16) rotate(-9)"/>
    </g>
    <path d="M68 200H616L512 216 365 214 242 232 137 224 32 227 125 215 6 208Z" fill="#5eaca8"/>
    <path d="M461 166L474 67H510L525 166Z" stroke="${ink}" fill="${ivory}" stroke-width="4"/>
    <path d="M468 108H517L520 132H465ZM473 70H511L514 86H470Z" fill="${red}"/>
    <path d="M492 68H511L524 166H496Z" fill="url(#stripe)"/>
    <path d="M490 156V143Q494 139 499 143V156M484 94h6v10h-6M465 63H519V72H465Z"/>
    <path d="M478 66V37H507V66M492 37V66M492 18V5" fill="#ffca67" stroke="${ink}" stroke-width="4"/>
    <path d="M468 37L492 16 517 37Z" fill="${red}" stroke="${ink}" stroke-width="4"/>
    <path d="M300 207L345 189 384 188 422 162 455 164 471 153 510 148 554 164 565 184 594 182 620 205Z" fill="${ink}"/>
    <path d="M320 204L349 193 377 194 343 203ZM395 191L426 169 445 169 424 184ZM427 191L476 158 491 158 464 172ZM501 160L517 155 544 169 516 165Z" fill="#64a79d"/>
    <g fill="none" stroke="${ink}" stroke-width="4">
      <path d="M111 214L201 74 200 211 272 196 202 81M201 77V53"/>
      <path d="M54 202H83M287 206H332M240 237H128M139 245H84M292 226H348M417 218H545M571 223h37M401 231h84M539 238h46"/>
    </g>
    <path d="M202 55Q221 43 250 57L231 63 241 71Q221 66 202 73Z" fill="${red}"/>
    <path d="M195 85Q152 137 111 197L195 192ZM208 105Q249 148 270 192L208 184Z" fill="${ivory}" stroke="${ink}" stroke-width="5"/>
    <path d="M184 124L166 184H186ZM217 138L246 180 217 174Z" fill="url(#stripe)"/>
    <path d="M117 206Q218 218 293 196L268 224H139Z"/>
    <path d="M27 239H82M263 244H362M157 250H180M533 212H589M359 225H401M457 240H519" stroke="${blue}" stroke-width="5"/>
  </g>

  <path d="M92 328H1708M92 ${bottom+2}H1708" fill="none" stroke="${ink}" stroke-width="3"/>
  ${Array.from({length:rows-1},(_,i)=>`<path d="M92 ${top+(i+1)*rowHeight}H1708" stroke="#bdac83" stroke-width="2" stroke-dasharray="2 9"/>`).join('')}
  <g text-anchor="middle" font-size="42">
    ${species.map(({name},i)=>`<text x="${center(i)}" y="${row(i)+194}">${name}</text>`).join('')}
  </g>
  <g transform="translate(900 ${bottom+67})">
    <text y="14" font-size="44" text-anchor="middle" letter-spacing="5">下一竿，会是章鱼吗？</text>
    <g fill="${red}"><use xlink:href="#star" x="-300"/><use xlink:href="#star" x="300"/></g>
    <path d="M-755 0H-340M340 0H755" stroke="${blue}" stroke-width="2"/>
  </g>
</svg>`)

function center(i) { return (width - columns * cellWidth) / 2 + (i % columns + .5) * cellWidth }
function row(i) { return top + Math.floor(i / columns) * rowHeight }

// Each in-game portrait owns its own colour gradients, masks and view box.
// Fit visible outlines to the same cell while preserving their proportions.
const images = []
for (const [i, {icon}] of species.entries()) {
  const art = await sharp(Buffer.from(icon), {density:200}).trim().png().toBuffer()
  const {data:input, info} = await sharp(art).resize(208, 125, {fit:'inside'}).png().toBuffer({resolveWithObject:true})
  images.push({input, left:Math.round(center(i)-info.width/2), top:Math.round(row(i)+79-info.height/2)})
}
const jpg = await sharp(paper).composite(images).jpeg({quality:92, chromaSubsampling:'4:4:4'}).toBuffer()
const folder = new URL('../public/wechat/', import.meta.url)
await mkdir(folder, {recursive:true})
await writeFile(new URL('catches.jpg', folder), jpg)
console.log(`WeChat catch guide • ${species.length} species • ${width} × ${height}`)
