import React from 'react';

/**
 * Tarjeta individual para cada Nodo Regional
 * Al hacer clic, navega a /regional/:id
 */
export default function NodeCard({ node, onClick }) {
    const isActive = node.status === 'Activo';
    const usagePercent = node.capacity > 0
        ? ((node.used / node.capacity) * 100).toFixed(1)
        : 0;

    const usageLevel =
        usagePercent > 80 ? 'high' :
            usagePercent > 50 ? 'medium' : 'low';

    return (
        <div
            className={`node-card ${isActive ? 'node-card--active' : 'node-card--inactive'}`}
            onClick={onClick}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onClick?.()}
        >
            {/* Header */}
            <div className="node-card__header">
                <div className="node-card__info">
                    <div className="node-card__icon">💾</div>
                    <div>
                        <div className="node-card__name">{node.regionalName}</div>
                        <div className="node-card__id">{node.clientId}</div>
                    </div>
                </div>
                <div className={`node-card__status ${isActive ? 'node-card__status--active' : 'node-card__status--inactive'}`}>
                    <span className="node-card__status-dot"></span>
                    {isActive ? 'Activo' : 'No Reporta'}
                </div>
            </div>

            {/* Metrics Grid */}
            <div className="node-card__metrics">
                <div className="metric">
                    <div className="metric__label">Disco</div>
                    <div className="metric__value">
                        {node.diskName}
                        <span className="metric__unit"> ({node.type})</span>
                    </div>
                </div>
                <div className="metric">
                    <div className="metric__label">IOPS</div>
                    <div className="metric__value">
                        {node.iops}
                        <span className="metric__unit"> ops/s</span>
                    </div>
                </div>
                <div className="metric">
                    <div className="metric__label">Unidades</div>
                    <div className="metric__value">{node.deviceCount || 0}</div>
                </div>
                <div className="metric">
                    <div className="metric__label">Capacidad</div>
                    <div className="metric__value">
                        {node.capacity.toFixed(1)}
                        <span className="metric__unit"> GB</span>
                    </div>
                </div>
                <div className="metric">
                    <div className="metric__label">Usado</div>
                    <div className="metric__value">
                        {node.used.toFixed(1)}
                        <span className="metric__unit"> GB</span>
                    </div>
                </div>
            </div>

            {/* Usage Bar */}
            <div className="node-card__usage">
                <div className="usage-bar">
                    <div
                        className={`usage-bar__fill usage-bar__fill--${usageLevel}`}
                        style={{ width: `${Math.min(usagePercent, 100)}%` }}
                    ></div>
                </div>
                <div className="usage-bar__text">
                    <span>Libre: {node.free.toFixed(1)} GB</span>
                    <span>{usagePercent}% usado</span>
                </div>
            </div>

            {/* Click hint */}
            <div className="node-card__click-hint">
                Ver estadísticas detalladas →
            </div>
        </div>
    );
}
