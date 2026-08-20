import '@/styles/index.css'

import { getState, library, mergeLibrary, persist } from '@/app/store'
import { wireChrome } from '@/app/chrome'
import { wireDrawerControls } from '@/ui/drawer/render-drawer-state'
import { primeHistory } from '@/core/history'
import { wireLibrary } from '@/ui/library/render-library'
import { wireSectionNav } from '@/ui/editor/render-nav'
import { wireInlineEdit } from '@/ui/preview/inline-edit'
import { setRefreshers } from '@/app/refresh'
import { renderAll, renderEditorOnly, renderPreviewOnly } from '@/app/render'
import { initializeAccount, isSignedIn, onAccountChange } from '@/storage/account-sync'
import { forgetShares, loadShares } from '@/ui/library/share-panel'

setRefreshers({ all: renderAll, preview: renderPreviewOnly, editor: renderEditorOnly })

onAccountChange(() => {
  if (!isSignedIn()) forgetShares()
  void loadShares()
})

wireChrome()
wireDrawerControls()
wireLibrary()
wireSectionNav()
wireInlineEdit()

const accountReady = initializeAccount(library)

renderAll()
persist()
primeHistory(getState())

void accountReady.then(remote => {
  if (!remote) return
  mergeLibrary(remote)
  renderAll()
  primeHistory(getState())
})
