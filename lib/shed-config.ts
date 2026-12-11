export type ShedType = "gable" | "shed" | "gable_portico" | "gable_varillas" | "shed_varillas" // dos aguas / una agua / pórtico / varillas
export type SheetType = "t101" | "sinusoidal"
export type WallSheetType = "same" | "t101" | "sinusoidal"
export type RoofColor = "cincalum" | "negro"
export type EnvironmentType = "day" | "afternoon" | "night"
export type LateralType = "abierto" | "chapa" | "muro"
export type LateralSide = "izquierdo" | "derecho"

export interface ShedConfig {
  type: ShedType
  width: number // ancho (m)
  length: number // largo (m)
  height: number // altura libre (m)
  sheet: SheetType
  wallSheet: WallSheetType
  color: RoofColor
  colorChapa?: "cincalum" | "negro"
  environment: EnvironmentType
  walls: boolean // cerramientos laterales (compatibilidad)
  wallLeft?: boolean // cerramiento lateral izquierdo (compatibilidad)
  wallRight?: boolean // cerramiento lateral derecho (compatibilidad)
  lateralIzquierdo?: LateralType // abierto / chapa / muro existente
  lateralDerecho?: LateralType // abierto / chapa / muro existente
  frente?: LateralType // abierto / chapa / muro existente (tímpano frontal)
  fondo?: LateralType // abierto / chapa / muro existente (tímpano trasero)
  wallFront?: boolean // cerramiento frontal / tímpano (compatibilidad)
  wallBack?: boolean // cerramiento trasero / tímpano (compatibilidad)
  doorsCount?: number // cantidad de puertas de acceso peatonal
  puertasPeatonales?: number // alias compatibilidad
  doors?: number // alias compatibilidad
  gate: boolean // portón frontal
  gateBack: boolean // portón trasero
  centralColumns?: boolean // columnas intermedias de apoyo (1 agua)
  tensores?: boolean // cruces de San Andrés / tirantes de arriostramiento
}

export const DEFAULT_CONFIG: ShedConfig = {
  type: "gable",
  width: 15,
  length: 20,
  height: 5,
  sheet: "t101",
  wallSheet: "same",
  color: "cincalum",
  colorChapa: "cincalum",
  environment: "day",
  walls: false,
  wallLeft: false,
  wallRight: false,
  lateralIzquierdo: "abierto",
  lateralDerecho: "abierto",
  frente: "abierto",
  fondo: "abierto",
  wallFront: false,
  wallBack: false,
  // Las puertas peatonales son opt-in: el configurador público no las ofrece,
  // así que toda cotización nueva arranca sin puertas.
  doorsCount: 0,
  puertasPeatonales: 0,
  doors: 0,
  gate: false,
  gateBack: false,
  centralColumns: false,
  // Los tensores de arriostramiento vienen incluidos por defecto: el usuario
  // puede excluirlos desde el configurador o el cotizador.
  tensores: true,
}

export const LATERAL_LABEL: Record<LateralType, string> = {
  abierto: "Abierto",
  chapa: "Cerrado con chapa",
  muro: "Muro existente",
}

export const LATERAL_DESCRIPTION: Record<LateralType, string> = {
  abierto: "Con columnas metálicas",
  chapa: "Cerrado con chapa y columnas metálicas",
  muro: "Apoyo de techo sin columnas ni chapa",
}

export const LATERAL_SHORT_LABEL: Record<LateralType, string> = {
  abierto: "Abierto",
  chapa: "Chapa",
  muro: "Muro",
}

export const EXTREMO_DESCRIPTION: Record<LateralType, string> = {
  abierto: "Sin cerramiento en el tímpano",
  chapa: "Cerrado con chapa en el tímpano",
  muro: "Muro existente en el tímpano",
}

export interface LateralConfig {
  lateralIzquierdo?: unknown
  lateralDerecho?: unknown
  frente?: unknown
  fondo?: unknown
  wallLeft?: unknown
  wallRight?: unknown
  wallFront?: unknown
  wallBack?: unknown
  walls?: unknown
}

