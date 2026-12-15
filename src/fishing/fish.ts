import { specimen, type Species } from './species.ts'

// A tiny natural history plate. The image is embedded as its own SVG in an
// <img>, so every portrait can use the same paint and mask identifiers.
const ink='#243b4c', pearl='#fffae6', gold='#ffc558'
const path=(d:string,fill:string,stroke='none',width=1.7)=>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
const line=(d:string,c=ink,w=1.6)=>path(d,'none',c,w)
const dot=(x:number,y:number,r:number,c:string)=>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const repeat=(n:number,draw:(i:number)=>string)=>Array.from({length:n},(_,i)=>draw(i)).join('')
function eye(x:number,y:number,r=5.7){
  return dot(x,y,r+1,ink)+dot(x,y,r,gold)+dot(x-.6,y,r*.78,'#112636')+
    dot(x-r*.32,y-r*.35,r*.26,'white')
}
function bars(n:number,step:number,x:number,c:string,w:number,lean=4){
  return repeat(n,i=>line(`M${x+i*step} 12q${lean*2} 40 ${lean} 94`,c,w))
}
function spots(c:string,r=2){
  return repeat(32,i=>dot(29+i*17%76,29+(i*37)%57,r*(.6+i%3*.3),c))
}
function band(c:string,w=4,y=58){
  return line(`M9 ${y} Q51 ${y-7} 110 ${y-1}`,c,w)
}
const shapes={
  slim:'M8 59Q35 36 69 45Q99 55 107 54V61Q83 63 69 69Q29 76 8 59Z',
  spindle:'M7 59Q22 39 51 38C82 36 90 54 108 54V62C87 63 72 80 39 76Q18 73 7 59Z',
  deep:'M9 61Q19 54 24 43C46 13 84 30 95 45L105 51V65C87 72 85 85 55 87Q21 86 9 61Z',
  disc:'M10 61Q18 55 26 39C43 10 80 17 92 41L103 51V65C84 74 83 94 53 94Q28 93 17 69Z',
  blunt:'M9 63Q7 41 32 36C74 26 90 47 105 49V66C86 69 74 83 38 79Q13 77 9 63Z',
  bass:'M6 64L17 50Q31 28 68 34C87 35 94 51 106 51V65Q97 66 88 74Q57 90 27 78L11 69Z',
  blade:'M6 60L22 51Q37 39 69 46L106 54V62L67 69Q31 74 6 60Z',
}
const tails={
  fork:'M99 54L126 37L119 57L128 77L99 62Z',
  sickle:'M100 55Q110 46 126 29C114 56 114 62 127 83Q115 75 99 62Z',
  fan:'M98 54Q112 44 122 41Q134 58 122 74Q105 70 98 62Z',
  flag:'M96 51L123 38Q119 48 127 58Q120 66 124 77L96 64Z',
  rounded:'M96 54C133 21 135 89 109 73L96 63Z',
}
type Portrait={
  shape?:keyof typeof shapes
  body?:string
  tail?:keyof typeof tails|false
  fins?:string
  marks?:string
  front?:string
  behind?:string
  eye?:[number,number,number?]|false
  gill?:string|false
  sideFin?:string|false
  tilt?:number
}
const dorsal='M39 41L58 26L63 37L86 34L91 48M43 73L56 85L55 71M72 69L89 75L86 64'
const crest='M31 41L36 24L41 29L45 19L50 24L58 16L64 22Q86 19 98 37L93 53M45 75L55 97L63 81M72 79L87 88Q100 80 96 62'
const fin='M36 57Q47 52 63 62Q43 76 36 57Z'
function draw(palette:string,a:Portrait){
  const [dark,mid,light,accent]=palette.split(' ').map(c=>'#'+c)
  const body=a.body??shapes[a.shape??'spindle']
  const tail=a.tail===false?'':tails[a.tail??'fork']
  const fins=a.fins??dorsal
  const side=a.sideFin===false?'':a.sideFin??fin
  const gill=a.gill===false?'':a.gill??'M30 48Q39 59 30 69M8 60Q14 62 19 59'
  const gradient=(id:string,c1:string,c2:string,c3:string)=>
    `<linearGradient id="${id}" x1="20%" y1="0%" x2="28%" y2="100%"><stop stop-color="${c1}"/><stop offset=".54" stop-color="${c2}"/><stop offset="1" stop-color="${c3}"/></linearGradient>`
  const paint=(d:string)=>d?path(d,'url(#fin)',ink):''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 136 116" stroke-linejoin="round" stroke-linecap="round">
    <defs>${gradient('body',dark,mid,light)}${gradient('fin',mid,accent,dark)}
      <clipPath id="skin">${path(body,'white')}</clipPath>
      ${tail?`<clipPath id="tail">${path(tail,'white')}</clipPath>`:''}
    </defs>
    <g transform="rotate(${a.tilt??-5} 68 58)">
      ${paint(tail)}${tail?`<g clip-path="url(#tail)">${repeat(7,i=>line('M102 58L131 '+(36+i*7),'#ffffff70',1.2))}</g>`:''}
      ${paint(fins)}${a.behind??''}${path(body,'url(#body)')}
      <g clip-path="url(#skin)">
        ${a.marks??''}
        ${line('M11 50Q54 18 106 51','#fff6ce4d',2.2)}
        ${repeat(19,i=>dot(14+i*29%83,34+i*17%33,.55+i%3*.32,'#fff9da6e'))}
      </g>
      ${line(body,ink,2)}${gill?line(gill,'#293845b8',1.8):''}${paint(side)}
      ${a.front??''}${a.eye===false?'':eye(...(a.eye??[22,53]))}
    </g></svg>`
}

type RecordSpec=[id:string,name:string,description:string,
  min:number,mean:number,max:number,sd:number,weight:number,palette:string,art:Portrait]
function group(group:string,rows:RecordSpec[]):Species[]{
  return rows.map(([id,name,description,min,mean,max,sd,weight,palette,art])=>
    specimen(id,name,group,description,min,mean,max,sd,weight,draw(palette,art)))
}

export const fish:Species[]=[
  ...group('常见海鱼',[
    ['sardine','沙丁鱼','银白的侧腹上缀着一排墨蓝色小点。',30,120,300,50,10,'1d4b71 72b5c6 fff6ce 33879b',{
      shape:'slim',fins:'M42 45L55 33L62 45M66 66L81 72L82 64',
      marks:band(pearl,3,61)+repeat(7,i=>dot(37+i*8,53,2.1-i*.11,ink)),tilt:-10}],
    ['jack','竹荚鱼','从鳃后延伸的金线在尾柄处抬起。',55,230,870,118,9,'195065 89c4b9 f7f5db f9b940',{
      marks:line('M22 58Q48 47 69 57T111 56',gold,4)+dot(32,51,3.5,ink),tail:'sickle'}],
    ['mackerel','鲭鱼','青蓝的背上布满波浪形的深色纹路。',95,520,1560,220,9,'113659 3397a2 faf8cf 4884aa',{
      marks:repeat(11,i=>line(`M${31+i*6} 33q-5 7 0 11t0 9`,ink,2.8))+band('#f8f9e4a6',3,61)}],
    ['mullet','鲻鱼','扁平的额头下衬着几道平行的银灰条纹。',140,940,3400,440,9,'28465d 8da7af f9e9ba 75879c',{
      shape:'blunt',marks:repeat(4,i=>band('#263f569e',1.6,49+i*6)),tail:'flag',tilt:4}],
    ['anchovy','凤尾鱼','细长的银色身体拖着明黄的分叉尾。',8,36,95,15,10,'196674 63bfc0 fffdec f4bb46',{
      body:'M6 57Q30 43 69 50L109 55V61Q73 62 59 67Q16 70 6 57Z',fins:'M59 50L70 39L77 53M57 64L97 69L96 61',
      marks:band(pearl,4,60),gill:'M26 52Q31 58 26 65M7 58L23 62',sideFin:false,tilt:-14}],
    ['flying','飞鱼','半透明的胸鳍向两侧展开，像一双蓝色长翼。',72,340,980,132,7,'253c75 70b3d6 f4f8e9 5073ba',{
      shape:'slim',fins:'M35 52Q51 19 103 14Q93 37 68 48M68 47L84 37L87 53',
      behind:line('M40 48L93 21M48 49L90 30M57 48L86 39','#bbebfe',1.8),
      sideFin:'M32 59C58 54 94 73 110 97Q52 91 32 59Z',
      front:line('M38 62L96 91M40 65L79 88M50 64L95 85M47 71L63 83','#bceef9',1.7),tilt:2}],
  ]),
  ...group('热带鱼',[
    ['clown','小丑鱼','三道镶着深色细边的白带环绕橘红色的身体。',10,60,150,25,8,'ae301b ff7624 ffc266 f5782e',{
      shape:'blunt',tail:'rounded',fins:'M27 46Q38 21 60 32Q87 22 95 47M44 74Q49 98 62 78M67 78Q88 96 95 66',
      marks:bars(3,29,26,ink,16,6)+bars(3,29,26,pearl,10,6),sideFin:'M43 57Q65 53 59 71Q46 73 43 57Z',tilt:7}],
    ['blue-tang','蓝倒吊','钴蓝色的身体中央有深色回纹，尾鳍明黄。',28,265,720,113,7,'10255a 1966ed 74d3ee ffcb27',{
      shape:'deep',tail:'flag',fins:'M33 38Q60 12 92 36L97 51M54 83Q76 99 98 65',
      marks:path('M19 48Q35 8 107 40L106 68Q70 53 65 74L36 73Q52 52 19 48Z',ink)+path('M45 45Q55 31 76 47Q62 59 45 45Z','#318afd'),
      sideFin:'M32 59L54 60Q43 71 32 59',gill:false}],
    ['butterfly','蝴蝶鱼','金色侧腹有斜纹，靠近尾部的黑斑像一只眼睛。',22,145,490,62,8,'e78920 ffd644 ffeab8 f7991a',{
      shape:'disc',tail:'fan',fins:crest,marks:bars(1,0,12,ink,10,7)+repeat(6,i=>line(`M${19+9*i} 25l28 59`,'#f08f36',2.5))+
        dot(79,45,11,pearl)+dot(79,45,8.5,ink),eye:[22,55,4.5],sideFin:false,gill:false}],
    ['angelfish','神仙鱼','背鳍和臀鳍拖出两缕弯曲的青色长丝。',60,570,1600,224,6,'17475c 288dc6 ffdb62 39b9bf',{
      shape:'disc',fins:'M27 42Q51 11 74 12Q110 11 121 5Q88 24 98 51M38 89Q72 111 119 108Q88 89 97 65',tail:'fan',
      marks:repeat(5,i=>line(`M${23+i*14} 17q-22 46 11 80`,gold,5)),gill:false,sideFin:false,tilt:0}],
    ['parrot','鹦嘴鱼','绿松石色的鳞片上点缀粉红斑纹，嘴呈小钩状。',90,1250,5200,635,7,'15535c 24bfae a6dfad ec7983',{
      shape:'blunt',tail:'flag',fins:'M25 42Q46 25 87 32L96 48M51 78Q76 92 93 65',
      marks:spots('#fba0a3',3)+line('M9 59Q22 70 31 53M12 47L24 42','#e9507a',5),front:path('M9 58L6 66L15 64Z',pearl,ink)}],
    ['lionfish','蓑鲉','红褐色的条纹延伸到扇形的长鳍上。',55,432,1240,180,6,'892f30 e0643c ffd4a0 e38e57',{
      shape:'bass',fins:'M20 50L25 16L36 37L40 9L50 36L57 7L63 34L78 13L79 37L99 19L91 48L111 34L102 58M21 70L35 98L52 79L80 102L85 73L104 84L100 64',
      marks:bars(7,13,6,pearl,5,11),tail:'fan',sideFin:'M34 54Q77 50 101 102L87 96L86 103L73 95L68 100L57 91L51 94Z',
      front:repeat(5,i=>line(`M39 60L${54+i*10} ${90+i*2}`,pearl,2)),tilt:-2}],
  ]),
  ...group('大型海鱼',[
    ['tuna','金枪鱼','一串金色小鳍沿着尾柄排列。',3000,18000,55000,9000,5,'113260 4691ba f9f4d9 ffe056',{
      tail:'sickle',fins:'M30 44L48 22L55 41L78 28L72 46M52 70L72 84L69 68',marks:band(gold,2),
      behind:repeat(5,i=>path(`M${77+5*i} ${47+i}l5 -4v9Z M${77+5*i} ${69-i}l5 4v-9Z`,gold,ink,1.1)),
      sideFin:'M34 57L74 69Q42 70 34 57Z',tilt:5}],
    ['snapper','红鲷鱼','红色背鳍高高竖起，鳞片闪着细小蓝光。',300,2500,8000,1500,7,'a02e42 f37867 ffd699 ff9473',{
      shape:'deep',fins:crest,marks:spots('#c2e9fb',1.6),sideFin:'M35 57Q48 54 69 72Q46 77 35 57Z'}],
    ['dorado','鲯鳅','额头陡直，金黄腹侧洒满蓝绿色斑点。',1050,7300,26500,3750,5,'166668 86d349 fff274 f4bd24',{
      tail:'sickle',body:'M8 61L11 41Q15 34 31 34Q73 35 108 54V61Q36 87 8 61Z',
      fins:'M14 42Q19 18 54 26L101 51L67 42Z M48 68Q53 83 96 63Z',marks:spots('#167573',1.6)+band('#ffcf3d',5,61),tilt:-11}],
    ['sailfish','旗鱼','细长的尖吻和高耸的蓝帆构成独特的轮廓。',6300,32700,78000,12900,2,'112261 3779b9 f5efe6 458dd9',{
      tail:'sickle',body:'M3 61L35 54Q58 38 106 55L108 62Q65 77 41 64L33 61Z',
      fins:'M38 56L51 13L57 18L66 11L73 16L80 11Q94 18 99 55M53 65L79 79L72 66',
      behind:repeat(5,i=>line(`M${43+12*i} 52L${55+8*i} 20`,'#83e1f5',1.8)),eye:[42,56,4.2],sideFin:'M51 59L86 92L59 71Z',gill:false,marks:bars(7,6,47,'#92ddea',1),tilt:4}],
    ['grouper','石斑鱼','褐红色的斑块从背部一直延伸至圆扇形尾鳍。',260,4600,22000,3100,5,'672843 d06047 ffd685 d49554',{
      shape:'bass',tail:'rounded',fins:crest,marks:bars(5,18,11,'#6c2b466c',9,9)+spots('#803335',3.5),gill:'M6 63Q19 67 24 62M32 44Q44 59 32 71',tilt:4}],
    ['mola','翻车鱼','短小的尾端带有波浪状轮廓，上下两鳍像长桨。',30000,180000,600000,110000,2,'354162 7a9cb6 e4eeed 537692',{
      body:'M18 65Q14 30 55 27Q81 22 100 41L106 74Q84 97 53 89Q28 87 18 65Z',tail:false,
      fins:'M57 32Q93 -2 105 6L94 42M66 84Q92 112 107 110L95 75M92 36Q120 32 113 44Q127 51 116 58Q127 67 114 71Q116 85 95 79',
      sideFin:'M52 53Q77 40 72 55L54 63Z',gill:'M18 60L27 61M41 49Q48 58 43 63',marks:spots('#bedbe4',2.2),eye:[30,46,6],tilt:0}],
  ]),
  ...group('奇特鱼类',[
    ['puffer','河豚','鼓起的肚皮圆滚滚的，背上有一圈深褐色斑点。',90,500,2050,255,7,'876735 e6bc4d fff0cf f2ae28',{
      body:'M14 55Q20 13 61 12Q100 11 106 56Q103 103 57 103Q20 102 14 55Z',tail:'fan',
      fins:'M75 36L95 14Q109 21 101 55M85 79L110 84L98 68',
      marks:spots('#724326',3.3)+path('M7 55Q60 75 112 52V105H7Z','#fff4d9')+spots('#94573650',1.2),
      gill:'M14 57Q19 60 25 56',eye:[32,44,8],sideFin:'M49 55Q68 43 70 63Q59 71 49 55Z',tilt:2}],
    ['seahorse','海马','弓形的颈背连着一条向内卷起的细尾。',4,18,50,8,5,'ac4a25 ffaf32 ffe599 ff872a',{
      body:'M24 43L47 29Q46 15 56 16L61 7L69 12L79 8L78 20Q95 30 79 46C67 58 99 62 87 88C79 109 46 111 40 91C37 77 60 72 64 86Q55 80 52 89C52 101 84 96 67 81C33 57 68 51 61 36L49 42L27 51Z',
      tail:false,fins:'M76 48L101 51L94 62L104 70L83 76M81 31L94 26L81 38',
      marks:line('M55 18Q87 27 71 48T79 82Q73 95 67 98','#d26a22',6)+repeat(5,i=>line(`M54 ${53+i*6}l35 1`,'#fff5ca',2)),
      eye:[56,28,5],gill:false,sideFin:false,tilt:7}],
    ['flounder','比目鱼','两只小眼睛并排长在褐色的扁平身体上。',130,950,4200,570,7,'563b35 b08a46 e2c179 bf8353',{
      shape:'deep',tail:'fan',fins:'M13 59Q43 -13 104 44L102 61L101 76Q51 121 13 59',
      marks:spots('#76422e',3.2)+spots('#f1d380',1.6)+band('#774f38',2.2),eye:[26,50,5],front:eye(25,62,5),sideFin:false,gill:false,tilt:-13}],
    ['boxfish','箱鲀','柠檬黄的身体棱角分明，布满圆圆的黑点。',35,365,1350,185,6,'c48a11 fbd737 ffee93 ecac28',{
      body:'M12 62L26 36Q52 25 86 38L105 52V64L84 75L28 77Z',tail:'rounded',
      fins:'M74 41Q93 17 96 47M75 65L97 82L92 63',eye:[28,48,6],
      marks:spots('#412e2a',3)+line('M21 67L87 63L103 60',pearl,2),gill:false}],
    ['manta','魔鬼鱼','宽阔的双翼向两边扬起，身后拖着细长的尾。',5200,32000,105000,18500,2,'103251 266f89 70c7c1 398199',{
      body:'M49 36Q54 28 50 17Q59 18 61 30L74 30Q77 21 86 17Q81 33 87 36L128 60C120 64 105 58 91 70Q69 87 45 70Q30 59 7 60Z',
      fins:'',tail:false,behind:line('M63 70Q65 95 85 106',ink,3),
      marks:path('M20 58L51 40L58 48Z M80 48L86 40L117 58Z','#bbdedc')+spots('#e6efdf',1.3),
      eye:false,sideFin:false,gill:'M59 35Q69 32 76 35',tilt:-18}],
    ['angler','鮟鱇鱼','前额伸出一盏小灯，宽嘴边露出细尖的白牙。',250,2950,14500,2230,4,'282442 654875 ed9976 985273',{
      shape:'bass',tail:'flag',fins:'M40 39L49 22L58 31L67 20L73 34L89 22L92 48M35 71L51 89L63 69',
      behind:line('M45 43C43 2 15 6 15 24',ink,3)+dot(15,23,10,'#52bda65c')+dot(15,23,6,'#66e4d1')+dot(14,22,3,pearl),
      marks:spots('#ffcd93',1.6),front:path('M9 63L38 56L30 73Z',ink)+path('M13 62L21 67L18 61L25 66L23 60L30 64L30 59L36 57L33 67L29 64L28 70L24 66L22 68Z',pearl),
      gill:false,sideFin:'M49 60L78 66L73 79L82 88Q50 91 49 60Z',eye:[28,47,7],tilt:-1}],
  ]),
  ...group('礁石鱼',[
    ['idol','镰鱼','黑白相间的身上方有一条拖曳的白色背鳍。',36,156,510,78,5,'df9126 ffd545 fff2c2 26334c',{
      shape:'disc',fins:'M34 34C47 -8 90 22 126 9Q95 23 65 19L81 36M45 79L77 98L92 73',
      marks:bars(2,42,8,ink,17,14)+bars(1,1,27,pearl,17,12)+bars(1,1,70,pearl,13,9),
      tail:'flag',eye:[24,51,5],sideFin:false,gill:false,tilt:3}],
    ['wrasse','隆头鱼','隆起的额头下交织着青绿和紫蓝色的细线。',470,5500,19000,3600,4,'07496e 36b394 9cdb84 6ba4c8',{
      body:'M9 61L17 46Q18 23 38 31Q74 21 104 47L107 64Q55 98 18 72Z',
      fins:'M35 33Q73 12 96 33L99 46M58 76L91 82L98 60',tail:'rounded',
      marks:repeat(11,i=>line(`M${26+7*i} 21q-13 21 0 31t-4 30`,'#2a6188',2))+line('M6 50L36 55M6 54L33 60','#baf372',1.7),tilt:8}],
    ['trigger','鳞鲀','橙色嘴尖后方，黑色眼带掠过一抹青蓝。',95,670,2170,312,6,'583345 f6b342 f5eff0 38aed8',{
      shape:'deep',tail:'flag',fins:'M37 33L43 12L51 36M68 33L91 20L95 55M60 77L83 98L96 61',
      marks:bars(1,1,30,ink,15,-6)+line('M15 58L41 30L66 27','#21b5e0',6)+path('M35 85L69 47L111 60L96 85Z',ink)+spots('#fff1cead',2.6),
      front:path('M8 61L18 57L15 66Z','#ed6e2b'),sideFin:false,gill:false,eye:[24,51,5],tilt:-13}],
    ['mandarin','青蛙鱼','孔雀蓝的身体上盘绕着橘红色的迷宫花纹。',5,27,72,14,4,'132851 1ca1b8 70d9b4 ff6b2a',{
      shape:'blunt',tail:'rounded',fins:'M27 36L46 13Q54 17 59 36L86 14Q102 30 97 51M52 75Q77 104 98 65',
      marks:line('M8 68Q42 66 21 34M41 26C25 47 67 34 59 57S25 72 43 51M68 80Q58 61 80 55T76 33M77 73Q84 62 110 61',ink,10)+
        line('M8 68Q42 66 21 34M41 26C25 47 67 34 59 57S25 72 43 51M68 80Q58 61 80 55T76 33M77 73Q84 62 110 61','#ff7629',6),
      sideFin:'M30 59Q65 49 57 88Q38 93 30 59Z',gill:false,eye:[21,46,7],tilt:-8}],
    ['banner','长鳍蝙蝠鱼','上下两枚宽长的鱼鳍在边缘泛着淡金。',150,1400,5200,750,4,'384b5a b9cebf ffe391 e4b229',{
      tail:'fan',body:'M15 63L27 43Q50 18 72 26L107 52V63L77 87Q32 102 15 63Z',
      fins:'M23 52C41 18 66 6 91 6L87 45M38 74Q54 105 90 109L81 69',
      marks:bars(2,35,15,ink,14,7)+bars(1,1,86,ink,10,-4),gill:false,sideFin:'M37 55L55 67L39 66Z',tilt:0}],
    ['moray','海鳝','细长的身躯弯成弧形，黄绿斑点一直延伸到尾端。',330,2100,10000,1220,5,'173535 4b794f eed070 9da131',{
      body:'M9 48C23 25 52 25 67 62C85 107 130 54 106 25C148 49 116 98 83 94C51 92 46 52 31 57L18 56L27 51Z',
      tail:false,fins:'M30 36Q51 10 74 53T115 56Q98 111 53 62',sideFin:false,gill:false,eye:[28,41,5],
      marks:repeat(62,i=>dot(17+i*47%103,29+i*13%64,1.5+i%3*.6,'#f5d87c')),tilt:-7}],
  ]),
  ...group('其他海鱼',[
    ['salmon','鲑鱼','背上有细碎黑斑，体侧透出一片珊瑚红。',950,5300,16500,2310,6,'234c54 e88475 ffe3c9 a96058',{
      shape:'spindle',tail:'flag',marks:repeat(18,i=>dot(26+i*19%55,39+i*13%14,1+i%3*.4,ink)),
      gill:'M33 45Q41 60 33 67M8 60L25 58',tilt:-7}],
    ['bonito','鲣鱼','银腹上有几条浓墨般的深蓝细线。',470,3200,14600,2250,6,'162c65 5888aa f7ead8 5771af',{
      tail:'sickle',marks:repeat(4,i=>line(`M33 ${61+i*4}Q64 ${65+i*4} 99 ${59+i}`,ink,1.8)),tilt:-12}],
    ['goatfish','羊鱼','红色体侧映着一道金线，嘴边垂下两根触须。',28,173,672,85,7,'bb3742 fd7756 f7d7be ffb345',{
      shape:'blade',marks:band(gold,4),fins:'M32 46L48 22L56 45M62 48L81 28L91 53M47 68L78 83L74 66',
      gill:false,front:line('M15 63Q28 91 47 90M13 64Q21 93 42 99','#93334a',2),tilt:7}],
    ['ribbonfish','带鱼','银白色的细长身体弯曲如一条缎带。',100,740,2800,360,7,'385a7c adccdd f3f8ee 618dbb',{
      body:'M6 40Q39 14 87 47C107 61 110 91 130 77Q115 98 83 67C57 46 28 55 6 40Z',
      fins:'M18 38Q30 8 78 30Q98 43 120 82L84 64Z',tail:false,sideFin:false,eye:[22,38,5],
      marks:line('M13 41Q57 29 92 60T131 78',pearl,2),gill:'M8 41L20 44M30 34Q37 44 30 50',tilt:-9}],
    ['shark','蓝鲨','流线形的灰蓝身体顶着高高的三角背鳍。',3600,24500,95000,13000,3,'254065 5b91a9 d7f4ee 43638b',{
      body:'M6 58Q32 33 72 46L107 54V62L72 69Q32 76 6 58Z',tail:false,
      fins:'M43 45Q49 29 66 15L68 46M76 65L94 74L90 62M100 56L129 24L116 57L124 81L98 61',
      eye:[23,54,3.6],marks:path('M6 58Q59 63 107 58V80H13Z',pearl),sideFin:'M42 58L77 92L58 62Z',
      gill:'M16 62L23 61M30 51L32 60M34 50L36 60M38 50L40 60',tilt:8}],
    ['oarfish','皇带鱼','红色的背鳍如长缨般飘在银色身躯上方。',6200,42000,131000,20800,2,'645486 c4bbe3 fff2dd e74f43',{
      body:'M8 59C39 16 65 70 93 74Q112 76 128 49Q104 114 52 71Q31 59 8 59Z',
      fins:'M20 48Q45 18 81 57T128 49Q109 99 69 75L32 51Z',tail:false,sideFin:false,gill:false,
      behind:line('M15 53Q30 14 58 12M16 50Q40 13 74 21M25 58Q36 98 73 98','#cc414e',3),
      marks:bars(8,11,27,'#655586aa',2,-4),tilt:4}],
  ]),
]
