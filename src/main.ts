import '@/styles/index.css'

import { getState, library, mergeLibrary, persist } from '@/app'
import { wireChrome } from '@/chrome'
import { wireDrawerControls } from '@/drawer/render-drawer-state'
import { primeHistory } from '@/history'
import { wireLibrary } from '@/library/render-library'
import { setRefreshers } from '@/refresh'
import { renderAll, renderPreviewOnly } from '@/render'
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
