import '@/styles/index.css'

import { getState, persist } from '@/app'
import { wireChrome } from '@/chrome'
import { wireDrawerControls } from '@/drawer/render-drawer-state'
import { primeHistory } from '@/history'
import { wireLibrary } from '@/library/render-library'
import { setRefreshers } from '@/refresh'
import { renderAll, renderPreviewOnly } from '@/render'

setRefreshers({ all: renderAll, preview: renderPreviewOnly })

wireChrome()
wireDrawerControls()
wireLibrary()

renderAll()
persist()
primeHistory(getState())
