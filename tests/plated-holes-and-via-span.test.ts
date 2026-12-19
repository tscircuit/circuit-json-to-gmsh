import { expect, test } from "bun:test"
import type { PcbHole, PcbPlatedHole } from "circuit-json"
import { drillOutline, platedPadOutline } from "../lib/copper-outlines"
import { createGeometryModel } from "../lib/create-geometry-model"
import type { FabricationStackup } from "../lib/stackup"
import type { CircuitJson } from "../lib/types"

const fourLayerStackup: FabricationStackup = {
  layers: [
    { name: "top", copperThicknessMm: 0.035 },
    {
      material: "FR4",
      dielectricThicknessMm: 0.2,
      dielectricConstant: 4.2,
    },
    { name: "inner1", copperThicknessMm: 0.0175 },
    {
      material: "FR4",
      dielectricThicknessMm: 1.0,
      dielectricConstant: 4.2,
    },
    { name: "inner2", copperThicknessMm: 0.0175 },
    {
      material: "FR4",
      dielectricThicknessMm: 0.2,
      dielectricConstant: 4.2,
    },
    { name: "bottom", copperThicknessMm: 0.035 },
  ],
}

test("drillOutline preserves rect and square non-plated holes as 4-vertex rectangles", () => {
  const rectHole: PcbHole = {
    type: "pcb_hole",
    pcb_hole_id: "h_rect",
    hole_shape: "rect",
    x: 2,
    y: 3,
    hole_width: 4,
    hole_height: 2,
  }
  const rectPts = drillOutline(rectHole)
  expect(rectPts).toHaveLength(4)
  expect(Math.min(...rectPts.map((p) => p.x))).toBeCloseTo(0, 6)
  expect(Math.max(...rectPts.map((p) => p.x))).toBeCloseTo(4, 6)
  expect(Math.min(...rectPts.map((p) => p.y))).toBeCloseTo(2, 6)
  expect(Math.max(...rectPts.map((p) => p.y))).toBeCloseTo(4, 6)

  const squareHole: PcbHole = {
    type: "pcb_hole",
    pcb_hole_id: "h_sq",
    hole_shape: "square",
    x: 0,
    y: 0,
    hole_diameter: 2,
  }
  const sqPts = drillOutline(squareHole)
  expect(sqPts).toHaveLength(4)
  // Square corner at (1, 1) must lie at distance sqrt(2), not radius 1 (circle)
  expect(Math.max(...sqPts.map((p) => Math.hypot(p.x, p.y)))).toBeCloseTo(
    Math.SQRT2,
    6,
  )
})

test("drillOutline applies hole_offset and hole_ccw_rotation on slotted plated holes", () => {
  const hole = {
    type: "pcb_plated_hole",
    pcb_plated_hole_id: "ph_rot_pill",
    shape: "rotated_pill_hole_with_rect_pad",
    x: 1,
    y: 2,
    hole_width: 3,
    hole_height: 1,
    hole_offset_x: 0.5,
    hole_offset_y: -0.25,
    hole_ccw_rotation: 90,
    rect_pad_width: 4,
    rect_pad_height: 5,
    rect_ccw_rotation: 0,
    layers: ["top", "bottom"],
  } as unknown as PcbPlatedHole

  const drillPts = drillOutline(hole)
  const cx =
    (Math.min(...drillPts.map((p) => p.x)) +
      Math.max(...drillPts.map((p) => p.x))) /
    2
  const cy =
    (Math.min(...drillPts.map((p) => p.y)) +
      Math.max(...drillPts.map((p) => p.y))) /
    2
  const spanX =
    Math.max(...drillPts.map((p) => p.x)) -
    Math.min(...drillPts.map((p) => p.x))
  const spanY =
    Math.max(...drillPts.map((p) => p.y)) -
    Math.min(...drillPts.map((p) => p.y))

  expect(cx).toBeCloseTo(1.5, 5)
  expect(cy).toBeCloseTo(1.75, 5)
  // 90 deg CCW rotates a 3x1 slot into a 1x3 slot
  expect(spanX).toBeCloseTo(1, 3)
  expect(spanY).toBeCloseTo(3, 3)

  const padPts = platedPadOutline(hole)
  expect(padPts).toHaveLength(4)
  expect(
    Math.max(...padPts.map((p) => p.x)) - Math.min(...padPts.map((p) => p.x)),
  ).toBeCloseTo(4, 6)
  expect(
    Math.max(...padPts.map((p) => p.y)) - Math.min(...padPts.map((p) => p.y)),
  ).toBeCloseTo(5, 6)
})

