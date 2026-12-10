"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Image from "next/image"
import { Download, Loader2, MapPin, Play, RotateCcw, Truck } from "lucide-react"
import { MapaFederal } from "@/components/landing/mapa-federal"
import { Logo } from "@/components/site/logo"
import {
  DESTINOS_OBRAS,
  PROVINCIAS_ALCANZADAS,
  TOTAL_DESTINOS,
  TOTAL_OBRAS,
} from "@/lib/data/obras-mapa"

type Fase = "idle" | "intro" | "playing" | "closing" | "done"

// Cada bloque del Reel (intro, destino o cierre) dura 2.5 s.
const DURACION_BLOQUE_MS = 2500

// Fotografías reales del taller para los envíos que todavía no tienen foto propia cargada.
const FOTO_RESPALDO: Record<string, string> = {
  "san-juan": "/obras/Taller/5d.jpg",
  barreal: "/obras/Taller/2t.jpg",
  cordoba: "/obras/Taller/3t.jpg",
  "mar-del-plata": "/obras/Taller/4d.jpg",
  "villa-regina": "/obras/Taller/4t.jpg",
}

function elegirFormatoGrabacion(): { mimeType: string; extension: "mp4" | "webm" } {
  if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("video/mp4")) {
    return { mimeType: "video/mp4", extension: "mp4" }
  }
  if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("video/webm;codecs=vp9")) {
    return { mimeType: "video/webm;codecs=vp9", extension: "webm" }
  }
  return { mimeType: "video/webm", extension: "webm" }
}

// 10 Mbps para conservar nitidez en textos y bordes; si el navegador lo rechaza, bajamos.
const BITRATE_REEL = 10_000_000

function crearGrabador(stream: MediaStream, mimeType: string): MediaRecorder {
  const opciones = { mimeType, videoBitsPerSecond: BITRATE_REEL }
  try {
    return new MediaRecorder(stream, opciones)
  } catch {
    try {
      return new MediaRecorder(stream, { mimeType })
    } catch {
      return new MediaRecorder(stream)
    }
  }
}

