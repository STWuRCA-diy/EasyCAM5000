# EasyCAM5000 / EasyTrace5000 — aplikacja macOS

Desktopowy wrapper Electron wokół lokalnych plików CAM. **Domyślnie otwiera EasyTrace5000** (PCB). EasyShape5000 i strona startowa suite są w menu **Aplikacja**.

## Wymagania

- macOS 11+ (ten build: Apple Silicon `arm64`)
- lokalna binarka Electron w `node_modules/electron/dist/Electron.app` (patrz niżej)

## Uruchomienie deweloperskie

```bash
cd desktop
npm start
```

To odpala Electron z `main.js` i serwuje katalog projektu przez lokalny HTTP (`127.0.0.1`). Entry: `/easytrace5000/`.

## Budowa `.app`

```bash
cd desktop
npm run build:mac
# alias: npm run pack
```

Wynik:

```
desktop/dist/EasyCAM5000.app
```

Uruchomienie:

```bash
open desktop/dist/EasyCAM5000.app
# albo
./EasyCAM5000.command
```

### Skopiuj na Biurko

```bash
./Install-to-Desktop.command
```

albo ręcznie:

```bash
cp -R desktop/dist/EasyCAM5000.app ~/Desktop/
# Install-to-Desktop odświeża symlink Resources/easycam → katalog projektu
xattr -cr ~/Desktop/EasyCAM5000.app
open ~/Desktop/EasyCAM5000.app
```

Przy pierwszym otwarciu Gatekeeper może zapytać — *Otwórz* (appka nie jest podpisana Apple Developer ID).

## Electron (jednorazowo, jeśli brak)

```bash
cd desktop
curl -L -o /tmp/electron.zip \
  https://github.com/electron/electron/releases/download/v33.2.1/electron-v33.2.1-darwin-arm64.zip
mkdir -p node_modules/electron/dist
unzip -o /tmp/electron.zip -d node_modules/electron/dist
```

Dla Intel Mac: zamień `darwin-arm64` na `darwin-x64`. Universal wymaga osobnego pakowania obu architektur (obecny skrypt kopiuje jedną lokalną binarkę Electron).

## Jak to działa

- `main.js` — okno Electron + lokalny serwer static z katalogu projektu
- `Resources/easycam` w `.app` to **symlink** do repo — zmiany w źródłach widać po ⌘R
- `pack-electron-app.sh` / `npm run build:mac` — pakuje Electron → `dist/EasyCAM5000.app` (bez electron-builder, bez notarizacji)

## Menu

| Skrót | Akcja |
|-------|--------|
| ⌘1 | Start (suite) |
| ⌘2 | EasyTrace5000 |
| ⌘3 | EasyShape5000 |

## Uwagi

- Brak podpisu / notarizacji Apple — dystrybucja poza własnym Maciem wymaga `xattr -cr` albo własnego podpisu.
- DMG nie jest generowany; wystarczy `.app` lub skopiowanie folderu `dist/`.
- Nie commituj `node_modules/` ani ciężkiego `dist/` jeśli nie trzeba.
