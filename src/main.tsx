import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/sora';
import '@fontsource-variable/cormorant';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
