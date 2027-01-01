import type { UserConfig, PluginOption, ResolvedConfig, ConfigPluginContext, ConfigEnv } from "vite"
import type { OutputBundle, OutputAsset, PluginContext } from 'rolldown'
import { defaultTreeAdapter as tree } from 'parse5'
import { attr, setAttr, createElement, parseHTML, serializeHTML } from './html.js'
import { minifyHTML } from './minify-html.js'
import { minifyInlineJS } from './minify-inline-js.js'

import path from 'path'
import fs from 'fs'

import type { RollupOptions } from "@bddjr/types-rollupoptions-4.43.0"
import { bufferToDataURL } from "./dataurl.js"
import { getInnerOptions, type Options, type InnerOptions } from "./options.js"
import { cutPrefix } from "./cutPrefix.js"

export function singleFile(opt?: Options): PluginOption {
    let conf: ResolvedConfig
    const innerOptions = getInnerOptions(opt)
    return {
        name: "@bddjr/vite-plugin-singlefile",
        enforce: "post",
        config(...args) {
            return setConfig.call(this, innerOptions, ...args)
        },
        configResolved(c) {
            conf = c
        },
        generateBundle: {
            // 等 Vite 替换 __VITE_PRELOAD__ 占位符后再内联 JS，避免动态导入时报 ReferenceError。
            order: "post",
            handler(_outputOptions, bundle) {
                return generateBundle.call(this, bundle, conf, innerOptions)
            },
        },
    }
}

export default singleFile

export type { Options }

function setConfig(this: ConfigPluginContext, opt: InnerOptions, config: UserConfig, env: ConfigEnv) {
    config.base ??= './'

    const build = (config.build ??= {})

    build.cssCodeSplit ??= false
    build.assetsInlineLimit ??= () => true
    build.modulePreload ?? build.polyfillModulePreload ?? (build.modulePreload = { polyfill: false })

    if (this?.meta?.rolldownVersion) {
        // Vite 8
        const rolldownOptions = build.rolldownOptions ?? build.rollupOptions ?? (build.rolldownOptions = {})

        for (const output of [rolldownOptions.output ??= {}].flat(1)) {
            output.codeSplitting ?? output.inlineDynamicImports ?? (output.codeSplitting = false)
        }
    } else {
        // Vite oldest
        const rollupOptions = (build.rollupOptions ??= {}) as RollupOptions

        for (const output of [rollupOptions.output ??= {}].flat(1)) {
            output.inlineDynamicImports ??= true
        }
    }
}

function sourceToString(source: string | Uint8Array) {
    return typeof source === 'string' ? source : Buffer.from(source).toString()
}

