const mongoose = require('mongoose');

const storageDeviceSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
    },
    mountpoint: {
        type: String,
        required: true,
    },
    type: {
        type: String,
        default: 'HDD/SSD',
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
}, { _id: false });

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
    deviceCount: {
        type: Number,
        default: 0,
    },
    storageDevices: {
        type: [storageDeviceSchema],
        default: [],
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
