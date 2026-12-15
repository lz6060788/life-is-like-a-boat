import { specimen, type Species } from './species.ts'

// Each portrait is a standalone transparent SVG. Shared pigments and a
// consistent upper-left light keep the little plates legible in a dense grid.
type Pigments=[string,string,string]
const ink='#263947', bone='#fff5cd', body='url(#shell)', wash='url(#wash)'
const coral:Pigments=['#ffce76','#e2643f','#87304e']
const amber:Pigments=['#fff095','#e8a32f','#a65331']
const aqua:Pigments=['#89efcf','#209eac','#293f73']
const iris:Pigments=['#f5c4db','#a065a7','#473869']
const blue:Pigments=['#9bdfee','#477fc5','#203b76']
const round=(n:number)=>Math.round(n*10)/10
const many=(n:number,draw:(i:number)=>string)=>Array.from({length:n},(_,i)=>draw(i)).join('')
const group=(s:string,transform:string)=>`<g transform="${transform}">${s}</g>`
const mirror=(s:string)=>s+group(s,'translate(120 0) scale(-1 1)')
const spin=(s:string,angle:number)=>group(s,`rotate(${angle} 60 60)`)
const shape=(d:string,c=body,edge=ink,width=1.4)=>
  `<path d="${d}" fill="${c}" stroke="${edge}" stroke-width="${width}"/>`
const line=(d:string,c=ink,w=1.5)=>shape(d,'none',c,w)
const spot=(x:number,y:number,r:number,c=bone,h=r)=>
  `<ellipse cx="${round(x)}" cy="${round(y)}" rx="${round(r)}" ry="${round(h)}" fill="${c}"/>`
const eye=(x:number,y:number,r=4)=>spot(x,y,r+1,ink)+spot(x,y,r,'#ffc260')+
  spot(x-.3,y,r*.77,ink)+spot(x-r*.27,y-r*.31,r*.29,'#fff')
const trail=(d:string,color=bone,w=2.8,pattern='.1 4')=>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-dasharray="${pattern}"/>`
function plate([light,mid,dark]:Pigments,s:string,angle=0,pad=0) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${120+2*pad} ${120+2*pad}" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <linearGradient id="shell" x1=".36" y1="0" x2=".65" y2="1">
        <stop stop-color="${light}"/><stop offset=".46" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/>
      </linearGradient>
      <radialGradient id="wash" cx=".36" cy=".29" r=".76">
        <stop stop-color="${light}"/><stop offset=".62" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/>
      </radialGradient>
    </defs>${spin(s,angle)}</svg>`
}

