import svgToTinyDataUri from "mini-svg-data-uri";
import { lookup } from 'mrmime-like-vite'

export function bufferToDataURL(name: string, b: Buffer) {
    if (/\.svg$/i.test(name)) return svgToTinyDataUri(b.toString())
    return `data:${lookup(name) ?? 'application/octet-stream'};base64,${b.toString('base64')}`
}
