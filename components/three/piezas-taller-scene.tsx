"use client"

import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { Environment, Lightformer } from "@react-three/drei"
import * as THREE from "three"

export type PiezaTallerTipo = "galvanizado" | "perfil-c" | "chapa" | "union"

// Paleta de acero: zinc luminoso, acero estructural y acero oscuro de placa.
const ZINC = "#c6cfd9"
const ACERO = "#a9b3bf"
const ACERO_OSCURO = "#87919d"

type Orientacion = { x: number; y: number }

// Ángulo de presentación de cada pieza dentro del visor.
const ORIENTACION: Record<PiezaTallerTipo, Orientacion> = {
  galvanizado: { x: 0.24, y: -0.5 },
  "perfil-c": { x: 0.2, y: -0.62 },
  chapa: { x: 0.1, y: -0.34 },
  union: { x: 0.14, y: -0.52 },
}

// Unidad de cilindro reutilizada por bulones y arandelas (radio 0.5, alto 1).
const CILINDRO = new THREE.CylinderGeometry(0.5, 0.5, 1, 16)
// Prisma hexagonal para cabezas de bulón y tuercas.
const HEXAGONO = new THREE.CylinderGeometry(0.5, 0.5, 1, 6)

/* ── Moteado procedural tipo zinc (spangle), sin assets externos ─── */
type TexturasZinc = { color: THREE.Texture; datos: THREE.Texture }
let texturasZincCache: TexturasZinc | null = null

function obtenerTexturasZinc(): TexturasZinc | null {
  if (typeof document === "undefined") return null
  if (texturasZincCache) return texturasZincCache

  const tam = 256
  const lienzo = document.createElement("canvas")
  lienzo.width = tam
  lienzo.height = tam
  const ctx = lienzo.getContext("2d")
  if (!ctx) return null

  ctx.fillStyle = "#d2d8df"
  ctx.fillRect(0, 0, tam, tam)

  // Cristales de zinc: manchas claras y oscuras de borde difuso.
  for (let i = 0; i < 170; i++) {
    const x = Math.random() * tam
    const y = Math.random() * tam
    const radio = 3 + Math.random() * 22
    const tono = 172 + Math.floor(Math.random() * 72)
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radio)
    grad.addColorStop(0, `rgba(${tono},${tono + 3},${tono + 8},0.55)`)
    grad.addColorStop(1, "rgba(255,255,255,0)")
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, radio, 0, Math.PI * 2)
    ctx.fill()
  }

  // Grano fino para quebrar el reflejo del metal.
  const datos = ctx.getImageData(0, 0, tam, tam)
  for (let i = 0; i < datos.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 22
    datos.data[i] = Math.max(0, Math.min(255, datos.data[i] + n))
    datos.data[i + 1] = Math.max(0, Math.min(255, datos.data[i + 1] + n))
    datos.data[i + 2] = Math.max(0, Math.min(255, datos.data[i + 2] + n))
  }
  ctx.putImageData(datos, 0, 0)

  const color = new THREE.CanvasTexture(lienzo)
  color.colorSpace = THREE.SRGBColorSpace
  const datosTextura = new THREE.CanvasTexture(lienzo)
  datosTextura.colorSpace = THREE.NoColorSpace

  for (const textura of [color, datosTextura]) {
    textura.wrapS = THREE.RepeatWrapping
    textura.wrapT = THREE.RepeatWrapping
    textura.repeat.set(1.6, 1.6)
    textura.anisotropy = 4
  }

  texturasZincCache = { color, datos: datosTextura }
  return texturasZincCache
}

/* ── Acabado galvanizado: plateado claro con moteado de zinc ─────── */
function MaterialZinc() {
  const texturas = useMemo(() => obtenerTexturasZinc(), [])

  return (
    <meshStandardMaterial
      color="#e9eef4"
      metalness={0.8}
      roughness={0.42}
      envMapIntensity={1.45}
      map={texturas?.color ?? null}
      roughnessMap={texturas?.datos ?? null}
      bumpMap={texturas?.datos ?? null}
      bumpScale={0.0035}
    />
  )
}