function asLateralType(value: unknown): LateralType | null {
  return value === "abierto" || value === "chapa" || value === "muro" ? value : null
}

/**
 * Estado efectivo de un lateral.
 *
 * Las configuraciones nuevas guardan `lateralIzquierdo` / `lateralDerecho`.
 * Las viejas sólo tenían los booleanos `wallLeft` / `wallRight` (o `walls`
 * para ambos), que se interpretan como cerramiento con chapa.
 */
export function getLateral(
  config: LateralConfig | null | undefined,
  side: LateralSide,
): LateralType {
  const explicit = asLateralType(
    side === "izquierdo" ? config?.lateralIzquierdo : config?.lateralDerecho,
  )
  if (explicit) return explicit

  const wall = side === "izquierdo" ? config?.wallLeft : config?.wallRight
  if (wall) return "chapa"
  if (config?.walls && !config?.wallLeft && !config?.wallRight) return "chapa"
  return "abierto"
}

/**
 * Cambia un lateral y mantiene sincronizados los booleanos viejos: sólo el
 * estado `chapa` cuenta como cerramiento para el cómputo y los planos.
 */
export function withLateral(
  config: ShedConfig,
  side: LateralSide,
  value: LateralType,
): ShedConfig {
  const lateralIzquierdo = side === "izquierdo" ? value : getLateral(config, "izquierdo")
  const lateralDerecho = side === "derecho" ? value : getLateral(config, "derecho")
  return {
    ...config,
    lateralIzquierdo,
    lateralDerecho,
    wallLeft: lateralIzquierdo === "chapa",
    wallRight: lateralDerecho === "chapa",
    walls: lateralIzquierdo === "chapa" || lateralDerecho === "chapa",
  }
}

/**
 * Estado efectivo del tímpano frontal.
 *
 * `frente` es el formato nuevo; `wallFront` el booleano viejo (chapa).
 */
export function getFrente(config: LateralConfig | null | undefined): LateralType {
  const explicit = asLateralType(config?.frente)
  if (explicit) return explicit
  return config?.wallFront ? "chapa" : "abierto"
}

/**
 * Estado efectivo del tímpano trasero.
 *
 * `fondo` es el formato nuevo; `wallBack` el booleano viejo (chapa). Las
 * configuraciones muy viejas usaban `walls` para cerrar también el fondo.
 */
export function getFondo(config: LateralConfig | null | undefined): LateralType {
  const explicit = asLateralType(config?.fondo)
  if (explicit) return explicit
  if (config?.wallBack) return "chapa"
  if (config?.walls && !config?.wallLeft && !config?.wallRight) return "chapa"
  return "abierto"
}

/** Cambia el frente y sincroniza el booleano viejo de chapa. */
export function withFrente(config: ShedConfig, value: LateralType): ShedConfig {
  return { ...config, frente: value, wallFront: value === "chapa" }
}

/** Cambia el fondo y sincroniza el booleano viejo de chapa. */
export function withFondo(config: ShedConfig, value: LateralType): ShedConfig {
  return { ...config, fondo: value, wallBack: value === "chapa" }
}

/**
 * Cantidad de puertas peatonales normalizada.
 *
 * `doorsCount`, `puertasPeatonales` y `doors` conviven por compatibilidad con
 * configuraciones viejas. Cualquier valor inválido, negativo o con decimales se
 * descarta; el configurador público nunca debe aportar puertas por defecto.
 */
export function getDoorsCount(
  config:
    | Pick<ShedConfig, "doorsCount" | "puertasPeatonales" | "doors">
    | null
    | undefined,
): number {
  const raw = config?.doorsCount ?? config?.puertasPeatonales ?? config?.doors ?? 0
  const count = Number(raw)
  return Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0
}