// The arms overlap behind the mantle. The three species use the same curves
// for their suckers, blue rings or bands, following the animal around bends.
function octopus(pattern:'spots'|'rings'|'bands') {
  const band=pattern==='bands', ring=pattern==='rings'
  const colors:Pigments=band?['#bc9980','#64435a','#302541']:ring?amber:coral
  const arms=[
    'M60 60Q35 47 26 63T10 54', 'M65 63Q87 72 95 53T108 53',
    'M62 60C28 81 12 53 12 82Q12 92 21 85', 'M61 64C77 77 98 52 108 75Q112 83 103 86',
    'M59 59Q40 68 36 84T20 95', 'M63 61C65 77 94 72 93 94Q92 104 84 99',
    'M58 61Q61 74 48 86C29 103 56 120 57 97','M64 61C57 79 86 85 74 106'
  ].map((d,i)=>line(d,ink,band?8.4:10)+line(d,i<2?colors[2]:colors[1],band?6:8)+
    (ring?trail(d,'#1441a4',5,'.1 11')+trail(d,'#60f6ff',2.6,'.1 11')
      :band?trail(d,bone,6,'1.5 9'):trail(d,'#ffe4a5',2.9,'.1 5'))+
    (band||ring?'':line(d,colors[1],.7))).join('')
  const mantle=shape('M39 53C13 19 48 2 71 16Q90 27 78 45Q94 57 75 71Q63 79 40 68Q27 64 39 53Z',wash)
  const marks=[[43,28],[56,23],[70,29],[50,40],[64,38],[56,56],[73,63]].map(([x,y],i)=>
    ring?spot(x,y,5,blue[2])+spot(x,y,3.9,'#59effc')+spot(x,y,2.3,'#824f2d'):
      spot(x,y,i%2?2.2:1.4,'#ffda95')).join('')
  return plate(colors,arms+mantle+(band?line('M39 21Q60 26 78 21M33 34Q52 46 80 33M41 58Q58 70 82 55',bone,4):marks)
    +line('M37 35Q37 23 48 20',bone,2)+eye(42,49,4.9)+eye(67,47,5.1),
    ring?17:band?-9:-18,3)
}
function squid(short:boolean) {
  const fins=short?'M60 18C18 4 12 72 60 71C108 70 102 6 60 18Z':
    'M60 9C46 18 30 29 31 42Q43 48 60 36Q79 48 89 42C90 28 74 17 60 9Z'
  const mantle=short?'M60 15Q29 18 38 54Q42 69 60 68Q83 68 83 43Q82 16 60 15Z':
    'M60 9Q37 39 48 68Q61 74 72 68Q80 35 60 9Z'
  const arms=mirror(many(4,i=>{
    const d=`M${50+i*3} 72q${i*5-16} 9 ${i*6-18} ${short?9+3*i:18+i*4}t-5 ${i===0?8:2}`
    return line(d,ink,4.6)+line(d,i%2?bone:'#f78b61',2.7)
  })+(short?'':line('M52 77Q24 81 26 104',coral[2],2.8)+spot(26,104,3,coral[1],6)))
  return plate(short?['#f5e9a3','#a9784b','#4b4443']:coral,
    arms+shape(fins,'#75c6bf')+shape('M43 60Q60 53 77 60L72 78Q60 83 48 78Z')+
    shape(mantle)+many(6,i=>line(`M${short?40:50} ${27+i*6}q${short?21:10} ${i%2?10:5} ${short?40:20} 0`,bone,short?2.5:1.1))+
    mirror(eye(45,69,5.5))+line('M60 21Q52 30 53 46',bone,1.6),short?35:-29,short?-4:5)
}
function nautilus() {
  return plate(coral,many(8,i=>line(`M39 77Q${9+i*2} ${56+i*4} ${8+i*3} ${79+i*3}`,i%2?coral[1]:coral[2],2.3))+
    shape('M59 65Q19 47 21 80Q28 98 67 93Z')+
    shape('M38 69Q14 37 45 19C86 -3 123 42 104 81Q94 105 51 101L45 76Z',bone)+
    many(12,i=>group(shape('M64 17Q68 35 75 38Q70 30 72 17Z',coral[1],'none'),`rotate(${-47+i*16} 68 56)`))+
    line('M49 77C88 105 110 47 76 36C44 25 38 64 62 68C79 71 81 47 65 49Q58 52 65 57',coral[2],3)+
    line('M25 65Q33 52 53 74',coral[1],9)+eye(38,75,4.6),-7)
}

