const mongoose = require('mongoose');

const metricSchema = new mongoose.Schema({
    clientId: {
        type: String,
        required: true,
        unique: true,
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
        type: Number, // en GB
        default: 0,
    },
    used: {
        type: Number, // en GB
        default: 0,
    },
    free: {
        type: Number, // en GB
        default: 0,
    },
    iops: {
        type: Number,
        default: 0,
    },
    status: {
        type: String,
        enum: ['Activo', 'No Reporta'],
        default: 'Activo',
    },
    timestamp: {
        type: Date,
        default: Date.now,
    },
    lastSeen: {
        type: Date,
        default: Date.now,
    },
});

module.exports = mongoose.model('Metric', metricSchema);
