import type { Metadata } from "next"

// Página interna para grabar contenido: no se enlaza ni se indexa.
export const metadata: Metadata = {
  title: "Reel Mapa",
  robots: {
    index: false,
    follow: false,
  },
}

export default function ReelMapaLayout({ children }: { children: React.ReactNode }) {
  return children
}
