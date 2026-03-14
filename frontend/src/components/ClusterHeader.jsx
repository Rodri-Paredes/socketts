import React from 'react';

/**
 * Panel Global del Cluster — Totales consolidados
 */
export default function ClusterHeader({ cluster, lastUpdate }) {
    if (!cluster) return null;

    const { totalCapacity, totalUsed, totalFree, totalDevices, utilization, activeNodes, totalNodes } = cluster;

    // Convertir GB a TB para display
    const capacityTB = (totalCapacity / 1024).toFixed(2);
    const usedTB = (totalUsed / 1024).toFixed(2);
    const freeTB = (totalFree / 1024).toFixed(2);

    const isWarning = utilization > 80;

    return (
        <header className="cluster-header">
            {/* Top Row */}
            <div className="cluster-header__top">
                <div className="cluster-header__title-group">
                    <div className="cluster-header__logo">🗄️</div>
                    <div>
                        <h1 className="cluster-header__title">CNS Storage Cluster</h1>
                        <p className="cluster-header__subtitle">
                            Sistema de Monitoreo — Administraciones Regionales
                        </p>
                    </div>
                </div>
                <div className="cluster-header__refresh-info">
                    <span className="cluster-header__pulse"></span>
                    <span>
                        {lastUpdate
                            ? `Actualizado: ${lastUpdate}`
                            : 'Conectando...'}
                    </span>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="cluster-header__stats">
                <div className="stat-card">
                    <div className="stat-card__label">Capacidad Total</div>
                    <div className="stat-card__value">
                        {capacityTB}
                        <span className="stat-card__unit">TB</span>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-card__label">Espacio Usado</div>
                    <div className="stat-card__value">
                        {usedTB}
                        <span className="stat-card__unit">TB</span>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-card__label">Espacio Libre</div>
                    <div className="stat-card__value">
                        {freeTB}
                        <span className="stat-card__unit">TB</span>
                    </div>
                </div>

                <div className="stat-card stat-card--utilization">
                    <div className="stat-card__label">Utilización</div>
                    <div className="stat-card__value">
                        {utilization}
                        <span className="stat-card__unit">%</span>
                    </div>
                    <div className="stat-card__bar">
                        <div
                            className={`stat-card__bar-fill ${isWarning ? 'stat-card__bar-fill--warning' : ''}`}
                            style={{ width: `${Math.min(utilization, 100)}%` }}
                        ></div>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-card__label">Nodos Activos</div>
                    <div className="stat-card__value">
                        {activeNodes}
                        <span className="stat-card__unit">/ {totalNodes}</span>
                    </div>
                </div>

                <div className="stat-card">
                    <div className="stat-card__label">Unidades Detectadas</div>
                    <div className="stat-card__value">{totalDevices}</div>
                </div>
            </div>
        </header>
    );
}
