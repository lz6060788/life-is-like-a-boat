import * as THREE from 'three'
import type { Island } from './archipelago'
import { randomFrom, smooth } from './noise'

// Low gliding passes over the reef give a sense of distance out at sea.
export function createGulls(island: Island) {
  const flock = new THREE.Group()
  const rand = randomFrom(island.seed ^ 0x919e)
  const count = island.pier ? 3 : 1 + Math.floor(rand()*3)
  const phase = island.pier ? 2.43 : rand() * Math.PI * 2
  const orbit = island.radius - 8
  const birds = Array.from({length:count}, (_,index) => {
    const span = .83 + rand()*.27
    const radius = orbit + index*1.72
    const offset = index * 4.2 / orbit
    const shade = new THREE.Color()
    const coords: number[] = [], colors: number[] = []
    type Point = [number, number, number]
    function face(a: Point, b: Point, c: Point, hex: number) {
      coords.push(...a,...b,...c)
      shade.setHex(hex)
      for(let i=0; i<3; i++) colors.push(shade.r,shade.g,shade.b)
    }
    const breast: Point = [0,.089,-.11], belly: Point = [0,-.069,-.06]
    const tail: Point = [0,.013,.39], head: Point = [0,.045,-.32]
    for(const s of [-1,1]){
      const flank: Point = [.094*s,0,.01]
      face(head,flank,breast,0xfffdf1)
      face(breast,flank,tail,0xf9fcff)
      face(belly,head,flank,0xccd3de)
      face(tail,flank,belly,0x97a8b8)
      face(head,[s*.04,0,-.27],[0,.022,-.43],0xffb435)
      face(flank,tail,[s*.135,.036,.34],0xe1edfc)
      const elbow: Point = [s*span*.49,.15,-.15], joint: Point = [s*span*.51,.136,.064]
      const end: Point = [s*span*.83,.072,.038], edge: Point = [s*span*.78,.06,.182]
      face(breast,elbow,flank,0xfffff4)
      face(elbow,flank,joint,0xe7f0fb)
      face(joint,flank,[0,0,.18],0xdbe5ee)
      face(elbow,joint,end,0xffffff)
      face(joint,edge,end,0xcbdbe8)
      face(end,edge,[s*span,.038,.294],0x425468)
    }
    const geometry = new THREE.BufferGeometry()
    const position = new THREE.Float32BufferAttribute(coords,3)
    geometry.setAttribute('position',position)
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
      vertexColors:true, flatShading:true, side:THREE.DoubleSide, emissive:0x757877,
    }))
    mesh.castShadow = true
    flock.add(mesh)
    return (t: number, night: number) => {
      mesh.material.emissiveIntensity = 1-.89*night
      const a = phase + t * 4.2 / orbit - offset
      const r = radius + 1.94 * Math.cos(.32*t + index)
      mesh.position.set(r*Math.cos(a), 8.7 + Math.sin(.68*t+index), r*.81*Math.sin(a))
      mesh.rotation.set(.01, Math.PI-Math.atan2(Math.sin(a),.81*Math.cos(a)), .19*Math.sin(.47*t+index), 'YXZ')
      const k = t+1.8*index
      const flutter = .45*smooth(.36,1,Math.cos(1.33*k))
      for(let i=0;i<position.count;i++){
        const u = Math.abs(coords[3*i]) / span
        position.setY(i,coords[3*i+1]+u*(.09*Math.sin(.9*k)+flutter*Math.sin(11*k-u)))
      }
      position.needsUpdate = true
    }
  })
  flock.userData.update = (time: number, night = 0) => { for(const fly of birds) fly(time,night) }
  return flock
}
