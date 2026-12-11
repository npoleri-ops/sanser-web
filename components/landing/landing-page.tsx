"use client"

import { useState, useEffect } from "react"
import Image from "next/image"
import dynamic from "next/dynamic"
import { ArrowRight, Boxes, MessageCircle } from "lucide-react"
import { Footer } from "@/components/site/footer"
import { Button } from "@/components/ui/button"
import { openWhatsAppModal } from "@/components/site/whatsapp-modal"
import { RoofTrussBlueprint } from "@/components/landing/roof-truss-blueprint"
import { ContactForm } from "@/components/landing/contact-form"
import { ServiciosSection } from "@/components/landing/servicios-section"

// Dynamic import: never run HeroScene on the server (Three.js / WebGL)
const HeroScene = dynamic(
  () => import("@/components/three/hero-scene").then((m) => ({ default: m.HeroScene })),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#0d0e11]" /> },
)


import { ObrasSection } from "@/components/landing/obras-section"
import { MapaFederal } from "@/components/landing/mapa-federal"

export function LandingPage({ onGoEditor }: { onGoEditor: () => void }) {
  const [canRender3D, setCanRender3D] = useState(false);
  
  useEffect(() => { 
    const timer = setTimeout(() => setCanRender3D(true), 1200); 
    return () => clearTimeout(timer); 
  }, []);

  return (
    <div>
      {/* HERO */}
      <section id="inicio" className="relative min-h-screen w-full overflow-y-auto flex flex-col lg:block lg:h-screen lg:min-h-[640px] lg:overflow-hidden pb-24 lg:pb-0">
        <div className="relative w-full h-[45vh] lg:absolute lg:inset-0 lg:h-auto touch-pan-y shrink-0 bg-[#0d0e11]">
          {canRender3D ? (
            <HeroScene />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <span className="font-mono text-xs uppercase tracking-widest text-[#F97316] animate-pulse">
                Cargando visor 3D...
              </span>
            </div>
          )}
          {/* Mobile bottom fade */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-background to-transparent lg:hidden" />
        </div>
        
        {/* Readability gradient desktop */}
        <div className="pointer-events-none absolute inset-0 hidden lg:block bg-gradient-to-r from-background via-background/70 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 hidden lg:block bg-gradient-to-t from-background to-transparent" />

        <div className="pointer-events-none relative z-10 mx-auto flex flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:h-full lg:max-w-7xl lg:py-0">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#F97316]/40 bg-[#1E293B] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.2em] text-[#F97316]">
              <span className="size-1.5 rounded-full bg-[#F97316] animate-pulse" />
              Tinglados y Galpones a Medida
            </span>
            <h1 className="mt-5 text-balance font-display text-5xl font-700 uppercase leading-[0.95] tracking-tight text-foreground sm:text-6xl lg:text-7xl">
              Estructuras de acero <span className="text-[#F97316]">que aguantan</span>
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
              Diseñamos, fabricamos e instalamos tinglados con perfiles C reticulados.
              Configurá el tuyo en 3D y recibí un presupuesto al instante.
            </p>
            <div className="pointer-events-auto mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                onClick={onGoEditor}
                size="lg"
                className="w-full sm:w-auto gap-2 font-mono text-xs uppercase tracking-wider bg-[#F97316] hover:bg-[#EA580C] text-white"
              >
                <Boxes className="size-4" />
                Diseñar mi Tinglado 3D
              </Button>
              <button
                onClick={(e) => openWhatsAppModal(e)}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-border bg-background/40 px-5 py-3 font-mono text-xs uppercase tracking-wider text-foreground transition-all hover:bg-muted backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <MessageCircle className="size-4 shrink-0" />
                Consultar por WhatsApp
              </button>
            </div>
          </div>
        </div>

      </section>

      {/* NOSOTROS & SERVICIOS */}
      <ServiciosSection />

      {/* OBRAS */}
      <ObrasSection onGoEditor={onGoEditor} />

      {/* ENVÍOS Y MONTAJES A TODO EL PAÍS - MAPA FEDERAL */}
      <MapaFederal onGoEditor={onGoEditor} />

      <ContactForm />
      <Footer />
    </div>
  )
}