function crab(kind:'blue'|'king'|'hermit') {
  const hermit=kind==='hermit', king=kind==='king'
  const colors=king?coral:hermit?amber:aqua
  const legs=mirror(many(king?3:4,i=>{
    const d=king?`M43 ${52+i*7}L${12+i*6} ${37+i*17}l-5 24 ${i*6+1} ${13+i*3}`:
      `M42 ${56+i*5}L${15+i*6} ${52+i*7}l-4 8 ${i*3-2} ${13+i*2}`
    return line(d,ink,6.9)+line(d,colors[1],4.4)+(king?trail(d,bone,1.7,'.1 6'):spot(15+i*6,52+i*7,2.4,bone))
  }))
  const claw=shape('M38 57Q32 56 21 43Q2 34 18 15Q15 27 25 29L30 20Q37 29 30 39L44 46Z')+
    line('M16 31Q16 36 23 39',bone,2.1)
  const shell=hermit?shape('M25 64Q12 32 39 20Q73 -2 92 35Q109 70 76 86Z',wash)+
    line('M33 56Q21 32 47 25C89 12 101 75 60 65C31 60 51 25 68 46Q72 54 61 55',coral[2],4)+
    line('M31 42Q32 28 47 24',bone,3):''
  const carapace=king?'M31 48L37 47L42 39L48 41L60 31L72 41L78 39L83 47L89 48L86 54L91 62L72 85L48 85L29 62L34 54Z':
    'M24 48L35 49Q56 30 85 49H96L91 57L94 61L77 77Q60 87 43 77L26 61L29 57Z'
  const face=shape(carapace,wash)+mirror(eye(46,43)+
    line('M34 54Q44 57 53 50',bone,2.1)+line('M43 67Q46 73 56 72',colors[2],1.8))+
    mirror(many(5,i=>spot(35+i*5,59+(i%2)*4,i%2?2.6:1.6,bone)))
  if(hermit) return plate(coral,shell+group(legs+face,'translate(0 29) scale(.86 .76)')+
    group(claw,'translate(63 45) rotate(34 21 32)')+
    group(claw,'translate(2 58) scale(.8)'),3,3)
  if(king) return plate(colors,legs+mirror(group(claw,'translate(10 -1) scale(.89 .83)'))+
    group(face,'translate(16 -4) scale(.72 1.04)'),9,6)
  return plate(colors,legs+mirror(claw)+face,-9,2)
}
function shrimp(kind:'lobster'|'prawn'|'mantis') {
  const lobster=kind==='lobster', mantis=kind==='mantis'
  const colors=lobster?coral:mantis?aqua:amber
  if(kind==='prawn') {
    const stripes=many(5,i=>group(shape('M73 28L74 48L80 48L84 29Z','#7f4b44',ink,.8)+
      line('M72 30L72 44',bone,1.8),`rotate(${i*28-16} 71 61)`))
    return plate(amber,line('M53 44C26 38 5 18 20 12Q27 10 32 19M51 44Q26 48 8 38',coral[2],2)+
      many(5,i=>line(`M${59+i*4} 43q-3 18 ${-19+i*2} 20`,coral[2],2.7))+
      shape('M15 31L40 34Q84 10 103 45Q122 81 70 95L56 84Q94 69 76 55Q41 63 15 31Z')+
      stripes+shape('M74 91Q52 110 31 88L46 85L35 73Q55 68 74 91Z')+
      line('M29 38Q48 31 68 31M48 87L63 90M40 78L61 87',bone,2.6)+eye(39,39,5),-16)
  }
  const limbs=mirror(many(4,i=>{
    const d=`M51 ${44+i*5}L${29+i*4} ${42+i*7}l-5 12`
    return line(d,ink,4.9)+line(d,colors[1],2.8)
  }))
  const claw=lobster?mirror(shape('M44 49L23 42Q6 36 16 16Q17 26 25 26L30 13Q40 23 32 35L48 41Z')+
    line('M15 26Q16 36 26 37',bone,2.2)):mantis?
    mirror(shape('M52 39Q13 18 31 64Q42 51 37 38L55 50Z','#fb6955')):''
  return plate(colors,mirror(line('M56 35Q50 6 26 6',colors[2],1.9))+
    limbs+shape('M58 88Q50 92 48 103Q62 111 69 103Q77 112 91 102Q88 91 76 86Z')+
    many(6,i=>group(shape('M45 0Q60 -9 75 0L74 8Q60 15 46 8Z',i%2||lobster?body:'#fa824a')+
      line('M51 7H66',bone,1.6),`translate(${7-i} ${84-i*6})`))+
    shape('M45 31L55 23L60 14L65 23L75 31L72 55Q66 62 48 55Z',wash)+
    line('M60 31L59 52',bone,1.8)+claw+
    mirror(eye(46,26,mantis?7.5:4)+trail('M49 35L51 50',bone,2.9)),
    lobster?-19:29,7)
}

function fan() {
  const rays=many(13,i=>group(shape('M56 93Q48 38 54 23Q58 15 63 23Q67 34 61 93Z',i%2?body:bone,coral[2],1.1)
    +line('M58 25L59 88',i%2?bone:coral[1],2),`rotate(${(i-6)*7} 59 95)`))
  return plate(coral,shape('M31 86L30 100L85 101L87 85Z')+rays+
    line('M27 63Q59 85 91 63M21 55Q59 76 97 55',coral[2],1.3),-6,4)
}
function conch() {
  return plate(amber,shape('M24 68Q7 52 35 44L29 35L53 39L55 25L69 27L76 16L86 20L100 9L96 27L106 30L94 39L101 47L87 52Q95 83 53 87L19 106L23 88Z')+
    line('M32 46Q65 35 87 65M56 30Q81 28 89 48M79 20Q89 24 95 31',coral[2],3)+
    shape('M21 104Q37 64 17 55Q32 63 30 44Q44 58 49 47Q49 69 67 64Q65 94 35 91Z','#f5887d')+
    shape('M27 95Q37 58 36 62Q58 86 27 95Z',coral[2],'none')+
    line('M39 87Q56 84 59 76M25 57L33 61',bone,3.7))
}
function cowrie() {
  return plate(['#ffe9a6','#dd995b','#6e3550'],shape('M40 20Q58 1 81 23C108 49 89 96 67 107L48 104Q8 65 40 20Z',wash)+
    many(5,i=>many(5,j=>spot(40+j*10,33+i*13+Math.sin(i+j)*6,round(2+Math.sin(i*2+j)*1.1),ink)))+
    line('M59 16C82 51 44 67 59 104',bone,18)+line('M59 16C82 51 44 67 59 104',ink,5)+
    trail('M61 24C79 48 46 69 59 98','#c98351',13,'1 6'),28)
}
function clam() {
  return plate(aqua,shape('M13 48Q6 25 37 29Q59 7 76 28Q110 25 105 53L76 79H27Z',wash)+
    shape('M14 54Q41 18 100 51Q102 77 55 84Q12 69 14 54Z',blue[2])+
    trail('M20 52Q60 22 95 54','#68fbea',5.7,'1 9')+
    shape('M9 47Q24 71 38 57Q50 84 66 60Q85 73 92 53Q106 66 111 45Q99 89 62 98L47 95Q14 82 9 47Z',
      '#ecb587')+line('M15 58Q23 68 37 61Q50 85 68 65Q88 78 93 58L101 62M39 63L51 91M67 69L63 94',bone,4),15)
}

