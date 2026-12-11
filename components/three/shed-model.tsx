"use client"

import { useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import {
  COLOR_HEX,
  PITCH_DEG,
  type ShedConfig,
  computeMateriales,
  getFondo,
  getFrente,
  getLateral,
  getTensores,
} from "@/lib/shed-config"

// Shared unit geometry -> every beam reuses it (scaled), keeping draw setup cheap.
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1)

// Unit cylinder for varillas (radius 0.5 = diameter 1, height 1)
const UNIT_CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 8)
// Beams logic assumes length is along the Y axis, which matches CylinderGeometry default.
// BoxGeometry(1, 1, 1) length is along Y axis too if scale is [t, len, t].
const UP = new THREE.Vector3(0, 1, 0)

type Seg = [THREE.Vector3, THREE.Vector3, number] // start, end, thickness

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

function v(x: number, y: number, z: number) {
  return new THREE.Vector3(x, y, z)
}

// Planar lattice (Warren-style) between two chord endpoints, offset along `perp`.
function lattice(
  a: THREE.Vector3,
  b: THREE.Vector3,
  perp: THREE.Vector3,
  depth: number,
  panels: number,
  chordT: number,
  webT: number,
  slantFn?: (x: number) => number
): Seg[] {
  const segs: Seg[] = []
  const half = perp.clone().multiplyScalar(depth / 2)
  const aF = a.clone().add(half)
  const aB = a.clone().sub(half)
  const bF = b.clone().add(half)
  const bB = b.clone().sub(half)

  if (slantFn) {
    bF.y = slantFn(bF.x)
    bB.y = slantFn(bB.x)
  }

  segs.push([aF, bF, chordT])
  segs.push([aB, bB, chordT])
  for (let i = 0; i < panels; i++) {
    const t0 = i / panels
    const t1 = (i + 1) / panels
    const f0 = aF.clone().lerp(bF, t0)
    const f1 = aF.clone().lerp(bF, t1)
    const k0 = aB.clone().lerp(bB, t0)
    const k1 = aB.clone().lerp(bB, t1)
    segs.push([f0, k0, webT]) // rung
    segs.push(i % 2 === 0 ? [k0, f1, webT] : [f0, k1, webT]) // diagonal
  }
  segs.push([bF, bB, chordT])
  return segs
}

// Simple planar truss between a bottom chord and a top chord line (web + diagonals).
function trussWeb(
  bottomFn: (x: number) => number,
  topFn: (x: number) => number,
  xL: number,
  xR: number,
  z: number,
  panels: number,
  webT: number,
): Seg[] {
  const segs: Seg[] = []
  for (let i = 0; i <= panels; i++) {
    const x = THREE.MathUtils.lerp(xL, xR, i / panels)
    segs.push([v(x, bottomFn(x), z), v(x, topFn(x), z), webT]) // vertical
    if (i < panels) {
      const x2 = THREE.MathUtils.lerp(xL, xR, (i + 1) / panels)
      segs.push([v(x, bottomFn(x), z), v(x2, topFn(x2), z), webT]) // diagonal
    }
  }
  return segs
}

// Warren truss web (zigzag only – no verticals)
function warrenWeb(
  bottomFn: (x: number) => number,
  topFn: (x: number) => number,
  xL: number,
  xR: number,
  z: number,
  panels: number,
  webT: number,
): Seg[] {
  const segs: Seg[] = []
  for (let i = 0; i < panels; i++) {
    const x0 = THREE.MathUtils.lerp(xL, xR, i / panels)
    const x1 = THREE.MathUtils.lerp(xL, xR, (i + 1) / panels)
    // zigzag: alternating bottom→top and top→bottom
    if (i % 2 === 0) {
      segs.push([v(x0, bottomFn(x0), z), v(x1, topFn(x1), z), webT])
    } else {
      segs.push([v(x0, topFn(x0), z), v(x1, bottomFn(x1), z), webT])
    }
  }
  return segs
}

// Slender 4-varilla column (25–30 cm section) with SIMPLE zigzag on each face.
// One diagonal per panel per face, alternating direction – NOT the massive
// crossed-diagonals pattern used in high-tension towers.
function varillaColumn(
  baseX: number, baseZ: number,
  bottomY: number, topY: number,
  size: number,          // side length of the square section (0.25 – 0.30)
  panels: number,
  chordT: number,        // Ø16 visual thickness
  webT: number           // Ø12 visual thickness
): Seg[] {
  const segs: Seg[] = []
  const h = size / 2

  // 4 corner chords (longitudinal varillas)
  const corners: [number, number][] = [
    [baseX - h, baseZ - h],
    [baseX + h, baseZ - h],
    [baseX + h, baseZ + h],
    [baseX - h, baseZ + h],
  ]
  for (const [cx, cz] of corners) {
    segs.push([v(cx, bottomY, cz), v(cx, topY, cz), chordT])
  }

  // Top and bottom rings
  for (const y of [bottomY, topY]) {
    for (let f = 0; f < 4; f++) {
      const [ax, az] = corners[f]
      const [bx, bz] = corners[(f + 1) % 4]
      segs.push([v(ax, y, az), v(bx, y, bz), webT])
    }
  }

  // Simple zigzag on each of the 4 faces (tupido cada 35 cm)
  const stepDistance = 0.35
  const span = Math.abs(topY - bottomY)
  const nPanels = Math.max(1, Math.round(span / stepDistance))
  
  for (let f = 0; f < 4; f++) {
    const [ax, az] = corners[f]
    const [bx, bz] = corners[(f + 1) % 4]
    for (let i = 0; i < nPanels; i++) {
      const y0 = THREE.MathUtils.lerp(bottomY, topY, i / nPanels)
      const y1 = THREE.MathUtils.lerp(bottomY, topY, (i + 1) / nPanels)
      if (i % 2 === 0) {
        segs.push([v(ax, y0, az), v(bx, y1, bz), webT])
      } else {
        segs.push([v(bx, y0, bz), v(ax, y1, az), webT])
      }
    }
  }
  return segs
}

