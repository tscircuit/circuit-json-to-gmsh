import type { PcbTrace } from "circuit-json"

/** Core may emit wire→via→via→wire without duplicate wire vertices at vias. */
export function normalizeLayeredRoute(trace: PcbTrace): PcbTrace {
  const route: PcbTrace["route"] = []
  for (let index = 0; index < trace.route.length; index++) {
    const point = trace.route[index]
    if (!point) continue
    if (point.route_type === "wire") {
      route.push(point)
      continue
    }
    if (point.route_type !== "via")
      throw new Error("Through-pad route points are not supported")
    const previous = route.at(-1)
    const next = trace.route[index + 1]
    if (!previous || previous.route_type !== "wire" || !next)
      throw new Error("Via needs signal route endpoints on both sides")

    let entryLayer = point.from_layer
    let exitLayer = point.to_layer
    if (previous.layer !== point.from_layer) {
      if (previous.layer === point.to_layer) {
        entryLayer = point.to_layer
        exitLayer = point.from_layer
      } else {
        throw new Error("Via from_layer does not match preceding wire layer")
      }
    }
    if (entryLayer === exitLayer)
      throw new Error("Via must transition between distinct layers")

    if (next.route_type === "via") {
      if (Math.hypot(next.x - point.x, next.y - point.y) > 1e-6)
        throw new Error("Consecutive vias require an explicit connecting wire")
      if (next.from_layer !== exitLayer && next.to_layer !== exitLayer)
        throw new Error("Consecutive vias must share a transition layer")
    } else if (next.route_type === "wire" && next.layer !== exitLayer) {
      throw new Error("Via to_layer does not match following wire layer")
    }

    if (previous.x !== point.x || previous.y !== point.y)
      route.push({
        route_type: "wire",
        x: point.x,
        y: point.y,
        width: previous.width,
        layer: entryLayer,
      })
    route.push({ ...point, from_layer: entryLayer, to_layer: exitLayer })
    if (next.route_type !== "wire" || next.x !== point.x || next.y !== point.y)
      route.push({
        route_type: "wire",
        x: point.x,
        y: point.y,
        width: next.route_type === "wire" ? next.width : previous.width,
        layer: exitLayer,
      })
  }
  return { ...trace, route }
}
