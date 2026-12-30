import '@fontsource-variable/archivo/wdth.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { BoardScreen } from './ui/BoardScreen.tsx'
import { Phone } from './ui/Phone.tsx'

const query = new URLSearchParams(location.search)
const wall = query.get('screen') === 'board'
/** Phones scan an address like `?join=ABCD`. */
const join = query.get('join')

const show = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {join !== null ? <Phone code={join} /> : wall ? <BoardScreen /> : <App />}
    </StrictMode>,
  )

/** The title should never appear in a stand-in font, but a slow connection must not hold up the game either. */
const FONT_WAIT_MS = 2500
void Promise.race([
  document.fonts.load('900 16px "Archivo Variable"').catch(() => []),
  new Promise((done) => setTimeout(done, FONT_WAIT_MS)),
]).then(show)
