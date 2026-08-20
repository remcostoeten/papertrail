import '@/styles/index.css'

import { getState, library, mergeLibrary, persist } from '@/app/store'
import { wireChrome } from '@/app/chrome'
import { wireDrawerControls } from '@/ui/drawer/render-drawer-state'
import { primeHistory } from '@/core/history'
import { wireLibrary } from '@/ui/library/render-library'
import { setRefreshers } from '@/app/refresh'
import { renderAll, renderPreviewOnly } from '@/app/render'
import { initializeAccount } from '@/storage/account-sync'

setRefreshers({ all: renderAll, preview: renderPreviewOnly })

wireChrome()
wireDrawerControls()
wireLibrary()

renderAll()
persist()
primeHistory(getState())

void initializeAccount(library).then(remote => {
  if (!remote) return
  mergeLibrary(remote)
  renderAll()
  primeHistory(getState())
})