// ════════════════════════════════════════════════════════════════════════════
// createBoxTruss — genera una viga reticulada TIPO CAJÓN (3D) de cordón paralelo.
//
// Recibe punto de inicio y fin, función de pendiente, alto (depth) y ancho (width).
// Genera:
//   • 4 cordones longitudinales continuos (2 sup, 2 inf)
//   • Cuadros de cierre en los extremos
//   • Celosía en zigzag real tupida (cada ~35 cm) en las caras verticales y horizontales
// ════════════════════════════════════════════════════════════════════════════
function createBoxTruss(
  startX: number,
  endX: number,
  roofFn: (x: number) => number,
  depth: number,
  width: number,
  zCenter: number,
  chordT: number,
  webT: number,
): Seg[] {
  const segs: Seg[] = []

  const topY = (x: number) => roofFn(x)
  const botY = (x: number) => roofFn(x) - depth
  
  const zF = zCenter + width / 2
  const zB = zCenter - width / 2

  // ── 1. Los 4 cordones principales de punta a punta ──
  for (const z of [zF, zB]) {
    segs.push([v(startX, topY(startX), z), v(endX, topY(endX), z), chordT]) // Superiores
    segs.push([v(startX, botY(startX), z), v(endX, botY(endX), z), chordT]) // Inferiores
  }

  // ── 2. Montantes de cierre en los extremos (cuadros) ──
  for (const x of [startX, endX]) {
    segs.push([v(x, botY(x), zF), v(x, topY(x), zF), chordT]) // Cara frontal
    segs.push([v(x, botY(x), zB), v(x, topY(x), zB), chordT]) // Cara trasera
    segs.push([v(x, topY(x), zF), v(x, topY(x), zB), chordT]) // Cara superior
    segs.push([v(x, botY(x), zF), v(x, botY(x), zB), chordT]) // Cara inferior
  }

  // ── 3. Zigzag tupido (paso fijo de ~0.35m) ──
  const span = Math.abs(endX - startX)
  const stepDistance = 0.35
  const nPanels = Math.max(1, Math.floor(span / stepDistance))
  
  for (let i = 0; i < nPanels; i++) {
    const xA = THREE.MathUtils.lerp(startX, endX, i / nPanels)
    const xB = THREE.MathUtils.lerp(startX, endX, (i + 1) / nPanels)

    if (i % 2 === 0) {
      // Diagonales caras verticales (frente y dorso)
      segs.push([v(xA, botY(xA), zF), v(xB, topY(xB), zF), webT])
      segs.push([v(xA, botY(xA), zB), v(xB, topY(xB), zB), webT])
      // Diagonales caras horizontales (arriba y abajo) para rigidez cajón
      segs.push([v(xA, topY(xA), zF), v(xB, topY(xB), zB), webT])
      segs.push([v(xA, botY(xA), zF), v(xB, botY(xB), zB), webT])
    } else {
      segs.push([v(xA, topY(xA), zF), v(xB, botY(xB), zF), webT])
      segs.push([v(xA, topY(xA), zB), v(xB, botY(xB), zB), webT])
      
      segs.push([v(xA, topY(xA), zB), v(xB, topY(xB), zF), webT])
      segs.push([v(xA, botY(xA), zB), v(xB, botY(xB), zF), webT])
    }
  }

  return segs
}

interface Built {
  slab: { w: number; l: number }
  bases: Seg[]
  columns: Seg[]
  trusses: Seg[]
  roof: Seg[] // purlins + bracing that reveal with roof
  tensores: Seg[] // cruces de San Andrés (opcionales)
  panels: { pos: [number, number, number]; rot: [number, number, number]; w: number; l: number }[]
  walls: { pos: [number, number, number]; rot: [number, number, number]; shape: THREE.Shape }[]
  muros: {
    pos: [number, number, number]
    rot: [number, number, number]
    shape: THREE.Shape
    depth: number
  }[]
  flanges: { pos: [number, number, number]; w: number; h: number; d: number }[]
  flashings: { pos: [number, number, number]; rotZ: number; h: number }[]
  doors?: { pos: [number, number, number]; rot: [number, number, number] }[]
}

