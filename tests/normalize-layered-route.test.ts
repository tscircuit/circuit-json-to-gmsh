import { expect, test } from "bun:test"
import type { PcbTrace } from "circuit-json"
import { normalizeLayeredRoute } from "../lib/normalize-layered-route"

test("normalizeLayeredRoute rejects non-colocated consecutive vias instead of fabricating an inner wire", () => {
  const disconnectedVias: PcbTrace = {
    type: "pcb_trace",
    pcb_trace_id: "trace_bad_vias",
    route: [
      { route_type: "wire", x: 0, y: 0, width: 0.2, layer: "top" },
      {
        route_type: "via",
        x: 2,
        y: 0,
        from_layer: "top",
        to_layer: "inner1",
      },
      {
        route_type: "via",
        x: 8,
        y: 0,
        from_layer: "inner1",
        to_layer: "bottom",
      },
      { route_type: "wire", x: 10, y: 0, width: 0.2, layer: "bottom" },
    ],
  }

  expect(() => normalizeLayeredRoute(disconnectedVias)).toThrow(
    /explicit connecting wire/,
  )
})

test("normalizeLayeredRoute supports reverse via layer order and rejects mismatched exit wire layers", () => {
  const reverseViaOrder: PcbTrace = {
    type: "pcb_trace",
    pcb_trace_id: "trace_reverse_via",
    route: [
      { route_type: "wire", x: 0, y: 0, width: 0.2, layer: "bottom" },
      {
        route_type: "via",
        x: 2,
        y: 0,
        from_layer: "top",
        to_layer: "bottom",
      },
      { route_type: "wire", x: 4, y: 0, width: 0.2, layer: "top" },
    ],
  }

  const normalized = normalizeLayeredRoute(reverseViaOrder)
  expect(normalized.route).toEqual([
    { route_type: "wire", x: 0, y: 0, width: 0.2, layer: "bottom" },
    { route_type: "wire", x: 2, y: 0, width: 0.2, layer: "bottom" },
    {
      route_type: "via",
      x: 2,
      y: 0,
      from_layer: "bottom",
      to_layer: "top",
    },
    { route_type: "wire", x: 2, y: 0, width: 0.2, layer: "top" },
    { route_type: "wire", x: 4, y: 0, width: 0.2, layer: "top" },
  ])

  const wrongExitLayer: PcbTrace = {
    type: "pcb_trace",
    pcb_trace_id: "trace_wrong_exit",
    route: [
      { route_type: "wire", x: 0, y: 0, width: 0.2, layer: "top" },
      {
        route_type: "via",
        x: 2,
        y: 0,
        from_layer: "top",
        to_layer: "bottom",
      },
      { route_type: "wire", x: 4, y: 0, width: 0.2, layer: "inner1" },
    ],
  }

  expect(() => normalizeLayeredRoute(wrongExitLayer)).toThrow(
    /following wire layer/,
  )
})
