// Coordinates are metres east and south of the launch lagoon. Outlines are
// drawn in local space as strokes of varying width, with separate strokes for
// detached rocks, islets and shoals sharing the same shallow bank.
type Knot = [x:number, z:number, radius:number]
type Planting = [x:number, z:number, angle:number, scale:number, palms:number]
export type Zone = 'tropics' | 'coral' | 'mangroves' | 'stacks'

interface Site {
  label:string
  x:number
  z:number
  seed:number
  zone:Zone
  banks:Knot[][]
  groves:Planting[]
}

// The western headlands and the sheltered eastern bank flank a long, open
// reach to the south. Leave the north-east basin clear for migrating pods.
export const islands = {
  windmill: {
    label:'风车岬', x:-248, z:-152, seed:917, zone:'tropics',
    banks:[
      [[-27,-4,2],[-15,-7,7],[-3,-2,15],[7,0,12],[14,9,7],[22,13,3]],
      [[-11,7,5],[-18,15,3]],
    ],
    groves:[[-14,-6,.1,1.05,0],[-21,-5,-.4,.8,0],[-14,10,-.8,.95,0],
      [12,-2,.5,1,0],[15,9,.6,.88,1],[8,-9,0,.7,0]],
  },
  ribbon: {
    label:'双椰白沙桥', x:-126, z:-224, seed:1219, zone:'tropics',
    banks:[
      [[-21,8,5.8],[-16,7,5.5],[-9,6,2.25],[-3,2,1.7],[3,-4,1.75],[11,-8,2],[19,-7,7.5],[24,-2,4]],
      [[-30,5,1.6]],
    ],
    groves:[[-21,8,.1,.9,1],[-16,6,0,.7,0],[18,-9,.2,.93,1],[22,-5,1,.8,0]],
  },
  ruins: {
    label:'星盘遗址', x:303, z:54, seed:281, zone:'tropics',
    banks:[
      [[-19,-17,3],[-9,-9,8],[0,0,14],[2,11,7],[-4,21,2]],
      [[5,-5,9],[15,-6,5],[21,-11,3]],
      [[-8,3,6],[-19,7,4]],
      [[18,8,3.7],[21,12,2]],
    ],
    groves:[[-15,-13,.55,.85,1],[-8,-10,.6,1.2,3],[0,-11,-.18,1,2],[10,-6,.2,1.1,2],
      [17,-8,-.6,.72,1],[-11,4,-.6,.95,2],[-17,7,-.4,.8,1],[18,8,.7,.63,0],[5,10,1,.9,0]],
  },
  estuary: {
    label:'红树迷湾', x:287, z:-40, seed:329, zone:'mangroves',
    banks:[
      [[-27,8,3],[-22,-3,6],[-15,-10,6],[-4,-17,4],[3,-23,2]],
      [[-8,19,3],[-12,10,4],[-10,3,5],[1,-5,5],[7,-13,2]],
      [[3,17,4],[7,8,5],[13,5,4],[19,-7,7],[26,-13,4]],
      [[21,15,3],[27,9,3]],
    ],
    groves:[],
  },
  caldera: {
    label:'玄岩火山口', x:-232, z:192, seed:1504, zone:'stacks',
    banks:[
      [[-1,19,4],[-12,14,7],[-17,3,8],[-14,-10,8],[-4,-15,10],
       [9,-14,7],[16,-7,7],[16,4,6],[12,11,4]],
      [[-27,-6,2],[-23,-4,3.5]],
    ],
    groves:[[-16,10,-.72,.9,1],[-10,16,.2,.83,0],[16,5,1,.79,0]],
  },
  gardens: {
    label:'绯珊浅滩', x:182, z:92, seed:365, zone:'coral',
    banks:[
      [[-28,4,1.3],[-19,0,3],[-15,0,2],[-10,-6,3.5],[-11,-14,1]],
      [[-6,11,1],[1,10,3.6],[8,6,2],[12,2,1]],
      [[5,-14,2],[12,-9,4.2],[20,-9,2.7],[26,-5,1.4]],
      [[23,9,1.5],[26,5,1.1]],
    ],
    groves:[],
  },
  wreck: {
    label:'沉舟沙洲', x:-129, z:69, seed:661, zone:'coral',
    banks:[
      [[-24,-12,1.2],[-21,-5,2.2],[-14,-1,4],[-6,0,5],[6,0,5.4],[16,-3,4],[22,-7,1]],
      [[12,9,1],[16,7,1.45]],
    ],
    groves:[[12,-3,-.33,.7,0]],
  },
  spires: {
    label:'三峰石林', x:-302, z:-74, seed:238, zone:'stacks',
    banks:[
      [[-20,-11,2],[-16,-6,6],[-12,2,8],[-14,13,3]],
      [[-3,-21,2],[3,-14,6],[11,-10,4]],
      [[5,15,4],[12,9,7],[20,7,4],[24,0,2]],
      [[-5,22,2]],
    ],
    groves:[],
  },
} as const satisfies Record<string,Site>

export type IslandId = keyof typeof islands
export const approaches: Record<Zone,IslandId> = {
  tropics:'ribbon', coral:'gardens', stacks:'spires', mangroves:'estuary',
}
