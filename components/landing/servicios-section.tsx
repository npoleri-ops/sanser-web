"use client"

import { useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { Hand } from "lucide-react"
import type { PiezaTallerTipo } from "@/components/three/piezas-taller-scene"

const ColumnDetailScene = dynamic(
  () =>
    import("@/components/three/column-detail-scene").then((m) => ({
      default: m.ColumnDetailScene,
    })),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#0d0e11]" /> },
)

const PiezaTaller = dynamic(
  () =>
    import("@/components/three/piezas-taller-scene").then((m) => ({
      default: m.PiezaTaller,
    })),
  { ssr: false, loading: () => <div className="h-full w-full" /> },
)

type Material = {
  id: string
  n: string
  title: string
  desc: string
  pieza: PiezaTallerTipo
  spec: string
}

const MATERIALES: Material[] = [
  {
    id: "galvanizado",
    n: "01",
    title: "Perfil C Galvanizado",
    desc: "Perfil C galvanizado con pestañas, usado únicamente como correas donde apoyan y se fijan las chapas de cubierta.",
    pieza: "galvanizado",
    spec: "C 80×40×15×2.0 · GALVANIZADO",
  },
  {
    id: "perfil-c",
    n: "02",
    title: "Perfil C Negro",
    desc: "Perfil C conformado de acero estructural para columnas y cabriadas, donde la estructura exige máxima resistencia.",
    pieza: "perfil-c",
    spec: "C 120×50×15×2.0 · ACERO",
  },
  {
    id: "chapa",
    n: "03",
    title: "Chapa Cincalum",
    desc: "Chapa ondulada con recubrimiento zinc-aluminio para cubiertas y frentes de alto tránsito.",
    pieza: "chapa",
    spec: "Cincalum 0.5 mm · ondulada",
  },
  {
    id: "union",
    n: "04",
    title: "Unión y Bulonería Armada",
    desc: "Encuentro entre columna y cabriada, armado con placa, bulones, tuercas y arandelas para una unión más firme.",
    pieza: "union",
    spec: "Bulón G2 1/2″ · unión atornillada",
  },
]

export function ServiciosSection() {
  const seccionRef = useRef<HTMLElement | null>(null)
  const [enVista, setEnVista] = useState(false)
  const [planoListo, setPlanoListo] = useState(false)
  const [activo, setActivo] = useState(0)

  const material = MATERIALES[activo]

  // El plano técnico es liviano: lo montamos apenas carga la página.
  useEffect(() => {
    const timer = window.setTimeout(() => setPlanoListo(true), 800)
    return () => window.clearTimeout(timer)
  }, [])

  // El visor 3D se monta cuando la sección entra en pantalla.
  useEffect(() => {
    const nodo = seccionRef.current
    if (!nodo) return

    if (typeof IntersectionObserver === "undefined") {
      const respaldo = window.setTimeout(() => setEnVista(true), 1200)
      return () => window.clearTimeout(respaldo)
    }

    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((entrada) => entrada.isIntersecting)) {
          setEnVista(true)
          observador.disconnect()
        }
      },
      { rootMargin: "250px 0px" }
    )

    observador.observe(nodo)
    return () => observador.disconnect()
  }, [])

  return (
    <section
      ref={seccionRef}
      id="nosotros"
      className="relative overflow-hidden border-t border-border/40 py-20 lg:py-28"
    >
      {/* Plano técnico de fondo con presencia, sin tapar la lectura */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute inset-0 bg-[#0a0b0e]" />
        <div className="absolute inset-0 opacity-[0.42] [mask-image:linear-gradient(to_bottom,transparent,transparent_20%,black_36%,black_82%,transparent)]">
          {planoListo && <ColumnDetailScene />}
        </div>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_65%_45%_at_50%_0%,rgba(249,115,22,0.12),transparent_65%)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/55 to-background/25" />
      </div>

      {/* Rótulo técnico lateral */}
      <div className="pointer-events-none absolute left-4 top-1/2 z-10 hidden -translate-y-1/2 [writing-mode:vertical-rl] font-mono text-[9px] uppercase tracking-[0.4em] text-gray-700 lg:block">
        Plano EST-042 · Detalle de taller · Esc. 1:10
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <span className="font-mono text-xs uppercase tracking-[0.25em] text-[#F97316]">Nosotros</span>
          <h2 className="mt-4 text-balance font-display text-4xl font-700 uppercase leading-tight text-foreground sm:text-5xl">
            Metalúrgica especializada en tinglados
          </h2>
          <p className="mt-6 text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            En SANSER Metalúrgica fabricamos estructuras a medida en perfiles C conformados y
            reticulados. Del cálculo estructural al montaje final, controlamos todo el proceso
            para entregar galpones a 2 aguas y a 1 agua robustos, prolijos y listos para instalar.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-mono text-[9px] uppercase tracking-[0.22em] text-gray-500">
            <span className="inline-flex items-center gap-2">
              <span className="h-px w-8 bg-[#F97316]/60" />
              Acero galvanizado
            </span>
            <span className="hidden h-1 w-1 rounded-full bg-gray-700 sm:block" />
            <span>Control por etapa</span>
            <span className="hidden h-1 w-1 rounded-full bg-gray-700 sm:block" />
            <span>Taller propio · Misiones</span>
          </div>
        </div>

        <div className="mt-14 grid gap-5 lg:grid-cols-[minmax(0,330px)_minmax(0,1fr)]">
          {/* Selector de materiales (en celular va debajo del visor) */}
          <div className="order-2 flex flex-col gap-2.5 lg:order-1">
            <div className="flex items-center justify-between border-b border-border/40 pb-2 font-mono text-[9px] uppercase tracking-[0.24em] text-gray-500">
              <span>Materiales</span>
              <span className="text-[#F97316]/70">04 piezas</span>
            </div>

            {MATERIALES.map((item) => {
              const seleccionado = item.n === material.n
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivo(MATERIALES.indexOf(item))}
                  onPointerEnter={() => setActivo(MATERIALES.indexOf(item))}
                  onFocus={() => setActivo(MATERIALES.indexOf(item))}
                  aria-pressed={seleccionado}
                  className={`group relative overflow-hidden rounded-xl border px-4 py-3.5 text-left outline-none transition-all duration-300 ${
                    seleccionado
                      ? "border-[#F97316]/60 bg-[#141821] shadow-[0_0_36px_-18px_rgba(249,115,22,0.7)]"
                      : "border-border/50 bg-[#0e1117]/85 hover:border-[#F97316]/30 hover:bg-[#12161d]"
                  } focus-visible:ring-2 focus-visible:ring-[#F97316]/30`}
                >
                  <span
                    className={`absolute inset-y-3 left-0 w-px bg-[#F97316] transition-opacity duration-300 ${
                      seleccionado ? "opacity-100" : "opacity-0"
                    }`}
                  />
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 font-mono text-[11px] tracking-[0.2em] transition-colors ${
                        seleccionado ? "text-[#F97316]" : "text-gray-600 group-hover:text-gray-500"
                      }`}
                    >
                      {item.n}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className={`font-display text-[15px] font-600 uppercase leading-tight tracking-wide transition-colors ${
                            seleccionado ? "text-white" : "text-foreground group-hover:text-white"
                          }`}
                        >
                          {item.title}
                        </h3>
                        <span
                          className={`size-1.5 shrink-0 rounded-full transition-colors ${
                            seleccionado ? "bg-[#F97316]" : "bg-gray-700 group-hover:bg-gray-600"
                          }`}
                        />
                      </div>
                      <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                        {item.desc}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[8px] uppercase tracking-[0.18em]">
                        <span className="text-gray-600">{item.spec}</span>
                        <span className={seleccionado ? "text-[#F97316]/80" : "text-gray-700"}>
                          {seleccionado ? "En visor" : "Ver"}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              )
            })}

            <p className="mt-1 flex items-center gap-2 font-mono text-[8px] uppercase leading-relaxed tracking-[0.18em] text-gray-600">
              <span className="h-px w-5 bg-[#F97316]/40" />
              Hover o clic para cambiar la pieza
            </p>
          </div>

          {/* Visor 3D protagonista (en celular va arriba) */}
          <div className="order-1 lg:order-2">
            <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-[#0b0e13]/90">
              <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_55%_55%_at_50%_45%,rgba(249,115,22,0.12),transparent_70%)]" />
              <div className="pointer-events-none absolute inset-0 z-0 opacity-[0.18] [background-image:linear-gradient(to_right,rgba(255,255,255,0.12)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.12)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,black,transparent)]" />

              <div
                aria-label={`Visor 3D: ${material.title}. ${material.desc}`}
                className="relative h-[340px] sm:h-[460px] lg:h-[560px]"
              >
                {enVista ? (
                  <PiezaTaller tipo={material.pieza} className="cursor-grab active:cursor-grabbing" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-mono text-[9px] uppercase tracking-[0.24em] text-gray-600">
                    Cargando visor 3D…
                  </div>
                )}

                {/* Esquinas técnicas */}
                <span className="pointer-events-none absolute left-3 top-3 z-10 h-3 w-3 border-l border-t border-[#F97316]/40" />
                <span className="pointer-events-none absolute right-3 top-3 z-10 h-3 w-3 border-r border-t border-[#F97316]/40" />
                <span className="pointer-events-none absolute bottom-3 left-3 z-10 h-3 w-3 border-b border-l border-[#F97316]/40" />
                <span className="pointer-events-none absolute bottom-3 right-3 z-10 h-3 w-3 border-b border-r border-[#F97316]/40" />

                <div className="pointer-events-none absolute left-5 top-5 z-10 sm:left-6 sm:top-6">
                  <p className="font-mono text-[8px] uppercase tracking-[0.32em] text-gray-500 sm:text-[9px]">
                    Visor de materiales
                  </p>
                  <p
                    key={material.id}
                    className="mt-1.5 animate-in fade-in slide-in-from-left-2 duration-300 font-display text-lg font-600 uppercase tracking-wide text-white sm:text-xl"
                  >
                    <span className="text-[#F97316]">{material.n}</span> · {material.title}
                  </p>
                </div>

                <div className="pointer-events-none absolute right-5 top-5 z-10 inline-flex items-center gap-1.5 rounded-full border border-[#F97316]/30 bg-black/40 px-2.5 py-1 font-mono text-[8px] uppercase tracking-[0.2em] text-[#F97316] backdrop-blur-sm sm:right-6 sm:top-6">
                  <span className="size-1.5 animate-pulse rounded-full bg-[#F97316]" />
                  3D · en vivo
                </div>

                <div className="pointer-events-none absolute inset-x-5 bottom-5 z-10 flex items-end justify-between gap-3 sm:inset-x-6 sm:bottom-6">
                  <div className="min-w-0">
                    <p className="font-mono text-[8px] uppercase tracking-[0.24em] text-gray-500">
                      Especificación
                    </p>
                    <p
                      key={material.spec}
                      className="mt-1 animate-in fade-in duration-300 font-mono text-[9px] uppercase tracking-[0.14em] text-gray-300 sm:text-[10px]"
                    >
                      {material.spec}
                    </p>
                  </div>
                  <div className="hidden shrink-0 items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.18em] text-gray-500 sm:inline-flex">
                    <Hand className="size-3 text-[#F97316]/70" />
                    Arrastrá para girar
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Pie técnico de la sección */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border/40 pt-4 font-mono text-[8px] uppercase tracking-[0.28em] text-gray-600">
          <span>SANSER Metalúrgica · Tinglados y galpones</span>
          <span className="text-[#F97316]/50">04 materiales · 01 taller</span>
        </div>
      </div>
    </section>
  )
}
