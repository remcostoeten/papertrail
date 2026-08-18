import '@/styles/index.css'

import { persist } from '@/app'
import { wireChrome } from '@/chrome'
import { wireDrawerControls } from '@/drawer/render-drawer-state'
import { wireLibrary } from '@/library/render-library'
import { setRefreshers } from '@/refresh'
import { renderAll, renderPreviewOnly } from '@/render'

setRefreshers({ all: renderAll, preview: renderPreviewOnly })

wireChrome()
wireDrawerControls()
wireLibrary()

renderAll()
persist()