/* ── Acabado acero negro satinado con grano sutil ────────────────── */
function MaterialNegro() {
  const texturas = useMemo(() => obtenerTexturasZinc(), [])

  return (
    <meshStandardMaterial
      color="#343a41"
      metalness={0.74}
      roughness={0.46}
      envMapIntensity={1.15}
      roughnessMap={texturas?.datos ?? null}
      bumpMap={texturas?.datos ?? null}
      bumpScale={0.0012}
    />
  )
}

function MaterialAcero({
  color = ACERO,
  rugosidad = 0.3,
  metalness = 0.86,
  intensidad = 1.35,
}: {
  color?: string
  rugosidad?: number
  metalness?: number
  intensidad?: number
}) {
  return (
    <meshStandardMaterial
      color={color}
      metalness={metalness}
      roughness={rugosidad}
      envMapIntensity={intensidad}
    />
  )
}

/* ── Sección C con pestañas (reutilizable) ───────────────────────── */
function formaPerfilC(ancho: number, alto: number, espesor: number, labio: number) {
  const w = ancho / 2
  const h = alto / 2
  const t = espesor
  const l = labio
  const forma = new THREE.Shape()

  forma.moveTo(-w, -h)
  forma.lineTo(w, -h)
  forma.lineTo(w, -h + l)
  forma.lineTo(w - t, -h + l)
  forma.lineTo(w - t, -h + t)
  forma.lineTo(-w + t, -h + t)
  forma.lineTo(-w + t, h - t)
  forma.lineTo(w - t, h - t)
  forma.lineTo(w - t, h - l)
  forma.lineTo(w, h - l)
  forma.lineTo(w, h)
  forma.lineTo(-w, h)
  forma.closePath()

  return forma
}

/* ── 01 / 02 · Perfil C conformado con pestañas ──────────────────── */
function PerfilCFormado({ variante }: { variante: "galvanizado" | "negro" }) {
  const esGalvanizado = variante === "galvanizado"

  const geometria = useMemo(() => {
    // Proporciones reales: 80×40×15×2 para el galvanizado y 120×50×15×2 para el negro.
    const ancho = esGalvanizado ? 0.42 : 0.46
    const alto = esGalvanizado ? 0.84 : 1.06
    const geo = new THREE.ExtrudeGeometry(formaPerfilC(ancho, alto, 0.03, 0.16), {
      depth: esGalvanizado ? 2.4 : 2.2,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.009,
      bevelSegments: 2,
      curveSegments: 2,
    })
    geo.center()
    return geo
  }, [esGalvanizado])

  return (
    <mesh geometry={geometria} scale={esGalvanizado ? 1 : 0.9}>
      {esGalvanizado ? <MaterialZinc /> : <MaterialNegro />}
    </mesh>
  )
}

