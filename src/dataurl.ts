import svgToTinyDataUri from "mini-svg-data-uri";
import { lookup } from 'mrmime'

export function bufferToDataURL(name: string, b: Buffer) {
    if (/\.svg$/i.test(name)) return svgToTinyDataUri(b.toString())
    const mime = lookup(name) ?? (/\.ico$/i.test(name) ? 'image/x-icon' : 'application/octet-stream')
    return `data:${mime};base64,${b.toString('base64')}`
}
