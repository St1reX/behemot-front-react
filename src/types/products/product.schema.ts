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
  ean: z.string().trim().min(1, 'Uzupełnij kod EAN.'),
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

const requiredText = z.string().trim().min(1, 'Uzupełnij to pole.')
const requiredId = z.uuid('Wybierz pozycję z listy.')
const requiredNumber = requiredText.pipe(decimalInput)

export const productCreateExamplePhotoUrl = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/Cheetah_Umfolozi_SouthAfrica_MWegmann.jpg/1280px-Cheetah_Umfolozi_SouthAfrica_MWegmann.jpg?utm_source=pl.wikipedia.org&utm_campaign=imageinfo&utm_content=thumbnail'
const productCreatePhotoFileSchema = z.file().min(1, 'Plik zdjęcia jest pusty.').max(10 * 1024 * 1024, 'Zdjęcie może mieć najwyżej 10 MB.')
  .mime(['image/jpeg', 'image/png', 'image/webp'], 'Wybierz zdjęcie w formacie JPG, PNG lub WebP.')
  .refine((file) => /\.(jpe?g|png|webp)$/i.test(file.name), 'Wybierz plik z rozszerzeniem JPG, PNG lub WebP.')
const productPhotosSchema = z.array(z.union([productCreatePhotoFileSchema, z.url({ protocol: /^https?$/ })]))
  .min(1, 'Dodaj co najmniej jedno zdjęcie produktu.').max(20, 'Dodaj najwyżej 20 zdjęć.')

export const productCreateDetailsSchema = productDetailsSchema.required().extend({
  customName: requiredText.max(255, 'Nazwa może mieć najwyżej 255 znaków.'),
  sku: requiredText,
  internalNote: requiredText,
  warehouseLocation: requiredText,
  price: requiredNumber.pipe(decimal),
  quantity: requiredNumber.pipe(z.number().int('Podaj pełną liczbę sztuk.').min(0).max(2147483647)),
  side: z.string().pipe(z.enum(PRODUCT_SIDES, 'Wybierz stronę produktu.')),
  weight: requiredNumber.pipe(z.number().positive().max(9999.999).multipleOf(0.001)),
  length: requiredNumber.pipe(dimension),
  width: requiredNumber.pipe(dimension),
  height: requiredNumber.pipe(dimension),
  warehouseId: requiredId,
  departmentId: requiredId,
  producerId: requiredId,
  listingTemplateId: requiredId,
  photos: productPhotosSchema.refine((photos): boolean => photos.every((photo) => typeof photo !== 'string' || photo === productCreateExamplePhotoUrl),
    'Wybierz pliki zdjęć produktu.'),
})

export const productEditDetailsSchema = productCreateDetailsSchema.extend({ photos: productPhotosSchema })
export const productCreateListingPreviewSchema = productCreateDetailsSchema.omit({ internalNote: true, warehouseId: true, photos: true })

export type ProductCreateDetailsForm = z.input<typeof productCreateDetailsSchema>
export type ProductCreateDetails = z.output<typeof productCreateDetailsSchema>
export type ProductCreateListingPreviewInput = z.output<typeof productCreateListingPreviewSchema> & {
  carModelId: string
  carGenerationId: string | null
}