function useBuilt(config: ShedConfig): Built {
  return useMemo(() => {
    const { width: W, length: L, height: H, type } = config
    const pitch = (PITCH_DEG * Math.PI) / 180
    const { frames } = computeMateriales(config)

    const halfW = W / 2
    const halfL = L / 2

    // Frame positions along length
    const framesZ: number[] = []
    for (let i = 0; i < frames; i++) framesZ.push(THREE.MathUtils.lerp(-halfL, halfL, i / (frames - 1)))

    const isVarillas = type === "gable_varillas" || type === "shed_varillas"
    const lateralIzquierdo = getLateral(config, "izquierdo")
    const lateralDerecho = getLateral(config, "derecho")
    const frente = getFrente(config)
    const fondo = getFondo(config)

    // ── Varillas: espesores visibles que representan Ø16 y Ø12 ──
    // Varillas redondas: cordones exteriores Ø16 y diagonales interiores Ø12
    const varChordT = 0.030   // cordón Ø16 (30mm visual)
    const varWebT   = 0.022   // diagonal Ø12 (22mm visual)
    const colSection = 0.30   // sección cuadrada de columna (30 cm)
    const varTrussH  = 0.30   // sección cuadrada de viga cajón (30 cm)

    const colDepth = isVarillas ? colSection : 0.5
    const chordT = isVarillas ? varChordT : 0.13
    const webT = isVarillas ? varWebT : 0.07
    const colPanels = clamp(Math.round(H / 0.8), 4, 12)
    const trussPanels = clamp(Math.round(W / 1.6), 5, 40)

    const outX = halfW + colDepth / 2
    const trussDepth = 0.8
    const slope = Math.tan(pitch)
    const shedSlope = Math.tan((8 * Math.PI) / 180)

    // topFn = línea de techo (cordón superior de la viga reticulada)
    const topFn = (x: number) => {
      if (type === "gable" || type === "gable_portico" || type === "gable_varillas") return H + slope * (outX - Math.abs(x))
      return H + shedSlope * (x + outX)
    }
    // bottomFn = cordón inferior de la viga reticulada
    const bottomFn = (x: number) => {
      if (type === "gable_portico") return topFn(x) - (trussDepth / Math.cos(pitch))
      if (type === "gable_varillas" || type === "shed_varillas") return topFn(x) - varTrussH
      return H
    }

    // Altura tope de las columnas (cordón inferior del reticulado en cada alero)
    const eaveL = bottomFn(-halfW)
    const eaveR = bottomFn(halfW)
    const outL = halfL + chordT / 2

    const bases: Seg[] = []
    const columns: Seg[] = []
    const trusses: Seg[] = []
    const roof: Seg[] = []
    const tensores: Seg[] = []
    const flanges: Built["flanges"] = []
    const flashings: Built["flashings"] = []

    // Columns + bases
    for (const z of framesZ) {
      const sides: [number, number][] = [
        [-halfW, eaveL],
        [halfW, eaveR],
      ]
      if (type === "shed" && config.centralColumns) {
        sides.push([0, bottomFn(0)])
      }
      for (const [x, top] of sides) {
        // Muro existente: ese lateral apoya sobre mampostería, sin columnas ni bases.
        if (x < 0 && lateralIzquierdo === "muro") continue
        if (x > 0 && lateralDerecho === "muro") continue

        let slantFn: ((x: number) => number) | undefined
        if (type === "gable_portico") {
          slantFn = bottomFn
        }
        
        if (isVarillas) {
          // Columns go up to the BOTTOM chord of the truss at the eave position.
          // The truss beam (with its full depth) sits on top.
          const colTopY = bottomFn(x)
          columns.push(...varillaColumn(x, z, 0.3, colTopY, colSection, colPanels, varChordT, varWebT))
          
          // Capitel (placa de asiento) en el tope de la columna para apoyar la viga
          flanges.push({ 
            pos: [x, colTopY, z], 
            w: colSection + 0.05, 
            h: 0.04, 
            d: colSection + 0.05 
          })
        } else {
          // perp = X axis -> lattice face (celosía) sits in the X-Y plane so the wide,
          // diagonal-braced face points toward a front-facing camera (columns rotated 90° on their vertical axis).
          columns.push(...lattice(v(x, 0.3, z), v(x, top, z), v(1, 0, 0), colDepth, colPanels, chordT, webT, slantFn))
        }
        // base plate as 4 short stubs forming a box footprint
        const bpSize = isVarillas ? 0.22 : 0.35
        const bpT = isVarillas ? 0.18 : 0.28
        bases.push([v(x - bpSize, 0.14, z - bpSize), v(x + bpSize, 0.14, z - bpSize), bpT])
        bases.push([v(x - bpSize, 0.14, z + bpSize), v(x + bpSize, 0.14, z + bpSize), bpT])
      }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // TRUSSES (cabreadas) — un pórtico transversal completo por cada frame
    // ═══════════════════════════════════════════════════════════════════════
    for (const z of framesZ) {
      if (type === "gable_varillas") {
        // ══ 2 AGUAS – VARILLA Ø16/12 (VIGA CAJÓN) ══
        // Dos vigas reticuladas cajón inclinadas, de columna izq a cumbrera
        // y de cumbrera a columna der.

        // Ala izquierda: columna izq (−outX) → cumbrera (0)
        trusses.push(...createBoxTruss(-outX, 0, topFn, varTrussH, varTrussH, z, varChordT, varWebT))
        // Ala derecha: cumbrera (0) → columna der (outX)
        trusses.push(...createBoxTruss(0, outX, topFn, varTrussH, varTrussH, z, varChordT, varWebT))

        // ── Viga de refuerzo horizontal inferior (Puente reticulado) ──
        // Abarca aprox el 40% del ancho total (es decir, tieX es 40% de outX)
        const tieX = outX * 0.40
        if (tieX > 0) {
          const tieY = bottomFn(tieX) // La cara superior del puente toca el cordón inferior de las cabreadas
          const tieBotY = tieY - varTrussH
          
          // La intersección exacta del cordón inferior horizontal con el inclinado (corte a inglete)
          const tieBotX = tieX + varTrussH / slope
          
          const zF = z + varTrussH / 2
          const zB = z - varTrussH / 2

          // 1. Cordones horizontales del puente
          // Superior (llega hasta tieX)
          trusses.push([v(-tieX, tieY, zF), v(tieX, tieY, zF), varChordT])
          trusses.push([v(-tieX, tieY, zB), v(tieX, tieY, zB), varChordT])
          // Inferior (se extiende hasta tieBotX para fundirse con la cabreada)
          trusses.push([v(-tieBotX, tieBotY, zF), v(tieBotX, tieBotY, zF), varChordT])
          trusses.push([v(-tieBotX, tieBotY, zB), v(tieBotX, tieBotY, zB), varChordT])

          // 2. Montantes de cierre PERPENDICULARES a la cabreada inclinada
          // Desde el vértice superior del puente (tieX, tieY) trazamos una perpendicular
          // hacia el cordón inferior del puente. Esto evita que quede una caja cuadrada colgando.
          const dx = varTrussH * slope
          const perpBotX = tieX - dx
          
          for (const sign of [-1, 1]) {
            const sideTieX = tieX * sign
            const sidePerpBotX = perpBotX * sign
            
            // Montantes perpendiculares (frente y dorso del cajón)
            trusses.push([v(sideTieX, tieY, zF), v(sidePerpBotX, tieBotY, zF), varChordT])
            trusses.push([v(sideTieX, tieY, zB), v(sidePerpBotX, tieBotY, zB), varChordT])
          }

          // 3. Arriostramientos horizontales (superior e inferior del puente)
          trusses.push([v(-tieX, tieY, zF), v(0, tieY, zB), varWebT])
          trusses.push([v(0, tieY, zB), v(tieX, tieY, zF), varWebT])
          trusses.push([v(-tieX, tieY, zB), v(0, tieY, zF), varWebT])
          trusses.push([v(0, tieY, zF), v(tieX, tieY, zB), varWebT])

          trusses.push([v(-tieBotX, tieBotY, zF), v(0, tieBotY, zB), varWebT])
          trusses.push([v(0, tieBotY, zB), v(tieBotX, tieBotY, zF), varWebT])
          trusses.push([v(-tieBotX, tieBotY, zB), v(0, tieBotY, zF), varWebT])
          trusses.push([v(0, tieBotY, zF), v(tieBotX, tieBotY, zB), varWebT])

          // 4. Celosía en zigzag de las caras verticales del puente
          // Hacemos el zigzag continuo entre los montantes perpendiculares
          const bridgeSpan = perpBotX * 2
          const nPanels = Math.max(2, Math.round(bridgeSpan / 0.35))
          for (let i = 0; i < nPanels; i++) {
            const bx0 = THREE.MathUtils.lerp(-perpBotX, perpBotX, i / nPanels)
            const bx1 = THREE.MathUtils.lerp(-perpBotX, perpBotX, (i + 1) / nPanels)
            const tx0 = THREE.MathUtils.lerp(-tieX, tieX, i / nPanels)
            const tx1 = THREE.MathUtils.lerp(-tieX, tieX, (i + 1) / nPanels)
            
            if (i % 2 === 0) {
              trusses.push([v(bx0, tieBotY, zF), v(tx1, tieY, zF), varWebT])
              trusses.push([v(bx0, tieBotY, zB), v(tx1, tieY, zB), varWebT])
            } else {
              trusses.push([v(tx0, tieY, zF), v(bx1, tieBotY, zF), varWebT])
              trusses.push([v(tx0, tieY, zB), v(bx1, tieBotY, zB), varWebT])
            }
          }

          // 5. Montante central
          // Baja desde bottomFn(0) (el vértice inferior de la cabreada principal) hasta el puente.
          trusses.push([v(0, bottomFn(0), zF), v(0, tieY, zF), varChordT])
          trusses.push([v(0, bottomFn(0), zB), v(0, tieY, zB), varChordT])
          
          // Cruz de arriostramiento en el montante para trabar el conjunto en 3D
          trusses.push([v(0, bottomFn(0), zF), v(0, tieY, zB), varWebT])
          trusses.push([v(0, bottomFn(0), zB), v(0, tieY, zF), varWebT])
        }

        // Jabalcones (ménsulas a ~45° de columna a viga cajón)
        const braceDrop = 0.8
        for (const side of [-1, 1]) {
          const colX = side * halfW
          const startX = colX - side * (colSection / 2) // Arranca desde la cara interior de la columna
          const startY = bottomFn(colX) - braceDrop     // a ~0.8 m por debajo del capitel
          
          const endX = startX - side * braceDrop        // 45 grados: dx = dy = 0.8
          const endY = bottomFn(endX)                   // Remata firme en el cordón inferior de la cabreada
          
          const zF = z + varTrussH / 2
          const zB = z - varTrussH / 2
          
          // Jabalcón frontal y trasero
          trusses.push([v(startX, startY, zF), v(endX, endY, zF), varChordT])
          trusses.push([v(startX, startY, zB), v(endX, endY, zB), varChordT])
        }

      } else if (type === "shed_varillas") {
        // ══ 1 AGUA – VARILLA Ø16/12 (VIGA CAJÓN) ══
        trusses.push(...createBoxTruss(-outX, outX, topFn, varTrussH, varTrussH, z, varChordT, varWebT))

        // Jabalcones en ambas columnas
        const braceDrop = 0.8
        for (const colX of [-halfW, halfW]) {
          const side = colX < 0 ? -1 : 1
          const startX = colX - side * (colSection / 2)
          const startY = bottomFn(colX) - braceDrop
          const endX = startX - side * braceDrop
          const endY = bottomFn(endX)
          
          const zF = z + varTrussH / 2
          const zB = z - varTrussH / 2
          
          trusses.push([v(startX, startY, zF), v(endX, endY, zF), varChordT])
          trusses.push([v(startX, startY, zB), v(endX, endY, zB), varChordT])
        }

      } else if (type === "gable_portico") {
        trusses.push([v(-outX, bottomFn(-outX), z), v(0, bottomFn(0), z), chordT])
        trusses.push([v(0, bottomFn(0), z), v(outX, bottomFn(outX), z), chordT])
        trusses.push([v(-outX, topFn(-outX), z), v(0, topFn(0), z), chordT])
        trusses.push([v(0, topFn(0), z), v(outX, topFn(outX), z), chordT])
        trusses.push([v(0, bottomFn(0), z), v(0, topFn(0), z), chordT])
        const fH = (topFn(0) - bottomFn(0)) + 0.05
        const fY = (topFn(0) + bottomFn(0)) / 2
        flanges.push({ pos: [0, fY, z], w: 0.04, h: fH, d: chordT + 0.08 })
        const halfPanels = Math.max(3, Math.floor(trussPanels / 2))
        trusses.push(...trussWeb(bottomFn, topFn, 0, -outX, z, halfPanels, webT))
        trusses.push(...trussWeb(bottomFn, topFn, 0, outX, z, halfPanels, webT))
      } else {
        // gable o shed clásico (perfil C)
        trusses.push([v(-outX, H, z), v(outX, H, z), chordT])
        if (type === "gable") {
          trusses.push([v(-outX, H, z), v(0, topFn(0), z), chordT])
          trusses.push([v(0, topFn(0), z), v(outX, H, z), chordT])
        } else {
          trusses.push([v(-outX, topFn(-outX), z), v(outX, topFn(outX), z), chordT])
        }
        trusses.push(...trussWeb(bottomFn, topFn, -outX, outX, z, trussPanels, webT))
      }
    }

    // Purlins (correas) running lengthwise along the roof slope
    const purlinT = 0.09
    const makePurlinRun = (xStart: number, xEnd: number) => {
      const slope = Math.hypot(xEnd - xStart, topFn(xEnd) - topFn(xStart))
      const n = clamp(Math.round(slope / 1.6), 3, 40)
      for (let i = 0; i <= n; i++) {
        const x = THREE.MathUtils.lerp(xStart, xEnd, i / n)
        const y = topFn(x) + 0.12
        roof.push([v(x, y, -outL), v(x, y, outL), purlinT])
        
        // Soquetes / soportes para correas sobre la cabreada
        if (type === "gable_portico" || type === "gable_varillas" || type === "shed_varillas") {
          for (const z of framesZ) {
            if (isVarillas) {
              const hSize = varTrussH / 2
              trusses.push([v(x, topFn(x), z + hSize), v(x, topFn(x) + 0.08, z + hSize), webT])
              trusses.push([v(x, topFn(x), z - hSize), v(x, topFn(x) + 0.08, z - hSize), webT])
            } else {
              trusses.push([v(x, topFn(x), z), v(x, topFn(x) + 0.08, z), webT])
            }
          }
        }
      }
    }
    if (type === "gable" || type === "gable_portico" || type === "gable_varillas") {
      makePurlinRun(-outX, 0)
      makePurlinRun(0, outX)
    } else {
      makePurlinRun(-outX, outX)
    }

    // Longitudinal eave beams + side cross bracing (reveal with roof stage)
    roof.push([v(-outX, topFn(-outX) - 0.15, -outL), v(-outX, topFn(-outX) - 0.15, outL), chordT])
    roof.push([v(outX, topFn(outX) - 0.15, -outL), v(outX, topFn(outX) - 0.15, outL), chordT])
    // cross bracing on side walls (first bay each side)
    const hasLeftWall = lateralIzquierdo === "chapa"
    const hasRightWall = lateralDerecho === "chapa"
    const hasFrontWall = frente === "chapa"
    const hasBackWall = fondo === "chapa"

    // Cruces de San Andrés en los laterales (tensores opcionales).
    // Se arman en el primer módulo de cada lateral metálico.
    if (framesZ.length >= 2 && getTensores(config)) {
      const z0 = framesZ[0]
      const z1 = framesZ[1]
      // Move to inner flange if walls are present so they don't clip through the exterior cladding
      const bracingLeftX = hasLeftWall ? -halfW + colDepth/2 : -halfW
      const bracingRightX = hasRightWall ? halfW - colDepth/2 : halfW
      const tensorT = 0.035

      // Sobre un muro existente no hace falta arriostramiento lateral metálico.
      if (lateralIzquierdo !== "muro") {
        tensores.push([v(bracingLeftX, 0.5, z0), v(bracingLeftX, eaveL, z1), tensorT])
        tensores.push([v(bracingLeftX, eaveL, z0), v(bracingLeftX, 0.5, z1), tensorT])
      }
      if (lateralDerecho !== "muro") {
        tensores.push([v(bracingRightX, 0.5, z0), v(bracingRightX, eaveR, z1), tensorT])
        tensores.push([v(bracingRightX, eaveR, z0), v(bracingRightX, 0.5, z1), tensorT])
      }
    }

    // Dimensiones estructurales máximas para posicionar los cerramientos 100% por fuera
    const isVarillasType = type === "gable_varillas" || type === "shed_varillas"
    const maxFrameZ = halfL + (isVarillasType ? (varTrussH / 2 + varChordT) : (chordT / 2 + 0.08))

    // Offset exterior limpio para que columnas, cabreadas y celosías nunca atraviesen las chapas
    const wallOffset = 0.16
    const wallThickness = 0.05
    const cornerOverlap = 0.06
    const wallVerticalOverlap = 0.12
    const wallX = outX + wallOffset
    const wallZ = Math.max(outL + wallOffset, maxFrameZ + 0.08)

    // Aleros de cubierta: el techo vuela naturalmente sobre los cerramientos
    const roofOverhang = 0.16
    const roofX = wallX + roofOverhang
    const roofL = wallZ + roofOverhang

    // Roof sheeting panels
    const roofOffset = 0.18
    const panels: Built["panels"] = []
    if (type === "gable" || type === "gable_portico" || type === "gable_varillas") {
      const slopeLen = roofX / Math.cos(pitch)
      const centerHeight = topFn(roofX / 2)
      panels.push({
        pos: [-roofX / 2, centerHeight + roofOffset, 0],
        rot: [0, 0, pitch],
        w: slopeLen,
        l: 2 * roofL,
      })
      panels.push({
        pos: [roofX / 2, centerHeight + roofOffset, 0],
        rot: [0, 0, -pitch],
        w: slopeLen,
        l: 2 * roofL,
      })
    } else {
      const slopeLen = (2 * roofX) / Math.cos(shedSlope)
      const centerHeight = topFn(0)
      panels.push({
        pos: [0, centerHeight + roofOffset, 0],
        rot: [0, 0, shedSlope],
        w: slopeLen,
        l: 2 * roofL,
      })
    }

    const walls: Built["walls"] = []
    const muros: Built["muros"] = []
    const muroThickness = isVarillas ? colSection : 0.4
    const muroLargo = 2 * wallZ + wallThickness * 2

    const makeRect = (w: number, h: number) => {
      const shape = new THREE.Shape()
      shape.moveTo(-w / 2, 0)
      shape.lineTo(w / 2, 0)
      shape.lineTo(w / 2, h + wallVerticalOverlap)
      shape.lineTo(-w / 2, h + wallVerticalOverlap)
      shape.closePath()
      return shape
    }

    const makeWallShape = (xStart: number, xEnd: number) => {
      const shape = new THREE.Shape()
      // Extend X slightly to seal corners
      shape.moveTo(xStart - cornerOverlap, 0)
      shape.lineTo(xEnd + cornerOverlap, 0)
      const segments = 24
      for (let i = 0; i <= segments; i++) {
        const u = 1 - (i / segments)
        const x = THREE.MathUtils.lerp(xStart - cornerOverlap, xEnd + cornerOverlap, u)
        shape.lineTo(x, Math.max(H, topFn(x)) + wallVerticalOverlap)
      }
      shape.closePath()
      return shape
    }

    const leftWallH = Math.max(H, topFn(-outX))
    const rightWallH = type === "shed" || type === "shed_varillas" ? topFn(outX) : Math.max(H, topFn(outX))

    if (hasLeftWall) {
      walls.push({ pos: [-wallX, 0, 0], rot: [0, -Math.PI / 2, 0], shape: makeRect(2 * wallZ + cornerOverlap * 2 + wallThickness * 2, leftWallH) })
    }
    if (hasRightWall) {
      walls.push({ pos: [wallX, 0, 0], rot: [0, Math.PI / 2, 0], shape: makeRect(2 * wallZ + cornerOverlap * 2 + wallThickness * 2, rightWallH) })
    }
    
    const gateW = Math.min(6, W * 0.4)
    const gateH = clamp(H * 0.8, 3, 5)
    
    // Top header panel over the gate (shared for both front and back)
    const headerShape = new THREE.Shape()
    headerShape.moveTo(-gateW / 2, gateH)
    headerShape.lineTo(gateW / 2, gateH)
    const segments = 12
    for (let i = 0; i <= segments; i++) {
      const u = 1 - (i / segments)
      const x = THREE.MathUtils.lerp(-gateW / 2, gateW / 2, u)
      headerShape.lineTo(x, Math.max(H, topFn(x)) + wallVerticalOverlap)
    }
    headerShape.closePath()

    const makeMuroRect = (w: number, h: number) => {
      const shape = new THREE.Shape()
      shape.moveTo(-w / 2, 0)
      shape.lineTo(w / 2, 0)
      shape.lineTo(w / 2, h)
      shape.lineTo(-w / 2, h)
      shape.closePath()
      return shape
    }

    // Igual que el cerramiento de chapa pero sin el solape superior: el muro
    // existente llega justo hasta la cara inferior del techo.
    const makeMuroWallShape = (xStart: number, xEnd: number) => {
      const shape = new THREE.Shape()
      shape.moveTo(xStart, 0)
      shape.lineTo(xEnd, 0)
      const segments = 24
      for (let i = 0; i <= segments; i++) {
        const u = 1 - (i / segments)
        const x = THREE.MathUtils.lerp(xStart, xEnd, u)
        shape.lineTo(x, Math.max(H, topFn(x)))
      }
      shape.closePath()
      return shape
    }

    const makeMuroHeaderShape = () => {
      const shape = new THREE.Shape()
      shape.moveTo(-gateW / 2, gateH)
      shape.lineTo(gateW / 2, gateH)
      const segments = 12
      for (let i = 0; i <= segments; i++) {
        const u = 1 - (i / segments)
        const x = THREE.MathUtils.lerp(-gateW / 2, gateW / 2, u)
        shape.lineTo(x, Math.max(H, topFn(x)))
      }
      shape.closePath()
      return shape
    }

    // Muros existentes de mampostería: reemplazan a las columnas y llegan
    // hasta la altura libre donde apoyan las cabreadas.
    if (lateralIzquierdo === "muro") {
      muros.push({
        pos: [-halfW + muroThickness / 2, 0, 0],
        rot: [0, -Math.PI / 2, 0],
        shape: makeMuroRect(muroLargo, eaveL),
        depth: muroThickness,
      })
    }
    if (lateralDerecho === "muro") {
      muros.push({
        pos: [halfW - muroThickness / 2, 0, 0],
        rot: [0, Math.PI / 2, 0],
        shape: makeMuroRect(muroLargo, eaveR),
        depth: muroThickness,
      })
    }
    if (frente === "muro") {
      const z = wallZ - muroThickness / 2
      if (config.gate) {
        muros.push({ pos: [0, 0, z], rot: [0, 0, 0], shape: makeMuroWallShape(-wallX, -gateW / 2), depth: muroThickness })
        muros.push({ pos: [0, 0, z], rot: [0, 0, 0], shape: makeMuroWallShape(gateW / 2, wallX), depth: muroThickness })
        muros.push({ pos: [0, 0, z], rot: [0, 0, 0], shape: makeMuroHeaderShape(), depth: muroThickness })
      } else {
        muros.push({ pos: [0, 0, z], rot: [0, 0, 0], shape: makeMuroWallShape(-wallX, wallX), depth: muroThickness })
      }
    }
    if (fondo === "muro") {
      const z = -wallZ - muroThickness / 2
      if (config.gateBack) {
        muros.push({ pos: [0, 0, z], rot: [0, 0, 0], shape: makeMuroWallShape(-wallX, -gateW / 2), depth: muroThickness })
        muros.push({ pos: [0, 0, z], rot: [0, 0, 0], shape: makeMuroWallShape(gateW / 2, wallX), depth: muroThickness })
        muros.push({ pos: [0, 0, z], rot: [0, 0, 0], shape: makeMuroHeaderShape(), depth: muroThickness })
      } else {
        muros.push({ pos: [0, 0, z], rot: [0, 0, 0], shape: makeMuroWallShape(-wallX, wallX), depth: muroThickness })
      }
    }

    if (hasFrontWall) {
      if (config.gate) {
        walls.push({ pos: [0, 0, wallZ], rot: [0, 0, 0], shape: makeWallShape(-wallX, -gateW / 2) })
        walls.push({ pos: [0, 0, wallZ], rot: [0, 0, 0], shape: makeWallShape(gateW / 2, wallX) })
        walls.push({ pos: [0, 0, wallZ], rot: [0, 0, 0], shape: headerShape })
      } else {
        walls.push({ pos: [0, 0, wallZ], rot: [0, 0, 0], shape: makeWallShape(-wallX, wallX) })
      }
    } else if (config.gate && frente !== "muro") {
      // Front Gate Side panels + Header
      walls.push({ pos: [0, 0, wallZ], rot: [0, 0, 0], shape: makeWallShape(-wallX, -gateW / 2) })
      walls.push({ pos: [0, 0, wallZ], rot: [0, 0, 0], shape: makeWallShape(gateW / 2, wallX) })
      walls.push({ pos: [0, 0, wallZ], rot: [0, 0, 0], shape: headerShape })
    }
    
    if (hasBackWall) {
      if (config.gateBack) {
        walls.push({ pos: [0, 0, -wallZ - wallThickness], rot: [0, 0, 0], shape: makeWallShape(-wallX, -gateW / 2) })
        walls.push({ pos: [0, 0, -wallZ - wallThickness], rot: [0, 0, 0], shape: makeWallShape(gateW / 2, wallX) })
        walls.push({ pos: [0, 0, -wallZ - wallThickness], rot: [0, 0, 0], shape: headerShape })
      } else {
        walls.push({ pos: [0, 0, -wallZ - wallThickness], rot: [0, 0, 0], shape: makeWallShape(-wallX, wallX) })
      }
    } else if (config.gateBack && fondo !== "muro") {
      // Back Gate Side panels + Header
      walls.push({ pos: [0, 0, -wallZ - wallThickness], rot: [0, 0, 0], shape: makeWallShape(-wallX, -gateW / 2) })
      walls.push({ pos: [0, 0, -wallZ - wallThickness], rot: [0, 0, 0], shape: makeWallShape(gateW / 2, wallX) })
      walls.push({ pos: [0, 0, -wallZ - wallThickness], rot: [0, 0, 0], shape: headerShape })
    }

    if (hasLeftWall || hasRightWall || hasFrontWall || hasBackWall || config.gate || config.gateBack) {
      flashings.push({ pos: [-wallX, 0, wallZ], rotZ: 0, h: leftWallH + wallVerticalOverlap })
      flashings.push({ pos: [-wallX, 0, -wallZ - wallThickness], rotZ: -Math.PI / 2, h: leftWallH + wallVerticalOverlap })
      flashings.push({ pos: [wallX, 0, -wallZ - wallThickness], rotZ: Math.PI, h: rightWallH + wallVerticalOverlap })
      flashings.push({ pos: [wallX, 0, wallZ], rotZ: Math.PI / 2, h: rightWallH + wallVerticalOverlap })
    }

    const doors: Built["doors"] = []
    const numDoors = Math.max(0, Number(config.doorsCount ?? config.puertasPeatonales ?? config.doors ?? 0))
    if (!isNaN(numDoors) && numDoors > 0) {
      const cnt = Math.min(4, Math.floor(numDoors))
      for (let i = 0; i < cnt; i++) {
        if (i === 0) {
          const posX = Math.min(wallX - 1.2, W * 0.35)
          doors.push({ pos: [posX, 0, wallZ + wallThickness + 0.02], rot: [0, 0, 0] })
        } else if (i === 1) {
          // No hay puerta sobre un lateral de muro existente.
          if (lateralIzquierdo !== "muro") {
            doors.push({ pos: [-wallX - wallThickness - 0.02, 0, wallZ - 2.5], rot: [0, -Math.PI / 2, 0] })
          }
        } else if (i === 2) {
          if (lateralDerecho !== "muro") {
            doors.push({ pos: [wallX + wallThickness + 0.02, 0, wallZ - 2.5], rot: [0, Math.PI / 2, 0] })
          }
        } else if (i === 3) {
          const posX = Math.max(-wallX + 1.2, -W * 0.35)
          doors.push({ pos: [posX, 0, -wallZ - wallThickness - 0.02], rot: [0, Math.PI, 0] })
        }
      }
    }

    return { slab: { w: W, l: L }, bases, columns, trusses, roof, tensores, panels, walls, muros, flanges, flashings, doors }
  }, [config])
}

function Beams({ segs, material, isRound = false }: { segs: Seg[]; material: THREE.Material; isRound?: boolean }) {
  const geo = isRound ? UNIT_CYLINDER : UNIT_BOX
  return (
    <>
      {segs.map(([a, b, t], i) => {
        const dir = b.clone().sub(a)
        const len = dir.length()
        if (len === 0) return null
        const mid = a.clone().add(b).multiplyScalar(0.5)
        const quat = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize())
        return (
          <mesh
            key={i}
            geometry={geo}
            material={material}
            position={mid}
            quaternion={quat}
            scale={[t, len, t]}
            castShadow
          />
        )
      })}
    </>
  )
}

