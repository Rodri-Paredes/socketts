const mongoose = require('mongoose');

const metricHistorySchema = new mongoose.Schema({
    clientId: {
        type: String,
        required: true,
        index: true,
    },
    ip: {
        type: String,
    },
    mac: {
        type: String,
    },
    diskName: {
        type: String,
        default: 'N/A',
    },
    type: {
        type: String,
        default: 'HDD',
    },
    capacity: {
        type: Number,
        default: 0,
    },
    used: {
        type: Number,
        default: 0,
    },
    free: {
        type: Number,
        default: 0,
    },
    iops: {
        type: Number,
        default: 0,
    },
    timestamp: {
        type: Date,
        default: Date.now,
        index: true,
    },
});

// Índice compuesto para queries de historial eficientes
metricHistorySchema.index({ clientId: 1, timestamp: -1 });

module.exports = mongoose.model('MetricHistory', metricHistorySchema);
