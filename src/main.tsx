import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

const root = document.getElementById('root')
if (!root) throw new Error('Uncover could not find its mount element.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
