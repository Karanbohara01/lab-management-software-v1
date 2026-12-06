/**
 * @deprecated The signature pad is shared by every consent form, so it now lives in
 * `@/components/ui/SignaturePad`. This re-export is kept for one release so existing imports keep
 * resolving; import from the new path in new code.
 */
export { SignaturePad } from '@/components/ui/SignaturePad';
export type { SignaturePadProps } from '@/components/ui/SignaturePad';