/** Devuelve la configuración con los tres alias de puertas sincronizados. */
export function withDoorsCount(config: ShedConfig, count: number): ShedConfig {
  const doors = getDoorsCount({ doorsCount: count })
  return {
    ...config,
    doorsCount: doors,
    puertasPeatonales: doors,
    doors,
  }
}

/**
 * Tensores de arriostramiento (cruces de San Andrés en los laterales).
 * Los presupuestos viejos no guardaban el campo: se interpretan como incluidos.
 */
export function getTensores(config: Pick<ShedConfig, "tensores"> | null | undefined): boolean {
  return config?.tensores !== false
}

/** Cantidad de tirantes: dos diagonales por lateral metálico. */
export function getTensoresCantidad(config: ShedConfig): number {
  if (!getTensores(config)) return 0
  const izquierdo = getLateral(config, "izquierdo") === "muro" ? 0 : 2
  const derecho = getLateral(config, "derecho") === "muro" ? 0 : 2
  return izquierdo + derecho
}

export const DEFAULT_SHED_CONFIG = DEFAULT_CONFIG

export const LIMITS = {
  width: { min: 8, max: 50, step: 1 },
  length: { min: 10, max: 200, step: 1 },
  height: { min: 4, max: 8, step: 0.5 },
}

export const COLOR_HEX: Record<RoofColor, string> = {
  cincalum: "#A8B2B9",
  negro: "#222222",
}

export const COLOR_LABEL: Record<RoofColor, string> = {
  cincalum: "Cincalum (Plateado)",
  negro: "Negro Mate",
}

export const SHEET_LABEL: Record<SheetType, string> = {
  t101: "Cincalum T-110 (Cal. 25)",
  sinusoidal: "Sinusoidal (Cal. 25)",
}

export const TYPE_LABEL: Record<ShedType, string> = {
  gable: "2 Aguas (Triangular Perfil C)",
  gable_portico: "2 Aguas (Rectangular Perfil C)",
  shed: "1 Agua (Triangular Perfil C)",
  gable_varillas: "2 Aguas (Varilla Ø16/12)",
  shed_varillas: "1 Agua (Varilla Ø16/12)",
}

/**
 * Título comercial uniforme para presupuestos y registros del CRM.
 * Centralizarlo evita que el configurador, el cotizador y el CRM guarden
 * variantes distintas del nombre de la tipología.
 */
export function buildQuoteTitle(config: Pick<ShedConfig, "type" | "width" | "length">): string {
  return `TINGLADO ${config.width}X${config.length} ${TYPE_LABEL[config.type]}`
}

// Roof pitch (approx) used both for geometry and area math
export const PITCH_DEG = 12
const PITCH_RAD = (PITCH_DEG * Math.PI) / 180

export interface Computo {
  columnas: number
  cabreadas: number
  frames: number
  bays: number
  superficieTecho: number
  superficiePlanta: number
  correas: number
  tensores: number
}

export function computeMateriales(config: ShedConfig): Computo {
  const { width, length, type } = config

  // Un pórtico cada ~5 m
  const bays = Math.max(2, Math.round(length / 5))
  const frames = bays + 1

  // Cada pórtico transversal lleva 2 columnas reticuladas
  let columnas = frames * 2
  if (type === "shed" && config.centralColumns) {
    columnas += frames
  }
  const cabreadas = frames

  const superficiePlanta = width * length

  // Superficie de techo considerando la pendiente
  let superficieTecho: number
  let correas: number
  if (type === "gable" || type === "gable_portico" || type === "gable_varillas") {
    // dos faldones: ancho inclinado total = width / cos(pitch)
    const slopeLen = (width / 2) / Math.cos(PITCH_RAD)
    superficieTecho = length * (slopeLen * 2)
    const n = Math.max(3, Math.min(40, Math.round(slopeLen / 1.6)))
    correas = (n + 1) * 2
  } else {
    const shedRise = width * Math.tan((8 * Math.PI) / 180)
    const ang = Math.atan(shedRise / width)
    const slopeLen = width / Math.cos(ang)
    superficieTecho = length * slopeLen
    const n = Math.max(3, Math.min(40, Math.round(slopeLen / 1.6)))
    correas = n + 1
  }

  return {
    columnas,
    cabreadas,
    frames,
    bays,
    superficiePlanta: Math.round(superficiePlanta),
    superficieTecho: Math.round(superficieTecho),
    correas,
    tensores: getTensoresCantidad(config),
  }
}

