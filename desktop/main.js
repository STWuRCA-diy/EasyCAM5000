'use strict';

const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT_RANGE_START = 18765;
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.wasm': 'application/wasm',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.map': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.nc': 'text/plain; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
};

// Menu bar text. The page reports the language chosen in it (preload.js, setLanguage).
const MENU_TEXT = {
    pl: {
        app: 'Aplikacja',
        start: 'Start (suite)',
        viewer: 'EasyView5000 (podgląd G-code)',
        reload: 'Odśwież',
        edit: 'Edycja',
        view: 'Widok',
        devTools: 'Narzędzia deweloperskie',
        window: 'Okno',
        filesMissing: 'Nie znaleziono plików aplikacji w:',
    },
    en: {
        app: 'App',
        start: 'Start (suite)',
        viewer: 'EasyView5000 (G-code viewer)',
        reload: 'Reload',
        edit: 'Edit',
        view: 'View',
        devTools: 'Developer Tools',
        window: 'Window',
        filesMissing: 'The application files were not found in:',
    },
};
let menuText = MENU_TEXT.en;

const menuTextFor = (locale) => (String(locale).split('-')[0] === 'pl' ? MENU_TEXT.pl : MENU_TEXT.en);

let mainWindow = null;
let staticServer = null;
let serverPort = null;

function contentRoot() {
    if (app.isPackaged) {
        return path.join(process.resourcesPath, 'easycam');
    }
    return path.resolve(__dirname, '..');
}

function safeJoin(root, urlPath) {
    const decoded = decodeURIComponent((urlPath || '/').split('?')[0].split('#')[0]);
    const rel = decoded.replace(/^\/+/, '');
    const full = path.normalize(path.join(root, rel));
    if (!full.startsWith(root)) return null;
    return full;
}

function startStaticServer(root) {
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            try {
                let urlPath = req.url || '/';
                if (urlPath === '/') urlPath = '/index.html';

                let filePath = safeJoin(root, urlPath);
                if (!filePath) {
                    res.writeHead(403);
                    res.end('Forbidden');
                    return;
                }

                if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
                    filePath = path.join(filePath, 'index.html');
                }

                if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
                    res.writeHead(404);
                    res.end('Not found');
                    return;
                }

                const ext = path.extname(filePath).toLowerCase();
                res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
                res.setHeader('Cache-Control', 'no-store');
                res.setHeader('X-Content-Type-Options', 'nosniff');
                fs.createReadStream(filePath).pipe(res);
            } catch (err) {
                res.writeHead(500);
                res.end(String(err && err.message ? err.message : err));
            }
        });

        const tryListen = (port, attemptsLeft) => {
            server.once('error', (err) => {
                if (err.code === 'EADDRINUSE' && attemptsLeft > 0) {
                    tryListen(port + 1, attemptsLeft - 1);
                } else {
                    reject(err);
                }
            });
            server.listen(port, '127.0.0.1', () => {
                serverPort = port;
                staticServer = server;
                resolve(port);
            });
        };

        tryListen(PORT_RANGE_START, 20);
    });
}

function baseUrl() {
    return `http://127.0.0.1:${serverPort}`;
}

function navigate(rel) {
    if (!mainWindow) return;
    mainWindow.loadURL(`${baseUrl()}${rel}`);
}

