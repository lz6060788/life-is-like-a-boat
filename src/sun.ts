import { DirectionalLight, PerspectiveCamera, Vector3 } from 'three'

// The depth pass sees a shallow compressed sea floor, dunes, trees and towers.
// Project the visible slice of that volume into the sun's coordinate system.
const heights = [-6, 15]
const noon = new Vector3(45, 63, -33).normalize()
const right = new Vector3(), up = new Vector3()
const corner = new Vector3()
const ray = new Vector3()

export function fitSun(sun: DirectionalLight, camera: PerspectiveCamera, lightAxis = noon) {
  camera.updateMatrixWorld()
  right.crossVectors(sun.up,lightAxis).normalize()
  up.crossVectors(lightAxis,right)
  let left = Infinity, bottom = Infinity, back = Infinity
  let top = -Infinity, east = -Infinity, front = -Infinity
  let reach = 0
  const eye = camera.position
  const centerZ = eye.z - eye.y * camera.matrixWorld.elements[10] / camera.matrixWorld.elements[9]
  for (let i = 0; i < 4; i++) {
    ray.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, .5).unproject(camera).sub(eye)
    for (const y of heights) {
      corner.copy(eye).addScaledVector(ray, (y - eye.y) / ray.y)
      const x = corner.dot(right), v = corner.dot(up), z = corner.dot(lightAxis)
      left = Math.min(left, x)
      east = Math.max(east, x)
      top = Math.max(top, v)
      bottom = Math.min(bottom, v)
      back = Math.min(back, z)
      front = Math.max(front, z)
      reach = Math.max(reach, Math.hypot(corner.x - eye.x, corner.z - centerZ))
    }
  }

  const shadow = sun.shadow
  const ortho = shadow.camera
  const w = Math.ceil((east - left) * .5) + 2
  const h = Math.ceil((top - bottom) * .5) + 2
  // Snap in light space, not world space. A pan then only moves the projected
  // texture by whole texels. Pad toward the sun for offscreen casters.
  const dx = 2 * w / shadow.mapSize.width, dy = 2 * h / shadow.mapSize.height
  sun.target.position.copy(right).multiplyScalar(Math.round((east + left) * .5 / dx) * dx)
    .addScaledVector(up, Math.round((top + bottom) * .5 / dy) * dy)
    .addScaledVector(lightAxis, back)
  const depth = Math.ceil(front - back) + 35
  sun.position.copy(sun.target.position).addScaledVector(lightAxis, depth)
  if (ortho.right !== w || ortho.top !== h || ortho.far !== depth + 4) {
    Object.assign(ortho, { left: -w, right: w, bottom: -h, top: h, near: 1, far: depth + 4 })
    ortho.updateProjectionMatrix()
    shadow.bias = -.011 / depth
    shadow.normalBias = Math.min(.072, Math.max(.013, .68 * Math.max(dx, dy)))
  }
  return reach
}
