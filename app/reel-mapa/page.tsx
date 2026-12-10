"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { MapPin, Play, RotateCcw, Truck } from "lucide-react"
import { MapaFederal } from "@/components/landing/mapa-federal"
import { Logo } from "@/components/site/logo"
import {
  DESTINOS_OBRAS,
  PROVINCIAS_ALCANZADAS,
  TOTAL_DESTINOS,
  TOTAL_OBRAS,
} from "@/lib/data/obras-mapa"

type Fase = "idle" | "playing" | "done"

// 2.5 s por destino, tal como se pide para el recorrido del Reel.
const DURACION_DESTINO_MS = 2500

// Fotografías reales del taller para los envíos que todavía no tienen foto propia cargada.
const FOTO_RESPALDO: Record<string, string> = {
  "san-juan": "/obras/Taller/5d.jpg",
  barreal: "/obras/Taller/2t.jpg",
  cordoba: "/obras/Taller/3t.jpg",
  "mar-del-plata": "/obras/Taller/4d.jpg",
  "villa-regina": "/obras/Taller/4t.jpg",
}

export default function ReelMapaPage() {
  const [fase, setFase] = useState<Fase>("idle")
  const [indice, setIndice] = useState(0)

  const destinoActual = fase === "playing" ? DESTINOS_OBRAS[indice] ?? null : null
  const fotoActual = destinoActual
    ? destinoActual.imagen ?? FOTO_RESPALDO[destinoActual.id] ?? "/obras/Taller/1t.jpg"
    : null

  useEffect(() => {
    if (fase !== "playing") return

    const timer = window.setTimeout(() => {
      if (indice < DESTINOS_OBRAS.length - 1) {
        setIndice((actual) => actual + 1)
      } else {
        setFase("done")
      }
    }, DURACION_DESTINO_MS)

    return () => window.clearTimeout(timer)
  }, [fase, indice])

  function iniciarRecorrido() {
    setIndice(0)
    setFase("playing")
  }

  const reproduciendo = fase === "playing"

  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center gap-4 overflow-hidden bg-[#07080c] px-3 py-4">
      {/* Ambiente institucional detrás del marco */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_0%,rgba(249,115,22,0.1),transparent_70%)]" />
      <div className="pointer-events-none fixed -bottom-32 -left-32 size-96 rounded-full bg-[#f97316]/5 blur-3xl" />
      <div className="pointer-events-none fixed -right-32 -top-32 size-96 rounded-full bg-[#ff8c00]/5 blur-3xl" />

      {/* Marco vertical 9:16 para grabar el Reel */}
      <div
        className="relative aspect-[9/16] overflow-hidden rounded-[28px] border border-border/60 bg-[#0d0f15] shadow-[0_30px_90px_rgba(0,0,0,0.85)]"
        style={{ width: "min(92vw, calc(82svh * 9 / 16), 520px)" }}
      >
        <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_85%_40%_at_50%_-5%,rgba(249,115,22,0.14),transparent_70%)]" />
        <div
          className="pointer-events-none absolute inset-0 z-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
            backgroundSize: "42px 42px",
          }}
        />

        <div className="relative z-10 flex h-full flex-col">
          {/* Encabezado del Reel */}
          <header className="shrink-0 px-5 pb-1 pt-5 text-center">
            <div className="flex justify-center">
              <Logo className="scale-110" />
            </div>
            <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.32em] text-[#F97316]">
              Envíos a todo el país
            </p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-gray-500">
              Fábrica Central · Jardín América, Misiones
            </p>
          </header>

          {/* Mapa federal adaptado al formato vertical */}
          <div className="relative min-h-0 flex-1 px-2 pb-2">
            <MapaFederal
              variant="reel"
              activeDestinoId={destinoActual?.id ?? null}
              finalView={fase === "done"}
            />

            {reproduciendo && (
              <div className="absolute right-4 top-3 z-20 rounded-full border border-[#F97316]/40 bg-black/60 px-2.5 py-1 font-mono text-[10px] tracking-[0.18em] text-[#F97316] backdrop-blur-md">
                {String(indice + 1).padStart(2, "0")} / {String(TOTAL_DESTINOS).padStart(2, "0")}
              </div>
            )}

            {/* Tarjeta del envío que se está mostrando */}
            {destinoActual && fotoActual && (
              <div
                key={destinoActual.id}
                className="pointer-events-none absolute inset-x-2 bottom-2 z-20 overflow-hidden rounded-2xl border border-[#F97316]/40 bg-[#0b0d13]/95 shadow-2xl shadow-black/80 backdrop-blur-md animate-in fade-in slide-in-from-bottom-4 duration-300"
              >
                <div className="relative h-28 w-full overflow-hidden">
                  <Image
                    src={fotoActual}
                    alt={`Envío a ${destinoActual.ciudad}, ${destinoActual.provincia}`}
                    fill
                    sizes="520px"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0b0d13] via-[#0b0d13]/25 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
                    <div className="min-w-0">
                      <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-[#F97316]">
                        {destinoActual.provincia}
                      </p>
                      <h2 className="truncate font-display text-xl font-700 uppercase leading-none text-white">
                        {destinoActual.ciudad}
                      </h2>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#F97316]/40 bg-[#F97316]/20 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#F97316]">
                      {destinoActual.obras === 1 ? "1 Obra" : `${destinoActual.obras} Obras`}
                    </span>
                  </div>
                </div>

                <div className="p-3 pt-2">
                  <div className="space-y-1">
                    {destinoActual.estructuras.map((estructura, i) => (
                      <div key={i} className="flex items-start gap-1.5 font-mono text-[11px] text-gray-200">
                        <span className="text-[11px] leading-snug text-[#F97316]">•</span>
                        <span className="leading-snug">{estructura}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-2 flex items-center justify-between border-t border-border/30 pt-1.5 font-mono text-[10px] text-gray-400">
                    <span className="flex items-center gap-1">
                      <MapPin className="size-3 text-[#F97316]" />
                      ~{destinoActual.distanciaKm.toLocaleString("es-AR")} km desde fábrica
                    </span>
                    <span className="text-[#F97316]">
                      {indice + 1}/{TOTAL_DESTINOS}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Cierre del recorrido: mapa completo con todos los puntos activos */}
            {fase === "done" && (
              <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="rounded-2xl border border-[#F97316]/45 bg-[#0b0d13]/95 p-4 text-center shadow-2xl shadow-black/80 backdrop-blur-md">
                  <p className="font-mono text-[9px] uppercase tracking-[0.3em] text-gray-400">
                    Cobertura federal
                  </p>
                  <div className="mt-2 flex items-center justify-center gap-5">
                    <div>
                      <p className="font-mono text-2xl font-bold leading-none text-[#F97316]">
                        {TOTAL_OBRAS}
                      </p>
                      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-gray-400">
                        Obras
                      </p>
                    </div>
                    <span className="h-8 w-px bg-border/60" />
                    <div>
                      <p className="font-mono text-2xl font-bold leading-none text-[#F97316]">
                        {TOTAL_DESTINOS}
                      </p>
                      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-gray-400">
                        Destinos
                      </p>
                    </div>
                    <span className="h-8 w-px bg-border/60" />
                    <div>
                      <p className="font-mono text-2xl font-bold leading-none text-[#F97316]">
                        {PROVINCIAS_ALCANZADAS}
                      </p>
                      <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-gray-400">
                        Provincias
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 border-t border-border/30 pt-2 font-mono text-[10px] uppercase tracking-[0.24em] text-gray-300">
                    Envíos a todo el país
                  </p>
                </div>
              </div>
            )}

            {/* Pie discreto antes de arrancar */}
            {fase === "idle" && (
              <div className="pointer-events-none absolute inset-x-4 bottom-3 z-20 flex justify-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-[#0b0d13]/85 px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-gray-300 backdrop-blur-md">
                  <Truck className="size-3.5 text-[#F97316]" />
                  {TOTAL_OBRAS} obras entregadas · {PROVINCIAS_ALCANZADAS} provincias
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Botón fuera del marco: desaparece al iniciar el recorrido */}
      <button
        type="button"
        onClick={iniciarRecorrido}
        aria-hidden={reproduciendo}
        tabIndex={reproduciendo ? -1 : 0}
        className={`inline-flex items-center gap-2 rounded-full border border-[#F97316]/40 bg-[#12151e] px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#F97316] shadow-lg shadow-black/40 transition-all duration-300 hover:border-[#F97316] hover:bg-[#F97316]/10 ${
          reproduciendo ? "pointer-events-none translate-y-2 opacity-0" : "opacity-100"
        }`}
      >
        {fase === "done" ? <RotateCcw className="size-3.5" /> : <Play className="size-3.5" />}
        {fase === "done" ? "Repetir recorrido Reel" : "Iniciar recorrido Reel"}
      </button>
    </main>
  )
}
