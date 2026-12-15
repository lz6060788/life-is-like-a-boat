// Masses are whole grams. The encounter weight is independent of body size.
export interface Species {
  id: string
  name: string
  group: string
  description: string
  min: number
  mean: number
  max: number
  sd: number
  weight: number
  icon: string
}

export function specimen(id:string,name:string,group:string,description:string,
  min:number,mean:number,max:number,sd:number,weight:number,icon:string):Species {
  return {id,name,group,description,min,mean,max,sd,weight,icon}
}

export function choose(pool: Species[], random = Math.random) {
  let ticket = random() * pool.reduce((sum, s) => sum + s.weight, 0)
  for (const s of pool) {
    ticket -= s.weight
    if (ticket < 0) return s
  }
  return pool[pool.length-1]
}

// Reject outliers rather than clamping them into piles at either endpoint.
export function weigh(s: Species, random = Math.random) {
  for (;;) {
    const normal = Math.sqrt(-2 * Math.log(1-random())) * Math.cos(2*Math.PI*random())
    const grams = s.mean + s.sd * normal
    if (grams >= s.min && grams <= s.max) return Math.round(grams)
  }
}

export function mass(grams: number) {
  return grams < 1000 ? grams + ' g' : (grams / 1000).toFixed(3).replace(/0+$/, '').replace(/\.$/, '') + ' kg'
}