function slug(dragon:boolean) {
  const fronds=mirror(many(3,i=>group(many(6,j=>{
    const d=`M5 0Q-6 -15 ${-16-4*j} ${-29+j*8}Q-6 9 5 8Z`
    return shape(d,j%2?body:'#94f5f4',blue[2])
  }),`translate(${45+i*5} ${41+i*19}) scale(${1-i*.23})`)))
  if(dragon) return plate(blue,fronds+shape('M60 108Q52 78 39 43Q51 37 48 23Q62 5 72 23Q69 37 81 43Z',wash)
    +line('M54 21Q49 42 59 52L60 89M66 21Q71 42 60 52',bone,3),-22)
  return plate(iris,shape('M36 35Q49 20 81 31Q105 54 65 104L58 109Q56 96 40 83Q24 74 36 35Z','#f6dbac')+
    mirror(shape('M41 48Q37 25 43 13Q52 11 48 45Z',body)+spot(46,53,2.7,ink))+
    many(5,i=>group(shape('M60 75Q46 61 60 58Q75 60 60 75Z'),`rotate(${i*72} 60 75)`))+
    mirror(trail('M37 42Q33 70 55 88','#745573',3,'.1 7')),45,-6)
}
function star() {
  return plate(coral,many(5,i=>spin(shape('M43 58Q49 17 62 9Q67 7 73 44L81 58Z',body,'#9d4b41')+
    line('M60 22L61 51',bone,3)+trail('M56 29L51 48M65 31L69 46',bone,3.6),72*i))+
    spot(60,60,20,wash)+many(5,i=>spin(spot(60,50,3.6,bone),72*i)),-17)
}
function urchin() {
  const spines=(n:number,r:number)=>many(n,i=>spin(shape(`M57 48L61 ${round(r+7*Math.sin(i*3.7))}L65 48Z`,
    i%2?iris[2]:'#674682',ink,1),360*i/n))
  return plate(iris,spines(47,14)+spot(60,60,32,wash)+spines(23,26)+
    many(5,i=>spin(trail('M60 54L60 34','#ffb568',3.8,'.1 6'),72*i))+spot(60,60,5,ink))
}
function cucumber() {
  const warts=many(11,i=>group(shape('M-3 2L0 -7L4 2Z','#8a5353',ink,1),`translate(${14+i*8} ${round(42+Math.sin(i*.35)*8)})`))
  return plate(['#e99e5b','#995442','#472e40'],warts+
    shape('M11 44Q18 34 47 50Q62 56 87 39Q104 31 110 46Q116 76 60 85Q8 82 9 52Z',wash)+
    many(3,i=>trail(`M16 ${46+i*8}Q61 ${74+i*8} 103 ${43+i*8}`,i===1?bone:ink,4.3,'.5 9')),-38)
}
function jelly(kind:'moon'|'nettle'|'crown') {
  const moon=kind==='moon', crown=kind==='crown'
  const colors=moon?iris:crown?blue:coral
  const arms=many(crown?8:12,i=>{
    const x=28+i*(crown?9:6), dy=moon?5+i%3:crown?10:12
    const d=`M${x} 55q13 ${dy} 0 ${dy*2}t${-4+i%6} ${dy*2}`
    return line(d,colors[2],crown?5.6:2.2)+trail(d,colors[1],crown?6.4:2.6,'.2 5')
  })
  const dome=shape('M19 55C17 3 100 -4 101 55Q98 66 85 57Q73 71 61 58Q47 72 34 57Q22 65 19 55Z',wash)
  const petals=many(4,i=>group(line('M60 36C30 31 55 10 60 36',bone,3.6),`rotate(${i*90} 60 36)`))
  const rays=many(7,i=>line(`M60 17Q${round(18+i*14)} 27 ${24+i*12} 55`,i%2?bone:colors[2],2))
  return plate(colors,arms+dome+(moon?petals:rays)+line('M29 32Q37 19 54 18',bone,3)+
    trail('M23 52Q60 60 97 52',crown?'#ffc766':bone,crown?6:3,'.1 7'),moon?21:crown?-20:26)
}