const WHATSAPP_NUMBER = "5493743487728" // 03743-487728

export function buildWhatsAppMessage(
  config: ShedConfig,
  client?: { name: string; phone: string; email: string }
): string {
  const { width, length, height, type, color, sheet } = config
  const computo = computeMateriales(config)
  const doorsCount = getDoorsCount(config)
  const lateralIzquierdo = getLateral(config, "izquierdo")
  const lateralDerecho = getLateral(config, "derecho")
  const frente = getFrente(config)
  const fondo = getFondo(config)

  const extras: string[] = []
  if (lateralIzquierdo === "chapa" && lateralDerecho === "chapa") {
    extras.push("con cerramientos laterales en ambos lados")
  } else if (lateralIzquierdo === "chapa") {
    extras.push("con cerramiento lateral izquierdo")
  } else if (lateralDerecho === "chapa") {
    extras.push("con cerramiento lateral derecho")
  }

  if (lateralIzquierdo === "muro" && lateralDerecho === "muro") {
    extras.push("apoyado sobre muros existentes en ambos laterales")
  } else if (lateralIzquierdo === "muro") {
    extras.push("apoyado sobre muro existente en el lateral izquierdo")
  } else if (lateralDerecho === "muro") {
    extras.push("apoyado sobre muro existente en el lateral derecho")
  }

  if (frente === "chapa" && fondo === "chapa") {
    extras.push("con cerramiento frente y fondo")
  } else if (frente === "chapa") {
    extras.push("con cerramiento frontal")
  } else if (fondo === "chapa") {
    extras.push("con cerramiento trasero")
  }

  if (frente === "muro" && fondo === "muro") {
    extras.push("apoyado sobre muros existentes en frente y fondo")
  } else if (frente === "muro") {
    extras.push("apoyado sobre muro existente en el frente")
  } else if (fondo === "muro") {
    extras.push("apoyado sobre muro existente en el fondo")
  }

  if (doorsCount > 0) {
    extras.push(`con ${doorsCount} puerta(s) de acceso peatonal`)
  }

  if (config.gate && config.gateBack) {
    extras.push("con portón pasante (Frente y Fondo)")
  } else if (config.gate) {
    extras.push("con portón frontal")
  } else if (config.gateBack) {
    extras.push("con portón trasero")
  }
  const extrasTxt = extras.length ? ` ${extras.join(" y ")}` : ""

  let msg = `¡Hola SANSER Metalúrgica! `
  if (client) {
    msg += `Soy ${client.name} y quisiera solicitar un presupuesto formal con los siguientes detalles:\n\n`
  } else {
    msg += `Quisiera cotizar un tinglado con los siguientes detalles:\n\n`
  }

  msg += `*DATOS TÉCNICOS:*\n`
  msg += `- Tipología: ${TYPE_LABEL[type]}\n`
  msg += `- Dimensiones: ${width}m (Ancho) x ${length}m (Largo) x ${height}m (Altura libre)\n`
  msg += `- Cubierta: Chapa ${SHEET_LABEL[sheet]} (Color: ${COLOR_LABEL[color]})\n`
  msg += `- Lateral Izquierdo: ${LATERAL_LABEL[lateralIzquierdo]}\n`
  msg += `- Lateral Derecho: ${LATERAL_LABEL[lateralDerecho]}\n`
  msg += `- Frente: ${LATERAL_LABEL[frente]}\n`
  msg += `- Fondo: ${LATERAL_LABEL[fondo]}\n`
  if (doorsCount > 0) {
    msg += `- Puertas de acceso: ${doorsCount} unid. (0.90x2.05m)\n`
  }
  msg += `- Portón frontal: ${config.gate ? "Sí" : "No"}\n`
  msg += `- Portón trasero: ${config.gateBack ? "Sí" : "No"}\n`
  msg += `- Tensores de arriostramiento: ${getTensores(config) ? "Sí" : "No"}\n`

  if (client) {
    msg += `\n*MIS DATOS DE CONTACTO:*\n`
    msg += `- Nombre: ${client.name}\n`
    msg += `- Teléfono: ${client.phone}\n`
    msg += `- Email: ${client.email?.trim() ? client.email.trim() : "No especificado"}\n`
  }

  return msg
}

