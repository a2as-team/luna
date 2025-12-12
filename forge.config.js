const fs = require("fs");
const { FusesPlugin } = require("@electron-forge/plugin-fuses");
const { FuseV1Options, FuseVersion } = require("@electron/fuses");
const path = require("path");

const extraResource = [
    path.resolve(__dirname, "resources", "server"),
    path.resolve(__dirname, "assets"),
    // Ship the local supergateway source folder (file: dependency) in packaged builds.
    // This also helps when npm installs it as a symlink/junction on Windows.
    path.resolve(__dirname, "supergateway-patched"),
];

const envFilePath = path.resolve(__dirname, ".env");
if (fs.existsSync(envFilePath)) {
    extraResource.push(envFilePath);
}

const windowsIconPath = path.resolve(
    __dirname,
    "assets",
    "images",
    "luna-tray.ico"
);

module.exports = {
    packagerConfig: {
        derefSymlinks: true,
        asar: {
            // Native modules are handled via @electron-forge/plugin-auto-unpack-natives.
            // We still unpack common runtime binaries (Windows DLLs / exe files).
            unpack: "**/*.{dll,exe}",
        },
        icon: windowsIconPath,
        win32metadata: {
            CompanyName: "LunaeAI",
            FileDescription: "Luna AI Assistant",
            ProductName: "Luna AI Assistant",
            OriginalFilename: "LunaAI.exe",
            InternalName: "LunaAI",
            LegalCopyright:
                "Copyright © " + new Date().getFullYear() + " LunaeAI",
        },
        extraResource,
    },
    rebuildConfig: {},
    makers: [
        {
            name: "@electron-forge/maker-squirrel",
            config: {
                name: "LunaAI",
                authors: "LunaeAI",
                setupExe: "LunaAI-Setup.exe",
                setupIcon: windowsIconPath,
            },
        },
        {
            name: "@electron-forge/maker-zip",
            platforms: ["darwin"],
        },
        {
            name: "@electron-forge/maker-deb",
            config: {},
        },
        {
            name: "@electron-forge/maker-rpm",
            config: {},
        },
    ],
    plugins: [
        {
            name: "@electron-forge/plugin-webpack",
            config: {
                mainConfig: "./webpack.main.config.js",
                // These packages are resolved dynamically at runtime (e.g. via `require.resolve(.../package.json)`
                // or executed as on-disk entrypoints). Keep them as externals so they ship in node_modules.
                externals: ["supergateway", "keytar", "@nut-tree-fork/nut-js"],
                renderer: {
                    config: "./webpack.renderer.config.js",
                    entryPoints: [
                        {
                            html: "./src/renderer/main/index.html",
                            js: "./src/renderer/main/index.tsx",
                            name: "main_window",
                            preload: {
                                js: "./src/preload/main-preload.js",
                            },
                        },
                        {
                            html: "./src/renderer/orb/index.html",
                            js: "./src/renderer/orb/index.tsx",
                            name: "orb_window",
                            preload: {
                                js: "./src/preload/orb-preload.js",
                            },
                        },
                        {
                            html: "./src/renderer/overlay/index.html",
                            js: "./src/renderer/overlay/index.tsx",
                            name: "overlay_window",
                            preload: {
                                js: "./src/preload/overlay-preload.js",
                            },
                        },
                    ],
                },
            },
        },
        {
            name: "@electron-forge/plugin-auto-unpack-natives",
            config: {},
        },
        // Fuses are used to enable/disable various Electron functionality
        // at package time, before code signing the application
        new FusesPlugin({
            version: FuseVersion.V1,
            [FuseV1Options.RunAsNode]: true,
            [FuseV1Options.EnableCookieEncryption]: true,
            [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
            [FuseV1Options.EnableNodeCliInspectArguments]: false,
            [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
            [FuseV1Options.OnlyLoadAppFromAsar]: true,
        }),
    ],
};
