import { startAnalytics } from '@/analytics/track'
import { getState, library, mergeLibrary, persist } from '@/app/store'
import { wireBuildInfo } from '@/ui/dom/build-info'
import { wireChrome } from '@/app/chrome'
import { wireMetrics } from '@/app/metrics'
import { wireDrawerControls } from '@/ui/drawer/render-drawer-state'
import { primeHistory } from '@/core/history'
import { claimExampleRequest, wireLibrary } from '@/ui/library/render-library'
import { wireSectionNav } from '@/ui/editor/render-nav'
import { wireToolbar } from '@/ui/toolbar/render-toolbar'
import { wireInlineEdit } from '@/ui/preview/inline-edit'
import { wireLiveSync } from '@/app/live-sync'
import { setRefreshers } from '@/app/refresh'
import { renderAll, renderEditorOnly, renderPreviewOnly } from '@/app/render'
import { initializeAccount, isSignedIn, onAccountChange } from '@/storage/account-sync'
import { forgetShares, loadShares } from '@/ui/library/share-panel'
import { maybeStartTour } from '@/ui/tour/tour'
import { wireTooltips } from '@/ui/dom/tooltip'
import { claimCopyRequest, settleCopyRequest } from '@/app/copy-shared'
import { startI18n } from '@/i18n/start'
import { onLocaleChange } from '@/i18n/locale'
import { refreshAll } from '@/app/refresh'
import { registerServiceWorker } from '@/pwa/register'

registerServiceWorker()
startAnalytics('editor')
startI18n()

setRefreshers({ all: renderAll, preview: renderPreviewOnly, editor: renderEditorOnly })
claimCopyRequest()
onLocaleChange(() => refreshAll())

onAccountChange(() => {
    if (!isSignedIn()) forgetShares()
    void loadShares()
})

wireTooltips()
wireChrome()
wireMetrics()
wireDrawerControls()
wireToolbar()
wireLibrary()
wireSectionNav()
wireInlineEdit()
wireLiveSync()
wireBuildInfo('buildInfo')
const showingExample = claimExampleRequest()

const accountReady = initializeAccount(library)

renderAll()
persist()
primeHistory(getState())

void accountReady
    .then(remote => {
        if (!remote) return
        mergeLibrary(remote)
        renderAll()
        primeHistory(getState())
    })
    .then(settleCopyRequest)

if (!showingExample) maybeStartTour()
