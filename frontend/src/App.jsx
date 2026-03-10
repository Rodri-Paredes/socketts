import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Dashboard from './pages/Dashboard.jsx';
import RegionalDetail from './pages/RegionalDetail.jsx';

export default function App() {
    return (
        <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/regional/:id" element={<RegionalDetail />} />
        </Routes>
    );
}
