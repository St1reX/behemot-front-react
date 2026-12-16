import { z } from 'zod'
import { PRODUCT_SIDES } from '@/constants/productSides'

const optionalText = z.string().trim().transform((value) => value || null)
const optionalRelation = z.literal('').or(z.uuid()).transform((value) => value || null)
const decimalInput = z.string().trim()
  .refine((value) => !value || /^\d+(?:[.,]\d+)?$/.test(value), 'Podaj liczbę.')
  .transform((value) => value ? Number(value.replace(',', '.')) : null)
const decimal = z.number().min(0, 'Podaj liczbę nieujemną.').max(9999.99, 'Maksymalna wartość to 9999,99.')
  .multipleOf(0.01, 'Podaj maksymalnie dwa miejsca po przecinku.')
const dimension = decimal.positive('Podaj wartość większą od zera.')

export const productDetailsSchema = z.object({
  customName: z.string().trim().max(255, 'Nazwa może mieć najwyżej 255 znaków.').transform((value) => value || null),
  internalNote: optionalText,
  ean: optionalText,
  oem: z.string().transform((value) => value.split(/[,\n]/).map((code) => code.trim()).filter(Boolean)),
  price: decimalInput.pipe(decimal.nullable()),
  side: z.literal('').or(z.enum(PRODUCT_SIDES)).transform((value) => value || null),
  weight: decimalInput.pipe(z.number().positive('Podaj wartość większą od zera.').max(9999.999, 'Maksymalna waga to 9999,999 kg.')
    .multipleOf(0.001, 'Podaj maksymalnie trzy miejsca po przecinku.').nullable()),
  length: decimalInput.pipe(dimension.nullable()),
  width: decimalInput.pipe(dimension.nullable()),
  height: decimalInput.pipe(dimension.nullable()),
  warehouseLocation: optionalText,
  warehouseId: optionalRelation,
  departmentId: optionalRelation,
  producerId: optionalRelation,
}).partial()

export type ProductDetailsFormValues = Required<z.input<typeof productDetailsSchema>>
export type ProductDetailsUpdate = z.output<typeof productDetailsSchema>
