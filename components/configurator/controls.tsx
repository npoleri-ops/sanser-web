"use client"

import { useState, useEffect } from "react"
import { cn } from "@/lib/utils"
import {
  COLOR_HEX,
  COLOR_LABEL,
  EXTREMO_DESCRIPTION,
  LATERAL_DESCRIPTION,
  LATERAL_LABEL,
  LIMITS,
  SHEET_LABEL,
  TYPE_LABEL,
  getFondo,
  getFrente,
  getLateral,
  getTensores,
  withFondo,
  withFrente,
  withLateral,
  type LateralSide,
  type LateralType,
  type RoofColor,
  type SheetType,
  type ShedConfig,
  type ShedType,
  type WallSheetType,
} from "@/lib/shed-config"

interface Props {
  config: ShedConfig
  update: <K extends keyof ShedConfig>(key: K, value: ShedConfig[K]) => void
  updateMany: (patch: Partial<ShedConfig>) => void
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#F97316]">{label}</h3>
      {children}
    </div>
  )
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  preserveCase = false,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  preserveCase?: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-sm border px-3 py-2.5 text-left font-mono text-xs tracking-wider transition-colors",
            preserveCase ? "normal-case" : "uppercase",
            value === o.value
              ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
              : "border-border bg-secondary/40 text-muted-foreground hover:border-[#F97316]/40 hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  unit: string
  onChange: (v: number) => void
}) {
  const [inputValue, setInputValue] = useState<string>(String(value))
  const [isFocused, setIsFocused] = useState(false)

  // Sincronizar el valor cuando cambia externamente (ej: slider, reset) y el input no está en foco
  useEffect(() => {
    if (!isFocused) {
      setInputValue(String(value))
    }
  }, [value, isFocused])

  // Función auxiliar para acotar y redondear al múltiplo del paso permitido
  const clampAndRound = (val: number): number => {
    let clamped = Math.min(Math.max(val, min), max)
    const inv = 1 / step
    clamped = Math.round(clamped * inv) / inv
    const precision = step.toString().split(".")[1]?.length ?? 0
    return Number(clamped.toFixed(precision))
  }

  // Manejo de escritura en el input
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    setInputValue(raw)

    if (raw === "" || raw === "-") return

    const num = parseFloat(raw)
    if (isNaN(num)) return

    // Si supera el máximo permitido al escribir, limitar inmediatamente
    if (num > max) {
      const clamped = max
      setInputValue(String(clamped))
      onChange(clamped)
      return
    }

    // Si ya está dentro del rango permitido [min, max], sincronizar bidireccionalmente en tiempo real
    if (num >= min) {
      onChange(num)
    }
  }

  // Al perder el foco (onBlur), validar límites y formatear
  const handleBlur = () => {
    setIsFocused(false)
    const rawTrimmed = inputValue.trim()

    if (rawTrimmed === "") {
      const clamped = clampAndRound(min)
      setInputValue(String(clamped))
      onChange(clamped)
      return
    }

    const num = parseFloat(rawTrimmed)
    if (isNaN(num)) {
      const clamped = clampAndRound(min)
      setInputValue(String(clamped))
      onChange(clamped)
      return
    }

    const clamped = clampAndRound(num)
    setInputValue(String(clamped))
    onChange(clamped)
  }

  // Atajos de teclado: Enter confirma y desenfoca, Escape restaura, prevenir signos científicos/negativos
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur()
    } else if (e.key === "Escape") {
      setInputValue(String(value))
      e.currentTarget.blur()
    } else if (e.key === "e" || e.key === "E" || e.key === "+" || e.key === "-") {
      e.preventDefault()
    }
  }

  // Desplazamiento del slider
  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value)
    setInputValue(String(val))
    onChange(val)
  }

  const inputId = `dim-${label.toLowerCase().replace(/[^a-z0-9]/g, "-")}`

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-muted-foreground cursor-pointer select-none"
        >
          {label}
        </label>
        <div className="flex items-center rounded-sm border border-border/80 bg-secondary/40 px-2 py-0.5 transition-colors hover:border-[#F97316]/50 focus-within:border-[#F97316] focus-within:bg-secondary/70 focus-within:ring-1 focus-within:ring-[#F97316]/40">
          <input
            id={inputId}
            type="number"
            min={min}
            max={max}
            step={step}
            value={inputValue}
            onChange={handleInputChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            onFocus={(e) => {
              setIsFocused(true)
              e.target.select()
            }}
            onWheel={(e) => e.currentTarget.blur()}
            aria-label={`${label} en ${unit}`}
            className="w-14 bg-transparent text-right font-mono text-sm font-semibold text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="ml-1 select-none font-mono text-xs font-semibold text-[#F97316]">
            {unit}
          </span>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={handleSliderChange}
        aria-label={`Slider de ${label}`}
        style={{ accentColor: "#F97316" }}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-secondary"
      />
      <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground">
        <span>
          {min}
          {unit}
        </span>
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  )
}

