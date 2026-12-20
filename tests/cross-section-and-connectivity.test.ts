import { expect, test } from "bun:test"
import { copperConnectivity } from "../lib/copper-connectivity"
import { crossSection } from "../lib/cross-section"
import type { CircuitJson, PreviewSolid } from "../lib/types"

test("crossSection ignores trailing incomplete triangles and out-of-bounds vertex indices", () => {
  const solid: PreviewSolid = {
    id: "cut_copper",
    material: "copper",
    // 3 complete vertices on x=5 plus a truncated 4th vertex missing z
    positions: [5, 0, 0, 5, 1, 0, 5, 0, 1, 5, 2],
    // Triangle 0 is valid (0,1,2); triangle 1 references truncated vertex 3; trailing index 0 is incomplete
    indices: [0, 1, 2, 0, 1, 3, 0],
  }

  const sliced = crossSection({ solids: [solid], xMm: 5 })
  expect(sliced).toHaveLength(1)
  expect(sliced[0]!.indices).toHaveLength(3)
  expect(sliced[0]!.positions).toHaveLength(9)
})

test("copperConnectivity isolates unlinked pcb_ports and handles omitted source_trace id arrays", () => {
  const circuitJson = [
    {
      type: "source_trace",
      source_trace_id: "st_1",
      connected_source_port_ids: ["sp_1"],
    },
    {
      type: "pcb_port",
      pcb_port_id: "pp_unlinked_1",
      x: 0,
      y: 0,
      layers: ["top"],
    },
    {
      type: "pcb_port",
      pcb_port_id: "pp_unlinked_2",
      x: 1,
      y: 0,
      layers: ["top"],
    },
    {
      type: "pcb_port",
      pcb_port_id: "pp_linked",
      source_port_id: "sp_1",
      x: 2,
      y: 0,
      layers: ["top"],
    },
  ] as unknown as CircuitJson

  const connectivity = copperConnectivity(circuitJson)
  const owner1 = connectivity.pcbPorts.get("pp_unlinked_1")
  const owner2 = connectivity.pcbPorts.get("pp_unlinked_2")

  expect(owner1).toBe("pp_unlinked_1")
  expect(owner2).toBe("pp_unlinked_2")
  expect(owner1).not.toBe(owner2)
  expect(connectivity.pcbPorts.get("pp_linked")).toBe("st_1")
})
