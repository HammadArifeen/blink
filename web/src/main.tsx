import '@fontsource-variable/archivo/wdth.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { BoardScreen } from './ui/BoardScreen.tsx'

const wall = new URLSearchParams(location.search).get('screen') === 'board'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {wall ? <BoardScreen /> : <App />}
  </StrictMode>,
)
