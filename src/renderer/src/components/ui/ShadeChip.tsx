import { shadeCode, shadeHex } from '@shared/smile'
import { VITA_SHADES } from '../../config/vita'
import { SHADE_DISPLAY } from '../TreatmentPlan/smile/faceData'
import { dieShadeOf } from '../../config/dieShades'

interface ShadeChipProps {
  shade: string | null
  size?: 'sm' | 'md'
}

export function ShadeChip({ shade, size = 'sm' }: ShadeChipProps) {
  if (!shade) return null

  // Stump shades reuse this chip, so ND codes have to resolve too — otherwise
  // an ND8 stump renders with the default light-tooth swatch, which is the one
  // thing that shade is telling you it is not.
  // A saved code the pickers no longer offer (BL2, typed "0m1") as the shade it is read as.
  const hex = VITA_SHADES.find(s => s.code === shade)?.hex
    ?? (shadeCode(shade) ? shadeHex(shade, SHADE_DISPLAY) : undefined)
    ?? dieShadeOf(shade)?.hex
    ?? '#F5E6C8'

  // The 2026 look: the shade's own colour as a dot, its code beside it.
  return (
    <span className={`inline-flex items-center gap-1.5 font-semibold text-ink ${size === 'sm' ? 'text-[13px]' : 'text-sm'}`} data-shade>
      <span
        className="rounded-full inline-block flex-shrink-0"
        style={{
          width: size === 'sm' ? 10 : 12,
          height: size === 'sm' ? 10 : 12,
          backgroundColor: hex,
          border: '1px solid rgba(0,0,0,0.15)'
        }}
      />
      {shade}
    </span>
  )
}
