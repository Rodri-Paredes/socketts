import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const API_BASE = 'http://127.0.0.1:3001/api';
const REFRESH_INTERVAL = 5000;

export default function RegionalDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [command, setCommand] = useState('');
    const [sending, setSending] = useState(false);
    const [toast, setToast] = useState(null);

    const fetchHistory = useCallback(async () => {
        try {
            const res = await fetch(`${API_BASE}/history/${id}?hours=1`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();
            setData(json);
            setLoading(false);
        } catch (err) {
            console.error('[DETAIL] Error:', err);
            if (loading) setLoading(false);
        }
    }, [id, loading]);

    useEffect(() => {
        fetchHistory();
        const interval = setInterval(fetchHistory, REFRESH_INTERVAL);
        return () => clearInterval(interval);
    }, [id]);

    const handleSendCommand = async (e) => {
        e.preventDefault();
        if (!command.trim()) return;
        setSending(true);
        try {
            const res = await fetch(`${API_BASE}/command`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ clientId: id, message: command.trim() }),
            });
            const result = await res.json();
            if (result.success) {
                showToast('✅ Comando enviado correctamente');
            } else {
                showToast(`❌ ${result.error}`, 'error');
            }
        } catch (err) {
            showToast(`❌ Error: ${err.message}`, 'error');
        }
        setCommand('');
        setSending(false);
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
                    <div className="loading__text">Cargando datos de {id}...</div>
                </div>
            </div>
        );
    }

    const current = data?.current;
    const history = data?.history || [];
    const isActive = current?.status === 'Activo';

    // Calcular max usado para escala del gráfico
    const maxUsed = Math.max(...history.map((h) => h.used || 0), 1);
    const maxCap = current?.capacity || maxUsed;

    return (
        <div className="app">
            {/* ── Header con botón volver ──────────────────────────── */}
            <div className="detail-header">
                <button className="detail-header__back" onClick={() => navigate('/')}>
                    ← Volver al Dashboard
                </button>
                <div className="detail-header__info">
                    <div className="detail-header__icon">💾</div>
                    <div>
                        <h1 className="detail-header__title">{data?.regionalName || id}</h1>
                        <span className="detail-header__id">{id}</span>
                    </div>
                    <div className={`node-card__status ${isActive ? 'node-card__status--active' : 'node-card__status--inactive'}`}>
                        <span className="node-card__status-dot"></span>
                        {isActive ? 'Activo' : 'No Reporta'}
                    </div>
                </div>
            </div>

            {/* ── Métricas actuales ────────────────────────────────── */}
            {current && (
                <div className="detail-metrics">
                    <div className="detail-metrics__card">
                        <div className="detail-metrics__label">Disco</div>
                        <div className="detail-metrics__value">{current.diskName}</div>
                        <div className="detail-metrics__sub">{current.type}</div>
                    </div>
                    <div className="detail-metrics__card">
                        <div className="detail-metrics__label">Capacidad</div>
                        <div className="detail-metrics__value">{current.capacity?.toFixed(1)} <span>GB</span></div>
                    </div>
                    <div className="detail-metrics__card detail-metrics__card--highlight">
                        <div className="detail-metrics__label">Espacio Usado</div>
                        <div className="detail-metrics__value">{current.used?.toFixed(1)} <span>GB</span></div>
                    </div>
                    <div className="detail-metrics__card">
                        <div className="detail-metrics__label">Espacio Libre</div>
                        <div className="detail-metrics__value">{current.free?.toFixed(1)} <span>GB</span></div>
                    </div>
                    <div className="detail-metrics__card">
                        <div className="detail-metrics__label">IOPS</div>
                        <div className="detail-metrics__value">{current.iops} <span>ops/s</span></div>
                    </div>
                    <div className="detail-metrics__card">
                        <div className="detail-metrics__label">Unidades Detectadas</div>
                        <div className="detail-metrics__value">{current.deviceCount || 0}</div>
                    </div>
                    <div className="detail-metrics__card">
                        <div className="detail-metrics__label">Utilización</div>
                        <div className="detail-metrics__value">
                            {current.capacity > 0 ? ((current.used / current.capacity) * 100).toFixed(1) : 0}
                            <span>%</span>
                        </div>
                    </div>
                </div>
            )}

            {current?.storageDevices?.length > 0 && (
                <div className="detail-history">
                    <h2 className="detail-section-title">💽 Unidades Montadas</h2>
                    <div className="detail-table-scroll">
                        <table className="detail-table">
                            <thead>
                                <tr>
                                    <th>Unidad</th>
                                    <th>Tipo</th>
                                    <th>Capacidad</th>
                                    <th>Usado</th>
                                    <th>Libre</th>
                                </tr>
                            </thead>
                            <tbody>
                                {current.storageDevices.map((device) => (
                                    <tr key={device.mountpoint}>
                                        <td>{device.name}</td>
                                        <td>{device.type}</td>
                                        <td>{device.capacity?.toFixed(1)} GB</td>
                                        <td>{device.used?.toFixed(1)} GB</td>
                                        <td>{device.free?.toFixed(1)} GB</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── Comunicación Bidireccional — Enviar Comando ───── */}
            <div className="detail-command">
                <h2 className="detail-section-title">📡 Comunicación Bidireccional</h2>
                <form className="detail-command__form" onSubmit={handleSendCommand}>
                    <input
                        className="detail-command__input"
                        type="text"
                        placeholder="Enviar comando al nodo... (ej: Reinicie servicio)"
                        value={command}
                        onChange={(e) => setCommand(e.target.value)}
                    />
                    <button
                        className="detail-command__btn"
                        type="submit"
                        disabled={sending || !command.trim() || !isActive}
                    >
                        {sending ? 'Enviando...' : '📨 Enviar Comando'}
                    </button>
                </form>
                {!isActive && (
                    <p className="detail-command__warning">⚠️ El nodo no está conectado. No se pueden enviar comandos.</p>
                )}
            </div>

            {/* ── Gráfico — Historial última hora ──────────────── */}
            <div className="detail-history">
                <h2 className="detail-section-title">
                    📊 Historial — Última Hora ({history.length} registros)
                </h2>

                {history.length > 0 ? (
                    <div className="chart-container">
                        {/* ── Bar Chart SVG ─────────────────────────────── */}
                        <div className="chart">
                            <div className="chart__y-axis">
                                <span>{maxCap.toFixed(0)} GB</span>
                                <span>{(maxCap * 0.5).toFixed(0)}</span>
                                <span>0</span>
                            </div>
                            <div className="chart__bars">
                                {history.slice(-60).map((entry, i) => {
                                    const usedPct = maxCap > 0 ? (entry.used / maxCap) * 100 : 0;
                                    const freePct = maxCap > 0 ? (entry.free / maxCap) * 100 : 0;
                                    const time = new Date(entry.timestamp).toLocaleTimeString('es-BO', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    });
                                    return (
                                        <div key={i} className="chart__bar-group" title={`${time}\nUsado: ${entry.used?.toFixed(1)} GB\nLibre: ${entry.free?.toFixed(1)} GB\nIOPS: ${entry.iops}`}>
                                            <div className="chart__bar">
                                                <div
                                                    className="chart__bar-used"
                                                    style={{ height: `${usedPct}%` }}
                                                ></div>
                                                <div
                                                    className="chart__bar-free"
                                                    style={{ height: `${freePct}%` }}
                                                ></div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="chart__legend">
                            <span className="chart__legend-item"><span className="chart__legend-color chart__legend-color--used"></span> Usado</span>
                            <span className="chart__legend-item"><span className="chart__legend-color chart__legend-color--free"></span> Libre</span>
                        </div>
                    </div>
                ) : (
                    <div className="detail-history__empty">
                        Sin datos históricos aún. El nodo debe enviar métricas por al menos unos minutos.
                    </div>
                )}
            </div>

            {/* ── Tabla de historial ───────────────────────────── */}
            {history.length > 0 && (
                <div className="detail-table-container">
                    <h2 className="detail-section-title">📋 Tabla de Registros</h2>
                    <div className="detail-table-scroll">
                        <table className="detail-table">
                            <thead>
                                <tr>
                                    <th>Hora</th>
                                    <th>Disco</th>
                                    <th>Capacidad</th>
                                    <th>Usado</th>
                                    <th>Libre</th>
                                    <th>IOPS</th>
                                </tr>
                            </thead>
                            <tbody>
                                {[...history].reverse().slice(0, 30).map((entry, i) => (
                                    <tr key={i}>
                                        <td>{new Date(entry.timestamp).toLocaleTimeString('es-BO')}</td>
                                        <td>{entry.diskName}</td>
                                        <td>{entry.capacity?.toFixed(1)} GB</td>
                                        <td>{entry.used?.toFixed(1)} GB</td>
                                        <td>{entry.free?.toFixed(1)} GB</td>
                                        <td>{entry.iops}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {toast && (
                <div className={`toast toast--${toast.type}`}>
                    {toast.message}
                </div>
            )}
        </div>
    );
}
