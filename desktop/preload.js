'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('easycamDesktop', {
    async saveToDesktop(filename, arrayBuffer) {
        const bytes = arrayBuffer instanceof ArrayBuffer
            ? Array.from(new Uint8Array(arrayBuffer))
            : Array.from(arrayBuffer);
        return ipcRenderer.invoke('easycam:save-to-desktop', { filename, bytes });
    },
    setLanguage(locale) {
        ipcRenderer.send('easycam:set-language', String(locale));
    }
});