async function generateBundle(this: PluginContext, bundle: OutputBundle, config: ResolvedConfig, options: InnerOptions) {
    // rename
    if (options.rename
        && options.rename != "index.html"
        && Object.prototype.hasOwnProperty.call(bundle, "index.html")
        && !Object.prototype.hasOwnProperty.call(bundle, options.rename)
    ) {
        bundle[options.rename] = bundle["index.html"]
        bundle[options.rename].fileName = options.rename
        delete bundle["index.html"]
    }

    const outDir = path.resolve(config.root ?? '.', config.build.outDir)
    /** "assets/" */
    const assetsDir = path.posix.join(config.build.assetsDir, '/')
        /** "./assets/" */
        , assetsDirWithBase = config.base + assetsDir
        , globalDelete = new Set<string>()
        , globalDoNotDelete = new Set<string>()
        , globalRemoveDistFileNames = new Set<string>()

        , globalAssetsDataURL = new Map<string, string>()
        , globalPublicFilesCache = new Map<string, string>()

        /** format: ["assets/index-XXXXXXXX.js"] */
        , bundleAssetsNames = [] as string[]
        /** format: ["index.html"] */
        , bundleHTMLNames = [] as string[]

    for (const name in bundle) {
        if (name.startsWith(assetsDir))
            bundleAssetsNames.push(name)
        else if (/\.html$/i.test(name))
            bundleHTMLNames.push(name)
    }

    for (const htmlFileName of bundleHTMLNames) {
        const htmlChunk = bundle[htmlFileName] as OutputAsset
        const page = parseHTML(sourceToString(htmlChunk.source))
        const { elements, head, body } = page
        const scriptElement = elements.find(e => e.tagName === 'script'
            && attr(e, 'type')?.toLowerCase() === 'module'
            && attr(e, 'src')?.startsWith(assetsDirWithBase))

        if (options.minifyInlineJS) await minifyInlineJS(elements, htmlFileName)

        // get css tag
        let allCSS = ''
        const linkStylesheet = elements.filter(e => {
            const href = attr(e, 'href')
            return e.tagName === 'link' && attr(e, 'rel')?.toLowerCase() === 'stylesheet'
                && href?.startsWith(assetsDirWithBase) && bundle[cutPrefix(href, config.base)]?.type === 'asset'
        })
        for (const element of linkStylesheet) {
            const name = cutPrefix(attr(element, 'href')!, config.base)
            globalDelete.add(name)
            const css = bundle[name] as OutputAsset
            const cssSource = sourceToString(css.source)
            if (cssSource) {
                // do not delete not inlined asset
                for (const name of bundleAssetsNames) {
                    if (cssSource.includes(name.slice(assetsDir.length)))
                        globalDoNotDelete.add(name)
                }
                allCSS += cssSource.replace(/(\s*\/\*([^*]|\*(?!\/))*\*\/)*\s*$/, '')
            }
        }
        if (allCSS) {
            const first = linkStylesheet[0]
            tree.insertBefore(first.parentNode!, createElement('style', allCSS), first)
        }
        for (const element of linkStylesheet) tree.detachNode(element)

        // inline html assets
        if (options.tryInlineHtmlAssets) {
            for (const element of elements) {
                const src = attr(element, 'src')
                if (!src?.startsWith(assetsDirWithBase)) continue
                const name = cutPrefix(src, assetsDirWithBase)
                if (/\.js$/i.test(name))
                    continue
                const bundleName = assetsDir + name
                const a = bundle[bundleName]
                if (a?.type !== 'asset')
                    continue
                globalDelete.add(bundleName)
                let dataURL = globalAssetsDataURL.get(name)
                if (!dataURL) {
                    dataURL = bufferToDataURL(name, Buffer.from(a.source))
                    globalAssetsDataURL.set(name, dataURL)
                }
                setAttr(element, 'src', dataURL)
            }
        }

        // inline html favicon
        const getPublicIcon = (faviconName: string) => {
            if (!faviconName || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(faviconName)
                || faviconName.split(/[\\/]/).includes('..')) return null
            const cached = globalPublicFilesCache.get(faviconName)
            if (cached) return cached
            // dist/favicon.ico
            let _path = path.join(outDir, faviconName)
            if (fs.statSync(_path, { throwIfNoEntry: false })?.isFile()) {
                globalRemoveDistFileNames.add(faviconName)
            } else {
                // public/favicon.ico
                if (!config.publicDir) return null
                _path = path.join(config.publicDir, faviconName)
                if (!fs.statSync(_path, { throwIfNoEntry: false })?.isFile()) return null
            }
            const dataURL = bufferToDataURL(faviconName, fs.readFileSync(_path))
            globalPublicFilesCache.set(faviconName, dataURL)
            return dataURL
        }

        const icons = elements.filter(e => e.tagName === 'link'
            && /^(shortcut )?icon$/i.test(attr(e, 'rel') ?? '') && attr(e, 'href'))
        if (!icons.length && options.tryInlineHtmlPublicIcon) {
            const dataURL = getPublicIcon('favicon.ico')
            if (dataURL) {
                const icon = createElement('link')
                setAttr(icon, 'rel', 'icon')
                setAttr(icon, 'href', dataURL)
                tree.appendChild(head, icon)
            }
        }
        for (const icon of icons) {
            const href = attr(icon, 'href')!
            if (/^data:/i.test(href)) continue
            const name = cutPrefix(href, config.base)
            const asset = bundle[name]
            if (name.startsWith(assetsDir) && asset?.type === 'asset') {
                setAttr(icon, 'href', bufferToDataURL(name, Buffer.from(asset.source)))
                globalDelete.add(name)
            } else if (options.tryInlineHtmlPublicIcon) {
                const dataURL = getPublicIcon(name)
                if (dataURL) setAttr(icon, 'href', dataURL)
            }
        }

        if (scriptElement) {
            const scriptName = cutPrefix(attr(scriptElement, 'src')!, config.base)
            const chunk = bundle[scriptName]
            if (chunk?.type === 'chunk') {
                globalDelete.add(scriptName)
                const code = chunk.code.replace(/;?\s*$/, '')
                for (const name of bundleAssetsNames) {
                    if (code.includes(name.slice(assetsDir.length))) globalDoNotDelete.add(name)
                }
                tree.detachNode(scriptElement)
                scriptElement.attrs = scriptElement.attrs.filter(a => a.name !== 'src' && a.name !== 'crossorigin')
                scriptElement.childNodes = []
                tree.insertText(scriptElement, code.replace(/<\/(script)/gi, '<\\/$1'))
                tree.appendChild(body, scriptElement)
            }
        }

        htmlChunk.source = options.minifyHTML ? minifyHTML(page, allCSS) : serializeHTML(page.document)
    }

    if (options.removeInlinedAssetFiles) {
        // delete inlined assets
        for (const name of globalDelete) {
            // do not delete not inlined asset
            if (!globalDoNotDelete.has(name))
                delete bundle[name]
        }
    }
    if (options.removeInlinedPublicIconFiles) {
        // delete inlined public files
        const mustStartsWith = outDir + path.sep
        for (const name of globalRemoveDistFileNames) {
            try {
                const _path = path.resolve(outDir, name)
                if (_path.startsWith(mustStartsWith)) {
                    fs.rmSync(_path, { force: true })
                }
            } catch (e) {
                console.error(e)
            }
        }
    }
}
