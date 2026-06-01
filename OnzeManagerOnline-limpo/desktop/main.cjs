const { app, BrowserWindow, dialog, Menu } = require("electron");
const http = require("node:http");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

let mainWindow = null;

const port = 4200 + Math.floor(Math.random() * 500);
const localUrl = `http://127.0.0.1:${port}`;

process.env.PORT = String(port);
process.env.GAME_RUNTIME_DIR = path.join(app.getPath("userData"), "saves-runtime");

async function startServer() {
  const serverPath = path.join(__dirname, "..", "server.mjs");
  await import(pathToFileURL(serverPath).href);
  await waitForServer(localUrl);
}

function waitForServer(url, attempts = 80) {
  return new Promise((resolve, reject) => {
    const tryOpen = (remaining) => {
      const request = http.get(url, (response) => {
        response.resume();
        resolve();
      });
      request.on("error", () => {
        if (remaining <= 0) {
          reject(new Error("Servidor local do jogo nao iniciou."));
          return;
        }
        setTimeout(() => tryOpen(remaining - 1), 150);
      });
      request.setTimeout(1200, () => {
        request.destroy();
      });
    };
    tryOpen(attempts);
  });
}

function createWindow() {
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 900,
    minWidth: 1180,
    minHeight: 720,
    title: "Onze Manager Online",
    backgroundColor: "#000000",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadURL(localUrl);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    await startServer();
    createWindow();
  } catch (error) {
    dialog.showErrorBox("Onze Manager Online", error.message || "Nao foi possivel iniciar o jogo.");
    app.quit();
  }
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("activate", () => {
  if (mainWindow === null) {
    createWindow();
  }
});
