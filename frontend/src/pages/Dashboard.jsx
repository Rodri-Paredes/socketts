import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ClusterHeader from '../components/ClusterHeader.jsx';
import NodeCard from '../components/NodeCard.jsx';

// ─── Configuración ────────────────────────────────────────────────────
const API_BASE = 'http://127.0.0.1:3001/api';
const REFRESH_INTERVAL = 3000;

const DEFAULT_REGIONALS = [
    'regional-1', 'regional-2', 'regional-3',
    'regional-4', 'regional-5', 'regional-6',
    'regional-7', 'regional-8', 'regional-9',
];

const REGIONAL_LABELS = {
    'regional-1': 'Oruro',
    'regional-2': 'La Paz',
    'regional-3': 'Santa Cruz',
    'regional-4': 'Beni',
    'regional-5': 'Tarija',
    'regional-6': 'Pando',
    'regional-7': 'Cochabamba',
    'regional-8': 'Chuquisaca',
    'regional-9': 'Potosí',
};

export default function Dashboard() {
    const [cluster, setCluster] = useState(null);
    const [nodes, setNodes] = useState([]);
    const [lastUpdate, setLastUpdate] = useState('');
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const navigate = useNavigate();

    const fetchStatus = useCallback(async () => {
        try {
            const res = await fetch(`${API_BASE}/status`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();

            setCluster(data.cluster);

            const existingIds = data.nodes.map((n) => n.clientId);
            const placeholders = DEFAULT_REGIONALS
                .filter((id) => !existingIds.includes(id))
                .map((id) => ({
                    clientId: id,
                    regionalName: REGIONAL_LABELS[id] || id,
                    diskName: '-',
                    type: '-',
                    capacity: 0,
                    used: 0,
                    free: 0,
                    iops: 0,
                    status: 'No Reporta',
                    connected: false,
                }));

            const allNodes = [...data.nodes, ...placeholders].sort((a, b) => {
                // Primero ordenar por conexión (los activos arriba)
                if (a.connected && !b.connected) return -1;
                if (!a.connected && b.connected) return 1;

                // Si ambos tienen el mismo estado, ordenar alfabéticamente
                return a.clientId.localeCompare(b.clientId, undefined, { numeric: true });
            });

            setNodes(allNodes);
            setLastUpdate(new Date().toLocaleTimeString('es-BO'));
            setLoading(false);
        } catch (err) {
            console.error('[DASHBOARD] Error fetching status:', err);
            if (loading) setLoading(false);
        }
    }, [loading]);

    useEffect(() => {
        fetchStatus();
        const interval = setInterval(fetchStatus, REFRESH_INTERVAL);
        return () => clearInterval(interval);
    }, []);

    const handleCardClick = (clientId) => {
        navigate(`/regional/${clientId}`);
    };

    const showToast = (message, type = 'success') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3000);
    };

    if (loading) {
        return (
            <div className="app">
                <div className="loading">
                    <div className="loading__spinner"></div>
                    <div className="loading__text">Conectando con el servidor central...</div>
                </div>
            </div>
        );
    }

    return (
        <div className="app">
            <ClusterHeader cluster={cluster} lastUpdate={lastUpdate} />

            <section className="nodes-section">
                <div className="nodes-section__title">
                    🏢 Administraciones Regionales ({nodes.length} nodos)
                </div>
                <div className="nodes-grid">
                    {nodes.map((node) => (
                        <NodeCard
                            key={node.clientId}
                            node={node}
                            onClick={() => handleCardClick(node.clientId)}
                        />
                    ))}
                </div>
            </section>

            {toast && (
                <div className={`toast toast--${toast.type}`}>
                    {toast.message}
                </div>
            )}
        </div>
    );
}