export default function ReelMapaPage() {
  const [fase, setFase] = useState<Fase>("idle")
  const [indice, setIndice] = useState(0)
  const [grabando, setGrabando] = useState(false)
  const [preparandoGrabacion, setPreparandoGrabacion] = useState(false)
  const [errorGrabacion, setErrorGrabacion] = useState<string | null>(null)

  const marcoRef = useRef<HTMLDivElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const displayStreamRef = useRef<MediaStream | null>(null)
  const canvasStreamRef = useRef<MediaStream | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const chunksRef = useRef<Blob[]>([])

  const destinoActual = fase === "playing" ? DESTINOS_OBRAS[indice] ?? null : null
  const fotoActual = destinoActual
    ? destinoActual.imagen ?? FOTO_RESPALDO[destinoActual.id] ?? "/obras/Taller/1t.jpg"
    : null
  const enSecuencia = fase === "intro" || fase === "playing" || fase === "closing"
  const vistaGeneral = fase === "intro" || fase === "closing" || fase === "done"
  const controlesOcultos = enSecuencia || grabando

  // Precargamos las fotos para que ninguna tarjeta aparezca vacía durante la grabación.
  useEffect(() => {
    const fotos = new Set(
      DESTINOS_OBRAS.map(
        (destino) => destino.imagen ?? FOTO_RESPALDO[destino.id] ?? "/obras/Taller/1t.jpg"
      )
    )
    fotos.forEach((src) => {
      const imagen = new window.Image()
      imagen.src = src
    })
  }, [])

  // Secuencia: resumen inicial (2.5 s) -> 7 destinos (2.5 s c/u) -> cierre (2.5 s).
  useEffect(() => {
    if (fase === "idle" || fase === "done") return

    const timer = window.setTimeout(() => {
      if (fase === "intro") {
        setIndice(0)
        setFase("playing")
        return
      }

      if (fase === "playing") {
        if (indice < DESTINOS_OBRAS.length - 1) {
          setIndice((actual) => actual + 1)
        } else {
          setFase("closing")
        }
        return
      }

      setFase("done")
    }, DURACION_BLOQUE_MS)

    return () => window.clearTimeout(timer)
  }, [fase, indice])

  const limpiarCaptura = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    displayStreamRef.current?.getTracks().forEach((track) => track.stop())
    canvasStreamRef.current?.getTracks().forEach((track) => track.stop())
    displayStreamRef.current = null
    canvasStreamRef.current = null
    recorderRef.current = null
  }, [])

  const detenerGrabacion = useCallback(() => {
    const recorder = recorderRef.current
    if (recorder && recorder.state !== "inactive") {
      recorder.stop()
    }
  }, [])

  // Al terminar el cierre, la grabación se detiene y se descarga sola.
  useEffect(() => {
    if (grabando && fase === "done") {
      detenerGrabacion()
    }
  }, [grabando, fase, detenerGrabacion])

  // Si se sale de la página, liberamos cámara/pantalla y el recorder.
  useEffect(() => {
    return () => {
      const recorder = recorderRef.current
      if (recorder && recorder.state !== "inactive") {
        recorder.ondataavailable = null
        recorder.onstop = null
        recorder.onerror = null
        recorder.stop()
      }
      limpiarCaptura()
    }
  }, [limpiarCaptura])

  function iniciarRecorrido() {
    if (enSecuencia || grabando) return
    setErrorGrabacion(null)
    setIndice(0)
    setFase("intro")
  }

  // Recorta siempre la captura al marco 9:16 y la reescala a un canvas de hasta 1080x1920.
  const crearStreamRecortado = useCallback(async (displayStream: MediaStream) => {
    const marco = marcoRef.current
    if (!marco) throw new Error("No se encontró el marco 9:16 para recortar la grabación.")

    const video = document.createElement("video")
    video.srcObject = displayStream
    video.muted = true
    video.playsInline = true
    void video.play()

    // Esperamos el primer frame de la captura para no arrancar con el canvas vacío.
    await new Promise<void>((resolve) => {
      if (video.readyState >= 2) {
        resolve()
        return
      }
      let resuelto = false
      const terminar = () => {
        if (resuelto) return
        resuelto = true
        video.onloadeddata = null
        resolve()
      }
      video.onloadeddata = terminar
      window.setTimeout(terminar, 2500)
    })

    // Medimos el marco una vez para fijar el tamaño de salida sin estirar de más el origen.
    const rectInicial = marco.getBoundingClientRect()
    const escalaInicialX = (video.videoWidth || window.innerWidth) / window.innerWidth
    const anchoRecorteInicial = Math.max(1, rectInicial.width * escalaInicialX)

    // Salida ideal 1080x1920. Si el recorte real tiene menos píxeles, escalamos como máximo 2x
    // para no perder nitidez, manteniendo siempre la relación 9:16.
    const factorSalida = Math.min(1080 / anchoRecorteInicial, 2)
    const anchoSalida = Math.max(2, Math.round(anchoRecorteInicial * factorSalida) & ~1)
    const altoSalida = Math.max(2, Math.round((anchoSalida * 1920) / 1080) & ~1)

    const canvas = document.createElement("canvas")
    canvas.width = anchoSalida
    canvas.height = altoSalida
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("No se pudo preparar el canvas de grabación.")

    // Suavizado de alta calidad: evita bordes duros y textos pixelados al reescalar.
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = "high"

    const dibujar = () => {
      // Coordenadas exactas del marco en la pestaña, escaladas al tamaño real del video capturado.
      const rect = marco.getBoundingClientRect()
      const anchoVideo = video.videoWidth || window.innerWidth
      const altoVideo = video.videoHeight || window.innerHeight
      const escalaX = anchoVideo / window.innerWidth
      const escalaY = altoVideo / window.innerHeight
      const sx = Math.max(0, rect.left * escalaX)
      const sy = Math.max(0, rect.top * escalaY)
      const anchoRecorte = Math.min(anchoVideo - sx, rect.width * escalaX)
      const altoRecorte = Math.min(altoVideo - sy, rect.height * escalaY)

      if (video.readyState >= 2 && anchoRecorte > 0 && altoRecorte > 0) {
        // El canvas se llena por completo: no hay márgenes ni letterboxing.
        ctx.drawImage(video, sx, sy, anchoRecorte, altoRecorte, 0, 0, canvas.width, canvas.height)
      }
      animationFrameRef.current = requestAnimationFrame(dibujar)
    }

    dibujar()
    return canvas.captureStream(30)
  }, [])

  async function grabarYDescargar() {
    if (grabando || preparandoGrabacion || enSecuencia) return

    setErrorGrabacion(null)
    setPreparandoGrabacion(true)

    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error("Tu navegador no permite grabar la pantalla. Probá en Chrome o Edge.")
      }

      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: "browser",
          // Pedimos la mayor resolución posible para que el recorte 9:16 no salga blando.
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30, max: 30 },
          // Evita que Chrome/Edge dibujen el puntero dentro de la captura.
          cursor: "never",
        } as MediaTrackConstraints,
        audio: false,
        preferCurrentTab: true,
      } as DisplayMediaStreamOptions & { preferCurrentTab: boolean })

      displayStreamRef.current = displayStream
      const videoTrack = displayStream.getVideoTracks()[0]
      if (!videoTrack) throw new Error("No se recibió la imagen de la pestaña para grabar.")

      // Si se comparte una ventana/pantalla completa, el recorte no coincide con el marco.
      const superficie = videoTrack.getSettings().displaySurface
      if (superficie && superficie !== "browser") {
        displayStream.getTracks().forEach((track) => track.stop())
        throw new Error("Seleccioná la pestaña actual (This tab) para grabar el Reel en 9:16.")
      }

      // Siempre recortamos por canvas: el archivo final sale 1080x1920, sin márgenes.
      const salida = await crearStreamRecortado(displayStream)
      canvasStreamRef.current = salida

      const { mimeType, extension } = elegirFormatoGrabacion()
      const recorder = crearGrabador(salida, mimeType)
      recorderRef.current = recorder
      chunksRef.current = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      }

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType })
        chunksRef.current = []

        if (blob.size > 0) {
          const url = URL.createObjectURL(blob)
          const enlace = document.createElement("a")
          enlace.href = url
          enlace.download = `sanser-envios-reel.${extension}`
          document.body.appendChild(enlace)
          enlace.click()
          enlace.remove()
          window.setTimeout(() => URL.revokeObjectURL(url), 2000)
        }

        limpiarCaptura()
        setGrabando(false)
      }

      recorder.onerror = () => {
        setErrorGrabacion("La grabación se interrumpió. Intentá nuevamente.")
        limpiarCaptura()
        setGrabando(false)
      }

      videoTrack.addEventListener("ended", () => {
        if (recorder.state !== "inactive") recorder.stop()
      })

      recorder.start(250)
      setGrabando(true)
      setIndice(0)
      setFase("intro")
    } catch (error) {
      limpiarCaptura()
      const nombre = error instanceof DOMException ? error.name : ""
      if (nombre === "NotAllowedError") {
        setErrorGrabacion("Cancelaste el permiso para compartir la pestaña.")
      } else if (nombre === "NotSupportedError") {
        setErrorGrabacion("La grabación de pantalla no está disponible en este navegador.")
      } else {
        setErrorGrabacion(
          error instanceof Error ? error.message : "No se pudo iniciar la grabación."
        )
      }
    } finally {
      setPreparandoGrabacion(false)
    }
  }

  return (
    <main
      className={`relative flex min-h-svh flex-col items-center justify-center gap-4 overflow-hidden bg-[#07080c] px-3 py-4 ${
        grabando ? "cursor-none [&_*]:cursor-none" : ""
      }`}
    >
      {/* Ambiente institucional detrás del marco */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_0%,rgba(249,115,22,0.1),transparent_70%)]" />
      <div className="pointer-events-none fixed -bottom-32 -left-32 size-96 rounded-full bg-[#f97316]/5 blur-3xl" />
      <div className="pointer-events-none fixed -right-32 -top-32 size-96 rounded-full bg-[#ff8c00]/5 blur-3xl" />

      {/* Marco vertical 9:16 para grabar el Reel */}
      <div
        ref={marcoRef}
        className={`relative aspect-[9/16] overflow-hidden rounded-[28px] border border-border/60 bg-[#0d0f15] shadow-[0_30px_90px_rgba(0,0,0,0.85)] ${
          grabando ? "cursor-none" : ""
        }`}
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
              finalView={vistaGeneral}
            />

            {fase === "playing" && (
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
                    loading="eager"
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

            {/* Intro y cierre: mapa completo con todos los puntos activos y resumen federal */}
            {vistaGeneral && (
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
                  <p className="mt-2.5 border-t border-border/30 pt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-gray-300">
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

      {/* Controles fuera del marco: desaparecen durante la secuencia/grabación */}
      <div
        className={`flex flex-wrap items-center justify-center gap-3 transition-all duration-300 ${
          controlesOcultos ? "pointer-events-none translate-y-2 opacity-0" : "opacity-100"
        }`}
      >
        <button
          type="button"
          onClick={iniciarRecorrido}
          aria-hidden={controlesOcultos}
          tabIndex={controlesOcultos ? -1 : 0}
          className="inline-flex items-center gap-2 rounded-full border border-[#F97316]/40 bg-[#12151e] px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#F97316] shadow-lg shadow-black/40 transition-all duration-300 hover:border-[#F97316] hover:bg-[#F97316]/10"
        >
          {fase === "done" ? <RotateCcw className="size-3.5" /> : <Play className="size-3.5" />}
          {fase === "done" ? "Repetir recorrido Reel" : "Iniciar recorrido Reel"}
        </button>

        <button
          type="button"
          onClick={grabarYDescargar}
          disabled={preparandoGrabacion}
          aria-hidden={controlesOcultos}
          tabIndex={controlesOcultos ? -1 : 0}
          className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-[#12151e] px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-gray-200 shadow-lg shadow-black/40 transition-all duration-300 hover:border-[#F97316]/70 hover:text-white disabled:cursor-wait disabled:opacity-70"
        >
          {preparandoGrabacion ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5" />
          )}
          {preparandoGrabacion ? "Preparando grabación" : "Grabar y Descargar Reel"}
        </button>
      </div>

      {errorGrabacion && (
        <p role="alert" className="max-w-md text-center font-mono text-[11px] text-red-400">
          {errorGrabacion}
        </p>
      )}
    </main>
  )
}
