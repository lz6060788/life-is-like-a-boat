// Half-extents in metres from the home lagoon. The camera can see another
// 40 m of water on each side so the entire boat stays in frame at the limit.
export const seaRadius = { x: 440, z: 340 }
export const sailingLimit = { x: seaRadius.x - 40, z: seaRadius.z - 40 }