/* ── 03 · Chapa cincalum trapezoidal ─────────────────────────────── */
function Chapa() {
  const geometria = useMemo(() => {
    const geo = new THREE.PlaneGeometry(2.75, 1.52, 160, 1)
    const posiciones = geo.attributes.position
    for (let i = 0; i < posiciones.count; i++) {
      const x = posiciones.getX(i)
      // Onda recortada: mesetas planas y transiciones inclinadas, tipo chapa trapezoidal.
      const onda = Math.max(-0.55, Math.min(0.55, Math.sin(x * 6.4) * 1.45)) * 0.17
      posiciones.setZ(i, onda)
    }
    geo.computeVertexNormals()
    return geo
  }, [])

  return (
    <mesh geometry={geometria}>
      <meshStandardMaterial
        color={ZINC}
        metalness={0.94}
        roughness={0.24}
        envMapIntensity={1.55}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}

/* ── 04 · Unión armada: perfil C + placa + bulonería ─────────────── */
function UnionArmada() {
  const perfil = useMemo(() => {
    const geo = new THREE.ExtrudeGeometry(formaPerfilC(0.54, 1.32, 0.06, 0.16), {
      depth: 1.95,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
      curveSegments: 1,
    })
    geo.center()
    return geo
  }, [])

  const bulones = [-0.34, 0.34]

  return (
    <group rotation={[0.06, -0.3, 0.03]} scale={1.12}>
      {/* Perfil C estructural */}
      <mesh geometry={perfil}>
        <MaterialAcero color={ACERO} rugosidad={0.3} />
      </mesh>

      {/* Placa de unión apoyada sobre el alma */}
      <mesh position={[-0.29, 0, 0.08]}>
        <boxGeometry args={[0.06, 1.18, 1.22]} />
        <MaterialAcero color={ACERO_OSCURO} rugosidad={0.36} />
      </mesh>

      {bulones.map((y) => (
        <group key={y} position={[0, y, 0.08]}>
          {/* Vástago */}
          <mesh
            geometry={CILINDRO}
            position={[-0.19, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            scale={[0.1, 0.42, 0.1]}
          >
            <MaterialAcero color={ZINC} rugosidad={0.22} intensidad={1.5} />
          </mesh>
          {/* Cabeza hexagonal */}
          <mesh
            geometry={HEXAGONO}
            position={[-0.38, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            scale={[0.23, 0.09, 0.23]}
          >
            <MaterialAcero color={ZINC} rugosidad={0.24} intensidad={1.5} />
          </mesh>
          {/* Arandela bajo cabeza */}
          <mesh
            geometry={CILINDRO}
            position={[-0.33, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            scale={[0.26, 0.02, 0.26]}
          >
            <MaterialAcero color={ZINC} rugosidad={0.28} />
          </mesh>
          {/* Tuerca del lado interior del alma */}
          <mesh
            geometry={HEXAGONO}
            position={[-0.16, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            scale={[0.21, 0.08, 0.21]}
          >
            <MaterialAcero color={ZINC} rugosidad={0.24} intensidad={1.5} />
          </mesh>
          {/* Arandela bajo tuerca */}
          <mesh
            geometry={CILINDRO}
            position={[-0.21, 0, 0]}
            rotation={[0, 0, Math.PI / 2]}
            scale={[0.25, 0.02, 0.25]}
          >
            <MaterialAcero color={ZINC} rugosidad={0.28} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

const PIEZAS: Record<PiezaTallerTipo, () => ReactElement> = {
  galvanizado: () => <PerfilCFormado variante="galvanizado" />,
  "perfil-c": () => <PerfilCFormado variante="negro" />,
  chapa: Chapa,
  union: UnionArmada,
}

/* ── Entrada suave al cambiar de material ────────────────────────── */
function Aparicion({ children }: { children: ReactNode }) {
  const grupo = useRef<THREE.Group>(null)

  useFrame((_, delta) => {
    const pieza = grupo.current
    if (!pieza) return
    const d = Math.min(delta, 0.1)
    const k = 1 - Math.pow(0.0006, d)
    const escala = pieza.scale.x + (1 - pieza.scale.x) * k
    pieza.scale.setScalar(escala)
    pieza.position.y += (0 - pieza.position.y) * k
  })

  return (
    <group ref={grupo} scale={0.74} position={[0, -0.28, 0]}>
      {children}
    </group>
  )
}

/* ── Rotación continua + arrastre + inclinación por puntero ──────── */
function Escena({ tipo, sobre }: { tipo: PiezaTallerTipo; sobre: boolean }) {
  const grupo = useRef<THREE.Group>(null)
  const { gl } = useThree()
  const control = useRef({
    giro: 0,
    velocidad: 0,
    inclinacionX: 0,
    inclinacionY: 0,
    objetivoX: 0,
    objetivoY: 0,
    arrastrando: false,
    ultimoX: 0,
  })

  // Cada material arranca desde su ángulo de presentación, sin heredar el giro anterior.
  useEffect(() => {
    const estado = control.current
    estado.giro = 0
    estado.velocidad = 0
    estado.inclinacionX = 0
    estado.inclinacionY = 0
    estado.objetivoX = 0
    estado.objetivoY = 0
  }, [tipo])

  useEffect(() => {
    const lienzo = gl.domElement
    const estado = control.current

    const mover = (evento: PointerEvent) => {
      const rect = lienzo.getBoundingClientRect()
      const nx = ((evento.clientX - rect.left) / rect.width) * 2 - 1
      const ny = ((evento.clientY - rect.top) / rect.height) * 2 - 1
      estado.objetivoX = -ny * 0.16
      estado.objetivoY = nx * 0.2

      if (estado.arrastrando) {
        const dx = evento.clientX - estado.ultimoX
        estado.ultimoX = evento.clientX
        estado.giro += dx * 0.012
        estado.velocidad = dx * 0.55
      }
    }

    const abajo = (evento: PointerEvent) => {
      estado.arrastrando = true
      estado.ultimoX = evento.clientX
      estado.velocidad = 0
    }

    const arriba = () => {
      estado.arrastrando = false
    }

    const salir = () => {
      estado.arrastrando = false
      estado.objetivoX = 0
      estado.objetivoY = 0
    }

    lienzo.addEventListener("pointermove", mover)
    lienzo.addEventListener("pointerdown", abajo)
    lienzo.addEventListener("pointerup", arriba)
    lienzo.addEventListener("pointerleave", salir)
    lienzo.addEventListener("pointercancel", arriba)

    return () => {
      lienzo.removeEventListener("pointermove", mover)
      lienzo.removeEventListener("pointerdown", abajo)
      lienzo.removeEventListener("pointerup", arriba)
      lienzo.removeEventListener("pointerleave", salir)
      lienzo.removeEventListener("pointercancel", arriba)
    }
  }, [gl])

  useFrame(({ clock }, delta) => {
    const pieza = grupo.current
    if (!pieza) return

    const d = Math.min(delta, 0.1)
    const estado = control.current
    const tiempo = clock.elapsedTime

    // Inercia del arrastre + giro automático lento y constante.
    estado.velocidad *= Math.exp(-2.6 * d)
    estado.giro += estado.velocidad * d
    if (!estado.arrastrando) estado.giro += 0.16 * d

    // Inclinación amortiguada siguiendo el puntero.
    const suave = 1 - Math.pow(0.002, d)
    estado.inclinacionX += (estado.objetivoX - estado.inclinacionX) * suave
    estado.inclinacionY += (estado.objetivoY - estado.inclinacionY) * suave

    const orientacion = ORIENTACION[tipo]
    pieza.position.y = Math.sin(tiempo * 1.05) * 0.07
    pieza.rotation.y = estado.giro + orientacion.y + estado.inclinacionY
    pieza.rotation.x = orientacion.x + estado.inclinacionX
    pieza.rotation.z = 0
  })

  const Pieza = PIEZAS[tipo]

  return (
    <>
      <ambientLight intensity={sobre ? 0.85 : 0.7} />
      <directionalLight position={[4, 5, 6]} intensity={sobre ? 3.2 : 2.6} />
      <directionalLight position={[-5, 1, 4]} intensity={sobre ? 1.7 : 1.35} color="#dfe7f2" />
      <directionalLight position={[0, 6, -4]} intensity={1.8} />
      <directionalLight position={[0, -3, 5]} intensity={sobre ? 0.55 : 0.45} color="#ffe0c4" />
      <pointLight
        position={[0, -2.6, 2.4]}
        intensity={sobre ? 4.5 : 3.2}
        color="#fb923c"
        distance={9}
      />

      {/* Estudio de reflejos sin assets externos: lightformers en cubemap. */}
      <Environment resolution={96} frames={1}>
        <Lightformer intensity={3.2} position={[0, 4.5, 3]} scale={[8, 4, 1]} />
        <Lightformer intensity={1.8} position={[-4.5, 0.5, 3]} scale={[4, 6, 1]} color="#d9e2ee" />
        <Lightformer intensity={0.35} position={[4.5, -1, 2]} scale={[4, 5, 1]} color="#ffb27a" />
        <Lightformer intensity={0.8} position={[0, -4, 2]} scale={[6, 2, 1]} color="#8b95a1" />
      </Environment>

      {/* Piso técnico con dos anillos naranjas */}
      <group position={[0, -1.02, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.82, 0.825, 80]} />
          <meshBasicMaterial color="#f97316" transparent opacity={0.22} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.12, 1.123, 80]} />
          <meshBasicMaterial color="#f97316" transparent opacity={0.1} />
        </mesh>
      </group>

      <group ref={grupo}>
        <Aparicion key={tipo}>
          <Pieza />
        </Aparicion>
      </group>
    </>
  )
}

export function PiezaTaller({
  tipo,
  className,
}: {
  tipo: PiezaTallerTipo
  className?: string
}) {
  const [sobre, setSobre] = useState(false)

  return (
    <Canvas
      className={className}
      style={{ touchAction: "pan-y" }}
      dpr={[1, 2]}
      camera={{ position: [0, 0, 3.5], fov: 38 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onPointerEnter={() => setSobre(true)}
      onPointerLeave={() => setSobre(false)}
    >
      <Escena tipo={tipo} sobre={sobre} />
    </Canvas>
  )
}