interface ShedModelProps {
  config: ShedConfig
  animated?: boolean
  showSlab?: boolean
  onCycle?: () => void
  /** Etapa de montaje visible (0 = completo, 1-6 = paso a paso). */
  etapaMontaje?: number
}

export function ShedModel({ config, animated = false, showSlab = true, onCycle, etapaMontaje = 0 }: ShedModelProps) {
  console.log("[DEBUG 3D] doorsCount recibido:", config.doorsCount ?? config.puertasPeatonales ?? 0)
  // En modo secuencia (etapaMontaje > 0) la animación automática queda inhibida.
  const enSecuencia = etapaMontaje > 0
  const built = useBuilt(config)

  // One steel material per reveal group (so opacity animates independently).
  const mats = useMemo(() => {
    const make = () =>
      new THREE.MeshStandardMaterial({
        color: "#111111",
        metalness: 0.4,
        roughness: 0.3,
        transparent: animated,
        opacity: animated ? 0 : 1,
      })
    const makeMuro = () => {
      // Textura de mampostería: ruido muy leve + juntas horizontales. Las UV
      // de ExtrudeGeometry están en metros, así que una repetición por metro
      // deja una junta cada 25 cm sin generar geometría extra.
      const canvas = document.createElement("canvas")
      canvas.width = 256
      canvas.height = 256
      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.fillStyle = "#8f8d86"
        ctx.fillRect(0, 0, 256, 256)

        for (let i = 0; i < 700; i++) {
          const x = Math.random() * 256
          const y = Math.random() * 256
          ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)"
          ctx.fillRect(x, y, 2, 2)
        }

        ctx.strokeStyle = "rgba(58,56,52,0.35)"
        ctx.lineWidth = 3
        for (let y = 0; y <= 256; y += 64) {
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.lineTo(256, y)
          ctx.stroke()
        }

        ctx.strokeStyle = "rgba(255,255,255,0.08)"
        ctx.lineWidth = 1
        for (let y = 2; y <= 256; y += 64) {
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.lineTo(256, y)
          ctx.stroke()
        }
      }

      const texture = new THREE.CanvasTexture(canvas)
      texture.wrapS = THREE.RepeatWrapping
      texture.wrapT = THREE.RepeatWrapping
      texture.repeat.set(1, 1)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.needsUpdate = true

      return new THREE.MeshStandardMaterial({
        map: texture,
        color: "#ffffff",
        metalness: 0.02,
        roughness: 0.95,
        transparent: animated,
        opacity: animated ? 0 : 1,
      })
    }
    return { bases: make(), columns: make(), trusses: make(), purlins: make(), tensores: make(), muro: makeMuro() }
  }, [animated])

  const { roofMat, wallMat } = useMemo(() => {
    // Canvas texture for ROOF (Horizontal channels, varying along V)
    const canvasR = document.createElement("canvas")
    canvasR.width = 256
    canvasR.height = 256
    const ctxR = canvasR.getContext("2d")

    // Canvas texture for WALLS (Vertical channels, varying along U)
    const canvasW = document.createElement("canvas")
    canvasW.width = 256
    canvasW.height = 256
    const ctxW = canvasW.getContext("2d")

    if (ctxR && ctxW) {
      const isSinusoidalR = config.sheet === "sinusoidal"
      
      const effectiveWallSheet = config.wallSheet === "same" ? config.sheet : config.wallSheet
      const isSinusoidalW = effectiveWallSheet === "sinusoidal"

      const drawTexture = (ctx: CanvasRenderingContext2D, isWall: boolean, isSinusoidal: boolean) => {
        const grad = isWall 
          ? ctx.createLinearGradient(0, 0, 256, 0) // Vary on X (U) for walls -> vertical channels
          : ctx.createLinearGradient(0, 0, 0, 256) // Vary on Y (V) for roof -> horizontal channels

        if (isSinusoidal) {
          // Smooth sine wave gradient
          grad.addColorStop(0, "#ffffff")
          grad.addColorStop(0.25, "#666666")
          grad.addColorStop(0.5, "#222222")
          grad.addColorStop(0.75, "#666666")
          grad.addColorStop(1, "#ffffff")
        } else {
          // Trapezoidal T-110 gradient (Sharp flat crests and valleys)
          grad.addColorStop(0, "#ffffff") // Crest flat
          grad.addColorStop(0.2, "#ffffff") // Crest edge
          grad.addColorStop(0.3, "#111111") // Drop to valley
          grad.addColorStop(0.7, "#111111") // Valley flat
          grad.addColorStop(0.8, "#ffffff") // Rise to crest
          grad.addColorStop(1, "#ffffff") // Crest flat
        }
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, 256, 256)
      }

      drawTexture(ctxR, false, isSinusoidalR)
      drawTexture(ctxW, true, isSinusoidalW)
    }

    const bumpMapR = new THREE.CanvasTexture(canvasR)
    bumpMapR.wrapS = THREE.RepeatWrapping
    bumpMapR.wrapT = THREE.RepeatWrapping
    // Roof uses BoxGeometry (maps 0..1 across face). 1 repetition per 1 meter of length.
    bumpMapR.repeat.set(1, config.length)
    bumpMapR.needsUpdate = true

    const bumpMapW = new THREE.CanvasTexture(canvasW)
    bumpMapW.wrapS = THREE.RepeatWrapping
    bumpMapW.wrapT = THREE.RepeatWrapping
    // Walls use ShapeGeometry (maps 1 unit = 1 meter naturally via world coords).
    // repeat=1 means 1 repetition every 1 meter!
    bumpMapW.repeat.set(1, 1)
    bumpMapW.needsUpdate = true

    const activeColor = config.colorChapa ?? config.color ?? "cincalum"
    const isCincalum = activeColor === "cincalum"
    const finalColor = isCincalum ? "#A8B2B9" : "#222222"
    const metalness = isCincalum ? 0.75 : 0.1
    const roughness = isCincalum ? 0.35 : 0.8

    // EXTREME bumpScale so ridges catch heavy shadow and light
    const bumpScale = 3.0

    const rMat = new THREE.MeshStandardMaterial({
      color: finalColor,
      metalness,
      roughness,
      bumpMap: bumpMapR,
      bumpScale,
      side: THREE.DoubleSide,
      shadowSide: THREE.DoubleSide,
      transparent: false,
      opacity: 1.0,
      depthTest: true,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    rMat.needsUpdate = true

    const wMat = new THREE.MeshStandardMaterial({
      color: finalColor,
      metalness,
      roughness,
      bumpMap: bumpMapW,
      bumpScale,
      side: THREE.DoubleSide,
      shadowSide: THREE.DoubleSide,
      transparent: false,
      opacity: 1.0,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    wMat.needsUpdate = true

    return { roofMat: rMat, wallMat: wMat }
  }, [config.color, config.colorChapa, config.length, config.sheet, config.wallSheet])

  const flashShape = useMemo(() => {
    const s = new THREE.Shape()
    const leg = 0.20 // 20cm flashings
    const t = 0.015 // visual thickness
    s.moveTo(0, 0)
    s.lineTo(leg, 0)
    s.lineTo(leg, t)
    s.lineTo(t, t)
    s.lineTo(t, leg)
    s.lineTo(0, leg)
    s.closePath()
    return s
  }, [])

  const gBases = useRef<THREE.Group>(null)
  const gColumns = useRef<THREE.Group>(null)
  const gMuros = useRef<THREE.Group>(null)
  const gTrusses = useRef<THREE.Group>(null)
  const gTensores = useRef<THREE.Group>(null)
  const gPurlins = useRef<THREE.Group>(null)
  const gCovering = useRef<THREE.Group>(null)
  const tRef = useRef(0)

  useFrame((_, delta) => {
    if (!animated || enSecuencia) return

    const prevT = tRef.current
    tRef.current += delta
    const cycle = 12 // 12 seconds per full loop

    // Check if we crossed a cycle boundary
    if (Math.floor(prevT / cycle) !== Math.floor(tRef.current / cycle)) {
      if (onCycle) onCycle()
    }

    const p = (tRef.current % cycle) / cycle
    
    let phase = 0
    if (p < 0.25) {
      phase = p / 0.25 // Assemble
    } else if (p < 0.75) {
      phase = 1 // Hold
    } else {
      phase = (1.0 - p) / 0.25 // Disassemble
    }

    const assembly = clamp(phase * 4, 0, 4)

    const apply = (
      group: THREE.Group | null,
      mat: THREE.Material,
      index: number,
      drop: number,
    ) => {
      const r = easeOut(clamp(assembly - index, 0, 1))
      if (group) group.position.y = (1 - r) * drop
      ;(mat as THREE.MeshStandardMaterial).opacity = Math.max(r, 0.001)
    }

    // Phase 1: Bases & Columns
    apply(gBases.current, mats.bases, 0, -1.5)
    apply(gColumns.current, mats.columns, 0.2, -3)
    apply(gMuros.current, mats.muro, 0.2, -3)
    // Phase 2: Trusses (Cabreadas)
    apply(gTrusses.current, mats.trusses, 1, 6)
    apply(gTensores.current, mats.tensores, 1.2, 4)
    // Phase 3: Purlins (Correas)
    apply(gPurlins.current, mats.purlins, 2, 6)
    // Phase 4: Roof covering (Chapas)
    apply(gCovering.current, roofMat, 3, 6)
    apply(gCovering.current, wallMat, 3, 6)
  })

  // Visibilidad por etapa: 0 = todo visible; 1..6 = progresivo.
  const s = etapaMontaje
  const visBase     = !enSecuencia || s >= 1
  const visColumnas = !enSecuencia || s >= 2
  const visTrusses  = !enSecuencia || s >= 3
  const visTensores = !enSecuencia || s >= 3
  const visPurlins  = !enSecuencia || s >= 4
  const visCubierta = !enSecuencia || s >= 5
  const visCierres  = !enSecuencia || s >= 6

  return (
    <group>
      {showSlab && (
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <boxGeometry args={[config.width + 1.2, 0.12, config.length + 1.2]} />
          <meshStandardMaterial color="#3a3d42" roughness={0.95} metalness={0.05} />
        </mesh>
      )}

      <group ref={gBases} visible={visBase}>
        <Beams segs={built.bases} material={mats.bases} />
      </group>

      <group ref={gColumns} visible={visColumnas}>
        <Beams segs={built.columns} material={mats.columns} />
      </group>

      <group ref={gMuros} visible={visColumnas}>
        {built.muros.map((m, i) => (
          <mesh key={`muro${i}`} position={m.pos} rotation={m.rot} material={mats.muro} castShadow receiveShadow>
            <extrudeGeometry args={[m.shape, { depth: m.depth, bevelEnabled: false }]} />
          </mesh>
        ))}
      </group>

      <group ref={gTrusses} visible={visTrusses}>
        <Beams segs={built.trusses} material={mats.trusses} isRound={config.type.includes("varillas")} />
        {built.flanges.map((f, i) => (
          <mesh key={`f${i}`} position={f.pos} material={mats.trusses} castShadow>
            <boxGeometry args={[f.w, f.h, f.d]} />
          </mesh>
        ))}
      </group>

      <group ref={gTensores} visible={visTensores}>
        <Beams segs={built.tensores} material={mats.tensores} isRound />
      </group>

      <group ref={gPurlins} visible={visPurlins}>
        <Beams segs={built.roof} material={mats.purlins} />
      </group>

      <group ref={gCovering} visible={visCubierta}>
        {built.panels.map((p, i) => (
          <mesh key={`p${i}`} position={p.pos} rotation={p.rot} material={roofMat} castShadow receiveShadow>
            <boxGeometry args={[p.w, 0.06, p.l]} />
          </mesh>
        ))}
        {visCierres && built.walls.map((w, i) => (
          <mesh key={`w${i}`} position={w.pos} rotation={w.rot} material={wallMat} castShadow receiveShadow>
            <extrudeGeometry args={[w.shape, { depth: 0.05, bevelEnabled: false }]} />
          </mesh>
        ))}
        {visCierres && built.flashings.map((f, i) => (
          <mesh key={`fl_${i}`} position={f.pos} rotation={[-Math.PI / 2, 0, f.rotZ]} material={roofMat} castShadow>
            <extrudeGeometry args={[flashShape, { depth: f.h, bevelEnabled: false }]} />
          </mesh>
        ))}
        {visCierres && Math.max(0, Number(config.doorsCount ?? config.puertasPeatonales ?? config.doors ?? 0)) > 0 && built.doors && built.doors.length > 0 && built.doors.map((d, i) => (
          <group key={`door_${i}`} position={d.pos} rotation={d.rot}>
            {/* Marco de puerta */}
            <mesh position={[0, 1.05, 0]} material={mats.columns}>
              <boxGeometry args={[1.04, 2.14, 0.08]} />
            </mesh>
            {/* Hoja de puerta */}
            <mesh position={[0, 1.05, 0.01]} material={wallMat}>
              <boxGeometry args={[0.92, 2.02, 0.04]} />
            </mesh>
            {/* Picaporte */}
            <mesh position={[0.36, 1.0, 0.04]} material={mats.purlins}>
              <boxGeometry args={[0.04, 0.12, 0.06]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}
