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