export const invertebrates: Species[]=[
  specimen('octopus','普通章鱼','头足类','赤褐色腕足柔软弯卷，内侧缀着成排吸盘。',200,2000,6000,1100,9,octopus('spots')),
  specimen('blue-ring','蓝环章鱼','头足类','金黄的外衣上错落着鲜亮的蓝色圆环。',8,36,90,17,3,octopus('rings')),
  specimen('mimic','拟态章鱼','头足类','黑褐色与乳白色条带交替绕过细长腕足。',90,390,870,155,4,octopus('bands')),
  specimen('cuttlefish','乌贼','头足类','宽扁的背面布满波浪纹，裙边一样的鳍包住身体。',85,620,2100,345,8,squid(true)),
  specimen('squid','鱿鱼','头足类','披着一对三角形的鳍，身体像一枚箭头。',75,380,1350,205,10,squid(false)),
  specimen('nautilus','鹦鹉螺','头足类','红褐色火焰纹从螺壳中心向外铺开。',240,710,1550,230,2,nautilus()),
  specimen('lobster','美洲龙虾','甲壳类','两把大螯向前伸出，尾扇像展开的折扇。',340,1240,5400,770,5,shrimp('lobster')),
  specimen('blue-crab','蓝蟹','甲壳类','青蓝的背甲两侧各有一个向外的尖角。',55,230,630,110,9,crab('blue')),
  specimen('hermit','寄居蟹','甲壳类','从一只盘旋的空螺壳中探出眼柄和双螯。',8,58,155,35,8,crab('hermit')),
  specimen('prawn','斑节对虾','甲壳类','深浅相间的横带沿着腹节一直延伸到尾部。',15,86,265,43,10,shrimp('prawn')),
  specimen('mantis-shrimp','雀尾螳螂虾','甲壳类','鲜红的折叠前肢和蓝绿的甲壳格外显眼。',40,148,320,56,4,shrimp('mantis')),
  specimen('king-crab','帝王蟹','甲壳类','粗壮的长腿从棱角分明的红色背甲两侧伸出。',1100,3800,9600,1500,3,crab('king')),
  specimen('scallop','扇贝','双壳类','一列列放射状的凸纹汇聚到贝壳底端。',16,85,230,40,10,fan()),
  specimen('clam','砗磲','双壳类','波浪形的厚壳里露出一圈蓝绿色外套膜。',360,5300,18000,3400,3,clam()),
  specimen('conch','凤尾螺','腹足类','螺塔层层拔高，展开的壳口泛着柔和的粉色。',210,790,1900,325,5,conch()),
  specimen('cowrie','虎斑宝贝','腹足类','鹅卵状壳面散着墨斑，腹面有一条细长的齿缝。',8,44,128,23,7,cowrie()),
  specimen('sea-bunny','海兔','腹足类','两根直立的触角像是长在头顶的小耳朵。',4,53,195,34,5,slug(false)),
  specimen('blue-dragon','蓝龙海蛞蝓','腹足类','银蓝色的指状突起像一排向外伸展的小翅膀。',1,4,10,2,2,slug(true)),
  specimen('starfish','海星','棘皮动物','五条橘色腕上散落着细小的浅色突起。',17,170,520,94,9,star()),
  specimen('urchin','紫海胆','棘皮动物','深紫色的棘刺从圆鼓鼓的身体上向外伸展。',26,98,260,42,8,urchin()),
  specimen('sea-cucumber','海参','棘皮动物','棕褐色长条身体上排列着一颗颗小肉刺。',35,245,810,148,7,cucumber()),
  specimen('moon-jelly','海月水母','水母','淡紫色伞盖下浮着四枚花瓣状的环纹。',50,620,1880,345,7,jelly('moon')),
  specimen('sea-nettle','海刺水母','水母','琥珀色伞盖下拖着一束长长的细丝。',95,850,2550,433,4,jelly('nettle')),
  specimen('crown-jelly','冠水母','水母','钴蓝色伞缘缀着一圈亮点，口腕短而粗。',75,390,1200,179,5,jelly('crown')),
]