function Toggle({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string
  desc: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-sm border border-border bg-secondary/40 px-3 py-2.5 text-left transition-colors hover:border-[#F97316]/40"
    >
      <span>
        <span className="block text-sm text-foreground">{label}</span>
        <span className="block text-xs text-muted-foreground">{desc}</span>
      </span>
      <span
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors",
          checked ? "bg-[#F97316]" : "bg-muted",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-5 rounded-full bg-background transition-transform",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </span>
    </button>
  )
}

function LateralPicker({
  label,
  value,
  onChange,
  descriptions = LATERAL_DESCRIPTION,
}: {
  label: string
  value: LateralType
  onChange: (v: LateralType) => void
  descriptions?: Record<LateralType, string>
}) {
  const options: { value: LateralType; label: string }[] = [
    { value: "abierto", label: "Abierto" },
    { value: "chapa", label: "Chapa" },
    { value: "muro", label: "Muro" },
  ]

  return (
    <div className="rounded-sm border border-border bg-secondary/40 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm text-foreground">{label}</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider",
            value === "chapa"
              ? "bg-[#F97316]/15 text-[#F97316]"
              : value === "muro"
                ? "bg-stone-500/20 text-stone-600 dark:text-stone-300"
                : "bg-muted text-muted-foreground",
          )}
        >
          {LATERAL_LABEL[value]}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "rounded-sm border px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors",
              value === o.value
                ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
                : "border-border bg-background/40 text-muted-foreground hover:border-[#F97316]/40 hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{descriptions[value]}</p>
    </div>
  )
}

