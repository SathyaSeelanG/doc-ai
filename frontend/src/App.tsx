import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Toaster } from '@/components/ui/toaster';
import DocumentPage from '@/pages/DocumentPage';
import { HomePage } from '@/pages/HomePage';
import './index.css';

function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/doc/:id" element={<DocumentPage />} />
      </Routes>
      <Toaster />
    </Router>
  );
}

export default App;
