import { describe, expect, it } from 'vite-plus/test'
import {
    type BundleFiles,
    serviceWorkerManifest,
    serviceWorkerSource,
    shellFiles
} from '@/pwa/precache'

function chunk(
    fileName: string,
    code: string,
    imports: string[] = [],
    dynamicImports: string[] = []
) {
    return { type: 'chunk' as const, fileName, code, imports, dynamicImports }
}

function asset(fileName: string, source: string | Uint8Array) {
    return { type: 'asset' as const, fileName, source }
}

function bundle(
    appHtml = '<script src="/assets/app-1.js"></script><link href="/assets/app-2.css">'
): BundleFiles {
    return {
        'app.html': asset('app.html', appHtml),
        'index.html': asset('index.html', '<script src="/assets/landing-9.js"></script>'),
        'share.html': asset('share.html', '<script src="/assets/share-8.js"></script>'),
        'assets/app-1.js': chunk(
            'assets/app-1.js',
            'const font = "/assets/serif-3.woff"',
            ['assets/shared-4.js'],
            ['assets/pdf-5.js']
        ),
        'assets/app-2.css': asset('assets/app-2.css', 'url(/assets/mark-6.png)'),
        'assets/shared-4.js': chunk('assets/shared-4.js', ''),
        'assets/pdf-5.js': chunk('assets/pdf-5.js', 'import("./shared-4.js")', [
            'assets/shared-4.js'
        ]),
        'assets/serif-3.woff': asset('assets/serif-3.woff', new Uint8Array([1, 2, 3])),
        'assets/mark-6.png': asset('assets/mark-6.png', new Uint8Array([4])),
        'assets/landing-9.js': chunk('assets/landing-9.js', '', ['assets/shared-4.js']),
        'assets/share-8.js': chunk('assets/share-8.js', '', ['assets/shared-4.js']),
        'robots.txt': asset('robots.txt', 'User-agent: *')
    }
}

describe('shellFiles', () => {
    it('follows the editor through imports, dynamic imports and referenced assets', () => {
        expect(shellFiles(bundle())).toEqual([
            '/assets/app-1.js',
            '/assets/app-2.css',
            '/assets/mark-6.png',
            '/assets/pdf-5.js',
            '/assets/serif-3.woff',
            '/assets/shared-4.js'
        ])
    })

    it('leaves out what only the landing and share pages load', () => {
        const files = shellFiles(bundle())
        expect(files).not.toContain('/assets/landing-9.js')
        expect(files).not.toContain('/assets/share-8.js')
        expect(files).not.toContain('/robots.txt')
    })

    it('fails the build when the editor page is missing', () => {
        const { 'app.html': _app, ...rest } = bundle()
        expect(() => shellFiles(rest)).toThrow(/app\.html/)
    })
})

describe('serviceWorkerManifest', () => {
    it('precaches the shell URL and the install icons', () => {
        const { precache } = serviceWorkerManifest(bundle())
        expect(precache[0]).toBe('/app')
        expect(precache).toContain('/site.webmanifest')
        expect(precache).toContain('/icon-192.png')
        expect(precache).toContain('/assets/serif-3.woff')
    })

    it('keeps the version stable for the same build', () => {
        expect(serviceWorkerManifest(bundle()).version).toBe(
            serviceWorkerManifest(bundle()).version
        )
        expect(serviceWorkerManifest(bundle()).version).toMatch(/^[0-9a-f]{8}$/)
    })

    it('changes the version when the editor HTML or its files change', () => {
        const base = serviceWorkerManifest(bundle()).version
        const html = serviceWorkerManifest(
            bundle('<script src="/assets/app-1.js"></script>')
        ).version
        const renamed = bundle()
        delete renamed['assets/shared-4.js']
        renamed['assets/app-1.js'] = chunk('assets/app-1.js', '', ['assets/shared-7.js'])
        renamed['assets/shared-7.js'] = chunk('assets/shared-7.js', '')
        expect(html).not.toBe(base)
        expect(serviceWorkerManifest(renamed).version).not.toBe(base)
    })
})

describe('serviceWorkerSource', () => {
    it('prepends the manifest to the template', () => {
        const source = serviceWorkerSource('console.log(self.__PAPERTRAIL_SW__)', bundle())
        const [first, second] = source.split('\n')
        const manifest = JSON.parse(first?.replace('self.__PAPERTRAIL_SW__ = ', '') ?? '')
        expect(manifest).toEqual(serviceWorkerManifest(bundle()))
        expect(second).toBe('console.log(self.__PAPERTRAIL_SW__)')
    })
})