export function Controls({ config, update, updateMany }: Props) {
  const setLateral = (side: LateralSide, value: LateralType) => {
    const next = withLateral(config, side, value)
    updateMany({
      lateralIzquierdo: next.lateralIzquierdo,
      lateralDerecho: next.lateralDerecho,
      wallLeft: next.wallLeft,
      wallRight: next.wallRight,
      walls: next.walls,
    })
  }

  const setFrente = (value: LateralType) => {
    const next = withFrente(config, value)
    updateMany({ frente: next.frente, wallFront: next.wallFront })
  }

  const setFondo = (value: LateralType) => {
    const next = withFondo(config, value)
    updateMany({ fondo: next.fondo, wallBack: next.wallBack })
  }

  return (
    <div className="space-y-7">
      <Group label="Tipología">
        <Segmented<ShedType>
          value={config.type}
          onChange={(v) => update("type", v)}
          preserveCase
          options={[
            { value: "gable", label: TYPE_LABEL.gable },
            { value: "gable_portico", label: TYPE_LABEL.gable_portico },
            { value: "gable_varillas", label: TYPE_LABEL.gable_varillas },
            { value: "shed", label: TYPE_LABEL.shed },
            { value: "shed_varillas", label: TYPE_LABEL.shed_varillas },
          ]}
        />
      </Group>

      <Group label="Dimensiones">
        <div className="space-y-5">
          <Slider
            label="Ancho"
            unit="m"
            value={config.width}
            min={LIMITS.width.min}
            max={LIMITS.width.max}
            step={LIMITS.width.step}
            onChange={(v) => update("width", v)}
          />
          <Slider
            label="Largo"
            unit="m"
            value={config.length}
            min={LIMITS.length.min}
            max={LIMITS.length.max}
            step={LIMITS.length.step}
            onChange={(v) => update("length", v)}
          />
          <Slider
            label="Altura libre"
            unit="m"
            value={config.height}
            min={LIMITS.height.min}
            max={LIMITS.height.max}
            step={LIMITS.height.step}
            onChange={(v) => update("height", v)}
          />
        </div>
      </Group>

      <Group label="Cubierta y Acabado">
        <div className="space-y-3">
          <div className="space-y-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Techo</span>
            <Segmented<SheetType>
              value={config.sheet}
              onChange={(v) => update("sheet", v)}
              options={[
                { value: "t101", label: SHEET_LABEL.t101 },
                { value: "sinusoidal", label: SHEET_LABEL.sinusoidal },
              ]}
            />
          </div>
          
          <div className="space-y-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Paredes / Cerramientos</span>
            <Segmented<WallSheetType>
              value={config.wallSheet}
              onChange={(v) => update("wallSheet", v)}
              options={[
                { value: "same", label: "Misma que el Techo" },
                { value: "t101", label: "Cincalum T-110 (Cal. 25)" },
                { value: "sinusoidal", label: "Sinusoidal (Cal. 25)" },
              ]}
            />
          </div>

          <div className="pt-2 grid grid-cols-3 gap-2">
            {(Object.keys(COLOR_HEX) as RoofColor[]).map((c) => (
              <button
                key={c}
                onClick={() => update("color", c)}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-sm border p-2 transition-colors",
                  config.color === c ? "border-[#F97316]" : "border-border hover:border-[#F97316]/40",
                )}
              >
                <span
                  className="h-8 w-full rounded-sm border border-border/50"
                  style={{ backgroundColor: COLOR_HEX[c] }}
                />
                <span className="text-center font-mono text-[9px] uppercase leading-tight text-muted-foreground">
                  {COLOR_LABEL[c].split(" ")[0]}
                </span>
              </button>
            ))}
          </div>
        </div>
      </Group>

      <Group label="Estructura">
        <Toggle
          label="Tensores de arriostramiento"
          desc="Cruces de San Andrés con tensores en los laterales metálicos"
          checked={getTensores(config)}
          onChange={(v) => update("tensores", v)}
        />
      </Group>

      <Group label="Cerramientos">
        <div className="space-y-2">
          <LateralPicker
            label="Lateral Izquierdo"
            value={getLateral(config, "izquierdo")}
            onChange={(v) => setLateral("izquierdo", v)}
          />
          <LateralPicker
            label="Lateral Derecho"
            value={getLateral(config, "derecho")}
            onChange={(v) => setLateral("derecho", v)}
          />
          <LateralPicker
            label="Frente / Frontal"
            value={getFrente(config)}
            onChange={setFrente}
            descriptions={EXTREMO_DESCRIPTION}
          />
          <LateralPicker
            label="Fondo / Trasero"
            value={getFondo(config)}
            onChange={setFondo}
            descriptions={EXTREMO_DESCRIPTION}
          />
        </div>
      </Group>

      <Group label="Portones">
        <div className="space-y-2">
          <Toggle
            label="Portón frontal"
            desc="Abertura delantera para acceso de vehículos"
            checked={config.gate}
            onChange={(v) => update("gate", v)}
          />
          <Toggle
            label="Portón trasero"
            desc="Abertura posterior para vehículos (galpón pasante)"
            checked={config.gateBack}
            onChange={(v) => update("gateBack", v)}
          />
        </div>
      </Group>
    </div>
  )
}