test("platedPadOutline supports pill_hole_with_rect_pad and hole_with_polygon_pad", () => {
  const pillRect = {
    type: "pcb_plated_hole",
    pcb_plated_hole_id: "ph_pill_rect",
    shape: "pill_hole_with_rect_pad",
    x: 0,
    y: 0,
    hole_width: 1.5,
    hole_height: 0.8,
    rect_pad_width: 3,
    rect_pad_height: 2,
    layers: ["top", "bottom"],
  } as unknown as PcbPlatedHole
  const rectPts = platedPadOutline(pillRect)
  expect(rectPts).toHaveLength(4)

  const polyPad = {
    type: "pcb_plated_hole",
    pcb_plated_hole_id: "ph_poly",
    shape: "hole_with_polygon_pad",
    hole_shape: "circle",
    hole_diameter: 1,
    x: 10,
    y: 20,
    ccw_rotation: 90,
    layers: ["top", "bottom"],
    pad_outline: [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
    ],
  } as unknown as PcbPlatedHole
  const polyPts = platedPadOutline(polyPad)
  expect(polyPts).toHaveLength(3)
  // (2, 0) rotated 90 deg CCW -> (0, 2), translated by (10, 20) -> (10, 22)
  expect(polyPts[1]!.x).toBeCloseTo(10, 6)
  expect(polyPts[1]!.y).toBeCloseTo(22, 6)
})

test("through-via spanning top..bottom matches inner-layer trace transitions while blind via rejects bottom", () => {
  const makeCircuit = (
    viaLayers: ("top" | "inner1" | "inner2" | "bottom")[],
    toLayer: "inner1" | "bottom",
  ) =>
    [
      {
        type: "pcb_board",
        pcb_board_id: "b0",
        center: { x: 0, y: 0 },
        width: 20,
        height: 20,
        thickness: 1.6,
        num_layers: 4,
      },
      {
        type: "source_net",
        source_net_id: "net_sig",
        name: "SIG",
      },
      {
        type: "source_trace",
        source_trace_id: "st0",
        connected_source_net_ids: ["net_sig"],
        connected_source_port_ids: [],
      },
      {
        type: "pcb_via",
        pcb_via_id: "v0",
        source_net_id: "net_sig",
        x: 0,
        y: 0,
        hole_diameter: 0.3,
        outer_diameter: 0.6,
        layers: viaLayers,
      },
      {
        type: "pcb_trace",
        pcb_trace_id: "t0",
        source_trace_id: "st0",
        route: [
          { route_type: "wire", x: -4, y: 0, width: 0.2, layer: "top" },
          { route_type: "wire", x: 0, y: 0, width: 0.2, layer: "top" },
          {
            route_type: "via",
            x: 0,
            y: 0,
            from_layer: "top",
            to_layer: toLayer,
          },
          { route_type: "wire", x: 0, y: 0, width: 0.2, layer: toLayer },
          { route_type: "wire", x: 4, y: 0, width: 0.2, layer: toLayer },
        ],
      },
    ] as unknown as CircuitJson

  const model = createGeometryModel({
    circuitJson: makeCircuit(["top", "bottom"], "inner1"),
    stackup: fourLayerStackup,
  })
  expect(model.multilayer.barrels).toHaveLength(1)
  expect(model.multilayer.audit.traces).toBe(1)

  expect(() =>
    createGeometryModel({
      circuitJson: makeCircuit(["top", "inner1"], "bottom"),
      stackup: fourLayerStackup,
    }),
  ).toThrow("without a matching physical pcb_via")
})