function buildMenu() {
    const template = [
        {
            label: app.name,
            submenu: [
                { role: 'about' },
                { type: 'separator' },
                { role: 'services' },
                { type: 'separator' },
                { role: 'hide' },
                { role: 'hideOthers' },
                { role: 'unhide' },
                { type: 'separator' },
                { role: 'quit' },
            ],
        },
        {
            label: menuText.app,
            submenu: [
                {
                    label: menuText.start,
                    accelerator: 'CmdOrCtrl+1',
                    click: () => navigate('/index.html'),
                },
                {
                    label: 'EasyTrace5000',
                    accelerator: 'CmdOrCtrl+2',
                    click: () => navigate('/easytrace5000/'),
                },
                {
                    label: 'EasyShape5000',
                    accelerator: 'CmdOrCtrl+3',
                    click: () => navigate('/easyshape5000/'),
                },
                {
                    label: menuText.viewer,
                    accelerator: 'CmdOrCtrl+4',
                    click: () => navigate('/easyview5000/'),
                },
                { type: 'separator' },
                {
                    label: menuText.reload,
                    accelerator: 'CmdOrCtrl+R',
                    click: () => mainWindow && mainWindow.reload(),
                },
            ],
        },
        {
            label: menuText.edit,
            submenu: [
                { role: 'undo' },
                { role: 'redo' },
                { type: 'separator' },
                { role: 'cut' },
                { role: 'copy' },
                { role: 'paste' },
                { role: 'selectAll' },
            ],
        },
        {
            label: menuText.view,
            submenu: [
                { role: 'togglefullscreen' },
                { type: 'separator' },
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                {
                    label: menuText.devTools,
                    accelerator: 'Alt+CmdOrCtrl+I',
                    click: () => mainWindow && mainWindow.webContents.toggleDevTools(),
                },
            ],
        },
        {
            label: menuText.window,
            submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }],
        },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
    const root = contentRoot();
    if (!fs.existsSync(path.join(root, 'easytrace5000', 'index.html'))) {
        dialog.showErrorBox(
            'EasyCAM5000',
            `${menuText.filesMissing}\n${root}`
        );
        app.quit();
        return;
    }

    await startStaticServer(root);

    mainWindow = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 1024,
        minHeight: 700,
        title: 'EasyTrace5000',
        backgroundColor: '#1a1a1a',
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });

    mainWindow.once('ready-to-show', () => {
        if (mainWindow) {
            mainWindow.setTitle('EasyTrace5000');
            mainWindow.show();
        }
    });

    mainWindow.webContents.on('page-title-updated', (event) => {
        event.preventDefault();
        if (mainWindow) mainWindow.setTitle('EasyTrace5000');
    });

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (!url || url === 'about:blank' || url.startsWith('about:')) {
            return { action: 'deny' };
        }
        try {
            const parsed = new URL(url);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
                shell.openExternal(url);
            }
        } catch (err) {
            console.warn('[desktop] ignored window open:', url, err);
        }
        return { action: 'deny' };
    });

    mainWindow.webContents.on('will-navigate', (event, url) => {
        if (!url.startsWith(baseUrl()) && !url.startsWith('devtools:')) {
            event.preventDefault();
            shell.openExternal(url);
        }
    });

    navigate('/easytrace5000/');
}

app.whenReady().then(async () => {
    ipcMain.handle('easycam:save-to-desktop', async (_event, payload) => {
        const name = path.basename(String(payload?.filename || 'cam-output.zip'));
        const dest = path.join(os.homedir(), 'Desktop', name);
        const bytes = Uint8Array.from(payload?.bytes || []);
        fs.writeFileSync(dest, bytes);
        return { path: dest };
    });

    ipcMain.on('easycam:set-language', (_event, locale) => {
        const text = menuTextFor(locale);
        if (text === menuText) return;
        menuText = text;
        buildMenu();
    });

    // Until the page has loaded and says otherwise
    menuText = menuTextFor(app.getPreferredSystemLanguages()[0] ?? app.getLocale());
    buildMenu();
    try {
        await createWindow();
    } catch (err) {
        dialog.showErrorBox('EasyCAM5000', String(err && err.stack ? err.stack : err));
        app.quit();
    }

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow().catch((err) => {
                dialog.showErrorBox('EasyCAM5000', String(err));
            });
        }
    });
});

app.on('window-all-closed', () => {
    if (staticServer) {
        staticServer.close();
        staticServer = null;
    }
    if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
    if (staticServer) {
        staticServer.close();
        staticServer = null;
    }
});