export function buildWhatsAppUrl(config: ShedConfig): string {
  const message = buildWhatsAppMessage(config)
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`
}

// ─── Secuencia de montaje ────────────────────────────────────────────────────

export interface PasoMontaje {
  paso: number
  titulo: string
  descripcion: string
  categoria: string
}

/**
 * Genera la secuencia de montaje paso a paso para el tinglado configurado.
 * Los pasos base (cimentación, estructura, cubierta) siempre aparecen.
 * Los pasos de cerramientos, portones y puertas se suman solo si están activos.
 */
export function getGuiaMontaje(config: ShedConfig): PasoMontaje[] {
  const { width, length, height, type } = config
  const isUnAgua = type === "shed" || type === "shed_varillas"
  const isVarillas = type === "gable_varillas" || type === "shed_varillas" || String(type).includes("varilla")

  const tipoLabel = TYPE_LABEL[type]
  const numPorticos = Math.ceil(length / 5) + 1
  const { correas, columnas, superficieTecho } = computeMateriales(config)

  const lateralIzquierdo = getLateral(config, "izquierdo")
  const lateralDerecho = getLateral(config, "derecho")
  const hasLeft  = lateralIzquierdo === "chapa"
  const hasRight = lateralDerecho === "chapa"
  const hasFront = getFrente(config) === "chapa"
  const hasBack  = getFondo(config) === "chapa"
  const doorsCount = getDoorsCount(config)
  const hasDoors = doorsCount > 0
  const hasGate  = Boolean(config.gate)
  const hasGateBack = Boolean(config.gateBack)

  const pasos: PasoMontaje[] = [
    {
      paso: 1,
      titulo: "Replanteo y Pozos de Cimentación",
      descripcion: "Marcar los ejes de los pórticos cada ~5 m a lo largo de la nave. Excavación de pozos/zapatas aisladas para el empotramiento directo de las columnas (o preparación para placas base si existe platea). Nivelación previa al hormigonado.",
      categoria: "Civil",
    },
    {
      paso: 2,
      titulo: isVarillas
        ? "Columnas Reticuladas de Varillas (Cordones Ø16 y Diagonales Ø12)"
        : "Montaje de Columnas Reticuladas",
      descripcion: isVarillas
        ? "Izar, aplomar y posicionar las columnas reticuladas de varillas (cordones de Ø16 mm y diagonales de Ø12 mm, con +1 m de prolongación estructural para enterrar en zapata de hormigón, o abulonado sobre placa base si aplica). Apuntalar provisoriamente."
        : "Izar, aplomar y posicionar las columnas reticuladas en perfil C (con +1 m de prolongación estructural para enterrar en zapata de hormigón, o abulonado sobre placa base si aplica). Apuntalar provisoriamente.",
      categoria: "Estructura",
    },
    {
      paso: 3,
      titulo: isVarillas
        ? "Cabreadas Reticuladas de Varillas (Cordones Ø16 y Diagonales Ø12)"
        : `Izado de Cabreadas — ${tipoLabel}`,
      descripcion: isVarillas
        ? `Montar los ${numPorticos} pórticos transversales de cabreadas reticuladas de varillas (cordones de Ø16 mm y diagonales de Ø12 mm) sobre las columnas${isUnAgua ? " (inclinación 8°)" : " (pendiente 12°)"}. Colocar arriostramientos laterales y jabalcones para rigidizar la estructura en 3D.`
        : `Montar los ${numPorticos} pórticos transversales de cabreadas en perfil C sobre las columnas${isUnAgua ? " (inclinación 8°)" : " (pendiente 12°)"}. Colocar arriostramientos laterales y cruces de San Andrés para rigidizar la estructura en 3D.`,
      categoria: "Estructura",
    },
    {
      paso: 4,
      titulo: "Colocación de Correas de Techo",
      descripcion: "Instalar líneas de correas en perfil C a lo largo de toda la cubierta, espaciadas a ~1.0 m sobre las cabreadas, asegurando la rigidez longitudinal del galpón y el apoyo óptimo de las chapas.",
      categoria: "Estructura",
    },
    {
      paso: 5,
      titulo: "Montaje de Cubierta de Chapa",
      descripcion: `Colocar chapas ${SHEET_LABEL[config.sheet]} sobre las correas, cubriendo una superficie de ${superficieTecho} m². Fijar con tornillos autoperforantes y arandela de neoprene vulcanizada en cada cresta.`,
      categoria: "Cubierta",
    },
  ]

  let numeroPaso = 6

  // Si la variante se cotiza sin tensores, el paso de cabreadas lo aclara para
  // que la guía de montaje no pida instalar cruces que no van en el pedido.
  if (!getTensores(config)) {
    pasos[2] = {
      ...pasos[2],
      descripcion: `${pasos[2].descripcion} Esta variante se entrega sin tensores de arriostramiento: la rigidización se resuelve con los pórticos y las correas.`,
    }
  }

  // Cerramientos laterales
  if (hasLeft || hasRight) {
    const lados = [hasLeft && "izquierdo", hasRight && "derecho"].filter(Boolean).join(" y ")
    const supLateral = Math.round(length * height)
    pasos.push({
      paso: numeroPaso++,
      titulo: `Cerramiento lateral${hasLeft && hasRight ? "es" : ""} (${lados})`,
      descripcion: `Instalar correas verticales C 80×40 galvanizadas cada ~1 m en el/los lateral/es. Colocar chapas verticales ${SHEET_LABEL[config.sheet]} en el cerramiento ${lados} (superficie aprox. ${hasLeft && hasRight ? supLateral * 2 : supLateral} m²). Montar tapajuntas en los vértices.`,
      categoria: "Cerramientos",
    })
  }

  // Tímpanos frontales / traseros
  if (hasFront || hasBack) {
    const lados = [hasFront && "frontal", hasBack && "trasero"].filter(Boolean).join(" y ")
    const flecha = isUnAgua ? (width * Math.tan((8 * Math.PI) / 180)) : ((width / 2) * Math.tan((12 * Math.PI) / 180))
    const supGable = Math.round((width * height) + ((width * flecha) / 2))
    pasos.push({
      paso: numeroPaso++,
      titulo: `Tímpano${hasFront && hasBack ? "s" : ""} (${lados})`,
      descripcion: `Completar el cierre perimetral con el/los tímpano/s ${lados}. Trazar y cortar la chapa siguiendo el perfil del techo (superficie unitaria aprox. ${supGable} m²). Asegurar las esquinas con tapajuntas de chapa plegada.`,
      categoria: "Cerramientos",
    })
  }

  // Portón frontal
  if (hasGate) {
    pasos.push({
      paso: numeroPaso++,
      titulo: "Portón de acceso frontal",
      descripcion: `Instalar el portón vehicular frontal con sus rieles, rodamientos y contrapesos (o bisagras, según modelo). El portón va sobre guías embebidas en el contrapiso; verificar nivel horizontal y verticalidad del marco antes de soldar definitivo.`,
      categoria: "Aberturas",
    })
  }

  // Portón trasero
  if (hasGateBack) {
    pasos.push({
      paso: numeroPaso++,
      titulo: "Portón de acceso trasero",
      descripcion: `Instalar el portón vehicular trasero (galpón pasante). Alinear con el portón frontal para garantizar paso libre. Verificar que ambos portones operen libremente antes de la entrega.`,
      categoria: "Aberturas",
    })
  }

  // Puertas peatonales
  if (hasDoors) {
    const cnt = doorsCount
    pasos.push({
      paso: numeroPaso++,
      titulo: `Puerta${cnt > 1 ? "s" : ""} peatonal${cnt > 1 ? "es" : ""} (${cnt} unid.)`,
      descripcion: `Montar ${cnt} puerta${cnt > 1 ? "s" : ""} de acceso peatonal (0.90 × 2.05 m) con marco metálico reforzado, bisagras y cerradura de seguridad. Ajustar holguras de hoja antes de entrega.`,
      categoria: "Aberturas",
    })
  }


  return pasos
}

// ─── Videos explicativos de montaje ──────────────────────────────────────────

export interface MontajeVideoInfo {
  src: string
  fallbackSrc: string
  filename: string
  fallbackFilename: string
  label: string
  hasCerramientos: boolean
  hasPorton: boolean
  hasPuertas: boolean
}

/**
 * Selecciona la variante del video explicativo según la configuración completa
 * del tinglado: tipología base, presencia de cerramientos y aberturas.
 * Si la variante específica no existe en disco, el visor realiza un fallback fluido
 * a fallbackSrc (la versión genérica de la estructura).
 */
export function getMontajeVideo(config: ShedConfig): MontajeVideoInfo {
  const { type } = config
  const isUnAgua = type === "shed" || type === "shed_varillas"
  const isPortico = type === "gable_portico"

  const hasCerramientos = Boolean(
    getLateral(config, "izquierdo") === "chapa" ||
    getLateral(config, "derecho") === "chapa" ||
    getFrente(config) === "chapa" ||
    getFondo(config) === "chapa"
  )
  const hasPorton = Boolean(config.gate || config.gateBack)
  const hasPuertas = getDoorsCount(config) > 0
  const hasAberturas = hasPorton || hasPuertas

  // Tipología base
  let baseSlug = "2-aguas"
  if (isUnAgua) {
    baseSlug = "1-agua"
  } else if (isPortico) {
    baseSlug = "2-aguas-portico"
  }
  const baseLabel = TYPE_LABEL[type] ?? "Tinglado"

  const fallbackFilename = isUnAgua ? "1-agua.mp4" : "2-aguas.mp4"
  const fallbackSrc = `/videos/montaje/${fallbackFilename}`

  // Variante específica según cerramientos y aberturas
  let variantSlug = baseSlug
  let variantDesc = "Estructura abierta"

  if (hasCerramientos && hasAberturas) {
    variantSlug = `${baseSlug}-con-cerramiento-y-aberturas`
    variantDesc = "Con cerramientos y aberturas"
  } else if (hasCerramientos) {
    variantSlug = `${baseSlug}-con-cerramiento`
    variantDesc = "Con cerramiento perimetral"
  } else if (hasAberturas) {
    variantSlug = `${baseSlug}-con-aberturas`
    variantDesc = "Con portón / puertas de acceso"
  }

  const filename = `${variantSlug}.mp4`
  const src = `/videos/montaje/${filename}`
  const label = `${baseLabel} (${variantDesc})`

  return {
    src,
    fallbackSrc,
    filename,
    fallbackFilename,
    label,
    hasCerramientos,
    hasPorton,
    hasPuertas,
  }
}

export const CONTACT = {
  phoneDisplay: "03743-487728",
  phoneSecondaryDisplay: "03743-448876",
  phoneSecondaryRaw: "+543743448876",
  whatsappSecondaryBase: `https://wa.me/543743448876`,
  phoneRaw: WHATSAPP_NUMBER,
  whatsappBase: `https://wa.me/${WHATSAPP_NUMBER}`,
  address: "Ecuador 811, Jardín América, Misiones, Argentina.",
  email: "sansermetalurgica@gmail.com",
}
